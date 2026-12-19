---
title: "turok: rage wars excavation catalog"
date: 2026-12-19
tags: [decomp, n64, rage wars, assets]
summary: "complete asset and string excavation index from the matched rage wars cartridges: 36 arenas, 22 weapons, 19 characters, menu art, and leftover shards."
unlisted: true
---

excavated assets and string pools from [`MoAttic/RageWarsDecomp`](https://github.com/MoAttic/RageWarsDecomp) (`6ff5531`). verified bugs and cut items live in [turok: rage wars bugs and cut items](/blog/2026/10-25-turok-rage-wars-preservation-notes/) and cheats live in [turok: rage wars cheats](/blog/2026/12-19-turok-rage-wars-cheats/).

## arenas

| id | arena |
| ---: | --- |
| 0 | proving grounds |
| 1 | basic training |
| 2 | crossroads |
| 3 | grim retreat |
| 4 | cathedral |
| 5 | fallout |
| 6 | boxed set |
| 7 | dire straight |
| 8 | prey |
| 9 | warehouse |
| 10 | water temple |
| 11 | bomb shelter |
| 12 | tempered |
| 13 | earth temple |
| 14 | fire temple |
| 15 | mystic |
| 16 | bottleneck |
| 17 | tightrope |
| 18 | the pit |
| 19 | leap of faith |
| 20 | wicked dance |
| 21 | bunker |
| 22 | amphitheater |
| 23 | fire walker |
| 24 | crypts |
| 25 | breakdown |
| 26 | retaliation |
| 27 | hopeless |
| 28 | matrix |
| 29 | fathom |
| 30 | the pedestal |
| 31 | defcon 5 |
| 32 | spirit temple |
| 33 | stronghold |
| 34 | courtyard |
| 35 | starlight |

## weapons

| id | weapon |
| ---: | --- |
| 0 | warhammer |
| 1 | razor wind |
| 2 | tek crossbow |
| 3 | mag 60 |
| 4 | shotgun |
| 5 | assault rifle |
| 6 | minigun |
| 7 | plasma rifle |
| 8 | freeze gun |
| 9 | flare gun |
| 10 | grenade launcher |
| 11 | scorpion |
| 12 | napalm gel |
| 13 | emaciator |
| 14 | inflator |
| 15 | chest burster |
| 16 | raptor claw |
| 17 | mite bite |
| 18 | cerebral bore |
| 19 | pfm mine |
| 20 | iron claw |
| 21 | sentry turret |

## characters

| id | character |
| ---: | --- |
| 0 | turok |
| 1 | adon |
| 2 | raptor |
| 3 | oblivion spawn |
| 4 | symbiont |
| 5 | mantid drone |
| 6 | mantid soldier |
| 7 | mantid mite |
| 8 | campaigner |
| 9 | tal'set |
| 10 | lord of the dead |
| 11 | bastille |
| 12 | fireborn |
| 13 | syra |
| 14 | purr-lin |
| 15 | guardian |
| 16 | elite guard |
| 17 | juggernaut |
| 18 | monkey |

## menu art and leftover shards

| asset | details |
| --- | --- |
| menu rock backdrop | 284x183 archive image 1 |
| menu inset patch | 67x73 archive image 7 at col 18 row 110 |
| english ui strings | 275 unique extracted strings (844 to 885 entries) |
| french ui strings | 268 unique extracted strings (`eu-x` slot 1) |
| italian ui strings | 268 unique extracted strings (`eu-x` slot 2) |
| german ui strings | 321 unique extracted strings (`de` slot 0) |
| unreachable spanish | full spanish table at rom offset `0x164738` |
| turok 2 relics | 7 french text shards under `Leftover/EarlierBuild/Turok2Relics` |
| debug rodata | 10 assert and dos path shards under `Leftover/EarlierBuild/DebugRodata` |
| psy q symbols | 3 mixed symbol files (`CINEMA.CPP`, `TURRETAI.CPP`) |
| censored rnc streams | 183 extra streams (`2,233` vs `2,050`) in `de` |
