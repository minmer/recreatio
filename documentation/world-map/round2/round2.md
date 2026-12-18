# Round 2 - before / after

Dark palette, full graphics, real GPU, same camera definitions before and after (see [cameras.md](cameras.md)). Left: before (HEAD db22f1ea4). Right: after.

## island (whole island, tilt 52 deg)

Chemia-shaped, 86 towers

| phone 390x844 before | phone after | desktop 1366x768 before | desktop after |
|---|---|---|---|
| ![](before/chemia86-phone-island.webp) | ![](after/chemia86-phone-island.webp) | ![](before/chemia86-desktop-island.webp) | ![](after/chemia86-desktop-island.webp) |

Generated, 600 towers

| phone 390x844 before | phone after | desktop 1366x768 before | desktop after |
|---|---|---|---|
| ![](before/gen600-phone-island.webp) | ![](after/gen600-phone-island.webp) | ![](before/gen600-desktop-island.webp) | ![](after/gen600-desktop-island.webp) |

## region (first top region, 52 deg)

Chemia-shaped, 86 towers

| phone 390x844 before | phone after | desktop 1366x768 before | desktop after |
|---|---|---|---|
| ![](before/chemia86-phone-region.webp) | ![](after/chemia86-phone-region.webp) | ![](before/chemia86-desktop-region.webp) | ![](after/chemia86-desktop-region.webp) |

Generated, 600 towers

| phone 390x844 before | phone after | desktop 1366x768 before | desktop after |
|---|---|---|---|
| ![](before/gen600-phone-region.webp) | ![](after/gen600-phone-region.webp) | ![](before/gen600-desktop-region.webp) | ![](after/gen600-desktop-region.webp) |

## subregion (first leaf region, 52 deg)

Chemia-shaped, 86 towers

| phone 390x844 before | phone after | desktop 1366x768 before | desktop after |
|---|---|---|---|
| ![](before/chemia86-phone-subregion.webp) | ![](after/chemia86-phone-subregion.webp) | ![](before/chemia86-desktop-subregion.webp) | ![](after/chemia86-desktop-subregion.webp) |

Generated, 600 towers

| phone 390x844 before | phone after | desktop 1366x768 before | desktop after |
|---|---|---|---|
| ![](before/gen600-phone-subregion.webp) | ![](after/gen600-phone-subregion.webp) | ![](before/gen600-desktop-subregion.webp) | ![](after/gen600-desktop-subregion.webp) |

## tower (close-up: 4 x tower spacing, 45 deg)

Chemia-shaped, 86 towers

| phone 390x844 before | phone after | desktop 1366x768 before | desktop after |
|---|---|---|---|
| ![](before/chemia86-phone-tower.webp) | ![](after/chemia86-phone-tower.webp) | ![](before/chemia86-desktop-tower.webp) | ![](after/chemia86-desktop-tower.webp) |

Generated, 600 towers

| phone 390x844 before | phone after | desktop 1366x768 before | desktop after |
|---|---|---|---|
| ![](before/gen600-phone-tower.webp) | ![](after/gen600-phone-tower.webp) | ![](before/gen600-desktop-tower.webp) | ![](after/gen600-desktop-tower.webp) |

## low (region framing, tilt 30 deg)

Chemia-shaped, 86 towers

| phone 390x844 before | phone after | desktop 1366x768 before | desktop after |
|---|---|---|---|
| ![](before/chemia86-phone-low.webp) | ![](after/chemia86-phone-low.webp) | ![](before/chemia86-desktop-low.webp) | ![](after/chemia86-desktop-low.webp) |

Generated, 600 towers

| phone 390x844 before | phone after | desktop 1366x768 before | desktop after |
|---|---|---|---|
| ![](before/gen600-phone-low.webp) | ![](after/gen600-phone-low.webp) | ![](before/gen600-desktop-low.webp) | ![](after/gen600-desktop-low.webp) |

## high (region framing, tilt 65 deg)

Chemia-shaped, 86 towers

| phone 390x844 before | phone after | desktop 1366x768 before | desktop after |
|---|---|---|---|
| ![](before/chemia86-phone-high.webp) | ![](after/chemia86-phone-high.webp) | ![](before/chemia86-desktop-high.webp) | ![](after/chemia86-desktop-high.webp) |

Generated, 600 towers

| phone 390x844 before | phone after | desktop 1366x768 before | desktop after |
|---|---|---|---|
| ![](before/gen600-phone-high.webp) | ![](after/gen600-phone-high.webp) | ![](before/gen600-desktop-high.webp) | ![](after/gen600-desktop-high.webp) |

