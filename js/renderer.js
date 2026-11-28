'use strict';

// === MAIN RENDER LOOP (60fps) ===
function renderFrame() {
  const nowMs = performance.now();
  const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastFrameMs) / 1000));
  lastFrameMs = nowMs;

  if (!state.song) {
    requestAnimationFrame(renderFrame);
    return;
  }

  const song = state.song;
  if (state.playing && !state.practiceWaiting && synth.ctx) {
    state.songTime = state.anchorSongTime + (synth.ctx.currentTime - state.anchorAudioTime) * state.tempoScale;
  }

  const t = state.songTime;
  const windowSec = NOTE_LOOKAHEAD_BASE / state.zoomScale;
  const pxPerSec = stageH / windowSec;
  const windowEnd = t + windowSec;

  // 1. Falling-notes canvas
  const nctx = notesCanvas.getContext('2d');
  nctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  nctx.drawImage(bgStaticCanvas, 0, 0, stageW, stageH);

  // Measure lines & numbers
  nctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  nctx.fillStyle = '#7A7A7A';
  nctx.font = '500 11px Inter, system-ui, sans-serif';
  nctx.textAlign = 'left';
  nctx.textBaseline = 'bottom';
  nctx.lineWidth = 1;

  for (let i = 0; i < song.measures.length; i++) {
    const m = song.measures[i];
    if (m.time < t) continue;
    if (m.time > windowEnd) break;
    const y = Math.round(stageH - (m.time - t) * pxPerSec) + 0.5;
    nctx.beginPath();
    nctx.moveTo(0, y);
    nctx.lineTo(stageW, y);
    nctx.stroke();
    nctx.fillText(String(m.bar), 6, y - 3);
  }

  // Visible notes via binary search
  const startIdx = lowerBoundNotes(song.allNotes, t - song.maxDuration - 0.05);
  const activePitchColors = new Map(); // midi -> color
  const currentAutoSet = new Set();
  shaderOverlay.beginFrame();

  for (let i = startIdx; i < song.allNotes.length; i++) {
    const n = song.allNotes[i];
    if (n.start > windowEnd) break;
    if (n.end < t) continue;

    const tr = song.tracks[n.trackIdx];
    if (!tr.visible) continue;
    if (state.scaleRoot >= 0 && state.scaleOnly && !isPitchInScale(n.pitch)) continue;

    const g = state.keyGeom.get(n.pitch);
    if (!g) continue;

    const noteColor = g.isBlack ? adjustHex(tr.color, 0.65) : tr.color;
    const leftBright = lightenHex(noteColor, 0.22);
    const rightDark = adjustHex(noteColor, 0.76);
    const topHighlight = lightenHex(noteColor, 0.42);
    const bottomShadow = adjustHex(noteColor, 0.58);

    // Check active hit
    if (n.start <= t && t < n.end) {
      activePitchColors.set(n.pitch, tr.color);
      const keyId = `${n.trackIdx}:${n.pitch}:${n.start}`;
      currentAutoSet.add(keyId);
      if (state.dropEffect === 'flame' || state.dropEffect === 'smoke' || state.dropEffect === 'wisps') {
        shaderOverlay.trigger(n.pitch, (g.x + g.w / 2) / stageW, g.w / stageW, tr.color);
      }
      if (!state.activeAutoNotes.has(keyId)) {
        if (state.dropEffect === 'flame') {
          particleSystem.emitBurst('welding', g.x + g.w / 2, g.w, stageH, tr.color);
        } else {
          particleSystem.emitBurst(state.dropEffect, g.x + g.w / 2, g.w, stageH, tr.color);
        }
      } else if (state.dropEffect !== 'flame') {
        particleSystem.emitSustain(state.dropEffect, g.x + g.w / 2, g.w, stageH, tr.color, dt);
      }
    }

    const bottomY = stageH - (n.start - t) * pxPerSec;
    const noteH = Math.max(5, n.dur * pxPerSec);
    const topY = bottomY - noteH;
    const rx = g.x + 1;
    const rw = Math.max(2, g.w - 2);
    const r = Math.min(3, rw / 2, noteH / 2);

    // 3D cylindrical/bevelled rounded rect body
    const bodyGrad = nctx.createLinearGradient(rx, 0, rx + rw, 0);
    bodyGrad.addColorStop(0, leftBright);
    bodyGrad.addColorStop(0.28, lightenHex(noteColor, 0.1));
    bodyGrad.addColorStop(0.75, noteColor);
    bodyGrad.addColorStop(1, rightDark);
    nctx.fillStyle = bodyGrad;
    nctx.beginPath();
    nctx.roundRect(rx, topY, rw, noteH, r);
    nctx.fill();

    // Inner top specular highlight & bottom bevel lip
    nctx.fillStyle = topHighlight;
    nctx.fillRect(rx + 1, topY + 0.5, Math.max(0, rw - 2), 1.5);
    nctx.fillStyle = bottomShadow;
    nctx.fillRect(rx + 1, bottomY - 2.5, Math.max(0, rw - 2), 2);

    // Crisp 1px outer edge for 3D separation
    nctx.strokeStyle = 'rgba(0, 0, 0, 0.42)';
    nctx.lineWidth = 1;
    nctx.beginPath();
    nctx.roundRect(rx + 0.5, topY + 0.5, Math.max(1, rw - 1), Math.max(1, noteH - 1), r);
    nctx.stroke();
  }
  state.activeAutoNotes = currentAutoSet;

  // Emit sustain effects for manually held keys (mouse / keyboard / MIDI)
  for (const midi of state.userHeldNotes.keys()) {
    const g = state.keyGeom.get(midi);
    if (!g) continue;
    if (state.dropEffect === 'flame' || state.dropEffect === 'smoke' || state.dropEffect === 'wisps') {
      shaderOverlay.trigger(midi, (g.x + g.w / 2) / stageW, g.w / stageW, USER_KEY_COLOR);
    }
    if (state.dropEffect !== 'flame') {
      particleSystem.emitSustain(state.dropEffect, g.x + g.w / 2, g.w, stageH, USER_KEY_COLOR, dt);
    }
  }

  // Continuous luminous edge horizon in Wisps mode
  if (state.dropEffect === 'wisps') {
    nctx.save();
    nctx.globalCompositeOperation = 'lighter';
    const rimGrad = nctx.createLinearGradient(0, stageH - 10, 0, stageH);
    rimGrad.addColorStop(0, 'rgba(220, 225, 255, 0)');
    rimGrad.addColorStop(0.65, 'rgba(235, 238, 255, 0.18)');
    rimGrad.addColorStop(1, 'rgba(255, 255, 255, 0.52)');
    nctx.fillStyle = rimGrad;
    nctx.fillRect(0, stageH - 10, stageW, 10);
    nctx.restore();
  }

  // Update & render particle system + WebGL shader overlay at keyboard top edge
  particleSystem.update(dt, stageH);
  particleSystem.draw(nctx, stageH);
  shaderOverlay.render(dt, nowMs / 1000, state.dropEffect);
  if (trackPanel.open && activeSettingsTab === 'visuals') {
    renderCarouselPreviews(dt, nowMs / 1000);
  }

  // Key signature text in bottom-left corner
  if (song.keySignature) {
    nctx.fillStyle = '#8C8C8C';
    nctx.font = '500 12px Inter, system-ui, sans-serif';
    nctx.textAlign = 'left';
    nctx.textBaseline = 'bottom';
    nctx.fillText(song.keySignature, 8, stageH - 8);
  }

  // 2. Keyboard canvas
  const kctx = keyboardCanvas.getContext('2d');
  kctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  kctx.drawImage(kbStaticCanvas, 0, 0, kbW, kbH);

  // Overlay lit white keys
  for (let m = state.lowMidi; m <= state.highMidi; m++) {
    const g = state.keyGeom.get(m);
    if (!g || g.isBlack) continue;
    const col = state.userHeldNotes.has(m) ? USER_KEY_COLOR : activePitchColors.get(m);
    if (col) drawWhiteKey(kctx, g, m, col);
  }
  // Re-draw black keys that overlap lit white keys or are lit themselves
  for (let m = state.lowMidi; m <= state.highMidi; m++) {
    const g = state.keyGeom.get(m);
    if (!g || !g.isBlack) continue;
    const col = state.userHeldNotes.has(m)
      ? USER_KEY_COLOR
      : (activePitchColors.get(m) ? adjustHex(activePitchColors.get(m), 0.75) : null);
    const leftLit = activePitchColors.has(m - 1) || state.userHeldNotes.has(m - 1);
    const rightLit = activePitchColors.has(m + 1) || state.userHeldNotes.has(m + 1);
    if (col || leftLit || rightLit) {
      drawBlackKey(kctx, g, col);
    }
  }

  // Dim out-of-scale keys when a scale is selected
  if (state.scaleRoot >= 0) {
    kctx.fillStyle = 'rgba(0, 0, 0, 0.44)';
    for (let m = state.lowMidi; m <= state.highMidi; m++) {
      if (isPitchInScale(m)) continue;
      const g = state.keyGeom.get(m);
      if (!g || g.isBlack) continue;
      kctx.fillRect(g.x, 4, g.w, g.h - 4);
    }
    // Redraw black keys so in-scale black keys stay crisp above dimmed whites
    for (let m = state.lowMidi; m <= state.highMidi; m++) {
      const g = state.keyGeom.get(m);
      if (!g || !g.isBlack) continue;
      if (!isPitchInScale(m)) {
        kctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
        kctx.fillRect(g.x, 4, g.w, g.h - 4);
      } else {
        const col = state.userHeldNotes.has(m)
          ? USER_KEY_COLOR
          : (activePitchColors.get(m) ? adjustHex(activePitchColors.get(m), 0.75) : null);
        drawBlackKey(kctx, g, col);
      }
    }
  }

  // Optional computer keyboard labels on virtual piano keys
  if (state.showKeyLabels) {
    const baseMidi = (state.computerOctave + 1) * 12;
    const whiteNames = ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L', ';', "'"];
    const blackEntries = [
      [1, 'W'], [3, 'E'], [6, 'T'], [8, 'Y'], [10, 'U'], [13, 'O'], [15, 'P']
    ];
    kctx.font = '700 11px Inter, system-ui, sans-serif';
    kctx.textAlign = 'center';
    kctx.textBaseline = 'middle';

    for (let i = 0; i < WHITE_OFFSETS.length; i++) {
      const m = baseMidi + WHITE_OFFSETS[i];
      const g = state.keyGeom.get(m);
      if (!g) continue;
      const y = g.h * 0.76;
      kctx.fillStyle = 'rgba(20, 20, 20, 0.75)';
      kctx.fillRect(g.x + g.w / 2 - 9, y - 9, 18, 18);
      kctx.fillStyle = '#FFFFFF';
      kctx.fillText(whiteNames[i], g.x + g.w / 2, y + 0.5);
    }
    for (const [off, lbl] of blackEntries) {
      const m = baseMidi + off;
      const g = state.keyGeom.get(m);
      if (!g) continue;
      const y = g.h * 0.55;
      kctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      kctx.fillText(lbl, g.x + g.w / 2, y);
    }
  }

  // Keep dark-red felt strip on top
  kctx.fillStyle = '#6E1414';
  kctx.fillRect(0, 0, kbW, 4);

  // 3. Progress bar canvas
  drawProgressBar();

  requestAnimationFrame(renderFrame);
}

