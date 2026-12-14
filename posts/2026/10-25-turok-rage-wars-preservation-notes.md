---
title: "turok: rage wars preservation notes"
date: 2026-10-25
updated: 2026-12-14
tags: [decomp, n64, rage wars, preservation]
summary: "documented cartridge defects from the turok: rage wars decompilation: the frag tag trial bug and the cheats menu freeze."
---

source: [`MoAttic/RageWarsDecomp`](https://github.com/MoAttic/RageWarsDecomp) (`c14dfb7f`, 100.00% matched across 5 builds, 41,938,786 bytes).

| defect | affected builds | shipped fix |
| --- | --- | --- |
| frag tag bug | `us` (`nus-nrwe-0`) | `us-rev1` (`nus-nrwe-1`), `eu`, `eu-x`, `de` |
| cheats menu freeze | `us-rev1` proven (`us`, `eu`, `eu-x` unguarded) | guarded in `de` (`nus-nrwd-0`) |

## frag tag bug

condition: win the two-player frag tag trial on `nus-nrwe-0` (black cart, `us`, 1999-10-08, sha256 `d0433043`). the results screen reports failure and withholds the medal.[^1] fixed on `nus-nrwe-1` (grey cart, `us-rev1`, 1999-10-13, sha256 `5dfbae59`) and all three european builds.

```media clip: frag tag trial won on black cartridge, failed results screen
```

`Frontend_GetMatchEndReason` checks the score limit before frag tag:

```c https://github.com/MoAttic/RageWarsDecomp/blob/c14dfb7fd920b8bd707249d80affb5fa94289744/Source/Ui/Tsmos/Screens/match_reason.c#L127-L140 Frontend_GetMatchEndReason
if (Player_CheckScoreLimit((struct Round *)&g_playerViewRenderContext) != 0)
    return MATCH_END_SCORE_LIMIT;
if (g_currentResultMode.kind == 1 &&
    Player_CheckTotalScoreWin((struct Root *)&g_playerViewRenderContext) != 0)
    return MATCH_END_TAG_LIMIT; /* skipped on us */
```

frag tag uses `0` for no score limit. in `Player_CheckScoreLimit` (384 bytes on every build), `us` guards `mode == 0` only in team play, so solo play matches `0 <= score` on the newest-first list head (a bot) and writes `humanWon = 0`. `us-rev1`, `eu`, `eu-x`, and `de` move the guard to the top:

```c https://github.com/MoAttic/RageWarsDecomp/blob/c14dfb7fd920b8bd707249d80affb5fa94289744/Source/Ai/playerai.c#L1706-L1759 Player_CheckScoreLimit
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

the results screen passes a trial only when `humanWon == 1`:

```c https://github.com/MoAttic/RageWarsDecomp/blob/c14dfb7fd920b8bd707249d80affb5fa94289744/Source/Ui/Tsmos/Screens/scenariosetupscreen.c#L1121-L1130 ScenarioSetup_OpenResultsScreen
case 2: /* trial */
    g_matchResultBadgeScreen->mode = (game->humanWon == 1) ? 0 : 1;
```

root cause: `Player_CheckScoreLimit` mutates `humanWon` during a post-match query. storing the winner once at match end and keeping limit checks read-only removes the defect.

## cheats menu freeze

condition: main menu, open cheats, select go back, press down then a while closing (5 presses, ~0.25 s apart). proven on `us-rev1` in 12 native-port replay movies and verified in the recompiled original after fixing 3 jump tables (`cake-taste` `3d225f2`). untested on console hardware and other builds.

```media clip: cheats menu go back, down, a freeze
```

`Menu_HandleExtraOptionsChoice` (`us`, `us-rev1`, `eu`, `eu-x`) does not reject input during transition mode `2` (closing), so `950` (`0x3b6`, credits) still opens after `940` (`0x3ac`, go back). `de` (`nus-nrwd-0`, 1999-10-19) guards `Menu_HandleGermanExtraOptionsChoice` with `SmpSlider_GetTransitionMode(g_extraOptionsScreen->dialog) != 3` ([source](https://github.com/MoAttic/RageWarsDecomp/blob/c14dfb7fd920b8bd707249d80affb5fa94289744/Source/Menu/extraoptions.c#L500-L503)):

```c https://github.com/MoAttic/RageWarsDecomp/blob/c14dfb7fd920b8bd707249d80affb5fa94289744/Source/Menu/extraoptions.c#L525-L538 Menu_HandleExtraOptionsChoice
if (g_extraOptionsScreen->open == 0) {
    Menu_ShowExtraOptionsPanel();
} else {
    switch (Menu_GetFocusedElementId()) {
    case 940: SmpSlider_SetTransitionMode(g_extraOptionsScreen->dialog, 2); Menu_ApplyExtraOptionFlags(); break;
    case 950: Menu_OpenOptionsKeypad(); break;
    }
}
```

the close animation scales width to `0` (`1.0`, `0.667`, `0.333`, `0.0`), collapsing the scissor to `143,106` through `241,177` (`rectangleWidth = -0.0f`), where text clipping divides by width:

```c https://github.com/MoAttic/RageWarsDecomp/blob/c14dfb7fd920b8bd707249d80affb5fa94289744/Source/Menu/Gfx/combine.c#L530-L534 Combine_DrawClippedQuad
if (left < clipLeft) {
    horizontalClipDelta = scaleClip_gfxDrawclippedgradientquad(
        rightU - leftU, ((f32) (clipLeft - left) / rectangleWidth));
```

root cause: boot enables the n64 fpu divide-by-zero trap (`osSetFpcCsr`, bit `0x400`), so `1 / -0.0f` stops the thread. gating menu input on transition mode `3` and skipping `rectangleWidth <= 0.0f` prevents it.

[^1]: https://www.cbr.com/turok-rage-wars-rarest-n64-game/
