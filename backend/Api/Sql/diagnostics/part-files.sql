/* FILES IN PARTS THAT ARE ONLY FOR ONE GROUP (2026-12-30, Pages/PageFiles.cs). To be read before the new service goes online.

   Read-only: it changes nothing (it only fills temporary tables of its own) and shows counts, addresses of pages, names of groups and the
   ids of files, no contents, no names of files and none of persons.

   The new service gives a file that its page does not show to everybody only to those who see a place that shows it, and to whoever may
   change its page. What a public place shows stays public.

     1. counts.
     2. files somebody sees today with their address and would no longer see: one row per place that shows them, or `nowhere`.
          seen_today_by   everybody: the page is public. whoever opens the page: it has limited access.
          place           group part:   the people of this group go on seeing it there.
                          limited page: whoever opens that page goes on seeing it there.
                          card:         whoever reads the group goes on seeing it there.
                          public place: a public page or card shows it, but nobody who leads that place belongs to the group or may change
                                        the page of the file. THE PICTURE IS MISSING THERE: choose it anew from the page's own files. (Of a
                                        page with limited access it can be missing already today; page-files.sql names those.)
                          nowhere:      uploaded and not used, or its part was removed. Whoever may change the page goes on seeing it.
     3. files in a part for one group that stay public, because a public place shows them, too: one row per part and public place.

   Not looked at: sealed pages, pages in the bin, and what is blocked after a report.

   page-files.sql is the older question (pages with limited access) and stays beside it.
   Works on SQL Server 2012/2014, before and after migration 0169. Outside the embedded migration directory: it runs only when you start it. */
SET NOCOUNT ON;

DECLARE @now datetimeoffset = SYSDATETIMEOFFSET();

/* Pages: do they open for everybody? `later`: the page for afterwards before the end. `bin`: the bare `deleted_at` is the one of app.slug
   from 0169 on, before that the empty one of the line around it. `whole`: the service cannot tell what is shown there. */
SELECT s.id, s.path,
       CASE WHEN EXISTS (SELECT 1 FROM app.slug_area la WHERE la.slug_id = s.id) THEN 1 ELSE 0 END AS bound,
       CASE WHEN EXISTS (SELECT 1 FROM app.area_profile lp LEFT JOIN app.calendar_item li ON li.id = lp.item_id
                          WHERE lp.after_slug_id = s.id AND lp.archived_at IS NULL AND (li.ends_at IS NULL OR li.ends_at >= @now)) THEN 1 ELSE 0 END AS later,
       CASE WHEN EXISTS (SELECT 1 FROM (SELECT CAST(NULL AS datetimeoffset(7)) AS deleted_at) nobin
                          WHERE EXISTS (SELECT 1 FROM app.slug WHERE id = s.id AND deleted_at IS NOT NULL)) THEN 1 ELSE 0 END AS bin,
       CASE WHEN s.page_seal IS NOT NULL OR LEFT(s.path, 14) = N'removed-files/' THEN 1 ELSE 0 END AS whole,
       CASE WHEN EXISTS (SELECT 1 FROM app.takedown d WHERE d.item_at IS NULL AND d.item_kind = N'page' AND d.item_id = s.id) THEN 1 ELSE 0 END AS blocked
INTO #page FROM app.slug s;

SELECT i.id AS file_id, i.slug_id AS home, CASE WHEN h.bound = 1 OR h.later = 1 THEN 1 ELSE 0 END AS limited, 0 AS wide, 0 AS strict, 0 AS only_blocked
INTO #file FROM app.page_image i JOIN #page h ON h.id = i.slug_id
WHERE h.whole = 0 AND h.bin = 0 AND h.blocked = 0
  AND NOT EXISTS (SELECT 1 FROM app.takedown d WHERE d.item_at IS NULL AND d.item_kind = N'file' AND d.item_id = i.id);

