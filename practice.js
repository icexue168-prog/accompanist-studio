/* ============================================================
   practice.js — 训练状态机
   1. 练耳题库（首调单/双音 · 和弦进行）
   2. 反应力抢答（倒计时 / MIDI 即时判定）
   3. 三阶减法跟弹（3 首内置 8 小节曲目）
   4. 16 小节情绪提词器
   5. 2 小节加花 + 自动提速
   ============================================================ */
window.Practice = (function () {
  'use strict';

  var CB = {
    keyIndex: function () { return 0; },
    bpm: function () { return 76; },
    ts: function () { return '4/4'; },
    flashKey: function () {},
    clearFlash: function () {},
    toast: function () {},
    onEar: function () {},
    onFlash: function () {},
    onMinus: function () {},
    onFlow: function () {},
    onLick: function () {}
  };

  var T = null; // Theory 引用

  function init(bridge) {
    Object.keys(bridge || {}).forEach(function (k) { if (CB[k]) CB[k] = bridge[k]; });
    T = window.Theory;
  }

  function keyIndex() { return CB.keyIndex(); }
  function bpm() { return CB.bpm(); }
  function ts() { return CB.ts(); }
  function beatMs() { return 60000 / Math.max(30, bpm()); }
  function headroom() { return ts() === '6/8' ? 0.75 : 1; }

  function mtoName(m) { return T.midiToName(m, T.keyByIndex(keyIndex()).flats); }
  function tonicMidi(deg, baseOct) {
    var k = T.keyByIndex(keyIndex());
    var base = (baseOct || 4) * 12 + 12;
    return base + k.pc + T.SCALE[T.mod(deg - 1, 7)];
  }

  /* ============================================================
     一、练耳训练
     ============================================================ */
  var ear = {
    mode: 'interval',
    question: null,
    slots: [],
    filled: 0,
    locked: false,
    total: 0,
    correct: 0,
    streak: 0,
    best: 0,
    playing: false,
    token: 0
  };

  var playToken = 0;

  function earState() {
    return {
      mode: ear.mode,
      question: ear.question,
      slots: ear.slots.slice(),
      filled: ear.filled,
      locked: ear.locked,
      total: ear.total,
      correct: ear.correct,
      streak: ear.streak,
      best: ear.best,
      accuracy: ear.total ? Math.round((ear.correct / ear.total) * 100) : null
    };
  }

  function setEarMode(mode) {
    ear.mode = mode;
    ear.question = null;
    ear.slots = [];
    ear.filled = 0;
    ear.locked = false;
    playToken++;
    if (mode === 'interval') newIntervalQuestion();
    else newProgressionQuestion();
    CB.onEar(earState());
  }

  function newIntervalQuestion() {
    var a = 1 + Math.floor(Math.random() * 7);
    var b = 1 + Math.floor(Math.random() * 7);
    var guard = 0;
    while (b === a && guard++ < 30) b = 1 + Math.floor(Math.random() * 7);

    ear.question = {
      type: 'interval',
      degrees: [a, b],
      label: '听辨这两个音的首调音级（按顺序作答）'
    };
    ear.slots = [null, null];
    ear.filled = 0;
    ear.locked = false;
    CB.onEar(earState());
    // 先建立调性锚点，锚点结束后会自动播报本题
    window.setTimeout(function () { earAnchor(); }, 180);
  }

  function playInterval() {
    if (!ear.question) return;
    var token = ++playToken;
    var de = ear.question.degrees;
    var h = headroom();
    var m1 = tonicMidi(de[0], 5);
    var m2 = tonicMidi(de[1], 5);

    ear.playing = true;
    AudioEngine.audition([m1], 0.85, 0.6);
    CB.flashKey(m1, 700);

    window.setTimeout(function () {
      if (token !== playToken) return;
      AudioEngine.audition([m2], 0.85, 0.6);
      CB.flashKey(m2, 700);
      ear.playing = false;
    }, 780 * h);
  }

  function earAnchor() {
    AudioEngine.init().then(function () {
      var token = ++playToken;
      var seqDeg = [1, 3, 5, 8];
      seqDeg.forEach(function (d, i) {
        window.setTimeout(function () {
          if (token !== playToken) return;
          var m = tonicMidi(((d - 1) % 7) + 1, d === 8 ? 5 : 4);
          AudioEngine.audition([m], 0.7, 0.55);
          CB.flashKey(m, 600);
        }, i * 480);
      });
      // 四级锚点结束后发题
      window.setTimeout(function () {
        if (token !== playToken) return;
        if (ear.mode === 'interval' && ear.question) playInterval();
        else if (ear.mode === 'progression' && ear.question) playProgression();
      }, 4 * 480 + 160);
    });
  }

  var PROG_POOL = [1, 1, 1, 4, 4, 5, 5, 6, 6, 2, 3];

  function newProgressionQuestion() {
    var degs = [];
    var first = [1, 1, 4, 6][Math.floor(Math.random() * 4)];
    degs.push(first);
    for (var i = 1; i < 4; i++) {
      var d = PROG_POOL[Math.floor(Math.random() * PROG_POOL.length)];
      var guard = 0;
      while (d === degs[i - 1] && guard++ < 20) d = PROG_POOL[Math.floor(Math.random() * PROG_POOL.length)];
      degs.push(d);
    }

    ear.question = {
      type: 'progression',
      degrees: degs,
      given: degs[0],
      label: '第 1 小节起手和弦已给出，还原后面 3 个小节'
    };
    ear.slots = [degs[0], null, null, null];
    ear.filled = 1;
    ear.locked = false;
    CB.onEar(earState());
    window.setTimeout(function () { playProgression(); }, 200);
  }

  function progressionChords() {
    if (!ear.question) return [];
    var ki = keyIndex();
    return ear.question.degrees.map(function (d) {
      var chord = T.chordFor(d, ki, 'triad', 'none');
      var v = T.buildVoicing(chord, 'open');
      return v;
    });
  }

  function playProgression() {
    if (!ear.question) return;
    var token = ++playToken;
    var chords = progressionChords();
    var i = 0;
    var gap = 1050;
    ear.playing = true;

    function step() {
      if (token !== playToken) { ear.playing = false; return; }
      if (i >= chords.length) { ear.playing = false; return; }
      var c = chords[i];
      AudioEngine.audition(c.all, 0.9, 0.6);
      c.all.forEach(function (m) { CB.flashKey(m, gap - 150); });
      i++;
      window.setTimeout(step, gap);
    }
    step();
  }

  function earReplay() {
    AudioEngine.init().then(function () {
      if (ear.mode === 'interval') { playInterval(); }
      else { playProgression(); }
    });
  }

  function earNext() {
    if (ear.mode === 'interval') newIntervalQuestion();
    else newProgressionQuestion();
  }

  function earAnswer(deg) {
    if (!ear.question || ear.locked) return;

    // 找到下一个可填槽位
    var idx = -1;
    for (var i = 0; i < ear.slots.length; i++) {
      if (ear.slots[i] === null) { idx = i; break; }
    }
    if (idx < 0) return;

    ear.slots[idx] = deg;
    ear.filled++;
    CB.onEar(earState());

    var need = ear.question.type === 'interval' ? 2 : 4;
    var filledNow = ear.slots.filter(function (s) { return s !== null; }).length;
    if (filledNow >= need) window.setTimeout(checkEarAnswer, 260);
  }

  function checkEarAnswer() {
    if (!ear.question || ear.locked) return;
    ear.locked = true;

    var target = ear.question.degrees;
    var ok = target.every(function (d, i) { return ear.slots[i] === d; });
    ear.total++;
    if (ok) {
      ear.correct++;
      ear.streak++;
      if (ear.streak > ear.best) ear.best = ear.streak;
    } else {
      ear.streak = 0;
    }

    CB.onEar(earState());

    var msg = ok
      ? '正确 · 答案 ' + target.join(' - ')
      : '答案是 ' + target.join(' - ') + '，再听一次会更好';
    CB.toast(msg);

    AudioEngine.init().then(function () {
      if (ear.mode === 'interval') {
        var a = tonicMidi(target[0], 5), b = tonicMidi(target[1], 5);
        AudioEngine.audition([a], 0.7, 0.5);
        window.setTimeout(function () { AudioEngine.audition([b], 0.7, 0.5); }, 520);
      } else {
        var chords = progressionChords();
        var t = ++playToken;
        chords.forEach(function (c, i) {
          window.setTimeout(function () {
            if (t !== playToken) return;
            AudioEngine.audition(c.all, 0.7, 0.5);
            c.all.forEach(function (m) { CB.flashKey(m, 500); });
          }, i * 700);
        });
      }
    });

    window.setTimeout(function () {
      if (ear.locked) earNext();
    }, 2400);
  }

  function earReset() {
    ear.total = 0; ear.correct = 0; ear.streak = 0; ear.best = 0;
    ear.slots = ear.question
      ? (ear.question.type === 'interval' ? [null, null] : [ear.question.given, null, null, null])
      : [];
    ear.filled = ear.slots.filter(function (s) { return s !== null; }).length;
    ear.locked = false;
    CB.onEar(earState());
  }

  /* ============================================================
     二、反应力抢答
     ============================================================ */
  var flash = {
    running: false,
    phase: 'idle',       // idle | count | reveal
    opts: { keys: 'white', level: 'basic', gap: 4 },
    question: null,
    pressed: {},
    pass: 0,
    miss: 0,
    streak: 0,
    best: 0,
    timer: null,
    phaseStart: 0,
    phaseLen: 0,
    lastResult: null,
    revealed: false
  };

  var WHITE_KEY_INDEXES = [0, 2, 4, 5, 7, 9, 11];

  function flashState() {
    return {
      running: flash.running,
      phase: flash.phase,
      question: flash.question,
      pass: flash.pass,
      miss: flash.miss,
      streak: flash.streak,
      best: flash.best,
      remaining: flashRemaining(),
      lastResult: flash.lastResult
    };
  }

  function flashRemaining() {
    if (!flash.running || flash.phase !== 'count') return 0;
    var p = (performance.now() - flash.phaseStart) / flash.phaseLen;
    return Math.max(0, Math.ceil((1 - p) * flash.opts.gap * 10) / 10);
  }

  function setFlashOption(k, v) {
    flash.opts[k] = v;
  }

  function pickQuestion() {
    var keys = flash.opts.keys === 'white'
      ? WHITE_KEY_INDEXES
      : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    var ki = keys[Math.floor(Math.random() * keys.length)];
    var deg = 1 + Math.floor(Math.random() * 7);
    var q = T.DEG_QUALITY[deg - 1];
    var ext = 'triad';
    var slash = 'none';
    var style = 'block';

    if (flash.opts.level === 'pro') {
      var exts = ['triad', 'add9', 'sus4', 'maj7'];
      ext = exts[Math.floor(Math.random() * exts.length)];
      var r = Math.random();
      if (r < 0.34) { slash = '3'; style = 'open'; }
      else if (r < 0.62) { slash = '5'; }
      else { style = Math.random() < 0.5 ? 'open' : 'block'; }
    } else if (Math.random() < 0.4) {
      style = 'open';
    }

    var chord = T.customChord(deg, q, ext, ki, slash);
    var v = T.buildVoicing(chord, style);
    return { keyIndex: ki, chord: chord, voicing: v, style: style };
  }

  function startFlash() {
    AudioEngine.init().then(function () {
      if (!AudioEngine.isReady()) { CB.toast('音频引擎未就绪，请检查网络后刷新'); return; }
      stopFlash(true);
      flash.running = true;
      flash.pass = 0;
      flash.miss = 0;
      flash.streak = 0;
      flash.best = 0;
      flash.question = pickQuestion();
      flash.lastResult = null;
      beginCountdown();
    });
  }

  function beginCountdown() {
    flash.phase = 'count';
    flash.pressed = {};
    flash.revealed = false;
    flash.lastResult = null;
    flash.phaseLen = Math.max(600, flash.opts.gap * beatMs());
    flash.phaseStart = performance.now();
    flash.timer = window.setTimeout(flashTick, 30);
    CB.onFlash(flashState());
  }

  function flashTick() {
    if (!flash.running) return;
    var p = (performance.now() - flash.phaseStart) / flash.phaseLen;

    if (flash.phase === 'count') {
      if (p >= 1) { doReveal(false); return; }
      CB.onFlash(flashState());
      flash.timer = window.setTimeout(flashTick, 33);
    } else if (flash.phase === 'reveal') {
      if (p >= 1) { nextFlashQuestion(); return; }
      flash.timer = window.setTimeout(flashTick, 40);
    }
  }

  function doReveal(passed) {
    var q = flash.question;
    if (!q) return;
    flash.phase = 'reveal';
    flash.revealed = true;
    flash.phaseLen = Math.max(900, 2 * beatMs());
    flash.phaseStart = performance.now();

    if (passed) {
      flash.pass++;
      flash.streak++;
      if (flash.streak > flash.best) flash.best = flash.streak;
      flash.lastResult = 'pass';
      CB.toast('通过 · ' + q.chord.name);
    } else {
      flash.miss++;
      flash.streak = 0;
      flash.lastResult = 'miss';
    }

    AudioEngine.init().then(function () {
      AudioEngine.audition(q.voicing.all, 1.35, 0.66);
    });
    q.voicing.all.forEach(function (m) { CB.flashKey(m, 1200); });

    CB.onFlash(flashState());
    flash.timer = window.setTimeout(flashTick, 40);
  }

  function nextFlashQuestion() {
    if (!flash.running) return;
    flash.question = pickQuestion();
    beginCountdown();
  }

  function stopFlash(silent) {
    flash.running = false;
    flash.phase = 'idle';
    flash.question = null;
    flash.pressed = {};
    flash.lastResult = null;
    if (flash.timer) { clearTimeout(flash.timer); flash.timer = null; }
    CB.onFlash(flashState());
    if (!silent) CB.toast('已停止抢答');
  }

  // MIDI / 虚拟琴键输入
  function flashNoteOn(midi) {
    if (!flash.running || flash.phase !== 'count' || !flash.question) return;
    flash.pressed[midi] = true;
    var pressedList = Object.keys(flash.pressed).map(Number);
    var target = flash.question.voicing.all;

    var targetPcs = [];
    target.forEach(function (m) { var pc = T.midiToPc(m); if (targetPcs.indexOf(pc) < 0) targetPcs.push(pc); });
    if (pressedList.length < targetPcs.length) return;

    if (T.samePitchSet(pressedList, target)) {
      doReveal(true);
    }
  }

  /* ============================================================
     三、三阶减法跟弹
     ============================================================ */
  var SONGS = [
    {
      id: 's1',
      name: '静静的水边',
      meta: '抒情 · 8 小节 · 1-5-6m-4',
      prog: [1, 5, 6, 4, 1, 5, 4, 1],
      melody: [
        [{ d: 5, s: 0, len: 4 }, { d: 5, s: 4, len: 2 }, { d: 3, s: 6, len: 2 }, { d: 5, s: 8, len: 6 }],
        [{ d: 6, s: 0, len: 4 }, { d: 5, s: 4, len: 4 }, { d: 3, s: 8, len: 6 }],
        [{ d: 1, s: 0, len: 4 }, { d: 2, s: 4, len: 2 }, { d: 3, s: 6, len: 2 }, { d: 3, s: 8, len: 6 }],
        [{ d: 5, s: 0, len: 6 }, { d: 4, s: 6, len: 2 }, { d: 3, s: 8, len: 6 }],
        [{ d: 5, s: 0, len: 4 }, { d: 5, s: 4, len: 2 }, { d: 3, s: 6, len: 2 }, { d: 5, s: 8, len: 6 }],
        [{ d: 6, s: 0, len: 4 }, { d: 5, s: 4, len: 4 }, { d: 4, s: 8, len: 6 }],
        [{ d: 4, s: 0, len: 4 }, { d: 3, s: 4, len: 2 }, { d: 2, s: 6, len: 2 }, { d: 3, s: 8, len: 6 }],
        [{ d: 1, s: 0, len: 12 }]
      ],
      lines: [
        '静静的水边 我停下脚步',
        '祢的声音 轻得像风',
        '夜里的星 也安静聆听',
        '我愿等候 祢的时刻',
        '当晨光来 照亮岸边',
        '疲惫的心 被祢扶起',
        '一步一步 走进安息',
        '祢的恩典 够我用'
      ]
    },
    {
      id: 's2',
      name: '清晨的恩典',
      meta: '温暖 · 8 小节 · 1-4-6-5',
      prog: [1, 4, 6, 5, 1, 4, 5, 1],
      melody: [
        [{ d: 3, s: 0, len: 3 }, { d: 4, s: 3, len: 3 }, { d: 5, s: 6, len: 6 }, { d: 5, s: 12, len: 2 }],
        [{ d: 1, s: 0, len: 2 }, { d: 1, s: 2, len: 2 }, { d: 2, s: 4, len: 4 }, { d: 3, s: 8, len: 6 }],
        [{ d: 6, s: 0, len: 4 }, { d: 5, s: 4, len: 2 }, { d: 6, s: 6, len: 2 }, { d: 6, s: 8, len: 6 }],
        [{ d: 5, s: 0, len: 8 }, { d: 3, s: 8, len: 2 }, { d: 4, s: 10, len: 4 }],
        [{ d: 5, s: 0, len: 4 }, { d: 5, s: 4, len: 2 }, { d: 3, s: 6, len: 2 }, { d: 5, s: 8, len: 6 }],
        [{ d: 1, s: 0, len: 4 }, { d: 2, s: 4, len: 2 }, { d: 3, s: 6, len: 2 }, { d: 3, s: 8, len: 6 }],
        [{ d: 4, s: 0, len: 6 }, { d: 3, s: 6, len: 2 }, { d: 2, s: 8, len: 6 }],
        [{ d: 1, s: 0, len: 12 }]
      ],
      lines: [
        '清晨的光 落在窗前',
        '新的一天 从祢开始',
        '我抬起头 看见恩典',
        '数算不尽 祢的信实',
        '每一步 都有祢带领',
        '每一次 都有祢供应',
        '所以我唱 哈利路亚',
        '一生一世 称谢祢'
      ]
    },
    {
      id: 's3',
      name: '高举双手',
      meta: '推进 · 8 小节 · 4-5-3-6',
      prog: [4, 5, 3, 6, 4, 5, 1, 1],
      melody: [
        [{ d: 4, s: 0, len: 3 }, { d: 4, s: 3, len: 3 }, { d: 5, s: 6, len: 4 }, { d: 5, s: 10, len: 4 }],
        [{ d: 5, s: 0, len: 6 }, { d: 3, s: 6, len: 4 }, { d: 5, s: 10, len: 4 }],
        [{ d: 3, s: 0, len: 4 }, { d: 5, s: 4, len: 4 }, { d: 3, s: 8, len: 6 }],
        [{ d: 6, s: 0, len: 8 }, { d: 5, s: 8, len: 6 }],
        [{ d: 4, s: 0, len: 3 }, { d: 4, s: 3, len: 3 }, { d: 5, s: 6, len: 4 }, { d: 5, s: 10, len: 4 }],
        [{ d: 6, s: 0, len: 6 }, { d: 6, s: 6, len: 4 }, { d: 5, s: 10, len: 4 }],
        [{ d: 1, s: 0, len: 8 }, { d: 2, s: 8, len: 2 }, { d: 3, s: 10, len: 4 }],
        [{ d: 1, s: 0, len: 14 }]
      ],
      lines: [
        '高举双手 向祢欢呼',
        '祢配得 一切的赞美',
        '祢的荣耀 充满全地',
        '我们同心 扬声歌唱',
        '高举双手 向祢欢呼',
        '祢的信实 直到万代',
        '愿祢名 被尊为大',
        '从今直到 永远'
      ]
    }
  ];

  var minus = {
    songIndex: 0,
    mode: 'full',
    playing: false,
    bar: 0,
    total: 8
  };

  function minusState() {
    return {
      songIndex: minus.songIndex,
      song: SONGS[minus.songIndex],
      mode: minus.mode,
      playing: minus.playing,
      bar: minus.bar,
      total: minus.total
    };
  }

  function setSong(i) {
    minus.songIndex = Math.max(0, Math.min(SONGS.length - 1, i));
    minus.bar = 0;
    stopMinus();
    CB.onMinus(minusState());
  }

  function setMinusMode(m) {
    minus.mode = m;
    CB.onMinus(minusState());
    if (minus.playing) { stopMinus(); }
  }

  function buildSongBars(song) {
    var ki = keyIndex();
    var baseOct = T.keyByIndex(ki).pc > 5 ? 48 : 60;
    var h = headroom();
    var bars = [];

    for (var i = 0; i < song.prog.length; i++) {
      var deg = song.prog[i];
      var chord = T.chordFor(deg, ki, 'triad', 'none');
      var v = T.buildVoicing(chord, 'open');

      var melody = (song.melody[i] || []).map(function (n) {
        return {
          s: Math.max(0, Math.floor(n.s * h)),
          len: Math.max(1, Math.floor(n.len * h)),
          midi: baseOct + T.keyByIndex(ki).pc + T.SCALE[T.mod(n.d - 1, 7)],
          vel: 0.52
        };
      });

      bars.push({ chord: v, melody: melody, deg: deg, label: chord.degreeLabel });
    }
    return bars;
  }

  function playMinus() {
    AudioEngine.init().then(function () {
      if (!AudioEngine.isReady()) { CB.toast('音频引擎未就绪'); return; }
      var song = SONGS[minus.songIndex];
      var bars = buildSongBars(song);
      minus.total = bars.length;
      minus.bar = 0;
      minus.playing = true;

      var showPiano = minus.mode === 'full';
      var showMelody = minus.mode !== 'drums';

      AudioEngine.startSequence({
        bars: bars,
        style: 'arp',
        loop: false,
        bpm: bpm(),
        piano: showPiano,
        melody: showMelody,
        drums: true,
        click: false,
        onBar: function (i) {
          minus.bar = i;
          CB.onMinus(minusState());
        },
        onNote: function (m, ms) { CB.flashKey(m, ms); },
        onEnd: function () {
          minus.playing = false;
          minus.bar = 0;
          CB.onMinus(minusState());
        }
      });
      CB.onMinus(minusState());
    });
  }

  function stopMinus() {
    AudioEngine.stopSequence();
    minus.playing = false;
    minus.bar = 0;
    CB.onMinus(minusState());
  }

  /* ============================================================
     四、16 小节情绪推进提词器
     ============================================================ */
  var FLOW = [
    { sec: '主歌', deg: 1, ext: 'triad', style: 'pad', tip: '左手单音铺底 pp，右手只留 1 与 5' },
    { sec: '主歌', deg: 5, ext: 'sus4', style: 'pad', tip: '5sus4 → 5，制造轻微的悬念' },
    { sec: '主歌', deg: 6, ext: 'triad', style: 'pad', tip: '6m 用第一转位，右手轻触高音' },
    { sec: '主歌', deg: 4, ext: 'add9', style: 'pad', tip: '4add9 开放排列，留白比音符更重要' },
    { sec: '预副歌', deg: 4, ext: 'triad', style: 'arp', tip: '进入八分分解，音量推到 mp' },
    { sec: '预副歌', deg: 5, ext: 'sus4', style: 'arp', tip: '5sus4 → 5 推进，鼓点加入' },
    { sec: '预副歌', deg: 3, ext: 'triad', style: 'arp', tip: '3m 保持张力，不要急着解决' },
    { sec: '预副歌', deg: 6, ext: 'add9', style: 'arp', tip: '6m(add9) 情绪抬升到 mf' },
    { sec: '副歌', deg: 4, ext: 'triad', style: 'pulse', tip: '副歌饱满柱式 mf，左手根音+五度' },
    { sec: '副歌', deg: 5, ext: 'triad', style: 'pulse', tip: '加入切分节奏，右手高八度' },
    { sec: '副歌', deg: 3, ext: 'triad', style: 'pulse', tip: '3m 与 6m 对答，保持颗粒感' },
    { sec: '副歌', deg: 6, ext: 'add9', style: 'pulse', tip: '推到 f，但留一口气给尾奏' },
    { sec: '尾奏', deg: 4, ext: 'maj7', style: 'pad', tip: '4maj7 渐慢，踏板延音' },
    { sec: '尾奏', deg: 4, ext: 'triad', style: 'pad', tip: '4m → 1 的解决，注意低音下行' },
    { sec: '尾奏', deg: 1, ext: 'add9', style: 'pad', tip: '1(add9) 长音，右手只按 3 与 9' },
    { sec: '尾奏', deg: 1, ext: 'triad', style: 'pad', tip: '渐弱至 pp，让会众自己唱完' }
  ];

  var flow = { playing: false, bar: 0, total: 16 };

  function flowState() {
    return { playing: flow.playing, bar: flow.bar, total: flow.total };
  }

  function buildFlowBars() {
    var ki = keyIndex();
    return FLOW.map(function (f) {
      var quality = T.DEG_QUALITY[f.deg - 1];
      var chord;
      // 尾奏第 14 小节用同主音小和弦 4m 制造色彩
      if (f.tip.indexOf('4m →') === 0) chord = T.customChord(4, 'min', 'six', ki, 'none');
      else chord = T.customChord(f.deg, quality, f.ext, ki, 'none');
      var v = T.buildVoicing(chord, f.style === 'pulse' ? 'block' : 'open');
      return { chord: v, style: f.style, chordName: chord.name, degree: chord.degreeLabel, tip: f.tip };
    });
  }

  function playFlow() {
    AudioEngine.init().then(function () {
      if (!AudioEngine.isReady()) { CB.toast('音频引擎未就绪'); return; }
      var bars = buildFlowBars();
      flow.playing = true;
      flow.bar = 0;
      flow.total = bars.length;

      AudioEngine.startSequence({
        bars: bars,
        style: 'pad',
        loop: false,
        bpm: bpm(),
        piano: true,
        melody: false,
        drums: true,
        click: false,
        onBar: function (i) {
          flow.bar = i;
          CB.onFlow(flowState());
        },
        onNote: function (m, ms) { CB.flashKey(m, ms); },
        onEnd: function () {
          flow.playing = false;
          flow.bar = 0;
          CB.onFlow(flowState());
        }
      });
      CB.onFlow(flowState());
    });
  }

  function stopFlow() {
    AudioEngine.stopSequence();
    flow.playing = false;
    flow.bar = 0;
    CB.onFlow(flowState());
  }

  /* ============================================================
     五、2 小节加花 + 自动提速
     ============================================================ */
  var LICKS = [
    {
      id: 'l1',
      name: '1 → 5/7 → 6m → 6m/5',
      desc: '最经典的敬拜下行连接',
      chords: [
        { deg: 1, q: 'maj', ext: 'triad', slash: 'none' },
        { deg: 5, q: 'maj', ext: 'triad', slash: '7' },
        { deg: 6, q: 'min', ext: 'triad', slash: 'none' },
        { deg: 6, q: 'min', ext: 'triad', slash: '5' }
      ]
    },
    {
      id: 'l2',
      name: '4 → 4/5 → 5 → 1',
      desc: '副歌前的推力上行',
      chords: [
        { deg: 4, q: 'maj', ext: 'add9', slash: 'none' },
        { deg: 4, q: 'maj', ext: 'triad', slash: '5' },
        { deg: 5, q: 'maj', ext: 'triad', slash: 'none' },
        { deg: 1, q: 'maj', ext: 'triad', slash: 'none' }
      ]
    },
    {
      id: 'l3',
      name: '4 → 4m6 → 1',
      desc: '借用同主音小和弦的眼泪转折',
      chords: [
        { deg: 4, q: 'maj', ext: 'triad', slash: 'none' },
        { deg: 4, q: 'min', ext: 'six', slash: 'none' },
        { deg: 1, q: 'maj', ext: 'add9', slash: 'none' },
        { deg: 1, q: 'maj', ext: 'triad', slash: 'none' }
      ]
    }
  ];

  var lick = {
    index: 0,
    playing: false,
    loops: 0,
    ramp: true,
    bpmNow: 76,
    bar: 0
  };

  function lickState() {
    return {
      index: lick.index,
      licks: LICKS,
      playing: lick.playing,
      loops: lick.loops,
      ramp: lick.ramp,
      bpm: lick.bpmNow,
      bar: lick.bar
    };
  }

  function setLick(i) {
    lick.index = Math.max(0, Math.min(LICKS.length - 1, i));
    stopLick();
    CB.onLick(lickState());
  }

  function setRamp(on) {
    lick.ramp = !!on;
    CB.onLick(lickState());
  }

  function buildLickBars() {
    var ki = keyIndex();
    var l = LICKS[lick.index];
    var bars = [];
    for (var b = 0; b < 2; b++) {
      var a = l.chords[b * 2];
      var c = l.chords[b * 2 + 1];
      var va = T.buildVoicing(T.customChord(a.deg, a.q, a.ext, ki, a.slash), 'open');
      var vc = T.buildVoicing(T.customChord(c.deg, c.q, c.ext, ki, c.slash), 'open');
      bars.push({ chord: va, chord2: vc, labelA: a, labelC: c });
    }
    return bars;
  }

  function playLick() {
    AudioEngine.init().then(function () {
      if (!AudioEngine.isReady()) { CB.toast('音频引擎未就绪'); return; }
      var bars = buildLickBars();
      lick.playing = true;
      lick.loops = 0;
      lick.bpmNow = bpm();
      lick.bar = 0;

      AudioEngine.startSequence({
        bars: bars,
        style: 'arp',
        loop: true,
        bpm: lick.bpmNow,
        piano: true,
        melody: false,
        drums: true,
        click: true,
        onBar: function (i) {
          lick.bar = i;
          CB.onLick(lickState());
        },
        onNote: function (m, ms) { CB.flashKey(m, ms); },
        onLoop: function () {
          lick.loops++;
          if (lick.ramp && lick.loops % 2 === 0 && lick.bpmNow < 140) {
            lick.bpmNow = Math.min(140, lick.bpmNow + 5);
            AudioEngine.setSeqBpm(lick.bpmNow);
            CB.toast('提速 +5 → ' + lick.bpmNow + ' BPM');
          }
          CB.onLick(lickState());
        }
      });
      CB.onLick(lickState());
    });
  }

  function stopLick() {
    AudioEngine.stopSequence();
    lick.playing = false;
    lick.bar = 0;
    CB.onLick(lickState());
  }

  /* ============================================================
     对外 API
     ============================================================ */
  return {
    init: init,
    // ear
    setEarMode: setEarMode,
    earAnchor: earAnchor,
    earReplay: earReplay,
    earNext: earNext,
    earAnswer: earAnswer,
    earReset: earReset,
    earState: earState,
    // flash
    setFlashOption: setFlashOption,
    startFlash: startFlash,
    stopFlash: stopFlash,
    flashNoteOn: flashNoteOn,
    flashState: flashState,
    // minus
    setSong: setSong,
    setMinusMode: setMinusMode,
    playMinus: playMinus,
    stopMinus: stopMinus,
    minusState: minusState,
    songs: SONGS,
    // flow
    playFlow: playFlow,
    stopFlow: stopFlow,
    flowState: flowState,
    flowData: FLOW,
    flowBars: function () { return buildFlowBars(); },
    // lick
    licks: LICKS,
    setLick: setLick,
    setRamp: setRamp,
    playLick: playLick,
    stopLick: stopLick,
    lickState: lickState,
    // utils
    tonicMidi: tonicMidi,
    mtoName: mtoName
  };
})();
