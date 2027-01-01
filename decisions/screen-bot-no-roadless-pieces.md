# Screen bot: no combo piece on a tile without a road

## Problem

Since #536 the screen bot placed a combo piece on a tile with no road when no tile with a road was left. The place bar warns "no road" there, and the building stands idle.

A combo counts working buildings only: built, and connected to a road (`isWorking` in `src/sim/state.ts`, used by `activeCombos` in `src/sim/combos.ts`). So a roadless piece can never complete its combo.

This explains the 412-en stalls on Tongkrongan, Kafe Taman and Cukur Sambil Ngopi on the Nightlies of 2026-12-24 to 2026-12-31. The bot kept building the pieces "again, beside" their partner, and the combo never formed. A local 412-en run on main (179777d) reproduced it: a block of grey Pos Ronda and Wifi Tower pieces labelled "No road" above the path grid. RT 3★ never came.

## Decision

A piece is no exception any more. With no tile a road reaches, `placeOnMap` returns 'full' for every building and places nothing. This matches the player: a player who reads "no road" on every tile does not buy a building that will stand idle.

## Not fixed

- A map with no road-fed tile left still stalls the bot. A player would lay a Jalan Setapak outward. The path-laying try did not help (TODO, "The screen bot passes only on some nights").
