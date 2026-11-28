'use strict';

let titleFadeTimer = null;
let titleHideTimer = null;

function showSongTitleBanner(name) {
  clearTimeout(titleFadeTimer);
  clearTimeout(titleHideTimer);
  songTitleOverlay.textContent = cleanMidiTitle(name);
  songTitleOverlay.classList.remove('hidden', 'fade-out');
  void songTitleOverlay.offsetWidth;
  titleFadeTimer = setTimeout(() => {
    songTitleOverlay.classList.add('fade-out');
    titleHideTimer = setTimeout(() => {
      songTitleOverlay.classList.add('hidden');
    }, 850);
  }, 2000);
}

// === FILE LOADING & START SCREEN ===
function openSongFromBytes(name, bytes, isDemo = false) {
  startError.textContent = '';
  try {
    const song = parseMidi(bytes);
    state.song = song;
    state.fileKey = `${name}:${bytes.byteLength}`;
    state.markers = [];
    state.loopA = null;
    state.loopB = null;
    state.tempoScale = 1.0;
    state.zoomScale = 1.0;

    let resumeTime = 0;
    const prefs = loadSongPrefs(state.fileKey);
    if (prefs) {
      if (typeof prefs.tempoScale === 'number') state.tempoScale = prefs.tempoScale;
      if (typeof prefs.zoomScale === 'number') state.zoomScale = prefs.zoomScale;
      if (typeof prefs.overallVoice === 'string') state.overallVoice = prefs.overallVoice;
      if (typeof prefs.releaseTime === 'number') {
        state.releaseTime = Math.max(0.04, Math.min(1.2, prefs.releaseTime));
        synth.releaseTime = state.releaseTime;
      }
      if (typeof prefs.pedalMode === 'string') {
        state.pedalMode = prefs.pedalMode;
        synth.setPedalMode(state.pedalMode);
      }
      if (typeof prefs.reverbEnabled === 'boolean') state.reverbEnabled = prefs.reverbEnabled;
      if (typeof prefs.reverbMix === 'number') state.reverbMix = prefs.reverbMix;
      if (typeof prefs.reverbDecay === 'number') state.reverbDecay = prefs.reverbDecay;
      if (typeof prefs.delayEnabled === 'boolean') state.delayEnabled = prefs.delayEnabled;
      if (typeof prefs.delayTime === 'number') state.delayTime = prefs.delayTime;
      if (typeof prefs.delayFeedback === 'number') state.delayFeedback = prefs.delayFeedback;
      if (typeof prefs.delayMix === 'number') state.delayMix = prefs.delayMix;
      synth.reverbEnabled = state.reverbEnabled;
      synth.reverbMix = state.reverbMix;
      synth.reverbDecay = state.reverbDecay;
      synth.delayEnabled = state.delayEnabled;
      synth.delayTime = state.delayTime;
      synth.delayFeedback = state.delayFeedback;
      synth.delayMix = state.delayMix;
      synth.updateFxParams(true);
      if (typeof prefs.dropEffect === 'string') state.dropEffect = prefs.dropEffect;
      if (typeof prefs.showKeyLabels === 'boolean') state.showKeyLabels = prefs.showKeyLabels;
      if (typeof prefs.scaleRoot === 'number') state.scaleRoot = prefs.scaleRoot;
      if (typeof prefs.scaleType === 'string') state.scaleType = prefs.scaleType;
      if (typeof prefs.scaleOnly === 'boolean') state.scaleOnly = prefs.scaleOnly;
      if (typeof prefs.songTime === 'number' && prefs.songTime >= 0 && prefs.songTime < song.duration) {
        resumeTime = prefs.songTime;
      }
      if (Array.isArray(prefs.markers)) {
        state.markers = prefs.markers.filter(m => typeof m === 'number' && m >= 0 && m <= song.duration);
      }
      if (typeof prefs.loopA === 'number' && typeof prefs.loopB === 'number') {
        state.loopA = prefs.loopA;
        state.loopB = prefs.loopB;
      }
      if (Array.isArray(prefs.tracks)) {
        prefs.tracks.forEach((pt, idx) => {
          if (song.tracks[idx]) {
            if (pt.color) song.tracks[idx].color = pt.color;
            if (pt.voice && VOICE_PRESETS[pt.voice]) song.tracks[idx].voice = pt.voice;
            if (typeof pt.muted === 'boolean') song.tracks[idx].muted = pt.muted;
            if (typeof pt.visible === 'boolean') song.tracks[idx].visible = pt.visible;
            if (typeof pt.practice === 'boolean') song.tracks[idx].practice = pt.practice;
            if (typeof pt.volume === 'number') song.tracks[idx].volume = pt.volume;
            if (typeof pt.pan === 'number') song.tracks[idx].pan = pt.pan;
          }
        });
      }
    }

    if (!isDemo) {
      saveRecentFile(name, bytes, {
        duration: song.duration,
        trackCount: song.tracks.length,
        touchLastOpened: true
      });
    }
    saveLastOpened({ name, isDemo });

    computeKeyboardRange(song);
    startScreen.classList.add('hidden');
    playerScreen.classList.remove('hidden');
    renderStaticLayers();
    setZoom(state.zoomScale);
    seekTo(resumeTime, false);
    showSongTitleBanner(name);
  } catch (err) {
    startError.textContent = err && err.message ? err.message : 'Unable to parse MIDI file.';
  }
}

