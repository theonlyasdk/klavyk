'use strict';

// === UI & CONTROLS ===
function persistCurrentPrefs() {
  if (!state.song || !state.fileKey) return;
  saveSongPrefs(state.fileKey, {
    tempoScale: state.tempoScale,
    zoomScale: state.zoomScale,
    overallVoice: state.overallVoice,
    releaseTime: state.releaseTime,
    pedalMode: state.pedalMode,
    reverbEnabled: state.reverbEnabled,
    reverbMix: state.reverbMix,
    reverbDecay: state.reverbDecay,
    delayEnabled: state.delayEnabled,
    delayTime: state.delayTime,
    delayFeedback: state.delayFeedback,
    delayMix: state.delayMix,
    dropEffect: state.dropEffect,
    showKeyLabels: state.showKeyLabels,
    scaleRoot: state.scaleRoot,
    scaleType: state.scaleType,
    scaleOnly: state.scaleOnly,
    songTime: state.songTime,
    markers: state.markers,
    loopA: state.loopA,
    loopB: state.loopB,
    tracks: state.song.tracks.map(t => ({
      color: t.color,
      voice: t.voice,
      muted: t.muted,
      visible: t.visible,
      practice: t.practice,
      volume: t.volume,
      pan: t.pan
    }))
  });
}

function setTempoScale(val) {
  const clamped = Math.max(0.25, Math.min(4.0, Math.round(val * 20) / 20));
  if (state.playing && synth.ctx) {
    const now = synth.ctx.currentTime;
    state.songTime = state.anchorSongTime + (now - state.anchorAudioTime) * state.tempoScale;
    state.anchorSongTime = state.songTime;
    state.anchorAudioTime = now;
  }
  state.tempoScale = clamped;
  updateTempoDisplay();
  persistCurrentPrefs();
}

function setZoom(val) {
  state.zoomScale = Math.max(0.4, Math.min(2.2, Math.round(val * 20) / 20));
  const pct = Math.round(state.zoomScale * 100);
  zoomSlider.value = String(pct);
  syncRangeFill(zoomSlider);
  zoomVal.textContent = `${pct}%`;
  persistCurrentPrefs();
}

function toggleMetronome() {
  state.metronome = !state.metronome;
  btnMetro.classList.toggle('active', state.metronome);
}

function toggleFullscreen() {
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen?.().catch(() => {});
  } else {
    document.exitFullscreen?.().catch(() => {});
  }
}

const DROP_EFFECTS = [
  ['wisps', 'Wisps'],
  ['spark', 'Spark'],
  ['welding', 'Welding'],
  ['electric', 'Electric'],
  ['droplets', 'Droplets'],
  ['flame', 'Flame'],
  ['stars', 'Stars'],
  ['confetti', 'Confetti'],
  ['smoke', 'Smoke'],
  ['ripple', 'Ripple'],
  ['beam', 'Beam'],
  ['none', 'None']
];

const previewPS = new ParticleSystem();
let previewCanvas = null;
let previewTimer = 0;

function drawMiniPreview(ps, canvas, eff, dt, nowSec) {
  if (!canvas) return;
  const cw = canvas.clientWidth || 320;
  const ch = canvas.clientHeight || 168;
  if (canvas.width !== cw || canvas.height !== ch) {
    canvas.width = cw;
    canvas.height = ch;
  }
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, cw, ch);
  ctx.fillStyle = '#181B20';
  ctx.fillRect(0, 0, cw, ch);

  const kbH = 26;
  const floorY = ch - kbH;
  const kx = cw / 2;
  const kw = 28;

  // Miniature falling 3D note
  const nx = kx - kw / 2 + 1;
  const nw = kw - 2;
  const noteGrad = ctx.createLinearGradient(nx, 0, nx + nw, 0);
  noteGrad.addColorStop(0, '#7CE9FA');
  noteGrad.addColorStop(0.35, '#22D3EE');
  noteGrad.addColorStop(1, '#0891B2');
  ctx.fillStyle = noteGrad;
  ctx.beginPath();
  ctx.roundRect(nx, 14, nw, floorY - 14, 3);
  ctx.fill();

  // Miniature 3D keyboard
  const numKeys = 11;
  const wkw = cw / numKeys;
  const centerKeyIdx = Math.floor(numKeys / 2);
  for (let i = 0; i < numKeys; i++) {
    const x = i * wkw;
    const isLit = i === centerKeyIdx;
    ctx.fillStyle = isLit ? '#22D3EE' : '#EEEDE8';
    ctx.fillRect(x, floorY, wkw, kbH - 3);
    ctx.fillStyle = isLit ? '#0891B2' : '#C6C2B7';
    ctx.fillRect(x, ch - 3, wkw, 3);
    ctx.strokeStyle = '#222';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, floorY, wkw, kbH);
  }
  const blackPos = [0.72, 1.72, 3.72, 4.72, 5.72, 7.72, 8.72, 10.72];
  for (const bp of blackPos) {
    const bx = bp * wkw;
    if (bx > cw - 6) continue;
    ctx.fillStyle = '#191B1F';
    ctx.fillRect(bx, floorY, wkw * 0.58, kbH * 0.6);
  }
  ctx.fillStyle = '#6E1414';
  ctx.fillRect(0, floorY, cw, 2.5);

  if (eff === 'flame') {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 8; i++) {
      const fx = kx + Math.sin(nowSec * 5 + i * 1.4) * 11;
      const fh = 34 + Math.sin(nowSec * 8 + i * 2.1) * 15;
      const g = ctx.createRadialGradient(fx, floorY, 1, fx, floorY - fh * 0.45, fh * 0.75);
      g.addColorStop(0, 'rgba(255,248,200,0.88)');
      g.addColorStop(0.45, 'rgba(255,120,25,0.55)');
      g.addColorStop(1, 'rgba(255,60,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(fx - fh, floorY - fh, fh * 2, fh);
    }
    ctx.restore();
  } else if (eff === 'smoke') {
    for (let i = 0; i < 8; i++) {
      const p = ((nowSec * 0.6 + i / 8) % 1);
      const sx = kx + Math.sin(nowSec * 2.1 + i * 1.9) * (7 + p * 18);
      const sy = floorY - p * 70;
      const rad = 8 + p * 18;
      const a = Math.sin(p * Math.PI) * 0.34;
      const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, rad);
      g.addColorStop(0, `rgba(205,215,225,${a})`);
      g.addColorStop(1, 'rgba(205,215,225,0)');
      ctx.fillStyle = g;
      ctx.fillRect(sx - rad, sy - rad, rad * 2, rad * 2);
    }
  } else if (eff !== 'none') {
    ps.emitSustain(eff, kx, kw, floorY, '#22D3EE', dt);
    if (previewTimer === 0) ps.emitBurst(eff, kx, kw, floorY, '#22D3EE');
    ps.update(dt, floorY);
    ps.draw(ctx, floorY);
  }
}

