/* Read-only: Phase 0 counts (documentation/PEOPLE-AND-GROUPS.md §12.2, "Production steps"). Run it in the database of
   the deployed backend/Api before and after every production step, and keep the output beside the step.
   It changes nothing: only SELECT (and one temporary table in tempdb for the role graph).
   Works on SQL Server 2012/2014 and before migration 0148/0149: what needs their tables or columns runs as dynamic SQL
   and says "missing" when they are not there yet. This file is outside the embedded migration directory. */
SET NOCOUNT ON;
SET QUOTED_IDENTIFIER ON;   -- section 11 needs it; sqlcmd starts with it off

DECLARE @now datetimeoffset(7) = SYSDATETIMEOFFSET();
DECLARE @has0148 bit = CASE WHEN OBJECT_ID('app.move_check', 'U') IS NOT NULL AND OBJECT_ID('app.intake_holder', 'U') IS NOT NULL
                                  AND OBJECT_ID('app.change', 'U') IS NOT NULL AND COL_LENGTH('app.access', 'link_renewed_at') IS NOT NULL
                                  AND COL_LENGTH('app.cogita_session', 'join_until') IS NOT NULL
                                  AND COL_LENGTH('app.area_setup_history', 'kept') IS NOT NULL THEN 1 ELSE 0 END;
DECLARE @has0149 bit = CASE WHEN OBJECT_ID('app.chat_hidden', 'U') IS NOT NULL THEN 1 ELSE 0 END;

SELECT N'0. where' AS section, DB_NAME() AS database_name, SERVERPROPERTY('ProductVersion') AS server_version, @now AS counted_at,
       @has0148 AS has_0148, @has0149 AS has_0149;

/* -- The role graph once: which roles each account holds (holds edges, live; as Workspace.RolesOfAsync) --------- */
IF OBJECT_ID('tempdb..#held') IS NOT NULL DROP TABLE #held;
CREATE TABLE #held (account_id uniqueidentifier NOT NULL, role_id uniqueidentifier NOT NULL, PRIMARY KEY (account_id, role_id));
WITH held (account_id, role_id, depth) AS (
    SELECT a.id, a.person_role_id, 0
    FROM app.account a
    JOIN app.role r ON r.id = a.person_role_id AND r.revoked_at IS NULL
    UNION ALL
    SELECT h.account_id, e.to_role_id, h.depth + 1
    FROM held h
    JOIN app.role_edge e ON e.from_role_id = h.role_id AND e.edge_kind = N'holds'
                        AND e.revoked_at IS NULL AND (e.expires_at IS NULL OR e.expires_at > @now)
    JOIN app.role r ON r.id = e.to_role_id AND r.revoked_at IS NULL
    WHERE h.depth < 32
)
INSERT INTO #held (account_id, role_id)
SELECT DISTINCT account_id, role_id FROM held
OPTION (MAXRECURSION 33);

/* -- 1. Seats (S1, P0.3): which envelopes of the seat key there are, per origin ------------------------------- */
SELECT N'1. seats' AS section, s.origin,
       COUNT(*) AS seats,
       SUM(CASE WHEN s.revoked_at IS NULL AND s.status = N'active' AND (s.expires_at IS NULL OR s.expires_at > @now) THEN 1 ELSE 0 END) AS live,
       SUM(CASE WHEN s.seat_key_for_area IS NOT NULL AND s.seat_key_for_intake IS NULL THEN 1 ELSE 0 END) AS only_area_envelope,
       SUM(CASE WHEN s.seat_key_for_area IS NOT NULL AND s.seat_key_for_intake IS NOT NULL THEN 1 ELSE 0 END) AS both_envelopes,
       SUM(CASE WHEN s.seat_key_for_area IS NULL AND s.seat_key_for_intake IS NOT NULL THEN 1 ELSE 0 END) AS only_intake_envelope,
       SUM(CASE WHEN s.seat_key_for_office IS NOT NULL THEN 1 ELSE 0 END) AS with_office_envelope,
       SUM(CASE WHEN s.link_sealed IS NOT NULL THEN 1 ELSE 0 END) AS with_personal_link