/* Every text on a page that names files; the module wins over what stands at its place. */
SELECT x.slug_id, x.part_id, x.area_id, x.blocked, x.t INTO #text FROM (
    SELECT p.slug_id, p.id AS part_id, p.audience_area_id AS area_id, COALESCE(m.config, p.config) AS t,
           CASE WHEN EXISTS (SELECT 1 FROM app.takedown d WHERE d.item_at IS NULL
                              AND ((d.item_kind IN (N'part', N'form') AND d.item_id = p.module_id) OR (d.item_kind = N'part' AND d.item_id = p.id)
                                   OR (d.item_kind = N'part' AND EXISTS (SELECT 1 FROM app.slug_part b WHERE b.id = d.item_id AND b.module_id = p.module_id)))) THEN 1 ELSE 0 END AS blocked
      FROM app.slug_part p LEFT JOIN app.module m ON m.id = p.module_id
    UNION ALL SELECT p.slug_id, p.id, p.audience_area_id, p.layout, 0 FROM app.slug_part p
    UNION ALL SELECT s.id, NULL, NULL, s.page_theme, 0 FROM app.slug s
    UNION ALL SELECT s.id, NULL, NULL, s.page_logic, 0 FROM app.slug s
    UNION ALL SELECT s.id, NULL, NULL, s.page_subject, 0 FROM app.slug s
    UNION ALL SELECT m.slug_id, NULL, NULL, m.menu, 0 FROM app.slug_menu m
    UNION ALL SELECT u.slug_id, NULL, NULL, m.menu, 0 FROM app.slug_menu u JOIN app.slug_menu m ON m.slug_id = u.uses_slug_id WHERE u.menu IS NULL
) x
WHERE x.t LIKE N'%page-image[:/]%';

/* Where each file stands. `named`: as page-image:<id>, not only by an address copied into a text. */
SELECT f.file_id, t.slug_id, t.part_id, t.area_id, t.blocked,
       MAX(CASE WHEN t.t COLLATE Latin1_General_CI_AS LIKE N'%page-image:' + CONVERT(nvarchar(36), f.file_id) + N'%' THEN 1 ELSE 0 END) AS named
INTO #at FROM #file f JOIN #text t ON t.t COLLATE Latin1_General_CI_AS LIKE N'%page-image[:/]' + CONVERT(nvarchar(36), f.file_id) + N'%'
GROUP BY f.file_id, t.slug_id, t.part_id, t.area_id, t.blocked;

