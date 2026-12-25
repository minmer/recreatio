/* OLD OPEN COPIES IN THE LIBRARY — A COUNT, NOTHING ELSE (Library & Scriptorium, 2026-12-25).

   Before 22 October 2026 an entry of a library could be published as an open copy beside its sealed envelope
   (`library_entry.published_at`, `published_as`, `public_key`, `public_sort`, `public_summary`, `public_json`, with the
   table `library_public_ref`), and a file could carry an open copy (`library_file.public_size`, `public_type`, `public_at`).
   Since then the service only accepts "withdraw"; nothing new is written there.

   This script only reads. It writes nothing, changes nothing and needs no key. It is outside the embedded migration
   directory and runs only when you start it.

     1. Run it against the production database.
     2. Every count must be 0. Then the columns and the table may go (migration 0152, written only after this answer).
     3. If a count is not 0, nothing is dropped: the open copies are withdrawn first in the app, and this is run again.

   Works on SQL Server 2012/2014 (no STRING_AGG, no OPENJSON). */
SET NOCOUNT ON;

SELECT COUNT(*) AS open_entries
  FROM app.library_entry
 WHERE public_json IS NOT NULL OR published_at IS NOT NULL OR published_as IS NOT NULL
    OR public_key IS NOT NULL OR public_sort IS NOT NULL OR public_summary IS NOT NULL;

SELECT COUNT(*) AS open_refs
  FROM app.library_public_ref;

SELECT COUNT(*) AS open_files
  FROM app.library_file
 WHERE public_at IS NOT NULL OR public_size IS NOT NULL OR public_type IS NOT NULL;
