/* NO NAMES BESIDE THE IMPORT KEYS (People & Groups, 2026-12-25).

   `app.area_import_key.ref_text` is a readable column. Until now two writers put words there that the service should not
   read: the name of a knowledge base that a course or class uses (kind `library`, key `base-<id>`), and the weekday and
   time of a lesson (kind `appointment`, key `lekcja-<n>`). Since this release the app writes NULL there and reads the
   name from the knowledge base and the time from the class calendar, both sealed.

   This script clears the old values. It is outside the embedded migration directory and runs only when you start it.

     1. Run it as it is (@run = 0): it changes nothing and counts the rows it would clear, per kind and per area id.
     2. In the app, open one of the counted classes or courses: the lessons show their weekday and time, the course its
        knowledge base. That is the new side; it no longer needs the column.
     3. Set @run = 1 and run it again: it clears exactly the counted rows in one transaction, then counts again (0).

   Way back: nothing the app needs is lost. A lesson's weekday and time live in its calendar entry, a base's name in the
   knowledge base. An older app shows the lesson key ("lekcja-1") instead of the time, and a class list without the
   base's name, until the names are opened in that tab.

   Works on SQL Server 2012/2014. */
SET NOCOUNT ON;
SET XACT_ABORT ON;

DECLARE @run bit = 0;   -- 0: count only; 1: clear

IF OBJECT_ID(N'app.area_import_key', N'U') IS NULL
BEGIN
    SELECT N'app.area_import_key is missing — nothing to do' AS said;
    RETURN;
END;

SELECT N'1. would clear' AS section, item_kind, COUNT(*) AS rows_with_text, COUNT(DISTINCT area_id) AS areas
FROM app.area_import_key
WHERE ref_text IS NOT NULL
  AND ((item_kind = N'library' AND item_key LIKE N'base-%') OR (item_kind = N'appointment' AND item_key LIKE N'lekcja-%'))
GROUP BY item_kind
ORDER BY item_kind;

SELECT N'2. per area' AS section, area_id, item_kind, COUNT(*) AS rows_with_text
FROM app.area_import_key
WHERE ref_text IS NOT NULL
  AND ((item_kind = N'library' AND item_key LIKE N'base-%') OR (item_kind = N'appointment' AND item_key LIKE N'lekcja-%'))
GROUP BY area_id, item_kind
ORDER BY area_id, item_kind;

IF @run = 1
BEGIN
    BEGIN TRANSACTION;
    UPDATE app.area_import_key
       SET ref_text = NULL
     WHERE ref_text IS NOT NULL
       AND ((item_kind = N'library' AND item_key LIKE N'base-%') OR (item_kind = N'appointment' AND item_key LIKE N'lekcja-%'));
    SELECT N'3. cleared' AS section, @@ROWCOUNT AS rows_cleared;
    COMMIT TRANSACTION;

    SELECT N'4. left (must be 0)' AS section, COUNT(*) AS rows_with_text
    FROM app.area_import_key
    WHERE ref_text IS NOT NULL
      AND ((item_kind = N'library' AND item_key LIKE N'base-%') OR (item_kind = N'appointment' AND item_key LIKE N'lekcja-%'));
END
ELSE
    SELECT N'dry run — nothing changed; set @run = 1 to clear' AS said;
