'use strict';

// === SCHEDULER & PRACTICE ===
function getBaseTempoBpm() {
  if (!state.song) return 120;
  const pts = state.song.tempoPoints;
  let bpm = pts[0].bpm;
  for (let i = 1; i < pts.length; i++) {
    if (pts[i].time <= state.songTime) bpm = pts[i].bpm;
    else break;
  }
  return bpm;
}

function getCurrentTempoBpm() {
  return Math.round(getBaseTempoBpm() * state.tempoScale);
}

function updateTempoDisplay() {
  tempoPctEl.textContent = `${Math.round(state.tempoScale * 100)}%`;
  tempoBpmEl.textContent = `${getCurrentTempoBpm()} BPM`;
}

function resetSchedIndices(time) {
  const song = state.song;
  if (!song) return;
  state.schedNoteIdx = lowerBoundNotes(song.allNotes, time);
  state.schedSustainIdx = 0;
  while (state.schedSustainIdx < song.allSustain.length && song.allSustain[state.schedSustainIdx].time < time) {
    state.schedSustainIdx++;
  }
  state.schedBeatIdx = 0;
  while (state.schedBeatIdx < song.beats.length && song.beats[state.schedBeatIdx].time < time) {
    state.schedBeatIdx++;
  }
  state.practiceNextIdx = lowerBoundNotes(song.allNotes, time);
  state.practiceWaiting = false;
}

function seekTo(time, keepPlaying = state.playing) {
  if (!state.song) return;
  const clamped = Math.max(0, Math.min(state.song.duration, time));
  synth.stopAll();
  state.songTime = clamped;
  state.anchorSongTime = clamped;
  if (synth.ctx) {
    state.anchorAudioTime = synth.ctx.currentTime;
  }
  state.activeAutoNotes.clear();
  resetSchedIndices(clamped);
  updateTempoDisplay();
  if (!keepPlaying && state.playing) {
    pausePlayback();
  }
}

function startPlayback() {
  if (!state.song) return;
  const ctx = synth.ensureContext();
  if (state.songTime >= state.song.duration) {
    seekTo(0, true);
  }
  state.playing = true;
  state.practiceWaiting = false;
  state.anchorSongTime = state.songTime;
  state.anchorAudioTime = ctx.currentTime;
  resetSchedIndices(state.songTime);
  iconPlay.classList.add('hidden');
  iconPause.classList.remove('hidden');

  if (state.schedTimer) clearInterval(state.schedTimer);
  state.schedTimer = setInterval(schedulerTick, 25);
}

function pausePlayback() {
  state.playing = false;
  state.practiceWaiting = false;
  if (state.schedTimer) {
    clearInterval(state.schedTimer);
    state.schedTimer = null;
  }
  synth.stopAll();
  iconPlay.classList.remove('hidden');
  iconPause.classList.add('hidden');
}

function togglePlayback() {
  if (state.playing) pausePlayback();
  else startPlayback();
}

function schedulerTick() {
  if (!state.playing || !state.song) return;
  const song = state.song;
  const ctx = synth.ctx;
  const now = ctx.currentTime;

  if (!state.practiceWaiting) {
    state.songTime = state.anchorSongTime + (now - state.anchorAudioTime) * state.tempoScale;
  }

  // Loop A-B check
  if (state.loopA !== null && state.loopB !== null && state.songTime >= state.loopB) {
    seekTo(state.loopA, true);
    return;
  }

  // End of song check
  if (state.songTime >= song.duration + 0.3) {
    pausePlayback();
    state.songTime = song.duration;
    return;
  }

  // Practice mode wait check
  if (state.practiceMode) {
    while (state.practiceNextIdx < song.allNotes.length) {
      const n = song.allNotes[state.practiceNextIdx];
      if (!song.tracks[n.trackIdx].practice) {
        state.practiceNextIdx++;
        continue;
      }
      if (n.start <= state.songTime + 0.015) {
        // Gather all practiced notes in this chord group (within 30ms)
        const groupStart = n.start;
        const required = new Set();
        let endIdx = state.practiceNextIdx;
        while (endIdx < song.allNotes.length && song.allNotes[endIdx].start - groupStart <= 0.03) {
          const gn = song.allNotes[endIdx];
          if (song.tracks[gn.trackIdx].practice) {
            required.add(gn.pitch);
          }
          endIdx++;
        }
        let allHeld = true;
        for (const p of required) {
          if (!state.userHeldNotes.has(p)) {
            allHeld = false;
            break;
          }
        }
        if (allHeld) {
          state.practiceNextIdx = endIdx;
          if (state.practiceWaiting) {
            state.practiceWaiting = false;
            state.anchorSongTime = state.songTime;
            state.anchorAudioTime = now;
          }
        } else {
          if (!state.practiceWaiting) {
            state.practiceWaiting = true;
            state.songTime = groupStart;
            state.anchorSongTime = groupStart;
            state.anchorAudioTime = now;
          }
          break;
        }
      } else {
        break;
      }
    }
  }

  if (state.practiceWaiting) return;

  const lookaheadSong = 0.1 * state.tempoScale;
  const horizon = state.songTime + lookaheadSong;

  // Schedule sustain events
  while (state.schedSustainIdx < song.allSustain.length) {
    const s = song.allSustain[state.schedSustainIdx];
    if (s.time > horizon) break;
    const when = now + (s.time - state.songTime) / state.tempoScale;
    synth.setSustain(s.channel, s.down, when);
    state.schedSustainIdx++;
  }

  // Schedule notes (skip practiced tracks when practice mode is on)
  while (state.schedNoteIdx < song.allNotes.length) {
    const n = song.allNotes[state.schedNoteIdx];
    if (n.start > horizon) break;
    const tr = song.tracks[n.trackIdx];
    if (!tr.muted && !(state.practiceMode && tr.practice)) {
      const when = now + (n.start - state.songTime) / state.tempoScale;
      const dur = n.dur / state.tempoScale;
      const voiceId = state.overallVoice === 'track' ? (tr.voice || 'piano') : state.overallVoice;
      synth.noteOn(n.pitch, n.velocity, when, dur, tr.volume, n.channel, voiceId, tr.pan || 0);
    }
    state.schedNoteIdx++;
  }

  // Schedule metronome clicks
  if (state.metronome) {
    while (state.schedBeatIdx < song.beats.length) {
      const b = song.beats[state.schedBeatIdx];
      if (b.time > horizon) break;
      const when = now + (b.time - state.songTime) / state.tempoScale;
      synth.playMetronomeClick(b.downbeat, when);
      state.schedBeatIdx++;
    }
  } else {
    while (state.schedBeatIdx < song.beats.length && song.beats[state.schedBeatIdx].time <= state.songTime) {
      state.schedBeatIdx++;
    }
  }

  updateTempoDisplay();
}