let libraryFilterMode = 'all';
let librarySearchQuery = '';
let cachedLibraryItems = [];

function formatDurationShort(sec) {
  if (!sec || !Number.isFinite(sec)) return '';
  const total = Math.round(sec);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function cleanMidiTitle(name) {
  return name.replace(/\.(mid|midi)$/i, '');
}

function renderLibraryList() {
  recentList.innerHTML = '';
  const total = cachedLibraryItems.length;
  libraryCount.textContent = total > 0 ? `${total} ${total === 1 ? 'song' : 'songs'}` : '';
  if (total === 0) {
    recentSection.classList.add('hidden');
    return;
  }
  recentSection.classList.remove('hidden');

  const q = librarySearchQuery.trim().toLowerCase();
  let items = cachedLibraryItems;
  if (libraryFilterMode === 'fav') {
    items = items.filter(i => i.favorite);
  } else if (libraryFilterMode === 'recent') {
    items = items.filter(i => (i.lastOpened || 0) > 0).slice(0, 20);
  }
  if (q) {
    items = items.filter(i => i.name.toLowerCase().includes(q));
  }

  if (items.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'library-empty';
    empty.textContent = q ? 'No matching songs.' : (libraryFilterMode === 'fav' ? 'No favorite songs yet.' : 'No recently played songs.');
    recentList.appendChild(empty);
    return;
  }

  const frag = document.createDocumentFragment();
  for (const item of items) {
    const row = document.createElement('div');
    row.className = 'library-row';

    const starBtn = document.createElement('button');
    starBtn.type = 'button';
    starBtn.className = `library-icon-btn${item.favorite ? ' fav' : ''}`;
    starBtn.title = item.favorite ? 'Remove from favorites' : 'Add to favorites';
    starBtn.ariaLabel = starBtn.title;
    starBtn.textContent = item.favorite ? '★' : '☆';
    starBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      item.favorite = !item.favorite;
      await setLibraryFavorite(item.name, item.favorite);
      renderLibraryList();
    });

    const mainBtn = document.createElement('button');
    mainBtn.type = 'button';
    mainBtn.className = 'library-row-main';
    const titleSpan = document.createElement('span');
    titleSpan.className = 'library-row-title';
    titleSpan.textContent = cleanMidiTitle(item.name);

    const metaParts = [];
    if (item.duration) metaParts.push(formatDurationShort(item.duration));
    if (item.trackCount) metaParts.push(`${item.trackCount}t`);
    const metaSpan = document.createElement('span');
    metaSpan.className = 'library-row-meta';
    metaSpan.textContent = metaParts.join(' · ');

    mainBtn.append(titleSpan, metaSpan);
    mainBtn.addEventListener('click', () => {
      openSongFromBytes(item.name, new Uint8Array(item.bytes));
    });

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'library-icon-btn';
    delBtn.title = 'Remove from library';
    delBtn.ariaLabel = `Remove ${cleanMidiTitle(item.name)}`;
    delBtn.textContent = '×';
    delBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      await deleteLibraryFile(item.name);
      cachedLibraryItems = cachedLibraryItems.filter(x => x.name !== item.name);
      renderLibraryList();
    });

    row.append(starBtn, mainBtn, delBtn);
    frag.appendChild(row);
  }
  recentList.appendChild(frag);
}

async function refreshRecentList() {
  cachedLibraryItems = await loadRecentFiles();
  renderLibraryList();
}

async function importMidiFiles(files) {
  const list = Array.from(files || []).filter(f => /\.(mid|midi)$/i.test(f.name));
  if (list.length === 0) {
    startError.textContent = 'No .mid or .midi files found.';
    return;
  }
  startError.style.color = '';
  startError.textContent = '';

  if (list.length === 1) {
    const file = list[0];
    const buf = await file.arrayBuffer();
    openSongFromBytes(file.name, new Uint8Array(buf));
    return;
  }

  let imported = 0;
  let failed = 0;
  for (const file of list) {
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const song = parseMidi(bytes);
      await saveRecentFile(file.name, bytes, {
        duration: song.duration,
        trackCount: song.tracks.length,
        touchLastOpened: false
      });
      imported++;
    } catch (_) {
      failed++;
    }
  }
  await refreshRecentList();
  startError.style.color = imported > 0 ? '#22D3EE' : '#F26A6A';
  startError.textContent = failed > 0
    ? `Imported ${imported} MIDI files (${failed} skipped).`
    : `Imported ${imported} MIDI files.`;
}

