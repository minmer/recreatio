/* 0170 — RULES, AGREEMENTS AND ENTRY (documentation/recreatio/AGES-AND-PROTECTION.md and GROUP-RULES.md, 2026-12-30).

   One file for one package; every part has its own marked block. Only adds. Runs on SQL Server 2012/2014; running it again changes
   nothing. A service that does not know these things goes on as before; a service that knows them hides them until this step has run.
   Down step (not run by the service): Sql/down/0170_rules_agreements_entry_down.sql. */

/* ======================================================================================================================
   BLOCK "FILES OF A GROUP" — WHERE A FILE OF A PAGE STANDS, WHERE THE SERVICE CANNOT READ IT (GROUP-RULES.md, answer 2;
   Pages/PageFiles.Places.cs)

   page_file_place  one row for a file at one place of one page.

                    place    parts, look, logic, subject, menu: what a SEALED page shows, as the browser says it when it saves. The
                             service cannot read such a page, and from these rows it learns which file only a part for one group
                             shows. A row without a file says that this kind of place was told: only a page that told all five is
                             judged by them, every other sealed page as before. They are replaced with every save, and go when the
                             page is opened again.
                             gone: the last place of the file was a part for the group `area_id`, on this page, and that place is no
                             more. The file stays with this group. The row goes when the file gets a new place.
                    part_id  the part of the page, only for `parts`. For whom that part is stands at the part itself (slug_part).

                    Only the file has a foreign key, and it goes with the file, so that a service that does not know this table can still
                    remove everything. The rows without a file of a page that is gone mean nothing; the present service tidies up.
   ====================================================================================================================== */

IF OBJECT_ID('app.page_file_place', 'U') IS NULL
BEGIN
    CREATE TABLE app.page_file_place
    (
        id       bigint            NOT NULL IDENTITY(1, 1),
        slug_id  uniqueidentifier  NOT NULL,
        place    nvarchar(8)       NOT NULL,
        part_id  uniqueidentifier  NULL,
        area_id  uniqueidentifier  NULL,
        file_id  uniqueidentifier  NULL,
        noted_at datetimeoffset(7) NOT NULL,
        CONSTRAINT pk_page_file_place PRIMARY KEY (id),
        CONSTRAINT fk_page_file_place_file FOREIGN KEY (file_id) REFERENCES app.page_image (id) ON DELETE CASCADE,
        CONSTRAINT ck_page_file_place_place CHECK (place IN (N'parts', N'look', N'logic', N'subject', N'menu', N'gone')),
        CONSTRAINT ck_page_file_place_gone CHECK (place <> N'gone' OR (file_id IS NOT NULL AND area_id IS NOT NULL))
    );
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'ix_page_file_place_page' AND object_id = OBJECT_ID('app.page_file_place'))
    CREATE INDEX ix_page_file_place_page ON app.page_file_place (slug_id, place) INCLUDE (file_id, part_id);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'ix_page_file_place_file' AND object_id = OBJECT_ID('app.page_file_place'))
    CREATE INDEX ix_page_file_place_file ON app.page_file_place (file_id, place) INCLUDE (slug_id, area_id);
GO

/* ========================================== END OF BLOCK "FILES OF A GROUP" =========================================== */
