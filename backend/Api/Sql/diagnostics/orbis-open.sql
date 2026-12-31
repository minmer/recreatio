/* WORLDS OF ORBIS THAT SOMEBODY WOULD NO LONGER OPEN (2026-12-30, Library/Library.OrbisGate.cs).

   Read-only: it changes nothing (it only fills temporary tables of its own) and shows counts, names of groups and the numbers and dates of
   worlds (their names are sealed, only the app can show them). No names of persons.

   Until now everybody who read a group read all of its worlds. From now on a link, a place without an account, and an account that is in the
   group only as a pupil of a class (or only by a link) opens only the worlds they were made for: a class those attached to it, the link of a
   group those of the group. Everybody who belongs to a group in any other way keeps all of them.

     1. groups whose worlds close for somebody: how many worlds, and for how many accounts, links and places.
     2. which worlds these are. 1 in `in_the_class_itself`: the world lies in the group of the class and only has to be attached to it.
     3. classes that learn with an earlier knowledge base of another group: their pupils read that whole group, as before. How much
        lies there beside this base. Nothing changes here; it is a list to decide by.
     4. worlds of another group that an earlier line of a class names as a base. They stay open as far as they are today; from now on only
        whoever may let people into the group of the world can write such a line. Look whether each of them is meant.

   What to do with a row of 2 that should stay open: open the class, choose "Add an existing one" and pick the world.

   Run it before the service is deployed. Works on SQL Server 2012/2014. Outside the embedded migration directory: it runs only when you start it. */
SET NOCOUNT ON;

DECLARE @now datetimeoffset = SYSDATETIMEOFFSET();

/* What somebody reaches: whom (an account, a link, a place), the first role, every role it holds. */
CREATE TABLE #reach (whom nvarchar(8) NOT NULL, id uniqueidentifier NOT NULL, role_id uniqueidentifier NOT NULL, depth int NOT NULL, PRIMARY KEY (whom, id, role_id));

INSERT INTO #reach
SELECT N'account', a.id, a.person_role_id, 0 FROM app.account a WHERE a.person_role_id IS NOT NULL
UNION
SELECT N'link', i.id, i.role_id, 0 FROM app.invitation i JOIN app.role r ON r.id = i.role_id AND r.revoked_at IS NULL
 WHERE i.purpose = N'area-link' AND i.revoked_at IS NULL AND i.expires_at > @now AND i.used_count < i.max_uses
UNION
SELECT N'place', x.id, ar.role_id, 0 FROM app.access x JOIN app.access_role ar ON ar.access_id = x.id JOIN app.role r ON r.id = ar.role_id AND r.revoked_at IS NULL
 WHERE x.revoked_at IS NULL AND x.status = N'active' AND (x.expires_at IS NULL OR x.expires_at > @now)
   AND (ar.module_id IS NULL OR EXISTS (SELECT 1 FROM app.registration g WHERE g.access_id = ar.access_id AND g.part_id = ar.module_id AND g.withdrawn_at IS NULL AND g.is_hidden = 0))
UNION
/* A group given to the place itself, without a role: the place stands for one here. */
SELECT N'place', x.id, x.id, 0 FROM app.access x
 WHERE x.revoked_at IS NULL AND x.status = N'active' AND (x.expires_at IS NULL OR x.expires_at > @now) AND EXISTS (SELECT 1 FROM app.access_grant g WHERE g.access_id = x.id);

DECLARE @depth int = 0, @more int = 1;
WHILE @more > 0 AND @depth < 32
BEGIN
    INSERT INTO #reach
    SELECT DISTINCT h.whom, h.id, e.to_role_id, @depth + 1
    FROM #reach h
    JOIN app.role_edge e ON e.from_role_id = h.role_id AND e.edge_kind = N'holds' AND e.revoked_at IS NULL AND (e.expires_at IS NULL OR e.expires_at > @now)
    JOIN app.role r ON r.id = e.to_role_id AND r.revoked_at IS NULL
    WHERE h.depth = @depth AND NOT EXISTS (SELECT 1 FROM #reach k WHERE k.whom = h.whom AND k.id = h.id AND k.role_id = e.to_role_id);
    SET @more = @@ROWCOUNT;
    SET @depth = @depth + 1;
END;

/* Which groups a role belongs to. */
SELECT DISTINCT c.subject_role_id AS role_id, c.scope_id AS area_id, MAX(CASE WHEN c.capability = N'read' THEN 0 ELSE 1 END) AS writes
INTO #way FROM app.certificate c
WHERE c.scope_kind = N'area' AND c.revoked_at IS NULL AND c.expires_at > @now AND c.capability IN (N'read', N'write', N'admin')
GROUP BY c.subject_role_id, c.scope_id
UNION ALL SELECT g.access_id, g.area_id, 0 FROM app.access_grant g;

/* Classes: by their kind, or because worlds are or were attached. `strict` 0: only an earlier base was attached. */
SELECT area_id, MAX(strict) AS strict INTO #class FROM (
    SELECT p.area_id, 1 AS strict FROM app.area_profile p WHERE p.kind IN (N'class', N'course')
    UNION ALL SELECT k.area_id, 1 FROM app.area_import_key k WHERE k.item_kind = N'library' AND (k.item_key LIKE N'world-%' OR k.item_key LIKE N'was-%')
    UNION ALL SELECT k.area_id, 0 FROM app.area_import_key k WHERE k.item_kind = N'library' AND k.item_key LIKE N'base-%' AND LEN(k.item_key) = 41
) x GROUP BY area_id;

