'use strict';

// === DEMO PIECE (BWV 846, 16 bars) ===
function buildBwv846MidiBytes() {
  // 16 bars of Bach's Prelude in C major (BWV 846), 66 BPM, 4/4, C major
  const chords = [
    [60, 64, 67, 72, 76], // 1: C
    [60, 62, 69, 74, 77], // 2: Dm7/C
    [59, 62, 67, 74, 77], // 3: G7/B
    [60, 64, 67, 72, 76], // 4: C
    [60, 64, 69, 76, 81], // 5: Am/C
    [60, 62, 66, 69, 74], // 6: D7/C
    [59, 62, 67, 74, 79], // 7: G/B
    [59, 60, 64, 67, 72], // 8: Cmaj7/B
    [57, 60, 64, 67, 72], // 9: Am7
    [50, 57, 62, 66, 72], // 10: D7
    [55, 59, 62, 67, 71], // 11: G
    [55, 58, 64, 67, 73], // 12: C#dim7/G
    [53, 57, 62, 69, 74], // 13: Dm/F
    [53, 56, 62, 65, 71], // 14: Bdim7/F
    [52, 55, 60, 67, 72], // 15: C/E
    [52, 53, 57, 60, 65]  // 16: Fmaj7/E
  ];

  const ppqn = 480;
  const sixteenth = ppqn / 4; // 120 ticks
  const halfBar = ppqn * 2;   // 960 ticks

  function pushVLQ(arr, val) {
    const buf = [val & 0x7F];
    let v = val >>> 7;
    while (v > 0) {
      buf.unshift((v & 0x7F) | 0x80);
      v >>>= 7;
    }
    for (const b of buf) arr.push(b);
  }

  function encodeTrack(events) {
    events.sort((a, b) => a.tick - b.tick || a.order - b.order);
    const body = [];
    let prevTick = 0;
    for (const ev of events) {
      pushVLQ(body, Math.max(0, ev.tick - prevTick));
      prevTick = ev.tick;
      for (const b of ev.bytes) body.push(b);
    }
    // End of track
    pushVLQ(body, 0);
    body.push(0xFF, 0x2F, 0x00);

    const hdr = [
      0x4D, 0x54, 0x72, 0x6B,
      (body.length >>> 24) & 0xFF,
      (body.length >>> 16) & 0xFF,
      (body.length >>> 8) & 0xFF,
      body.length & 0xFF
    ];
    return hdr.concat(body);
  }

  // Track 0: Bass held notes (left hand) + tempo/time/key meta
  const usPerBeat = Math.round(60e6 / 66); // 66 BPM
  const t0 = [
    { tick: 0, order: 0, bytes: [0xFF, 0x51, 0x03, (usPerBeat >> 16) & 0xFF, (usPerBeat >> 8) & 0xFF, usPerBeat & 0xFF] },
    { tick: 0, order: 1, bytes: [0xFF, 0x58, 0x04, 0x04, 0x02, 0x18, 0x08] },
    { tick: 0, order: 2, bytes: [0xFF, 0x59, 0x02, 0x00, 0x00] },
    { tick: 0, order: 3, bytes: [0xFF, 0x03, 0x09, ...'Left Hand'.split('').map(c => c.charCodeAt(0))] }
  ];

  // Track 1: Arpeggio (right hand)
  const t1 = [
    { tick: 0, order: 0, bytes: [0xFF, 0x03, 0x0A, ...'Right Hand'.split('').map(c => c.charCodeAt(0))] }
  ];

  chords.forEach((chord, barIdx) => {
    const barTick = barIdx * ppqn * 4;
    for (let half = 0; half < 2; half++) {
      const base = barTick + half * halfBar;
      // Bass note 1 held for full half-bar
      t0.push({ tick: base, order: 10, bytes: [0x90, chord[0], 72] });
      t0.push({ tick: base + halfBar - 10, order: 5, bytes: [0x80, chord[0], 0] });
      // Bass note 2 starts 1 sixteenth later, held for 7 sixteenths
      t0.push({ tick: base + sixteenth, order: 10, bytes: [0x90, chord[1], 68] });
      t0.push({ tick: base + halfBar - 10, order: 5, bytes: [0x80, chord[1], 0] });

      // Top 3 notes arpeggiated: 2, 3, 4, 2, 3, 4
      const pattern = [2, 3, 4, 2, 3, 4];
      pattern.forEach((idx, step) => {
        const st = base + (step + 2) * sixteenth;
        const en = st + sixteenth - 10;
        t1.push({ tick: st, order: 10, bytes: [0x91, chord[idx], 76 + (step === 2 || step === 5 ? 6 : 0)] });
        t1.push({ tick: en, order: 5, bytes: [0x81, chord[idx], 0] });
      });
    }
  });

  const trk0Bytes = encodeTrack(t0);
  const trk1Bytes = encodeTrack(t1);
  const mthd = [
    0x4D, 0x54, 0x68, 0x64,
    0x00, 0x00, 0x00, 0x06,
    0x00, 0x01,
    0x00, 0x02,
    (ppqn >> 8) & 0xFF, ppqn & 0xFF
  ];
  return new Uint8Array(mthd.concat(trk0Bytes, trk1Bytes));
}