async function collectDroppedFiles(dataTransfer) {
  const out = [];
  const items = dataTransfer?.items;
  if (items && items.length && items[0].webkitGetAsEntry) {
    const readEntry = (entry) => new Promise((resolve) => {
      if (entry.isFile) {
        entry.file((f) => { out.push(f); resolve(); }, () => resolve());
      } else if (entry.isDirectory) {
        const reader = entry.createReader();
        const readAll = () => {
          reader.readEntries(async (entries) => {
            if (!entries.length) { resolve(); return; }
            for (const sub of entries) await readEntry(sub);
            readAll();
          }, () => resolve());
        };
        readAll();
      } else {
        resolve();
      }
    });
    for (const item of items) {
      const entry = item.webkitGetAsEntry();
      if (entry) await readEntry(entry);
    }
    return out;
  }
  return Array.from(dataTransfer?.files || []);
}

btnImportFiles.addEventListener('click', (e) => {
  e.stopPropagation();
  fileInput.click();
});
btnImportFolder.addEventListener('click', (e) => {
  e.stopPropagation();
  folderInput.click();
});
dropZone.addEventListener('click', () => fileInput.click());
dropZone.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    fileInput.click();
  }
});
fileInput.addEventListener('change', () => {
  if (fileInput.files && fileInput.files.length) {
    importMidiFiles(fileInput.files);
    fileInput.value = '';
  }
});
folderInput.addEventListener('change', () => {
  if (folderInput.files && folderInput.files.length) {
    importMidiFiles(folderInput.files);
    folderInput.value = '';
  }
});

dropZone.addEventListener('dragover', (e) => {
  e.preventDefault();
  dropZone.classList.add('drag-over');
});
dropZone.addEventListener('dragleave', () => dropZone.classList.remove('drag-over'));
dropZone.addEventListener('drop', async (e) => {
  e.preventDefault();
  dropZone.classList.remove('drag-over');
  const files = await collectDroppedFiles(e.dataTransfer);
  if (files.length) importMidiFiles(files);
});

librarySearch.addEventListener('input', () => {
  librarySearchQuery = librarySearch.value;
  renderLibraryList();
});

libraryFilter.addEventListener('pointerdown', (e) => {
  const btn = e.target.closest('.catalina-tab');
  if (!btn) return;
  if (e.button !== 0 && e.pointerType === 'mouse') return;
  e.preventDefault();
  libraryFilterMode = btn.dataset.filter;
  for (const t of libraryFilter.querySelectorAll('.catalina-tab')) {
    const on = t === btn;
    t.classList.toggle('active', on);
    t.setAttribute('aria-selected', on ? 'true' : 'false');
  }
  renderLibraryList();
});

let clearConfirmTimer = null;
btnClearLibrary.addEventListener('click', async () => {
  if (!btnClearLibrary.classList.contains('confirm')) {
    btnClearLibrary.classList.add('confirm');
    btnClearLibrary.textContent = 'Confirm?';
    clearConfirmTimer = setTimeout(() => {
      btnClearLibrary.classList.remove('confirm');
      btnClearLibrary.textContent = 'Clear';
    }, 3000);
    return;
  }
  clearTimeout(clearConfirmTimer);
  btnClearLibrary.classList.remove('confirm');
  btnClearLibrary.textContent = 'Clear';
  await clearLibraryFiles();
  cachedLibraryItems = [];
  renderLibraryList();
});

demoBtn.addEventListener('click', () => {
  const bytes = buildBwv846MidiBytes();
  openSongFromBytes('Bach - Prelude in C major (BWV 846).mid', bytes, true);
});

window.addEventListener('resize', () => {
  if (state.song && !playerScreen.classList.contains('hidden')) {
    renderStaticLayers();
  }
});

setInterval(() => {
  if (state.song && state.playing) persistCurrentPrefs();
}, 2000);
window.addEventListener('beforeunload', persistCurrentPrefs);

async function restoreLastOpened() {
  await refreshRecentList();
  const last = loadLastOpened();
  if (!last || !last.name) return;
  if (last.isDemo) {
    const bytes = buildBwv846MidiBytes();
    openSongFromBytes(last.name, bytes, true);
    return;
  }
  const items = await loadRecentFiles();
  const match = items.find(i => i.name === last.name);
  if (match && match.bytes) {
    openSongFromBytes(match.name, new Uint8Array(match.bytes), false);
  }
}

restoreLastOpened();
requestAnimationFrame(renderFrame);

