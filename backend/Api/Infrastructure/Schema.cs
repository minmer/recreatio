using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// OB EINE MIGRATION SCHON GELAUFEN IST — für Stellen, die ohne sie weiter
/// gehen müssen.
///
/// <para>
/// Der Dienst wird manchmal ausgeliefert, bevor jemand `migrate` laufen lässt.
/// Eine Abfrage auf eine Tabelle, die es noch nicht gibt, scheitert dann als
/// Ganzes — und steht sie in <see cref="Area.MayAsync(SqlConnection, Guid, Guid, Kernel.Capability, CancellationToken)"/>,
/// scheitert alles. Deshalb fragen solche Stellen hier nach und nehmen bis
/// dahin den alten Weg.
/// </para>
///
/// <para>
/// Ein „ja" gilt für immer (Tabellen verschwinden nicht), ein „nein" eine
/// halbe Minute: danach wird wieder nachgesehen, damit eine Migration, die
/// während des Betriebs läuft, ohne Neustart wirkt.
/// </para>
/// </summary>
internal static class Schema
{
    private static volatile bool virtualAreas;

    /// <summary>Wann zuletzt „nein" kam (<see cref="Environment.TickCount64"/>); 0: noch nie gefragt.</summary>
    private static long virtualAreasCheckedAt;

    /// <summary>
    /// 0120 — mehrere Rollen je Formular (<c>app.module_role</c>), virtuelle
    /// Bereiche und Kleinbereiche (<c>app.area_instance</c>, die letzte Tabelle
    /// der Migration). Mit <paramref name="tx"/>, wenn die Verbindung gerade in
    /// einer Transaktion steht.
    /// </summary>
    internal static async Task<bool> VirtualAreasAsync(SqlConnection connection, CancellationToken ct, SqlTransaction? tx = null)
    {
        if (virtualAreas) return true;

        var now = Environment.TickCount64;
        var last = Interlocked.Read(ref virtualAreasCheckedAt);
        if (last != 0 && now - last < 30_000) return false;

        await using var cmd = new SqlCommand(
            "SELECT CASE WHEN OBJECT_ID(N'app.area_instance', N'U') IS NULL THEN 0 ELSE 1 END;", connection, tx);
        var there = (int)(await cmd.ExecuteScalarAsync(ct))! == 1;

        Interlocked.Exchange(ref virtualAreasCheckedAt, now);
        if (there) virtualAreas = true;
        return there;
    }

    private static volatile bool records;
    private static long recordsCheckedAt;

    /// <summary>
    /// 0132 — Schemata der Termine: <c>app.calendar_doc</c>, <c>app.calendar_value</c>,
    /// die Spalten <c>scheme_id</c>/<c>plan_origin</c> und die Einträge an Vorkommen
    /// (<c>app.occurrence_record</c>, wohin die Intentionen gezogen sind). Bis dahin
    /// lesen die Intentionen aus <c>app.mass_intention</c>, und Neues wird abgewiesen.
    /// </summary>
    internal static async Task<bool> RecordsAsync(SqlConnection connection, CancellationToken ct, SqlTransaction? tx = null)
    {
        if (records) return true;

        var now = Environment.TickCount64;
        var last = Interlocked.Read(ref recordsCheckedAt);
        if (last != 0 && now - last < 30_000) return false;

        await using var cmd = new SqlCommand("""
            SELECT CASE WHEN OBJECT_ID(N'app.occurrence_record_value', N'U') IS NOT NULL
                         AND OBJECT_ID(N'app.calendar_value', N'U') IS NOT NULL
                         AND OBJECT_ID(N'app.calendar_doc', N'U') IS NOT NULL
                         AND COL_LENGTH(N'app.calendar_item', N'plan_origin') IS NOT NULL
                        THEN 1 ELSE 0 END;
            """, connection, tx);
        var there = (int)(await cmd.ExecuteScalarAsync(ct))! == 1;

        Interlocked.Exchange(ref recordsCheckedAt, now);
        if (there) records = true;
        return there;
    }

    private static volatile bool learnEpoch;
    private static long learnEpochCheckedAt;

    /// <summary>
    /// 0136 — ein Stapel des Lernens kann für den Epochenschlüssel seines Bereichs versiegelt sein
    /// (<c>app.learn_batch.area_epoch</c>): die Antworten einer Person in ihrem Kleinbereich. Bis dahin nimmt der
    /// Dienst solche Stapel nicht an und liest die Spalte nicht.
    /// </summary>
    internal static async Task<bool> LearnEpochAsync(SqlConnection connection, CancellationToken ct)
    {
        if (learnEpoch) return true;

        var now = Environment.TickCount64;
        var last = Interlocked.Read(ref learnEpochCheckedAt);
        if (last != 0 && now - last < 30_000) return false;

        await using var cmd = new SqlCommand(
            "SELECT CASE WHEN COL_LENGTH(N'app.learn_batch', N'area_epoch') IS NULL THEN 0 ELSE 1 END;", connection);
        var there = (int)(await cmd.ExecuteScalarAsync(ct))! == 1;

        Interlocked.Exchange(ref learnEpochCheckedAt, now);
        if (there) learnEpoch = true;
        return there;
    }

