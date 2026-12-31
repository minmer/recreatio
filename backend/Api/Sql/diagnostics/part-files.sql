/* FILES IN PARTS THAT ARE ONLY FOR ONE GROUP (2026-12-30, Pages/PageFiles.cs). To be read before the new service goes online.

   Read-only: it changes nothing (it only fills temporary tables of its own) and shows counts, addresses of pages, names of groups and the
   ids of files, no contents, no names of files and none of persons.

   The new service gives a file that only parts for a group show only to this group, and to whoever may change the page of the file. The
   same file in a public place stays public there and everywhere, whoever leads that place. A file that stands nowhere on pages (uploaded
   and not used, or shown in a knowledge world, a mail, another site) is given out as today and is in no list here.

     1. counts.
     2. files somebody sees today with their address and would no longer see: one row per place that shows them.
          seen_today_by   everybody: the page is public. whoever opens the page: it has limited access.
          place           group part:   the people of this group go on seeing it.
                          hidden part:  a part for this group on a page in the bin, or the part or its page is blocked after a report. Nobody
                                        sees it there now; the group does as soon as the page or the part is back.
                          last place:   it was taken out of its last part for this group (known from migration 0170 on); the group goes on
                                        seeing it.
                          limited page: whoever opens that page goes on seeing it there.
                          card:         whoever reads the group goes on seeing it there.
                          public place: it stands there, but the file belongs to a page with limited access that nobody who leads this place
                                        can open. The picture is missing there today already; page-files.sql names those, too.
     3. files in a part for one group that stay public, because a public place shows them, too: one row per part and public place.
     4. sealed pages with a part for one group that have not told yet which files stand where. The service cannot read them, so their files
        go to everybody the page opens for, as today, until the page has been saved once by the new app: renew its key in the tree of
        addresses, or change something in its parts. An older app that saves the page later puts it back on this list.

   Not looked at in 1 to 3: files of the pages of list 4, of sealed pages without such a part that have told nothing, and of pages in the bin;
   and files that are blocked after a report, themselves, with their page, or because only blocked parts show them.

   page-files.sql is the older question (pages with limited access) and stays beside it.
   Works on SQL Server 2012/2014, before and after migrations 0169 and 0170. Outside the embedded migration directory: it runs only when you
   start it. A thousand files and several MB of pages take seconds. */
SET NOCOUNT ON;

DECLARE @now datetimeoffset = SYSDATETIMEOFFSET(), @places bit = CASE WHEN OBJECT_ID(N'app.page_file_place', N'U') IS NULL THEN 0 ELSE 1 END;

/* Pages: do they open for everybody? `later`: the page for afterwards before the end. `bin`: the bare `deleted_at` is the one of app.slug
   from 0169 on, before that the empty one of the line around it. `whole`: the service cannot tell what is shown there. */
SELECT s.id, s.path,
       CASE WHEN EXISTS (SELECT 1 FROM app.slug_area la WHERE la.slug_id = s.id) THEN 1 ELSE 0 END AS bound,
       CASE WHEN EXISTS (SELECT 1 FROM app.area_profile lp LEFT JOIN app.calendar_item li ON li.id = lp.item_id
                          WHERE lp.after_slug_id = s.id AND lp.archived_at IS NULL AND (li.ends_at IS NULL OR li.ends_at >= @now)) THEN 1 ELSE 0 END AS later,
       CASE WHEN EXISTS (SELECT 1 FROM (SELECT CAST(NULL AS datetimeoffset(7)) AS deleted_at) nobin
                          WHERE EXISTS (SELECT 1 FROM app.slug WHERE id = s.id AND deleted_at IS NOT NULL)) THEN 1 ELSE 0 END AS bin,
       CASE WHEN s.page_seal IS NOT NULL OR LEFT(s.path, 14) = N'removed-files/' THEN 1 ELSE 0 END AS whole,
       CASE WHEN s.page_seal IS NOT NULL THEN 1 ELSE 0 END AS sealed,
       CASE WHEN EXISTS (SELECT 1 FROM app.takedown d WHERE d.item_at IS NULL AND d.item_kind = N'page' AND d.item_id = s.id) THEN 1 ELSE 0 END AS blocked
