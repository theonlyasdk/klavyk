'use strict';

// === USER NOTE INPUT (LIVE SOUND + PRACTICE CHECK) ===
function pressUserNote(midi, velocity = 0.85, source = 'mouse') {
  if (midi < 0 || midi > 127) return;
  if (state.userHeldNotes.has(midi)) return;
  const voiceId = state.overallVoice === 'track' ? 'piano' : state.overallVoice;
  const voice = synth.noteOn(midi, velocity, synth.ensureContext().currentTime, null, 0.9, 15, voiceId);
  state.userHeldNotes.set(midi, { voice, source });
  const g = state.keyGeom.get(midi);
  if (g && stageW > 0) {
    if (state.dropEffect === 'flame' || state.dropEffect === 'smoke' || state.dropEffect === 'wisps') {
      shaderOverlay.trigger(midi, (g.x + g.w / 2) / stageW, g.w / stageW, USER_KEY_COLOR);
    }
    if (state.dropEffect === 'flame') {
      particleSystem.emitBurst('welding', g.x + g.w / 2, g.w, stageH, USER_KEY_COLOR);
    } else {
      particleSystem.emitBurst(state.dropEffect, g.x + g.w / 2, g.w, stageH, USER_KEY_COLOR);
    }
  }
  if (state.practiceMode && state.practiceWaiting) {
    schedulerTick();
  }
}

function releaseUserNote(midi) {
  const entry = state.userHeldNotes.get(midi);
  if (!entry) return;
  state.userHeldNotes.delete(midi);
  synth.scheduleRelease(entry.voice, synth.ensureContext().currentTime);
}

// Computer keyboard mapping:
// White keys: A S D F G H J K L ; '
// Black keys: W E T Y U O P
// Z / X shift octave down / up
const WHITE_KEY_CODES = ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK', 'KeyL', 'Semicolon', 'Quote'];
const WHITE_OFFSETS   = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17];
const BLACK_KEY_MAP = {
  KeyW: 1,
  KeyE: 3,
  KeyT: 6,
  KeyY: 8,
  KeyU: 10,
  KeyO: 13,
  KeyP: 15
};

window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (helpDialog.open || trackPanel.open || bpmDialog.open) {
    return;
  }
  if (!state.song || playerScreen.classList.contains('hidden')) return;

  if (e.code === 'Space') {
    e.preventDefault();
    togglePlayback();
    return;
  }
  if (e.code === 'ArrowLeft') {
    e.preventDefault();
    seekTo(state.songTime - 2);
    return;
  }
  if (e.code === 'ArrowRight') {
    e.preventDefault();
    seekTo(state.songTime + 2);
    return;
  }
  if (e.code === 'ArrowUp') {
    e.preventDefault();
    setZoom(state.zoomScale + 0.1);
    return;
  }
  if (e.code === 'ArrowDown') {
    e.preventDefault();
    setZoom(state.zoomScale - 0.1);
    return;
  }
  if (e.code === 'Home') {
    e.preventDefault();
    seekTo(0);
    return;
  }
  if (e.code === 'KeyM') {
    toggleMetronome();
    return;
  }
  if (e.code === 'F11' || (e.shiftKey && e.code === 'KeyF')) {
    e.preventDefault();
    toggleFullscreen();
    return;
  }
  if (e.code === 'KeyZ') {
    state.computerOctave = Math.max(1, state.computerOctave - 1);
    return;
  }
  if (e.code === 'KeyX') {
    state.computerOctave = Math.min(7, state.computerOctave + 1);
    return;
  }

  const wIdx = WHITE_KEY_CODES.indexOf(e.code);
  let offset = wIdx !== -1 ? WHITE_OFFSETS[wIdx] : BLACK_KEY_MAP[e.code];
  if (offset !== undefined) {
    const midi = (state.computerOctave + 1) * 12 + offset;
    state.computerHeldKeys.set(e.code, midi);
    pressUserNote(midi, 0.82, 'kbd');
  }
});

window.addEventListener('keyup', (e) => {
  const midi = state.computerHeldKeys.get(e.code);
  if (midi !== undefined) {
    state.computerHeldKeys.delete(e.code);
    releaseUserNote(midi);
  }
});

// On-screen piano pointer interaction
const pointerNotes = new Map(); // pointerId -> midi

function hitTestPiano(clientX, clientY) {
  const rect = keyboardCanvas.getBoundingClientRect();
  const x = clientX - rect.left;
  const y = clientY - rect.top;
  // Check black keys first since they sit above whites
  for (let m = state.lowMidi; m <= state.highMidi; m++) {
    const g = state.keyGeom.get(m);
    if (g && g.isBlack && x >= g.x && x <= g.x + g.w && y >= 0 && y <= g.h) {
      return m;
    }
  }
  for (let m = state.lowMidi; m <= state.highMidi; m++) {
    const g = state.keyGeom.get(m);
    if (g && !g.isBlack && x >= g.x && x <= g.x + g.w && y >= 0 && y <= kbH) {
      return m;
    }
  }
  return null;
}

keyboardCanvas.addEventListener('pointerdown', (e) => {
  keyboardCanvas.setPointerCapture(e.pointerId);
  const midi = hitTestPiano(e.clientX, e.clientY);
  if (midi !== null) {
    pointerNotes.set(e.pointerId, midi);
    pressUserNote(midi, 0.85, 'pointer');
  }
});

