/*
    0155 — FILES OF A SEALED PAGE ARE SEALED TOO (People & Groups, 2026-12-25).

    A sealed page (0121) keeps its title, modules and menu as envelopes. Its files (pictures, documents, films and
    sounds, `page_image`) were still stored and served open by their id. From now on the browser seals a file of a
    sealed page under a key of its own, and that key — with the file's name, kind and size — under the page key:

      sealed_meta   rcs1.<version>.<base64url>   the envelope of {key, name, type, size} under the page key
                                                  (NULL: an open file, as before)
      open_kept     1: the open copy of a file that was sealed later still lies beside the sealed one, until the
                       owner confirms; it is never served again. 0: there is only one copy.

    A sealed file lies on disk as `<id>.sealed` beside the old `<id>.img`; its row says `application/octet-stream`
    and carries no name once the open copy is gone.

    The type and size rules are written again: the films and sounds of 2026-10-19 (up to 30 MB) were never in them,
    and a sealed file has the type `application/octet-stream` and up to 30 MB and 1 KB.

    Idempotent; changes no row. SQL Server 2012.
*/

IF COL_LENGTH('app.page_image', 'sealed_meta') IS NULL
    ALTER TABLE app.page_image ADD sealed_meta nvarchar(2000) NULL;
GO

IF COL_LENGTH('app.page_image', 'open_kept') IS NULL
    ALTER TABLE app.page_image ADD open_kept bit NOT NULL CONSTRAINT df_page_image_open_kept DEFAULT (0);
GO

IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'ck_page_image_type' AND parent_object_id = OBJECT_ID('app.page_image'))
    ALTER TABLE app.page_image DROP CONSTRAINT ck_page_image_type;
GO

IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'ck_page_image_length' AND parent_object_id = OBJECT_ID('app.page_image'))
    ALTER TABLE app.page_image DROP CONSTRAINT ck_page_image_length;
GO

ALTER TABLE app.page_image ADD CONSTRAINT ck_page_image_type CHECK (content_type IN (
    N'image/jpeg', N'image/png', N'image/webp', N'image/gif', N'image/avif',
    N'application/pdf',
    N'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    N'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    N'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    N'application/vnd.oasis.opendocument.text',
    N'application/vnd.oasis.opendocument.spreadsheet',
    N'application/vnd.oasis.opendocument.presentation',
    N'application/gpx+xml',
    N'video/mp4', N'video/webm', N'audio/mpeg', N'audio/mp4', N'audio/ogg', N'audio/wav',
    N'application/octet-stream'));
GO

ALTER TABLE app.page_image ADD CONSTRAINT ck_page_image_length CHECK (
    byte_length >= 1
    AND byte_length <= CASE
        WHEN content_type LIKE N'image/%' THEN 8388608
        WHEN content_type = N'application/octet-stream' THEN 31458304
        ELSE 31457280 END);
GO

IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'ck_page_image_sealed' AND parent_object_id = OBJECT_ID('app.page_image'))
    ALTER TABLE app.page_image ADD CONSTRAINT ck_page_image_sealed CHECK (
        (sealed_meta IS NULL AND open_kept = 0)
        OR (sealed_meta IS NOT NULL AND (open_kept = 1 OR (content_type = N'application/octet-stream' AND name IS NULL))));
GO