INTO #page FROM app.slug s;

/* Where a file stands: found in a text, told by a sealed page, or its last place. */
CREATE TABLE #found (file_id uniqueidentifier NOT NULL, slug_id uniqueidentifier NOT NULL, part_id uniqueidentifier NULL, area_id uniqueidentifier NULL, blocked int NOT NULL, named int NOT NULL);
CREATE TABLE #left (file_id uniqueidentifier NOT NULL, slug_id uniqueidentifier NOT NULL, area_id uniqueidentifier NOT NULL);

SELECT p.id AS part_id, p.slug_id, p.audience_area_id AS area_id,
       CASE WHEN EXISTS (SELECT 1 FROM app.takedown d WHERE d.item_at IS NULL
                          AND ((d.item_kind IN (N'part', N'form') AND d.item_id = p.module_id) OR (d.item_kind = N'part' AND d.item_id = p.id)
                               OR (d.item_kind = N'part' AND EXISTS (SELECT 1 FROM app.slug_part b WHERE b.id = d.item_id AND b.module_id = p.module_id)))) THEN 1 ELSE 0 END AS blocked
INTO #part FROM app.slug_part p;

IF @places = 1 EXEC (N'
UPDATE g SET whole = 0 FROM #page g WHERE g.sealed = 1 AND LEFT(g.path, 14) <> N''removed-files/''
   AND (SELECT COUNT(*) FROM app.page_file_place k WHERE k.slug_id = g.id AND k.file_id IS NULL) = 5;
INSERT INTO #found
SELECT n.file_id, n.slug_id, n.part_id, p.area_id, COALESCE(p.blocked, 0), 1
  FROM app.page_file_place n JOIN #page g ON g.id = n.slug_id AND g.sealed = 1 LEFT JOIN #part p ON p.part_id = n.part_id AND p.slug_id = n.slug_id
 WHERE n.place <> N''gone'' AND n.file_id IS NOT NULL AND (n.part_id IS NULL OR p.part_id IS NOT NULL);
INSERT INTO #left SELECT n.file_id, n.slug_id, n.area_id FROM app.page_file_place n WHERE n.place = N''gone'';');

/* Every text on a page that names files; the module wins over what stands at its place. In small letters and compared letter by letter:
   the ordinary comparison of long texts takes minutes. */
SELECT IDENTITY(int, 1, 1) AS id, y.slug_id, y.part_id, y.area_id, y.blocked, y.t, CHARINDEX(N'page-image', y.t) AS pos INTO #text FROM (
    SELECT x.slug_id, x.part_id, x.area_id, x.blocked, LOWER(x.t) COLLATE Latin1_General_BIN2 AS t FROM (
        SELECT p.slug_id, p.id AS part_id, q.area_id, COALESCE(m.config, p.config) AS t, q.blocked
          FROM app.slug_part p JOIN #part q ON q.part_id = p.id LEFT JOIN app.module m ON m.id = p.module_id
        UNION ALL SELECT p.slug_id, p.id, p.audience_area_id, p.layout, 0 FROM app.slug_part p
        UNION ALL SELECT s.id, NULL, NULL, s.page_theme, 0 FROM app.slug s
        UNION ALL SELECT s.id, NULL, NULL, s.page_logic, 0 FROM app.slug s
        UNION ALL SELECT s.id, NULL, NULL, s.page_subject, 0 FROM app.slug s
        UNION ALL SELECT m.slug_id, NULL, NULL, m.menu, 0 FROM app.slug_menu m
        UNION ALL SELECT u.slug_id, NULL, NULL, m.menu, 0 FROM app.slug_menu u JOIN app.slug_menu m ON m.slug_id = u.uses_slug_id WHERE u.menu IS NULL
    ) x WHERE x.t IS NOT NULL
) y
WHERE CHARINDEX(N'page-image', y.t) > 0;

