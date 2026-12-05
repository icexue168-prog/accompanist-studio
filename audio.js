/* ============================================================
   audio.js — Tone.js 音频引擎
   1. 电钢 PolySynth（Reverb + Limiter，绝不破音）
   2. Worship Warm Pad 氛围音垫（低通滤波长音，切调平滑过渡）
   3. 轻鼓组 + 节拍器
   4. 织体分解器 / 序列调度器（供 4 大模块共用）
   ============================================================ */
window.AudioEngine = (function () {
  'use strict';

  var Tone = null;
  var N = {};                 // 所有音频节点
  var held = {};              // 当前按住的音（避免重复 attack）
  var ready = false;
  var initializing = null;

  var state = {
    bpm: 76,
    ts: '4/4',
    padOn: false,
    padVol: 0.38,
    mixer: { piano: true, drums: true, click: true }
  };

  var padNotes = [];
  var padSeq = 0;

  // 序列调度状态
  var seq = {
    active: false,
    cfg: null,
    idx: 0,
    step: 0,
    repeatId: null,
    barDur: 1
  };

  var PIANO_MAX_DB = -7;
  var PIANO_MUTE_DB = -Infinity;

  function hasTone() { return typeof window.Tone !== 'undefined'; }
  function now() { return Tone ? Tone.now() : 0; }
  function midiName(m) { return Tone.Frequency(m, 'midi').toNote(); }
  function names(arr) { return arr.map(midiName); }

  /* ------------------------------------------------------------
     初始化：首次用户手势时必须 await Tone.start()
     ------------------------------------------------------------ */
  var toneWarned = false;

  function init() {
    if (ready) return Promise.resolve(true);
    if (initializing) return initializing;

    initializing = new Promise(function (resolve) {
      var waited = 0;

      (function poll() {
        if (hasTone()) {
          Tone = window.Tone;
          Tone.start().then(function () {
            buildNodes();
            Tone.Transport.bpm.value = state.bpm;
            applyTimeSignature();
            ready = true;
            initializing = null;
            resolve(true);
          }).catch(function (err) {
            console.warn('[AudioEngine] 音频上下文启动失败', err);
            initializing = null;
            resolve(false);
          });
          return;
        }
        // CDN 可能还在下载：最多等待 6 秒，之后再点一次即可重试
        if (waited >= 6000) {
          if (!toneWarned) {
            toneWarned = true;
            console.warn('[AudioEngine] Tone.js 尚未就绪（CDN 未加载完成或离线），稍后点击琴键可重试');
          }
          initializing = null;
          resolve(false);
          return;
        }
        waited += 150;
        window.setTimeout(poll, 150);
      })();
    });

    return initializing;
  }

  function buildNodes() {
    /* --- 总线：Limiter 兜底，保证 6 音以上开放排列不破音 --- */
    N.limiter = new Tone.Limiter(-1).toDestination();
    N.reverb = new Tone.Reverb({ decay: 3.6, preDelay: 0.02, wet: 0.34 }).connect(N.limiter);

    /* --- 电钢：PolySynth → 柔化低通 → 音量 → Reverb → Limiter --- */
    N.pianoVol = new Tone.Volume(PIANO_MAX_DB).connect(N.reverb);
    N.pianoTone = new Tone.Filter({ type: 'lowpass', frequency: 5200, Q: 0.4 }).connect(N.pianoVol);
    N.piano = new Tone.PolySynth(Tone.Synth, {
      maxPolyphony: 48,
      oscillator: { type: 'triangle' },
      envelope: { attack: 0.02, decay: 0.3, sustain: 0.5, release: 1.2 }
    }).connect(N.pianoTone);
    N.piano.volume.value = 0;

    /* --- 主旋律（减法跟弹用） --- */
    N.melodyVol = new Tone.Volume(-9).connect(N.reverb);
    N.melody = new Tone.PolySynth(Tone.Synth, {
      maxPolyphony: 8,
      oscillator: { type: 'sine' },
      envelope: { attack: 0.04, decay: 0.25, sustain: 0.62, release: 0.9 }
    }).connect(N.melodyVol);

    /* --- Worship Warm Pad --- */
    N.padFilter = new Tone.Filter({ type: 'lowpass', frequency: 840, Q: 0.7, rolloff: -24 });
    N.padChorus = new Tone.Chorus({ frequency: 0.32, delayTime: 4.5, depth: 0.7, wet: 0.5 });
    N.padChorus.start();
    N.padVol = new Tone.Volume(-60);
    N.pad = new Tone.PolySynth(Tone.Synth, {
      maxPolyphony: 16,
      oscillator: { type: 'fattriangle', count: 3, spread: 26 },
      envelope: { attack: 2.4, decay: 1.2, sustain: 0.88, release: 4.2 }
    });
    N.pad.volume.value = -10;
    N.pad.chain(N.padFilter, N.padChorus, N.padVol, N.reverb);

    /* --- 鼓组 --- */
    N.drumVol = new Tone.Volume(-9).connect(N.limiter);
    N.kick = new Tone.MembraneSynth({
      pitchDecay: 0.04,
      octaves: 5,
      envelope: { attack: 0.001, decay: 0.3, sustain: 0, release: 0.12 }
    }).connect(N.drumVol);
    N.kick.volume.value = -5;

    N.snare = new Tone.NoiseSynth({
      noise: { type: 'pink' },
      envelope: { attack: 0.001, decay: 0.15, sustain: 0, release: 0.04 }
    }).connect(N.drumVol);
    N.snare.volume.value = -13;

    N.hat = new Tone.MetalSynth({
      frequency: 320,
      envelope: { attack: 0.001, decay: 0.045, release: 0.02 },
      harmonicity: 5.1,
      modulationIndex: 30,
      resonance: 4200,
      octaves: 1.2
    }).connect(N.drumVol);
    N.hat.volume.value = -24;

    /* --- 节拍器 --- */
    N.clickVol = new Tone.Volume(-13).connect(N.limiter);
    N.click = new Tone.Synth({
      oscillator: { type: 'square' },
      envelope: { attack: 0.001, decay: 0.018, sustain: 0, release: 0.02 }
    }).connect(N.clickVol);

    applyMixer();
  }

  /* ------------------------------------------------------------
     基础参数
     ------------------------------------------------------------ */
  function setBpm(v) {
    state.bpm = Math.round(v);
    if (ready) Tone.Transport.bpm.rampTo(state.bpm, 0.15);
  }

  function getBpm() { return state.bpm; }

  function applyTimeSignature() {
    if (!ready) return;
    Tone.Transport.timeSignature = state.ts === '6/8' ? [6, 8] : 4;
  }

  function setTimeSig(ts) {
    state.ts = ts;
    applyTimeSignature();
  }

  function stepsPerBar() { return state.ts === '6/8' ? 12 : 16; }

  /* ------------------------------------------------------------
     混音
     ------------------------------------------------------------ */
  function setMixer(track, on) {
    state.mixer[track] = !!on;
    applyMixer();
  }

  function applyMixer() {
    if (!ready) return;
    if (N.pianoVol) N.pianoVol.mute = !state.mixer.piano;
    if (N.drumVol) N.drumVol.mute = !state.mixer.drums;
    if (N.clickVol) N.clickVol.mute = !state.mixer.click;
  }

  function getMixer() { return { piano: state.mixer.piano, drums: state.mixer.drums, click: state.mixer.click }; }

  /* ------------------------------------------------------------
     自由演奏
     ------------------------------------------------------------ */
  function noteOn(midi, velocity) {
    if (!ready) return false;
    var n = midiName(midi);
    if (held[n]) return true;
    held[n] = true;
    try {
      N.piano.triggerAttack(n, now(), velocity || 0.7);
    } catch (e) { /* 忽略极端并发 */ }
    return true;
  }

  function noteOff(midi) {
    if (!ready) return;
    var n = midiName(midi);
    if (!held[n]) return;
    delete held[n];
    try { N.piano.triggerRelease(n, now()); } catch (e) { /* noop */ }
  }

  function releaseAll() {
    held = {};
    if (ready) { try { N.piano.releaseAll(now()); } catch (e) { /* noop */ } }
  }

  function playChord(midis, dur, velocity) {
    if (!ready || !midis || !midis.length) return;
    var list = midis.slice();
    try {
      N.piano.triggerAttackRelease(names(list), dur || 1.6, now() + 0.03, velocity || 0.68);
    } catch (e) { /* noop */ }
  }

  function playNotes(list, dur, velocity, when) {
    if (!ready || !list || !list.length) return;
    try {
      N.piano.triggerAttackRelease(names(list), dur || 0.6, (when || now()) + 0.01, velocity || 0.65);
    } catch (e) { /* noop */ }
  }

  function playMelody(midi, dur, velocity, when) {
    if (!ready) return;
    try {
      N.melody.triggerAttackRelease(midiName(midi), Math.max(0.08, dur), (when || now()) + 0.01, velocity || 0.5);
    } catch (e) { /* noop */ }
  }

  function playSequenceTone(list, dur, velocity, when) {
    if (!ready) return;
    try {
      N.piano.triggerAttackRelease(names(list), dur, when, velocity);
    } catch (e) { /* noop */ }
  }

  /* ------------------------------------------------------------
     Worship Warm Pad
     ------------------------------------------------------------ */
  function padDb(v) {
    if (v <= 0.001) return -60;
    return -40 + 34 * Math.min(1, v);
  }

  function padApply(rootPc, immediate) {
    if (!ready) return;
    var token = ++padSeq;
    var low = Theory.bassInRange(rootPc, 43, 54);
    var next = [low, low + 7, low + 12];

    var prev = padNotes.slice();
    padNotes = next;

    if (prev.length) {
      try { N.pad.triggerRelease(names(prev), now() + 0.02); } catch (e) { /* noop */ }
    }

    // 切调时平滑淡入，避免爆音
    if (immediate) {
      N.padVol.volume.rampTo(padDb(state.padVol), 0.6);
      try { N.pad.triggerAttack(names(next), now() + 0.05, 0.55); } catch (e) { /* noop */ }
    } else {
      N.padVol.volume.rampTo(-46, 0.45);
      var wait = 380;
      window.setTimeout(function () {
        if (token !== padSeq || !state.padOn) return;
        try { N.pad.triggerAttack(names(next), now() + 0.02, 0.55); } catch (e) { /* noop */ }
        N.padVol.volume.rampTo(padDb(state.padVol), 1.5);
      }, wait);
    }
  }

  function padStart(rootPc) {
    if (!ready) return;
    state.padOn = true;
    padApply(rootPc, true);
  }

  function padStop() {
    state.padOn = false;
    padSeq++;
    if (!ready) return;
    N.padVol.volume.rampTo(-60, 1.1);
    var pending = padNotes.slice();
    padNotes = [];
    window.setTimeout(function () {
      if (state.padOn) return;
      try { N.pad.triggerRelease(names(pending), now() + 0.02); } catch (e) { /* noop */ }
    }, 1150);
  }

  function padSetVolume(v) {
    state.padVol = v;
    if (!ready || !state.padOn) return;
    N.padVol.volume.rampTo(padDb(v), 0.3);
  }

  /* ------------------------------------------------------------
     鼓 / 节拍器
     ------------------------------------------------------------ */
  function hitKick(time, vel) {
    if (!ready) return;
    try { N.kick.triggerAttackRelease('C1', '8n', time, vel || 0.9); } catch (e) { /* noop */ }
  }
  function hitSnare(time, vel) {
    if (!ready) return;
    try { N.snare.triggerAttackRelease('16n', time, vel || 0.42); } catch (e) { /* noop */ }
  }
  function hitHat(time, vel) {
    if (!ready) return;
    try { N.hat.triggerAttackRelease('64n', time, vel || 0.28); } catch (e) { /* noop */ }
  }
  function click(time, accent) {
    if (!ready) return;
    try { N.click.triggerAttackRelease(accent ? 'C6' : 'C5', '64n', time, accent ? 0.55 : 0.32); } catch (e) { /* noop */ }
  }

  /* ------------------------------------------------------------
     序列调度器
     cfg = {
       bars: [{ chord:{left:[],right:[]}, chord2?:{...}, melody?:[{s,midi,len}] }],
       style: 'pad'|'arp'|'pulse'|'flow',
       loop: bool, piano: bool, drums: bool, click: bool, melody: bool,
       bpm, onBar(i), onEnd(), onLoop(), onNote(midi, ms)
     }
     ------------------------------------------------------------ */
  var DRUM_MAP = {
    '4/4': {
      pad:   { kick: [0], snare: [], hat: [4, 12] },
      arp:   { kick: [0, 8], snare: [4, 12], hat: [2, 6, 10, 14] },
      pulse: { kick: [0, 4, 8, 12], snare: [4, 12], hat: [2, 6, 10, 14] },
      flow:  { kick: [0, 6, 8], snare: [4, 12], hat: [2, 6, 10, 14] }
    },
    '6/8': {
      pad:   { kick: [0], snare: [], hat: [3, 9] },
      arp:   { kick: [0, 6], snare: [3], hat: [2, 4, 8, 10] },
      pulse: { kick: [0, 3, 6, 9], snare: [3, 9], hat: [2, 4, 8, 10] },
      flow:  { kick: [0, 6], snare: [3, 9], hat: [2, 4, 8, 10] }
    }
  };

  var ARP_CONTOUR = [0, 1, 2, 3, 2, 1];

  function sixteenth() { return 60 / Math.max(30, Tone.Transport.bpm.value) / 4; }

  function scheduleLight(midis, durSec, time) {
    var cfg = seq.cfg;
    if (!cfg || !cfg.onNote || !midis || !midis.length) return;
    var ms = Math.max(140, Math.round(durSec * 1000));
    var copy = midis.slice();
    Tone.Draw.schedule(function () {
      copy.forEach(function (m) { cfg.onNote(m, ms); });
    }, time);
  }

  function startSequence(cfg) {
    if (!ready) return false;
    stopSequence();

    var useBpm = cfg.bpm || state.bpm;
    Tone.Transport.bpm.value = useBpm;

    seq.cfg = cfg;
    seq.idx = 0;
    seq.step = 0;
    seq.active = true;

    Tone.Transport.position = 0;
    seq.repeatId = Tone.Transport.scheduleRepeat(function (time) {
      seqTick(time);
    }, '16n', 0);

    Tone.Transport.start('+0.08');
    if (cfg.onStart) cfg.onStart();
    return true;
  }

  function seqTick(time) {
    if (!seq.active || !seq.cfg) return;
    var cfg = seq.cfg;
    var bar = cfg.bars[seq.idx];
    if (!bar) { endSequence(); return; }

    var spb = cfg.spb || stepsPerBar();
    var s = seq.step;
    var half = spb / 2;
    var style = bar.style || cfg.style || 'pad';

    var chordPair = bar.chord2 && s >= half ? bar.chord2 : bar.chord;
    var localStep = bar.chord2 && s >= half ? s - half : s;
    var sixteenthSec = sixteenth();

    /* ---- 小节开始回调 ---- */
    if (s === 0) {
      var bi = seq.idx;
      Tone.Draw.schedule(function () {
        if (cfg.onBar) cfg.onBar(bi, bar);
      }, time);
    }

    /* ---- 钢琴织体 ---- */
    if (cfg.piano !== false && chordPair) {
      var left = chordPair.left || [];
      var right = chordPair.right || [];
      var full = left.concat(right);

      if (style === 'pad') {
        if (localStep === 0) {
          var padDur = bar.chord2 ? beatSecs(half) : beatSecs(spb);
          playSequenceTone(full, padDur * 0.98, 0.5, time);
          scheduleLight(full, padDur * 0.9, time);
        }
      } else if (style === 'arp') {
        if (s % 2 === 0) {
          var tones = right.length ? right.concat([left[0]]) : full;
          tones = tones.slice().sort(function (a, b) { return a - b; });
          var ci = Math.floor(localStep / 2);
          var pick = tones[ARP_CONTOUR[ci % ARP_CONTOUR.length] % tones.length];
          var vel = 0.38 + (localStep % 4 === 0 ? 0.16 : 0);
          playSequenceTone([pick], '8n', vel, time);
          scheduleLight([pick], sixteenthSec * 2, time);
          if (s === 0 || s === half) {
            playSequenceTone([left[0]], '4n', 0.5, time);
            scheduleLight([left[0]], sixteenthSec * 4, time);
          }
        }
      } else if (style === 'pulse') {
        if (s % 2 === 0) {
          var accent = (s % 4 === 0);
          playSequenceTone(full, '16n', accent ? 0.66 : 0.42, time);
          scheduleLight(full, sixteenthSec * 1.4, time);
        }
        if (s === 0 || s === half) {
          playSequenceTone([left[0]], '4n', 0.55, time);
        }
      } else if (style === 'flow') {
        var flowOn = (state.ts === '6/8') ? [0, 2, 4, 6, 8, 10] : [0, 2, 3, 6, 8, 10, 11, 14];
        if (flowOn.indexOf(localStep) >= 0) {
          var ft = right.length ? right.concat([left[0]]) : full;
          ft = ft.slice().sort(function (a, b) { return a - b; });
          var fi = flowOn.indexOf(localStep);
          var fp = ft[(ARP_CONTOUR[fi % ARP_CONTOUR.length]) % ft.length];
          playSequenceTone([fp], '8n', 0.42, time);
          scheduleLight([fp], sixteenthSec * 2, time);
        }
        if (s === 0) {
          playSequenceTone([left[0]], '2n', 0.52, time);
        }
      }
    }

    /* ---- 鼓组 ---- */
    var dm = (DRUM_MAP[state.ts] || DRUM_MAP['4/4'])[style] || DRUM_MAP['4/4'].pad;
    if (cfg.drums !== false) {
      if (cfg.kickSteps) {
        // 自定义底鼓拍点（跟弹模式：只留底鼓）
        if (cfg.kickSteps.indexOf(s) >= 0) hitKick(time, 0.85);
      } else {
        if (dm.kick.indexOf(s) >= 0) hitKick(time, 0.85);
        if (dm.snare.indexOf(s) >= 0) hitSnare(time, 0.4);
        if (dm.hat.indexOf(s) >= 0) hitHat(time, 0.26);
      }
    }

    /* ---- 节拍器 ---- */
    if (cfg.click) {
      var beats = cfg.clickSteps || ((state.ts === '6/8') ? [0, 6] : [0, 4, 8, 12]);
      if (beats.indexOf(s) >= 0) click(time, s === 0);
    }

    /* ---- 主旋律 ---- */
    if (cfg.melody !== false && bar.melody) {
      for (var i = 0; i < bar.melody.length; i++) {
        var note = bar.melody[i];
        if (note.s === s) {
          playMelody(note.midi, sixteenthSec * note.len * 0.94, note.vel || 0.5, time);
          scheduleLight([note.midi], sixteenthSec * note.len, time);
        }
      }
    }

    /* ---- 推进 ---- */
    seq.step++;
    if (seq.step >= spb) {
      seq.step = 0;
      seq.idx++;
      if (seq.idx >= cfg.bars.length) {
        if (cfg.loop) {
          seq.idx = 0;
          if (cfg.onLoop) Tone.Draw.schedule(function () { cfg.onLoop(); }, time);
        } else {
          Tone.Draw.schedule(function () { endSequence(); }, time + sixteenthSec);
        }
      }
    }
  }

  function beatSecs(steps) {
    return steps * sixteenth();
  }

  function endSequence() {
    var cfg = seq.cfg;
    seq.active = false;
    seq.cfg = null;
    if (seq.repeatId !== null && Tone) {
      Tone.Transport.clear(seq.repeatId);
      seq.repeatId = null;
    }
    if (Tone) {
      Tone.Transport.stop();
      Tone.Transport.cancel(0);
      Tone.Transport.position = 0;
    }
    releaseAll();
    if (ready) {
      try { N.piano.releaseAll(now()); } catch (e) { /* noop */ }
      try { N.melody.releaseAll(now()); } catch (e) { /* noop */ }
    }
    if (cfg && cfg.onEnd) cfg.onEnd();
  }

  function stopSequence() {
    endSequence();
  }

  function isPlaying() { return seq.active; }

  function setSeqBpm(v) {
    state.bpm = Math.round(v);
    if (ready) Tone.Transport.bpm.value = state.bpm;
  }

  /* ------------------------------------------------------------
     对外 API
     ------------------------------------------------------------ */
  return {
    init: init,
    isReady: function () { return ready; },
    hasTone: hasTone,
    setBpm: setBpm,
    getBpm: getBpm,
    setTimeSig: setTimeSig,
    getTimeSig: function () { return state.ts; },
    setMixer: setMixer,
    getMixer: getMixer,
    noteOn: noteOn,
    noteOff: noteOff,
    releaseAll: releaseAll,
    playChord: playChord,
    playNotes: playNotes,
    playMelody: playMelody,
    padStart: padStart,
    padStop: padStop,
    padApply: padApply,
    padSetVolume: padSetVolume,
    isPadOn: function () { return state.padOn; },
    startSequence: startSequence,
    stopSequence: stopSequence,
    isPlaying: isPlaying,
    setSeqBpm: setSeqBpm,
    // 单项试听（供练耳 / 训练营使用）
    audition: function (midis, dur, vel) { playChord(midis, dur || 1.5, vel || 0.62); },
    clickOnce: function () { if (ready) click(now() + 0.02, true); }
  };
})();
