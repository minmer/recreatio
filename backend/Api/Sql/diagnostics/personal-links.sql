/* WHO HAS A PERSONAL LINK OR A CLASS PLACE, AND WHAT 0171 CHANGES FOR THEM (2026-12-31; documentation/recreatio/DECISIONS.md R30 to R37).

   Read-only: it changes nothing (it only fills temporary tables of its own). It shows names of groups and numbers; no names of persons, no links,
   no keys, no ids of places.

     1. every kind of place, connected with an account or not: how many, and what changes for them. Read this one first.
     2. the same numbers for each group, the largest first.
     3. the class codes that work now: every one of them is of the old kind and stays so until somebody makes a new one.
     4. places that more than one account holds, or whose account holds several places: often a parent and a child. Nothing is taken from anybody;
        whoever makes a new link there says which of the others stay, and those get the new one by themselves.
     5. places held by an account that also leads the group: such an account opens the place, and after 0171 only whoever has the link or holds the
        place can make a new link. The person sees it in "Your link" and can take the account away. Often it is a place of their own: ask.

   The columns of 1 and 2:
     places                 places that work now
     with_learning          … with answers or progress stored for them (all of it stays)
     leader_could_read      … whose link whoever leads can read until 0171, and no longer after it
     group_could_read       … whose key once lay under the key of the group, so that other members could have read it: a new link is a good idea
     not_opened             … whose link nobody has opened since it was made: on paper, or in a message that was not opened. It goes on working
     asks_first             … that ask something before they open for the first time

   What cannot be seen here: whether a link was printed (only that it was never opened), and who is whose parent (only that accounts share a place).

   Works on SQL Server 2012/2014, before and after 0171. Outside the embedded migration directory: it runs only when you start it. */
SET NOCOUNT ON;

DECLARE @now datetimeoffset = SYSDATETIMEOFFSET();

/* A class is a group that remembers its code; places that came with a code aimed at a class belong to one, too. */
SELECT k.area_id, k.ref_id AS code_id INTO #class
  FROM app.area_import_key k WHERE k.item_kind = N'link' AND k.item_key = N'class-join';