    private static volatile bool changes;
    private static long changesCheckedAt;

    /// <summary>
    /// 0150 — die Person im Verlauf (<c>app.change.person_role_id</c>) und die Fassung des Datensatzes einer Nachricht
    /// (<c>record_v</c>). Bis dahin steht die Person nur in den unterschriebenen Bytes, und die Fassung wird nicht
    /// geschrieben — angenommen wird Fassung 2 trotzdem.
    /// </summary>
    internal static async Task<bool> ChangesAsync(SqlConnection connection, CancellationToken ct, SqlTransaction? tx = null)
    {
        if (changes) return true;

        var now = Environment.TickCount64;
        var last = Interlocked.Read(ref changesCheckedAt);
        if (last != 0 && now - last < 30_000) return false;

        await using var cmd = new SqlCommand("""
            SELECT CASE WHEN COL_LENGTH(N'app.change', N'person_role_id') IS NOT NULL
                         AND COL_LENGTH(N'app.chat_message', N'record_v') IS NOT NULL
                         AND COL_LENGTH(N'app.chat_message_version', N'record_v') IS NOT NULL
                        THEN 1 ELSE 0 END;
            """, connection, tx);
        var there = (int)(await cmd.ExecuteScalarAsync(ct))! == 1;

        Interlocked.Exchange(ref changesCheckedAt, now);
        if (there) changes = true;
        return there;
    }

    private static volatile bool learnRun;
    private static long learnRunCheckedAt;

    /// <summary>
    /// 0140 — ein Stapel des Lernens kann die Art <c>run</c> haben (ein Durchgang der Weltkarte). Bis die Migration
    /// läuft, lehnt die CHECK-Bedingung solche Stapel ab: der Dienst nimmt sie erst danach an, und der Browser blendet
    /// die Durchgänge bis dahin aus (<c>GET /workspace/learn/features</c>).
    /// </summary>
    internal static async Task<bool> LearnRunAsync(SqlConnection connection, CancellationToken ct)
    {
        if (learnRun) return true;

        var now = Environment.TickCount64;
        var last = Interlocked.Read(ref learnRunCheckedAt);
        if (last != 0 && now - last < 30_000) return false;

        await using var cmd = new SqlCommand("""
            SELECT TOP 1 definition FROM sys.check_constraints
            WHERE name = N'ck_learn_batch_kind' AND parent_object_id = OBJECT_ID('app.learn_batch');
            """, connection);
        var there = Cogita.AllowsRun(await cmd.ExecuteScalarAsync(ct) as string);

        Interlocked.Exchange(ref learnRunCheckedAt, now);
        if (there) learnRun = true;
        return there;
    }

    private static volatile bool orbis;

    /// <summary>
    /// 0167 — may a collection be of kind <c>orbis</c>? Only <c>GET /workspace/library/features</c> asks, and it opens a connection only
    /// while the answer is no: so a no is not kept, and the first question after the migration says yes.
    /// </summary>
    internal static async Task<bool> OrbisAsync(Db db, CancellationToken ct)
    {
        if (orbis) return true;
        await using var connection = await db.OpenAsync(ct);
        await using var cmd = new SqlCommand("""
            SELECT definition FROM sys.check_constraints WHERE name = N'ck_library_kind' AND parent_object_id = OBJECT_ID('app.library');
            """, connection);
        if (Library.AllowsOrbis(await cmd.ExecuteScalarAsync(ct) as string)) orbis = true;
        return orbis;
    }

    private static volatile bool contactRules;

    /// <summary>
    /// 0170, block 1 — are there rules "no new conversation with this person", and may a person be reported? All of the block or nothing;
    /// a no is not kept. Until then the choice is shown nowhere and nothing is refused.
    /// </summary>
    internal static async Task<bool> ContactRulesAsync(SqlConnection connection, CancellationToken ct, SqlTransaction? tx = null)
    {
        if (contactRules) return true;
        await using var cmd = new SqlCommand("""
            SELECT CASE WHEN OBJECT_ID(N'app.contact_rule', N'U') IS NOT NULL
                         AND OBJECT_ID(N'app.pair_area', N'U') IS NOT NULL
                         AND EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'ck_report_kind' AND definition LIKE N'%person%')
                         AND EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'ck_report_reason' AND definition LIKE N'%danger%')
                        THEN 1 ELSE 0 END;
            """, connection, tx);
        if ((int)(await cmd.ExecuteScalarAsync(ct))! == 1) contactRules = true;
        return contactRules;
    }