/* Roles that are only the pupils of a class, or only a link. */
SELECT role_id INTO #only FROM app.invitation WHERE purpose = N'area-link'
UNION SELECT w.role_id FROM #way w JOIN app.area_import_key k ON k.area_id = w.area_id AND k.item_kind = N'role'
       AND ((k.ref_id = w.role_id AND k.item_key IN (N'students', N'learners', N'candidates')) OR k.item_key = N'learning-role-' + CONVERT(nvarchar(36), w.role_id))
UNION SELECT w.role_id FROM #way w
      JOIN app.area_import_key k ON k.area_id = w.area_id AND k.item_kind = N'link' AND k.item_key = N'class-join'
      JOIN app.invitation i ON i.id = k.ref_id
      JOIN app.role_edge e ON e.from_role_id = i.role_id AND e.to_role_id = w.role_id AND e.revoked_at IS NULL AND e.edge_kind = N'holds';

SELECT l.id, l.area_id, l.created_at INTO #world FROM app.library l WHERE l.kind = N'orbis';

/* Attached worlds and the layers beneath them. */
SELECT k.area_id, w.id AS library_id INTO #attached
FROM #world w JOIN app.area_import_key k ON k.item_kind = N'library'
 AND (k.item_key = N'world-' + CONVERT(nvarchar(36), w.id)
      OR (k.item_key = N'base-' + CONVERT(nvarchar(36), w.id) AND k.ref_id = w.id)
      OR (k.item_key LIKE N'layer-%' AND LEN(k.item_key) = 79 AND RIGHT(k.item_key, 36) = CONVERT(nvarchar(36), w.id)
          AND EXISTS (SELECT 1 FROM app.area_import_key t WHERE t.area_id = k.area_id AND t.item_kind = N'library' AND (t.item_key = N'world-' + SUBSTRING(k.item_key, 7, 36)
                        OR (t.item_key = N'base-' + SUBSTRING(k.item_key, 7, 36) AND CONVERT(nvarchar(36), t.ref_id) = SUBSTRING(k.item_key, 7, 36))))));