/* From one name to the next, in all texts at once. `named`: as page-image:<id>, not only by an address copied into a text. */
DECLARE @more int = 1;
WHILE @more > 0
BEGIN
    INSERT INTO #found
    SELECT f.file_id, t.slug_id, t.part_id, t.area_id, t.blocked, CASE WHEN SUBSTRING(t.t, t.pos + 10, 1) = N':' THEN 1 ELSE 0 END
    FROM #text t CROSS APPLY (SELECT TRY_CONVERT(uniqueidentifier, SUBSTRING(t.t, t.pos + 11, 36)) AS file_id) f
    WHERE t.pos > 0 AND SUBSTRING(t.t, t.pos + 10, 1) IN (N':', N'/') AND f.file_id IS NOT NULL;
    UPDATE #text SET pos = CHARINDEX(N'page-image', t, pos + 10) WHERE pos > 0;
    SELECT @more = COUNT(*) FROM #text WHERE pos > 0;
END;

SELECT i.id AS file_id, i.slug_id AS home, CASE WHEN h.bound = 1 OR h.later = 1 THEN 1 ELSE 0 END AS limited, 0 AS narrow
INTO #file FROM app.page_image i JOIN #page h ON h.id = i.slug_id
WHERE h.whole = 0 AND h.bin = 0 AND h.blocked = 0
  AND NOT EXISTS (SELECT 1 FROM app.takedown d WHERE d.item_at IS NULL AND d.item_kind = N'file' AND d.item_id = i.id);

SELECT a.file_id, a.slug_id, a.part_id, a.area_id, a.blocked, MAX(a.named) AS named
INTO #at FROM #found a JOIN #file f ON f.file_id = a.file_id
GROUP BY a.file_id, a.slug_id, a.part_id, a.area_id, a.blocked;
CREATE CLUSTERED INDEX ix_at ON #at (file_id, slug_id);

