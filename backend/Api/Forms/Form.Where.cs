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
}
