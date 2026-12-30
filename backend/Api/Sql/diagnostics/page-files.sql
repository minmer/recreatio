/* FILES OF PAGES WITH LIMITED ACCESS THAT A PUBLIC PLACE SHOWS (2026-12-30, Pages/PageFiles.cs).

   Read-only: it changes nothing (it only fills temporary tables of its own) and shows counts and addresses of pages, no contents.

   A file of a page with limited access is given to everybody when a public page, the menu of a public page or a public card shows it AND
   somebody who leads that place can open the page the file belongs to. This script finds the files that are shown in such a place but
   where nobody who leads it can open that page: their picture is missing there.

     1. counts: how many such files there are, how many of them are given out, how many are not.
     2. the places with missing files: where they are shown, and the page they belong to.

   What to do with a row of 2: open the page in `shown_on` in the editor and choose the picture anew from its own files.

   Works on SQL Server 2012/2014. Outside the embedded migration directory: it runs only when you start it. */
SET NOCOUNT ON;

DECLARE @now datetimeoffset = SYSDATETIMEOFFSET();

/* Pages that do not open for everybody: bound to areas, or the page for afterwards before the end. */
SELECT s.id, CASE WHEN EXISTS (SELECT 1 FROM app.area_profile lp LEFT JOIN app.calendar_item li ON li.id = lp.item_id
                                WHERE lp.after_slug_id = s.id AND lp.archived_at IS NULL AND (li.ends_at IS NULL OR li.ends_at >= @now)) THEN 1 ELSE 0 END AS later
INTO #limited FROM app.slug s
WHERE EXISTS (SELECT 1 FROM app.slug_area la WHERE la.slug_id = s.id)
   OR EXISTS (SELECT 1 FROM app.area_profile lp LEFT JOIN app.calendar_item li ON li.id = lp.item_id
               WHERE lp.after_slug_id = s.id AND lp.archived_at IS NULL AND (li.ends_at IS NULL OR li.ends_at >= @now));

SELECT i.id AS file_id, i.slug_id AS home INTO #file FROM app.page_image i JOIN #limited l ON l.id = i.slug_id
WHERE NOT EXISTS (SELECT 1 FROM app.takedown d WHERE d.item_at IS NULL AND d.item_kind = N'page' AND d.item_id = i.slug_id);   /* blocked after a report: a decision, not a gap */

