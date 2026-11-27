# Klavyk

A self-contained HTML5 falling-notes MIDI piano player, visualizer, and synthesizer with Canvas 2D / WebGL key-drop effects, multi-track Web Audio mixing, and Web MIDI input.

**Live App:** https://theonlyasdk.github.io/klavyk/

## Features

- **Standard MIDI Support (SMF 0 & 1):** Drag-and-drop `.mid` / `.midi` files, quick recent-files list, or launch with the built-in *Bach — Prelude in C major, BWV 846 (16 bars)* demo.
- **Interactive Falling-Notes Stage:** Smooth timeline scrubbing, practice mode, loop/section markers, metronome, tempo scaling, and adjustable fall-speed zoom (`40%–220%`).
- **12 Key-Drop Visual Effects:** Real-time preview carousel and clickable dropdown selector featuring `Wisps`, `Spark`, `Welding`, `Electric`, `Droplets`, `Flame`, `Stars`, `Confetti`, `Smoke`, `Ripple`, `Beam`, and `None` powered by Canvas 2D particles and WebGL shaders.
- **Multi-Track Web Audio Synth & FX:**
  - 9 built-in voices (`Grand Piano`, `Electric Piano`, `Organ`, `Harpsichord`, `Strings`, `Guitar`, `Bass`, `Synth`, `Music Box`) selectable overall or per track.
  - Per-track visibility, practice hand toggle, mute, volume, and stereo panning.
  - Global release time slider, sustain pedal mode (`Auto` / `Hold` / `Off`), stereo convolution reverb (`Mix`, `Size`), and feedback delay (`Time`, `Feedback`, `Mix`).
- **Scale Highlighting:** Highlight keys and filter/visualize scales (`Major`, `Natural Minor`, `Harmonic Minor`, `Pentatonic Maj`, `Pentatonic Min`, `Blues`, `Dorian`, `Mixolydian`).
- **Play Along:** Supports hardware Web MIDI devices, pointer/touch on-screen keys, and computer keyboard input.

## Keyboard Shortcuts

| Key | Action |
| --- | --- |
| `Space` | Play / Pause |
| `Left` / `Right` | Seek 2 seconds |
| `Up` / `Down` | Change fall speed (zoom) |
| `Home` | Restart song |
| `M` | Toggle metronome |
| `F11` / `Shift+F` | Toggle fullscreen |
| `A - L, ; '` | Play white keys |
| `W E T Y U O P` | Play black keys |
| `Z` / `X` | Shift keyboard octave down / up |
| `Scroll / Drag` | Scrub timeline |

## Running Locally

Open `index.html` directly in any modern browser—no build tools or local server required.

## License

[MIT](LICENSE)
