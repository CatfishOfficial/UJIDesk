# Lucky River design showcase

A local page for trying the casino window on its own, with a pretend wallet.
Not part of the app build.

    npx vite --config showcase/casino/vite.config.ts     # → http://localhost:5199

The casino itself (Pocket Cabinet) lives in the app, in `src/game/lucky/`:

- `Cabinet.tsx`: the lobby (the casino floor; art in `lobbyFloor.ts`, drawn in
  code with `Grid`) and the game rooms (velvet picture, felt, chip pile, keys,
  leaving mid-game).
- `roulette.tsx`, `slots.tsx`, `hilo.tsx`: the three games' canvases and timing.
  Odds and payouts stay in `src/game/casino.ts`.
- `pocketFx.tsx`: chips flying into the game and winnings flying home.
- `pocketSprites.ts`: side-on chips and the betting ring.
- `stage.css`, `pocket.css`, `pocket-parts.css`: styles, with a lighter palette
  under `[data-theme='light']`. `chrome.css` paints the app window's titlebar.

This folder adds only what the app already provides: a token wallet kept in
localStorage (`wallet.ts`), a stand-in titlebar (`titlebar.tsx`) and the page
around it (`main.tsx`, `shell.css`).
