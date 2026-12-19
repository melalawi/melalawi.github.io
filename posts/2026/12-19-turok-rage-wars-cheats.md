---
title: "turok: rage wars cheats and the rapid fire bug"
date: 2026-12-19
tags: [decomp, n64, rage wars, cheats]
summary: "code breakdown of every retail cheat, leftover turok 2 cheat hook, xor cheat code, and the gameshark rapid fire bug."
unlisted: true
---

all symbols and offsets come from [`MoAttic/RageWarsDecomp`](https://github.com/MoAttic/RageWarsDecomp) (`6ff5531`).

## retail cheats

the retail cheats screen (`Source/Menu/extraoptions.c`) exposes four toggles stored in `g_gameSettings.flags` and unlocked by medal count inside `Menu_RefreshExtraOptionLocks`:

```c https://github.com/MoAttic/RageWarsDecomp/blob/6ff5531/Source/Menu/extraoptions.c#L33-L54 Menu_ApplyExtraOptionFlags
if (SmpButton_GetListSelection(g_extraOptionsScreen->buttons[0]) == 0) {
    g_gameSettings.flags &= ~0x08000000;
} else {
    g_gameSettings.flags |= 0x08000000;
}
if (SmpButton_GetListSelection(g_extraOptionsScreen->buttons[1]) == 0) {
    g_gameSettings.flags &= ~0x10000000;
} else {
    g_gameSettings.flags |= 0x10000000;
}
if (SmpButton_GetListSelection(g_extraOptionsScreen->buttons[2]) == 0) {
    g_gameSettings.flags &= ~0x8;
} else {
    g_gameSettings.flags |= 0x8;
}
if (SmpButton_GetListSelection(g_extraOptionsScreen->buttons[3]) == 0) {
    g_gameSettings.flags &= ~0x20000000;
} else {
    g_gameSettings.flags |= 0x20000000;
}
```

bit `0x08000000` (6 medals) unlocks all characters in `Source/Menu/character_unlocks.c`. bit `0x10000000` (10 medals) unlocks the inflator in `Source/Frontend/equip.c` regardless of profile flags. bit `0x00000008` (12 medals) refills bullet, energy, and explosive ammo pools every tick in `Source/Ai/player_updateplayercamera.c`. bit `0x20000000` (14 medals) forces arena unlock groups `groupB` and `groupC` on in `Source/Frontend/menu_choice.c`.

## leftover turok 2 cheats

the entire turok 2 cheat entry system remains compiled in every rage wars cartridge. `Encoded_ApplyCheatCode` (`Source/Menu/encoded.c`) checks input against 12 strings in `g_encodedCheatDefinitions` (each byte xor'd with its string index) and ORs the matched bitmask into `g_gameSettings.unlockedLevels`. `Source/Engine/cheats.c` and `Source/Menu/Items/option.c` retain all 16 menu toggle callbacks (`0x0001` through `0x8000`).

decoded xor strings from `Source/Menu/encoded.c` and their engine readers:

| code | bitmask and live engine reader |
| --- | --- |
| `UBERNOODLE` | `0x00000020` big head, active in `Source/Engine/Instance/gobjinst.c` (`id4 = 1`) |
| `PIPSQUEAK` | `0x00000040` tiny mode, toggle only, no engine reader |
| `STOMPEM` | `0x00000080` big hands and feet, active in `Source/Engine/Instance/gobjinst.c` (scales `0.5f`) |
| `HOLASTICKBOY` | `0x00000100` stick mode, active in `Source/Engine/Instance/gobjinst.c` (limb ids `194` to `199`) |
| `IGOTABFA` | `0x00000200` pen and ink, active in `Source/Camera/camera.c` and `Source/Engine/particle.c` |
| `WHATSATEXTUREMAP` | `0x00000400` gouraud mode, active in `Source/Engine/geometry.c` (disables textures) |
| `HEEERESJUAN` | `0x00000800` juan's cheat, active in `Source/Engine/Instance/simpinst.c` (variant `1`) |
| `AAHGOO` | `0x00001000` zach attack, active in `Source/Engine/Instance/simpinst.c` (variant `2`) |
| `LIGHTSOUT` | `0x00004000` blackout, active in `player.c`, `camera.c`, `gsky.c`, and `lighting.c` |
| `FROOTSTRIPE` | `0x00008000` frooty stripes, toggle only, no engine reader |
| `BEWAREOBLIVIONISATHAND` | `0xFFFFFFFF` sets all cheat bits including the four retail cheats |
| `JANESWONDERFULWORLD` | `0x0400C7E0` visual cheat bundle plus bit `0x04000000` |

two additional leftover bits have no xor string in `g_encodedCheatDefinitions` but remain live in gameplay code: `0x00000001` (invincibility in `Source/Ai/player.c` and `Source/Ai/playerai.c`) and `0x00000004` (all weapons in `Source/Ai/player_updateplayercamera.c`, marking all 22 weapon slots owned every frame). `0x00000002` (infinite lives), `0x00000010` (special objects), and `0x00002000` (all map) are unwired stubs.

## rapid fire gameshark bug

no built-in rapid fire cheat exists in `g_gameSettings.flags`. the classic n64 rapid fire cheat is a gameshark code pair per player:

```text
p1: D11571E4 2000 / 81336330 0002 / D11571E4 2000 / 81336332 0002
p2: D11451EC 2000 / 81337A18 0002 / D11451EC 2000 / 81337A1A 0002
p3: D11451F4 2000 / 81339100 0002 / D11451F4 2000 / 81339102 0002
```

matching these addresses against the `us` link map and `CPlayer_t` (`sizeof = 0x16E8`) exposes bugs in both the gameshark code and how the original weapon animation state machine reacts.

in `us`, `g_controllerQueryPifBuffer` starts at `0x801451E0` (8 bytes per controller channel, with the 16-bit button word at `+4`). p2 (`0x801451EC`) and p3 (`0x801451F4`) read channels 1 and 2 cleanly, but the widely circulated p1 code writes `D11571E4` instead of `D11451E4` (pointing into static menu data). even with `D11451E4`, gameshark `D1` checks exact equality `== 0x2000` (z only), so holding any movement or jump button disables rapid fire.

the write addresses step by `0x16E8` (`0x80336330`, `0x80337A18`, `0x80339100`), matching `sizeof(CPlayer_t)` on the heap-allocated `m_Players` array. inside `Player`, `actorParts[1]` (the weapon `LevelActor`) begins at `+0x2E8`, placing `s16 animation` at `+0x3F0` and `s16 nextAnimation` at `+0x3F2`. forcing both to `2` every frame hits `Gastate_SwitchRequestedAnimation`:

```c https://github.com/MoAttic/RageWarsDecomp/blob/6ff5531/Source/Engine/Anim/GAState.c#L56-L75 Gastate_SwitchRequestedAnimation
current = anim->current;
next = anim->next;
if (next != current && blend != 0) {
    ...
    anim->time = 0;
```

because `next == current`, the animation switch never fires and `WeaponFireState` (`entry`, `triggerMode`, `charge`, `fireSpin`, and attached loop sounds) is never cleanly reset. semi-auto weapons repeatedly re-enter state `4` in `Weaponai_TryRequestFiringState` while charged and looping weapons (minigun, cerebral bore, sentry turret) desync their animations, starve audio voices, and depend on a heap base address that moves across arenas and revisions.