function renderCarouselPreviews(dt, nowSec) {
  if (!previewCanvas) return;
  const cw = previewCanvas.width || 320;
  const ch = previewCanvas.height || 168;
  previewTimer += dt;
  if (previewTimer >= 0.85) {
    previewPS.emitBurst(state.dropEffect, cw / 2, 28, ch - 26, '#22D3EE');
    previewTimer = 0.001;
  }
  drawMiniPreview(previewPS, previewCanvas, state.dropEffect, dt, nowSec);
}

function syncRangeFill(el) {
  const min = Number(el.min || 0);
  const max = Number(el.max || 100);
  const val = Number(el.value || 0);
  const pct = max > min ? ((val - min) / (max - min)) * 100 : 0;
  el.style.setProperty('--pct', `${Math.max(0, Math.min(100, pct))}%`);
}

let activeAeroMenu = null;
let activeAeroAnchor = null;
function closeAeroMenu() {
  if (activeAeroMenu) {
    activeAeroMenu.remove();
    activeAeroMenu = null;
    activeAeroAnchor = null;
  }
}

function openAeroMenu(anchorEl, options, currentVal, onSelect) {
  if (activeAeroMenu && activeAeroAnchor === anchorEl) {
    closeAeroMenu();
    return;
  }
  closeAeroMenu();
  const menu = document.createElement('div');
  menu.className = 'aero-menu';
  let selectedEl = null;
  for (const opt of options) {
    const isSelected = String(opt.value) === String(currentVal);
    const item = document.createElement('button');
    item.type = 'button';
    item.className = `aero-menu-item${isSelected ? ' on' : ''}`;
    const check = document.createElement('span');
    check.className = 'aero-menu-check';
    check.textContent = isSelected ? '✓' : '';
    const labelSpan = document.createElement('span');
    labelSpan.textContent = opt.label;
    item.append(check, labelSpan);
    item.addEventListener('click', (e) => {
      e.stopPropagation();
      closeAeroMenu();
      onSelect(opt.value, opt.label);
    });
    menu.appendChild(item);
    if (isSelected) selectedEl = item;
  }
  const host = anchorEl.closest('dialog[open]') || document.body;
  host.appendChild(menu);
  activeAeroMenu = menu;
  activeAeroAnchor = anchorEl;

  const r = anchorEl.getBoundingClientRect();
  menu.style.minWidth = `${r.width}px`;
  const mw = Math.max(r.width, menu.offsetWidth);
  const mh = menu.offsetHeight;
  const left = Math.max(8, Math.min(window.innerWidth - mw - 8, r.left));

  const targetEl = selectedEl || menu.firstElementChild;
  const itemTop = targetEl ? targetEl.offsetTop : 0;
  const itemH = targetEl ? targetEl.offsetHeight : 0;
  const targetCenterY = r.top + r.height / 2;
  const unclampedTop = targetCenterY - (itemTop + itemH / 2);
  const maxScroll = Math.max(0, menu.scrollHeight - menu.clientHeight);
  let scrollTop = 0;
  if (unclampedTop < 8 && maxScroll > 0) {
    scrollTop = Math.min(maxScroll, 8 - unclampedTop);
  }
  const top = Math.max(8, Math.min(window.innerHeight - mh - 8, unclampedTop + scrollTop));
  menu.style.left = `${left}px`;
  menu.style.top = `${top}px`;
  if (scrollTop > 0) menu.scrollTop = scrollTop;
}

function createAeroDropdown({ options, value, disabled = false, ariaLabel = '', minWidth = '', onChange }) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'aero-dd-btn';
  if (ariaLabel) btn.ariaLabel = ariaLabel;
  if (minWidth) btn.style.minWidth = minWidth;
  btn.disabled = disabled;

  const txt = document.createElement('span');
  txt.style.overflow = 'hidden';
  txt.style.textOverflow = 'ellipsis';
  txt.style.whiteSpace = 'nowrap';
  const chev = document.createElement('span');
  chev.style.display = 'inline-flex';
  chev.style.opacity = '0.75';
  chev.innerHTML = '<svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 4.5 6 7.5 9 4.5"/></svg>';
  btn.append(txt, chev);

  let curVal = value;
  const syncText = () => {
    const found = options.find(o => String(o.value) === String(curVal));
    txt.textContent = found ? found.label : '';
  };
  syncText();

  btn.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    e.stopPropagation();
    if (btn.disabled) return;
    openAeroMenu(btn, options, curVal, (newVal) => {
      curVal = newVal;
      syncText();
      onChange(newVal);
    });
  });

  return {
    el: btn,
    setValue(v) { curVal = v; syncText(); },
    setDisabled(d) { btn.disabled = d; }
  };
}

