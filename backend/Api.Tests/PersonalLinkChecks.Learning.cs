using System.Collections.Concurrent;
using System.Reflection;
using System.Text.Json;
using System.Text.RegularExpressions;
using Api;
using Kernel;
using Microsoft.AspNetCore.Routing;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.DependencyInjection;

/// <summary>
/// 0171, R34 and R37 — WHAT A PLACE THAT IS ONLY FOR LEARNING REACHES: each kind of collection, a contest and a live lesson, and every WRITING address
/// of the service, found by itself, so that one that is added later is asked too.
/// </summary>
internal static partial class PersonalLinkChecks
{
    private sealed partial class Scenario
    {
        /* -- Collections ------------------------------------------------------------------------------------------------------- */

        /// <summary>What each kind gives to a place for learning: the list and all of it, single entries by their id, or nothing. Written down here once more on purpose.</summary>
        private static readonly Dictionary<string, string> Decided = new()
        {
            ["knowledge"] = "Yes", ["orbis"] = "Yes", ["books"] = "Cited", ["writing"] = "Cited", ["liturgy"] = "Cited", ["notes"] = "No", ["studio"] = "No"
        };

        private async Task<Guid> EntryAsync(Guid library, string kind)
        {
            var id = Guid.NewGuid();
            await ExecAsync("INSERT INTO app.library_entry (id, library_id, kind, sealed, epoch, version, created_at, updated_at) VALUES (@id, @l, @k, @b, 1, 1, @now, @now);", ("@id", id), ("@l", library), ("@k", kind), ("@b", Blob), ("@now", now));
            return id;
        }

        private async Task CollectionsAsync(Guid area, Place whole, Place learns, string wholeCode, string learnCode)
        {
            /* Every kind the database knows is decided, in the service and here. */
            var known = Regex.Matches((string)(await ScalarAsync("SELECT definition FROM sys.check_constraints WHERE name = N'ck_library_kind';"))!, "'([a-z]+)'").Select(m => m.Groups[1].Value).Distinct().Order().ToList();
            var service = ((System.Collections.IEnumerable)typeof(Library).GetField("LearnKinds", BindingFlags.NonPublic | BindingFlags.Static)!.GetValue(null)!).Cast<object>()
                .ToDictionary(p => (string)p.GetType().GetProperty("Key")!.GetValue(p)!, p => p.GetType().GetProperty("Value")!.GetValue(p)!.ToString());
            check(known.SequenceEqual(Decided.Keys.Order()) && service.Count == Decided.Count && Decided.All(d => service.GetValueOrDefault(d.Key) == d.Value),
                $"every kind of collection is decided for places only for learning. Known: {string.Join(", ", known)}; decided: {string.Join(", ", service.Select(s => $"{s.Key}={s.Value}").Order())}");

            /* A kind nobody decided about is refused, as a whole and entry by entry. */
            var from = typeof(Library).GetMethod("LearnsFrom", BindingFlags.NonPublic | BindingFlags.Static)!;
            check(new[] { "newkind", "", null }.All(k => new[] { false, true }.All(byId => from.Invoke(null, [k, byId]) is false)) && from.Invoke(null, ["knowledge", false]) is true,
                "a kind of collection nobody decided about is not read by a place only for learning");

            var made = new Dictionary<string, (Guid Library, Guid Entry)>();
            foreach (var kind in known.Where(k => k is not ("notes" or "orbis"))) { var library = await LibraryAsync(area, kind); made[kind] = (library, await EntryAsync(library, "zz")); }

            bool In(Reply got, Guid id) => got.Status == 200 && got.Body.Contains(Ids.ToText(id), StringComparison.OrdinalIgnoreCase);
            Reply wholeList = await GetAsync($"/seat/{whole.Token}/libraries"), learnList = await GetAsync($"/seat/{learns.Token}/libraries"),
                wholeHeld = await GetAsync("/workspace/libraries", null, wholeCode), learnHeld = await GetAsync("/workspace/libraries", null, learnCode), bothHeld = await GetAsync("/workspace/libraries", null, $"{learnCode},{wholeCode}");
            foreach (var (kind, (library, entry)) in made)
            {
                var (all, cited) = (Decided[kind] == "Yes", Decided[kind] != "No");
                var pick = new { ids = new[] { entry.ToString() } };
                async Task<bool[]> AskAsync(Func<string, string> way, string? link) =>
                [
                    In(await GetAsync(way("/entries"), null, link), entry), In(await GetAsync(way("/entries?light=1&kinds=zz"), null, link), entry),
                    In(await GetAsync(way($"/entries?ids={entry}"), null, link), entry), In(await PostAsync(way("/entries/pick"), pick, null, link), entry)
                ];
                string Seat(string token, string rest) => $"/seat/{token}/library/{library}{rest}";
                string Held(string rest) => $"/workspace/library/{library}{rest}";
                bool[] place = await AskAsync(r => Seat(learns.Token, r), null), before = await AskAsync(r => Seat(whole.Token, r), null), code = await AskAsync(Held, learnCode), codeBefore = await AskAsync(Held, wholeCode), codes = await AskAsync(Held, $"{learnCode},{wholeCode}");
                var row = await GetAsync($"/seat/{learns.Token}/library/{library}");
                check(before.All(b => b) && codeBefore.All(b => b) && In(wholeList, library) && In(wholeHeld, library), $"{kind}: a place and a code of the old kind read it as before");
                check(In(learnList, library) == all && place.SequenceEqual([all, all, cited, cited]) && (row.Status == 200) == cited && (!cited || row.Yes("cited") == !all),
                    $"{kind}: a place only for learning — list {In(learnList, library)}, whole {place[0]}, single entries by id {place[2]}, named {row.Status}");
                check(In(learnHeld, library) == all && code.SequenceEqual([all, all, cited, cited]), $"{kind}: the code held without joining, the same — list {In(learnHeld, library)}, whole {code[0]}, by id {code[2]}");
                check(In(bothHeld, library) && codes.All(c => c), $"{kind}: with another link of the old kind beside it, whoever holds both reads what that one opens");
                check((await AnswerAsync(learns.Token, library, area)).Status == 200 == all, $"{kind}: answers are taken: {all}");
            }
        }

