---
title: "turok: rage wars build and code findings"
date: 2026-12-11
tags: [decomp, n64, rage wars]
summary: "five-build comparison table, regional code diffs, dead farness clamp, and actor endianness check from the rage wars decompilation."
unlisted: true
---

measured data across all 5 retail cartridges in [`MoAttic/RageWarsDecomp`](https://github.com/MoAttic/RageWarsDecomp) (`c14dfb7f`). frag tag and cheats menu defects live in the [preservation notes](/blog/2026/10-25-turok-rage-wars-preservation-notes/).

## five builds

all 5 cartridges are 8,388,608 bytes and span 11 build days in october 1999.

| build | cart | build stamp | second stamp | fns | code bytes | rnc | debug residue |
| --- | --- | --- | --- | ---: | ---: | ---: | --- |
| `us` | `nus-nrwe-0` | 1999-10-08 15:39 | none | 4,337 | 1,178,308 | 2,050 | 127 dos paths, 41 sym (`CINEMA.CPP`), ~1,600 rec |
| `us-rev1` | `nus-nrwe-1` | 1999-10-13 14:57 | none | 4,355 | 1,133,540 | 2,050 | 2 `.CPP` paths, 17 sym (`TURRETAI.CPP`), ~13,400 rec |
| `eu` | `nus-nrwp-0` | 1999-10-13 15:24 | 1999-10-08 09:42 (`0x151880`) | 4,254 | 1,114,888 | 2,050 | 64 `pThis->m_` asserts, 14 `DWORD` |
| `eu-x` | `nus-nrwx-0` | 1999-10-15 10:56 | 1999-10-08 09:42 (`0x146880`) | 4,256 | 1,115,600 | 2,050 | 61 `pThis->m_` asserts, 13 `DWORD` |
| `de` | `nus-nrwd-0` | 1999-10-19 10:19 | none | 4,250 | 1,109,496 | 2,233 | none |

toolchain: windows sn systems psy-q (`PSYQ.H`, `DWORD`, dos paths), matched with gcc 2.8.1 (`-G0 -mips3 -O2 -mcpu=VR4300`) plus kmc gcc 2.7.2 on 11 pi/io units (`0x80200500` to `0x802013d8`). `.CPP` units use c-style `pThis` and `CUSet__GetBlockSize` with 0 c++ runtime or mangling hits. all 5 ship `F3DEX.NoN fifo 2.05` and `L3DEX fifo 2.05`.

## regional diffs

non-filler differing function pairs across normalized build elfs:

| pair | diff fns | key delta |
| --- | ---: | --- |
| `eu` vs `eu-x` | 25 | 94 words (`eu`) vs 188 (`eu-x`): language selector + trials gate |
| `de` vs `us` | 46 | closest pair to `de` (`de` vs `us-rev1`: 76) |
| `eu` vs `us` | 153 | ~150 front-end/text changes (`eu-x` vs `us`: 163) |
| `eu` vs `us-rev1` | 175 | `de` vs `eu-x`: 176, `de` vs `eu`: 182, `eu-x` vs `us-rev1`: 188 |

- revision and rev1 overlap: `eu`, `eu-x`, and `de` are all header revision 0 (`0x3f = 0`), carry the 384-byte frag tag fix and 4 small `us-rev1` edits, and omit all 5 `us-rev1` insertions (958, 4,153, 154, 410, 116 words).
- trials opponent gate: `eu-x` and `de` add `lbu status+0x94; beqz` in 4 functions (+8, +20, +8, +92 bytes over `us`/`eu`), driven by one 624-byte trial-opponent writer. `us`, `us-rev1`, and `eu` omit it.
- text and censorship: `eu` holds english, french, italian, and spanish text with english-only menus. `eu-x` adds a 3-way selector (english, french, italian) and leaves spanish unreachable at `0x164738`. `de` has german-only text, +183 rnc streams (2,233), a `0x8bc`-byte sound shift, and `"roboter-fabrik zerstört"` (`0xcf72c`) for `"embryo destroyed"` (`0xcf3c4` in `us`). packed assets were not inspected.

```media eu menu beside eu-x language selector, and us embryo text beside de roboter-fabrik text
```

## farness clamp

`particleCameraScale` computes `farness` twice. nothing reads the second result:

```c https://github.com/MoAttic/RageWarsDecomp/blob/c14dfb7fd920b8bd707249d80affb5fa94289744/Include/Engine/particle.h#L148-L152 particleCameraScale
scale = distFromCamera;
farness = RW_MIN_LT(1.0f, RW_MAX_GT(0.0f, scale - PARTICLE_DEPTH_RAMP_START) / PARTICLE_DEPTH_RAMP_LENGTH);
scale *= desc->scaling->nearScale + (desc->scaling->farScale - desc->scaling->nearScale) * farness;
farness = RW_MAX_GT(0.0f, (distFromCamera - PARTICLE_DEPTH_RAMP_START) / PARTICLE_DEPTH_RAMP_LENGTH);
scale *= 0.001f;
```

gcc 2.8.1 (`-O2 -ffast-math`) emits 0 instructions and 0 constant-pool words for the dead line across all 5 builds. `flow` drops both stores but leaves the compare until `jump2` (post-allocation), extending `distFromCamera` liveness by 34 instructions past `$f0` to `$f4` into `$f5`. deleting the line alters 19 of 58 instruction words.

`eu` (`0x14ef58`) and `eu-x` (`0x143f58`) retain the `-O0` assert strings (`"DistFromCamera >= 0.0f"`, `"pEffect"`, `"pCamera"`) and float pool `16 16 2032 1 | 16 16 2032 1 | 16 2032 16 2032 | 0.001 | 1 | 47.5 4 47.5`, matching `-O0` output byte for byte. the second assignment's original purpose is unknown.

## actor endianness check

`Gobjinst_InitializePlacedActor` calls `Rumble_TestActorStateBit` before `Gobjinst_InitializeActor` sets `actor->flags`, passing the return value as an unused final argument. when bit `0x80000` is clear, [`Rumble_TestActorStateBit`](https://github.com/MoAttic/RageWarsDecomp/blob/c14dfb7fd920b8bd707249d80affb5fa94289744/Source/Engine/actor_state_bits.c#L84-L106) executes 5 `SetN64_GetPackSection` calls and 1 `SetN64_GetPackSectionSize` call:

```c https://github.com/MoAttic/RageWarsDecomp/blob/c14dfb7fd920b8bd707249d80affb5fa94289744/Source/Engine/Instance/gobjinst.c#L2202-L2206 Gobjinst_InitializePlacedActor
lookup = Rumble_TestActorStateBit(&g_world, actorStorage);
Gobjinst_InitializeActor(actorStorage, placement->actorKind, placement->actorVariant, placement->actorId,
    resource0, placement->ownerIndex == 0xFF ? -1 : placement->ownerIndex,
    resource1, amount, *(CVector3 *)placement->vec4, placement->spawnFlags,
    *(CVector3 *)placement->vec10, zero, lookup);
```

measured on `us-rev1` (`pp-1p-match`, ~60 polls/s):

| poll | recomp vs port |
| ---: | --- |
| 5922 | same stale bytes `32 4e 54 4d` in `actor->flags`: big-endian n64 reads `0x80000` set, little-endian pc reads clear |
| 6523 | byte-swapping 3 slots at poll 6522 flips all 3 branches, without override: 450 vs 455 section, 90 vs 91 size |
| 7871 | forced match at 6523 splits again: 465 vs 470 section, 93 vs 94 size |
| 20919 | run end: 750 vs 755 section, 150 vs 151 size, 74 call-count diffs and 1,416 memory diffs unchanged |

root cause: uninitialized `actor->flags` makes the call depend on host byte order. zeroing flags before the call resolves the local 6-lookup mismatch, while the poll 7871 split remains open.
