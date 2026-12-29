# Vendored code (Customize)

Copied in, not installed: UJI adds no dependencies for these. Each folder keeps its license.

- reactdrops/: github.com/crisjavr/reactdrops @ 421a804, packages/components/src/: radial-echo, topographic-flow, fluid-ripples (the FluidRipples component and its renderer, unchanged; in typing mode behind the Formula window's text box). ReactDrops Component License 1.0 (reactdrops/LICENSE): fine inside an end product like UJI, not to be passed on as a component kit.
- react-bits/: github.com/DavidHDev/react-bits @ 7b3b7c29, src/ts-default/: Backgrounds/Dither, Backgrounds/Grainient, Animations/ClickSpark, Animations/GlareHover (`gradient` and `ease` exported, nothing else changed), Animations/TargetCursor (unchanged; Customize → Cursor), Components/Counter (unchanged; rolling answer digits), Components/SpotlightCard (unchanged; result cards), Micro/SpringCheck (Find boxes; the Hugeicons tick is swapped for a plain path since Hugeicons isn't installed, and reduce-motion follows UJI's Motion setting), Micro/StatusMark (worked out / couldn't check; reduce-motion follows UJI's Motion setting). Its sound recipes were here too, and were removed along with UJI's sounds. MIT + Commons Clause (react-bits/LICENSE.md): fine inside UJI, not to be resold or repackaged as components.
- Ideas only, written fresh in CSS (no code copied): React Bits StarBorder (the Starlit button feel), ShinyText (the Shine title effect and the screensaver's sheen).

- How they're used: components/ui/Smooth.tsx wraps the React Bits pieces in UJI's colors and swaps in the plain control on Lite or with reduced motion; components/tools/formula/FormulaLines.tsx holds the ripples.
