# Own recordings for the Cantorium benchmark

Put recordings here to measure the Cantorium's analysis on real singing (they stay on this machine: `*.wav`, `*.musicxml` and
`*.mxl` in this folder are ignored by git).

- `<piece>__<voice>.wav` — one sung voice, mono or stereo (the first channel is used), any sample rate.
- `<piece>.musicxml` (or `.mxl`) — the score; `<voice>` is the part's name or id in it ("Tenor", "P3").
- A WAV without a score is analysed in free mode (notes found in the singing, key detected).

Run `cd frontend && node scripts/cantorium-bench.mjs own`; the table is printed and written to
`scripts/cantorium/bench-results.json`.