FROM app.access s
GROUP BY s.origin
ORDER BY s.origin;

/* 1b. Areas with seats under the area key, and how many accounts hold a live certificate there (they hold the area
       key, so today they can open those envelopes). */
SELECT N'1b. areas with area envelopes' AS section, a.id AS area_id, a.name AS area_name,
       x.seats_with_area_envelope, x.of_them_link_origin,
       (SELECT COUNT(DISTINCT h.account_id)
          FROM app.certificate c
          JOIN #held h ON h.role_id = c.subject_role_id
         WHERE c.scope_kind = N'area' AND c.scope_id = a.id AND c.revoked_at IS NULL AND c.expires_at > @now) AS accounts_with_certificate
FROM (SELECT s.area_id,
             COUNT(*) AS seats_with_area_envelope,
             SUM(CASE WHEN s.origin = N'link' THEN 1 ELSE 0 END) AS of_them_link_origin
        FROM app.access s
       WHERE s.seat_key_for_area IS NOT NULL
       GROUP BY s.area_id) x
JOIN app.area a ON a.id = x.area_id
ORDER BY x.seats_with_area_envelope DESC, a.name;

/* 1c. The comparison of seats that have both envelopes: the NEWEST move_check (kind seat) recorded in the seat's own
       area. Equal = every row at the newest time is equal; unequal = one of them is not; not compared = none. Only
       "equal" may lose its area envelope (p0-empty-area-envelopes.sql). Plus: live personal links not renewed for 30 days. */
IF @has0148 = 0
    SELECT N'1c. seat comparison' AS section, N'missing: migration 0148 (app.move_check) is not applied' AS state;
ELSE
    EXEC sp_executesql N'
    SELECT N''1c. seat comparison'' AS section, s.origin,
           COUNT(*) AS both_envelopes,
           SUM(CASE WHEN c.equal = 1 THEN 1 ELSE 0 END) AS compared_equal,
           SUM(CASE WHEN c.equal = 0 THEN 1 ELSE 0 END) AS compared_unequal,
           SUM(CASE WHEN c.equal IS NULL THEN 1 ELSE 0 END) AS not_compared
    FROM app.access s
    OUTER APPLY (
        SELECT CASE WHEN COUNT(*) = 0 THEN NULL
                    WHEN SUM(CASE WHEN m.equal = 1 THEN 0 ELSE 1 END) = 0 THEN 1 ELSE 0 END AS equal
        FROM app.move_check m
        WHERE m.kind = N''seat'' AND m.ref_id = s.id AND m.area_id = s.area_id
          AND m.compared_at = (SELECT MAX(z.compared_at) FROM app.move_check z
                                WHERE z.kind = N''seat'' AND z.ref_id = s.id AND z.area_id = s.area_id)) c
    WHERE s.seat_key_for_area IS NOT NULL AND s.seat_key_for_intake IS NOT NULL
    GROUP BY s.origin
    ORDER BY s.origin;

    /* Exposed = the seat key lies, or lay, under the area key (Seat.Keys.cs ExposedSeat); only those need a new link.
       Seats made under the intake key from the start were never readable that way. */
    SELECT N''1d. personal links not renewed for 30 days'' AS section,
           COUNT(*) AS live_seats_with_link,
           ISNULL(SUM(x.exposed), 0) AS of_them_exposed,
           ISNULL(SUM(CASE WHEN x.exposed = 1 AND COALESCE(s.link_renewed_at, s.created_at) <= DATEADD(day, -30, @now) THEN 1 ELSE 0 END), 0) AS exposed_not_renewed_30_days,
           ISNULL(SUM(CASE WHEN x.exposed = 1 AND s.link_renewed_at IS NOT NULL THEN 1 ELSE 0 END), 0) AS exposed_renewed
    FROM app.access s
    CROSS APPLY (SELECT CASE WHEN s.seat_key_for_area IS NOT NULL
                               OR EXISTS (SELECT 1 FROM app.move_check mc WHERE mc.kind = N''seat'' AND mc.ref_id = s.id)
                             THEN 1 ELSE 0 END AS exposed) x
    WHERE s.link_sealed IS NOT NULL
      AND s.revoked_at IS NULL AND s.status = N''active'' AND (s.expires_at IS NULL OR s.expires_at > @now);',
    N'@now datetimeoffset(7)', @now = @now;

