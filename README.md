# Dash

A fast-paced directional reflex game. Start from the in-game menu; follow the arrow, reverse it, double it, echo your last answer, or hold still while the rounds accelerate. The optional in-game tutorial is off by default; when enabled, new rules appear as brief, non-blocking tips. Single arrows lead into doubles at 12 seconds, reverse at 30, echo at 35, hold at 40, and combined challenges after 60. Pre-Mega challenges get an extra half-second. Active play starts with Dash, unlocks Rush at 20 seconds and Overdrive at 40 seconds, then hits Mega Dash at the 60-second musical climax. The run has no manual pause; switching away briefly freezes time and sound, then resumes on return. Level announcements and tutorials stay out of the way while the playfield, pace, and soundtrack evolve together. Play with arrow keys, WASD, swipe, or the on-screen controls.

## Preview locally

```sh
npm run dev
```

Open http://localhost:4173. No installation or build step is needed; a static HTTP server is required for JavaScript modules. Run `npm test` for the gameplay tests.

Your best time in seconds, tutorial setting, and mute setting are stored in browser local storage. Arrows cleared are shown separately during and after each run. Sound is on by default but only starts after the player begins a run. The game does not use a backend or analytics; fonts and audio are served locally. GitHub Actions checks and publishes the static site from `main` to https://dash.kraiom.com/.

## Music

"Rhinoceros" Kevin MacLeod (incompetech.com)

Licensed under Creative Commons: By Attribution 4.0 License

http://creativecommons.org/licenses/by/4.0/

[Original track](https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1500040). The bundled audio is cut from the original recording into bar-aligned passages. During play, crossfades extend the introduction, then lead from the 0:45–1:00 bridge into the climax. Later levels add slight speed/pitch changes and procedural percussion. The “Dash,” “Rush,” “Overdrive,” and “Mega Dash” voice announcements were generated once with OpenAI speech and bundled as MP3s; no speech service runs during gameplay.

## Credits and license

Barlow Condensed and DM Sans are self-hosted under the SIL Open Font License (see `font/OFL-*.txt`). Dash by Kraiom Studio. Thanks to Thiago Wittmann, Mateus Craveiro, Alexandre Almeida, and Rafael Tomazela. Source code: MIT; the bundled music is separately licensed as noted above.