let activeKnobTip = null;
function showKnobTip(dial, text) {
  if (!activeKnobTip) {
    activeKnobTip = document.createElement('div');
    activeKnobTip.className = 'knob-tip';
  }
  const host = dial.closest('dialog[open]') || document.body;
  if (activeKnobTip.parentNode !== host) host.appendChild(activeKnobTip);
  activeKnobTip.textContent = text;
  const r = dial.getBoundingClientRect();
  activeKnobTip.style.left = `${r.left + r.width / 2}px`;
  activeKnobTip.style.top = `${Math.max(28, r.top - 6)}px`;
}

function hideKnobTip() {
  if (activeKnobTip) {
    activeKnobTip.remove();
    activeKnobTip = null;
  }
}

function createKnob({ min = 0, max = 100, step = 1, value = 0, label = '', ariaLabel = '', title = '', bipolar = false, formatValue = null, formatTooltip = null, onInput, onChange, onDblClick }) {
  const wrap = document.createElement('div');
  wrap.className = 'knob-wrap';
  if (title) wrap.title = title;

  const dial = document.createElement('div');
  dial.className = 'knob-dial';
  dial.tabIndex = 0;
  dial.setAttribute('role', 'slider');
  dial.setAttribute('aria-label', ariaLabel || label);
  dial.setAttribute('aria-valuemin', String(min));
  dial.setAttribute('aria-valuemax', String(max));

  const R = 14;
  const C = 18;
  const startDeg = -135;
  const endDeg = 135;
  const polar = (deg) => {
    const rad = (deg - 90) * Math.PI / 180;
    return [C + R * Math.cos(rad), C + R * Math.sin(rad)];
  };
  const arcPath = (d0, d1) => {
    if (Math.abs(d1 - d0) < 0.5) return '';
    const [x0, y0] = polar(d0);
    const [x1, y1] = polar(d1);
    const large = Math.abs(d1 - d0) > 180 ? 1 : 0;
    const sweep = d1 >= d0 ? 1 : 0;
    return `M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${R} ${R} 0 ${large} ${sweep} ${x1.toFixed(2)} ${y1.toFixed(2)}`;
  };

  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'knob-arc');
  svg.setAttribute('viewBox', '0 0 36 36');
  svg.setAttribute('aria-hidden', 'true');

  const trackPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  trackPath.setAttribute('class', 'knob-arc-bg');
  trackPath.setAttribute('d', arcPath(startDeg, endDeg));

  const valPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  valPath.setAttribute('class', 'knob-arc-fg');
  svg.append(trackPath, valPath);

  const cap = document.createElement('div');
  cap.className = 'knob-cap';
  const tick = document.createElement('div');
  tick.className = 'knob-tick';
  cap.appendChild(tick);
  dial.append(svg, cap);

  const lbl = document.createElement('span');
  lbl.className = 'knob-lbl';

  wrap.append(dial, lbl);

  let cur = Number(value);
  const clampStep = (v) => {
    const clamped = Math.max(min, Math.min(max, v));
    const stepped = Math.round((clamped - min) / step) * step + min;
    return Math.max(min, Math.min(max, Number(stepped.toFixed(6))));
  };

  const render = () => {
    const norm = max > min ? (cur - min) / (max - min) : 0;
    const deg = startDeg + norm * (endDeg - startDeg);
    cap.style.transform = `rotate(${deg.toFixed(1)}deg)`;
    if (bipolar) {
      const midDeg = 0;
      valPath.setAttribute('d', arcPath(midDeg, deg));
    } else {
      valPath.setAttribute('d', arcPath(startDeg, deg));
    }
    dial.setAttribute('aria-valuenow', String(cur));
    lbl.textContent = formatValue ? formatValue(cur) : label;
  };
  cur = clampStep(cur);
  render();

  let dragging = false;
  let hovering = false;
  let startY = 0;
  let startX = 0;
  let startVal = cur;

  const getTipText = () => {
    if (formatTooltip) return formatTooltip(cur);
    if (formatValue) return formatValue(cur);
    return String(cur);
  };

  dial.addEventListener('pointerenter', (e) => {
    if (e.pointerType === 'touch') return;
    hovering = true;
    showKnobTip(dial, getTipText());
  });

  dial.addEventListener('pointerleave', () => {
    hovering = false;
    if (!dragging) hideKnobTip();
  });

  dial.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    dial.focus();
    dial.setPointerCapture(e.pointerId);
    dragging = true;
    startY = e.clientY;
    startX = e.clientX;
    startVal = cur;
    dial.classList.add('active');
    showKnobTip(dial, getTipText());
  });

  dial.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const deltaPx = (startY - e.clientY) + (e.clientX - startX) * 0.5;
    const sens = e.shiftKey ? 280 : 120;
    const next = clampStep(startVal + (deltaPx / sens) * (max - min));
    if (next !== cur) {
      cur = next;
      render();
      showKnobTip(dial, getTipText());
      if (onInput) onInput(cur);
    }
  });

  const endDrag = () => {
    if (!dragging) return;
    dragging = false;
    dial.classList.remove('active');
    if (!hovering) hideKnobTip();
    if (onChange) onChange(cur);
  };
  dial.addEventListener('pointerup', endDrag);
  dial.addEventListener('pointercancel', endDrag);

  dial.addEventListener('dblclick', () => {
    if (onDblClick) {
      onDblClick();
      if (hovering) showKnobTip(dial, getTipText());
    }
  });

  dial.addEventListener('keydown', (e) => {
    let dir = 0;
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') dir = 1;
    else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') dir = -1;
    if (!dir) return;
    e.preventDefault();
    const mult = e.shiftKey ? 5 : 1;
    const next = clampStep(cur + dir * step * mult);
    if (next !== cur) {
      cur = next;
      render();
      if (onInput) onInput(cur);
      if (onChange) onChange(cur);
    }
  });

  return {
    el: wrap,
    get value() { return cur; },
    setValue(v) {
      cur = clampStep(Number(v));
      render();
    }
  };
}