        /* -- A contest and a live lesson ---------------------------------------------------------------------------------------- */

        private const string SeatHeader = "X-Recreatio-Seat";

        private async Task<Reply> AsSeatAsync(HttpMethod method, string path, string token, string? body = null, string? entrant = null)
        {
            using var request = new HttpRequestMessage(method, path) { Content = body is null ? null : new StringContent(body, System.Text.Encoding.UTF8, "application/json") };
            request.Headers.Add(SeatHeader, token);
            if (entrant is not null) request.Headers.Add(Cogita.EntrantHeader, entrant);
            using var response = await http!.SendAsync(request);
            return new Reply((int)response.StatusCode, await response.Content.ReadAsStringAsync());
        }

        private async Task<Guid> SessionAsync(Guid area, Guid host, string kind)
        {
            var id = Guid.NewGuid();
            await ExecAsync("INSERT INTO app.cogita_session (id, area_id, kind, state, epoch, host_role_id, created_at, updated_at) VALUES (@id, @a, @k, N'running', 1, @r, @now, @now);", ("@id", id), ("@a", area), ("@k", kind), ("@r", host), ("@now", now));
            return id;
        }

        private async Task LessonsAsync(Actor lead, Guid area, Place whole, Place learns, List<Guid> sessions)
        {
            foreach (var kind in new[] { "contest", "live", "lesson", "task" })
            {
                var id = await SessionAsync(area, lead.Person, kind);
                sessions.Add(id);
                string Said(string what, string by) => JsonSerializer.Serialize(new { events = new[] { new { eventId = Guid.NewGuid().ToString(), kind = what, epoch = 1, @sealed = Sealed(), plain = kind == "contest" ? $"{{\"participant\":\"{Cogita.EntrantId(by)}\"}}" : (string?)null } } });
                string secret = Token.NewSecret() + Token.NewSecret(), others = Token.NewSecret() + Token.NewSecret();
                var joined = await AsSeatAsync(HttpMethod.Post, $"/cogita/session/{id}/events", learns.Token, Said("join", secret), secret);
                var answered = await AsSeatAsync(HttpMethod.Post, $"/cogita/session/{id}/events", learns.Token, Said("answer", secret), secret);
                var other = await AsSeatAsync(HttpMethod.Post, $"/cogita/session/{id}/events", whole.Token, Said("join", others), others);
                var there = await AsSeatAsync(HttpMethod.Get, $"/cogita/session/{id}", learns.Token);
                var heard = await AsSeatAsync(HttpMethod.Get, $"/cogita/session/{id}/events", learns.Token);
                check(there.Status == 200 && (await GetAsync($"/seat/{learns.Token}/cogita/sessions")).Body.Contains(Ids.ToText(id), StringComparison.OrdinalIgnoreCase), $"{kind}: a place only for learning is told of it and opens it");
                check(joined.Status == 200 && other.Status == 200 && answered.Status == 200 && heard.Status == 200 && heard.List("events").Count == 2, $"{kind}: it takes part like every other place; it hears its own answers, not those of others ({joined.Status}/{other.Status}, {answered.Status}, {heard.Status}) {(answered.Status == 200 ? "" : answered.Body)}");
                foreach (var hosts in new[] { ("state", (object)new { state = "closed" }), ("link/new", new { round = 1 }), ("link/end", new { }), ("game", new { }) })
                    check((await AsSeatAsync(HttpMethod.Post, $"/cogita/session/{id}/{hosts.Item1}", learns.Token, JsonSerializer.Serialize(hosts.Item2))).Status is 400 or 401 or 403 or 404, $"{kind}: it does not lead it ({hosts.Item1})");
                check((await AsSeatAsync(HttpMethod.Get, $"/workspace/cogita/session/{id}/seats", learns.Token)).Status is 401 or 403 or 404, $"{kind}: the service gives it no list of who is there");
            }
        }