/* What only blocked parts show goes to nobody, today and tomorrow. (Of a sealed page the service cannot say that.) */
DELETE f FROM #file f
WHERE EXISTS (SELECT 1 FROM #at a JOIN #page p ON p.id = a.slug_id WHERE a.file_id = f.file_id AND a.blocked = 1 AND a.named = 1 AND p.sealed = 0)
  AND NOT EXISTS (SELECT 1 FROM #at a JOIN #page p ON p.id = a.slug_id WHERE a.file_id = f.file_id AND a.blocked = 0 AND a.named = 1 AND p.bin = 0 AND p.blocked = 0)
  AND NOT EXISTS (SELECT 1 FROM app.area_profile c WHERE c.image_id = f.file_id
                     AND NOT EXISTS (SELECT 1 FROM app.takedown d WHERE d.item_at IS NULL AND d.item_kind = N'event' AND d.item_id = c.area_id));

/* `narrow`: its page does not show it to everybody it opens for, and a part for a group names it, here or elsewhere, or was the last to. Also
   a part that shows it to nobody now (blocked, or its page in the bin): the file does not go to everybody because its part is gone for a while. */
UPDATE f SET narrow = 1 FROM #file f
WHERE NOT EXISTS (SELECT 1 FROM #at a WHERE a.file_id = f.file_id AND a.slug_id = f.home AND a.area_id IS NULL AND a.blocked = 0)
  AND (EXISTS (SELECT 1 FROM #at a WHERE a.file_id = f.file_id AND a.area_id IS NOT NULL)
       OR EXISTS (SELECT 1 FROM #left l WHERE l.file_id = f.file_id));

/* The public places that show them. `ok`: so everybody gets the file. A file of a public page: always. */
CREATE TABLE #shown (kind nvarchar(10) NOT NULL, place uniqueidentifier NOT NULL, file_id uniqueidentifier NOT NULL, ok bit NOT NULL);

INSERT INTO #shown
SELECT DISTINCT N'page', a.slug_id, a.file_id, CASE WHEN f.limited = 0 THEN 1 ELSE 0 END
FROM #at a JOIN #file f ON f.file_id = a.file_id JOIN #page p ON p.id = a.slug_id
WHERE a.area_id IS NULL AND a.blocked = 0 AND p.bound = 0 AND p.later = 0 AND p.bin = 0 AND p.blocked = 0 AND (f.limited = 0 OR a.named = 1);

SELECT p.area_id, p.image_id AS file_id, p.slug_id AS main_id,
       CASE WHEN EXISTS (SELECT 1 FROM #page m WHERE m.id = p.slug_id AND m.bound = 0 AND m.later = 0 AND m.bin = 0)
              OR EXISTS (SELECT 1 FROM app.area a JOIN app.area_epoch e ON e.area_id = a.id AND e.key_public IS NOT NULL
                          WHERE a.id = p.card_area_id AND a.public_level <> N'none') THEN 1 ELSE 0 END AS goes_out
INTO #card FROM app.area_profile p JOIN #file f ON f.file_id = p.image_id
WHERE NOT EXISTS (SELECT 1 FROM app.takedown d WHERE d.item_at IS NULL AND d.item_kind = N'event' AND d.item_id = p.area_id);

INSERT INTO #shown
SELECT N'card', c.area_id, c.file_id, CASE WHEN f.limited = 0 THEN 1 ELSE 0 END
FROM #card c JOIN #file f ON f.file_id = c.file_id WHERE c.goes_out = 1;

/* A file of a page with limited access is public in another place only if somebody who leads that place can open the page: as today.
   Who leads a page: the nearest claimed address, itself or above. */
SELECT s.id AS slug_id, up.role_id INTO #leader
FROM app.slug s
CROSS APPLY (SELECT TOP 1 u.claimed_by_role_id AS role_id FROM app.slug u
              WHERE u.claimed_by_role_id IS NOT NULL AND (u.path = s.path OR LEFT(s.path, LEN(u.path) + 1) = u.path + N'/')
              ORDER BY LEN(u.path) DESC) up
WHERE s.id IN (SELECT place FROM #shown WHERE ok = 0 UNION SELECT f.home FROM #file f JOIN #shown x ON x.file_id = f.file_id WHERE x.ok = 0);

/* `side` 1: roles that lead a place that shows a file. 2: roles that open a page with limited access. */
CREATE TABLE #hold (side tinyint NOT NULL, thing uniqueidentifier NOT NULL, role_id uniqueidentifier NOT NULL, depth int NOT NULL, PRIMARY KEY (side, thing, role_id));

SELECT DISTINCT f.home, h.later INTO #home FROM #file f JOIN #shown x ON x.file_id = f.file_id AND x.ok = 0 JOIN #page h ON h.id = f.home;

INSERT INTO #hold
SELECT DISTINCT x.side, x.thing, x.role_id, 0 FROM (
    SELECT 1 AS side, s.place AS thing, l.role_id FROM #shown s JOIN #leader l ON l.slug_id = s.place WHERE s.kind = N'page' AND s.ok = 0
    UNION ALL
    SELECT 1, s.place, c.subject_role_id FROM #shown s JOIN app.certificate c ON c.scope_kind = N'area' AND c.scope_id = s.place
     WHERE s.kind = N'card' AND s.ok = 0 AND c.capability = N'admin' AND c.revoked_at IS NULL AND c.expires_at > @now
    UNION ALL
    SELECT 2, h.home, l.role_id FROM #home h JOIN #leader l ON l.slug_id = h.home
    UNION ALL
    SELECT 2, h.home, c.subject_role_id FROM #home h JOIN app.slug_area w ON w.slug_id = h.home
      JOIN app.certificate c ON c.scope_kind = N'area' AND c.scope_id = w.area_id
     WHERE h.later = 0 AND c.capability IN (N'read', N'write', N'admin') AND c.revoked_at IS NULL AND c.expires_at > @now
    UNION ALL
    SELECT 2, h.home, r.role_id FROM #home h CROSS JOIN app.access_holder r JOIN app.access a ON a.id = r.access_id
     WHERE h.later = 0 AND r.until IS NULL AND a.revoked_at IS NULL AND a.status = N'active'
       AND (EXISTS (SELECT 1 FROM app.access_slug g WHERE g.access_id = a.id AND g.slug_id = h.home)
            OR a.area_id IN (SELECT w.area_id FROM app.slug_area w WHERE w.slug_id = h.home)
            OR EXISTS (SELECT 1 FROM app.access_role_area rx JOIN app.slug_area w ON w.area_id = rx.area_id WHERE rx.access_id = a.id AND w.slug_id = h.home))
) x JOIN app.role r ON r.id = x.role_id AND r.revoked_at IS NULL;

/* Whoever holds these roles, up to the accounts. */
DECLARE @depth int = 0;
SET @more = 1;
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

/* The same role leads the place and the page of the file; or one account leads the place and opens that page. */
UPDATE s SET ok = 1 FROM #shown s JOIN #file f ON f.file_id = s.file_id
WHERE s.ok = 0
  AND (EXISTS (SELECT 1 FROM #hold a JOIN #leader l ON l.slug_id = f.home AND l.role_id = a.role_id WHERE a.side = 1 AND a.thing = s.place AND a.depth = 0)
       OR EXISTS (SELECT 1 FROM #hold a JOIN app.account acc ON acc.person_role_id = a.role_id AND acc.disabled_at IS NULL
                   JOIN #hold b ON b.side = 2 AND b.thing = f.home AND b.role_id = a.role_id
                  WHERE a.side = 1 AND a.thing = s.place));

/* The parts for one group that show them. `hidden`: to nobody now. */
SELECT a.file_id, a.slug_id, a.part_id, a.area_id, MAX(CASE WHEN a.blocked = 1 OR p.bin = 1 OR p.blocked = 1 THEN 1 ELSE 0 END) AS hidden INTO #group
FROM #at a JOIN #page p ON p.id = a.slug_id WHERE a.area_id IS NOT NULL GROUP BY a.file_id, a.slug_id, a.part_id, a.area_id;

/* A file is public when one public place gives it to everybody. */
SELECT f.file_id, f.home, f.limited, f.narrow, CASE WHEN EXISTS (SELECT 1 FROM #shown s WHERE s.file_id = f.file_id AND s.ok = 1) THEN 1 ELSE 0 END AS open_,
       CASE WHEN EXISTS (SELECT 1 FROM #shown s WHERE s.file_id = f.file_id) THEN 1 ELSE 0 END AS in_public,
       CASE WHEN EXISTS (SELECT 1 FROM #group g WHERE g.file_id = f.file_id AND g.hidden = 0) THEN 1 ELSE 0 END AS in_group
INTO #end FROM #file f;

/* Sealed pages with a part for one group that have not told. */
SELECT p.id, p.path, (SELECT COUNT(*) FROM #part q WHERE q.slug_id = p.id AND q.area_id IS NOT NULL) AS group_parts,
       (SELECT COUNT(*) FROM app.page_image i WHERE i.slug_id = p.id) AS files
INTO #untold FROM #page p
WHERE p.sealed = 1 AND p.whole = 1 AND p.bin = 0 AND EXISTS (SELECT 1 FROM #part q WHERE q.slug_id = p.id AND q.area_id IS NOT NULL);

SELECT N'1. counts' AS section, COUNT(*) AS files,
       COALESCE(SUM(CASE WHEN e.narrow = 1 AND e.open_ = 0 THEN 1 ELSE 0 END), 0) AS no_longer_for_all_who_see_them_today,
       COALESCE(SUM(CASE WHEN e.narrow = 1 AND e.open_ = 0 AND e.in_public = 1 THEN 1 ELSE 0 END), 0) AS missing_in_a_public_place,
       COALESCE(SUM(CASE WHEN e.open_ = 1 AND e.in_group = 1 THEN 1 ELSE 0 END), 0) AS in_a_group_part_and_public,
       (SELECT COUNT(*) FROM #untold) AS sealed_pages_to_save_once
FROM #end e;

SELECT N'2. no longer' AS section, e.file_id, h.path AS file_belongs_to, CASE WHEN e.limited = 1 THEN N'whoever opens the page' ELSE N'everybody' END AS seen_today_by,
       w.place, w.shown_on, w.part_kind, w.part_position, w.group_id, w.group_name
FROM #end e JOIN #page h ON h.id = e.home
OUTER APPLY (
    SELECT CASE WHEN g.hidden = 1 THEN N'hidden part' ELSE N'group part' END AS place, p.path AS shown_on, COALESCE(m.kind, sp.kind) AS part_kind, sp.position AS part_position, g.area_id AS group_id,
           CASE WHEN ar.personal_role_id IS NULL THEN ar.name ELSE N'(of one person)' END AS group_name
      FROM #group g JOIN #page p ON p.id = g.slug_id JOIN app.slug_part sp ON sp.id = g.part_id LEFT JOIN app.module m ON m.id = sp.module_id JOIN app.area ar ON ar.id = g.area_id
     WHERE g.file_id = e.file_id
    UNION ALL
    SELECT N'last place', p.path, NULL, NULL, l.area_id, CASE WHEN ar.personal_role_id IS NULL THEN ar.name ELSE N'(of one person)' END
      FROM #left l LEFT JOIN #page p ON p.id = l.slug_id LEFT JOIN app.area ar ON ar.id = l.area_id
     WHERE l.file_id = e.file_id AND NOT EXISTS (SELECT 1 FROM #group g WHERE g.file_id = e.file_id)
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
WHERE e.narrow = 1 AND e.open_ = 0
ORDER BY file_belongs_to, e.file_id, place, w.shown_on;

SELECT N'3. stay public' AS section, e.file_id, h.path AS file_belongs_to, p.path AS part_on, COALESCE(m.kind, sp.kind) AS part_kind, sp.position AS part_position,
       g.area_id AS group_id, CASE WHEN ar.personal_role_id IS NULL THEN ar.name ELSE N'(of one person)' END AS group_name,
       s.kind AS public_place, COALESCE(sh.path, cm.path, N'(a card without a page)') AS public_on
FROM #end e JOIN #page h ON h.id = e.home JOIN #group g ON g.file_id = e.file_id AND g.hidden = 0 JOIN #page p ON p.id = g.slug_id
JOIN app.slug_part sp ON sp.id = g.part_id LEFT JOIN app.module m ON m.id = sp.module_id JOIN app.area ar ON ar.id = g.area_id
JOIN #shown s ON s.file_id = e.file_id AND s.ok = 1
LEFT JOIN #page sh ON s.kind = N'page' AND sh.id = s.place
LEFT JOIN #card c ON s.kind = N'card' AND c.area_id = s.place AND c.file_id = s.file_id LEFT JOIN #page cm ON cm.id = c.main_id
ORDER BY part_on, part_position, e.file_id, public_place, public_on;

SELECT N'4. save once' AS section, u.path, u.group_parts, u.files FROM #untold u ORDER BY u.path;

DROP TABLE #page, #found, #left, #part, #text, #file, #at, #shown, #card, #leader, #hold, #home, #end, #group, #untold;
