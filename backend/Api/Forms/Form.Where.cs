using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// PEOPLE-AND-GROUPS.md §10.1 BB3 — die Frage, die das Personenfenster an ein Formular stellt (<see cref="Where"/>):
/// sieht dieses Konto seine Einsendungen? Dieselbe Prüfung wie die Kanzlei (<c>/part/{id}/registrations</c>, R3).
/// </summary>
public static partial class Form
{
    internal static async Task<bool> MayOfficeOfAsync(SqlConnection connection, Guid accountId, Guid moduleId, CancellationToken ct)
    {
        var sheet = await SheetAsync(connection, moduleId, ct);
        return sheet is not null && await MayOfficeAsync(connection, accountId, sheet, ct);
    }

    /// <summary>Does the office of this form ask (0169: a form whose pages lie in the bin opens for nobody else)?</summary>
    private static async Task<bool> OfficeAsksAsync(HttpContext ctx, Db db, SqlConnection connection, Guid formId) =>
        await Auth.WhoAsync(ctx, db) is { } who && await MayOfficeOfAsync(connection, who.AccountId, formId, ctx.RequestAborted);
}
