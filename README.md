<div align="center">

# 🎹 Klavyk

**A zero-dependency HTML5 falling-notes MIDI piano player, visualizer, and Web Audio synthesizer.**

[![Live Demo](https://img.shields.io/badge/Live_App-GitHub_Pages-06B6D4?style=for-the-badge&logo=github)](https://theonlyasdk.github.io/klavyk/)
[![License: MIT](https://img.shields.io/badge/License-MIT-3B4048?style=for-the-badge)](LICENSE)
[![Zero Dependencies](https://img.shields.io/badge/Dependencies-None_(Vanilla_JS)-22D3EE?style=for-the-badge)](#)
[![WebGL + Canvas 2D](https://img.shields.io/badge/Rendering-Canvas_2D_%2B_WebGL-0E7490?style=for-the-badge)](#)

[**Launch Live App →**](https://theonlyasdk.github.io/klavyk/)

</div>

---

## ✨ Highlights

- **📚 Synthesia-Style MIDI Library:** Import individual `.mid`/`.midi` files, drag-and-drop entire folders, search by title, star favorites, filter (`All` / `Favorites` / `Recent`), and auto-resume your last opened piece on reload—all persisted locally in IndexedDB.
- **🎛️ macOS Catalina-Inspired Settings & Rotary Knobs:** Tabbed modal (`Visuals` · `Audio & FX` · `Tracks`) that adapts from a centered desktop dialog to a fullscreen mobile sheet, with interactive rotary knobs (hover/drag value popups) and Apple-style centered dropdowns.
- **⏱️ Circular Tempo Wheel:** FL Studio Mobile-inspired jog wheel with `-10` / `-1` / `+1` / `+10` step buttons, `TAP` tempo, `100%` reset, and `25%–400%` speed scaling.
- **✨ 12 Key-Drop Visual Effects:** Real-time preview carousel and selector featuring `Wisps`, `Spark`, `Welding`, `Electric`, `Droplets`, `Flame`, `Stars`, `Confetti`, `Smoke`, `Ripple`, `Beam`, and `None` powered by Canvas 2D particles and WebGL shaders.
- **🎹 Multi-Track Web Audio Synth & FX:**
  - **9 Built-in Voices:** `Grand Piano`, `Electric Piano`, `Organ`, `Harpsichord`, `Strings`, `Guitar`, `Bass`, `Synth`, and `Music Box` (global or per-track).
  - **Per-Track Mixing:** Track color cycling, practice-hand toggle, visibility, mute, volume, and stereo pan knobs.
  - **Master FX:** Release time knob, sustain pedal mode (`Auto` / `Hold` / `Off`), stereo convolution reverb (`Mix`, `Size`), and feedback delay (`Time`, `Fb`, `Mix`).
- **🎼 Scale Highlighting & Practice Mode:** Highlight and filter notes by scale (`Major`, `Natural Minor`, `Harmonic Minor`, `Pentatonic Maj`, `Pentatonic Min`, `Blues`, `Dorian`, `Mixolydian`), plus pause-and-wait practice mode.
- **📱 Desktop & Mobile Ready:** Multi-touch on-screen piano keys, hardware **Web MIDI** support, computer keyboard play-along, `100dvh` viewport & safe-area support, and touch-friendly controls.

---

## ⌨️ Controls & Shortcuts

| Input | Action |
| --- | --- |
| `Space` | Play / Pause |
| `Left` / `Right` | Seek ±2 seconds |
| `Up` / `Down` | Change fall speed (zoom `40%–220%`) |
| `Home` | Restart song |
| `M` | Toggle metronome |
| `F11` / `Shift+F` | Toggle fullscreen |
| `A - L, ; '` | Play white keys |
| `W E T Y U O P` | Play black keys |
| `Z` / `X` | Shift computer keyboard octave down / up |
| `Scroll / Drag Stage` | Scrub timeline |
| `Click / Long-Press Marker` | Remove marker / set A–B loop |

---

## 🗂️ Project Structure

```text
klavyk/
├── index.html             # App shell, toolbar, dialogs & script entrypoints
├── css/
│   ├── base.css           # Theme tokens, mobile viewport & touch baselines
│   ├── start-screen.css   # MIDI library, import dropzone & song list
│   ├── player-screen.css  # Transport bar, progress bar, stage & keyboard
│   └── panels.css         # Tabbed settings dialog, rotary knobs & BPM wheel
└── js/
    ├── constants.js       # Voice presets, palettes, scale definitions
    ├── midi-parser.js     # Standard MIDI Format 0 & 1 parser
    ├── demo-piece.js      # Built-in Bach BWV 846 Prelude generator
    ├── audio-synth.js     # Polyphonic Web Audio synthesizer + Reverb/Delay
    ├── storage.js         # IndexedDB MIDI library & localStorage prefs
    ├── state.js           # Shared app state & DOM references
    ├── keyboard.js        # Responsive piano geometry & static layer cache
    ├── scheduler.js       # Lookahead note, sustain & metronome scheduler
    ├── particles.js       # Canvas 2D key-drop particle & ribbon engine
    ├── webgl-effects.js   # WebGL shader overlay (Flame, Smoke, Wisps)
    ├── renderer.js        # 60fps falling-notes & keyboard render loop
    ├── input.js           # Multi-touch, mouse, keyboard & Web MIDI input
    ├── ui.js              # Tabbed settings, knobs, dropdowns & BPM wheel
    └── main.js            # Library management, file/folder import & boot
```

---

## 🚀 Running Locally

Open `index.html` directly in any modern browser, or serve locally:

```sh
python -m http.server 8765
```

Then visit `http://localhost:8765`. No build step or package manager required.

---

## 📄 License

[MIT](LICENSE)
