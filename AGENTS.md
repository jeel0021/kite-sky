# Rules for work on this game

- Everything is original: name, art, text, music, levels. Never take another game's assets or look.
- Game rules live only in `src/game/sim.ts`. The server decides online results; browsers send input only.
- All pictures are WebP in `public/art/`, with how they were made in `public/art/CREDITS.md`. The game must still run if a picture fails to load.
- Reuse before adding: one kite painter (`textures.ts`), one simulation, one store interface.
- Before calling something done: `npm test`, `npm run typecheck`, `npm run build`, then look at it in a browser at desktop and phone sizes. Say what was not tested.
