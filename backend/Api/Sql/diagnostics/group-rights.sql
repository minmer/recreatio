/* WHO MAY ADD AND CHANGE IN A GROUP WITHOUT LEADING IT (2026-12-30, Areas/Area.Level.cs; documentation/recreatio/GROUP-RULES.md).

   Read-only: it changes nothing (it only fills temporary tables of its own). It shows names of groups, ids and numbers; no names of people or
   roles, those are sealed.

   A new group lets only those add and change who lead or help to lead; everybody else reads and talks. Groups from before keep the rights they
   were given, and nothing changes them by itself. This script finds the roles (and single people) that have more than reading there:

     1. counts: how many groups, how many of them have such a role, how many such roles.
     2. the groups, those with the most people behind such roles first.
     3. each such role: its level, how many people hold it, how many open links lead to it, how many personal links without an account have it.

   What to do with a row of 3: nothing, if they are helpers. Else open the group in the app: the gear in its window, "Who may do what", and there
   "Only read and talk from now on". Whoever leads the group decides, for each role.

   Left out: "only me", own conversations (everybody writes there on purpose), the small areas of forms, protected parts of a group.

   Works on SQL Server 2012/2014, before and after 0170. Outside the embedded migration directory: it runs only when you start it. */
SET NOCOUNT ON;

DECLARE @now datetimeoffset = SYSDATETIMEOFFSET();

/* Protected parts and described groups exist only since 0170: asked in a text of its own, so the script runs without it. */
CREATE TABLE #part (area_id uniqueidentifier NOT NULL PRIMARY KEY);
CREATE TABLE #described (area_id uniqueidentifier NOT NULL PRIMARY KEY);
IF OBJECT_ID(N'app.group_part', N'U') IS NOT NULL EXEC (N'INSERT INTO #part SELECT area_id FROM app.group_part;');
IF OBJECT_ID(N'app.group_entry', N'U') IS NOT NULL EXEC (N'INSERT INTO #described SELECT area_id FROM app.group_entry WHERE version > 0;');

SELECT a.id, a.name INTO #group FROM app.area a
WHERE a.personal_role_id IS NULL
  AND NOT EXISTS (SELECT 1 FROM #part p WHERE p.area_id = a.id)
  AND NOT EXISTS (SELECT 1 FROM app.chat c WHERE c.area_id = a.id AND c.kind IN (N'group', N'direct'))
  AND NOT EXISTS (SELECT 1 FROM app.virtual_area v WHERE v.area_id = a.id)
  AND NOT EXISTS (SELECT 1 FROM app.area_instance i WHERE i.area_id = a.id);

SELECT g.id AS group_id, g.name AS group_name, r.id AS role_id, r.kind AS role_kind,
       MAX(CASE c.capability WHEN N'write' THEN 2 WHEN N'read' THEN 1 ELSE 0 END) AS level,
       MAX(CASE c.capability WHEN N'certify' THEN 1 ELSE 0 END) AS lets_in
INTO #wide
FROM #group g
JOIN app.certificate c ON c.scope_kind = N'area' AND c.scope_id = g.id AND c.revoked_at IS NULL AND c.expires_at > @now
JOIN app.role r ON r.id = c.subject_role_id AND r.revoked_at IS NULL
GROUP BY g.id, g.name, r.id, r.kind
HAVING MAX(CASE c.capability WHEN N'admin' THEN 1 ELSE 0 END) = 0
   AND MAX(CASE WHEN c.capability IN (N'write', N'certify') THEN 1 ELSE 0 END) = 1;

/* The people who hold the role: directly, or through the role of the link they came by. */
SELECT w.role_id,
       (SELECT COUNT(DISTINCT p.id) FROM app.role p
         WHERE p.kind = N'person' AND p.revoked_at IS NULL
           AND (EXISTS (SELECT 1 FROM app.role_edge e WHERE e.from_role_id = p.id AND e.to_role_id = w.role_id AND e.edge_kind = N'holds'
                           AND e.revoked_at IS NULL AND (e.expires_at IS NULL OR e.expires_at > @now))
             OR EXISTS (SELECT 1 FROM app.role_edge e JOIN app.role_edge f ON f.from_role_id = e.to_role_id AND f.to_role_id = w.role_id AND f.edge_kind = N'holds'
                           AND f.revoked_at IS NULL AND (f.expires_at IS NULL OR f.expires_at > @now)
                         WHERE e.from_role_id = p.id AND e.edge_kind = N'holds' AND e.revoked_at IS NULL AND (e.expires_at IS NULL OR e.expires_at > @now)))) AS people,
       (SELECT COUNT(DISTINCT i.id) FROM app.invitation i
         WHERE i.purpose = N'area-link' AND i.revoked_at IS NULL AND i.expires_at > @now AND i.used_count < i.max_uses
           AND (i.role_id = w.role_id OR EXISTS (SELECT 1 FROM app.role_edge e WHERE e.from_role_id = i.role_id AND e.to_role_id = w.role_id AND e.edge_kind = N'holds'
                                                    AND e.revoked_at IS NULL AND (e.expires_at IS NULL OR e.expires_at > @now)))) AS open_links,
       (SELECT COUNT(DISTINCT s.id) FROM app.access_role x JOIN app.access s ON s.id = x.access_id
         WHERE x.role_id = w.role_id AND s.revoked_at IS NULL AND s.status = N'active' AND (s.expires_at IS NULL OR s.expires_at > @now)) AS places
INTO #held
FROM (SELECT DISTINCT role_id FROM #wide) w;

/* 1. counts */
SELECT (SELECT COUNT(*) FROM #group) AS groups_all, (SELECT COUNT(DISTINCT group_id) FROM #wide) AS groups_with_such_roles, (SELECT COUNT(*) FROM #wide) AS such_roles;

/* 2. the groups */
SELECT w.group_name, p.kind AS group_kind, CASE WHEN d.area_id IS NULL THEN N'no' ELSE N'yes' END AS describes_its_entry,
       COUNT(*) AS such_roles, SUM(CASE WHEN w.role_kind = N'person' THEN 1 ELSE h.people END) AS people, SUM(h.places) AS places, w.group_id
FROM #wide w JOIN #held h ON h.role_id = w.role_id
LEFT JOIN app.area_profile p ON p.area_id = w.group_id
LEFT JOIN #described d ON d.area_id = w.group_id
GROUP BY w.group_id, w.group_name, p.kind, d.area_id
ORDER BY people DESC, w.group_name;

/* 3. each such role */
SELECT w.group_name, w.role_kind, CASE w.level WHEN 2 THEN N'adds and changes' WHEN 1 THEN N'reads' ELSE N'nothing' END AS level,
       CASE w.lets_in WHEN 1 THEN N'yes' ELSE N'no' END AS lets_people_in,
       CASE WHEN w.role_kind = N'person' THEN 1 ELSE h.people END AS people, h.open_links, h.places, w.role_id, w.group_id
FROM #wide w JOIN #held h ON h.role_id = w.role_id
ORDER BY w.group_name, w.role_kind, people DESC;

DROP TABLE #held; DROP TABLE #wide; DROP TABLE #group; DROP TABLE #described; DROP TABLE #part;
