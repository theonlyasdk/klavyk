'use strict';

// === KEYBOARD GEOMETRY ===
function computeKeyboardRange(song) {
  // Round out to whole octaves (C..B) with 1 octave padding, minimum 4 octaves
  let lowOct = Math.floor(song.minPitch / 12) - 1;
  let highOct = Math.floor(song.maxPitch / 12) + 1;
  lowOct = Math.max(0, lowOct);
  highOct = Math.min(9, highOct);

  while (highOct - lowOct + 1 < 4) {
    if (lowOct > 0) lowOct--;
    if (highOct - lowOct + 1 < 4 && highOct < 9) highOct++;
  }
  state.lowMidi = lowOct * 12;
  state.highMidi = Math.min(127, highOct * 12 + 11);
}

function rebuildKeyboardGeometry() {
  state.whiteKeys = [];
  state.keyGeom.clear();
  for (let m = state.lowMidi; m <= state.highMidi; m++) {
    if (WHITE_SEMITONES.has(m % 12)) {
      state.whiteKeys.push(m);
    }
  }
  const whiteCount = state.whiteKeys.length;
  const whiteW = kbW / whiteCount;
  const blackW = whiteW * 0.58;
  const blackH = kbH * 0.60;

  let whiteIdx = 0;
  for (let m = state.lowMidi; m <= state.highMidi; m++) {
    const semi = m % 12;
    if (WHITE_SEMITONES.has(semi)) {
      state.keyGeom.set(m, {
        x: whiteIdx * whiteW,
        y: 0,
        w: whiteW,
        h: kbH,
        isBlack: false,
        whiteIdx
      });
      whiteIdx++;
    }
  }
  for (let m = state.lowMidi; m <= state.highMidi; m++) {
    const semi = m % 12;
    if (BLACK_SEMITONES.has(semi)) {
      const leftWhite = state.keyGeom.get(m - 1);
      const x = leftWhite ? leftWhite.x + whiteW - blackW / 2 : 0;
      state.keyGeom.set(m, {
        x,
        y: 0,
        w: blackW,
        h: blackH,
        isBlack: true
      });
    }
  }
}

function renderStaticLayers() {
  dpr = window.devicePixelRatio || 1;
  const sRect = notesCanvas.getBoundingClientRect();
  const kRect = keyboardCanvas.getBoundingClientRect();
  const pRect = progressCanvas.getBoundingClientRect();

  stageW = Math.max(1, Math.floor(sRect.width));
  stageH = Math.max(1, Math.floor(sRect.height));
  kbW = Math.max(1, Math.floor(kRect.width));
  kbH = Math.max(1, Math.floor(kRect.height));
  progW = Math.max(1, Math.floor(pRect.width));
  progH = Math.max(1, Math.floor(pRect.height));

  notesCanvas.width = Math.floor(stageW * dpr);
  notesCanvas.height = Math.floor(stageH * dpr);
  const fxDpr = Math.min(dpr, 1.5);
  fxCanvas.width = Math.max(1, Math.floor(stageW * fxDpr));
  fxCanvas.height = Math.max(1, Math.floor(stageH * fxDpr));
  keyboardCanvas.width = Math.floor(kbW * dpr);
  keyboardCanvas.height = Math.floor(kbH * dpr);
  progressCanvas.width = Math.floor(progW * dpr);
  progressCanvas.height = Math.floor(progH * dpr);

  rebuildKeyboardGeometry();

  // 1. Static falling area background (C boundary vertical lines)
  bgStaticCanvas.width = Math.floor(stageW * dpr);
  bgStaticCanvas.height = Math.floor(stageH * dpr);
  const bctx = bgStaticCanvas.getContext('2d');
  bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  bctx.fillStyle = '#303030';
  bctx.fillRect(0, 0, stageW, stageH);

  bctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  bctx.lineWidth = 1;
  for (let m = state.lowMidi; m <= state.highMidi; m++) {
    if (m % 12 === 0) {
      const g = state.keyGeom.get(m);
      if (g) {
        const x = Math.round(g.x) + 0.5;
        bctx.beginPath();
        bctx.moveTo(x, 0);
        bctx.lineTo(x, stageH);
        bctx.stroke();
      }
    }
  }

  // 2. Static keyboard base
  kbStaticCanvas.width = Math.floor(kbW * dpr);
  kbStaticCanvas.height = Math.floor(kbH * dpr);
  const kctx = kbStaticCanvas.getContext('2d');
  kctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // Draw ivory white keys
  for (let m = state.lowMidi; m <= state.highMidi; m++) {
    const g = state.keyGeom.get(m);
    if (!g || g.isBlack) continue;
    drawWhiteKey(kctx, g, m, null);
  }

  // Draw glossy black keys
  for (let m = state.lowMidi; m <= state.highMidi; m++) {
    const g = state.keyGeom.get(m);
    if (!g || !g.isBlack) continue;
    drawBlackKey(kctx, g, null);
  }

  // Dark-red felt strip along top edge
  kctx.fillStyle = '#6E1414';
  kctx.fillRect(0, 0, kbW, 4);
  kctx.fillStyle = '#4B0D0D';
  kctx.fillRect(0, 3, kbW, 1);
}

