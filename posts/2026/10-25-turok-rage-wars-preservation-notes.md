---
title: "turok: rage wars bugs and cut items"
date: 2026-10-25
updated: 2026-12-19
tags: [decomp, n64, rage wars, preservation]
summary: "verified original n64 bugs, compiler hazards, and cut regional content from the matched rage wars decompilation."
---

all findings come from [`MoAttic/RageWarsDecomp`](https://github.com/MoAttic/RageWarsDecomp) (`6ff5531`, 100% matched across all five cartridges). cheats and the gameshark rapid fire bug live in [turok: rage wars cheats](/blog/2026/12-19-turok-rage-wars-cheats/). string and asset listings live in [turok: rage wars excavation](/blog/2026/12-19-turok-rage-wars-excavation/).

## frag tag bug

winning the two-player frag tag trial on `us` (`nus-nrwe-0`, black cart, 1999-10-08, sha256 `d0433043`) reports failure and withholds the medal.[^1] `us-rev1` (`nus-nrwe-1`, grey cart, 1999-10-13, sha256 `5dfbae59`) and all european cartridges ship the fix.

```media clip: frag tag trial won on black cartridge, failed results screen
```

`Frontend_GetMatchEndReason` tests the score limit before frag tag:

```c https://github.com/MoAttic/RageWarsDecomp/blob/6ff5531/Source/Ui/Tsmos/Screens/match_reason.c#L127-L140 Frontend_GetMatchEndReason
if (Player_CheckScoreLimit((struct Round *)&g_playerViewRenderContext) != 0)
    return MATCH_END_SCORE_LIMIT;
if (g_currentResultMode.kind == 1 &&
    Player_CheckTotalScoreWin((struct Root *)&g_playerViewRenderContext) != 0)
    return MATCH_END_TAG_LIMIT; /* skipped on us */
```

frag tag stores `0` for no score limit. on `us`, `Player_CheckScoreLimit` checks `mode == 0` only in team play, so solo play matches `0 <= score` on the newest-first list head (a bot) and sets `humanWon = 0`. `us-rev1` and later builds hoist the check to the top:

```c https://github.com/MoAttic/RageWarsDecomp/blob/6ff5531/Source/Ai/playerai.c#L1706-L1759 Player_CheckScoreLimit
if (Cinema_IsSequenceActive() || Cinema_IsSequenceInWindow()
#if !defined(VERSION_US)
    || gameStatus()->mode == 0 /* fixed: all modes */
#endif
) return 0;
if (gameStatus()->teams != 0) {
#if defined(VERSION_US)
    if (gameStatus()->mode == 0) return 0; /* us: teams only */
#endif
    ...
} else {
    for (player = round->players; player != 0; player = player->next) {
        if (gameStatus()->mode <= player->scores->score && currentGame()->controllerMode != 0) {
            gameStatus()->humanWon = (player->kind < 4) ? 1 : 0;
            if (player->kind < 4 || currentGame()->controllerMode != 1) return 1;
        }
    }
}
```

`ScenarioSetup_OpenResultsScreen` awards the trial only when `humanWon == 1`. keeping limit queries read-only removes the bug.

## cheats menu freeze

on the main menu, open cheats, choose go back, then press down and a while closing (five presses ~0.25 s apart). confirmed on `us-rev1` across 12 native replays and in the static recomp after fixing three jump tables (`cake-taste` `3d225f2`).

```media clip: cheats menu go back, down, a freeze
```

`Menu_HandleExtraOptionsChoice` on `us`, `us-rev1`, `eu`, and `eu-x` ignores transition mode `2` (closing), letting `950` (credits) open after `940` (go back). `de` (`nus-nrwd-0`, 1999-10-19) guards `Menu_HandleGermanExtraOptionsChoice` with `SmpSlider_GetTransitionMode(g_extraOptionsScreen->dialog) != 3`:

```c https://github.com/MoAttic/RageWarsDecomp/blob/6ff5531/Source/Menu/extraoptions.c#L525-L538 Menu_HandleExtraOptionsChoice
if (g_extraOptionsScreen->open == 0) {
    Menu_ShowExtraOptionsPanel();
} else {
    switch (Menu_GetFocusedElementId()) {
    case 940: SmpSlider_SetTransitionMode(g_extraOptionsScreen->dialog, 2); Menu_ApplyExtraOptionFlags(); break;
    case 950: Menu_OpenOptionsKeypad(); break;
    }
}
```

closing scales dialog width to `0` (`1.0`, `0.667`, `0.333`, `0.0`), yielding `rectangleWidth = -0.0f` inside `Combine_DrawClippedQuad`:

```c https://github.com/MoAttic/RageWarsDecomp/blob/6ff5531/Source/Menu/Gfx/combine.c#L530-L534 Combine_DrawClippedQuad
if (left < clipLeft) {
    horizontalClipDelta = scaleClip_gfxDrawclippedgradientquad(
        rightU - leftU, ((f32) (clipLeft - left) / rectangleWidth));
```

boot unmasks the n64 fpu divide-by-zero trap (`osSetFpcCsr`, bit `0x400`), so `1 / -0.0f` stops the thread. gating input on transition mode `3` and skipping `rectangleWidth <= 0.0f` prevents it.

## dead farness clamp

`particleCameraScale` computes `farness` twice even though nothing reads the second value:

```c https://github.com/MoAttic/RageWarsDecomp/blob/6ff5531/Include/Engine/particle.h#L148-L152 particleCameraScale
scale = distFromCamera;
farness = RW_MIN_LT(1.0f, RW_MAX_GT(0.0f, scale - PARTICLE_DEPTH_RAMP_START) / PARTICLE_DEPTH_RAMP_LENGTH);
scale *= desc->scaling->nearScale + (desc->scaling->farScale - desc->scaling->nearScale) * farness;
farness = RW_MAX_GT(0.0f, (distFromCamera - PARTICLE_DEPTH_RAMP_START) / PARTICLE_DEPTH_RAMP_LENGTH);
scale *= 0.001f;
```

gcc 2.8.1 (`-O2 -ffast-math`) drops the dead store while holding `distFromCamera` live in `$f5` across 34 instructions; deleting the line changes 19 of 58 words. unstripped `-O0` rodata in `eu` (`0x14ef58`) and `eu-x` (`0x143f58`) still retains `"DistFromCamera >= 0.0f"`, `"pEffect"`, and `"pCamera"`.

## actor flags endianness

`Gobjinst_InitializePlacedActor` calls `Rumble_TestActorStateBit` before `Gobjinst_InitializeActor` sets `actor->flags`, passing the return value to an unused final argument:

```c https://github.com/MoAttic/RageWarsDecomp/blob/6ff5531/Source/Engine/Instance/gobjinst.c#L2202-L2206 Gobjinst_InitializePlacedActor
lookup = Rumble_TestActorStateBit(&g_world, actorStorage);
Gobjinst_InitializeActor(actorStorage, placement->actorKind, placement->actorVariant, placement->actorId,
    resource0, placement->ownerIndex == 0xFF ? -1 : placement->ownerIndex,
    resource1, amount, *(CVector3 *)placement->vec4, placement->spawnFlags,
    *(CVector3 *)placement->vec10, zero, lookup);
```

on `us-rev1` at poll 5922, stale bytes `32 4e 54 4d` sit in `actor->flags`: big-endian n64 reads bit `0x80000` set while little-endian pc reads it clear, running five extra `SetN64_GetPackSection` calls and one extra `SetN64_GetPackSectionSize` call. zeroing `actor->flags` removes the split.

## compiler and 64 bit hazards

`Scene_FindAlternateTriggerRange` and `Scene_FindActorTriggerRange` in `Source/Engine/scene.c` pass uninitialized locals as the first two arguments to `Defs_FindSortedGroupRange` while assigning them inside a comma expression in argument four. sn64 and gcc evaluate right-to-left and mask it; clang on aarch64 evaluates left-to-right and faults. `packMtx`, `GraphU64_PackFixedMatrix`, `Lighting_AccumulateVertexLighting`, and `Camera_AnimateViewColorsAndLight` cast negative `f32` values directly to `u32`, which wraps on mips `trunc.w.s` and x86_64 but saturates to `0` under arm64 `fcvtzu`.

## cut and censored items

`eu-x` exposes a three-way english, french, and italian language selector while leaving a spanish string table unreachable at rom offset `0x164738`. `de` (`nus-nrwd-0`) adds 183 censored rnc streams (`2,233` vs `2,050`), shifts sound data by `0x8bc` bytes, and replaces `"embryo destroyed"` (`0xcf3c4` in `us`) with `"roboter-fabrik zerstört"` (`0xcf72c`). european builds also keep seven leftover french text shards from turok 2 (`Leftover/EarlierBuild/Turok2Relics`), and `us` and `us-rev1` keep sn systems psy-q debug paths and symbol records (`CINEMA.CPP` and `TURRETAI.CPP`).

[^1]: https://www.cbr.com/turok-rage-wars-rarest-n64-game/
