'use strict';

// === MIDI PARSER ===
const SHARP_MAJOR = ['C', 'G', 'D', 'A', 'E', 'B', 'F#', 'C#'];
const FLAT_MAJOR  = ['C', 'F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb', 'Cb'];
const SHARP_MINOR = ['A', 'E', 'B', 'F#', 'C#', 'G#', 'D#', 'A#'];
const FLAT_MINOR  = ['A', 'D', 'G', 'C', 'F', 'Bb', 'Eb', 'Ab'];

function formatKeySig(sf, mi) {
  // sf is signed int8 (-7..7), mi is 0 (major) or 1 (minor)
  const signedSf = sf > 127 ? sf - 256 : sf;
  if (signedSf < -7 || signedSf > 7) return '';
  if (mi === 1) {
    const root = signedSf >= 0 ? SHARP_MINOR[signedSf] : FLAT_MINOR[-signedSf];
    return `${root} minor`;
  }
  const root = signedSf >= 0 ? SHARP_MAJOR[signedSf] : FLAT_MAJOR[-signedSf];
  return `${root} major`;
}

function parseMidi(bytes) {
  const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const len = data.length;
  let pos = 0;

  function readU32() {
    if (pos + 4 > len) throw new Error('Unexpected end of MIDI file.');
    const v = ((data[pos] << 24) | (data[pos + 1] << 16) | (data[pos + 2] << 8) | data[pos + 3]) >>> 0;
    pos += 4;
    return v;
  }

  function readU16() {
    if (pos + 2 > len) throw new Error('Unexpected end of MIDI file.');
    const v = (data[pos] << 8) | data[pos + 1];
    pos += 2;
    return v;
  }

  function readStr(n) {
    if (pos + n > len) throw new Error('Unexpected end of MIDI file.');
    let s = '';
    for (let i = 0; i < n; i++) s += String.fromCharCode(data[pos + i]);
    pos += n;
    return s;
  }

  function readVLQ(end) {
    let val = 0;
    let count = 0;
    while (pos < end) {
      const b = data[pos++];
      val = (val << 7) | (b & 0x7F);
      count++;
      if ((b & 0x80) === 0) return val;
      if (count > 4) throw new Error('Malformed variable-length quantity.');
    }
    throw new Error('Truncated variable-length quantity.');
  }

  if (len < 14 || readStr(4) !== 'MThd') {
    throw new Error('Invalid MIDI header (missing MThd).');
  }
  const headerLen = readU32();
  if (headerLen < 6) throw new Error('Invalid MIDI header length.');
  const format = readU16();
  if (format > 2) throw new Error(`Unsupported MIDI format ${format}.`);
  const numTracks = readU16();
  const division = readU16();
  if (division & 0x8000) {
    throw new Error('SMPTE timecode MIDI files are not supported.');
  }
  const ppqn = division || 480;
  pos = 8 + headerLen;

  const tempoEvents = [];
  const timeSigEvents = [];
  let keySignature = '';
  const rawTracks = [];

  for (let t = 0; t < numTracks; t++) {
    if (pos + 8 > len) break;
    const chunkId = readStr(4);
    const chunkLen = readU32();
    const chunkEnd = Math.min(len, pos + chunkLen);
    if (chunkId !== 'MTrk') {
      pos = chunkEnd;
      continue;
    }

    let tick = 0;
    let runningStatus = 0;
    let trackName = '';
    let program = 0;
    const openNotes = new Map(); // key: (ch << 8) | pitch -> stack of { startTick, velocity, channel }
    const notes = [];
    const sustainEvents = [];

    while (pos < chunkEnd) {
      const delta = readVLQ(chunkEnd);
      tick += delta;
      if (pos >= chunkEnd) break;

      let status = data[pos];
      if (status < 0x80) {
        if (runningStatus === 0) throw new Error('Invalid running status.');
        status = runningStatus;
      } else {
        pos++;
        if (status < 0xF0) runningStatus = status;
      }

      if (status === 0xFF) {
        if (pos >= chunkEnd) break;
        const metaType = data[pos++];
        const metaLen = readVLQ(chunkEnd);
        const metaStart = pos;
        const metaEnd = Math.min(chunkEnd, pos + metaLen);

        if (metaType === 0x51 && metaLen >= 3) {
          const usPerBeat = (data[metaStart] << 16) | (data[metaStart + 1] << 8) | data[metaStart + 2];
          if (usPerBeat > 0) tempoEvents.push({ tick, usPerBeat });
        } else if (metaType === 0x58 && metaLen >= 2) {
          const num = data[metaStart];
          const den = 1 << data[metaStart + 1];
          if (num > 0 && den > 0) timeSigEvents.push({ tick, num, den });
        } else if (metaType === 0x59 && metaLen >= 2 && !keySignature) {
          keySignature = formatKeySig(data[metaStart], data[metaStart + 1]);
        } else if (metaType === 0x03 && !trackName) {
          let s = '';
          for (let i = metaStart; i < metaEnd; i++) {
            const c = data[i];
            if (c >= 32 && c < 127) s += String.fromCharCode(c);
          }
          trackName = s.trim();
        } else if (metaType === 0x2F) {
          pos = chunkEnd;
          break;
        }
        pos = metaEnd;
      } else if (status === 0xF0 || status === 0xF7) {
        const syxLen = readVLQ(chunkEnd);
        pos = Math.min(chunkEnd, pos + syxLen);
      } else {
        const type = status & 0xF0;
        const ch = status & 0x0F;
        const d1 = pos < chunkEnd ? data[pos++] : 0;
        let d2 = 0;
        if (type !== 0xC0 && type !== 0xD0) {
          d2 = pos < chunkEnd ? data[pos++] : 0;
        }

        // Ignore channel 10 (percussion, 0-indexed 9)
        if (ch === 9) continue;

        if (type === 0x90 && d2 > 0) {
          const key = (ch << 8) | d1;
          let list = openNotes.get(key);
          if (!list) {
            list = [];
            openNotes.set(key, list);
          }
          list.push({ startTick: tick, velocity: d2, channel: ch });
        } else if (type === 0x80 || (type === 0x90 && d2 === 0)) {
          const key = (ch << 8) | d1;
          const list = openNotes.get(key);
          if (list && list.length > 0) {
            const n = list.shift();
            notes.push({
              pitch: d1,
              velocity: n.velocity / 127,
              channel: n.channel,
              startTick: n.startTick,
              endTick: Math.max(n.startTick + 1, tick)
            });
          }
        } else if (type === 0xB0 && d1 === 64) {
          sustainEvents.push({ tick, channel: ch, down: d2 >= 64 });
        } else if (type === 0xC0) {
          program = d1;
        }
      }
    }

    // Close any dangling notes at track end
    for (const [key, list] of openNotes.entries()) {
      const pitch = key & 0xFF;
      for (const n of list) {
        notes.push({
          pitch,
          velocity: n.velocity / 127,
          channel: n.channel,
          startTick: n.startTick,
          endTick: Math.max(n.startTick + ppqn / 2, tick)
        });
      }
    }

    if (notes.length > 0) {
      rawTracks.push({
        name: trackName || `Track ${rawTracks.length + 1}`,
        program,
        notes,
        sustainEvents
      });
    }
    pos = chunkEnd;
  }

  if (rawTracks.length === 0) {
    throw new Error('No playable notes found in this MIDI file.');
  }

  // Build tempo map sorted by tick
  tempoEvents.sort((a, b) => a.tick - b.tick);
  const tempoMap = [];
  if (tempoEvents.length === 0 || tempoEvents[0].tick > 0) {
    tempoMap.push({ tick: 0, usPerBeat: 500000, sec: 0 });
  }
  for (const ev of tempoEvents) {
    if (tempoMap.length > 0 && tempoMap[tempoMap.length - 1].tick === ev.tick) {
      tempoMap[tempoMap.length - 1].usPerBeat = ev.usPerBeat;
    } else {
      const prev = tempoMap[tempoMap.length - 1];
      const sec = prev
        ? prev.sec + ((ev.tick - prev.tick) / ppqn) * (prev.usPerBeat / 1e6)
        : 0;
      tempoMap.push({ tick: ev.tick, usPerBeat: ev.usPerBeat, sec });
    }
  }

  function tickToSec(targetTick) {
    let lo = 0;
    let hi = tempoMap.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (tempoMap[mid].tick <= targetTick) lo = mid;
      else hi = mid - 1;
    }
    const seg = tempoMap[lo];
    return seg.sec + ((targetTick - seg.tick) / ppqn) * (seg.usPerBeat / 1e6);
  }

  // Time signature map
  timeSigEvents.sort((a, b) => a.tick - b.tick);
  const timeSigs = [];
  if (timeSigEvents.length === 0 || timeSigEvents[0].tick > 0) {
    timeSigs.push({ tick: 0, num: 4, den: 4 });
  }
  for (const ts of timeSigEvents) {
    if (timeSigs.length > 0 && timeSigs[timeSigs.length - 1].tick === ts.tick) {
      timeSigs[timeSigs.length - 1] = ts;
    } else {
      timeSigs.push(ts);
    }
  }

  // Convert notes & sustain to seconds
  let minPitch = 127;
  let maxPitch = 0;
  let maxEnd = 0;
  let maxDuration = 0;
  let maxTick = 0;
  const allNotes = [];
  const allSustain = [];

  const tracks = rawTracks.map((rt, idx) => {
    const color = TRACK_PALETTE[idx % TRACK_PALETTE.length];
    for (const n of rt.notes) {
      const start = tickToSec(n.startTick);
      const end = tickToSec(n.endTick);
      const dur = Math.max(0.02, end - start);
      if (n.pitch < minPitch) minPitch = n.pitch;
      if (n.pitch > maxPitch) maxPitch = n.pitch;
      if (start + dur > maxEnd) maxEnd = start + dur;
      if (dur > maxDuration) maxDuration = dur;
      if (n.endTick > maxTick) maxTick = n.endTick;
      allNotes.push({
        pitch: n.pitch,
        velocity: n.velocity,
        channel: n.channel,
        trackIdx: idx,
        start,
        end: start + dur,
        dur
      });
    }
    for (const s of rt.sustainEvents) {
      allSustain.push({
        time: tickToSec(s.tick),
        trackIdx: idx,
        channel: s.channel,
        down: s.down
      });
    }
    const voice = programToVoice(rt.program);
    const isBass = voice === 'bass' || /bass/i.test(rt.name);
    let pan = 0;
    if (rawTracks.length === 2) {
      pan = idx === 0 ? -0.38 : 0.38;
    } else if (rawTracks.length > 2 && !isBass) {
      const spread = [-0.72, 0.72, -0.45, 0.45, -0.85, 0.85, -0.25, 0.25];
      pan = spread[idx % spread.length];
    }
    return {
      idx,
      name: rt.name,
      program: rt.program,
      voice,
      color,
      muted: false,
      visible: true,
      practice: idx === 0 && rawTracks.length === 1 ? true : (idx === rawTracks.length - 1 ? true : false),
      volume: 1.0,
      pan
    };
  });

  allNotes.sort((a, b) => a.start - b.start || a.pitch - b.pitch);
  allSustain.sort((a, b) => a.time - b.time);

  // Build measure lines & metronome beats up to maxTick + 1 bar
  const measures = [];
  const beats = [];
  let barNum = 1;
  let curTick = 0;
  let tsIdx = 0;
  const limitTick = maxTick + ppqn * 4;

  while (curTick <= limitTick) {
    while (tsIdx + 1 < timeSigs.length && timeSigs[tsIdx + 1].tick <= curTick) {
      tsIdx++;
    }
    const ts = timeSigs[tsIdx];
    const beatTicks = (ppqn * 4) / ts.den;
    const barTicks = beatTicks * ts.num;
    measures.push({ bar: barNum, time: tickToSec(curTick) });
    for (let b = 0; b < ts.num; b++) {
      const bTick = curTick + b * beatTicks;
      if (bTick > limitTick) break;
      beats.push({ time: tickToSec(bTick), downbeat: b === 0 });
    }
    barNum++;
    curTick += barTicks;
  }

  const initialBpm = Math.round(60e6 / tempoMap[0].usPerBeat);
  const tempoPoints = tempoMap.map(t => ({
    time: t.sec,
    bpm: Math.round(60e6 / t.usPerBeat)
  }));

  return {
    ppqn,
    tracks,
    allNotes,
    allSustain,
    measures,
    beats,
    tempoPoints,
    initialBpm,
    keySignature,
    duration: maxEnd,
    maxDuration,
    minPitch,
    maxPitch
  };
}

