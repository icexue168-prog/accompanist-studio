/* ============================================================
   theory.js — 乐理引擎
   1. 12 音 / 12 大调基础数据
   2. 顺阶和弦映射（含 add9 / sus4 / maj7 / 斜杠低音）
   3. Voicing 排列算法（柱式 / 开放 / 平滑声部连接）
   4. 实时按键和弦反查（2 音以上）
   ============================================================ */
window.Theory = (function () {
  'use strict';

  /* ---------- 1. 基础数据 ---------- */
  var SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  var FLAT  = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

  // 12 大调：name 为显示名，pc 为音级，flats 决定和弦拼写用降号还是升号
  var KEYS = [
    { name: 'C',  pc: 0,  flats: false, label: 'C Major'  },
    { name: 'Db', pc: 1,  flats: true,  label: 'Db Major' },
    { name: 'D',  pc: 2,  flats: false, label: 'D Major'  },
    { name: 'Eb', pc: 3,  flats: true,  label: 'Eb Major' },
    { name: 'E',  pc: 4,  flats: false, label: 'E Major'  },
    { name: 'F',  pc: 5,  flats: true,  label: 'F Major'  },
    { name: 'F#', pc: 6,  flats: false, label: 'F# Major' },
    { name: 'G',  pc: 7,  flats: false, label: 'G Major'  },
    { name: 'Ab', pc: 8,  flats: true,  label: 'Ab Major' },
    { name: 'A',  pc: 9,  flats: false, label: 'A Major'  },
    { name: 'Bb', pc: 10, flats: true,  label: 'Bb Major' },
    { name: 'B',  pc: 11, flats: false, label: 'B Major'  }
  ];

  var SCALE = [0, 2, 4, 5, 7, 9, 11];          // 大调音阶半音
  var DEG_QUALITY = ['maj', 'min', 'min', 'maj', 'maj', 'min', 'dim'];
  var DEG_TEXT = ['1', '2m', '3m', '4', '5', '6m', '7dim'];
  var WHITE_KEYS = [0, 2, 4, 5, 7, 9, 11];

  function mod(n, m) { return ((n % m) + m) % m; }
  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }

  function keyByIndex(i) { return KEYS[mod(i, 12)]; }
  function keyIndexOfName(name) {
    for (var i = 0; i < KEYS.length; i++) if (KEYS[i].name === name) return i;
    return 0;
  }
  function pcName(pc, flats) { return (flats ? FLAT : SHARP)[mod(pc, 12)]; }
  function midiToPc(midi) { return mod(midi, 12); }
  function midiToName(midi, flats) {
    return pcName(midi, flats) + (Math.floor(midi / 12) - 1);
  }

  /* ---------- 2. 顺阶和弦 ---------- */
  function chordIntervals(quality, ext) {
    var base;
    if (quality === 'min') base = [0, 3, 7];
    else if (quality === 'dim') base = [0, 3, 6];
    else base = [0, 4, 7];

    if (ext === 'add9') return base.concat([14]);
    if (ext === 'sus4') {
      if (quality === 'dim') return [0, 5, 6];
      return [0, 5, 7];
    }
    if (ext === 'maj7') {
      if (quality === 'maj') return [0, 4, 7, 11];
      if (quality === 'min') return [0, 3, 7, 10];
      return [0, 3, 6, 10];
    }
    if (ext === 'six') {
      if (quality === 'min') return [0, 3, 7, 9];
      return [0, 4, 7, 9];
    }
    return base;
  }

  function chordSuffix(quality, ext) {
    if (ext === 'add9') return quality === 'min' ? 'm(add9)' : (quality === 'dim' ? 'dim(add9)' : 'add9');
    if (ext === 'sus4') return 'sus4';
    if (ext === 'maj7') return quality === 'maj' ? 'maj7' : (quality === 'min' ? 'm7' : 'm7b5');
    if (ext === 'six') return quality === 'min' ? 'm6' : '6';
    return quality === 'maj' ? '' : (quality === 'min' ? 'm' : 'dim');
  }

  function degreeLabel(deg, quality, ext) {
    var q = quality === 'min' ? 'm' : (quality === 'dim' ? 'dim' : '');
    if (ext === 'add9') return String(deg) + q + 'add9';
    if (ext === 'sus4') return String(deg) + 'sus4';
    if (ext === 'maj7') return String(deg) + (quality === 'maj' ? 'maj7' : 'm7');
    if (ext === 'six') return String(deg) + (quality === 'min' ? 'm6' : '6');
    return String(deg) + q;
  }

  /**
   * 构造任意和弦（可用于借用和弦，如 4m6）
   * @param {number} deg 1..7 相对当前调的音级
   * @param {string} quality maj|min|dim
   * @param {string} ext triad|add9|sus4|maj7|six
   * @param {number} keyIndex 0..11
   * @param {string|null} slash 'none'|'1/3'|'4/5'|'5/7' 斜杠低音取和弦的几音
   */
  function customChord(deg, quality, ext, keyIndex, slash) {
    var key = keyByIndex(keyIndex);
    var rootPc = mod(key.pc + SCALE[mod(deg - 1, 7)], 12);
    var iv = chordIntervals(quality, ext);
    var suffix = chordSuffix(quality, ext);
    var pcs = iv.map(function (i) { return mod(rootPc + i, 12); });

    // 斜杠低音：换成该和弦的三音 / 五音 / 七音（无七音时退回三音）
    var bassPc = null;
    if (slash && slash !== 'none') {
      var str = String(slash);
      var which = str.indexOf('/') >= 0 ? str.split('/')[1] : str;
      var idx = parseInt(which, 10);
      var cand = null;
      if (idx === 3) {
        if (iv.indexOf(4) >= 0) cand = 4;
        else if (iv.indexOf(3) >= 0) cand = 3;
        else cand = 5;
      } else if (idx === 5) {
        cand = 7;
      } else if (idx === 7) {
        if (iv.indexOf(11) >= 0) cand = 11;
        else if (iv.indexOf(10) >= 0) cand = 10;
        else cand = iv.indexOf(4) >= 0 ? 4 : (iv.indexOf(3) >= 0 ? 3 : 7);
      }
      if (cand !== null) bassPc = mod(rootPc + cand, 12);
    }

    var name = pcName(rootPc, key.flats) + suffix;
    if (bassPc !== null && bassPc !== rootPc) name += '/' + pcName(bassPc, key.flats);

    var degSafe = mod(deg - 1, 7) + 1;
    return {
      deg: degSafe,
      keyIndex: keyIndex,
      rootPc: rootPc,
      quality: quality,
      ext: ext,
      suffix: suffix,
      slash: slash || 'none',
      bassPc: bassPc,
      intervals: iv,
      pcs: pcs,
      name: name,
      degreeLabel: degreeLabel(degSafe, quality, ext)
    };
  }

  /**
   * 取顺阶和弦
   * @param {number} deg 1..7
   * @param {number} keyIndex 0..11
   * @param {string} ext triad|add9|sus4|maj7|six
   * @param {string|null} slash '3'|'5'|'7' 斜杠低音所在级数
   */
  function chordFor(deg, keyIndex, ext, slash) {
    return customChord(deg, DEG_QUALITY[mod(deg - 1, 7)], ext || 'triad', keyIndex, slash);
  }

  function diatonicChords(keyIndex, ext) {
    var out = [];
    for (var d = 1; d <= 7; d++) out.push(chordFor(d, keyIndex, ext || 'triad', 'none'));
    return out;
  }

  /* ---------- 3. Voicing 排列 ---------- */

  // 取指定音区内的最低同音级
  function bassInRange(pc, lo, hi) {
    var m = lo + mod(pc - lo, 12);
    while (m > hi) m -= 12;
    return m;
  }

  function normalizeRight(notes, lo, hi) {
    var shift = 0;
    var guard = 0;
    while (Math.max.apply(null, notes) + shift > hi && guard++ < 8) shift -= 12;
    while (Math.min.apply(null, notes) + shift < lo && guard++ < 8) shift += 12;
    return notes.map(function (n) { return n + shift; });
  }

  function avg(arr) {
    if (!arr || !arr.length) return 64;
    return arr.reduce(function (a, b) { return a + b; }, 0) / arr.length;
  }

  // 以某个和弦音为最低音，向上堆叠全部和弦音
  function buildStack(startMidi, pcs) {
    var stack = [startMidi];
    var cur = startMidi;
    var startIdx = pcs.indexOf(mod(startMidi, 12));
    for (var k = 1; k < pcs.length; k++) {
      var pc = pcs[(startIdx + k) % pcs.length];
      var n = cur + 1;
      var guard = 0;
      while (mod(n, 12) !== pc && guard++ < 14) n++;
      stack.push(n);
      cur = n;
    }
    return stack;
  }

  function blockVoicing(chord) {
    var bass = chord.bassPc !== null
      ? bassInRange(chord.bassPc, 38, 50)
      : bassInRange(chord.rootPc, 40, 51);

    var base = 60 + chord.rootPc;
    var rh = chord.intervals.map(function (i) { return base + i; });
    rh = normalizeRight(rh, 56, 81);

    return { left: [bass], right: rh };
  }

  function openVoicing(chord) {
    var bass = chord.bassPc !== null
      ? bassInRange(chord.bassPc, 38, 50)
      : bassInRange(chord.rootPc, 40, 51);
    var fifth = bass + 7;

    var iv = chord.intervals;
    var thirdIv = 4;
    if (chord.quality === 'min') thirdIv = 3;
    else if (chord.quality === 'dim') thirdIv = 3;
    // sus4 没有三音，用四度音充当色彩音
    if (iv.indexOf(4) < 0 && iv.indexOf(3) < 0) thirdIv = 5;

    var seventhIv = iv.indexOf(11) >= 0 ? 11 : (iv.indexOf(10) >= 0 ? 10 : null);
    var ninthIv = iv.indexOf(14) >= 0 ? 14 : null;

    var r = 60 + chord.rootPc;
    var th = r + thirdIv;
    var mid = seventhIv !== null ? r + seventhIv : r + 7;
    var top = ninthIv !== null ? r + ninthIv : (seventhIv !== null ? r + 19 : r + 12);

    // 右手最高音不越过 B5：整组按八度下移；三音过低则回补一个八度
    var shift = -12 * Math.max(0, Math.ceil((top - 81) / 12));
    if (th + shift < 56) shift += 12;
    th += shift; mid += shift; top += shift;

    if (mid <= th) mid += 12;
    if (top <= mid) top += 12;

    return { left: [bass, fifth], right: [th, mid, top] };
  }

  function smoothVoicing(chord, prevAll) {
    var ordered = chord.intervals.slice().sort(function (a, b) { return a - b; });
    var pcs = ordered.map(function (i) { return mod(chord.rootPc + i, 12); });
    var target = prevAll && prevAll.length ? avg(prevAll) : 64;

    var best = null;
    var bestScore = Infinity;

    for (var start = 54; start <= 66; start++) {
      if (pcs.indexOf(mod(start, 12)) < 0) continue;
      var stack = buildStack(start, pcs);
      if (Math.max.apply(null, stack) > 83) continue;
      if (Math.min.apply(null, stack) < 52) continue;

      var score = Math.abs(avg(stack) - target) * 1.6;
      if (prevAll && prevAll.length) {
        stack.forEach(function (n) {
          var min = Infinity;
          prevAll.forEach(function (p) { min = Math.min(min, Math.abs(n - p)); });
          score += min;
        });
      } else {
        score += Math.abs(stack[0] - 60) * 0.8;
      }
      // 轻微偏好 3~4 音、间距均匀的排布
      if (stack.length !== 3 && stack.length !== 4) score += 16;

      if (score < bestScore) { bestScore = score; best = stack; }
    }

    if (!best) best = smoothVoicing(chord, null).right;

    var bass;
    if (chord.bassPc !== null) {
      bass = bassInRange(chord.bassPc, 36, 50);
    } else {
      // 根音尽量贴近上一轮左手位置
      var prevBass = prevAll && prevAll.length ? Math.min.apply(null, prevAll) : 48;
      bass = 40 + mod(chord.rootPc - 40, 12);
      while (bass - 12 >= 36 && Math.abs(bass - 12 - prevBass) < Math.abs(bass - prevBass)) bass -= 12;
      while (bass + 12 <= 52 && Math.abs(bass + 12 - prevBass) < Math.abs(bass - prevBass)) bass += 12;
    }

    return { left: [bass], right: best };
  }

  /**
   * @param {object} chord chordFor 的结果
   * @param {string} style block|open|smooth
   * @param {number[]} prevAll 上一次的完整音符（用于平滑连接）
   */
  function buildVoicing(chord, style, prevAll) {
    var v;
    if (style === 'open') v = openVoicing(chord);
    else if (style === 'smooth') v = smoothVoicing(chord, prevAll || null);
    else v = blockVoicing(chord);

    var all = v.left.concat(v.right)
      .filter(function (n, i, arr) { return arr.indexOf(n) === i; })
      .sort(function (a, b) { return a - b; });

    return { left: v.left, right: v.right, all: all, style: style };
  }

  /* ---------- 4. 实时和弦反查 ---------- */

  // 由具体到宽泛排列，先匹配更完整的和弦
  var TEMPLATES = [
    { iv: [0, 2, 4, 7, 11], suf: 'maj9',  zh: '大九和弦' },
    { iv: [0, 2, 4, 7, 10], suf: '9',     zh: '属九和弦' },
    { iv: [0, 2, 3, 7, 10], suf: 'm9',    zh: '小九和弦' },
    { iv: [0, 3, 6, 9],     suf: 'dim7',  zh: '减七和弦' },
    { iv: [0, 3, 6, 10],    suf: 'm7b5',  zh: '半减七和弦' },
    { iv: [0, 4, 7, 11],    suf: 'maj7',  zh: '大七和弦' },
    { iv: [0, 3, 7, 10],    suf: 'm7',    zh: '小七和弦' },
    { iv: [0, 4, 7, 10],    suf: '7',     zh: '属七和弦' },
    { iv: [0, 5, 7, 10],    suf: '7sus4', zh: '属七挂四' },
    { iv: [0, 2, 4, 7],     suf: 'add9',  zh: '加九和弦' },
    { iv: [0, 2, 3, 7],     suf: 'm(add9)', zh: '小加九' },
    { iv: [0, 4, 7, 9],     suf: '6',     zh: '大六和弦' },
    { iv: [0, 3, 7, 9],     suf: 'm6',    zh: '小六和弦' },
    { iv: [0, 3, 6],        suf: 'dim',   zh: '减三和弦' },
    { iv: [0, 2, 7],        suf: 'sus2',  zh: '挂二和弦' },
    { iv: [0, 5, 7],        suf: 'sus4',  zh: '挂四和弦' },
    { iv: [0, 3, 7],        suf: 'm',     zh: '小三和弦' },
    { iv: [0, 4, 7],        suf: '',      zh: '大三和弦' },
    { iv: [0, 5, 6],        suf: 'dim',   zh: '减三和弦' },
    { iv: [0, 7],           suf: '5',     zh: '五度强力和弦' }
  ];

  var INTERVAL_ZH = {
    0: '纯一度', 1: '小二度', 2: '大二度', 3: '小三度', 4: '大三度',
    5: '纯四度', 6: '增四度', 7: '纯五度', 8: '小六度', 9: '大六度',
    10: '小七度', 11: '大七度'
  };

  // 某个音级相对主音的位置 → 级数（含升降号）
  function degreeOfPc(pc, keyIndex) {
    var keyPc = keyByIndex(keyIndex).pc;
    var rel = mod(pc - keyPc, 12);
    var i = SCALE.indexOf(rel);
    if (i >= 0) return { deg: i + 1, acc: '' };
    if (SCALE.indexOf(rel - 1) >= 0) return { deg: SCALE.indexOf(rel - 1) + 1, acc: '#' };
    if (SCALE.indexOf(rel + 1) >= 0) return { deg: SCALE.indexOf(rel + 1) + 1, acc: 'b' };
    return { deg: 0, acc: '' };
  }

  function fullDegreeLabel(rootPc, suffix, keyIndex) {
    var d = degreeOfPc(rootPc, keyIndex);
    if (!d.deg) return '';
    // 七 / 九 / 五度用括号包住，避免和级数数字粘连成一个数
    var tail = suffix;
    if (tail === '5') tail = '(5)';
    else if (tail === '7') tail = '(7)';
    else if (tail === '9') tail = '(9)';
    return d.acc + d.deg + tail;
  }

  /**
   * 实时和弦反查
   * @param {number[]} midis 当前按下的 MIDI 音高（任意顺序）
   * @param {number} keyIndex
   */
  function identifyChord(midis, keyIndex) {
    var uniq = [];
    midis.forEach(function (m) { if (uniq.indexOf(m) < 0) uniq.push(m); });
    uniq.sort(function (a, b) { return a - b; });
    if (!uniq.length) return null;

    var flats = keyByIndex(keyIndex).flats;
    var bassMidi = uniq[0];
    var pcs = [];
    uniq.forEach(function (m) { if (pcs.indexOf(midiToPc(m)) < 0) pcs.push(midiToPc(m)); });

    // 单音
    if (uniq.length === 1) {
      var d1 = degreeOfPc(pcs[0], keyIndex);
      return {
        name: midiToName(bassMidi, flats),
        rootPc: pcs[0],
        suffix: '',
        degreeLabel: d1.deg ? (d1.acc + d1.deg) : '',
        zh: '单音',
        notes: [midiToName(bassMidi, flats)],
        matched: true,
        isSingle: true
      };
    }

    var matches = [];
    pcs.forEach(function (root) {
      var set = pcs.map(function (p) { return mod(p - root, 12); });
      TEMPLATES.forEach(function (t) {
        if (t.iv.length !== set.length) return;
        var ok = t.iv.every(function (x) { return set.indexOf(x) >= 0; });
        if (!ok) return;
        var isBassRoot = mod(root, 12) === mod(bassMidi, 12);
        var score = t.iv.length * 12 + (isBassRoot ? 46 : 0);
        matches.push({ root: root, tpl: t, isBassRoot: isBassRoot, score: score });
      });
    });

    if (!matches.length) {
      // 无法构成和弦：按音程描述
      var ivs = [];
      for (var i = 0; i < uniq.length; i++) {
        for (var j = i + 1; j < uniq.length; j++) {
          ivs.push(mod(uniq[j] - uniq[i], 12));
        }
      }
      var zh = uniq.length === 2 ? (INTERVAL_ZH[ivs[0]] || '音程') : '音簇';
      return {
        name: uniq.map(function (m) { return midiToName(m, flats); }).join(' '),
        rootPc: midiToPc(bassMidi),
        suffix: '',
        degreeLabel: '',
        zh: zh,
        notes: uniq.map(function (m) { return midiToName(m, flats); }),
        matched: false
      };
    }

    matches.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      return a.root - b.root;
    });

    var best = matches[0];
    var name = pcName(best.root, flats) + best.tpl.suf;
    if (!best.isBassRoot) name += '/' + pcName(midiToPc(bassMidi), flats);

    return {
      name: name,
      rootPc: best.root,
      suffix: best.tpl.suf,
      degreeLabel: fullDegreeLabel(best.root, best.tpl.suf, keyIndex),
      zh: best.tpl.zh,
      notes: uniq.map(function (m) { return midiToName(m, flats); }),
      bassNote: midiToName(bassMidi, flats),
      matched: true,
      isBassRoot: best.isBassRoot
    };
  }

  /* ---------- 辅助 ---------- */
  function scaleMidi(keyIndex, deg, octave) {
    var keyPc = keyByIndex(keyIndex).pc;
    return (octave + 1) * 12 + keyPc + SCALE[mod(deg - 1, 7)];
  }

  function chordPcs(chord) {
    return chord.intervals.map(function (i) { return mod(chord.rootPc + i, 12); });
  }

  // 判断两组音高集合是否等价（不计八度与排列）
  function samePitchSet(a, b) {
    var sa = {}, sb = {};
    a.forEach(function (m) { sa[midiToPc(m)] = true; });
    b.forEach(function (m) { sb[midiToPc(m)] = true; });
    var ka = Object.keys(sa), kb = Object.keys(sb);
    if (ka.length !== kb.length) return false;
    return ka.every(function (k) { return sb[k]; });
  }

  function isWhitePc(pc) { return WHITE_KEYS.indexOf(mod(pc, 12)) >= 0; }

  return {
    SHARP: SHARP,
    FLAT: FLAT,
    KEYS: KEYS,
    SCALE: SCALE,
    DEG_QUALITY: DEG_QUALITY,
    DEG_TEXT: DEG_TEXT,
    mod: mod,
    clamp: clamp,
    keyByIndex: keyByIndex,
    keyIndexOfName: keyIndexOfName,
    pcName: pcName,
    midiToPc: midiToPc,
    midiToName: midiToName,
    chordIntervals: chordIntervals,
    chordSuffix: chordSuffix,
    chordFor: chordFor,
    customChord: customChord,
    diatonicChords: diatonicChords,
    buildVoicing: buildVoicing,
    identifyChord: identifyChord,
    degreeOfPc: degreeOfPc,
    scaleMidi: scaleMidi,
    chordPcs: chordPcs,
    samePitchSet: samePitchSet,
    isWhitePc: isWhitePc,
    bassInRange: bassInRange
  };
})();