SELECT s.id, s.area_id,
       CASE WHEN i.aim LIKE N'workspace/klasa/%' OR (s.invitation_id IS NOT NULL AND EXISTS (SELECT 1 FROM #class c WHERE c.area_id = s.area_id)) THEN 1
            WHEN s.origin = N'link' THEN 2 WHEN s.origin = N'self' THEN 3 ELSE 4 END AS kind,
       (SELECT COUNT(DISTINCT h.role_id) FROM app.access_holder h JOIN app.role r ON r.id = h.role_id
         WHERE h.access_id = s.id AND h.until IS NULL AND h.seat_key_sealed IS NOT NULL AND r.kind = N'person' AND r.revoked_at IS NULL) AS holders,
       CASE WHEN EXISTS (SELECT 1 FROM app.learn_batch b WHERE b.holder_access_id = s.id) THEN 1 ELSE 0 END AS learned,
       CASE WHEN s.link_sealed IS NOT NULL THEN 1 ELSE 0 END AS leader_reads,
       CASE WHEN s.seat_key_for_area IS NOT NULL OR EXISTS (SELECT 1 FROM app.move_check m WHERE m.kind = N'seat' AND m.ref_id = s.id) THEN 1 ELSE 0 END AS group_read,
       CASE WHEN s.view_count = 0 THEN 1 ELSE 0 END AS not_opened,
       CASE WHEN s.verify_hash IS NOT NULL AND s.verified_at IS NULL THEN 1 ELSE 0 END AS asks
  INTO #place
  FROM app.access s LEFT JOIN app.invitation i ON i.id = s.invitation_id
 WHERE s.revoked_at IS NULL AND s.status = N'active' AND (s.expires_at IS NULL OR s.expires_at > @now);

CREATE TABLE #kind (kind int NOT NULL PRIMARY KEY, name nvarchar(80) NOT NULL);
INSERT INTO #kind VALUES (1, N'class place (came with the code of a class)'), (2, N'place through another link of a group'), (3, N'place of whoever filled in a form'), (4, N'place that whoever leads has entered');

/* 1. ---------------------------------------------------------------------------------------------------------------------- */
SELECT N'1. kinds' AS part, k.name AS kind, CASE WHEN x.connected = 1 THEN N'yes' ELSE N'no' END AS with_account,
       COUNT(p.id) AS places, COUNT(DISTINCT p.area_id) AS groups, ISNULL(SUM(p.learned), 0) AS with_learning, ISNULL(SUM(p.leader_reads), 0) AS leader_could_read,
       ISNULL(SUM(p.group_read), 0) AS group_could_read, ISNULL(SUM(p.not_opened), 0) AS not_opened, ISNULL(SUM(p.asks), 0) AS asks_first,
       CASE WHEN x.connected = 1 THEN N'The link goes on. The place opens on every device signed in with the account. Lost link: a new one is made in that account, nobody else can. Lost link and forgotten password: nobody gets in any more (0171 alone).'
            ELSE N'The link goes on, also on paper. Whoever leads cannot show it again. Lost link: whoever leads makes a new one, and the first who opens it has it.' END
       + CASE WHEN k.kind = 1 THEN N' What the place can do in the group stays as it is.' ELSE N'' END AS what_changes
  FROM #kind k CROSS JOIN (SELECT 1 AS connected UNION ALL SELECT 0) x
  LEFT JOIN #place p ON p.kind = k.kind AND (CASE WHEN p.holders > 0 THEN 1 ELSE 0 END) = x.connected
 GROUP BY k.kind, k.name, x.connected
 ORDER BY k.kind, x.connected DESC;

/* 2. ---------------------------------------------------------------------------------------------------------------------- */
SELECT N'2. groups' AS part, a.name AS group_name, k.name AS kind, COUNT(*) AS places, SUM(CASE WHEN p.holders > 0 THEN 1 ELSE 0 END) AS with_account,
       SUM(p.learned) AS with_learning, SUM(p.leader_reads) AS leader_could_read, SUM(p.group_read) AS group_could_read, SUM(p.not_opened) AS not_opened, SUM(p.asks) AS asks_first
  FROM #place p JOIN #kind k ON k.kind = p.kind JOIN app.area a ON a.id = p.area_id
 GROUP BY a.id, a.name, k.kind, k.name
 ORDER BY COUNT(*) DESC, a.name, k.kind;

/* 3. ---------------------------------------------------------------------------------------------------------------------- */
SELECT N'3. class codes' AS part, a.name AS group_name, i.used_count AS used, CONVERT(nvarchar(10), i.created_at, 23) AS made, CONVERT(nvarchar(10), i.expires_at, 23) AS works_until,
       (SELECT COUNT(*) FROM #place p WHERE p.area_id = a.id AND p.kind = 1) AS places_in_the_class
  FROM #class c JOIN app.area a ON a.id = c.area_id JOIN app.invitation i ON i.id = c.code_id
 WHERE i.revoked_at IS NULL AND i.expires_at > @now
 ORDER BY a.name;

/* 4. ---------------------------------------------------------------------------------------------------------------------- */
SELECT h.access_id, h.role_id INTO #holds
  FROM app.access_holder h JOIN app.role r ON r.id = h.role_id JOIN #place p ON p.id = h.access_id
 WHERE h.until IS NULL AND h.seat_key_sealed IS NOT NULL AND r.kind = N'person' AND r.revoked_at IS NULL;

SELECT DISTINCT p.id INTO #another
  FROM #holds h JOIN #holds o ON o.role_id = h.role_id AND o.access_id <> h.access_id JOIN #place p ON p.id = h.access_id JOIN #place q ON q.id = o.access_id AND q.area_id = p.area_id;

SELECT N'4. shared' AS part, a.name AS group_name, k.name AS kind,
       SUM(CASE WHEN p.holders > 1 THEN 1 ELSE 0 END) AS places_held_by_several, COUNT(n.id) AS holder_has_another_place_here
  FROM #place p JOIN #kind k ON k.kind = p.kind JOIN app.area a ON a.id = p.area_id LEFT JOIN #another n ON n.id = p.id
 WHERE p.holders > 1 OR n.id IS NOT NULL
 GROUP BY a.id, a.name, k.kind, k.name
 ORDER BY a.name, k.kind;

/* 5. Leads the group: any role of the same account does (as Forms/Seat.Holders.cs asks it). ------------------------------------- */
WITH up (person_id, id, depth) AS
(
    SELECT DISTINCT h.role_id, h.role_id, 0 FROM #holds h
    UNION ALL
    SELECT u.person_id, e.from_role_id, u.depth + 1 FROM up u JOIN app.role_edge e ON e.to_role_id = u.id AND e.edge_kind = N'holds' AND e.revoked_at IS NULL AND (e.expires_at IS NULL OR e.expires_at > @now)
     WHERE u.depth < 12
)
SELECT DISTINCT u.person_id, u.id AS root_id INTO #root FROM up u JOIN app.account c ON c.person_role_id = u.id OPTION (MAXRECURSION 20);

WITH held (person_id, id, depth) AS
(
    SELECT person_id, root_id, 0 FROM #root
    UNION ALL
    SELECT d.person_id, e.to_role_id, d.depth + 1 FROM held d JOIN app.role_edge e ON e.from_role_id = d.id AND e.edge_kind = N'holds' AND e.revoked_at IS NULL AND (e.expires_at IS NULL OR e.expires_at > @now)
      JOIN app.role r ON r.id = e.to_role_id AND r.revoked_at IS NULL
     WHERE d.depth < 12
)
SELECT DISTINCT d.person_id, c.scope_id AS area_id INTO #leads
  FROM held d JOIN app.certificate c ON c.subject_role_id = d.id AND c.scope_kind = N'area' AND c.capability = N'admin' AND c.revoked_at IS NULL AND c.expires_at > @now
OPTION (MAXRECURSION 20);

SELECT N'5. held by somebody who leads' AS part, a.name AS group_name, k.name AS kind, COUNT(DISTINCT p.id) AS places,
       COUNT(DISTINCT CASE WHEN p.holders = 1 THEN p.id END) AS only_by_them, COUNT(DISTINCT CASE WHEN p.learned = 1 THEN p.id END) AS with_learning, COUNT(DISTINCT h.role_id) AS persons_who_lead
  FROM #holds h JOIN #place p ON p.id = h.access_id JOIN #leads l ON l.person_id = h.role_id AND l.area_id = p.area_id JOIN #kind k ON k.kind = p.kind JOIN app.area a ON a.id = p.area_id
 GROUP BY a.id, a.name, k.kind, k.name
 ORDER BY a.name, k.kind;

DROP TABLE #leads; DROP TABLE #root; DROP TABLE #another; DROP TABLE #holds; DROP TABLE #place; DROP TABLE #kind; DROP TABLE #class;