## Budget (budget: ~150 draw calls, 300k triangles)

Frame time = gap between drawn frames during a 3 s mouse pan, median / p95 ms (a flight gives the same picture). Real GPU is vsync-bound (16.7); SwiftShader (software, phone tier, DSF 2) is the slow worst case. Idle = frames drawn in 2 s of rest (0 = good). Cells are before -> after.

| mode | tier | towers | camera | calls | triangles | idle | pan ms med / p95 | after: ms moving / sharp |
|---|---|---|---|---|---|---|---|---|
| gpu | phone | 86 | island | 41 -> 41 | 56304 -> 67794 | 0 -> 0 | 16.7 / 17.2 -> 16.7 / 17.4 | 0.6 / 2.9 |
| gpu | phone | 86 | region | 40 -> 38 | 60938 -> 87868 | 0 -> 0 | 16.7 / 17.1 -> 16.7 / 17.2 | 0.5 / 3 |
| gpu | phone | 86 | tower | 22 -> 20 | 31428 -> 89314 | 0 -> 0 | 16.6 / 17.2 -> 16.7 / 17.3 | 0.9 / 9.8 |
| gpu | phone | 600 | island | 32 -> 32 | 127734 -> 103276 | 0 -> 0 | 16.7 / 17.3 -> 16.7 / 17.6 | 1.1 / 4.1 |
| gpu | phone | 600 | region | 38 -> 38 | 157656 -> 147512 | 0 -> 0 | 16.7 / 17.4 -> 16.7 / 17.4 | 1.7 / 3.9 |
| gpu | phone | 600 | tower | 21 -> 24 | 118446 -> 151650 | 0 -> 0 | 16.7 / 17.2 -> 16.7 / 17.5 | 1.2 / 4.2 |
| gpu | desktop | 86 | island | 41 -> 40 | 110725 -> 127003 | 0 -> 0 | 16.7 / 17.2 -> 16.7 / 17.4 | 0.7 / 0.6 |
| gpu | desktop | 86 | region | 30 -> 31 | 92120 -> 157180 | 0 -> 0 | 16.7 / 17.1 -> 16.7 / 17.3 | 0.5 / 3.6 |
| gpu | desktop | 86 | tower | 28 -> 25 | 74788 -> 143149 | 0 -> 0 | 16.7 / 17.1 -> 16.7 / 17.2 | 0.5 / 0.6 |
| gpu | desktop | 600 | island | 32 -> 32 | 244884 -> 171565 | 0 -> 0 | 16.7 / 17.3 -> 16.7 / 17.4 | 1.1 / 2.1 |
| gpu | desktop | 600 | region | 35 -> 38 | 295687 -> 275575 | 0 -> 0 | 16.7 / 17.5 -> 16.7 / 17.3 | 1.5 / 2.1 |
| gpu | desktop | 600 | tower | 23 -> 26 | 213469 -> 203357 | 0 -> 0 | 16.7 / 17.2 -> 16.7 / 17.3 | 1.2 / 1.2 |
| sw | phone | 86 | island | 41 -> 41 | 56304 -> 67794 | 0 -> 0 | 45 / 49.3 -> 77.6 / 86.9 | 4.1 / 14.3 |
| sw | phone | 86 | region | 40 -> 38 | 60938 -> 87868 | 0 -> 0 | 57.6 / 61.9 -> 89.6 / 98.5 | 0.6 / 63.8 |
| sw | phone | 86 | tower | 22 -> 20 | 31428 -> 89314 | 0 -> 0 | 47.4 / 52.7 -> 76.6 / 84.7 | 0.8 / 12.7 |
| sw | phone | 600 | island | 32 -> 32 | 127734 -> 103276 | 0 -> 0 | 64 / 68.3 -> 93.9 / 99.7 | 3 / 80.4 |
| sw | phone | 600 | region | 38 -> 38 | 157656 -> 147512 | 0 -> 0 | 73.8 / 80.9 -> 124.3 / 133.9 | 3.8 / 123.5 |
| sw | phone | 600 | tower | 21 -> 24 | 118446 -> 151650 | 0 -> 0 | 63.2 / 66.6 -> 93 / 103.9 | 1.4 / 79.6 |

Re-run: the harness (live3d.tsx, cdp.mjs, shoot.mjs, perf.mjs, README.md) lives in the session scratchpad, **not in the repository**; `node shoot.mjs after` and `node perf.mjs after` regenerate the images and the numbers. Camera definitions: [cameras.md](cameras.md).