/* Every way of somebody into a group in which worlds lie; `alone`: this role is there by itself, not as a guest from a class. */
SELECT x.whom, x.id, x.area_id, MAX(x.writes) AS writes, MAX(x.member) AS member, MAX(x.alone) AS alone
INTO #enter FROM (
    SELECT h.whom, h.id, w.area_id, w.writes,
           CASE WHEN h.whom = N'account' AND NOT EXISTS (SELECT 1 FROM #only o WHERE o.role_id = w.role_id) THEN 1 ELSE 0 END AS member,
           CASE WHEN EXISTS (SELECT 1 FROM #way c JOIN #class k ON k.area_id = c.area_id WHERE c.role_id = w.role_id AND c.area_id <> w.area_id) THEN 0 ELSE 1 END AS alone
    FROM #reach h JOIN #way w ON w.role_id = h.role_id
    WHERE EXISTS (SELECT 1 FROM #world l WHERE l.area_id = w.area_id)
) x GROUP BY x.whom, x.id, x.area_id;

SELECT e.whom, e.id, l.id AS world_id, l.area_id INTO #closed
FROM #enter e JOIN #world l ON l.area_id = e.area_id
WHERE e.member = 0 AND e.writes = 0
  AND (e.alone = 0 OR EXISTS (SELECT 1 FROM #class c WHERE c.area_id = l.area_id AND c.strict = 1))
  AND NOT EXISTS (SELECT 1 FROM #attached t JOIN #way w ON w.area_id = t.area_id JOIN #reach h ON h.role_id = w.role_id AND h.whom = e.whom AND h.id = e.id WHERE t.library_id = l.id)
  /* Everybody reads it anyway. */
  AND NOT EXISTS (SELECT 1 FROM app.area a JOIN app.area_epoch p ON p.area_id = a.id AND p.key_public IS NOT NULL JOIN app.library b ON b.id = l.id AND b.area_rule_at IS NOT NULL
                   WHERE a.id = l.area_id AND a.public_level <> N'none');

/* 1 */
SELECT N'groups whose worlds close' AS list, a.name AS group_name, a.id AS group_id, COUNT(DISTINCT c.world_id) AS worlds,
       COUNT(DISTINCT CASE WHEN c.whom = N'account' THEN c.id END) AS accounts, COUNT(DISTINCT CASE WHEN c.whom = N'link' THEN c.id END) AS links,
       COUNT(DISTINCT CASE WHEN c.whom = N'place' THEN c.id END) AS places
FROM #closed c JOIN app.area a ON a.id = c.area_id GROUP BY a.name, a.id ORDER BY a.name;

/* 2. Also a world in the group of a class that nobody reads yet: it opens for its pupils only once it is attached. */
SELECT N'worlds' AS list, a.name AS group_name, l.id AS world_id, l.created_at AS made,
       CASE WHEN EXISTS (SELECT 1 FROM #class k WHERE k.area_id = l.area_id AND k.strict = 1) THEN 1 ELSE 0 END AS in_the_class_itself,
       (SELECT COUNT(*) FROM #closed c WHERE c.world_id = l.id AND c.whom = N'account') AS accounts,
       (SELECT COUNT(*) FROM #closed c WHERE c.world_id = l.id AND c.whom = N'link') AS links,
       (SELECT COUNT(*) FROM #closed c WHERE c.world_id = l.id AND c.whom = N'place') AS places
FROM #world l JOIN app.area a ON a.id = l.area_id
WHERE EXISTS (SELECT 1 FROM #closed c WHERE c.world_id = l.id)
   OR (EXISTS (SELECT 1 FROM #class k WHERE k.area_id = l.area_id AND k.strict = 1) AND NOT EXISTS (SELECT 1 FROM #attached t WHERE t.library_id = l.id AND t.area_id = l.area_id))
ORDER BY a.name, l.created_at;

/* 3 */
SELECT N'classes that read a whole other group' AS list, c.name AS class_name, h.name AS group_name, COUNT(DISTINCT b.id) AS bases_attached,
       (SELECT COUNT(*) FROM app.library o WHERE o.area_id = h.id AND o.kind NOT IN (N'orbis', N'notes')
          AND NOT EXISTS (SELECT 1 FROM app.area_import_key x WHERE x.area_id = c.id AND x.item_kind = N'library' AND x.ref_id = o.id)) AS other_collections,
       (SELECT COUNT(*) FROM app.calendar o WHERE o.area_id = h.id) AS calendars,
       (SELECT COUNT(*) FROM app.slug_area o WHERE o.area_id = h.id) AS pages
FROM app.area_import_key k
JOIN app.library b ON b.id = k.ref_id AND b.area_id <> k.area_id
JOIN app.area c ON c.id = k.area_id
JOIN app.area h ON h.id = b.area_id
WHERE k.item_kind = N'library' AND k.item_key LIKE N'base-%'
  AND EXISTS (SELECT 1 FROM #way w JOIN #way v ON v.role_id = w.role_id AND v.area_id = h.id JOIN #only o ON o.role_id = w.role_id WHERE w.area_id = c.id)
GROUP BY c.id, c.name, h.id, h.name ORDER BY c.name, h.name;

/* 4 */
SELECT N'worlds named as an earlier base' AS list, c.name AS class_name, h.name AS group_name, w.id AS world_id, k.updated_at AS written
FROM app.area_import_key k JOIN #world w ON w.id = k.ref_id AND w.area_id <> k.area_id JOIN app.area c ON c.id = k.area_id JOIN app.area h ON h.id = w.area_id
WHERE k.item_kind = N'library' AND k.item_key = N'base-' + CONVERT(nvarchar(36), w.id)
ORDER BY c.name, h.name;

DROP TABLE #closed, #enter, #attached, #world, #only, #class, #way, #reach;