/* What public pages show: parts for everybody, their looks, maps, subjects and menus (their own or one they took over). */
SELECT x.slug_id, x.t INTO #text FROM (
    SELECT p.slug_id, COALESCE(m.config, p.config) AS t FROM app.slug_part p LEFT JOIN app.module m ON m.id = p.module_id
     WHERE p.audience_area_id IS NULL AND NOT EXISTS (SELECT 1 FROM app.takedown d WHERE d.item_at IS NULL AND d.item_kind = N'part' AND d.item_id = p.id)
    UNION ALL SELECT p.slug_id, p.layout FROM app.slug_part p
     WHERE p.audience_area_id IS NULL AND NOT EXISTS (SELECT 1 FROM app.takedown d WHERE d.item_at IS NULL AND d.item_kind = N'part' AND d.item_id = p.id)
    UNION ALL SELECT s.id, s.page_theme FROM app.slug s
    UNION ALL SELECT s.id, s.page_logic FROM app.slug s
    UNION ALL SELECT s.id, s.page_subject FROM app.slug s
    UNION ALL SELECT m.slug_id, m.menu FROM app.slug_menu m
    UNION ALL SELECT u.slug_id, m.menu FROM app.slug_menu u JOIN app.slug_menu m ON m.slug_id = u.uses_slug_id WHERE u.menu IS NULL
) x
WHERE x.t LIKE N'%page-image:%' AND NOT EXISTS (SELECT 1 FROM #limited l WHERE l.id = x.slug_id)
  AND NOT EXISTS (SELECT 1 FROM app.takedown d WHERE d.item_at IS NULL AND d.item_kind = N'page' AND d.item_id = x.slug_id);

CREATE TABLE #shown (kind nvarchar(10) NOT NULL, place uniqueidentifier NOT NULL, file_id uniqueidentifier NOT NULL, home uniqueidentifier NOT NULL, ok bit NOT NULL);

INSERT INTO #shown
SELECT DISTINCT N'page', t.slug_id, f.file_id, f.home, 0
FROM #file f JOIN #text t ON t.t COLLATE Latin1_General_CI_AS LIKE N'%page-image:' + CONVERT(nvarchar(36), f.file_id) + N'%';

INSERT INTO #shown
SELECT N'card', p.area_id, f.file_id, f.home, 0
FROM app.area_profile p JOIN #file f ON f.file_id = p.image_id
WHERE (p.slug_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM #limited l WHERE l.id = p.slug_id))
   OR EXISTS (SELECT 1 FROM app.area a JOIN app.area_epoch e ON e.area_id = a.id AND e.key_public IS NOT NULL
               WHERE a.id = p.card_area_id AND a.public_level <> N'none');

/* Who leads a page: the nearest claimed address, itself or above. */
SELECT s.id AS slug_id, up.role_id INTO #leader
FROM app.slug s
CROSS APPLY (SELECT TOP 1 u.claimed_by_role_id AS role_id FROM app.slug u
              WHERE u.claimed_by_role_id IS NOT NULL AND (u.path = s.path OR LEFT(s.path, LEN(u.path) + 1) = u.path + N'/')
              ORDER BY LEN(u.path) DESC) up
WHERE s.id IN (SELECT place FROM #shown UNION SELECT home FROM #shown);

/* `side` 1: roles that lead a place that shows a file. 2: roles that open the page a file belongs to. */
CREATE TABLE #hold (side tinyint NOT NULL, thing uniqueidentifier NOT NULL, role_id uniqueidentifier NOT NULL, depth int NOT NULL, PRIMARY KEY (side, thing, role_id));

INSERT INTO #hold
SELECT DISTINCT x.side, x.thing, x.role_id, 0 FROM (
    SELECT 1 AS side, s.place AS thing, l.role_id FROM #shown s JOIN #leader l ON l.slug_id = s.place WHERE s.kind = N'page'
    UNION ALL
    SELECT 1, s.place, c.subject_role_id FROM #shown s JOIN app.certificate c ON c.scope_kind = N'area' AND c.scope_id = s.place
     WHERE s.kind = N'card' AND c.capability = N'admin' AND c.revoked_at IS NULL AND c.expires_at > @now
    UNION ALL
    SELECT 2, s.home, l.role_id FROM #shown s JOIN #leader l ON l.slug_id = s.home
    UNION ALL
    SELECT 2, s.home, c.subject_role_id FROM #shown s JOIN #limited h ON h.id = s.home AND h.later = 0
      JOIN app.slug_area w ON w.slug_id = s.home JOIN app.certificate c ON c.scope_kind = N'area' AND c.scope_id = w.area_id
     WHERE c.capability IN (N'read', N'write', N'admin') AND c.revoked_at IS NULL AND c.expires_at > @now
    UNION ALL
    SELECT 2, s.home, h.role_id FROM #shown s JOIN #limited lh ON lh.id = s.home AND lh.later = 0
      CROSS JOIN app.access_holder h JOIN app.access a ON a.id = h.access_id
     WHERE h.until IS NULL AND a.revoked_at IS NULL AND a.status = N'active'
       AND (EXISTS (SELECT 1 FROM app.access_slug g WHERE g.access_id = a.id AND g.slug_id = s.home)
            OR a.area_id IN (SELECT w.area_id FROM app.slug_area w WHERE w.slug_id = s.home)
            OR EXISTS (SELECT 1 FROM app.access_role_area rx JOIN app.slug_area w ON w.area_id = rx.area_id WHERE rx.access_id = a.id AND w.slug_id = s.home))
) x JOIN app.role r ON r.id = x.role_id AND r.revoked_at IS NULL;

/* The same role leads both: given out. */
UPDATE s SET ok = 1 FROM #shown s
WHERE EXISTS (SELECT 1 FROM #hold a JOIN #leader l ON l.slug_id = s.home AND l.role_id = a.role_id WHERE a.side = 1 AND a.thing = s.place AND a.depth = 0);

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

/* One account that leads the place and opens the page: given out. */
UPDATE s SET ok = 1 FROM #shown s
WHERE s.ok = 0 AND EXISTS (
    SELECT 1 FROM #hold a JOIN #hold b ON b.role_id = a.role_id AND b.side = 2 AND b.thing = s.home
    JOIN app.account acc ON acc.person_role_id = a.role_id AND acc.disabled_at IS NULL
    WHERE a.side = 1 AND a.thing = s.place);

SELECT N'1. counts' AS section,
       COUNT(DISTINCT s.file_id) AS files_shown_in_public,
       COUNT(DISTINCT CASE WHEN g.file_id IS NOT NULL THEN s.file_id END) AS given_out,
       COUNT(DISTINCT CASE WHEN g.file_id IS NULL THEN s.file_id END) AS not_given_out
FROM #shown s LEFT JOIN (SELECT DISTINCT file_id FROM #shown WHERE ok = 1) g ON g.file_id = s.file_id;

SELECT N'2. missing' AS section, s.kind,
       COALESCE(pl.path, cp.path, N'(a card without a page)') AS shown_on, hp.path AS file_belongs_to, COUNT(DISTINCT s.file_id) AS files
FROM #shown s
JOIN app.slug hp ON hp.id = s.home
LEFT JOIN app.slug pl ON s.kind = N'page' AND pl.id = s.place
LEFT JOIN app.area_profile ap ON s.kind = N'card' AND ap.area_id = s.place
LEFT JOIN app.slug cp ON cp.id = ap.slug_id
WHERE NOT EXISTS (SELECT 1 FROM #shown g WHERE g.file_id = s.file_id AND g.ok = 1)
GROUP BY s.kind, COALESCE(pl.path, cp.path, N'(a card without a page)'), hp.path
ORDER BY s.kind, shown_on, file_belongs_to;

DROP TABLE #limited, #file, #text, #shown, #leader, #hold;
