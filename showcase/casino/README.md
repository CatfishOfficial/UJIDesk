# Lucky River design showcase

A local page for the casino window's new look, Pocket Cabinet. Not part of the
app build.

    npx vite --config showcase/casino/vite.config.ts     # → http://localhost:5199

- `engine/`: the three games lifted out of `src/game/LuckyRiver.tsx` (same canvases,
  timing and odds; they import `src/game/*` directly), with a pretend wallet in
  localStorage instead of the app store.
- `concepts/Pocket.tsx`: the cabinet: its own titlebar, the lobby (the casino
  floor; art in `lobbyFloor.ts`, drawn in code with `Grid`) and the game rooms
  (velvet picture, felt, chip pile, keys, leaving mid-game).
- `concepts/pocket.css`, `pocket-parts.css`: styles, with a lighter palette
  under `[data-theme='light']`.
- `concepts/pocketFx.tsx`: chips flying into the game and winnings flying home.
- `concepts/pocketSprites.ts`: side-on chips and the betting ring.
