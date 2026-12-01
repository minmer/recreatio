using Api;

/// <summary>2026-11-30 — schreibende Aufrufe mit dem Sitzungskeks nur von den eigenen Seiten (CSRF).</summary>
internal static class OriginGuardChecks
{
    public static void Run(Action<bool, string> check)
    {
        string[] own = ["https://recreatio.pl"];
        const string host = "api.recreatio.pl";

        check(OriginGuard.Allowed("POST", true, "https://recreatio.pl", host, own), "origin guard: the own site writes");
        check(OriginGuard.Allowed("POST", true, "https://RECREATIO.pl", host, own), "origin guard: the origin is compared without case");
        check(!OriginGuard.Allowed("POST", true, "https://evil.example", host, own), "origin guard: a foreign site cannot write with the visitor's session");
        check(!OriginGuard.Allowed("DELETE", true, "https://evil.example", host, own), "origin guard: every writing method is covered");
        check(!OriginGuard.Allowed("POST", true, "null", host, own), "origin guard: an opaque origin (sandboxed frame) cannot write with the session");
        check(!OriginGuard.Allowed("POST", true, "https://recreatio.pl.evil.example", host, own), "origin guard: a look-alike origin is foreign");
        check(OriginGuard.Allowed("GET", true, "https://evil.example", host, own), "origin guard: reading is not its business (CORS decides who sees the answer)");
        check(OriginGuard.Allowed("OPTIONS", true, "https://evil.example", host, own), "origin guard: the preflight goes through to CORS");
        check(OriginGuard.Allowed("POST", false, "https://evil.example", host, own), "origin guard: without the session cookie nothing is forged (links, seats, add-ons, assistants)");
        check(OriginGuard.Allowed("POST", true, null, host, own), "origin guard: no Origin — not a browser");
        check(OriginGuard.Allowed("POST", true, "", host, own), "origin guard: an empty Origin — not a browser");
        check(OriginGuard.Allowed("POST", true, "http://127.0.0.1:5173", "127.0.0.1:5173", own), "origin guard: the same origin always writes (development behind the proxy)");
        check(!OriginGuard.Allowed("POST", true, "http://127.0.0.1:5173", "127.0.0.1:5174", own), "origin guard: another port is another origin");
        check(OriginGuard.Allowed("POST", true, "https://app.example", host, ["https://recreatio.pl", "https://app.example"]), "origin guard: every configured origin writes");
    }
}