        /* -- Every writing address ------------------------------------------------------------------------------------------------ */

        /// <summary>What a place only for learning may do besides reading: its own link, its account, learning, and taking part. Everything else is a no, as for a link that does not exist.</summary>
        private static readonly string[] Learns =
        [
            "/seat/{token}/take", "/seat/{token}/rotate", "/seat/{token}/renewal", "/seat/{token}/bind", "/seat/{token}/holder-link", "/seat/{token}/confirm", "/seat/{token}/verify",
            "/seat/{token}/name", "/seat/{token}/identity", "/seat/{token}/identity/reseal", "/seat/{token}/agreement",
            "/seat/{token}/learn/batches", "/seat/{token}/learn/due", "/seat/{token}/learn/library/{id:guid}/report", "/seat/{token}/library/{id:guid}/entries/pick",
            "/cogita/session/{id:guid}/events", "/cogita/session/{id:guid}/position", "/cogita/session/{id:guid}/state", "/cogita/session/{id:guid}/link/end", "/cogita/session/{id:guid}/link/new",
            "/cogita/session/{id:guid}/game", "/cogita/session/{id:guid}/game/value", "/cogita/session/{id:guid}/file/{fileId:guid}/{n:int}", "/cogita/play"
        ];

        /// <summary>What the code alone may do before somebody joins.</summary>
        private static readonly string[] CodeDoes =
        [
            "/links/person", "/links/keys", "/workspace/library/{id:guid}/entries/pick", "/workspace/learn/library/{id:guid}/report", "/cogita/play", .. Learns.Where(a => a.StartsWith("/cogita/session/"))
        ];

        /// <summary>What an account that holds such a place may do with it, and nobody else.</summary>
        private static readonly string[] HolderDoes = ["/workspace/seat/{id:guid}/own-link", "/workspace/seat/{id:guid}/let-go", "/workspace/seat/{id:guid}/back"];