UPDATE f SET
    wide   = CASE WHEN EXISTS (SELECT 1 FROM #at a WHERE a.file_id = f.file_id AND a.slug_id = f.home AND a.area_id IS NULL AND a.blocked = 0) THEN 1 ELSE 0 END,
    strict = CASE WHEN EXISTS (SELECT 1 FROM #at a WHERE a.file_id = f.file_id AND a.slug_id = f.home AND a.area_id IS NOT NULL) THEN 1 ELSE 0 END,
    only_blocked = CASE WHEN EXISTS (SELECT 1 FROM #at a WHERE a.file_id = f.file_id AND a.slug_id = f.home AND a.area_id IS NULL AND a.blocked = 1)
                         AND NOT EXISTS (SELECT 1 FROM #at a WHERE a.file_id = f.file_id AND a.blocked = 0) THEN 1 ELSE 0 END
FROM #file f;
DELETE FROM #file WHERE only_blocked = 1;
UPDATE #file SET strict = 0 WHERE wide = 1;

/* The public places that show them. `ok`: by somebody who may, so everybody gets the file. */
CREATE TABLE #shown (kind nvarchar(10) NOT NULL, place uniqueidentifier NOT NULL, file_id uniqueidentifier NOT NULL, ok bit NOT NULL);

INSERT INTO #shown
SELECT DISTINCT N'page', a.slug_id, a.file_id, CASE WHEN f.limited = 0 AND f.wide = 1 THEN 1 ELSE 0 END
FROM #at a JOIN #file f ON f.file_id = a.file_id JOIN #page p ON p.id = a.slug_id
WHERE a.area_id IS NULL AND a.blocked = 0 AND p.bound = 0 AND p.later = 0 AND p.bin = 0 AND p.blocked = 0 AND (f.limited = 0 OR a.named = 1);

SELECT p.area_id, p.image_id AS file_id, p.slug_id AS main_id,
       CASE WHEN EXISTS (SELECT 1 FROM #page m WHERE m.id = p.slug_id AND m.bound = 0 AND m.later = 0 AND m.bin = 0)
              OR EXISTS (SELECT 1 FROM app.area a JOIN app.area_epoch e ON e.area_id = a.id AND e.key_public IS NOT NULL
                          WHERE a.id = p.card_area_id AND a.public_level <> N'none') THEN 1 ELSE 0 END AS goes_out
INTO #card FROM app.area_profile p JOIN #file f ON f.file_id = p.image_id
WHERE NOT EXISTS (SELECT 1 FROM app.takedown d WHERE d.item_at IS NULL AND d.item_kind = N'event' AND d.item_id = p.area_id);

INSERT INTO #shown
SELECT N'card', c.area_id, c.file_id, CASE WHEN (f.limited = 0 AND f.wide = 1) OR (f.wide = 0 AND c.main_id = f.home) THEN 1 ELSE 0 END
FROM #card c JOIN #file f ON f.file_id = c.file_id WHERE c.goes_out = 1;

/* Who leads a page: the nearest claimed address, itself or above. */
SELECT s.id AS slug_id, up.role_id INTO #leader
FROM app.slug s
CROSS APPLY (SELECT TOP 1 u.claimed_by_role_id AS role_id FROM app.slug u
              WHERE u.claimed_by_role_id IS NOT NULL AND (u.path = s.path OR LEFT(s.path, LEN(u.path) + 1) = u.path + N'/')
              ORDER BY LEN(u.path) DESC) up
WHERE s.id IN (SELECT place FROM #shown UNION SELECT f.home FROM #file f JOIN #shown x ON x.file_id = f.file_id);

/* `side` 1: roles that lead a place that shows a file. 2: roles that open a page with limited access. 3: roles that read a group. 4: roles that lead the page of a file. */
CREATE TABLE #hold (side tinyint NOT NULL, thing uniqueidentifier NOT NULL, role_id uniqueidentifier NOT NULL, depth int NOT NULL, PRIMARY KEY (side, thing, role_id));

SELECT DISTINCT f.home, h.later, f.limited INTO #home FROM #file f JOIN #shown x ON x.file_id = f.file_id AND x.ok = 0 JOIN #page h ON h.id = f.home;

INSERT INTO #hold
SELECT DISTINCT x.side, x.thing, x.role_id, 0 FROM (
    SELECT 1 AS side, s.place AS thing, l.role_id FROM #shown s JOIN #leader l ON l.slug_id = s.place WHERE s.kind = N'page' AND s.ok = 0
    UNION ALL
    SELECT 1, s.place, c.subject_role_id FROM #shown s JOIN app.certificate c ON c.scope_kind = N'area' AND c.scope_id = s.place
     WHERE s.kind = N'card' AND s.ok = 0 AND c.capability = N'admin' AND c.revoked_at IS NULL AND c.expires_at > @now
    UNION ALL
    SELECT 4, h.home, l.role_id FROM #home h JOIN #leader l ON l.slug_id = h.home
    UNION ALL
    SELECT 2, h.home, l.role_id FROM #home h JOIN #leader l ON l.slug_id = h.home WHERE h.limited = 1
    UNION ALL
    SELECT 2, h.home, c.subject_role_id FROM #home h JOIN app.slug_area w ON w.slug_id = h.home
      JOIN app.certificate c ON c.scope_kind = N'area' AND c.scope_id = w.area_id
     WHERE h.later = 0 AND c.capability IN (N'read', N'write', N'admin') AND c.revoked_at IS NULL AND c.expires_at > @now
    UNION ALL
    SELECT 2, h.home, r.role_id FROM #home h CROSS JOIN app.access_holder r JOIN app.access a ON a.id = r.access_id
     WHERE h.later = 0 AND h.limited = 1 AND r.until IS NULL AND a.revoked_at IS NULL AND a.status = N'active'
       AND (EXISTS (SELECT 1 FROM app.access_slug g WHERE g.access_id = a.id AND g.slug_id = h.home)
            OR a.area_id IN (SELECT w.area_id FROM app.slug_area w WHERE w.slug_id = h.home)
            OR EXISTS (SELECT 1 FROM app.access_role_area rx JOIN app.slug_area w ON w.area_id = rx.area_id WHERE rx.access_id = a.id AND w.slug_id = h.home))
    UNION ALL
    SELECT 3, c.scope_id, c.subject_role_id FROM app.certificate c
     WHERE c.scope_kind = N'area' AND c.capability IN (N'read', N'write', N'admin') AND c.revoked_at IS NULL AND c.expires_at > @now
       AND c.scope_id IN (SELECT a.area_id FROM #at a JOIN #file f ON f.file_id = a.file_id AND f.strict = 1 AND a.slug_id = f.home JOIN #shown s ON s.file_id = f.file_id)
) x JOIN app.role r ON r.id = x.role_id AND r.revoked_at IS NULL;

/* Whoever holds these roles, up to the accounts. */
DECLARE @depth int = 0, @more int = 1;
WHILE @more > 0 AND @depth < 32
BEGIN
    INSERT INTO #hold
    SELECT DISTINCT h.side, h.thing, e.from_role_id, @depth + 1
    FROM #hold h
    JOIN app.role_edge e ON e.to_role_id = h.role_id AND e.edge_kind = N'holds' AND e.revoked_at IS NULL AND (e.expires_at IS NULL OR e.expires_at > @now)
    JOIN app.role r ON r.id = e.from_role_id AND r.revoked_at IS NULL
    WHERE h.depth = @depth AND NOT EXISTS (SELECT 1 FROM #hold had WHERE had.side = h.side AND had.thing = h.thing AND had.role_id = e.from_role_id);
    SET @more = @@ROWCOUNT;
    SET @depth = @depth + 1;
END;

/* The same role leads the place and the page of the file. */
UPDATE s SET ok = 1 FROM #shown s JOIN #file f ON f.file_id = s.file_id
WHERE s.ok = 0 AND EXISTS (SELECT 1 FROM #hold a JOIN #leader l ON l.slug_id = f.home AND l.role_id = a.role_id WHERE a.side = 1 AND a.thing = s.place AND a.depth = 0);

/* In no part for a group, and its page is public: a picture that was taken over stays where it is shown. */
UPDATE s SET ok = 1 FROM #shown s JOIN #file f ON f.file_id = s.file_id
WHERE s.ok = 0 AND f.strict = 0 AND f.limited = 0 AND EXISTS (SELECT 1 FROM #hold a WHERE a.side = 1 AND a.thing = s.place AND a.depth = 0);

/* One account that leads the place and leads the page of the file, too; or opens that page, and for a file in a part for a group reads this group. */
UPDATE s SET ok = 1 FROM #shown s JOIN #file f ON f.file_id = s.file_id
WHERE s.ok = 0 AND EXISTS (
    SELECT 1 FROM #hold a JOIN app.account acc ON acc.person_role_id = a.role_id AND acc.disabled_at IS NULL
    WHERE a.side = 1 AND a.thing = s.place
      AND (EXISTS (SELECT 1 FROM #hold b WHERE b.side = 4 AND b.thing = f.home AND b.role_id = a.role_id)
           OR ((f.limited = 0 OR EXISTS (SELECT 1 FROM #hold b WHERE b.side = 2 AND b.thing = f.home AND b.role_id = a.role_id))
               AND (f.strict = 0 OR EXISTS (SELECT 1 FROM #hold b JOIN #at t ON t.area_id = b.thing AND t.file_id = f.file_id AND t.slug_id = f.home
                                             WHERE b.side = 3 AND b.role_id = a.role_id)))));

/* The parts for one group that show them, on pages that are not in the bin. */
SELECT DISTINCT a.file_id, a.slug_id, a.part_id, a.area_id INTO #group
FROM #at a JOIN #page p ON p.id = a.slug_id WHERE a.area_id IS NOT NULL AND a.blocked = 0 AND p.bin = 0;

/* A file is public when one public place gives it to everybody. */
SELECT f.file_id, f.home, f.limited, f.wide, CASE WHEN EXISTS (SELECT 1 FROM #shown s WHERE s.file_id = f.file_id AND s.ok = 1) THEN 1 ELSE 0 END AS open_,
       CASE WHEN EXISTS (SELECT 1 FROM #shown s WHERE s.file_id = f.file_id) THEN 1 ELSE 0 END AS in_public,
       CASE WHEN EXISTS (SELECT 1 FROM #group g WHERE g.file_id = f.file_id) THEN 1 ELSE 0 END AS in_group
INTO #end FROM #file f;

SELECT N'1. counts' AS section, COUNT(*) AS files,
       COALESCE(SUM(CASE WHEN e.wide = 0 AND e.open_ = 0 THEN 1 ELSE 0 END), 0) AS no_longer_for_all_who_see_them_today,
       COALESCE(SUM(CASE WHEN e.wide = 0 AND e.open_ = 0 AND e.in_public = 1 THEN 1 ELSE 0 END), 0) AS missing_in_a_public_place,
       COALESCE(SUM(CASE WHEN e.open_ = 1 AND e.in_group = 1 THEN 1 ELSE 0 END), 0) AS in_a_group_part_and_public
FROM #end e;

SELECT N'2. no longer' AS section, e.file_id, h.path AS file_belongs_to, CASE WHEN e.limited = 1 THEN N'whoever opens the page' ELSE N'everybody' END AS seen_today_by,
       COALESCE(w.place, N'nowhere') AS place, w.shown_on, w.part_kind, w.part_position, w.group_id, w.group_name
FROM #end e JOIN #page h ON h.id = e.home
OUTER APPLY (
    SELECT N'group part' AS place, p.path AS shown_on, COALESCE(m.kind, sp.kind) AS part_kind, sp.position AS part_position, g.area_id AS group_id,
           CASE WHEN ar.personal_role_id IS NULL THEN ar.name ELSE N'(of one person)' END AS group_name
      FROM #group g JOIN #page p ON p.id = g.slug_id JOIN app.slug_part sp ON sp.id = g.part_id LEFT JOIN app.module m ON m.id = sp.module_id JOIN app.area ar ON ar.id = g.area_id
     WHERE g.file_id = e.file_id
    UNION ALL
    SELECT DISTINCT N'limited page', p.path, NULL, NULL, NULL, NULL
      FROM #at a JOIN #page p ON p.id = a.slug_id
     WHERE a.file_id = e.file_id AND a.area_id IS NULL AND a.blocked = 0 AND a.slug_id <> e.home AND p.bin = 0 AND (p.bound = 1 OR p.later = 1)
    UNION ALL
    SELECT N'card', m.path, NULL, NULL, c.area_id, CASE WHEN ar.personal_role_id IS NULL THEN ar.name ELSE N'(of one person)' END
      FROM #card c JOIN app.area ar ON ar.id = c.area_id LEFT JOIN #page m ON m.id = c.main_id WHERE c.file_id = e.file_id AND c.goes_out = 0
    UNION ALL
    SELECT N'public place', COALESCE(p.path, m.path, N'(a card without a page)'), NULL, NULL, NULL, NULL
      FROM #shown s LEFT JOIN #page p ON s.kind = N'page' AND p.id = s.place
      LEFT JOIN #card c ON s.kind = N'card' AND c.area_id = s.place AND c.file_id = s.file_id LEFT JOIN #page m ON m.id = c.main_id
     WHERE s.file_id = e.file_id
) w
WHERE e.wide = 0 AND e.open_ = 0
ORDER BY file_belongs_to, e.file_id, place, w.shown_on;

SELECT N'3. stay public' AS section, e.file_id, h.path AS file_belongs_to, p.path AS part_on, COALESCE(m.kind, sp.kind) AS part_kind, sp.position AS part_position,
       g.area_id AS group_id, CASE WHEN ar.personal_role_id IS NULL THEN ar.name ELSE N'(of one person)' END AS group_name,
       s.kind AS public_place, COALESCE(sh.path, cm.path, N'(a card without a page)') AS public_on
FROM #end e JOIN #page h ON h.id = e.home JOIN #group g ON g.file_id = e.file_id JOIN #page p ON p.id = g.slug_id
JOIN app.slug_part sp ON sp.id = g.part_id LEFT JOIN app.module m ON m.id = sp.module_id JOIN app.area ar ON ar.id = g.area_id
JOIN #shown s ON s.file_id = e.file_id AND s.ok = 1
LEFT JOIN #page sh ON s.kind = N'page' AND sh.id = s.place
LEFT JOIN #card c ON s.kind = N'card' AND c.area_id = s.place AND c.file_id = s.file_id LEFT JOIN #page cm ON cm.id = c.main_id
ORDER BY part_on, part_position, e.file_id, public_place, public_on;

DROP TABLE #page, #file, #text, #at, #shown, #card, #leader, #hold, #home, #end, #group;