    /// <summary>For the checks only: ask the database again.</summary>
    internal static void ForgetContactRules() => contactRules = false;

    private static volatile bool review;

    /// <summary>
    /// 0168 — is there a review log? All of the migration or nothing. A no is not kept (one cheap question to the catalogue), so
    /// everything works as before until the migration has run, and right after it.
    /// </summary>
    internal static async Task<bool> ReviewAsync(SqlConnection connection, CancellationToken ct, SqlTransaction? tx = null)
    {
        if (review) return true;
        await using var cmd = new SqlCommand("""
            SELECT CASE WHEN OBJECT_ID(N'app.review_key', N'U') IS NOT NULL
                         AND OBJECT_ID(N'app.review_note', N'U') IS NOT NULL
                         AND OBJECT_ID(N'app.tr_review_note_only_added', N'TR') IS NOT NULL
                         AND OBJECT_ID(N'app.review_hold', N'U') IS NOT NULL
                         AND COL_LENGTH(N'app.ai_mcp_link', N'may_review') IS NOT NULL
                         AND COL_LENGTH(N'app.ai_access_part', N'review_rests') IS NOT NULL
                         AND COL_LENGTH(N'app.ai_access', N'key_before') IS NOT NULL
                        THEN 1 ELSE 0 END;
            """, connection, tx);
        if ((int)(await cmd.ExecuteScalarAsync(ct))! == 1) review = true;
        return review;
    }

    internal static async Task<bool> ReviewAsync(Db db, CancellationToken ct)
    {
        if (review) return true;
        await using var connection = await db.OpenAsync(ct);
        return await ReviewAsync(connection, ct);
    }

    private static volatile bool agreement;

    /// <summary>0170, block "agreements" — is it kept who agreed to the terms? A no is not kept: until the migration has run nobody is asked.</summary>
    internal static async Task<bool> AgreementAsync(SqlConnection connection, CancellationToken ct)
    {
        if (agreement) return true;
        await using var cmd = new SqlCommand("SELECT CASE WHEN OBJECT_ID(N'app.agreement', N'U') IS NOT NULL THEN 1 ELSE 0 END;", connection);
        if ((int)(await cmd.ExecuteScalarAsync(ct))! == 1) agreement = true;
        return agreement;
    }

    /// <summary>For the checks: ask the catalogue again.</summary>
    internal static void ForgetAgreement() => agreement = false;

    private static volatile bool entries;

    /// <summary>
    /// 0170, block "GROUP RULES" — may a group describe how one enters it? All seven tables and the columns that came last, or nothing: with
    /// an earlier state of the script it is switched off, and no query fails on a column that is not there. A no is not
    /// kept (as with the review log), so every group stays as it was until the migration has run, and it works right after it.
    /// </summary>
    internal static async Task<bool> EntriesAsync(SqlConnection connection, CancellationToken ct, SqlTransaction? tx = null)
    {
        if (entries) return true;
        await using var cmd = new SqlCommand("""
            SELECT CASE WHEN OBJECT_ID(N'app.group_entry', N'U') IS NOT NULL
                         AND OBJECT_ID(N'app.group_part', N'U') IS NOT NULL
                         AND OBJECT_ID(N'app.group_entry_version', N'U') IS NOT NULL
                         AND OBJECT_ID(N'app.group_person', N'U') IS NOT NULL
                         AND OBJECT_ID(N'app.group_agreement', N'U') IS NOT NULL
                         AND OBJECT_ID(N'app.group_cleared', N'U') IS NOT NULL
                         AND OBJECT_ID(N'app.group_through', N'U') IS NOT NULL
                         AND COL_LENGTH(N'app.group_person', N'group_id') IS NOT NULL
                         AND COL_LENGTH(N'app.group_person', N'told_controller') IS NOT NULL
                         AND COL_LENGTH(N'app.group_through', N'told_controller') IS NOT NULL
                         AND COL_LENGTH(N'app.invitation', N'asks_at') IS NOT NULL
                        THEN 1 ELSE 0 END;
            """, connection, tx);
        if ((int)(await cmd.ExecuteScalarAsync(ct))! == 1) entries = true;
        return entries;
    }

    /// <summary>For the checks: ask the catalogue again.</summary>
    internal static void ForgetEntries() => entries = false;

    /// <summary>What <see cref="EntriesAsync(SqlConnection, CancellationToken, SqlTransaction?)"/> said last, for the words of a query (<c>Audience.AtHome</c>). <c>Db.OpenAsync</c> has asked by then.</summary>
    internal static bool EntriesKnown => entries;

