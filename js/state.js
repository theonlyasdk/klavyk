'use strict';

// === APP STATE ===
const synth = new PianoSynth();

const state = {
  song: null,
  fileKey: '',
  playing: false,
  songTime: 0,
  anchorSongTime: 0,
  anchorAudioTime: 0,
  tempoScale: 1.0, // 0.25 .. 4.0
  zoomScale: 1.0,  // 0.4 .. 2.2
  metronome: false,
  practiceMode: false,
  practiceWaiting: false,
  practiceNextIdx: 0,
  markers: [],     // sorted array of seconds
  loopA: null,
  loopB: null,
  schedNoteIdx: 0,
  schedSustainIdx: 0,
  schedBeatIdx: 0,
  schedTimer: null,
  // Keyboard range
  lowMidi: 36,
  highMidi: 95,
  whiteKeys: [],
  keyGeom: new Map(), // midi -> { x, y, w, h, isBlack, whiteIdx }
  // User live input
  userHeldNotes: new Map(), // midi -> { voice, source }
  computerOctave: 4,
  computerHeldKeys: new Map(), // code -> midi
  midiRequested: false,
  midiAccess: null,
  // Visual & audio options
  overallVoice: 'track',
  releaseTime: 0.14,
  pedalMode: 'auto', // 'auto' | 'hold' | 'off'
  reverbEnabled: false,
  reverbMix: 0.30,
  reverbDecay: 2.0,
  delayEnabled: false,
  delayTime: 0.28,
  delayFeedback: 0.35,
  delayMix: 0.25,
  dropEffect: 'wisps',
  showKeyLabels: false,
  scaleRoot: -1, // -1 = All
  scaleType: 'major',
  scaleOnly: false,
  activeAutoNotes: new Set() // track keys currently lit by falling notes for burst trigger
};

// === DOM ELEMENTS ===
const startScreen = document.getElementById('start-screen');
const playerScreen = document.getElementById('player-screen');
const dropZone = document.getElementById('drop-zone');
const fileInput = document.getElementById('file-input');
const folderInput = document.getElementById('folder-input');
const btnImportFiles = document.getElementById('btn-import-files');
const btnImportFolder = document.getElementById('btn-import-folder');
const libraryCount = document.getElementById('library-count');
const librarySearch = document.getElementById('library-search');
const libraryFilter = document.getElementById('library-filter');
const btnClearLibrary = document.getElementById('btn-clear-library');
const startError = document.getElementById('start-error');
const demoBtn = document.getElementById('demo-btn');
const recentSection = document.getElementById('recent-section');
const recentList = document.getElementById('recent-list');

const btnBack = document.getElementById('btn-back');
const btnHelp = document.getElementById('btn-help');
const btnPlay = document.getElementById('btn-play');
const iconPlay = document.getElementById('icon-play');
const iconPause = document.getElementById('icon-pause');
const btnPrev = document.getElementById('btn-prev');
const btnNext = document.getElementById('btn-next');
const btnTempoDown = document.getElementById('btn-tempo-down');
const btnTempoEdit = document.getElementById('btn-tempo-edit');
const btnTempoUp = document.getElementById('btn-tempo-up');
const tempoPctEl = document.getElementById('tempo-pct');
const tempoBpmEl = document.getElementById('tempo-bpm');

const btnMetro = document.getElementById('btn-metro');
const btnZoom = document.getElementById('btn-zoom');
const btnTracks = document.getElementById('btn-tracks');
const btnMarker = document.getElementById('btn-marker');
const btnPractice = document.getElementById('btn-practice');
const btnFullscreen = document.getElementById('btn-fullscreen');

const progressWrap = document.getElementById('progress-wrap');
const progressCanvas = document.getElementById('progress-canvas');
const stageWrap = document.getElementById('stage-wrap');
const notesCanvas = document.getElementById('notes-canvas');
const fxCanvas = document.getElementById('fx-canvas');
const songTitleOverlay = document.getElementById('song-title-overlay');
const keyboardWrap = document.getElementById('keyboard-wrap');
const keyboardCanvas = document.getElementById('keyboard-canvas');

const zoomPanel = document.getElementById('zoom-panel');
const zoomSlider = document.getElementById('zoom-slider');
const zoomVal = document.getElementById('zoom-val');
const trackPanel = document.getElementById('track-panel');
const trackPanelBody = document.getElementById('track-panel-body');
const trackClose = document.getElementById('track-close');
const settingsTabs = document.getElementById('settings-tabs');
const bpmDialog = document.getElementById('bpm-dialog');
const bpmClose = document.getElementById('bpm-close');
const bpmJog = document.getElementById('bpm-jog');
const bpmJogRing = document.getElementById('bpm-jog-ring');
const bpmWheelVal = document.getElementById('bpm-wheel-val');
const bpmPctHint = document.getElementById('bpm-pct-hint');
const bpmDec1 = document.getElementById('bpm-dec-1');
const bpmDec10 = document.getElementById('bpm-dec-10');
const bpmInc1 = document.getElementById('bpm-inc-1');
const bpmInc10 = document.getElementById('bpm-inc-10');
const bpmReset = document.getElementById('bpm-reset');
const bpmTap = document.getElementById('bpm-tap');
const helpDialog = document.getElementById('help-dialog');
const helpClose = document.getElementById('help-close');

// Offscreen static caches
const bgStaticCanvas = document.createElement('canvas');
const kbStaticCanvas = document.createElement('canvas');
let dpr = window.devicePixelRatio || 1;
let stageW = 0, stageH = 0;
let kbW = 0, kbH = 0;
let progW = 0, progH = 0;