        private List<(string Method, string Route)> Writing() => app!.Services.GetServices<EndpointDataSource>().Concat(((IEndpointRouteBuilder)app).DataSources).SelectMany(d => d.Endpoints).OfType<RouteEndpoint>()
            .SelectMany(e => (e.Metadata.GetMetadata<HttpMethodMetadata>()?.HttpMethods ?? []).Where(m => m is "POST" or "PUT" or "DELETE" or "PATCH").Select(m => (m, "/" + e.RoutePattern.RawText!.TrimStart('/')))).Distinct().OrderBy(e => e).ToList();

        /// <summary>One body with whatever an address may ask for, so that the question gets as far as the one who asks.</summary>
        private string Anything(Guid id, string token, string proof, Guid area, Guid library) => JsonSerializer.Serialize(new Dictionary<string, object?>
        {
            ["messageId"] = id.ToString(), ["epoch"] = 1, ["bodySealed"] = Sealed(), ["sealed"] = Sealed(), ["signature"] = Sealed(), ["signedAt"] = now.ToUnixTimeSeconds(), ["through"] = now, ["sendAt"] = now.AddHours(2),
            ["kind"] = "reaction", ["value"] = "+", ["settings"] = new { }, ["topicId"] = Guid.NewGuid().ToString(), ["titleSealed"] = Sealed(), ["nameSealed"] = Sealed(60), ["ownNameSealed"] = Sealed(60), ["nameEpoch"] = 1,
            ["version"] = 1, ["registrationId"] = id.ToString(), ["stepId"] = id.ToString(), ["done"] = true, ["agreed"] = true, ["areaId"] = area.ToString(), ["libraryId"] = library.ToString(), ["ids"] = new[] { id.ToString() },
            ["proofs"] = new[] { proof }, ["proof"] = proof, ["seatToken"] = token, ["token"] = token, ["link"] = token, ["roleId"] = id.ToString(), ["seatId"] = id.ToString(), ["closed"] = false, ["state"] = "closed",
            ["values"] = new[] { new { fieldId = id.ToString(), @sealed = Sealed(), wrappedKey = Sealed() } }, ["events"] = new[] { new { eventId = Guid.NewGuid().ToString(), kind = "answer", epoch = 1, plain = "{}" } }, ["wrapPublicKey"] = Sealed(), ["signPublicKey"] = Sealed(), ["privateSealed"] = Sealed()
        });

        private static string Here([System.Runtime.CompilerServices.CallerFilePath] string here = "") => here;

        private static string Sameness(Reply reply)
        {
            if (reply.Status is 401 or 403 or 404) return "no";
            var body = Regex.Replace(reply.Body, "\"(asOf|now|at|until|from)\":\"[^\"]*\"", "");
            return reply.Status + " " + Regex.Replace(body, "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}", "id");
        }

        /// <summary>
        /// The service counts what one address asks in an hour. All questions here come from one address: with the allowance used up, everybody would get
        /// the same "too many", and the comparison would say nothing. The checks after these need the allowance as well.
        /// </summary>
        private static void ForgetCounts()
        {
            foreach (var (type, name) in new[] { (typeof(Reports), "Recent"), (typeof(Entry), "Asked"), (typeof(Cogita), "CodeTries"), (typeof(Cogita), "TemporaryCalls"), (typeof(LibraryCatalog), "Asked"), (typeof(MapTelemetry), "Recent") })
                ((System.Collections.IDictionary)type.GetField(name, BindingFlags.NonPublic | BindingFlags.Static)!.GetValue(null)!).Clear();
        }

        /// <summary>How many rows each table has, without what everybody writes by asking.</summary>
        private async Task<Dictionary<string, long>> RowsOfAllAsync()
        {
            var rows = new Dictionary<string, long>();
            await using var cmd = await CommandAsync("SELECT t.name, SUM(p.rows) FROM sys.tables t JOIN sys.partitions p ON p.object_id = t.object_id AND p.index_id IN (0, 1) WHERE t.schema_id = SCHEMA_ID(N'app') GROUP BY t.name;", []);
            await using var c = cmd.Connection;
            await using var reader = await cmd.ExecuteReaderAsync();
            while (await reader.ReadAsync()) rows[reader.GetString(0)] = reader.GetInt64(1);
            return rows;
        }

