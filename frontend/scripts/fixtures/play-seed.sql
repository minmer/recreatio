-- Rows for scripts/play-drive.mjs — ONLY for a private local database (LocalDB), never the production one:
-- a public area with a disclosed key, its knowledge base, a page with two `cogita-play` modules (…0011: both, …0012: alone only) and ways of learning with a live session (…0013).
SET NOCOUNT ON;
DECLARE @area uniqueidentifier = 'a0000000-0000-4000-8000-000000000001', @lib uniqueidentifier = 'a0000000-0000-4000-8000-000000000002',
        @slug uniqueidentifier = 'a0000000-0000-4000-8000-000000000003', @m1 uniqueidentifier = 'a0000000-0000-4000-8000-000000000011', @m2 uniqueidentifier = 'a0000000-0000-4000-8000-000000000012',
        @m3 uniqueidentifier = 'a0000000-0000-4000-8000-000000000013';
IF EXISTS (SELECT 1 FROM app.area WHERE id = @area) RETURN;
INSERT INTO app.area (id, current_epoch, created_at, name, public_level) VALUES (@area, 1, SYSDATETIMEOFFSET(), N'play-drive', N'read');
INSERT INTO app.area_epoch (area_id, epoch, reason, key_public, created_at) VALUES (@area, 1, N'initial', CAST(REPLICATE('k', 32) AS varbinary(32)), SYSDATETIMEOFFSET());
INSERT INTO app.library (id, area_id, epoch, name_sealed, created_at, updated_at, kind, area_rule_at) VALUES (@lib, @area, 1, 0x01, SYSDATETIMEOFFSET(), SYSDATETIMEOFFSET(), N'knowledge', SYSDATETIMEOFFSET());
INSERT INTO app.slug (id, path, claim_code_sha256, created_at) VALUES (@slug, N'play-drive', CAST(REPLICATE('c', 32) AS varbinary(32)), SYSDATETIMEOFFSET());
INSERT INTO app.module (id, area_id, kind, config, created_at) VALUES
  (@m1, @area, N'cogita-play', N'{"library":"a0000000-0000-4000-8000-000000000002","modes":"both"}', SYSDATETIMEOFFSET()),
  (@m2, @area, N'cogita-play', N'{"library":"a0000000-0000-4000-8000-000000000002","modes":"alone"}', SYSDATETIMEOFFSET()),
  (@m3, @area, N'cogita-choose', N'{"library":"a0000000-0000-4000-8000-000000000002","items":"[\"world\",{\"item\":\"session\",\"settings\":{\"towers\":[\"@p/t1\"]}}]"}', SYSDATETIMEOFFSET());
INSERT INTO app.slug_part (id, slug_id, kind, position, layout, created_at, module_id) VALUES
  ('a0000000-0000-4000-8000-000000000021', @slug, N'cogita-play', 0, N'{}', SYSDATETIMEOFFSET(), @m1),
  ('a0000000-0000-4000-8000-000000000022', @slug, N'cogita-play', 1, N'{}', SYSDATETIMEOFFSET(), @m2),
  ('a0000000-0000-4000-8000-000000000023', @slug, N'cogita-choose', 2, N'{}', SYSDATETIMEOFFSET(), @m3);