let activeSettingsTab = 'visuals';

function setActiveSettingsTab(tabId) {
  activeSettingsTab = tabId;
  for (const btn of settingsTabs.querySelectorAll('.catalina-tab')) {
    const isOn = btn.dataset.tab === tabId;
    btn.classList.toggle('active', isOn);
    btn.setAttribute('aria-selected', isOn ? 'true' : 'false');
  }
  for (const pane of trackPanelBody.querySelectorAll('.tab-pane')) {
    pane.classList.toggle('hidden', pane.dataset.tab !== tabId);
  }
  closeAeroMenu();
  hideKnobTip();
  trackPanelBody.scrollTop = 0;
}

settingsTabs.addEventListener('pointerdown', (e) => {
  const btn = e.target.closest('.catalina-tab');
  if (!btn) return;
  if (e.button !== 0 && e.pointerType === 'mouse') return;
  e.preventDefault();
  setActiveSettingsTab(btn.dataset.tab);
});

function buildTrackPanel() {
  closeAeroMenu();
  hideKnobTip();
  trackPanelBody.innerHTML = '';
  if (!state.song) return;

  const visualsPane = document.createElement('div');
  visualsPane.className = 'tab-pane';
  visualsPane.dataset.tab = 'visuals';
  visualsPane.setAttribute('role', 'tabpanel');

  const audioPane = document.createElement('div');
  audioPane.className = 'tab-pane';
  audioPane.dataset.tab = 'audio';
  audioPane.setAttribute('role', 'tabpanel');

  const tracksPane = document.createElement('div');
  tracksPane.className = 'tab-pane';
  tracksPane.dataset.tab = 'tracks';
  tracksPane.setAttribute('role', 'tabpanel');

  const kdSection = document.createElement('div');
  kdSection.className = 'kd-section';

  const kdHeader = document.createElement('div');
  kdHeader.className = 'kd-header';
  const effLabel = document.createElement('span');
  effLabel.className = 'drop-effect-label';
  effLabel.textContent = 'Key drop';

  const lblBtn = document.createElement('button');
  lblBtn.type = 'button';
  lblBtn.className = `drop-effect-btn${state.showKeyLabels ? ' on' : ''}`;
  lblBtn.textContent = 'Key labels';
  lblBtn.addEventListener('click', () => {
    state.showKeyLabels = !state.showKeyLabels;
    lblBtn.classList.toggle('on', state.showKeyLabels);
    persistCurrentPrefs();
  });
  kdHeader.append(effLabel, lblBtn);
  kdSection.appendChild(kdHeader);

  // Clean preview switcher (no blurred side cards/buttons)
  const carousel = document.createElement('div');
  carousel.className = 'kd-carousel';

  const centerCard = document.createElement('div');
  centerCard.className = 'kd-card';
  const c = document.createElement('canvas');
  c.className = 'kd-canvas';
  const l = document.createElement('button');
  l.type = 'button';
  l.className = 'kd-label';
  l.title = 'Choose key drop effect';
  const lTxt = document.createElement('span');
  const lChev = document.createElement('span');
  lChev.style.display = 'inline-flex';
  lChev.innerHTML = '<svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 4.5 6 7.5 9 4.5"/></svg>';
  l.append(lTxt, lChev);
  centerCard.append(c, l);
  previewCanvas = c;

  const prevNav = document.createElement('button');
  prevNav.type = 'button';
  prevNav.className = 'kd-nav';
  prevNav.ariaLabel = 'Previous key drop effect';
  prevNav.innerHTML = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="10 3.5 5.5 8 10 12.5"/></svg>';

  const nextNav = document.createElement('button');
  nextNav.type = 'button';
  nextNav.className = 'kd-nav';
  nextNav.ariaLabel = 'Next key drop effect';
  nextNav.innerHTML = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 3.5 10.5 8 6 12.5"/></svg>';

  const syncCarouselLabels = () => {
    const idx = Math.max(0, DROP_EFFECTS.findIndex(e => e[0] === state.dropEffect));
    lTxt.textContent = `${DROP_EFFECTS[idx][1]} (${idx + 1}/${DROP_EFFECTS.length})`;
    previewPS.clear();
    previewTimer = 0;
  };

  const stepEffect = (delta) => {
    const idx = Math.max(0, DROP_EFFECTS.findIndex(e => e[0] === state.dropEffect));
    const next = (idx + delta + DROP_EFFECTS.length) % DROP_EFFECTS.length;
    state.dropEffect = DROP_EFFECTS[next][0];
    syncCarouselLabels();
    persistCurrentPrefs();
  };

  l.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    e.stopPropagation();
    openAeroMenu(
      l,
      DROP_EFFECTS.map(([val, name]) => ({ value: val, label: name })),
      state.dropEffect,
      (val) => {
        state.dropEffect = val;
        syncCarouselLabels();
        persistCurrentPrefs();
      }
    );
  });

  prevNav.addEventListener('click', () => stepEffect(-1));
  nextNav.addEventListener('click', () => stepEffect(1));

  carousel.append(prevNav, centerCard, nextNav);
  kdSection.appendChild(carousel);
  visualsPane.appendChild(kdSection);
  syncCarouselLabels();

  // Scale row
  const optRow = document.createElement('div');
  optRow.className = 'drop-effect-row';
  const scaleLabel = document.createElement('span');
  scaleLabel.className = 'drop-effect-label';
  scaleLabel.textContent = 'Scale';
  const optGroup = document.createElement('div');
  optGroup.className = 'drop-effect-group';

  const onlyBtn = document.createElement('button');
  onlyBtn.type = 'button';
  onlyBtn.className = `drop-effect-btn${state.scaleOnly ? ' on' : ''}`;
  onlyBtn.textContent = 'Only';
  onlyBtn.title = 'Show only notes in selected scale';
  onlyBtn.disabled = state.scaleRoot < 0;

  const typeDD = createAeroDropdown({
    options: Object.entries(SCALE_DEFS).map(([k, def]) => ({ value: k, label: def.label })),
    value: state.scaleType,
    disabled: state.scaleRoot < 0,
    ariaLabel: 'Scale type',
    minWidth: '112px',
    onChange: (val) => {
      state.scaleType = val;
      persistCurrentPrefs();
    }
  });

  const rootDD = createAeroDropdown({
    options: [{ value: -1, label: 'All' }, ...NOTE_NAMES.map((n, idx) => ({ value: idx, label: n }))],
    value: state.scaleRoot,
    ariaLabel: 'Scale root',
    minWidth: '58px',
    onChange: (val) => {
      state.scaleRoot = Number(val);
      typeDD.setDisabled(state.scaleRoot < 0);
      onlyBtn.disabled = state.scaleRoot < 0;
      persistCurrentPrefs();
    }
  });

  onlyBtn.addEventListener('click', () => {
    state.scaleOnly = !state.scaleOnly;
    onlyBtn.classList.toggle('on', state.scaleOnly);
    persistCurrentPrefs();
  });

  optGroup.append(rootDD.el, typeDD.el, onlyBtn);
  optRow.append(scaleLabel, optGroup);
  visualsPane.appendChild(optRow);

  // Overall voice row
  const voiceRow = document.createElement('div');
  voiceRow.className = 'drop-effect-row';
  const voiceLabel = document.createElement('span');
  voiceLabel.className = 'drop-effect-label';
  voiceLabel.textContent = 'Voice';
  const overallDD = createAeroDropdown({
    options: [
      { value: 'track', label: 'Per Track (Auto)' },
      ...Object.entries(VOICE_PRESETS).map(([vid, vp]) => ({ value: vid, label: `All: ${vp.label}` }))
    ],
    value: state.overallVoice,
    ariaLabel: 'Overall MIDI voice',
    minWidth: '150px',
    onChange: (val) => {
      state.overallVoice = val;
      persistCurrentPrefs();
    }
  });
  voiceRow.append(voiceLabel, overallDD.el);
  audioPane.appendChild(voiceRow);

  // Release time & Sustain pedal settings row
  const relRow = document.createElement('div');
  relRow.className = 'drop-effect-row';
  const relLabel = document.createElement('span');
  relLabel.className = 'drop-effect-label';
  relLabel.textContent = 'Release / Pedal';
  const relGroup = document.createElement('div');
  relGroup.className = 'drop-effect-group';

  const relKnob = createKnob({
    min: 0.04,
    max: 1.20,
    step: 0.02,
    value: state.releaseTime,
    ariaLabel: 'Release time',
    formatValue: (v) => `${v.toFixed(2)}s`,
    onInput: (v) => {
      state.releaseTime = v;
      synth.releaseTime = v;
      persistCurrentPrefs();
    }
  });

  const pedalDD = createAeroDropdown({
    options: [
      { value: 'auto', label: 'Pedal: Auto' },
      { value: 'hold', label: 'Pedal: Hold' },
      { value: 'off', label: 'Pedal: Off' }
    ],
    value: state.pedalMode,
    ariaLabel: 'Sustain pedal mode',
    minWidth: '104px',
    onChange: (val) => {
      state.pedalMode = val;
      synth.setPedalMode(state.pedalMode);
      persistCurrentPrefs();
    }
  });

  relGroup.append(relKnob.el, pedalDD.el);
  relRow.append(relLabel, relGroup);
  audioPane.appendChild(relRow);

  // Reverb row
  const revRow = document.createElement('div');
  revRow.className = 'drop-effect-row';
  const revBtn = document.createElement('button');
  revBtn.type = 'button';
  revBtn.className = `drop-effect-btn${state.reverbEnabled ? ' on' : ''}`;
  revBtn.textContent = 'Reverb';
  revBtn.style.minWidth = '64px';

  const revGroup = document.createElement('div');
  revGroup.className = 'drop-effect-group knob-row';

  const revMixKnob = createKnob({
    min: 0,
    max: 80,
    step: 1,
    value: Math.round(state.reverbMix * 100),
    label: 'Mix',
    ariaLabel: 'Reverb mix',
    formatTooltip: (v) => `${Math.round(v)}%`,
    onInput: (v) => {
      state.reverbMix = v / 100;
      synth.reverbMix = state.reverbMix;
      synth.updateFxParams(false);
      persistCurrentPrefs();
    }
  });

  const revSizeKnob = createKnob({
    min: 0.4,
    max: 4.5,
    step: 0.1,
    value: state.reverbDecay,
    label: 'Size',
    ariaLabel: 'Reverb size',
    formatTooltip: (v) => `${v.toFixed(1)}s`,
    onChange: (v) => {
      state.reverbDecay = v;
      synth.reverbDecay = v;
      synth.updateFxParams(true);
      persistCurrentPrefs();
    }
  });

  revBtn.addEventListener('click', () => {
    state.reverbEnabled = !state.reverbEnabled;
    synth.reverbEnabled = state.reverbEnabled;
    revBtn.classList.toggle('on', state.reverbEnabled);
    synth.updateFxParams(false);
    persistCurrentPrefs();
  });
  revGroup.append(revMixKnob.el, revSizeKnob.el);
  revRow.append(revBtn, revGroup);
  audioPane.appendChild(revRow);

  // Delay row
  const delRow = document.createElement('div');
  delRow.className = 'drop-effect-row';
  const delBtn = document.createElement('button');
  delBtn.type = 'button';
  delBtn.className = `drop-effect-btn${state.delayEnabled ? ' on' : ''}`;
  delBtn.textContent = 'Delay';
  delBtn.style.minWidth = '64px';

  const delGroup = document.createElement('div');
  delGroup.className = 'drop-effect-group knob-row';

  let delTimeVal = state.delayTime;
  let delFdbkVal = state.delayFeedback;
  let delMixVal = state.delayMix;

  const syncDelay = () => {
    state.delayTime = delTimeVal;
    state.delayFeedback = delFdbkVal;
    state.delayMix = delMixVal;
    synth.delayEnabled = state.delayEnabled;
    synth.delayTime = state.delayTime;
    synth.delayFeedback = state.delayFeedback;
    synth.delayMix = state.delayMix;
    synth.updateFxParams(false);
    persistCurrentPrefs();
  };

  const delTimeKnob = createKnob({
    min: 0.08,
    max: 0.80,
    step: 0.02,
    value: state.delayTime,
    label: 'Time',
    ariaLabel: 'Delay time',
    formatTooltip: (v) => `${v.toFixed(2)}s`,
    onInput: (v) => { delTimeVal = v; syncDelay(); }
  });

  const delFdbkKnob = createKnob({
    min: 0,
    max: 75,
    step: 1,
    value: Math.round(state.delayFeedback * 100),
    label: 'Fb',
    ariaLabel: 'Delay feedback',
    formatTooltip: (v) => `${Math.round(v)}%`,
    onInput: (v) => { delFdbkVal = v / 100; syncDelay(); }
  });

  const delMixKnob = createKnob({
    min: 0,
    max: 70,
    step: 1,
    value: Math.round(state.delayMix * 100),
    label: 'Mix',
    ariaLabel: 'Delay mix',
    formatTooltip: (v) => `${Math.round(v)}%`,
    onInput: (v) => { delMixVal = v / 100; syncDelay(); }
  });

  delBtn.addEventListener('click', () => {
    state.delayEnabled = !state.delayEnabled;
    delBtn.classList.toggle('on', state.delayEnabled);
    syncDelay();
  });

  delGroup.append(delTimeKnob.el, delFdbkKnob.el, delMixKnob.el);
  delRow.append(delBtn, delGroup);
  audioPane.appendChild(delRow);

  const formatPan = (p) => {
    const v = Math.round(p * 100);
    if (Math.abs(v) < 4) return 'C';
    return v < 0 ? `L${Math.abs(v)}` : `R${v}`;
  };

  for (const tr of state.song.tracks) {
    const row = document.createElement('div');
    row.className = 'track-row';

    const topLine = document.createElement('div');
    topLine.className = 'track-top';

    // Colour chip (click to cycle palette)
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'color-chip';
    chip.style.background = tr.color;
    chip.title = 'Cycle track colour';
    chip.addEventListener('click', () => {
      const idx = TRACK_PALETTE.indexOf(tr.color);
      tr.color = TRACK_PALETTE[(idx + 1) % TRACK_PALETTE.length];
      chip.style.background = tr.color;
      persistCurrentPrefs();
    });

    const name = document.createElement('span');
    name.className = 'track-name';
    name.textContent = tr.name;

    // Practice track toggle
    const pracBtn = document.createElement('button');
    pracBtn.type = 'button';
    pracBtn.className = `track-btn${tr.practice ? ' on' : ''}`;
    pracBtn.title = 'Practise this track';
    pracBtn.innerHTML = '<svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M7.5 1.5a.9.9 0 0 1 .9.9v4.4h.7V2.2a.9.9 0 0 1 1.8 0v4.8h.7V3.4a.9.9 0 0 1 1.8 0v5.5c0 2.9-2.1 5.1-5 5.1H7.6c-1.8 0-3.4-.9-4.3-2.4L1.8 9.2a1 1 0 0 1 1.6-1.2l1.4 1.5V3.2a.9.9 0 0 1 1.8 0v3.6h.7V2.4a.9.9 0 0 1 .9-.9Z"/></svg>';
    pracBtn.addEventListener('click', () => {
      tr.practice = !tr.practice;
      pracBtn.classList.toggle('on', tr.practice);
      persistCurrentPrefs();
    });

    // Visibility toggle
    const visBtn = document.createElement('button');
    visBtn.type = 'button';
    visBtn.className = `track-btn${tr.visible ? ' on' : ''}`;
    visBtn.title = 'Toggle visibility';
    visBtn.innerHTML = '<svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" fill-rule="evenodd" clip-rule="evenodd" aria-hidden="true"><path d="M8 3C4.3 3 1.4 5.3.5 8c.9 2.7 3.8 5 7.5 5s6.6-2.3 7.5-5C14.6 5.3 11.7 3 8 3Zm0 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm0-1.6a1.4 1.4 0 1 0 0-2.8 1.4 1.4 0 0 0 0 2.8Z"/></svg>';
    visBtn.addEventListener('click', () => {
      tr.visible = !tr.visible;
      visBtn.classList.toggle('on', tr.visible);
      persistCurrentPrefs();
    });

    // Mute toggle
    const muteBtn = document.createElement('button');
    muteBtn.type = 'button';
    muteBtn.className = `track-btn${tr.muted ? ' muted' : ''}`;
    muteBtn.title = 'Toggle mute';
    muteBtn.innerHTML = '<svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M8.5 2.4a.6.6 0 0 0-1-.45L4.4 4.8H2.2A1.2 1.2 0 0 0 1 6v4a1.2 1.2 0 0 0 1.2 1.2h2.2l3.1 2.85a.6.6 0 0 0 1-.45V2.4Z"/><path d="M11.2 5.7a.85.85 0 0 1 1.2 0L13.5 6.8l1.1-1.1a.85.85 0 1 1 1.2 1.2L14.7 8l1.1 1.1a.85.85 0 1 1-1.2 1.2l-1.1-1.1-1.1 1.1a.85.85 0 0 1-1.2-1.2L12.3 8l-1.1-1.1a.85.85 0 0 1 0-1.2Z"/></svg>';
    muteBtn.addEventListener('click', () => {
      tr.muted = !tr.muted;
      muteBtn.classList.toggle('muted', tr.muted);
      persistCurrentPrefs();
    });

    topLine.append(chip, name, pracBtn, visBtn, muteBtn);

    const bottomLine = document.createElement('div');
    bottomLine.className = 'track-bottom';

    // Per-track voice custom dropdown
    const trVoiceDD = createAeroDropdown({
      options: Object.entries(VOICE_PRESETS).map(([vid, vp]) => ({ value: vid, label: vp.label })),
      value: tr.voice || 'piano',
      ariaLabel: `Voice for ${tr.name}`,
      minWidth: '116px',
      onChange: (val) => {
        tr.voice = val;
        if (state.overallVoice !== 'track') {
          state.overallVoice = 'track';
          overallDD.setValue('track');
        }
        persistCurrentPrefs();
      }
    });

    // Volume knob
    const volKnob = createKnob({
      min: 0,
      max: 100,
      step: 1,
      value: Math.round(tr.volume * 100),
      label: 'Vol',
      ariaLabel: `Volume for ${tr.name}`,
      formatTooltip: (v) => `${Math.round(v)}%`,
      onInput: (v) => {
        tr.volume = v / 100;
        persistCurrentPrefs();
      }
    });

    // Pan knob (double-click to center)
    const panKnob = createKnob({
      min: -100,
      max: 100,
      step: 5,
      value: Math.round((tr.pan || 0) * 100),
      bipolar: true,
      ariaLabel: `Stereo pan for ${tr.name}`,
      title: 'Stereo pan (double-click to center)',
      formatValue: (v) => formatPan(v / 100),
      onInput: (v) => {
        tr.pan = v / 100;
        persistCurrentPrefs();
      },
      onDblClick: () => {
        tr.pan = 0;
        panKnob.setValue(0);
        persistCurrentPrefs();
      }
    });

    const trKnobs = document.createElement('div');
    trKnobs.className = 'knob-row';
    trKnobs.append(volKnob.el, panKnob.el);

    bottomLine.append(trVoiceDD.el, trKnobs);
    row.append(topLine, bottomLine);
    tracksPane.appendChild(row);
  }

  trackPanelBody.append(visualsPane, audioPane, tracksPane);
  setActiveSettingsTab(activeSettingsTab);
}

