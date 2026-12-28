/*
    Claimable root address personal (recreatio.pl/#/personal). Only the SHA-256 digest is stored here;
    the claim code was issued separately on 2026-12-28.
*/

IF NOT EXISTS (SELECT 1 FROM app.slug WHERE path = N'personal')
BEGIN
    INSERT INTO app.slug (id, path, claim_code_sha256, note, created_at)
    VALUES (
        '01a2be78-bbba-7a92-afb1-24ebf79a64dd',
        N'personal',
        0xF9A38CDF1B4A1B93201221A44CBEF6B9C8F0DE59D282A044950F15EC85DC17EC,
        N'personal. Claim code issued on 2026-12-28, kept outside Git.',
        SYSDATETIMEOFFSET());
END
GO
