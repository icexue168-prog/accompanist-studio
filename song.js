/* ============================================================
   song.js — 简谱 DSL 解析与跟弹编排
   兼容「识谱工作台」(2026-12-02-16-09-22) 导出的谱面源码：
     Title: 曲名 / Key: 1=C / Time: 4/4 / BPM: 76
     [Am7]3 5 6 5 | [F]2 1 6, - |
     L: 歌词
   音符 token： [和弦] 升降号 数字(0 休止 / - 延音) 八度点 附点 下划线
   ============================================================ */
window.SongLib = (function () {
  'use strict';

  var SCALE = [0, 2, 4, 5, 7, 9, 11];
  var NOTE_PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  var FLAT_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
  var SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

  function mod(n, m) { return ((n % m) + m) % m; }

  function pcName(pc, flats) {
    return (flats ? FLAT_NAMES : SHARP_NAMES)[mod(pc, 12)];
  }

  /* ---------- 调号 ---------- */
  function parseKey(raw) {
    var s = String(raw || '').replace(/^1\s*=\s*/, '').trim();
    var m = s.match(/^([#b]?)([A-Ga-g])$/);
    if (!m) return { semi: 0, name: 'C' };
    var pc = NOTE_PC[m[2].toUpperCase()];
    if (m[1] === '#') pc = mod(pc + 1, 12);
    if (m[1] === 'b') pc = mod(pc - 1, 12);
    return { semi: pc, name: pcName(pc, m[1] === 'b') };
  }

  /* ---------- 和弦符号 ---------- */
  // 和弦写法是「字母在前」：Bb / F#m / G/B（兼容 bB 这种前缀写法）
  var CHORD_RE = /^([A-Ga-g][#b]?)([^/]*)(?:\/([A-Ga-g][#b]?))?$/;

  function noteToPc(n) {
    var str = String(n || '').trim();
    if (!str) return null;
    var acc = '';
    var letter;
    if (str.length >= 2 && (str[0] === '#' || str[0] === 'b') && /[A-Ga-g]/.test(str[1])) {
      acc = str[0];
      letter = str[1].toUpperCase();
    } else {
      letter = str[0].toUpperCase();
      acc = str[1] === '#' || str[1] === 'b' ? str[1] : '';
    }
    var pc = NOTE_PC[letter];
    if (pc === undefined) return null;
    if (acc === '#') pc = mod(pc + 1, 12);
    if (acc === 'b') pc = mod(pc - 1, 12);
    return pc;
  }

  function transposeChord(sym, semis, flats) {
    if (!sym) return '';
    if (!semis) return sym;
    var m = String(sym).trim().match(CHORD_RE);
    if (!m) return sym;
    var pc = noteToPc(m[1]);
    if (pc === null) return sym;
    var root = pcName(mod(pc + semis, 12), flats);
    var bass = m[3] ? '/' + pcName(mod(noteToPc(m[3]) + semis, 12), flats) : '';
    return root + (m[2] || '') + bass;
  }

  // 和弦根音的半音（用于级数换算）
  function chordRootPc(sym) {
    var m = String(sym || '').trim().match(CHORD_RE);
    if (!m) return null;
    return noteToPc(m[1]);
  }

  /* ---------- 解析 ---------- */
  var TOKEN_RE = /(?:\[([^\]]+)\])?\s*([#b]?)([0-7\-])(['`,]*)(\.?)(_{0,2})/g;

  function emptySong() {
    return {
      title: '未命名练习',
      keyRaw: '1=C',
      keySemi: 0,
      keyName: 'C',
      timeSig: '4/4',
      beats: 4,
      bpm: 76,
      measures: [],
      octaveShift: 0,
      warnings: []
    };
  }

  function parse(text) {
    var song = emptySong();
    var lines = String(text || '').split(/\r?\n/);
    var rows = [];
    var lastRow = null;

    lines.forEach(function (rawLine) {
      var line = rawLine.trim();
      if (!line) return;

      if (/^Title:/i.test(line)) {
        song.title = line.replace(/^Title:\s*/i, '').trim() || song.title;
        return;
      }
      if (/^Key:/i.test(line)) {
        var k = parseKey(line.replace(/^Key:\s*/i, ''));
        song.keySemi = k.semi;
        song.keyName = k.name;
        song.keyRaw = '1=' + k.name;
        return;
      }
      if (/^Time:/i.test(line)) {
        var t = line.replace(/^Time:\s*/i, '').trim();
        var tm = t.match(/^(\d+)\/(\d+)$/);
        if (tm) {
          song.timeSig = t;
          song.beats = parseInt(tm[1], 10) * (4 / parseInt(tm[2], 10));
        }
        return;
      }
      if (/^BPM:/i.test(line)) {
        var b = parseInt(line.replace(/^BPM:\s*/i, '').trim(), 10);
        if (b >= 40 && b <= 240) song.bpm = b;
        return;
      }
      if (/^(L:|词\d*:)/i.test(line)) {
        var txt = line.replace(/^(L:|词\d*:)\s*/i, '').replace(/\s+/g, '');
        if (lastRow && !lastRow.lyric) lastRow.lyric = txt;
        return;
      }
      if (/^(Chord|C:)/i.test(line)) return; // 和弦独立行暂不处理

      var row = { measures: [], lyric: '' };
      var parts = line.split(/(\|:|:\||\|\||\|)/);
      var cur = [];
      var pendingBar = '';

      parts.forEach(function (part) {
        var p = part.trim();
        if (!p) return;
        if (p === '|:' || p === ':|' || p === '||' || p === '|') {
          if (cur.length > 0) {
            row.measures.push({ tokens: cur });
            cur = [];
          }
          return;
        }
        var m;
        TOKEN_RE.lastIndex = 0;
        while ((m = TOKEN_RE.exec(p)) !== null) {
          var acc = m[2] || '';
          var digit = m[3];
          var octMarks = m[4] || '';
          var dotted = m[5] === '.';
          var under = m[6] || '';
          var octave = 0;
          for (var i = 0; i < octMarks.length; i++) {
            if (octMarks[i] === "'") octave++;
            else octave--;
          }
          var beats = 1;
          if (under === '_') beats = 0.5;
          else if (under === '__') beats = 0.25;
          if (dotted) beats *= 1.5;

          cur.push({
            chord: m[1] ? m[1].trim() : '',
            acc: acc,
            digit: digit,
            octave: octave,
            dotted: dotted,
            beats: beats,
            lyric: ''
          });
          pendingBar = '';
        }
      });
      if (cur.length > 0) row.measures.push({ tokens: cur });

      if (row.measures.length) {
        rows.push(row);
        lastRow = row;
      }
    });

    if (!rows.length) {
      song.warnings.push('没有解析到任何小节，请检查是否包含 | 小节线与 1-7 数字');
      return song;
    }

    /* 歌词按 token 一一对位（简谱常见一字一音） */
    rows.forEach(function (row) {
      var chars = (row.lyric || '').replace(/[，。、！？；：,.!?;:·\s]/g, '').split('');
      if (!chars.length) return;
      var slots = [];
      row.measures.forEach(function (ms) {
        ms.tokens.forEach(function (tk) {
          if (tk.digit !== '-' && tk.digit !== '0') slots.push(tk);
        });
      });
      var N = chars.length;
      var K = row.measures.length;
      if (N <= K * 2) {
        // 字数不多：按小节分配（每小节 1~2 字），最贴近简谱「字在音下」的读法
        for (var i = 0; i < N; i++) {
          var mi = Math.floor(i * K / N);
          if (mi >= K) mi = K - 1;
          var ms = row.measures[mi];
          for (var t = 0; t < ms.tokens.length; t++) {
            var tk = ms.tokens[t];
            if (tk.digit !== '-' && tk.digit !== '0') { tk.lyric += chars[i]; break; }
          }
        }
      } else {
        // 字数多：按 token 均匀铺开
        var M = slots.length;
        for (var ci = 0; ci < N; ci++) {
          var si = Math.floor(ci * M / N);
          if (si >= M) si = M - 1;
          slots[si].lyric += chars[ci];
        }
      }
    });

    /* 摊平成小节 + 和弦前向填充 */
    var carry = '';
    var measureIdx = 0;
    rows.forEach(function (row) {
      row.measures.forEach(function (ms) {
        var found = '';
        ms.tokens.forEach(function (tk) { if (!found && tk.chord) found = tk.chord; });
        if (found) carry = found;
        var solfege = ms.tokens.map(function (tk) {
          if (tk.digit === '-') return '—';
          var dots = tk.octave > 0 ? new Array(tk.octave + 1).join("'") : (tk.octave < 0 ? new Array(-tk.octave + 1).join(',') : '');
          return tk.digit + dots;
        }).join(' ');
        var lyric = ms.tokens.map(function (tk) { return tk.lyric || ''; }).join('');
        var sum = ms.tokens.reduce(function (a, tk) { return a + tk.beats; }, 0);

        song.measures.push({
          index: measureIdx++,
          tokens: ms.tokens,
          rawChord: found || carry,
          solfege: solfege,
          lyric: lyric,
          beats: sum
        });
      });
      carry = carry; // 跨行延续和弦
    });

    /* 拍数校验（不足补空、超出裁剪） */
    var target = song.beats || 4;
    var off = 0;
    song.measures.forEach(function (ms) {
      if (Math.abs(ms.beats - target) > 0.01) {
        off++;
        ms.beatError = true;
      }
    });
    if (off) song.warnings.push(off + ' 个小节拍数与 ' + song.timeSig + ' 不一致');

    /* 旋律音域自动折返，避免超出钢琴键位 */
    var minM = 127, maxM = 0;
    song.measures.forEach(function (ms) {
      ms.tokens.forEach(function (tk) {
        if (tk.digit === '-' || tk.digit === '0') return;
        var deg = parseInt(tk.digit, 10) - 1;
        var acc = tk.acc === '#' ? 1 : (tk.acc === 'b' ? -1 : 0);
        var midi = 60 + song.keySemi + SCALE[deg] + acc + tk.octave * 12;
        if (midi < minM) minM = midi;
        if (midi > maxM) maxM = midi;
      });
    });
    if (maxM > 83) song.octaveShift = -12;
    else if (minM < 52) song.octaveShift = 12;

    return song;
  }

  /* ---------- 转成播放序列 ---------- */
  function toBars(song, semis) {
    var shift = (semis || 0) + (song.octaveShift || 0);
    return song.measures.map(function (ms, mi) {
      var melody = [];
      var step = 0;
      var lastNote = null;

      ms.tokens.forEach(function (tk) {
        var len = Math.max(1, Math.round(tk.beats * 4));
        if (tk.digit === '-') {
          if (lastNote) lastNote.len += len;      // 延音：拉长上一个音
        } else if (tk.digit === '0') {
          /* 休止 */
        } else {
          var deg = parseInt(tk.digit, 10) - 1;
          var acc = tk.acc === '#' ? 1 : (tk.acc === 'b' ? -1 : 0);
          var midi = 60 + song.keySemi + SCALE[deg] + acc + tk.octave * 12 + shift;
          lastNote = { s: step, midi: midi, len: len };
          melody.push(lastNote);
        }
        step += len;
      });

      return { melody: melody, chord: null, measure: mi };
    });
  }

  /* 拍点：底鼓踩 1、3 拍；节拍器打每一拍 */
  function kickSteps(beats) {
    var n = Math.round(beats) || 4;
    return [0, Math.floor(n / 2) * 4];
  }

  function clickSteps(beats) {
    var n = Math.round(beats) || 4;
    var out = [];
    for (var i = 0; i < n; i++) out.push(i * 4);
    return out;
  }

  /* ---------- 内置练习曲 ---------- */
  var SAMPLES = [
    {
      id: 'sample-dawn',
      name: '晨光练习曲',
      meta: '4/4 · 1-5-6m-4',
      text: [
        'Title: 晨光练习曲',
        'Key: 1=C',
        'Time: 4/4',
        'BPM: 76',
        '[C]3 5 6 5 | [G]5 3 2 - | [Am]1 3 5 3 | [F]2 1 6, - |',
        'L: 晨光落在',
        '[C]3 5 6 5 | [G]5 6 5 - | [F]2 3 2 1 | [C]1 - - - |',
        'L: 我心安静'
      ].join('\n')
    },
    {
      id: 'sample-evening',
      name: '晚祷',
      meta: '6/8 · 1-5-6m-4',
      text: [
        'Title: 晚祷',
        'Key: 1=F',
        'Time: 6/8',
        'BPM: 66',
        '[F]1_ 2_ 3_ 5_ 3_ 2_ | [C]2_ 3_ 5_ 3_ 2_ 1_ |',
        'L: 夜幕降临',
        '[Dm]6,_ 1_ 2_ 3_ 2_ 1_ | [Bb]2_ 3_ 5_ 6_ 5_ 3_ |',
        'L: 我心仍要',
        '[F]1_ 2_ 3_ 5_ 3_ 2_ | [C]2_ 3_ 5_ 3_ 2_ 1_ |',
        'L: 仰望祢的',
        '[Bb]6,_ 5,_ 3,_ 2,_ 1_ 2_ | [F]1 - - |',
        'L: 恩典够用'
      ].join('\n')
    },
    {
      id: 'sample-push',
      name: '推进练习',
      meta: '4/4 · 4-5-3m-6m',
      text: [
        'Title: 推进练习',
        'Key: 1=D',
        'Time: 4/4',
        'BPM: 84',
        '[G]5_ 5_ 3_ 5_ 6 5 | [A]5 6_ 5_ 3 2 |',
        'L: 我要向山',
        '[F#m]3_ 3_ 2_ 3_ 5 - | [Bm]2 3 2 1 |',
        'L: 举目仰望',
        '[G]5_ 5_ 6_ 5_ 3 1 | [A]6 5 3 5 |',
        'L: 我的帮助',
        '[Bm]2_ 3_ 5_ 3_ 2 1 | [G]1 - - - |',
        'L: 从何而来'
      ].join('\n')
    }
  ];

  function sampleText(id) {
    for (var i = 0; i < SAMPLES.length; i++) if (SAMPLES[i].id === id) return SAMPLES[i].text;
    return '';
  }

  return {
    parse: parse,
    toBars: toBars,
    transposeChord: transposeChord,
    chordRootPc: chordRootPc,
    parseKey: parseKey,
    pcName: pcName,
    kickSteps: kickSteps,
    clickSteps: clickSteps,
    samples: SAMPLES,
    sampleText: sampleText,
    mod: mod
  };
})();
