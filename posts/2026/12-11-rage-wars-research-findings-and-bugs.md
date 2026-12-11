---
title: "what i found in the five builds of turok: rage wars"
date: 2026-12-11
tags: [decomp, n64, rage wars]
summary: "i used debugger symbols, assertions and controller replays to work out how acclaim built rage wars and why two bugs made it into the game."
unlisted: true
---

i compared all five cartridges while [decompiling turok: rage wars](https://github.com/AbuN64/ragewars-decomp).
the first european build has two dates in it. the game prints october 13, 1999. the other date,
october 8, sits among checks the developers used to catch errors. it predates even the first north
american build by about six hours.

## how acclaim built the game

the five release builds span eleven days. acclaim built the black north american cartridge on
october 8 and the grey revision on october 13. the first european build followed the revision
by 27 minutes. the multilingual build dates to october 15 and the german build to october 19.

i found fragments of psy-q debugger symbol files in both north american releases. the first
names functions in `CINEMA.CPP` and the revision names functions in `TURRETAI.CPP`. the records
give me source lines, function addresses and the names and types of fields in structures.

the drive letters in the source paths, the use of `DWORD` and the sdk header `PSYQ.H` point to
a windows build using sn systems' psy-q tools. i could reproduce the game code with gcc 2.8.1.
nintendo supplied libraries that were already compiled.

the files end in `.CPP`, but the code looks like c written to resemble classes. a function
like `CUSet__GetBlockSize` takes the object as an argument. the assertions even give me the name
of the pointer, `pThis`, and member names like `m_nActiveEnemies`.

## what changed in europe

the first european build has in-game text in english, french, italian and spanish. the menus are
in english and there's no language option. the next build adds a selector for english, french
and italian. i can still find spanish text in the cartridge, but the selector can't reach it.

```media the first european menu beside the later selector showing english, french and italian
```

the german build has german menus and no selector. one objective describes destroying a robot
factory where the north american text describes destroying an embryo. the text alone doesn't
tell me what the player sees in the level.

```media the same objective in the north american and german builds with the embryo and robot factory text highlighted
```

the multilingual and german builds also check a flag set when the game places computer opponents
in a trial. the first european build skips that check. all three have the north american frag tag
fix, even though they lack several other additions from the grey cartridge.

## a calculation the compiler threw away

the game scales a particle according to its distance from the camera. it calculates how far
along the transition from near to far it is, uses that value to blend the two scales and then
calculates `farness` again. nothing reads the second result.

i deleted the second assignment and rebuilt the function. the instructions that used the
distance changed registers. i put the assignment back and followed it through the compiler.

gcc removed the assignment early but kept a comparison that still read the distance. by the
time gcc removed the comparison it had already picked `$f5` for the distance. the calculation
left no instructions of its own in the game.

```media the particle instructions with and without the second calculation, highlighting the register holding the distance
```

i could check whether the original source had the calculation because the first two european
builds still contain the particle assertions and the constants that follow them. the sequence
`16 2032 16 2032` comes from evaluating `(distance - 16) / 2032` twice in a clamp.
when i compiled without optimisation i got the same strings and constants in the same order.
i still don't know what the second result was for.

## an actor check before the actor is ready

`Gobjinst_InitializePlacedActor` checks an actor's saved state before the initialiser has filled
in the actor's flags. it passes the result as the last argument to the initialiser, which
ignores it.

the check itself reads a flag to decide whether to look up the saved state. in one replay
i found the same old data in that slot on the pc and in the recompiled n64 game. the machines
read the word in opposite byte orders, so they disagreed about whether the flag was set.

```media the same actor bytes in both debuggers with the flag bit marked in each byte order
```

one extra trip through that code accounted for five section lookups and one size lookup.
i got the counts to agree at that point in the replay, but they split again later.
i couldn't attribute the later differences to the early read.

## winning the trial and losing the medal

i [wrote about both bugs in october](/blog/2026/10-25-gamebreaking-bugs-turok-rage-wars/).
on the black cartridge you can win the two-player frag tag trial and still get a failed
result and no medal.[^1]

```media the same frag tag win showing failure and no medal on black beside the winning result on grey
```

frag tag ends on a tag limit. its score limit is zero, which means there's no score limit.
when the results screen asks why the match ended, it checks the score first. on the black
cartridge only team games skip the score check when the limit is zero.

the individual check writes the winner as soon as it finds a player whose score reaches the limit.

```c https://github.com/AbuN64/ragewars-decomp/blob/53cf682164c1470e7866a5e6e6166754b5edb163/src/game/WEAPONS/80225D10_4.CPP#L641-L704 Weapons_CheckScoreLimit
if (gameStatus()->mode <= player->scores->score) {
    mode = currentGame()->controllerMode;
    if (mode != 0) {
        if (player->kind < 4) {
            gameStatus()->humanWon = 1;
            return 1;
        }
        gameStatus()->humanWon = 0;
```

the last player added is first in the list. if that's a bot with a nonnegative score,
the check overwrites the human win. i haven't traced the roster at runtime to verify which
player comes first in every trial.

acclaim moved the zero check ahead of the team check in the grey revision and all three
european builds. i'd have the game record the winner when the match ends. opening the
results screen would then only read that result.

## opening the credits while the menu closes

on the grey revision i found a freeze by replaying controller input against the native port.
open cheats, select go back and press down then a while the panel is closing.

```media frames from the port showing go back, down to credits and the freeze as the cheats panel closes
```

the menu still accepts input, so down wraps the selection to credits and a opens the scroller.
by the time it draws the text the panel has shrunk to zero width.

the text routine divides by the width in `var_fs2` while clipping a line.

```c https://github.com/AbuN64/ragewars-decomp/blob/53cf682164c1470e7866a5e6e6166754b5edb163/src/game/MENU/GFX/80414430_20.CPP#L273-L297 func_80417B20_de
if (var_s1 < sp24) {
    temp_fv0f = var_fs1f - var_fs0f;
    temp_fv0f = scaleClip(temp_fv0f,
                          ((f32) (sp24 - var_s1) / var_fs2));
```

the first time i replayed that input against the recompiled original it got through the menu.
i checked which lines of the credits it drew. it hadn't drawn any. the recompiler had
misread three jump tables and skipped the credits altogether.

once i fixed the jump tables both versions drew the same two lines and divided by negative
zero. the recompiled version got infinity. the port honoured the game's request to trap
division by zero and stopped the thread.

i haven't tested this on hardware or on the other releases. i'd stop the panel taking input
as soon as it starts closing and have the drawing code skip empty rectangles.

[^1]: https://www.cbr.com/turok-rage-wars-rarest-n64-game/
