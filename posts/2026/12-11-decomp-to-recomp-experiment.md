---
title: "decomp first vs recomp first"
date: 2026-12-11
tags: [decomp, recomp, rage wars, timesplitters]
summary: "side by side measured comparison of rage wars (decomp first) and timesplitters (recomp first)."
unlisted: true
---

measured comparison of [turok: rage wars](https://github.com/MoAttic/RageWarsDecomp) (decomp first, n64) and [timesplitters](https://github.com/MoAttic/TimeSplittersDecomp) (recomp first, ps2).

## project comparison

| metric | rage wars (decomp first) | timesplitters (recomp first) |
| --- | --- | --- |
| target | n64 `vr4300`, gcc 2.8.1 | ps2 `r5900`, gcc 2.9 `ee-991111` |
| builds | 5 carts (`nus-nrwe-0/1`, `nus-nrwp-0`, `nus-nrwx-0`, `nus-nrwd-0`) | 3 discs (`slus-20090` v2.00/v1.10, `sles-50078` eu) |
| primary code | 1,133,540 bytes (`us-rev1`, 4,355 fns) | 978,924 bytes (`us-2.0`, 2,669 fns) |
| match at playable port | 92.43% (`1,044,400 / 1,129,952` bytes, 100% c) | 0% required (static recomp on day one) |
| current decomp | 100.00% across 5 builds (`c14dfb7f`, 41,938,786 bytes) | 63.39% code, 91.64% fns on `us-2.0` (`3b84b475`, 24.56% of 7,859,454-byte elf) |
| port layout | native c from matched decomp | 302 units: 124 game, 161 shim, 17 `vu` |
| parity seam | controller replays vs recomp oracle | per-function promotion into running recomp |

## measured milestones

| project | checkpoint | measured data |
| --- | --- | --- |
| rage wars | 2026-10-23 (`a72b850f4`) | `us-rev1` 92.43% matched, 117 `NON_MATCHING`, 4 `FAKEMATCH`, 434 / 4,353 fns named (18.9%) |
| rage wars | replay suite | 729 movies: 643 ok, 79 crash, 5 hang, 2 stop. 63-movie coverage: 31.9% fns (`1,347 / 4,223`), 29.3% lines, 19.0% branches |
| rage wars | byte reach | 42.47% port vs 63.34% recomp (of 1,007,824 bytes), reached fns: 237 match, 880 differ, 205 missing, 25 port-only |
| rage wars | oracle findings | 12 [cheats menu freeze](/blog/2026/10-25-turok-rage-wars-preservation-notes/) movies after fixing 3 recomp jump tables, 13 stack-padding crashes fixed (`8543a4836`) |
| rage wars | 2026-12-13 (`c14dfb7f`) | 100.00% matched across all 5 builds (4,250 to 4,355 fns per build) |
| timesplitters | day-one partition | 5 ps2 shim subsystems (`boot`, `ee`, `gs`, `iop`, `vu`), 6 host modules (`client`, `game`, `qcommon`, `renderer`, `sys`, `ui`) |
| timesplitters | playable port | runs `us-2.0` (2,606,981 bytes), `us-1.1` (2,538,278), `eu` (2,714,195) with mouse, gamepad, widescreen, `.ps2` saves |
| timesplitters | promotion (`015a35c6`) | 495 matched functions promoted from decomp into the running port across all 3 editions |
| timesplitters | 2026-12-14 (`3b84b475`) | `us-2.0` 63.39% code (`620,500 / 978,924`), 91.64% fns (`2,446 / 2,669`), `us-1.1` 63.47%, `eu` 63.41% |

## measured tradeoffs

- match percentage did not predict runtime stability: rage wars reached 92.43% matched and 100% c before replays surfaced 79 crashes in 729 movies.
- a recomp oracle still needs branch verification: the rage wars recomp passed 12 cheats-menu freeze movies until 3 jump-table bugs were fixed.
- starting from recomp removes the match gate before building input, render, audio, and save layers, while allowing matched functions to replace recompiled ones against the same live executable. total time to 100% match plus full native port remains open while timesplitters is at 63.39% code.