function drawProgressBar() {
  const pctx = progressCanvas.getContext('2d');
  pctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const dur = Math.max(0.01, state.song.duration);
  const frac = Math.max(0, Math.min(1, state.songTime / dur));
  const fillW = progW * frac;

  // Aero dark grey track background
  const bgGrad = pctx.createLinearGradient(0, 0, 0, progH);
  bgGrad.addColorStop(0, '#32363C');
  bgGrad.addColorStop(0.48, '#23262B');
  bgGrad.addColorStop(0.52, '#1A1D21');
  bgGrad.addColorStop(1, '#25292E');
  pctx.fillStyle = bgGrad;
  pctx.fillRect(0, 0, progW, progH);

  // Fine vertical tick marks across remainder
  pctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  pctx.lineWidth = 1;
  for (let x = 8; x < progW; x += 10) {
    pctx.beginPath();
    pctx.moveTo(x + 0.5, 0);
    pctx.lineTo(x + 0.5, progH);
    pctx.stroke();
  }

  // Aero Cyan elapsed fill
  if (fillW > 0) {
    const fillGrad = pctx.createLinearGradient(0, 0, 0, progH);
    fillGrad.addColorStop(0, '#67E8F9');
    fillGrad.addColorStop(0.46, '#22D3EE');
    fillGrad.addColorStop(0.50, '#0891B2');
    fillGrad.addColorStop(1, '#06B6D4');
    pctx.fillStyle = fillGrad;
    pctx.fillRect(0, 0, fillW, progH);
  }

  // Loop A-B lighter Aero segment
  if (state.loopA !== null && state.loopB !== null && state.loopB > state.loopA) {
    const ax = (state.loopA / dur) * progW;
    const bx = (state.loopB / dur) * progW;
    pctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
    pctx.fillRect(ax, 0, bx - ax, progH);
  }

  // Classic Aero glossy upper-half glass reflection
  const sheenGrad = pctx.createLinearGradient(0, 0, 0, progH * 0.5);
  sheenGrad.addColorStop(0, 'rgba(255, 255, 255, 0.32)');
  sheenGrad.addColorStop(1, 'rgba(255, 255, 255, 0.04)');
  pctx.fillStyle = sheenGrad;
  pctx.fillRect(0, 0, progW, progH * 0.5);

  // Top 1px specular edge & bottom 1px dark rim
  pctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
  pctx.fillRect(0, 0, progW, 1);
  pctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  pctx.fillRect(0, progH - 1, progW, 1);

  // Bright playhead edge
  if (fillW > 1 && fillW < progW) {
    pctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
    pctx.fillRect(Math.round(fillW) - 1, 0, 2, progH);
  }

  // Marker ticks (thin white ticks)
  pctx.fillStyle = '#FFFFFF';
  for (const mk of state.markers) {
    const mx = Math.round((mk / dur) * progW);
    pctx.fillRect(mx - 1, 0, 2, progH);
  }

  // Overlaid elapsed and total time
  pctx.save();
  pctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
  pctx.shadowBlur = 2;
  pctx.fillStyle = '#FFFFFF';
  pctx.font = '600 12px Inter, system-ui, sans-serif';
  pctx.textBaseline = 'middle';
  pctx.textAlign = 'left';
  pctx.fillText(formatTime(state.songTime), 10, progH / 2);
  pctx.textAlign = 'right';
  pctx.fillText(formatTime(dur), progW - 10, progH / 2);
  pctx.restore();
}