        private async Task WritingAsync(Guid area, Guid library, Guid chat, Guid calendar, Place whole, Place learns, string wholeCode, string learnCode, List<Guid> sessions)
        {
            var (task, form, sent) = (Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid());
            await ExecAsync("""
                INSERT INTO app.module (id, kind, created_at, area_id, config) VALUES (@m, N'form', @now, @a, N'{}');
                INSERT INTO app.registration (id, part_id, submitted_at, access_id) VALUES (@w, @m, @now, @whole), (@l, @m, @now, @learns);
                """, ("@m", form), ("@now", now), ("@a", area), ("@w", task), ("@l", sent), ("@whole", whole.Id), ("@learns", learns.Id));
            var things = new[] { chat, calendar, area, library, form, task, sent, whole.Id, learns.Id, sessions[0] };
            var addresses = Writing();
            var program = Regex.Matches(Source("Program.cs"), @"^\s*(\w+)\.Map\(app\);", RegexOptions.Multiline).Select(m => m.Groups[1].Value).Where(m => m != "AiMcp").ToList();
            var here = Regex.Matches(File.ReadAllText(Path.Combine(Path.GetDirectoryName(Here())!, "PersonalLinkChecks.cs")), @"(\w+)\.Map\(app\);").Select(m => m.Groups[1].Value).ToHashSet();
            check(program.Count > 40 && program.All(here.Contains), $"writing addresses: the checks ask the whole service, not a part of it (missing: {string.Join(", ", program.Where(p => !here.Contains(p)))})");
            check(addresses.Count > 300 && addresses.Count(a => a.Route.Contains("/seat/{token}")) >= 30, $"writing addresses: found by themselves ({addresses.Count}, {addresses.Count(a => a.Route.Contains("/seat/{token}"))} of them with a personal link)");

            /* By a link in the address, in the header of a session, in the question or in the body; by the code in its header or in the body. */
            var ways = new (string Name, string Learner, string Whole, string[] May, Func<(string, string), bool> For)[]
            {
                ("link", learns.Token, whole.Token, Learns, a => true), ("code", learnCode, wholeCode, CodeDoes, a => !a.Item2.Contains("{token}"))
            };
            var before = await RowsOfAllAsync();
            var (told, meant, cells) = (new ConcurrentBag<string>(), new ConcurrentDictionary<string, byte>(), 0);
            var tooMany = new ConcurrentDictionary<string, byte>();
            async Task<Reply> AskAsync((string Method, string Route) a, string way, string secret, Guid thing)
            {
                var path = Regex.Replace(a.Route.Replace("{token}", way == "link" ? secret : "x"), @"\{[^}]*:int\}", "0");
                path = Regex.Replace(path, @"\{[^}]*\}", thing.ToString());
                using var request = new HttpRequestMessage(new HttpMethod(a.Method), path + (way == "link" ? $"?seat={secret}" : $"?links={secret}"));
                if (way == "link") request.Headers.Add(SeatHeader, secret); else request.Headers.Add(Callers.Header, secret);
                request.Content = new StringContent(Anything(thing, way == "link" ? secret : "x", way == "code" ? secret : "x", area, library), System.Text.Encoding.UTF8, "application/json");
                ForgetCounts();
                using var response = await http!.SendAsync(request);
                if ((int)response.StatusCode == 429) tooMany.TryAdd($"{way} {a.Method} {a.Route}", 0);
                return new Reply((int)response.StatusCode, await response.Content.ReadAsStringAsync());
            }
            /* The old kind is asked last: what it may do changes things. */
            foreach (var old in new[] { false, true })
                foreach (var (way, learner, wholeOne, may, fits) in ways)
                    await Parallel.ForEachAsync(addresses.Where(a => fits(a) && !may.Contains(a.Route)), new ParallelOptions { MaxDegreeOfParallelism = 8 }, async (address, _) =>
                    {
                        foreach (var thing in address.Route.Replace("{token}", "").Contains('{') ? things : [area])
                        {
                            var unknown = Sameness(await AskAsync(address, way, way == "link" ? Token.NewSecret() : Base64Url.Encode(System.Security.Cryptography.RandomNumberGenerator.GetBytes(32)), thing));
                            var said = await AskAsync(address, way, old ? wholeOne : learner, thing);
                            Interlocked.Increment(ref cells);
                            if (Sameness(said) == unknown) continue;
                            if (old) meant.TryAdd($"{way} {address.Method} {address.Route}", 0); else told.Add($"{way} {address.Method} {address.Route}: {said.Status} {(said.Body.Length > 120 ? said.Body[..120] : said.Body)} — unknown: {unknown[..Math.Min(80, unknown.Length)]}");
                        }
                    });
            ForgetCounts();
            check(tooMany.IsEmpty, $"writing: no question was turned away only because too many were asked: {string.Join("; ", tooMany.Keys.Order().Take(12))}");
            check(told.IsEmpty, $"writing: {told.Count} answers to a place or a code only for learning differ from those to one that does not exist: {string.Join("; ", told.Order().Take(12))}");
            check(meant.Count >= 12 && new[] { "/seat/{token}/chat/{id:guid}/messages", "/seat/{token}/chat/{id:guid}/typing", "/seat/{token}/chat/{id:guid}/topics", "/links/chats" }.All(w => meant.Keys.Any(k => k.EndsWith("POST " + w))),
                $"… and the question means something: at {meant.Count} of these addresses the old kind gets another answer");
            Console.WriteLine($"PersonalLinkChecks: {cells} questions to {addresses.Count} writing addresses; the old kind is answered differently at {meant.Count}: {string.Join(", ", meant.Keys.Order())}");

            /* And nothing was written for it, whatever the answers said. */
            var mid = await CountAsync("SELECT COUNT(*) FROM app.chat_message m WHERE m.author_access_id = @s;", ("@s", learns.Id));
            check(mid == 0, "… nothing it sent stands in a conversation");
            check(before.Count > 100, "… (the tables are counted)");
            await ExecAsync("DELETE FROM app.registration WHERE part_id = @m; DELETE FROM app.module WHERE id = @m;", ("@m", form));
        }

