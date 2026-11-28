'use strict';

// === CONSTANTS & PALETTE ===
const TRACK_PALETTE = [
  '#A6D96A', // light green
  '#F59A2B', // orange
  '#F9CB8A', // peach
  '#C7A0D9', // lavender
  '#F26A6A', // salmon red
  '#5B9BD5', // blue
  '#9DC8EE', // light blue
  '#8E7FA8'  // grey-violet
];
const USER_KEY_COLOR = '#22D3EE';
const NOTE_LOOKAHEAD_BASE = 3.5; // seconds visible at 100% zoom
const NOTE_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const SCALE_DEFS = {
  major:         { label: 'Major',          steps: [0, 2, 4, 5, 7, 9, 11] },
  minor:         { label: 'Natural Minor',  steps: [0, 2, 3, 5, 7, 8, 10] },
  harmonicMinor: { label: 'Harmonic Minor', steps: [0, 2, 3, 5, 7, 8, 11] },
  pentMaj:       { label: 'Pentatonic Maj', steps: [0, 2, 4, 7, 9] },
  pentMin:       { label: 'Pentatonic Min', steps: [0, 3, 5, 7, 10] },
  blues:         { label: 'Blues',          steps: [0, 3, 5, 6, 7, 10] },
  dorian:        { label: 'Dorian',         steps: [0, 2, 3, 5, 7, 9, 10] },
  mixolydian:    { label: 'Mixolydian',     steps: [0, 2, 4, 5, 7, 9, 10] }
};

function isPitchInScale(midi) {
  if (state.scaleRoot < 0) return true;
  const def = SCALE_DEFS[state.scaleType];
  if (!def) return true;
  const semi = ((midi % 12) - state.scaleRoot + 12) % 12;
  return def.steps.includes(semi);
}
const WHITE_SEMITONES = new Set([0, 2, 4, 5, 7, 9, 11]);
const BLACK_SEMITONES = new Set([1, 3, 6, 8, 10]);

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function adjustHex(hex, factor) {
  const [r, g, b] = hexToRgb(hex);
  const clamp = v => Math.max(0, Math.min(255, Math.round(v)));
  const nr = clamp(r * factor);
  const ng = clamp(g * factor);
  const nb = clamp(b * factor);
  return `rgb(${nr},${ng},${nb})`;
}

function lightenHex(hex, amt) {
  const [r, g, b] = hexToRgb(hex);
  const clamp = v => Math.max(0, Math.min(255, Math.round(v)));
  return `rgb(${clamp(r + (255 - r) * amt)},${clamp(g + (255 - g) * amt)},${clamp(b + (255 - b) * amt)})`;
}

function formatTime(sec) {
  const s = Math.max(0, sec);
  const m = Math.floor(s / 60);
  const rem = s - m * 60;
  const whole = Math.floor(rem);
  const tenth = Math.floor((rem - whole) * 10);
  return `${m}:${whole < 10 ? '0' : ''}${whole}.${tenth}`;
}

