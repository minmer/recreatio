using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// 2026-12-29 (0167) — ORBIS (documentation/orbis/ARCHITECTURE.md §3–5). A collection of kind <c>orbis</c> is ONE LAYER of a world: its index as
/// sealed entries, its content as sealed files, both through the same routes as every other collection. The service knows neither which layer
/// lies on which nor what is in it: the layer names its base inside the seal. So it can tell nobody that something lies on a base.
///
/// <para>
/// What it does know: several layers per area are allowed; in a public area a layer is public like a library, except its import records
/// (<see cref="OrbisImportKind"/>); its entries never move into another collection (<see cref="MayMove"/>); an AI link may show it (<c>AiMcp.Orbis.cs</c>).
/// </para>
/// </summary>
public static partial class Library
{
    internal const string OrbisKind = "orbis";

    /// <summary>The records of the imports (what stood there before): for members only, never for a visitor.</summary>
    internal const string OrbisImportKind = "orbis-import";

    /// <summary>Which earlier world a layer was taken from (<c>orbis/transfer/keep.ts</c>): for the people of the area, not for visitors.</summary>
    internal const string OrbisOriginKind = "orbis-origin";

    private static void MapOrbis(WebApplication app) =>
        app.MapGet("/workspace/library/features", LibraryFeaturesAsync);

    /// <summary>What this service and its database can already do — for everybody, nothing about anybody's data.</summary>
    private static async Task LibraryFeaturesAsync(HttpContext ctx, Db db)
    {
        var orbis = await Schema.OrbisAsync(db, ctx.RequestAborted);
        /* 0168 — the review log (Library.Review.cs). */
        var review = await Schema.ReviewAsync(db, ctx.RequestAborted);
        ctx.Response.Headers.CacheControl = "no-cache";
        /* `places`: a place opens every world of its class and may learn in it, also a public one. The app asks before it tells a pupil where they learn. */
        /* 0172 — marks how far a text or file goes (Library.Rights.cs): the app saves no record of rights without it, it would only look like a protection. */
        var rights = await Schema.RightsAsync(db, ctx.RequestAborted);
        await ctx.Response.WriteAsJsonAsync(new { orbis, review, places = orbis, rights });
    }

    /// <summary>Does <c>ck_library_kind</c> (its text from <c>sys.check_constraints</c>) allow the kind <c>orbis</c>?</summary>
    public static bool AllowsOrbis(string? checkDefinition) =>
        checkDefinition is not null && checkDefinition.Contains($"'{OrbisKind}'", StringComparison.Ordinal);
}