/* -- 2. Links whose maker does not lead the role they give (§14.2, last point) ------------------------------------
   A live area link L gives every role it holds. Its maker "leads" a given role R when the maker or a role the maker
   holds has a live role_sign grant for R. The service cannot prove leading without a signature — this is the proxy the
   database allows; the leader's view lists the same links. */
WITH links AS (
    SELECT i.id, i.role_id AS link_role, i.created_by_role_id AS maker
    FROM app.invitation i
    WHERE i.purpose = N'area-link' AND i.revoked_at IS NULL AND i.expires_at > @now
),
gives AS (
    SELECT l.id, l.maker, e.to_role_id AS given
    FROM links l
    JOIN app.role_edge e ON e.from_role_id = l.link_role AND e.edge_kind = N'holds'
                        AND e.revoked_at IS NULL AND (e.expires_at IS NULL OR e.expires_at > @now)
),
reach (id, given, role_id, depth) AS (
    SELECT g.id, g.given, g.maker, 0 FROM gives g
    UNION ALL
    SELECT r.id, r.given, e.to_role_id, r.depth + 1
    FROM reach r
    JOIN app.role_edge e ON e.from_role_id = r.role_id AND e.edge_kind = N'holds'
                        AND e.revoked_at IS NULL AND (e.expires_at IS NULL OR e.expires_at > @now)
    WHERE r.depth < 32
)
SELECT N'2. links whose maker does not lead the given role' AS section,
       (SELECT COUNT(*) FROM links) AS live_area_links,
       COUNT(DISTINCT g.id) AS links_with_a_given_role_the_maker_does_not_lead,
       COUNT(*) AS such_link_role_pairs
FROM gives g
WHERE NOT EXISTS (SELECT 1 FROM reach x
                  JOIN app.key_grant k ON k.role_id = x.role_id AND k.key_kind = N'role_sign' AND k.key_ref = g.given AND k.destroyed_at IS NULL
                  WHERE x.id = g.id AND x.given = g.given)
  AND g.maker <> g.given
OPTION (MAXRECURSION 33);

/* -- 3. Intakes (B5): a second envelope for a leading role, and its comparison (move_check kind intake) ------------ */
IF @has0148 = 0
    SELECT N'3. intakes' AS section, (SELECT COUNT(*) FROM app.intake) AS intakes,
           N'missing: migration 0148 (app.intake_holder) is not applied' AS state;