function positionPanelNearButton(panel, btn) {
  const r = btn.getBoundingClientRect();
  panel.style.top = `${r.bottom + 6}px`;
  const pw = panel.offsetWidth || 200;
  const left = Math.max(8, Math.min(window.innerWidth - pw - 8, r.right - pw));
  panel.style.left = `${left}px`;
}

function closeFloatingPanels() {
  closeAeroMenu();
  zoomPanel.classList.add('hidden');
  if (trackPanel.open) trackPanel.close();
  btnZoom.classList.remove('active');
  btnTracks.classList.remove('active');
}

btnBack.addEventListener('click', () => {
  pausePlayback();
  closeFloatingPanels();
  clearLastOpened();
  songTitleOverlay.classList.add('hidden');
  state.song = null;
  playerScreen.classList.add('hidden');
  startScreen.classList.remove('hidden');
  refreshRecentList();
});

btnHelp.addEventListener('click', () => {
  closeFloatingPanels();
  helpDialog.showModal();
});

helpClose.addEventListener('click', () => helpDialog.close());

// Fallback light-dismiss for browsers without <dialog closedby="any">
if (!('closedBy' in HTMLDialogElement.prototype)) {
  const isOutsideDialog = (e, dialog) => {
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  for (const dialog of document.querySelectorAll('dialog[closedby="any"]')) {
    let pressedOutside = false;
    dialog.addEventListener('pointerdown', (e) => {
      pressedOutside = isOutsideDialog(e, dialog);
    });
    dialog.addEventListener('pointerup', (e) => {
      if (pressedOutside && isOutsideDialog(e, dialog)) dialog.close();
      pressedOutside = false;
    });
  }
}

btnPlay.addEventListener('click', togglePlayback);
btnPrev.addEventListener('click', () => {
  if (!state.song) return;
  let target = 0;
  for (let i = state.markers.length - 1; i >= 0; i--) {
    if (state.markers[i] < state.songTime - 0.5) {
      target = state.markers[i];
      break;
    }
  }
  seekTo(target);
});
btnNext.addEventListener('click', () => {
  if (!state.song) return;
  for (let i = 0; i < state.markers.length; i++) {
    if (state.markers[i] > state.songTime + 0.1) {
      seekTo(state.markers[i]);
      return;
    }
  }
});
btnTempoDown.addEventListener('click', () => setTempoScale(state.tempoScale - 0.05));
btnTempoUp.addEventListener('click', () => setTempoScale(state.tempoScale + 0.05));

let bpmWheelAngle = 0;
let bpmWheelFloat = 120;
let tapTimes = [];

function syncBpmWheel() {
  const bpm = getCurrentTempoBpm();
  const base = getBaseTempoBpm();
  bpmWheelVal.textContent = String(bpm);
  bpmPctHint.textContent = `${Math.round(state.tempoScale * 100)}%`;
  bpmJog.setAttribute('aria-valuemin', String(Math.max(10, Math.round(base * 0.25))));
  bpmJog.setAttribute('aria-valuemax', String(Math.round(base * 4.0)));
  bpmJog.setAttribute('aria-valuenow', String(bpm));
  bpmJogRing.style.transform = `rotate(${bpmWheelAngle.toFixed(1)}deg)`;
}

function applyBpmValue(targetBpm) {
  const base = getBaseTempoBpm();
  if (base <= 0) return;
  const minBpm = base * 0.25;
  const maxBpm = base * 4.0;
  bpmWheelFloat = Math.max(minBpm, Math.min(maxBpm, targetBpm));
  setTempoScale(bpmWheelFloat / base);
  syncBpmWheel();
}

btnTempoEdit.addEventListener('click', () => {
  if (!state.song) return;
  closeFloatingPanels();
  bpmWheelFloat = getCurrentTempoBpm();
  tapTimes = [];
  syncBpmWheel();
  bpmDialog.showModal();
});

bpmClose.addEventListener('click', () => bpmDialog.close());

bpmDec1.addEventListener('click', () => {
  bpmWheelAngle -= 6;
  applyBpmValue(getCurrentTempoBpm() - 1);
});
bpmDec10.addEventListener('click', () => {
  bpmWheelAngle -= 60;
  applyBpmValue(getCurrentTempoBpm() - 10);
});
bpmInc1.addEventListener('click', () => {
  bpmWheelAngle += 6;
  applyBpmValue(getCurrentTempoBpm() + 1);
});
bpmInc10.addEventListener('click', () => {
  bpmWheelAngle += 60;
  applyBpmValue(getCurrentTempoBpm() + 10);
});

bpmReset.addEventListener('click', () => {
  setTempoScale(1.0);
  bpmWheelFloat = getCurrentTempoBpm();
  bpmWheelAngle = 0;
  syncBpmWheel();
});

bpmTap.addEventListener('click', () => {
  const now = performance.now();
  if (tapTimes.length > 0 && now - tapTimes[tapTimes.length - 1] > 2000) {
    tapTimes = [];
  }
  tapTimes.push(now);
  if (tapTimes.length > 5) tapTimes.shift();
  if (tapTimes.length >= 2) {
    let sum = 0;
    for (let i = 1; i < tapTimes.length; i++) sum += tapTimes[i] - tapTimes[i - 1];
    const avgMs = sum / (tapTimes.length - 1);
    if (avgMs > 0) {
      const tapBpm = 60000 / avgMs;
      bpmWheelAngle += (tapBpm - bpmWheelFloat) * 6;
      applyBpmValue(tapBpm);
    }
  }
});

let jogDragging = false;
let jogPrevRad = 0;

bpmJog.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  bpmJog.focus();
  bpmJog.setPointerCapture(e.pointerId);
  const r = bpmJog.getBoundingClientRect();
  jogPrevRad = Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2));
  jogDragging = true;
});