keyboardCanvas.addEventListener('pointermove', (e) => {
  if (!pointerNotes.has(e.pointerId)) return;
  const midi = hitTestPiano(e.clientX, e.clientY);
  const prev = pointerNotes.get(e.pointerId);
  if (midi !== prev) {
    if (prev !== null) releaseUserNote(prev);
    if (midi !== null) {
      pointerNotes.set(e.pointerId, midi);
      pressUserNote(midi, 0.85, 'pointer');
    } else {
      pointerNotes.delete(e.pointerId);
    }
  }
});

function endPointerNote(e) {
  const prev = pointerNotes.get(e.pointerId);
  if (prev !== undefined) {
    pointerNotes.delete(e.pointerId);
    releaseUserNote(prev);
  }
}
keyboardCanvas.addEventListener('pointerup', endPointerNote);
keyboardCanvas.addEventListener('pointercancel', endPointerNote);

// Web MIDI
async function initWebMidi() {
  if (state.midiRequested || !navigator.requestMIDIAccess) return;
  state.midiRequested = true;
  try {
    const access = await navigator.requestMIDIAccess();
    state.midiAccess = access;
    const attachInputs = () => {
      for (const input of access.inputs.values()) {
        input.onmidimessage = (msg) => {
          const [status, d1, d2] = msg.data;
          const type = status & 0xF0;
          if (type === 0x90 && d2 > 0) {
            pressUserNote(d1, d2 / 127, 'midi');
          } else if (type === 0x80 || (type === 0x90 && d2 === 0)) {
            releaseUserNote(d1);
          } else if (type === 0xB0 && d1 === 64) {
            synth.setSustain(15, d2 >= 64, synth.ensureContext().currentTime);
          }
        };
      }
    };
    attachInputs();
    access.onstatechange = attachInputs;
  } catch (_) {}
}

// === PROGRESS BAR SEEKING & MARKER GESTURES ===
let progDragging = false;
let markerHoldTimer = null;
let markerHitIdx = -1;
let markerLongPressed = false;
let progDownX = 0;

function findMarkerNearX(x, tolerance = 8) {
  if (!state.song) return -1;
  const dur = Math.max(0.01, state.song.duration);
  for (let i = 0; i < state.markers.length; i++) {
    const mx = (state.markers[i] / dur) * progW;
    if (Math.abs(x - mx) <= tolerance) return i;
  }
  return -1;
}

progressCanvas.addEventListener('pointerdown', (e) => {
  if (!state.song) return;
  progressCanvas.setPointerCapture(e.pointerId);
  const rect = progressCanvas.getBoundingClientRect();
  const x = e.clientX - rect.left;
  progDownX = x;
  markerLongPressed = false;
  markerHitIdx = findMarkerNearX(x, e.pointerType === 'touch' ? 16 : 8);

  if (markerHitIdx !== -1) {
    markerHoldTimer = setTimeout(() => {
      markerLongPressed = true;
      if (markerHitIdx > 0) {
        state.loopA = state.markers[markerHitIdx - 1];
        state.loopB = state.markers[markerHitIdx];
      }
    }, 450);
  } else {
    progDragging = true;
    const frac = Math.max(0, Math.min(1, x / progW));
    seekTo(frac * state.song.duration);
  }
});

progressCanvas.addEventListener('pointermove', (e) => {
  if (!state.song) return;
  const rect = progressCanvas.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const dragSlop = e.pointerType === 'touch' ? 12 : 6;
  if (markerHitIdx !== -1 && Math.abs(x - progDownX) > dragSlop) {
    clearTimeout(markerHoldTimer);
    markerHitIdx = -1;
    progDragging = true;
  }
  if (progDragging) {
    const frac = Math.max(0, Math.min(1, x / progW));
    seekTo(frac * state.song.duration);
  }
});

progressCanvas.addEventListener('pointerup', () => {
  clearTimeout(markerHoldTimer);
  if (markerHitIdx !== -1 && !markerLongPressed) {
    const removed = state.markers.splice(markerHitIdx, 1)[0];
    if (state.loopA === removed || state.loopB === removed) {
      state.loopA = null;
      state.loopB = null;
    }
  }
  markerHitIdx = -1;
  progDragging = false;
});

// Falling area vertical drag & mouse wheel scrub
let stageDragging = false;
let stageLastY = 0;

notesCanvas.addEventListener('pointerdown', (e) => {
  if (!state.song) return;
  notesCanvas.setPointerCapture(e.pointerId);
  stageDragging = true;
  stageLastY = e.clientY;
});

notesCanvas.addEventListener('pointermove', (e) => {
  if (!stageDragging || !state.song) return;
  const dy = e.clientY - stageLastY;
  stageLastY = e.clientY;
  const windowSec = NOTE_LOOKAHEAD_BASE / state.zoomScale;
  const pxPerSec = stageH / windowSec;
  seekTo(state.songTime + dy / pxPerSec);
});

notesCanvas.addEventListener('pointerup', () => { stageDragging = false; });
notesCanvas.addEventListener('pointercancel', () => { stageDragging = false; });

notesCanvas.addEventListener('wheel', (e) => {
  if (!state.song) return;
  e.preventDefault();
  seekTo(state.songTime + (e.deltaY > 0 ? -0.4 : 0.4));
}, { passive: false });