ELSE
    EXEC sp_executesql N'
    SELECT N''3. intakes'' AS section,
           COUNT(*) AS intakes,
           ISNULL(SUM(CASE WHEN h.holders > 0 THEN 1 ELSE 0 END), 0) AS with_intake_holder,
           ISNULL(SUM(CASE WHEN h.holders = 0 THEN 1 ELSE 0 END), 0) AS without_intake_holder,
           ISNULL(SUM(CASE WHEN h.holders > 0 AND c.equal = 1 THEN 1 ELSE 0 END), 0) AS holder_compared_equal,
           ISNULL(SUM(CASE WHEN h.holders > 0 AND c.equal = 0 THEN 1 ELSE 0 END), 0) AS holder_compared_unequal,
           ISNULL(SUM(CASE WHEN h.holders > 0 AND c.equal IS NULL THEN 1 ELSE 0 END), 0) AS holder_not_compared
    FROM app.intake i
    CROSS APPLY (SELECT COUNT(*) AS holders FROM app.intake_holder x WHERE x.area_id = i.area_id) h
    OUTER APPLY (
        SELECT CASE WHEN COUNT(*) = 0 THEN NULL
                    WHEN SUM(CASE WHEN m.equal = 1 THEN 0 ELSE 1 END) = 0 THEN 1 ELSE 0 END AS equal
        FROM app.move_check m
        WHERE m.kind = N''intake'' AND m.ref_id = i.area_id AND m.area_id = i.area_id
          AND m.compared_at = (SELECT MAX(z.compared_at) FROM app.move_check z
                                WHERE z.kind = N''intake'' AND z.ref_id = i.area_id AND z.area_id = i.area_id)) c;';

/* -- 4. Community roots (S3, P0.4) ---------------------------------------------------------------------------------
   The service cannot see the form of a root (old {doc,state,view} or new view + inner envelope): it is sealed. What it
   sees: a root = a setup whose area has no setup above it; a conversion that kept the old version = a history row
   marked kept; the comparison = move_check kind community-root (ref = the area). Readers = accounts with a live
   certificate on the root's area — today every one of them opens the whole roster of an old-form root.
   Phase 1 (2026-12-24): a personal area holds its owner's sealed notes about people in the same table (kind
   people-notes, PEOPLE-AND-GROUPS.md §17.4); it is no community and is left out here. */
SELECT N'4. community setups' AS section,
       COUNT(*) AS setups,
       SUM(CASE WHEN p.area_id IS NULL THEN 1 ELSE 0 END) AS roots,
       SUM(CASE WHEN p.area_id IS NULL THEN 0 ELSE 1 END) AS units_below_a_root,
       (SELECT COUNT(*) FROM app.area_setup_history hx JOIN app.area ha ON ha.id = hx.area_id WHERE ha.personal_role_id IS NULL) AS history_rows
FROM app.area_setup s
JOIN app.area a ON a.id = s.area_id
LEFT JOIN app.area_setup p ON p.area_id = a.parent_area_id
WHERE a.personal_role_id IS NULL;

SELECT N'4b. community roots' AS section, a.id AS area_id, a.name AS area_name, s.version, s.updated_at,
       (SELECT COUNT(*) FROM app.area_setup_history hx WHERE hx.area_id = a.id) AS history_rows,
       (SELECT COUNT(DISTINCT h.account_id)
          FROM app.certificate c
          JOIN #held h ON h.role_id = c.subject_role_id
         WHERE c.scope_kind = N'area' AND c.scope_id = a.id AND c.revoked_at IS NULL AND c.expires_at > @now) AS accounts_with_certificate
FROM app.area_setup s
JOIN app.area a ON a.id = s.area_id
LEFT JOIN app.area_setup p ON p.area_id = a.parent_area_id
WHERE p.area_id IS NULL AND a.personal_role_id IS NULL
ORDER BY a.name;

IF @has0148 = 0
    SELECT N'4c. kept roots and their comparison' AS section, N'missing: migration 0148 (area_setup_history.kept, app.move_check) is not applied' AS state;
