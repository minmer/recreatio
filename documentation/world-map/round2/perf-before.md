# Perf before

Budget: ~150 draw calls, 300k triangles. idle = frames drawn in 2 s of nothing (must be 0). Frame time = gap between drawn frames (ms), median / p95; cpu = renderer's own ms.

| mode | tier | towers | camera | calls | tris | idle | pan gap med/p95 | pan cpu med | fly gap med/p95 | fly cpu med | dpr |
|---|---|---|---|---|---|---|---|---|---|---|---|
| gpu | phone | 86 | island | 41 | 56304 | 0 | 16.7 / 17.2 | 0.7 | 16.7 / 16.8 | 0.8 | 1.5 |
| gpu | phone | 86 | region | 40 | 60938 | 0 | 16.7 / 17.1 | 0.6 | 16.7 / 16.8 | 0.8 | 1.5 |
| gpu | phone | 86 | tower | 22 | 31428 | 0 | 16.6 / 17.2 | 0.7 | 16.7 / 16.8 | 0.8 | 1.5 |
| gpu | phone | 600 | island | 32 | 127734 | 0 | 16.7 / 17.3 | 1.1 | 16.7 / 16.8 | 1.1 | 1.5 |
| gpu | phone | 600 | region | 38 | 157656 | 0 | 16.7 / 17.4 | 1.3 | 16.6 / 16.9 | 1.3 | 1.5 |
| gpu | phone | 600 | tower | 21 | 118446 | 0 | 16.7 / 17.2 | 1 | 16.7 / 16.8 | 1.1 | 1.5 |
| gpu | desktop | 86 | island | 41 | 110725 | 0 | 16.7 / 17.2 | 0.6 | 16.7 / 16.8 | 0.6 | 1 |
| gpu | desktop | 86 | region | 30 | 92120 | 0 | 16.7 / 17.1 | 0.7 | 16.7 / 16.8 | 0.7 | 1 |
| gpu | desktop | 86 | tower | 28 | 74788 | 0 | 16.7 / 17.1 | 0.5 | 16.7 / 16.8 | 0.7 | 1 |
| gpu | desktop | 600 | island | 32 | 244884 | 0 | 16.7 / 17.3 | 1.1 | 16.7 / 16.8 | 1.1 | 1 |
| gpu | desktop | 600 | region | 35 | 295687 | 0 | 16.7 / 17.5 | 1.3 | 16.7 / 16.9 | 1.5 | 1 |
| gpu | desktop | 600 | tower | 23 | 213469 | 0 | 16.7 / 17.2 | 1 | 16.7 / 16.8 | 1.1 | 1 |
| sw | phone | 86 | island | 41 | 56304 | 0 | 45 / 49.3 | 1 | 39.5 / 48.9 | 0.8 | 1.5 |
| sw | phone | 86 | region | 40 | 60938 | 0 | 57.6 / 61.9 | 1.2 | 51 / 55.5 | 0.8 | 1.5 |
| sw | phone | 86 | tower | 22 | 31428 | 0 | 47.4 / 52.7 | 0.9 | 46.4 / 53.1 | 1 | 1.5 |
| sw | phone | 600 | island | 32 | 127734 | 0 | 64 / 68.3 | 2.6 | 61.1 / 63.1 | 2 | 1.5 |
| sw | phone | 600 | region | 38 | 157656 | 0 | 73.8 / 80.9 | 2.3 | 67.7 / 72.7 | 2.6 | 1.5 |
| sw | phone | 600 | tower | 21 | 118446 | 0 | 63.2 / 66.6 | 2.4 | 64.5 / 85.7 | 2.4 | 1.5 |