bpmJog.addEventListener('pointermove', (e) => {
  if (!jogDragging) return;
  const r = bpmJog.getBoundingClientRect();
  const rad = Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2));
  const dRad = Math.atan2(Math.sin(rad - jogPrevRad), Math.cos(rad - jogPrevRad));
  jogPrevRad = rad;
  const dDeg = dRad * (180 / Math.PI);
  bpmWheelAngle += dDeg;
  applyBpmValue(bpmWheelFloat + (dDeg / 360) * 60);
});

const stopJogDrag = () => { jogDragging = false; };
bpmJog.addEventListener('pointerup', stopJogDrag);
bpmJog.addEventListener('pointercancel', stopJogDrag);

bpmJog.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowUp' || e.key === 'ArrowRight') {
    e.preventDefault();
    const step = e.shiftKey ? 10 : 1;
    bpmWheelAngle += step * 6;
    applyBpmValue(getCurrentTempoBpm() + step);
  } else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') {
    e.preventDefault();
    const step = e.shiftKey ? 10 : 1;
    bpmWheelAngle -= step * 6;
    applyBpmValue(getCurrentTempoBpm() - step);
  }
});
btnMetro.addEventListener('click', toggleMetronome);
btnFullscreen.addEventListener('click', toggleFullscreen);

btnZoom.addEventListener('click', (e) => {
  e.stopPropagation();
  const wasOpen = !zoomPanel.classList.contains('hidden');
  closeFloatingPanels();
  if (!wasOpen) {
    zoomPanel.classList.remove('hidden');
    btnZoom.classList.add('active');
    positionPanelNearButton(zoomPanel, btnZoom);
  }
});