ELSE
    EXEC sp_executesql N'
    SELECT N''4c. kept roots and their comparison'' AS section,
           COUNT(*) AS areas_with_kept_version,
           ISNULL(SUM(x.kept_rows), 0) AS kept_history_rows,
           ISNULL(SUM(CASE WHEN c.equal = 1 AND x.newest_kept <= c.compared_at THEN 1 ELSE 0 END), 0) AS compared_equal,
           ISNULL(SUM(CASE WHEN c.equal = 1 AND x.newest_kept > c.compared_at THEN 1 ELSE 0 END), 0) AS equal_but_kept_again_since,
           ISNULL(SUM(CASE WHEN c.equal = 0 THEN 1 ELSE 0 END), 0) AS compared_unequal,
           ISNULL(SUM(CASE WHEN c.equal IS NULL THEN 1 ELSE 0 END), 0) AS not_compared
    FROM (SELECT area_id, COUNT(*) AS kept_rows, MAX(created_at) AS newest_kept
            FROM app.area_setup_history WHERE kept = 1 GROUP BY area_id) x
    OUTER APPLY (
        SELECT CASE WHEN COUNT(*) = 0 THEN NULL
                    WHEN SUM(CASE WHEN m.equal = 1 THEN 0 ELSE 1 END) = 0 THEN 1 ELSE 0 END AS equal,
               MAX(m.compared_at) AS compared_at
        FROM app.move_check m
        WHERE m.kind = N''community-root'' AND m.ref_id = x.area_id AND m.area_id = x.area_id
          AND m.compared_at = (SELECT MAX(z.compared_at) FROM app.move_check z
                                WHERE z.kind = N''community-root'' AND z.ref_id = x.area_id AND z.area_id = x.area_id)) c;';

/* -- 5. Session links (§14.6): open sessions that have a link or a code ----------------------------------------------
   Temporary sessions (0147, no host role) keep their own fixed 2 hours (ends_at) and are counted apart. */
IF @has0148 = 0
    SELECT N'5. open sessions with a link' AS section,
           SUM(CASE WHEN host_role_id IS NOT NULL THEN 1 ELSE 0 END) AS hosted,
           SUM(CASE WHEN host_role_id IS NULL THEN 1 ELSE 0 END) AS temporary,
           N'missing: migration 0148 (cogita_session.join_until) is not applied' AS state
    FROM app.cogita_session
    WHERE (join_sha256 IS NOT NULL OR join_code IS NOT NULL) AND state NOT IN (N'finished', N'closed');
ELSE
    EXEC sp_executesql N'
    SELECT N''5. open sessions with a link'' AS section,
           CASE WHEN host_role_id IS NULL THEN N''temporary (0147)'' ELSE N''hosted'' END AS hosting,
           kind,
           COUNT(*) AS open_with_link,
           SUM(CASE WHEN join_until IS NULL THEN 1 ELSE 0 END) AS join_until_null,
           SUM(CASE WHEN join_until IS NOT NULL AND join_until <= @now THEN 1 ELSE 0 END) AS link_ended,
           SUM(CASE WHEN join_until > @now THEN 1 ELSE 0 END) AS link_live,
           SUM(CASE WHEN join_until > DATEADD(hour, 4, @now) THEN 1 ELSE 0 END) AS link_beyond_4_hours
    FROM app.cogita_session
    WHERE (join_sha256 IS NOT NULL OR join_code IS NOT NULL) AND state NOT IN (N''finished'', N''closed'')
    GROUP BY CASE WHEN host_role_id IS NULL THEN N''temporary (0147)'' ELSE N''hosted'' END, kind
    ORDER BY 2, 3;',
    N'@now datetimeoffset(7)', @now = @now;

/* -- 6. The signed record (P0.2, §15): app.change rows per thing and act ----------------------------------------- */
IF @has0148 = 0
    SELECT N'6. app.change' AS section, N'missing: migration 0148 (app.change) is not applied' AS state;
ELSE
    EXEC sp_executesql N'
    SELECT N''6. app.change'' AS section, thing_kind, act, COUNT(*) AS records, COUNT(DISTINCT thing_id) AS things,
           MIN(at) AS first_at, MAX(at) AS last_at
    FROM app.change
    GROUP BY thing_kind, act
    ORDER BY thing_kind, act;';

/* -- 7. Direct chats deleted per side (0149, §14.3) -------------------------------------------------------------- */
IF @has0149 = 0
    SELECT N'7. chats hidden per side' AS section, N'missing: migration 0149 (app.chat_hidden) is not applied' AS state;