function drawWhiteKey(ctx, g, midi, fillColor) {
  const x = g.x;
  const w = g.w;
  const h = g.h;
  const lipH = fillColor ? Math.max(3, Math.round(h * 0.04)) : Math.max(7, Math.min(12, Math.round(h * 0.085)));
  const bodyH = h - lipH;

  if (fillColor) {
    const grad = ctx.createLinearGradient(0, 0, 0, bodyH);
    grad.addColorStop(0, lightenHex(fillColor, 0.45));
    grad.addColorStop(0.22, fillColor);
    grad.addColorStop(1, adjustHex(fillColor, 0.88));
    ctx.fillStyle = grad;
    ctx.fillRect(x, 0, w, bodyH);

    // Luminous key-top vertical light bleed
    const bleedGrad = ctx.createLinearGradient(0, 3, 0, bodyH * 0.42);
    bleedGrad.addColorStop(0, 'rgba(255, 255, 255, 0.58)');
    bleedGrad.addColorStop(0.35, 'rgba(255, 255, 255, 0.16)');
    bleedGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = bleedGrad;
    ctx.fillRect(x + 1, 3, Math.max(0, w - 2), bodyH * 0.42 - 3);

    // Pressed front lip
    ctx.fillStyle = adjustHex(fillColor, 0.65);
    ctx.fillRect(x, bodyH, w, lipH);
    ctx.fillStyle = lightenHex(fillColor, 0.25);
    ctx.fillRect(x, bodyH, w, 1);
  } else {
    const grad = ctx.createLinearGradient(0, 0, 0, bodyH);
    grad.addColorStop(0, '#E3E0D6');
    grad.addColorStop(0.08, '#F9F8F4');
    grad.addColorStop(0.88, '#F2EFE8');
    grad.addColorStop(1, '#E6E2D8');
    ctx.fillStyle = grad;
    ctx.fillRect(x, 0, w, bodyH);

    // 3D front lip
    const lipGrad = ctx.createLinearGradient(0, bodyH, 0, h);
    lipGrad.addColorStop(0, '#D4D0C4');
    lipGrad.addColorStop(1, '#B8B3A6');
    ctx.fillStyle = lipGrad;
    ctx.fillRect(x, bodyH, w, lipH);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.fillRect(x + 1, bodyH, Math.max(0, w - 2), 1);
  }

  // Subtle top shadow under felt strip
  const topSh = ctx.createLinearGradient(0, 3, 0, 12);
  topSh.addColorStop(0, fillColor ? 'rgba(0, 0, 0, 0.34)' : 'rgba(0, 0, 0, 0.20)');
  topSh.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = topSh;
  ctx.fillRect(x, 3, w, 9);

  // Subtle inner left highlight & right edge shade
  ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.fillRect(x + 1, 4, 1, bodyH - 4);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.08)';
  ctx.fillRect(x + w - 1, 4, 1, bodyH - 4);

  // Thin dark separator
  ctx.strokeStyle = '#222222';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(Math.round(x) + 0.5, 0);
  ctx.lineTo(Math.round(x) + 0.5, h);
  ctx.stroke();

  // Small grey octave label on every C key above the front lip
  if (midi % 12 === 0) {
    const oct = Math.floor(midi / 12) - 1;
    ctx.fillStyle = fillColor ? '#1E1E1E' : '#777777';
    ctx.font = '600 11px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(`C${oct}`, x + w / 2, bodyH - 4);
  }
}

function drawBlackKey(ctx, g, fillColor) {
  const x = g.x;
  const w = g.w;
  const h = g.h;
  const frontH = fillColor ? Math.max(5, Math.round(h * 0.09)) : Math.max(9, Math.round(h * 0.15));
  const topH = h - frontH;
  const sideW = Math.max(1.5, Math.round(w * 0.12));

  // Cast shadow onto adjacent white keys
  ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
  ctx.fillRect(x - 1.5, 4, w + 3, h - 1);

  // Main top face
  if (fillColor) {
    const grad = ctx.createLinearGradient(0, 0, 0, topH);
    grad.addColorStop(0, adjustHex(fillColor, 0.85));
    grad.addColorStop(1, fillColor);
    ctx.fillStyle = grad;
    ctx.fillRect(x, 0, w, topH);

    // Angled front bevel
    ctx.fillStyle = adjustHex(fillColor, 0.55);
    ctx.fillRect(x, topH, w, frontH);
    ctx.fillStyle = lightenHex(fillColor, 0.25);
    ctx.fillRect(x + sideW, topH, Math.max(1, w - sideW * 2), 1);
  } else {
    const grad = ctx.createLinearGradient(0, 0, 0, topH);
    grad.addColorStop(0, '#363636');
    grad.addColorStop(0.75, '#1D1D1D');
    grad.addColorStop(1, '#121212');
    ctx.fillStyle = grad;
    ctx.fillRect(x, 0, w, topH);

    // Side bevels
    ctx.fillStyle = '#0D0D0D';
    ctx.fillRect(x, 0, sideW, h);
    ctx.fillRect(x + w - sideW, 0, sideW, h);

    // Angled front bevel slope
    const fGrad = ctx.createLinearGradient(0, topH, 0, h);
    fGrad.addColorStop(0, '#444444');
    fGrad.addColorStop(0.35, '#262626');
    fGrad.addColorStop(1, '#0C0C0C');
    ctx.fillStyle = fGrad;
    ctx.fillRect(x + sideW, topH, Math.max(1, w - sideW * 2), frontH);

    // Crisp highlight ridge between top face and front slope
    ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.fillRect(x + sideW, topH, Math.max(1, w - sideW * 2), 1);
  }

  // Subtle top specular highlight
  ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.fillRect(x + sideW, 4, Math.max(1, w - sideW * 2), 2);

  ctx.strokeStyle = '#080808';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, 0.5, w - 1, h - 1);
}

// === BINARY SEARCH FOR VISIBLE NOTES ===
function lowerBoundNotes(arr, targetStart) {
  let lo = 0;
  let hi = arr.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (arr[mid].start < targetStart) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