    internal static async Task<bool> EntriesAsync(Db db, CancellationToken ct)
    {
        if (entries) return true;
        await using var connection = await db.OpenAsync(ct);
        return await EntriesAsync(connection, ct);
    }

    private static volatile bool personalLinks;

    /// <summary>
    /// 0171 — does a personal link belong to the person, and can a class place be only for learning? All of it or nothing. A no is not kept: until
    /// the migration has run every link and every place is as it was, and it works right after it.
    /// </summary>
    internal static async Task<bool> PersonalLinksAsync(SqlConnection connection, CancellationToken ct, SqlTransaction? tx = null)
    {
        if (personalLinks) return true;
        await using var cmd = new SqlCommand("""
            SELECT CASE WHEN COL_LENGTH(N'app.access', N'link_own_at') IS NOT NULL
                         AND COL_LENGTH(N'app.access', N'handed_token_sha256') IS NOT NULL
                         AND COL_LENGTH(N'app.access', N'handed_key_sealed') IS NOT NULL
                         AND COL_LENGTH(N'app.access', N'handed_at') IS NOT NULL
                         AND COL_LENGTH(N'app.access', N'link_mark') IS NOT NULL
                         AND COL_LENGTH(N'app.access', N'handed_asks') IS NOT NULL
                         AND COL_LENGTH(N'app.access', N'claimed_at') IS NOT NULL
                         AND COL_LENGTH(N'app.access_holder', N'link_sealed') IS NOT NULL
                         AND COL_LENGTH(N'app.access_holder', N'name_sealed') IS NOT NULL
                         AND COL_LENGTH(N'app.access_holder', N'away_key_sealed') IS NOT NULL
                         AND COL_LENGTH(N'app.access_holder', N'back_until') IS NOT NULL
                         AND OBJECT_ID(N'app.access_link_note', N'U') IS NOT NULL
                         AND COL_LENGTH(N'app.invitation', N'learn_only') IS NOT NULL
                         AND COL_LENGTH(N'app.access', N'learn_only') IS NOT NULL
                        THEN 1 ELSE 0 END;
            """, connection, tx);
        if ((int)(await cmd.ExecuteScalarAsync(ct))! == 1) personalLinks = true;
        return personalLinks;
    }

    /// <summary>What <see cref="PersonalLinksAsync"/> said last, for the words of a query (<c>Audience.Whole</c>). <c>Db.OpenAsync</c> has asked by then.</summary>
    internal static bool PersonalLinksKnown => personalLinks;

    /// <summary>For the checks: ask the catalogue again.</summary>
    internal static void ForgetPersonalLinks() => personalLinks = false;

    private static volatile bool rights;

    /// <summary>
    /// 0172, block "rights" — can a library say how far its texts and files go (Library/Library.Rights.cs)? A no is not kept: until the migration has
    /// run no library keeps rights, and right after it one may.
    /// </summary>
    internal static async Task<bool> RightsAsync(SqlConnection connection, CancellationToken ct, SqlTransaction? tx = null)
    {
        if (rights) return true;
        await using var cmd = new SqlCommand("""
            SELECT CASE WHEN OBJECT_ID(N'app.library_guard', N'U') IS NOT NULL AND OBJECT_ID(N'app.library_reach', N'U') IS NOT NULL THEN 1 ELSE 0 END;
            """, connection, tx);
        if ((int)(await cmd.ExecuteScalarAsync(ct))! == 1) rights = true;
        return rights;
    }

    internal static async Task<bool> RightsAsync(Db db, CancellationToken ct)
    {
        if (rights) return true;
        await using var connection = await db.OpenAsync(ct);
        return await RightsAsync(connection, ct);
    }

    /// <summary>What <see cref="RightsAsync(SqlConnection, CancellationToken, SqlTransaction?)"/> said last, for the words of a query (<c>AiAccess</c>).</summary>
    internal static bool RightsKnown => rights;

    /// <summary>For the checks: ask the catalogue again.</summary>
    internal static void ForgetRights() => rights = false;

    private static bool fetchSources;

    /// <summary>0172, block "fetching" — are there templates for websites (Library/FetchSources.cs)? A no is not kept.</summary>
    internal static async Task<bool> FetchSourcesAsync(SqlConnection connection, CancellationToken ct)
    {
        if (fetchSources) return true;
        await using var cmd = new SqlCommand("SELECT CASE WHEN OBJECT_ID(N'app.fetch_source', N'U') IS NOT NULL THEN 1 ELSE 0 END;", connection);
        if ((int)(await cmd.ExecuteScalarAsync(ct))! == 1) fetchSources = true;
        return fetchSources;
    }

    /// <summary>For the checks: ask the catalogue again.</summary>
    internal static void ForgetFetchSources() => fetchSources = false;
}