ELSE
    EXEC sp_executesql N'
    SELECT N''7. chats hidden per side'' AS section, c.kind,
           COUNT(*) AS chats_hidden_by_someone,
           SUM(CASE WHEN x.sides = 1 THEN 1 ELSE 0 END) AS hidden_by_one_account,
           SUM(CASE WHEN x.sides >= 2 THEN 1 ELSE 0 END) AS hidden_by_two_or_more,
           SUM(x.sides) AS hidden_rows
    FROM (SELECT chat_id, COUNT(*) AS sides FROM app.chat_hidden GROUP BY chat_id) x
    JOIN app.chat c ON c.id = x.chat_id
    GROUP BY c.kind
    ORDER BY c.kind;';

/* -- 8. Person releases (S4): what lies under a public epoch key, or under an epoch that does not exist ----------- */
SELECT N'8. person releases' AS section,
       COUNT(*) AS releases,
       SUM(CASE WHEN e.key_public IS NOT NULL THEN 1 ELSE 0 END) AS under_public_key,
       COUNT(DISTINCT CASE WHEN e.key_public IS NOT NULL THEN r.role_id END) AS roles_with_release_under_public_key,
       COUNT(DISTINCT CASE WHEN e.key_public IS NOT NULL THEN r.area_id END) AS areas_with_release_under_public_key,
       SUM(CASE WHEN e.area_id IS NULL THEN 1 ELSE 0 END) AS under_unknown_epoch
FROM app.person_release r
LEFT JOIN app.area_epoch e ON e.area_id = r.area_id AND e.epoch = r.epoch;

SELECT N'8b. releases under a public key, per field' AS section, r.field, COUNT(*) AS releases
FROM app.person_release r
JOIN app.area_epoch e ON e.area_id = r.area_id AND e.epoch = r.epoch
WHERE e.key_public IS NOT NULL
GROUP BY r.field
ORDER BY r.field;

/* -- 9. Persons held directly by two or more accounts (A9): no longer "own" for any of them. Releasing, forgetting
   or withdrawing their data now needs the signature of whoever leads the person (Person.OwnPersonAsync). --------- */
SELECT N'9. persons held by two or more accounts' AS section,
       COUNT(*) AS persons,
       ISNULL(SUM(x.accounts), 0) AS holding_accounts
FROM (SELECT e.to_role_id, COUNT(DISTINCT o.id) AS accounts
        FROM app.role_edge e
        JOIN app.account o ON o.person_role_id = e.from_role_id
        JOIN app.role r ON r.id = e.to_role_id AND r.kind = N'person' AND r.revoked_at IS NULL
       WHERE e.edge_kind = N'holds' AND e.revoked_at IS NULL AND (e.expires_at IS NULL OR e.expires_at > @now)
       GROUP BY e.to_role_id
      HAVING COUNT(DISTINCT o.id) > 1) x;

/* -- 10. What is not carried over yet, per area (P0.3, P0.4) --------------------------------------------------------
   One row for every area where something is left. When steps 4 and 5 are done everywhere, this list is empty; an
   area that stays listed after its leader used both buttons is a case for the owner, not for a special path.
     seats_not_secured      seats only under the area key: "Secure the links" has not reached them
     seats_not_equal        seats with both envelopes whose newest comparison is unequal or missing
     intake                 missing = seats under the area key, but no intake key yet
     intake_opens_accounts  accounts that open the intake key (its own role and the roles it was shared with)
     admin_accounts         accounts with a live admin certificate on the area: today they open every seat through
                            the area envelope
     admins_without_intake  of them, those who do not open the intake key: once the area envelope is emptied (step
                            6) they no longer open the seats. Share the intake key with a leading role they hold first;
                            p0-empty-area-envelopes.sql skips such an area
     intake_shared          newest comparison of the shared intake key: equal / unequal / not compared / not shared
     root                   a community root whose area is older than 0148. "no kept version": still in the old form,
                            or made in the new form afterwards (the community page shows "Protect the community's
                            data" only in the first case); "released" = compared equal and released in step 6 */
