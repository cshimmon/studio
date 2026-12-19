# Shimmonics

A virtual studio rack that runs in your browser. Drag drum machines, synths, a sampler, a mixing desk and effects from the shelf into the rack, program patterns, build a song, then turn the rack round to see and re-patch the cables.

Every sound is synthesised live with the Web Audio API. There are no samples to download and nothing to install, so it runs on modest computers too.

> Music technology is a passion of mine, and I wanted something I could play with when I have five minutes spare, and share with people who might not have access to music software or a high-end computer. Enjoy, have a play. Craig

## Running it

On a phone, turn it sideways: a touch-friendly layout switches on automatically.

Open `index.html` in a modern browser (Chrome, Edge, Firefox or Safari), or serve the folder with any static host such as GitHub Pages. No build step.

## What's in the rack

The units are original designs, inspired by the kind of hardware found in 80s and 90s studios.

| Category | Units |
| --- | --- |
| Rhythm | Thump-16 drum computer, Boom-8 rhythm box, Clockwork LD-1 digital drum computer |
| Synths | Squelch-1 bass sequencer, Atlas W-1 workstation module, Hydra VX virtual analogue, Tide P-6 poly synth with chorus |
| Samplers | Snapshot S-12 (load or drop your own audio file) |
| Mixing | Console-6 mixing desk (fixed at the top of the rack) with EQ, two aux sends, inserts and a stereo master, plus the ML-2 master limiter fixed at the bottom |
| Effects | Longtail D-1 delay, Halo R-8 reverb, Squash BC-2 bus compressor, Sweep PF-16 pattern filter, Grit D-1 distortion, Spectra SA-31 spectrum analyser |

Plus song mode, automation recording, saved sessions, MP3 export, MIDI input (Chrome and Edge), and a rear view with patchable cables. Press **Help** in the app for the full guide.

## Files

| File | What it does |
| --- | --- |
| `index.html` | Page, top bar, modals, boot |
| `rack.js` | Core: clock, audio graph, rack layout, shelf, save and undo, knobs |
| `rear.js` | Rear view, cable drawing, cable physics and patching |
| `studio.js` | Song mode, automation, sessions, MP3 export, MIDI, mute keys |
| `drumunit.js` | Shared drum machine engine |
| `synthunit.js` | Shared polysynth engine and chord/arp sequencer |
| `thump16.js`, `boom8.js`, `clockwork.js`, `snapshot.js` | Drum units and the sampler |
| `squelch1.js`, `synths.js` | Bass and poly synths |
| `console6.js` | Mixing desk |
| `longtail.js`, `halo.js`, `squash.js`, `fx2.js` | Effects |
| `mobile.js` | Phone mode: sideways prompt, compact bar, gear drawer, unit tabs, touch sliders |
| `rack.css` | All styling |

Patterns, sessions and loaded samples are kept in your own browser's storage.