zoomSlider.addEventListener('input', () => {
  setZoom(Number(zoomSlider.value) / 100);
});

btnTracks.addEventListener('click', (e) => {
  e.stopPropagation();
  const wasOpen = trackPanel.open;
  closeFloatingPanels();
  if (!wasOpen) {
    buildTrackPanel();
    trackPanel.showModal();
    trackPanelBody.scrollTop = 0;
    btnTracks.classList.add('active');
  }
});

trackClose.addEventListener('click', () => trackPanel.close());

trackPanel.addEventListener('cancel', (e) => {
  if (activeAeroMenu) {
    e.preventDefault();
    closeAeroMenu();
  }
});

trackPanel.addEventListener('close', () => {
  closeAeroMenu();
  hideKnobTip();
  btnTracks.classList.remove('active');
});

trackPanel.addEventListener('pointerdown', (e) => {
  if (activeAeroMenu && !activeAeroMenu.contains(e.target)) {
    closeAeroMenu();
  }
});

btnMarker.addEventListener('click', () => {
  if (!state.song) return;
  const t = state.songTime;
  if (!state.markers.some(m => Math.abs(m - t) < 0.15)) {
    state.markers.push(t);
    state.markers.sort((a, b) => a - b);
  }
});

btnPractice.addEventListener('click', () => {
  state.practiceMode = !state.practiceMode;
  btnPractice.classList.toggle('active', state.practiceMode);
  if (state.practiceMode) {
    initWebMidi();
    resetSchedIndices(state.songTime);
  } else {
    state.practiceWaiting = false;
  }
});

document.addEventListener('pointerdown', (e) => {
  if (activeAeroMenu && activeAeroMenu.contains(e.target)) return;
  closeAeroMenu();
  if (!zoomPanel.classList.contains('hidden') && !zoomPanel.contains(e.target) && e.target !== btnZoom) {
    zoomPanel.classList.add('hidden');
    btnZoom.classList.remove('active');
  }
});

