---
title: "from decomp to recomp"
date: 2026-12-11
tags: [decomp, recomp, rage wars, timesplitters]
summary: "i waited until i'd decompiled most of rage wars to start the port. for timesplitters i'm trying to play the game first."
unlisted: true
---

i spent a fair bit of time getting an old compiler to pick the right register for a particle
in [turok: rage wars](https://github.com/AbuN64/ragewars-decomp). i also managed to freeze
the game by pressing down and a in a menu. i'd have liked to find that one a lot earlier.

## what i waited for

rage wars on the n64 was my first go at this. i wanted to write c that compiled back to the
same instructions as the cartridge. that's the matching part of a decomp. i also wanted a
framework i could use again on the next game. once i'd matched enough of the game i'd start
the port.

i thought i'd save myself some work that way. if i'd already figured out how the game read
a controller, for example, i'd know what i had to give it on a pc.

it was slow. i'd get through a bunch of small functions and then spend ages on one big one.
in the particle code i needed a calculation that the compiler threw away. deleting it changed
which register the compiler picked for something else.

even if i'd got that right on the first try, how much of the cartridge i'd matched was a
pretty lousy way of deciding when to start playing. i had c for every function in one
version, in various states of repair. i could still hang the game in the menus.

## playing the same input twice

once i had the port running i could record what i pressed and play it back. i could also
run the same recording through a recomp. that's where i take the instructions already on
the cartridge and translate them into code i can run on my pc. i don't have to work out
what the original c looked like first.

one recording [froze the port while i was leaving the cheats menu](/blog/2026/10-25-gamebreaking-bugs-turok-rage-wars/).
the recomp got through it fine. i'd have gone looking for a bug in my port if i hadn't
checked what the recomp did with the last button press.

it was supposed to open the credits. it didn't. once i fixed that in the recomp i could
see the original game trying to draw text in a box that had already closed.

i'd quite like to know that sort of thing while i'm writing the menu.

## starting timesplitters with the recomp

i'm doing both the recomp and the decomp of timesplitters on the ps2. this time i'm starting
with the recomp so i can get straight to playing it. my plan is to turn that into the port
as i go. that changes how much care i'm putting into the code around the game from day one.

for example, i want to be able to click on a menu item with a mouse. i also want to plug
in a controller and get the right button prompts. i'd rather sort that out once in the
input code and keep it when i replace the menu.

i'm keeping the parts that stand in for the ps2 separate. there's code for graphics and
for the little programs that run on the second vector unit, `VU1`. audio, disc reads and
memory cards have their own code too. i can change the field of view in the options and
save it without having to teach the original game about my monitor.

there are two north american discs and a european release to account for. if i have more
than one disc dump i can switch versions in the options. that gives me a way to try the
same change with the european game's different timing.

## what i'm still decompiling

the decomp is going on at the same time. i take a function, write it in c and check what
the ps2 compiler makes of it against the original. as i work out what a function does and
which fields it reads, i can use those names and structures in the port.

the bit i like so far is that i don't have to pick a percentage where i'm allowed to start
on the port. i can work on mouse input while i'm still figuring out what the menu code
calls. when i replace a function i've got the recompiled one there to try the same input
against.

i don't know yet if it'll take me less time to finish the whole thing. i do know what
i'll check the next time a recording gets through a menu. i want to see which item it picked.