IF @has0148 = 0
    SELECT N'10. left per area' AS section, N'missing: migration 0148 is not applied' AS state;
ELSE
    EXEC sp_executesql N'
    DECLARE @since datetimeoffset(7) = (SELECT MIN(applied_at) FROM app.schema_version WHERE name = N''0148_phase0_access.sql'');
    WITH cmp AS (
        SELECT m.kind, m.ref_id, m.area_id, MAX(m.compared_at) AS compared_at,
               CASE WHEN SUM(CASE WHEN m.equal = 1 THEN 0 ELSE 1 END) = 0 THEN 1 ELSE 0 END AS equal
        FROM app.move_check m
        WHERE m.compared_at = (SELECT MAX(z.compared_at) FROM app.move_check z
                                WHERE z.kind = m.kind AND z.ref_id = m.ref_id AND z.area_id = m.area_id)
        GROUP BY m.kind, m.ref_id, m.area_id
    ),
    seats AS (
        SELECT s.area_id,
               SUM(CASE WHEN s.seat_key_for_area IS NOT NULL THEN 1 ELSE 0 END) AS under_area_key,
               SUM(CASE WHEN s.seat_key_for_area IS NOT NULL AND s.seat_key_for_intake IS NULL THEN 1 ELSE 0 END) AS not_secured,
               SUM(CASE WHEN s.seat_key_for_area IS NOT NULL AND s.seat_key_for_intake IS NOT NULL AND ISNULL(c.equal, 0) = 0
                        THEN 1 ELSE 0 END) AS not_equal
        FROM app.access s
        LEFT JOIN cmp c ON c.kind = N''seat'' AND c.ref_id = s.id AND c.area_id = s.area_id
        GROUP BY s.area_id
    ),
    openers AS (
        SELECT i.area_id, h.account_id FROM app.intake i JOIN #held h ON h.role_id = i.sealed_for_role_id
        UNION
        SELECT x.area_id, h.account_id FROM app.intake_holder x JOIN #held h ON h.role_id = x.role_id
    ),
    admins AS (
        SELECT DISTINCT c.scope_id AS area_id, h.account_id
        FROM app.certificate c
        JOIN #held h ON h.role_id = c.subject_role_id
        WHERE c.scope_kind = N''area'' AND c.capability = N''admin'' AND c.revoked_at IS NULL AND c.expires_at > @now
    ),
    lead AS (
        SELECT d.area_id, COUNT(*) AS admin_accounts,
               SUM(CASE WHEN o.account_id IS NULL THEN 1 ELSE 0 END) AS admins_without_intake
        FROM admins d
        LEFT JOIN openers o ON o.area_id = d.area_id AND o.account_id = d.account_id
        GROUP BY d.area_id
    ),
    intakes AS (
        SELECT i.area_id, c.equal AS shared_equal,
               (SELECT COUNT(*) FROM app.intake_holder x WHERE x.area_id = i.area_id) AS holders,
               (SELECT COUNT(*) FROM openers o WHERE o.area_id = i.area_id) AS opens_accounts
        FROM app.intake i
        LEFT JOIN cmp c ON c.kind = N''intake'' AND c.ref_id = i.area_id AND c.area_id = i.area_id
    ),
    roots AS (
        SELECT s.area_id, c.equal, c.compared_at,
               (SELECT COUNT(*) FROM app.area_setup_history hx WHERE hx.area_id = s.area_id AND hx.kept = 1) AS kept_rows,
               (SELECT MAX(hx.created_at) FROM app.area_setup_history hx WHERE hx.area_id = s.area_id AND hx.kept = 1) AS newest_kept
        FROM app.area_setup s
        JOIN app.area a ON a.id = s.area_id
        LEFT JOIN app.area_setup p ON p.area_id = a.parent_area_id
        LEFT JOIN cmp c ON c.kind = N''community-root'' AND c.ref_id = s.area_id AND c.area_id = s.area_id
        WHERE p.area_id IS NULL AND a.personal_role_id IS NULL AND (@since IS NULL OR a.created_at < @since)
    ),
    per_area AS (
        SELECT a.id AS area_id, a.name AS area_name,
               ISNULL(se.not_secured, 0) AS seats_not_secured,
               ISNULL(se.not_equal, 0) AS seats_not_equal,
               CASE WHEN it.area_id IS NOT NULL THEN N''there'' WHEN ISNULL(se.under_area_key, 0) > 0 THEN N''missing'' END AS intake,
               it.opens_accounts AS intake_opens_accounts,
               ISNULL(ld.admin_accounts, 0) AS admin_accounts,
               ISNULL(ld.admins_without_intake, 0) AS admins_without_intake,
               ISNULL(se.under_area_key, 0) AS under_area_key,
               CASE WHEN it.area_id IS NULL THEN NULL WHEN it.holders = 0 THEN N''not shared''
                    WHEN it.shared_equal = 1 THEN N''equal'' WHEN it.shared_equal = 0 THEN N''unequal'' ELSE N''not compared'' END AS intake_shared,
               CASE WHEN r.area_id IS NULL THEN NULL
                    WHEN r.equal = 0 THEN N''unequal''
                    WHEN r.kept_rows = 0 AND r.equal IS NULL THEN N''no kept version''
                    WHEN r.kept_rows = 0 THEN N''released''
                    WHEN r.equal IS NULL THEN N''kept, not compared''
                    WHEN r.newest_kept > r.compared_at THEN N''kept again since the comparison''
                    ELSE N''equal'' END AS root
        FROM app.area a
        LEFT JOIN seats se ON se.area_id = a.id
        LEFT JOIN intakes it ON it.area_id = a.id
        LEFT JOIN lead ld ON ld.area_id = a.id
        LEFT JOIN roots r ON r.area_id = a.id
    )
    SELECT N''10. left per area'' AS section, area_id, area_name, seats_not_secured, seats_not_equal, intake,
           intake_opens_accounts, admin_accounts, admins_without_intake, intake_shared, root
    FROM per_area
    WHERE seats_not_secured > 0 OR seats_not_equal > 0 OR intake = N''missing''
       OR (under_area_key > 0 AND admins_without_intake > 0)
       OR intake_shared IN (N''unequal'', N''not compared'')
       OR root IN (N''unequal'', N''no kept version'', N''kept, not compared'', N''kept again since the comparison'')
    ORDER BY area_name;',
    N'@now datetimeoffset(7)', @now = @now;

/* -- 11. Rows of every table, for before and after ------------------------------------------------------------------
   Keep this beside each step. A Phase 0 step adds rows and fills or empties columns; it never removes a row. A number
   lower than before is either what people did meanwhile (an entry, a chat, an area deleted) or something that fell
   away: look at it before the next step. Exact counts (COUNT_BIG), one table after the other. */
DECLARE @rows nvarchar(max) = STUFF((
    SELECT N' UNION ALL SELECT N''' + REPLACE(t.name, N'''', N'''''') + N''', COUNT_BIG(*) FROM app.' + QUOTENAME(t.name)
    FROM sys.tables t
    JOIN sys.schemas sc ON sc.schema_id = t.schema_id
    WHERE sc.name = N'app'
    ORDER BY t.name
    FOR XML PATH(''), TYPE).value('.', 'nvarchar(max)'), 1, 11, N'');
IF @rows IS NOT NULL
BEGIN
    SET @rows = N'SELECT N''11. rows per table'' AS section, x.table_name, x.row_count FROM (' + @rows
              + N') x (table_name, row_count) ORDER BY x.table_name;';
    EXEC sp_executesql @rows;
END;

DROP TABLE #held;
