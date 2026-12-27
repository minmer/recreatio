/* DOWN STEP OF 0164 — how the map loads and moves. Not embedded, never run by the service: an operator runs it by hand. Afterwards no report is
   kept; the browsers' reports are refused silently. Then remove the row of 0164 from `app.schema_version` so a later start applies it again.

   Runs on SQL Server 2012/2014; running it again changes nothing. */

IF OBJECT_ID('app.map_telemetry', 'U') IS NOT NULL DROP TABLE app.map_telemetry;