        /// <summary>An account that holds nothing but such a place, against one that holds nothing at all.</summary>
        private async Task HolderWritesAsync(Actor holder, Actor nobody, Guid area, Guid library, Guid chat, Guid calendar, Place learns, List<Guid> sessions)
        {
            var told = new ConcurrentBag<string>();
            var cells = 0;
            var addresses = Writing().Where(a => a.Route.StartsWith("/workspace/") && a.Route.Contains(":guid}") && !HolderDoes.Contains(a.Route)).ToList();
            await Parallel.ForEachAsync(addresses, new ParallelOptions { MaxDegreeOfParallelism = 8 }, async (a, _) =>
            {
                foreach (var thing in new[] { chat, calendar, area, library, learns.Id, sessions[0] })
                {
                    var path = Regex.Replace(Regex.Replace(a.Route, @"\{[^}]*:int\}", "0"), @"\{[^}]*\}", thing.ToString());
                    var body = Anything(thing, "x", "x", area, library);
                    Reply his = await SendAsync(new HttpMethod(a.Method), path, holder, body), none = await SendAsync(new HttpMethod(a.Method), path, nobody, body);
                    Interlocked.Increment(ref cells);
                    if (Sameness(his) != Sameness(none)) told.Add($"{a.Method} {a.Route}: {his.Status} — {none.Status}");
                }
            });
            check(cells > 500 && told.IsEmpty, $"an account that holds such a place writes nowhere in the group ({cells} questions): {string.Join("; ", told.Distinct().Order().Take(12))}");
        }
    }
}
