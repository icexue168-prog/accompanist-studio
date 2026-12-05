/* ============================================================
   app.js — UI 渲染 / 事件绑定 / 全局快捷键 / 本地存档
   ============================================================ */
(function () {
  'use strict';

  var T = window.Theory;
  var AE = window.AudioEngine;
  var PR = window.Practice;

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  /* 图标：优先 Lucide，若 CDN 不可达则用内置矢量兜底，保证界面永不出现空方块 */
  var ICON_FALLBACK = {
    'audio-waveform': '<path d="M3 12h2M7 8v8M11 5v14M15 9v6M19 11v2"/>',
    'layout-grid': '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
    'waves': '<path d="M2 7c2-2 4-2 6 0s4 2 6 0 4-2 6 0M2 12c2-2 4-2 6 0s4 2 6 0 4-2 6 0M2 17c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/>',
    'ear': '<path d="M6 9a6 6 0 1 1 12 0c0 3-2 4-3 6s-1 5-4 5-3-2-3-4"/><path d="M9 9a3 3 0 0 1 6 0"/>',
    'swords': '<path d="M15 4h5v5L9 20l-5-5L15 4Z"/><path d="M4 20l3-3M13 11l4 4"/>',
    'wind': '<path d="M3 8h9a3 3 0 1 0-3-3M3 12h13a3 3 0 1 1-3 3M3 16h7"/>',
    'activity': '<path d="M3 12h4l3-7 4 14 3-7h4"/>',
    'zap': '<path d="M13 2 4 14h6l-1 8 9-12h-6l1-8Z"/>',
    'music': '<path d="M9 18V6l10-2v12"/><circle cx="6" cy="18" r="3"/><circle cx="16" cy="16" r="3"/>',
    'drum': '<circle cx="12" cy="13" r="8"/><path d="M5 8l14 10M19 8 5 18"/>',
    'clock': '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    'play': '<path d="M7 4 20 12 7 20Z"/>',
    'square': '<rect x="5" y="5" width="14" height="14" rx="2"/>',
    'anchor': '<circle cx="12" cy="5" r="2.4"/><path d="M12 8v13M5 13a7 7 0 0 0 14 0M3 13h4M17 13h4"/>',
    'rotate-ccw': '<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/>',
    'skip-forward': '<path d="M5 4l10 8-10 8Z"/><path d="M19 4v16"/>',
    'list-music': '<path d="M3 6h10M3 10h10M3 14h7"/><circle cx="17" cy="16" r="2.5"/><path d="M19.5 16V7l2.6-1.2"/>',
    'upload': '<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>',
    'repeat': '<path d="M4 9V7a3 3 0 0 1 3-3h10l3 3"/><path d="M20 15v2a3 3 0 0 1-3 3H7l-3-3"/>',
    'youtube': '<rect x="2" y="6" width="20" height="12" rx="4"/><path d="M11 9.5l4 2.5-4 2.5Z"/>',
    'x': '<path d="M6 6l12 12M18 6L6 18"/>',
    'search': '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
    'file-text': '<path d="M6 3h8l4 4v14H6Z"/><path d="M14 3v4h4M9 12h6M9 16h6"/>',
    'external-link': '<path d="M14 4h6v6M20 4l-8 8"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
    '__default': '<circle cx="12" cy="12" r="8"/>'
  };

  function bootstrapIcons() {
    if (window.lucide && typeof lucide.createIcons === 'function') {
      try { lucide.createIcons(); return; } catch (e) { /* 走兜底 */ }
    }
    $$('[data-lucide]').forEach(function (el) {
      var name = el.getAttribute('data-lucide');
      if (el.tagName.toLowerCase() === 'svg') return;
      var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', '0 0 24 24');
      svg.setAttribute('class', 'lucide icon-fallback');
      svg.setAttribute('fill', 'none');
      svg.setAttribute('stroke', 'currentColor');
      svg.setAttribute('stroke-width', '1.8');
      svg.setAttribute('stroke-linecap', 'round');
      svg.setAttribute('stroke-linejoin', 'round');
      svg.innerHTML = ICON_FALLBACK[name] || ICON_FALLBACK.__default;
      if (el.parentNode) el.parentNode.replaceChild(svg, el);
    });
  }

  function svgIcons() { bootstrapIcons(); }

  var PREFS_KEY = 'accompanist.studio.prefs.v1';

  var PRESETS = [
    { name: '经典抒情', en: '1-5-6m-4', prog: [1, 5, 6, 4, 1, 5, 6, 4] },
    { name: '卡农推进', en: '1-5-6m-3m-4-1-4-5', prog: [1, 5, 6, 3, 4, 1, 4, 5] },
    { name: '副歌张力', en: '4-5-3m-6m', prog: [4, 5, 3, 6, 4, 5, 3, 6] },
    { name: '安静祷告', en: '6m-4-1-5', prog: [6, 4, 1, 5, 6, 4, 1, 5] }
  ];

  var TEXTURES = [
    { id: 'pad', name: '主歌铺底', en: 'Whole Pad', desc: '整小节长音，左手根音 + 五度空心低音。', icon: 'wind', meter: [0.3, 0.5, 0.8, 0.45, 0.3] },
    { id: 'arp', name: '抒情八分分解', en: '8th Arpeggio', desc: '八分音符分解和弦，声部流动、呼吸自然。', icon: 'activity', meter: [0.35, 0.8, 0.5, 0.9, 0.45] },
    { id: 'pulse', name: '副歌推力柱式', en: 'Chorus Pulse', desc: '八分柱式和弦推进，重音落在 1、3 拍。', icon: 'zap', meter: [1, 0.4, 0.85, 0.35, 0.9] },
    { id: 'flow', name: '6/8 摇摆律动', en: '6/8 Worship Flow', desc: '六八拍切分律动，适合抒情与回应诗歌。', icon: 'music', meter: [0.6, 0.4, 0.9, 0.4, 0.7] }
  ];

  var state = {
    keyIndex: 0,
    displayMode: 'degree',
    bpm: 76,
    ts: '4/4',
    padOn: false,
    padVol: 38,
    module: 'studio',
    studio: {
      ext: 'triad',
      slash: 'none',
      voicing: 'block',
      selectedDeg: 1,
      bars: 8,
      preset: 0,
      prog: [1, 5, 6, 4, 1, 5, 6, 4],
      prevAll: null,
      current: null
    },
    groove: { style: 'pad' },
    arena: {
      tab: 'flash',
      flash: { keys: 'white', level: 'basic', gap: 4 },
      minus: 'full',
      lickIndex: 0,
      ramp: true
    }
  };

  var songState = {
    song: null,
    sourceKey: '',
    text: '',
    shift: 0,
    playing: false,
    bar: 0,
    loop: true,
    tracks: { melody: true, kick: true, click: false },
    custom: null
  };
  var SONG_CACHE = {};

  var activeNotes = {};
  var seqLights = {};
  var playing = { studio: false, groove: false };
  var midiAccess = null;
  var popover = null;

  /* ============================================================
     工具
     ============================================================ */
  var toastTimer = null;
  function toast(msg) {
    var el = $('#toast');
    el.textContent = msg;
    el.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('is-show'); }, 2000);
  }

  function savePrefs() {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify({
        keyIndex: state.keyIndex,
        displayMode: state.displayMode,
        bpm: state.bpm,
        ts: state.ts,
        padOn: state.padOn,
        padVol: state.padVol,
        module: state.module,
        studio: {
          ext: state.studio.ext,
          slash: state.studio.slash,
          voicing: state.studio.voicing,
          selectedDeg: state.studio.selectedDeg,
          bars: state.studio.bars,
          preset: state.studio.preset,
          prog: state.studio.prog
        },
        grooveStyle: state.groove.style,
        arena: state.arena
      }));
    } catch (e) { /* 隐私模式忽略 */ }
  }

  function loadPrefs() {
    try {
      var raw = localStorage.getItem(PREFS_KEY);
      if (!raw) return;
      var p = JSON.parse(raw);
      if (typeof p.keyIndex === 'number') state.keyIndex = T.mod(p.keyIndex, 12);
      if (p.displayMode) state.displayMode = p.displayMode;
      if (typeof p.bpm === 'number') state.bpm = T.clamp(p.bpm, 50, 140);
      if (p.ts) state.ts = p.ts;
      if (typeof p.padVol === 'number') state.padVol = p.padVol;
      state.padOn = false; // 浏览器策略：音垫需用户手势再次开启
      if (p.module) state.module = p.module;
      if (p.studio) {
        ['ext', 'slash', 'voicing'].forEach(function (k) { if (p.studio[k]) state.studio[k] = p.studio[k]; });
        if (typeof p.studio.selectedDeg === 'number') state.studio.selectedDeg = p.studio.selectedDeg;
        if (typeof p.studio.bars === 'number') state.studio.bars = p.studio.bars;
        if (typeof p.studio.preset === 'number') state.studio.preset = p.studio.preset;
        if (Array.isArray(p.studio.prog) && p.studio.prog.length === 8) state.studio.prog = p.studio.prog;
      }
      if (p.grooveStyle) state.groove.style = p.grooveStyle;
      if (p.arena) {
        if (p.arena.tab) state.arena.tab = p.arena.tab;
        if (p.arena.flash) state.arena.flash = p.arena.flash;
        if (p.arena.minus) state.arena.minus = p.arena.minus;
        if (typeof p.arena.lickIndex === 'number') state.arena.lickIndex = p.arena.lickIndex;
        if (typeof p.arena.ramp === 'boolean') state.arena.ramp = p.arena.ramp;
      }
    } catch (e) { /* 忽略损坏存档 */ }
  }

  function showAudioBanner() {
    if (document.getElementById('audioBanner')) return;
    var d = document.createElement('div');
    d.id = 'audioBanner';
    d.className = 'audio-banner';
    d.innerHTML = '<b>音频引擎未就绪</b><span>需要联网加载 Tone.js；加载完成后点任意琴键即可重试</span>';
    var bar = document.getElementById('topbar');
    if (bar && bar.parentNode) bar.parentNode.insertBefore(d, bar.nextSibling);
    else document.body.appendChild(d);
  }

  function hideAudioBanner() {
    var d = document.getElementById('audioBanner');
    if (d && d.parentNode) d.parentNode.removeChild(d);
  }

  function ensureAudio() {
    return AE.init().then(function (ok) {
      if (!ok) {
        showAudioBanner();
        toast('音频未就绪，稍后点击琴键重试');
      } else {
        hideAudioBanner();
      }
      return ok;
    });
  }

  /* ============================================================
     键盘
     ============================================================ */
  var KB_LOW = 48;   // C3
  var KB_HIGH = 71;  // B4
  var WHITE_TOTAL = 14;
  var BLACK_RATIO = 0.58;

  var KEYMAP = {
    // 上八度（右手）C4–B4
    'a': 60, 's': 62, 'd': 64, 'f': 65, 'g': 67, 'h': 69, 'j': 71,
    'w': 61, 'e': 63, 't': 66, 'y': 68, 'u': 70,
    // 下八度（左手）C3–B3
    'z': 48, 'x': 50, 'c': 52, 'v': 53, 'b': 55, 'n': 57, 'm': 59,
    '1': 49, '2': 51, '3': 54, '4': 56, '5': 58
  };

  function isWhitePc(pc) { return [0, 2, 4, 5, 7, 9, 11].indexOf(pc) >= 0; }

  function buildKeyboard() {
    var whites = $('#kbWhites');
    var blacks = $('#kbBlacks');
    whites.innerHTML = '';
    blacks.innerHTML = '';
    var wIdx = 0;
    var wUnit = 100 / WHITE_TOTAL;
    var bW = wUnit * BLACK_RATIO;

    for (var m = KB_LOW; m <= KB_HIGH; m++) {
      if (isWhitePc(m % 12)) {
        var k = document.createElement('div');
        k.className = 'key-white';
        k.dataset.midi = m;
        k.innerHTML = '<span class="key-white__deg"></span><span class="key-white__note"></span>';
        whites.appendChild(k);
        wIdx++;
      } else {
        var b = document.createElement('div');
        b.className = 'key-black';
        b.dataset.midi = m;
        b.style.width = bW.toFixed(3) + '%';
        b.style.left = (wIdx * wUnit - bW / 2).toFixed(3) + '%';
        b.innerHTML = '<span class="key-black__note"></span>';
        blacks.appendChild(b);
      }
    }
    updateKeyboardLabels();
  }

  function updateKeyboardLabels() {
    var key = T.keyByIndex(state.keyIndex);
    $$('#kbWhites .key-white').forEach(function (el) {
      var m = Number(el.dataset.midi);
      var rel = T.mod(m - key.pc, 12);
      var di = T.SCALE.indexOf(rel);
      var degEl = el.querySelector('.key-white__deg');
      var noteEl = el.querySelector('.key-white__note');
      degEl.textContent = di >= 0 ? String(di + 1) : '·';
      degEl.style.opacity = di >= 0 ? '1' : '0.35';
      noteEl.textContent = T.pcName(m, key.flats);
    });
    $$('#kbBlacks .key-black').forEach(function (el) {
      var m = Number(el.dataset.midi);
      el.querySelector('.key-black__note').textContent = T.pcName(m, key.flats);
    });
  }

  function keyEl(midi) {
    var m = midi;
    var guard = 0;
    while (m > KB_HIGH && guard++ < 8) m -= 12;
    guard = 0;
    while (m < KB_LOW && guard++ < 8) m += 12;
    return $('#kbWhites .key-white[data-midi="' + m + '"]') ||
           $('#kbBlacks .key-black[data-midi="' + m + '"]');
  }

  function renderKeyStates() {
    $$('.key-white, .key-black').forEach(function (el) {
      el.classList.remove('is-lh', 'is-rh');
    });
    Object.keys(activeNotes).forEach(function (m) {
      var el = keyEl(Number(m));
      if (!el) return;
      el.classList.add(Number(m) < 60 ? 'is-lh' : 'is-rh');
    });
  }

  function flashKey(midi, ms) {
    var el = keyEl(midi);
    if (!el) return;
    var cls = midi < 60 ? 'is-lit-amber' : 'is-lit-cyan';
    el.classList.add(cls);
    if (seqLights[midi]) clearTimeout(seqLights[midi]);
    seqLights[midi] = setTimeout(function () {
      el.classList.remove(cls);
      seqLights[midi] = null;
    }, Math.max(140, ms || 300));
  }

  function clearAllLights() {
    $$('.key-white, .key-black').forEach(function (el) {
      el.classList.remove('is-lh', 'is-rh', 'is-lit-amber', 'is-lit-cyan', 'is-target');
    });
  }

  function press(midi, source) {
    if (midi < 0 || midi > 127) return;
    var entry = activeNotes[midi] || (activeNotes[midi] = {});
    if (entry[source]) return;
    entry[source] = true;

    if (!AE.isReady()) {
      AE.init().then(function () {
        if (activeNotes[midi]) AE.noteOn(midi, 0.72);
      });
    } else {
      AE.noteOn(midi, 0.72);
    }

    renderKeyStates();
    updateHud();
    PR.flashNoteOn(midi);
  }

  function release(midi, source) {
    var entry = activeNotes[midi];
    if (!entry || !entry[source]) return;
    delete entry[source];
    if (Object.keys(entry).length === 0) {
      delete activeNotes[midi];
      AE.noteOff(midi);
    }
    renderKeyStates();
    updateHud();
  }

  function releaseEverything() {
    Object.keys(activeNotes).forEach(function (m) {
      var el = keyEl(Number(m));
      if (el) el.classList.remove('is-lh', 'is-rh');
      delete activeNotes[m];
    });
    AE.releaseAll();
    updateHud();
  }

  /* ============================================================
     实时和弦反查 HUD
     ============================================================ */
  function updateHud() {
    var midis = Object.keys(activeNotes).map(Number).sort(function (a, b) { return a - b; });
    var hud = $('#chordHud');
    var nameEl = $('#hudName');
    var degEl = $('#hudDeg');

    if (!midis.length) {
      hud.dataset.state = 'empty';
      nameEl.textContent = '等待演奏';
      degEl.textContent = '按下 2 个以上琴键开始识别';
      return;
    }

    var res = T.identifyChord(midis, state.keyIndex);
    if (!res) return;

    if (midis.length === 1) {
      hud.dataset.state = 'single';
      nameEl.textContent = res.name;
      degEl.textContent = (res.degreeLabel ? res.degreeLabel + ' · ' : '') + res.zh;
      return;
    }

    hud.dataset.state = 'active';
    nameEl.textContent = res.name;
    if (res.matched) {
      degEl.textContent = (res.degreeLabel || '—') + ' · ' + res.zh;
    } else {
      degEl.textContent = res.zh + ' · ' + res.notes.join(' ');
    }
    hud.classList.remove('is-flash');
    void hud.offsetWidth;
    hud.classList.add('is-flash');
  }

  function bindKeyboardInput() {
    var beatBox = $('#keyboard');

    beatBox.addEventListener('pointerdown', function (e) {
      var key = e.target.closest('.key-white, .key-black');
      if (!key) return;
      e.preventDefault();
      ensureAudio();
      var midi = Number(key.dataset.midi);
      press(midi, 'mouse');
      // 合成事件下可能没有活跃指针，需容错
      if (key.setPointerCapture) {
        try { key.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
      }
    });

    beatBox.addEventListener('pointerup', function (e) {
      var midis = Object.keys(activeNotes).map(Number);
      midis.forEach(function (m) { release(m, 'mouse'); });
    });

    beatBox.addEventListener('pointercancel', function () {
      Object.keys(activeNotes).forEach(function (m) { release(Number(m), 'mouse'); });
    });

    beatBox.addEventListener('pointerleave', function () {
      Object.keys(activeNotes).forEach(function (m) { release(Number(m), 'mouse'); });
    });

    window.addEventListener('pointerup', function () {
      Object.keys(activeNotes).forEach(function (m) { release(Number(m), 'mouse'); });
    });

    document.addEventListener('keydown', function (e) {
      if (isTypingTarget(e.target)) return;
      var k = e.key.toLowerCase();
      if (KEYMAP[k] === undefined) return;
      if (e.repeat) return;
      e.preventDefault();
      ensureAudio();
      press(KEYMAP[k], 'key');
    });

    document.addEventListener('keyup', function (e) {
      var k = e.key.toLowerCase();
      if (KEYMAP[k] === undefined) return;
      release(KEYMAP[k], 'key');
    });

    window.addEventListener('blur', function () {
      Object.keys(activeNotes).forEach(function (m) { release(Number(m), 'key'); });
    });
  }

  function isTypingTarget(el) {
    if (!el) return false;
    var tag = (el.tagName || '').toLowerCase();
    return tag === 'input' || tag === 'textarea' || tag === 'select' || el.isContentEditable;
  }

  /* ============================================================
     顶部控制条
     ============================================================ */
  function renderKeyStrip() {
    var host = $('#keyStrip');
    host.innerHTML = T.KEYS.map(function (k, i) {
      return '<button class="key-btn' + (i === state.keyIndex ? ' is-active' : '') + '" data-key="' + i + '">' + k.name + '</button>';
    }).join('');
  }

  function setKey(index, silent) {
    state.keyIndex = T.mod(index, 12);
    renderKeyStrip();
    updateKeyboardLabels();
    renderStudio();
    renderGrooveLabel();
    renderEarUI(PR.earState());
    renderFlash(PR.flashState());
    renderFlowStatic();
    renderLickStatic();
    if (state.padOn) AE.padApply(T.keyByIndex(state.keyIndex).pc, false);
    savePrefs();
    if (!silent) toast('转调 → ' + T.keyByIndex(state.keyIndex).label);
  }

  function renderDisplayMode() {
    $$('#displayMode .seg-btn').forEach(function (b) {
      b.classList.toggle('is-active', b.dataset.mode === state.displayMode);
    });
  }

  function renderPadState() {
    var sw = $('#padToggle');
    sw.setAttribute('aria-checked', state.padOn ? 'true' : 'false');
    $('#padVol').value = state.padVol;
  }

  function renderBpm() {
    $('#bpmSlider').value = state.bpm;
    $('#bpmValue').textContent = state.bpm;
  }

  function renderTimeSig() {
    $$('#timeSig .seg-btn').forEach(function (b) {
      b.classList.toggle('is-active', b.dataset.ts === state.ts);
    });
  }

  function bindTopbar() {
    $('#keyStrip').addEventListener('click', function (e) {
      var b = e.target.closest('.key-btn');
      if (!b) return;
      ensureAudio();
      setKey(Number(b.dataset.key));
    });

    $('#displayMode').addEventListener('click', function (e) {
      var b = e.target.closest('.seg-btn');
      if (!b) return;
      state.displayMode = b.dataset.mode;
      renderDisplayMode();
      renderStudio();
      renderGrooveLabel();
      savePrefs();
    });

    $('#padToggle').addEventListener('click', function () {
      ensureAudio().then(function (ok) {
        if (!ok) return;
        if (state.padOn) {
          AE.padStop();
          state.padOn = false;
          $('#padToggle').setAttribute('aria-checked', 'false');
        } else {
          AE.padStart(T.keyByIndex(state.keyIndex).pc);
          state.padOn = true;
          $('#padToggle').setAttribute('aria-checked', 'true');
        }
        savePrefs();
      });
    });

    $('#padVol').addEventListener('input', function (e) {
      state.padVol = Number(e.target.value) / 100;
      AE.padSetVolume(state.padVol);
      savePrefs();
    });

    $('#bpmSlider').addEventListener('input', function (e) {
      state.bpm = Number(e.target.value);
      $('#bpmValue').textContent = state.bpm;
      AE.setBpm(state.bpm);
      savePrefs();
    });

    $('#timeSig').addEventListener('click', function (e) {
      var b = e.target.closest('.seg-btn');
      if (!b) return;
      state.ts = b.dataset.ts;
      renderTimeSig();
      AE.setTimeSig(state.ts);
      renderEarUI(PR.earState());
      savePrefs();
    });
  }

  /* ============================================================
     模块 1：和弦与转调实验室
     ============================================================ */
  function renderStudio() {
    $('#studioKeyLabel').textContent = T.keyByIndex(state.keyIndex).label;
    renderChordMatrix();
    renderVoicing();
    renderSlots();
    renderPresets();
    renderBarsToggle();
  }

  function renderChordMatrix() {
    var ext = state.studio.ext;
    var key = T.keyByIndex(state.keyIndex);
    var html = '';
    for (var d = 1; d <= 7; d++) {
      var c = T.chordFor(d, state.keyIndex, ext, 'none');
      var big, small;
      if (state.displayMode === 'name') { big = c.name; small = c.degreeLabel; }
      else if (state.displayMode === 'both') { big = c.degreeLabel + ' · ' + c.name; small = c.pcs.map(function (p) { return T.pcName(p, key.flats); }).join(' '); }
      else { big = c.degreeLabel; small = c.name; }
      var notes = c.pcs.map(function (p) { return T.pcName(p, key.flats); }).join(' ');
      html += '<button class="chord-card' + (d === state.studio.selectedDeg ? ' is-active' : '') + '" data-deg="' + d + '">' +
        '<span class="chord-card__deg' + (state.displayMode === 'both' ? ' is-small' : '') + '">' + big + '</span>' +
        '<span class="chord-card__name">' + small + '</span>' +
        '<span class="chord-card__notes">' + notes + '</span>' +
        '<span class="chord-card__bar"></span>' +
        '</button>';
    }
    $('#chordMatrix').innerHTML = html;
  }

  function currentStudioChord() {
    return T.chordFor(state.studio.selectedDeg, state.keyIndex, state.studio.ext, state.studio.slash);
  }

  function renderVoicing() {
    var chord = currentStudioChord();
    var v = T.buildVoicing(chord, state.studio.voicing, state.studio.prevAll);
    state.studio.prevAll = v.all;
    state.studio.current = { chord: chord, voicing: v };

    var key = T.keyByIndex(state.keyIndex);
    $('#voicingTitle').textContent = {
      block: '基础柱式',
      open: '敬拜开放排列',
      smooth: '平滑声部连接'
    }[state.studio.voicing];

    $('#lhNotes').innerHTML = v.left.map(function (m) {
      return '<span class="note-pill">' + T.midiToName(m, key.flats) + '</span>';
    }).join('');
    $('#rhNotes').innerHTML = v.right.map(function (m) {
      return '<span class="note-pill note-pill--cyan">' + T.midiToName(m, key.flats) + '</span>';
    }).join('');

    var desc = {
      block: '左手根音 + 右手三和弦，稳健的铺底选择。',
      open: '左手 1 + 5 空心低音，右手 3 / 7 / 9 扩展音，空间感更强。',
      smooth: '自动挑选与上一个和弦平均音高最接近的转位，减少手指移动。'
    }[state.studio.voicing];
    if (state.studio.slash !== 'none') desc += ' 当前低音：' + chord.name.split('/')[1] + '。';
    $('#voicingDesc').textContent = desc;

    renderMiniKeys(v);
  }

  function renderMiniKeys(v) {
    var host = $('#voicingKeys');
    host.innerHTML = '';
    var wIdx = 0;
    var wUnit = 100 / WHITE_TOTAL;
    var bW = wUnit * BLACK_RATIO;

    for (var m = KB_LOW; m <= KB_HIGH; m++) {
      var el = document.createElement('div');
      if (isWhitePc(m % 12)) {
        el.className = 'mini-key';
        el.dataset.midi = m;
        host.appendChild(el);
        wIdx++;
      } else {
        el.className = 'mini-key mini-key--black';
        el.dataset.midi = m;
        el.style.width = bW.toFixed(3) + '%';
        el.style.left = (wIdx * wUnit - bW / 2).toFixed(3) + '%';
        host.appendChild(el);
      }
      if (v.left.indexOf(m) >= 0) el.classList.add('is-lh');
      if (v.right.indexOf(m) >= 0) el.classList.add('is-rh');
    }
  }

  function renderPresets() {
    $('#presetChips').innerHTML = PRESETS.map(function (p, i) {
      return '<button class="chip' + (i === state.studio.preset ? ' is-active' : '') + '" data-preset="' + i + '">' +
        p.name + ' ' + p.en + '</button>';
    }).join('');
  }

  function renderBarsToggle() {
    $$('#barsToggle .seg-btn').forEach(function (b) {
      b.classList.toggle('is-active', Number(b.dataset.bars) === state.studio.bars);
    });
  }

  function renderSlots() {
    var html = '';
    for (var i = 0; i < state.studio.bars; i++) {
      var d = state.studio.prog[i];
      var degText = '—';
      var nameText = '休止';
      if (d) {
        var c = T.chordFor(d, state.keyIndex, state.studio.ext, 'none');
        if (state.displayMode === 'name') { degText = c.name; nameText = c.degreeLabel; }
        else { degText = c.degreeLabel; nameText = c.name; }
      }
      html += '<button class="bar-slot' + (d ? '' : ' is-empty') + '" data-bar="' + i + '">' +
        '<span class="bar-slot__idx">BAR ' + (i + 1) + '</span>' +
        '<span class="bar-slot__deg">' + degText + '</span>' +
        '<span class="bar-slot__name">' + nameText + '</span>' +
        '</button>';
    }
    $('#progressSlots').innerHTML = html;
  }

  function markPlayingBar(i) {
    $$('#progressSlots .bar-slot').forEach(function (el, idx) {
      el.classList.toggle('is-playing', idx === i);
    });
    var ind = $('#barIndicator');
    if (i === null || i === undefined) {
      ind.classList.remove('is-live');
      ind.innerHTML = '<span class="now-bar__dot"></span>第 1 小节 · 就绪';
    } else {
      ind.classList.add('is-live');
      ind.innerHTML = '<span class="now-bar__dot"></span>第 ' + (i + 1) + ' / ' + state.studio.bars + ' 小节';
    }
  }

  function studioBars() {
    var ki = state.keyIndex;
    var bars = [];
    for (var i = 0; i < state.studio.bars; i++) {
      var d = state.studio.prog[i];
      if (!d) continue;
      var chord = T.chordFor(d, ki, state.studio.ext, 'none');
      bars.push({ chord: T.buildVoicing(chord, state.studio.voicing, null), deg: d });
    }
    return bars.length ? bars : [{ chord: T.buildVoicing(T.chordFor(1, ki, 'triad', 'none'), 'block'), deg: 1 }];
  }

  function playProgression() {
    ensureAudio().then(function (ok) {
      if (!ok) return;
      stopAllSequences();
      playing.studio = true;
      markPlayingBar(0);
      AE.startSequence({
        bars: studioBars(),
        style: 'arp',
        loop: true,
        bpm: state.bpm,
        piano: true,
        melody: false,
        drums: true,
        click: false,
        onBar: function (i) { markPlayingBar(i); },
        onNote: function (m, ms) { flashKey(m, ms); },
        onEnd: function () { playing.studio = false; markPlayingBar(null); }
      });
      $('#progPlay').classList.add('is-on');
    });
  }

  function stopProgression() {
    AE.stopSequence();
    playing.studio = false;
    markPlayingBar(null);
    $('#progPlay').classList.remove('is-on');
    clearAllLights();
  }

  function openSlotEditor(idx, anchor) {
    closePopover();
    var div = document.createElement('div');
    div.className = 'slot-pop';
    var html = '<div class="slot-pop__title">第 ' + (idx + 1) + ' 小节</div><div class="slot-pop__grid">';
    for (var d = 1; d <= 7; d++) {
      var c = T.chordFor(d, state.keyIndex, state.studio.ext, 'none');
      html += '<button data-deg="' + d + '"><b>' + c.degreeLabel + '</b><small>' + c.name + '</small></button>';
    }
    html += '<button data-deg="0"><b>—</b><small>休止</small></button>';
    html += '</div>';
    div.innerHTML = html;
    document.body.appendChild(div);

    var rect = anchor.getBoundingClientRect();
    var h = div.offsetHeight;
    var w = div.offsetWidth;
    var left = Math.min(window.innerWidth - w - 12, Math.max(12, rect.left));
    var top = rect.top - h - 10;
    if (top < 70) top = rect.bottom + 10;
    div.style.left = left + 'px';
    div.style.top = top + 'px';

    div.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-deg]');
      if (!b) return;
      state.studio.prog[idx] = Number(b.dataset.deg);
      closePopover();
      renderSlots();
      savePrefs();
      if (playing.studio) playProgression();
    });

    popover = div;
  }

  function closePopover() {
    if (popover && popover.parentNode) popover.parentNode.removeChild(popover);
    popover = null;
  }

  function bindStudio() {
    $('#extChips').addEventListener('click', function (e) {
      var b = e.target.closest('.chip');
      if (!b) return;
      state.studio.ext = b.dataset.ext;
      $$('#extChips .chip').forEach(function (c) { c.classList.toggle('is-active', c === b); });
      renderStudio();
      savePrefs();
    });

    $('#slashChips').addEventListener('click', function (e) {
      var b = e.target.closest('.chip');
      if (!b) return;
      state.studio.slash = b.dataset.slash;
      $$('#slashChips .chip').forEach(function (c) { c.classList.toggle('is-active', c === b); });
      renderVoicing();
      savePrefs();
    });

    $('#voicingTabs').addEventListener('click', function (e) {
      var b = e.target.closest('.seg-btn');
      if (!b) return;
      state.studio.voicing = b.dataset.voicing;
      $$('#voicingTabs .seg-btn').forEach(function (x) { x.classList.toggle('is-active', x === b); });
      state.studio.prevAll = null;
      renderVoicing();
      savePrefs();
    });

    $('#chordMatrix').addEventListener('click', function (e) {
      var card = e.target.closest('.chord-card');
      if (!card) return;
      ensureAudio();
      state.studio.selectedDeg = Number(card.dataset.deg);
      $$('#chordMatrix .chord-card').forEach(function (c) { c.classList.toggle('is-active', c === card); });
      renderVoicing();
      var v = state.studio.current.voicing;
      AE.playChord(v.all, 1.7, 0.66);
      v.all.forEach(function (m) { flashKey(m, 900); });
      savePrefs();
    });

    $('#previewVoicing').addEventListener('click', function () {
      ensureAudio().then(function () {
        var v = state.studio.current.voicing;
        AE.playChord(v.all, 1.9, 0.68);
        v.all.forEach(function (m) { flashKey(m, 1100); });
      });
    });

    $('#presetChips').addEventListener('click', function (e) {
      var b = e.target.closest('.chip');
      if (!b) return;
      var i = Number(b.dataset.preset);
      state.studio.preset = i;
      state.studio.prog = PRESETS[i].prog.slice();
      renderPresets();
      renderSlots();
      savePrefs();
      if (playing.studio) playProgression();
    });

    $('#progressSlots').addEventListener('click', function (e) {
      var slot = e.target.closest('.bar-slot');
      if (!slot) return;
      openSlotEditor(Number(slot.dataset.bar), slot);
    });

    $('#barsToggle').addEventListener('click', function (e) {
      var b = e.target.closest('.seg-btn');
      if (!b) return;
      state.studio.bars = Number(b.dataset.bars);
      renderBarsToggle();
      renderSlots();
      savePrefs();
      if (playing.studio) playProgression();
    });

    $('#progPlay').addEventListener('click', function () {
      if (playing.studio) { stopProgression(); return; }
      playProgression();
    });
    $('#progStop').addEventListener('click', stopProgression);

    document.addEventListener('click', function (e) {
      if (popover && !popover.contains(e.target) && !e.target.closest('.bar-slot')) closePopover();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      closePopover();
      closeImport();
      closeYT();
    });
  }

  /* ============================================================
     模块 2：律动与织体
     ============================================================ */
  function renderGroove() {
    $('#textureGrid').innerHTML = TEXTURES.map(function (t) {
      var bars = t.meter.map(function (v, i) {
        return '<i style="height:' + Math.round(v * 100) + '%"></i>';
      }).join('');
      return '<button class="texture' + (t.id === state.groove.style ? ' is-active' : '') + '" data-texture="' + t.id + '">' +
        '<span class="texture__icon"><i data-lucide="' + t.icon + '"></i></span>' +
        '<span class="texture__name">' + t.name + '</span>' +
        '<span class="texture__desc">' + t.en + ' · ' + t.desc + '</span>' +
        '<span class="texture__meter">' + bars + '</span>' +
        '</button>';
    }).join('');
    syncLucide();

    $('#mixer').innerHTML = [
      { id: 'piano', label: '钢琴示范音', en: 'Piano', icon: 'music' },
      { id: 'drums', label: '轻鼓组律动', en: 'Drums', icon: 'drum' },
      { id: 'click', label: '节拍器滴答', en: 'Click', icon: 'clock' }
    ].map(function (row) {
      var on = state.mixer[row.id];
      return '<div class="mix-row" data-track="' + row.id + '">' +
        '<span class="mix-row__icon"><i data-lucide="' + row.icon + '"></i></span>' +
        '<span class="mix-row__label">' + row.label + '<small>' + row.en + '</small></span>' +
        '<button class="switch" data-mix="' + row.id + '" role="switch" aria-checked="' + (on ? 'true' : 'false') + '"><span class="switch__knob"></span></button>' +
        '</div>';
    }).join('');
    syncLucide();
    renderBeatViz();
  }

  function syncLucide() { bootstrapIcons(); }

  function renderGrooveLabel() {
    var prog = state.studio.prog.slice(0, state.studio.bars);
    var labels = prog.map(function (d) {
      if (!d) return '—';
      var c = T.chordFor(d, state.keyIndex, state.studio.ext, 'none');
      return state.displayMode === 'name' ? c.name : c.degreeLabel;
    });
    $('#grooveProgLabel').textContent = labels.join(' - ');
  }

  function renderBeatViz() {
    var host = $('#beatViz');
    var count = state.ts === '6/8' ? 12 : 16;
    var html = '';
    for (var i = 0; i < count; i++) html += '<i></i>';
    host.innerHTML = html;
    host.classList.toggle('is-playing', playing.groove);
    if (playing.groove) {
      var stepMs = (60000 / state.bpm) / 4;
      $$('#beatViz i').forEach(function (el, i) {
        el.style.animationDelay = (i * stepMs) + 'ms';
        el.style.animationDuration = (stepMs * count) + 'ms';
      });
    } else {
      $$('#beatViz i').forEach(function (el) {
        el.style.animationDelay = '';
        el.style.animationDuration = '';
      });
    }
  }

  function playGroove() {
    ensureAudio().then(function (ok) {
      if (!ok) return;
      stopAllSequences();
      playing.groove = true;
      AE.startSequence({
        bars: studioBars(),
        style: state.groove.style,
        loop: true,
        bpm: state.bpm,
        piano: AE.getMixer().piano,
        melody: false,
        drums: true,
        click: true,
        onBar: function (i) {
          var ind = $('#grooveBar');
          ind.classList.add('is-live');
          ind.innerHTML = '<span class="now-bar__dot"></span>第 ' + (i + 1) + ' 小节 · ' + TEXTURES.filter(function (t) { return t.id === state.groove.style; })[0].name;
          $$('#beatViz i').forEach(function (el, idx) {
            el.classList.toggle('is-hit', Math.floor(idx / 4) === i % 4);
          });
        },
        onNote: function (m, ms) { flashKey(m, ms); },
        onEnd: function () { playing.groove = false; renderBeatViz(); }
      });
      renderBeatViz();
      $('#groovePlay').classList.add('is-on');
    });
  }

  function stopGroove() {
    AE.stopSequence();
    playing.groove = false;
    renderBeatViz();
    $('#groovePlay').classList.remove('is-on');
    var ind = $('#grooveBar');
    ind.classList.remove('is-live');
    ind.innerHTML = '<span class="now-bar__dot"></span>未播放';
    clearAllLights();
  }

  function bindGroove() {
    $('#textureGrid').addEventListener('click', function (e) {
      var b = e.target.closest('.texture');
      if (!b) return;
      state.groove.style = b.dataset.texture;
      $$('#textureGrid .texture').forEach(function (t) { t.classList.toggle('is-active', t === b); });
      renderGrooveLabel();
      savePrefs();
      if (playing.groove) playGroove();
    });

    $('#mixer').addEventListener('click', function (e) {
      var sw = e.target.closest('.switch');
      if (!sw) return;
      var id = sw.dataset.mix;
      state.mixer[id] = !state.mixer[id];
      sw.setAttribute('aria-checked', state.mixer[id] ? 'true' : 'false');
      AE.setMixer(id, state.mixer[id]);
      savePrefs();
    });

    $('#groovePlay').addEventListener('click', function () {
      if (playing.groove) { stopGroove(); return; }
      playGroove();
    });
    $('#grooveStop').addEventListener('click', stopGroove);
  }

  /* ============================================================
     模块 3：练耳
     ============================================================ */
  function renderEarUI(s) {
    s = s || PR.earState();
    var slots = s.slots || [];
    var question = s.question;
    var need = question ? (question.type === 'interval' ? 2 : 4) : 0;

    // 槽位
    var html = '';
    for (var i = 0; i < need; i++) {
      var v = slots[i];
      var cls = 'answer-slot';
      if (v) cls += ' is-filled';
      if (question && question.type === 'progression' && i === 0) cls += ' is-head';
      if (s.locked && v) {
        cls += (v === question.degrees[i]) ? ' is-correct' : ' is-wrong';
      }
      html += '<div class="' + cls + '">' + (v ? v : '?') + '</div>';
    }
    if (!need) html = '<div class="ear-prompt">选择模式后开始出题</div>';
    $('#answerSlots').innerHTML = html;

    $('#statAccuracy').textContent = s.accuracy === null || s.accuracy === undefined ? '—' : s.accuracy + '%';
    $('#statStreak').textContent = s.streak;
    $('#statTotal').textContent = s.total;

    $('#earPrompt').textContent = question
      ? question.label
      : (s.mode === 'interval' ? '先听调性锚点 1 - 3 - 5 - 1，再判断音符。' : '点击「下一题」生成 4 小节进行。');
  }

  function renderDegreePad() {
    var html = '';
    for (var d = 1; d <= 7; d++) {
      html += '<button class="degree-btn" data-deg="' + d + '">' + d + '</button>';
    }
    html += '<button class="degree-btn degree-btn--wide" data-reset="1">重置统计</button>';
    $('#degreePad').innerHTML = html;
  }

  function bindEar() {
    $('#earTabs').addEventListener('click', function (e) {
      var b = e.target.closest('.seg-btn');
      if (!b) return;
      $$('#earTabs .seg-btn').forEach(function (x) { x.classList.toggle('is-active', x === b); });
      ensureAudio();
      PR.setEarMode(b.dataset.ear);
      $('#earFeedback').textContent = '';
      $('#earFeedback').className = 'ear-feedback';
    });

    $('#degreePad').addEventListener('click', function (e) {
      var b = e.target.closest('.degree-btn');
      if (!b) return;
      if (b.dataset.reset) {
        PR.earReset();
        $('#earFeedback').textContent = '统计已重置。';
        $('#earFeedback').className = 'ear-feedback';
        return;
      }
      ensureAudio();
      PR.earAnswer(Number(b.dataset.deg));
    });

    $('#earAnchor').addEventListener('click', function () {
      ensureAudio().then(function (ok) { if (ok) PR.earAnchor(); });
    });
    $('#earReplay').addEventListener('click', function () {
      ensureAudio().then(function (ok) { if (ok) PR.earReplay(); });
    });
    $('#earNext').addEventListener('click', function () {
      ensureAudio();
      $('#earFeedback').textContent = '';
      $('#earFeedback').className = 'ear-feedback';
      PR.earNext();
    });
  }

  /* ============================================================
     模块 4-1：反应力抢答
     ============================================================ */
  var RING_C = 327;

  function renderFlash(s) {
    s = s || PR.flashState();
    var countEl = $('#flashCount');
    var ring = $('#flashRing');
    var val = $('#flashRingValue');
    var q = s.question;

    ring.classList.remove('is-pass', 'is-miss');

    if (s.phase === 'count') {
      var total = state.arena.flash.gap || 4;
      var frac = Math.max(0, Math.min(1, (s.remaining || 0) / total));
      val.style.strokeDashoffset = (RING_C * (1 - frac)).toFixed(1);
      countEl.textContent = Math.ceil((s.remaining || 0) * 10) / 10;
    } else if (s.phase === 'reveal') {
      val.style.strokeDashoffset = '0';
      ring.classList.add(s.lastResult === 'pass' ? 'is-pass' : 'is-miss');
      countEl.textContent = s.lastResult === 'pass' ? '✓' : '×';
      countEl.style.color = s.lastResult === 'pass' ? '#6ee7b7' : '#fda4af';
    } else {
      val.style.strokeDashoffset = RING_C;
      countEl.textContent = '—';
      countEl.style.color = '';
    }
    if (s.phase !== 'reveal') countEl.style.color = '';

    if (q) {
      var keyName = T.keyByIndex(q.keyIndex).name;
      $('#flashQuestion').textContent = keyName + ' 大调 · ' + q.chord.degreeLabel + ' · ' + q.chord.name;
      var notes = q.voicing.all.map(function (m) { return T.midiToName(m, T.keyByIndex(q.keyIndex).flats); });
      $('#flashTarget').innerHTML = notes.map(function (n) {
        return '<span class="target-note' + (s.phase === 'reveal' ? ' is-revealed' : '') + '">' +
          (s.phase === 'reveal' ? n : '·') + '</span>';
      }).join('');
      $('#flashTarget').classList.toggle('is-pass', s.lastResult === 'pass');
    } else {
      $('#flashQuestion').textContent = '点击开始，随机出题';
      $('#flashTarget').innerHTML = '';
      $('#flashTarget').classList.remove('is-pass');
    }

    $('#flashPass').textContent = s.pass;
    $('#flashMiss').textContent = s.miss;
    $('#flashBest').textContent = s.best;
  }

  function bindFlash() {
    $('#flashKeys').addEventListener('click', function (e) {
      var b = e.target.closest('.seg-btn');
      if (!b) return;
      state.arena.flash.keys = b.dataset.keys;
      PR.setFlashOption('keys', b.dataset.keys);
      $$('#flashKeys .seg-btn').forEach(function (x) { x.classList.toggle('is-active', x === b); });
      savePrefs();
    });

    $('#flashLevel').addEventListener('click', function (e) {
      var b = e.target.closest('.seg-btn');
      if (!b) return;
      state.arena.flash.level = b.dataset.level;
      PR.setFlashOption('level', b.dataset.level);
      $$('#flashLevel .seg-btn').forEach(function (x) { x.classList.toggle('is-active', x === b); });
      savePrefs();
    });

    $('#flashGap').addEventListener('click', function (e) {
      var b = e.target.closest('.seg-btn');
      if (!b) return;
      state.arena.flash.gap = Number(b.dataset.gap);
      PR.setFlashOption('gap', Number(b.dataset.gap));
      $$('#flashGap .seg-btn').forEach(function (x) { x.classList.toggle('is-active', x === b); });
      savePrefs();
    });

    $('#flashStart').addEventListener('click', function () {
      clearAllLights();
      PR.startFlash();
    });
    $('#flashStop').addEventListener('click', function () {
      PR.stopFlash();
      clearAllLights();
    });
  }

  /* ============================================================
     模块 4-2：减法跟弹
     ============================================================ */
  function renderMinus(s) {
    s = s || PR.minusState();
    var song = s.song;
    if (!song) return;

    $('#songPicker').innerHTML = PR.songs.map(function (sg, i) {
      return '<button class="song-card' + (i === s.songIndex ? ' is-active' : '') + '" data-song="' + i + '">' +
        '<span class="song-card__name">' + sg.name + '</span>' +
        '<span class="song-card__meta">' + sg.meta + '</span>' +
        '</button>';
    }).join('');

    var pct = ((s.bar + (s.playing ? 1 : 0)) / Math.max(1, s.total)) * 100;
    if (!s.playing && s.bar === 0) pct = 0;
    $('#fillMelody').style.width = (s.mode === 'drums' ? 0 : pct) + '%';
    $('#fillPiano').style.width = (s.mode === 'full' ? pct : 0) + '%';
    $('#fillDrum').style.width = pct + '%';
    $('#fillMelody').classList.toggle('is-muted', s.mode === 'drums');
    $('#fillPiano').classList.toggle('is-muted', s.mode !== 'full');

    var ind = $('#minusBar');
    ind.classList.toggle('is-live', !!s.playing);
    ind.innerHTML = '<span class="now-bar__dot"></span>第 ' + Math.min(s.total, s.bar + 1) + ' / ' + s.total + ' 小节';

    var lines = song.lines || [];
    $('#lyricStrip').textContent = lines[Math.min(s.bar, lines.length - 1)] || '';

    $$('#minusModes .seg-btn').forEach(function (b) {
      b.classList.toggle('is-active', b.dataset.minus === s.mode);
    });
  }

  function bindMinus() {
    $('#songPicker').addEventListener('click', function (e) {
      var b = e.target.closest('.song-card');
      if (!b) return;
      stopAllSequences();
      PR.setSong(Number(b.dataset.song));
    });

    $('#minusModes').addEventListener('click', function (e) {
      var b = e.target.closest('.seg-btn');
      if (!b) return;
      PR.setMinusMode(b.dataset.minus);
      state.arena.minus = b.dataset.minus;
      savePrefs();
    });

    $('#minusPlay').addEventListener('click', function () { PR.playMinus(); });
    $('#minusStop').addEventListener('click', function () { PR.stopMinus(); clearAllLights(); });
  }

  /* ============================================================
     模块 4-3：情绪提词器
     ============================================================ */
  function renderFlowStatic() {
    var data = PR.flowData;
    var bars;
    try { bars = PR.flowBars(); } catch (e) { bars = []; }

    var sections = [];
    data.forEach(function (f) {
      if (!sections.length || sections[sections.length - 1] !== f.sec) sections.push(f.sec);
    });
    $('#flowSections').innerHTML = sections.map(function (s, i) {
      return '<div class="flow-section" data-sec="' + s + '">' + s + '</div>';
    }).join('');

    $('#flowTrack').innerHTML = data.map(function (f, i) {
      var b = bars[i] || {};
      var chordName = b.chordName || '';
      var deg = b.degree || ('第 ' + f.deg + ' 级');
      return '<div class="flow-bar" data-flow="' + i + '">' +
        '<div class="flow-bar__top">' +
        '<span class="flow-bar__idx">BAR ' + (i + 1) + '</span>' +
        '<span class="flow-bar__section">' + f.sec + '</span>' +
        '</div>' +
        '<div class="flow-bar__chord">' + chordName + '</div>' +
        '<div class="flow-bar__idx" style="color:rgba(6,182,212,.85)">' + deg + '</div>' +
        '<p class="flow-bar__tip">' + f.tip + '</p>' +
        '</div>';
    }).join('');

    renderFlowState(PR.flowState());
  }

  function renderFlowState(s) {
    s = s || PR.flowState();
    $$('#flowTrack .flow-bar').forEach(function (el, i) {
      el.classList.toggle('is-live', !!s.playing && i === s.bar);
    });
    var live = $$('#flowTrack .flow-bar.is-live')[0];
    if (live && live.scrollIntoView) {
      live.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }

    var sec = PR.flowData[s.playing ? s.bar : 0].sec;
    $$('#flowSections .flow-section').forEach(function (el) {
      el.classList.toggle('is-live', !!s.playing && el.dataset.sec === sec);
    });

    var ind = $('#flowBar');
    ind.classList.toggle('is-live', !!s.playing);
    ind.innerHTML = '<span class="now-bar__dot"></span>' +
      (s.playing ? (PR.flowData[s.bar].sec + ' · 第 ' + (s.bar + 1) + ' 小节') : '主歌 · 第 1 小节');
  }

  function bindFlow() {
    $('#flowPlay').addEventListener('click', function () { PR.playFlow(); });
    $('#flowStop').addEventListener('click', function () { PR.stopFlow(); clearAllLights(); });
  }

  /* ============================================================
     模块 4-4：加花提速
     ============================================================ */
  function renderLickStatic() {
    var lick = PR.lickState();
    $('#lickPicker').innerHTML = PR.licks.map(function (l, i) {
      return '<button class="song-card' + (i === lick.index ? ' is-active' : '') + '" data-lick="' + i + '">' +
        '<span class="song-card__name">' + l.name + '</span>' +
        '<span class="song-card__meta">' + l.desc + '</span>' +
        '</button>';
    }).join('');
    renderLick(lick);
  }

  function renderLick(s) {
    s = s || PR.lickState();
    var l = PR.licks[s.index];
    $('#lickChords').innerHTML = l.chords.map(function (ch, i) {
      var c = T.customChord(ch.deg, ch.q, ch.ext, state.keyIndex, ch.slash);
      return '<div class="lick-chord" data-chord="' + i + '">' +
        '<div class="lick-chord__deg">' + c.degreeLabel + '</div>' +
        '<div class="lick-chord__name">' + c.name + '</div>' +
        '</div>';
    }).join('');

    $$('#lickChords .lick-chord').forEach(function (el, i) {
      var live = s.playing && Math.floor(i / 2) === s.bar;
      el.classList.toggle('is-live', !!live);
    });

    $('#lickLoop').textContent = s.loops;
    $('#lickBpm').textContent = s.bpm;
    var sw = $('#rampToggle');
    sw.setAttribute('aria-checked', s.ramp ? 'true' : 'false');
  }

  function bindLick() {
    $('#lickPicker').addEventListener('click', function (e) {
      var b = e.target.closest('.song-card');
      if (!b) return;
      stopAllSequences();
      PR.setLick(Number(b.dataset.lick));
      renderLickStatic();
    });

    $('#rampToggle').addEventListener('click', function () {
      var on = $('#rampToggle').getAttribute('aria-checked') !== 'true';
      PR.setRamp(on);
      state.arena.ramp = on;
      savePrefs();
    });

    $('#lickPlay').addEventListener('click', function () { PR.playLick(); });
    $('#lickStop').addEventListener('click', function () { PR.stopLick(); clearAllLights(); });
  }

  /* ============================================================
     模块 5：跟弹曲库
     ============================================================ */
  var CUSTOM_KEY = 'accompanist.song.custom.v1';

  function songFlats() {
    if (!songState.song) return false;
    return T.keyByIndex(SongLib.mod(songState.song.keySemi + songState.shift, 12)).flats;
  }

  function songMeasureViews() {
    if (!songState.song) return [];
    var flats = songFlats();
    return songState.song.measures.map(function (m) {
      return {
        chord: m.rawChord ? SongLib.transposeChord(m.rawChord, songState.shift, flats) : '',
        solfege: m.solfege,
        lyric: m.lyric
      };
    });
  }

  function libraryItems() {
    var out = SongLib.samples.map(function (s) {
      if (!SONG_CACHE[s.id]) SONG_CACHE[s.id] = SongLib.parse(s.text);
      var p = SONG_CACHE[s.id];
      return {
        key: 'sample:' + s.id,
        name: s.name,
        meta: '1=' + p.keyName + ' · ' + p.timeSig + ' · ' + p.measures.length + ' 小节',
        text: s.text,
        parsed: p,
        custom: false
      };
    });
    if (songState.custom) {
      out.push({
        key: 'custom',
        name: songState.custom.name,
        meta: '1=' + songState.custom.parsed.keyName + ' · ' +
              songState.custom.parsed.timeSig + ' · ' +
              songState.custom.parsed.measures.length + ' 小节 · 导入',
        text: songState.custom.text,
        parsed: songState.custom.parsed,
        custom: true
      });
    }
    return out;
  }

  function renderSongLibrary() {
    var items = libraryItems();
    $('#songList').innerHTML = items.map(function (it, i) {
      return '<button class="song-item' + (it.key === songState.sourceKey ? ' is-active' : '') + '" data-songkey="' + it.key + '">' +
        '<span class="song-item__idx">' + String(i + 1).padStart(2, '0') + '</span>' +
        '<span class="song-item__body">' +
        '<span class="song-item__name">' + it.name + '</span>' +
        '<span class="song-item__meta">' + it.meta + '</span>' +
        '</span>' +
        '<span class="song-item__bars">' + it.parsed.measures.length + '</span>' +
        '</button>';
    }).join('');
  }

  function loadSong(item, applyBpm) {
    if (!item) return;
    stopSong();
    songState.song = item.parsed;
    songState.sourceKey = item.key;
    songState.text = item.text;
    songState.shift = 0;
    songState.bar = 0;

    if (applyBpm !== false && item.parsed.bpm) {
      state.bpm = T.clamp(item.parsed.bpm, 50, 140);
      renderBpm();
      AE.setBpm(state.bpm);
      savePrefs();
    }
    renderSongLibrary();
    renderSong();
  }

  function renderSong() {
    var song = songState.song;
    if (!song) return;
    var views = songMeasureViews();
    var total = views.length;
    var flats = songFlats();

    $('#songMeta').textContent = '1=' + SongLib.pcName(SongLib.mod(song.keySemi + songState.shift, 12), flats) +
      ' · ' + song.timeSig + ' · ' + total + ' 小节';
    $('#trackTitle').textContent = song.title;
    $('#songKeyBadge').textContent = songState.shift === 0
      ? '原调 ' + song.keyName
      : (songState.shift > 0 ? '+' : '') + songState.shift + ' → ' + SongLib.pcName(SongLib.mod(song.keySemi + songState.shift, 12), flats);

    $('#songTrack').innerHTML = views.map(function (v, i) {
      return '<div class="track-bar' + (i === songState.bar ? ' is-live' : '') + '" data-bar="' + i + '">' +
        '<span class="track-bar__idx">BAR ' + (i + 1) + '</span>' +
        '<span class="track-bar__chord">' + (v.chord || '—') + '</span>' +
        '<span class="track-bar__solf">' + (v.solfege || '') + '</span>' +
        '<span class="track-bar__lyric">' + (v.lyric || '') + '</span>' +
        '</div>';
    }).join('');

    // 分轨胶囊
    var tracks = [
      { id: 'melody', label: '旋律', icon: 'music' },
      { id: 'kick', label: '底鼓', icon: 'drum' },
      { id: 'click', label: '节拍器', icon: 'clock' }
    ];
    $('#songTracks').innerHTML = tracks.map(function (t) {
      var on = songState.tracks[t.id];
      return '<button class="track-pill' + (on ? ' is-on' : '') + '" data-track="' + t.id + '" aria-pressed="' + (on ? 'true' : 'false') + '">' +
        '<i data-lucide="' + t.icon + '"></i><span>' + t.label + '</span></button>';
    }).join('');
    bootstrapIcons();

    updateKaraoke(songState.bar || 0);
    updateSongProgress(songState.bar || 0);
  }

  function updateKaraoke(i) {
    var views = songMeasureViews();
    if (!views.length) return;
    var idx = T.clamp(i || 0, 0, views.length - 1);
    var cur = views[idx];
    $('#karaChord').textContent = cur.chord || '—';
    $('#karaNotes').textContent = cur.solfege || '—';
    $('#karaLyric').textContent = cur.lyric || '（本小节无词）';
    $('#karaNext').textContent = views[idx + 1] ? views[idx + 1].chord : '—';
  }

  function updateSongProgress(i) {
    var total = songState.song ? songState.song.measures.length : 0;
    var pct = total ? ((i + 1) / total) * 100 : 0;
    $('#songProgressFill').style.width = pct + '%';
    $('#songBarText').textContent = (total ? i + 1 : 0) + ' / ' + total;
  }

  function markSongBar(i) {
    var bars = $$('#songTrack .track-bar');
    bars.forEach(function (el, idx) { el.classList.toggle('is-live', idx === i); });
    var ind = $('#songNowBar');
    if (i === null || i === undefined) {
      ind.classList.remove('is-live');
      ind.innerHTML = '<span class="now-bar__dot"></span>未播放';
      return;
    }
    songState.bar = i;
    ind.classList.add('is-live');
    ind.innerHTML = '<span class="now-bar__dot"></span>第 ' + (i + 1) + ' / ' + bars.length + ' 小节';
    updateKaraoke(i);
    updateSongProgress(i);
    var live = bars[i];
    if (live && live.scrollIntoView) {
      live.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
  }

  function playSong() {
    if (!songState.song) { toast('先选一首曲子'); return; }
    ensureAudio().then(function (ok) {
      if (!ok) return;
      var song = songState.song;
      if (!song.measures.length) { toast('这条谱子没有小节'); return; }
      stopAllSequences();
      stopSong(true);
      songState.playing = true;

      var beats = Math.round(song.beats) || 4;
      AE.startSequence({
        bars: SongLib.toBars(song, songState.shift),
        style: 'pad',
        loop: songState.loop,
        bpm: state.bpm,
        spb: beats * 4,
        piano: false,
        melody: songState.tracks.melody,
        drums: songState.tracks.kick,
        click: songState.tracks.click,
        kickSteps: SongLib.kickSteps(beats),
        clickSteps: SongLib.clickSteps(beats),
        onBar: function (i) { markSongBar(i); },
        onNote: function (m, ms) { flashKey(m, ms); },
        onEnd: function () {
          songState.playing = false;
          markSongBar(null);
          $('#songPlay').classList.remove('is-on');
        }
      });
      $('#songPlay').classList.add('is-on');
      markSongBar(0);
    });
  }

  function stopSong(silent) {
    if (songState.playing) AE.stopSequence();
    songState.playing = false;
    songState.bar = 0;
    markSongBar(null);
    updateSongProgress(0);
    if (songState.song) updateKaraoke(0);
    var btn = $('#songPlay');
    if (btn) btn.classList.remove('is-on');
    if (!silent) clearAllLights();
  }

  function openImport() {
    var m = $('#importModal');
    m.classList.add('is-open');
    m.setAttribute('aria-hidden', 'false');
    if (!$('#importText').value) $('#importText').value = songState.text || '';
    $('#importStatus').textContent = '';
    $('#importStatus').className = 'modal__status';
    setTimeout(function () { $('#importText').focus(); }, 60);
  }

  function closeImport() {
    var m = $('#importModal');
    m.classList.remove('is-open');
    m.setAttribute('aria-hidden', 'true');
  }

  function importSource(text) {
    var parsed = SongLib.parse(text);
    var st = $('#importStatus');
    if (!parsed.measures.length) {
      st.textContent = '解析失败：' + (parsed.warnings[0] || '没有识别到小节，请检查 | 与数字');
      st.className = 'modal__status is-bad';
      return false;
    }
    var name = parsed.title || '导入曲目';
    songState.custom = { name: name, text: text, parsed: parsed };
    try { localStorage.setItem(CUSTOM_KEY, text); } catch (e) { /* 忽略 */ }

    st.textContent = '已解析 ' + parsed.measures.length + ' 小节' +
      (parsed.warnings.length ? ' · ' + parsed.warnings.join('，') : '');
    st.className = 'modal__status is-good';

    renderSongLibrary();
    var item = libraryItems().filter(function (it) { return it.key === 'custom'; })[0];
    loadSong(item);
    closeImport();
    toast('已载入《' + name + '》 · ' + parsed.measures.length + ' 小节');
    return true;
  }

  function bindSong() {
    $('#songList').addEventListener('click', function (e) {
      var b = e.target.closest('.song-item');
      if (!b) return;
      ensureAudio();
      var key = b.dataset.songkey;
      var item = libraryItems().filter(function (it) { return it.key === key; })[0];
      loadSong(item);
    });

    $('#songPlay').addEventListener('click', function () {
      if (songState.playing) { stopSong(); return; }
      playSong();
    });
    $('#songStop').addEventListener('click', function () { stopSong(); });

    $('#songLoop').addEventListener('click', function () {
      songState.loop = !songState.loop;
      var b = $('#songLoop');
      b.classList.toggle('is-on', songState.loop);
      b.setAttribute('aria-pressed', songState.loop ? 'true' : 'false');
      toast(songState.loop ? '循环开启' : '循环关闭');
      if (songState.playing) playSong();
    });

    $('#songTracks').addEventListener('click', function (e) {
      var b = e.target.closest('.track-pill');
      if (!b) return;
      var id = b.dataset.track;
      songState.tracks[id] = !songState.tracks[id];
      b.classList.toggle('is-on', songState.tracks[id]);
      b.setAttribute('aria-pressed', songState.tracks[id] ? 'true' : 'false');
      if (songState.playing) playSong();
    });

    $$('.shift-group .chip').forEach(function (b) {
      b.addEventListener('click', function () {
        if (!songState.song) return;
        songState.shift = T.clamp(songState.shift + Number(b.dataset.shift), -11, 11);
        if (songState.playing) playSong(); else renderSong();
        renderSong();
        toast('移调 ' + (songState.shift > 0 ? '+' : '') + songState.shift + ' 半音');
      });
    });

    $('#songImport').addEventListener('click', openImport);
    $('#importModal').addEventListener('click', function (e) {
      if (e.target.closest('[data-close]')) closeImport();
    });
    $('#importConfirm').addEventListener('click', function () {
      importSource($('#importText').value);
    });
    $('#importSample').addEventListener('click', function () {
      $('#importText').value = SongLib.sampleText('sample-push');
      $('#importStatus').textContent = '已填入示例，可直接解析或先改一改';
      $('#importStatus').className = 'modal__status';
    });
    $('#importFile').addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0];
      if (!f) return;
      var reader = new FileReader();
      reader.onload = function () {
        $('#importText').value = String(reader.result || '');
        $('#importStatus').textContent = '已读取 ' + f.name + '，点「解析并载入」';
        $('#importStatus').className = 'modal__status';
      };
      reader.readAsText(f, 'utf-8');
    });
  }

  /* ---------- YouTube 抽屉 ---------- */
  // 本机中转是否在线：在线就走它，浏览器完全不碰外网
  function refreshYtChannel() {
    var el = $('#ytChan');
    if (!el) return Promise.resolve(false);
    return YTStudio.discoverLocal(true).then(function (base) {
      var info = YTStudio.localInfo();
      if (base) {
        el.hidden = false;
        el.className = 'yt-chan';
        el.textContent = '本地通道已接通 · 127.0.0.1:' + base.split(':').pop()
          + (info.route ? ' · 经 ' + info.route : '');
        return true;
      }
      el.hidden = false;
      el.className = 'yt-chan is-off';
      el.textContent = '没检测到本地中转。双击项目文件夹里的「启动中转.bat」，'
        + '它会用你的代理去连 Google，浏览器只连本机。启动后点「网络诊断」重新检测。';
      return false;
    });
  }

  function openYT() {
    var d = $('#ytDrawer');
    d.classList.add('is-open');
    d.setAttribute('aria-hidden', 'false');
    $('#ytKey').value = YTStudio.getKey();
    if (!$('#ytQuery').value && songState.song) $('#ytQuery').value = songState.song.title;

    var has = YTStudio.hasKey();
    $('#ytKeyBox').open = !has;
    updateYtKeyUI(has ? 'on' : 'off');
    setYtEmpty(!$('#ytResults').children.length && !$('#ytPlayer').innerHTML);

    refreshYtChannel().then(function (on) {
      if (!has) {
        setYtStatus('还没配置 API Key。点下方「API Key 未配置」展开，粘贴后即可在应用内搜索。');
      } else if (on) {
        setYtStatus('已配置 API Key（' + YTStudio.maskKey() + '），走本地通道，搜索很快。', 'good');
      } else {
        setYtStatus('已配置 API Key（' + YTStudio.maskKey() + '）。');
      }
    });

    setTimeout(function () { (has ? $('#ytQuery') : $('#ytKey')).focus(); }, 80);
  }

  function closeYT() {
    var d = $('#ytDrawer');
    d.classList.remove('is-open');
    d.setAttribute('aria-hidden', 'true');
  }

  // tone: undefined | 'bad' | 'good'（兼容旧的 true 传参）
  function setYtStatus(msg, tone) {
    var el = $('#ytStatus');
    var t = tone === true ? 'bad' : tone;
    el.textContent = msg;
    el.className = 'yt-status' + (t === 'bad' ? ' is-bad' : '') + (t === 'good' ? ' is-good' : '');
  }

  function setYtNote(msg, tone) {
    var el = $('#ytKeyNote');
    if (!el) return;
    if (msg) {
      el.textContent = msg;
      el.className = 'yt-keybox__note' + (tone === 'bad' ? ' is-bad' : tone === 'good' ? ' is-good' : '');
      el.dataset.msg = '1';
    } else if (el.dataset.msg) {
      el.textContent = 'Key 只存在本机浏览器（localStorage），不会发到任何服务器。';
      el.className = 'yt-keybox__note';
      el.dataset.msg = '';
    }
  }

  function updateYtKeyUI(state) {
    var dot = $('#ytKeyDot'), label = $('#ytKeyLabel'), hint = $('#ytKeyHint');
    if (!dot) return;
    dot.className = 'yt-keybox__dot' + (state === 'on' ? ' is-on' : state === 'bad' ? ' is-bad' : '');
    if (state === 'on') {
      label.textContent = 'API Key 已配置';
      hint.textContent = YTStudio.maskKey();
    } else if (state === 'bad') {
      label.textContent = 'API Key 有问题';
      hint.textContent = '点此修正';
    } else {
      label.textContent = 'API Key 未配置';
      hint.textContent = '点此配置';
    }
  }

  // 网络慢的时候必须让人看到「还在动」，否则就像卡死
  function startYtTicker(prefix) {
    var t0 = Date.now();
    setYtStatus(prefix + '0s…');
    var iv = setInterval(function () {
      setYtStatus(prefix + Math.round((Date.now() - t0) / 1000) + 's…');
    }, 1000);
    return function stop() { clearInterval(iv); };
  }

  // 保存并测试；auto=true 表示是粘贴后自动触发，不重复弹提示
  function saveYtKey(auto) {
    var v = $('#ytKey').value.trim().replace(/\s+/g, '');
    if (!v) {
      YTStudio.clearKey();
      updateYtKeyUI('off');
      setYtNote('');
      setYtStatus('已清除 API Key，搜索会改为打开 YouTube 网页。');
      return;
    }

    YTStudio.setKey(v);
    updateYtKeyUI('on');
    toast('已保存 Key，正在测试连接…');

    var stop = startYtTicker('正在测试连接，');
    YTStudio.testKey(v).then(function (r) {
      stop();
      if (r.ok) {
        updateYtKeyUI('on');
        setYtNote('连接正常，Key 可用（' + r.ms + 'ms · ' + (r.viaLocal ? '本地通道' : (r.host || '').replace('https://', '')) + '）。'
          + (YTStudio.looksValid(v) ? '' : '注意：这串不像标准的 39 位 Key，但接口接受了。'), 'good');
        setYtStatus('API Key 可用，可以搜索了。', 'good');
        $('#ytKeyBox').open = false;
        refreshYtChannel();
        if ($('#ytQuery').value.trim() && !YTStudio.parseVideoId($('#ytQuery').value)) runYtSearch();
        else if (!auto) $('#ytQuery').focus();
      } else {
        updateYtKeyUI('bad');
        setYtNote(r.info.message, 'bad');
        if (r.info.reason === 'timeout') {
          setYtStatus(YTStudio.localInfo().base
            ? 'Key 没错，但接口 18 秒没回。点「网络诊断」看中转那一段。'
            : 'Key 没错，是浏览器连不上 Google。双击项目里的「启动中转.bat」再回来点一次。', 'bad');
        } else {
          setYtStatus('Key 测试没通过，具体原因见下方说明。', 'bad');
        }
        $('#ytKeyBox').open = true;
      }
    });
  }

  function renderYtChips() {
    var box = $('#ytChips');
    if (!box) return;
    box.innerHTML = YTStudio.recipes.map(function (r) {
      return '<button class="yt-chip" data-recipe="' + r.key + '">' + r.label + '</button>';
    }).join('');
  }

  function recipeQuery(key) {
    var r = null;
    YTStudio.recipes.forEach(function (x) { if (x.key === key) r = x; });
    if (!r) return '';
    var base = $('#ytQuery').value.trim();
    // 输入框里已经是一串搜索词时，先剥掉之前加过的英文后缀，避免叠加
    base = base.replace(/\s+(backing track|karaoke|piano tutorial|chords|drumless)$/i, '');
    if (!base && songState.song) base = songState.song.title;
    if (!base) return '';
    return r.make(base);
  }

  function setYtEmpty(show) {
    var el = $('#ytEmpty');
    if (el) el.hidden = !show;
  }

  function renderYtResults(items) {
    setYtEmpty(!items.length);
    $('#ytResults').innerHTML = items.map(function (it) {
      return '<button class="yt-item" data-video="' + it.id + '" data-title="' + encodeURIComponent(it.title) + '">' +
        (it.thumb ? '<img src="' + it.thumb + '" alt="" loading="lazy" onerror="this.style.opacity=0" />' : '<img alt="" />') +
        '<span class="yt-item__body">' +
        '<span class="yt-item__title">' + it.title + '</span>' +
        '<span class="yt-item__ch">' + (it.channel || '') + (it.published ? ' · ' + it.published : '') + '</span>' +
        '</span></button>';
    }).join('');
  }

  function ytEmbed(id) {
    setYtEmpty(false);
    var tip = $('#ytTip');
    if (tip) tip.hidden = false;
    $('#ytPlayer').innerHTML = '<iframe src="' + YTStudio.embedUrl(id, true) +
      '" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>';
  }

  function runYtSearch() {
    var q = $('#ytQuery').value.trim();
    if (!q) { setYtStatus('先输入歌名，或直接把 YouTube 链接粘进来。', 'bad'); return; }

    var directId = YTStudio.parseVideoId(q);
    if (directId) {
      ytEmbed(directId);
      setYtStatus('已内嵌视频 ' + directId + '（点上方播放键开始）', 'good');
      return;
    }

    if (!YTStudio.hasKey()) {
      window.open(YTStudio.searchUrl(q), '_blank');
      setYtStatus('没有 API Key，已在浏览器打开搜索结果。想在应用内搜：展开下方 Key 配置并粘贴。');
      $('#ytKeyBox').open = true;
      return;
    }

    var btn = $('#ytSearchBtn');
    btn.disabled = true;
    btn.classList.add('is-busy');
    $('#ytResults').innerHTML = '';

    var stop = startYtTicker('搜索中，');
    YTStudio.search(q).then(function (res) {
      stop();
      btn.disabled = false;
      btn.classList.remove('is-busy');
      if (!res.ok) {
        var hint = '';
        if (res.reason === 'timeout' && !YTStudio.localInfo().base) {
          hint = ' 在项目文件夹里双击「启动中转.bat」，浏览器就不用直连 Google 了。';
        }
        setYtStatus((res.message || '搜索失败，请检查 Key 或网络。') + hint, 'bad');
        if (res.reason && res.reason !== 'network' && res.reason !== 'timeout') {
          updateYtKeyUI('bad');
          $('#ytKeyBox').open = true;
          setYtNote(res.message, 'bad');
        }
        refreshYtChannel();
        return;
      }
      if (!res.items.length) {
        setYtEmpty(false);
        setYtStatus('没有结果，换个关键词试试（或直接用「配方」按钮）。', 'bad');
        return;
      }
      setYtStatus('找到 ' + res.items.length + ' 条结果（' + res.ms + 'ms），点一条即可内嵌播放。', 'good');
      renderYtResults(res.items);
    });
  }

  function runDiagnose() {
    var btn = $('#ytDiag');
    btn.disabled = true;
    var stop = startYtTicker('正在测速，');
    YTStudio.diagnose().then(function (rows) {
      stop();
      btn.disabled = false;
      var bad = rows.filter(function (r) { return !r.ok; }).length;
      var txt = rows.map(function (r) {
        var name = r.name.split('（')[0];
        if (name.length > 14) name = name.slice(0, 13) + '…';
        return name + ' ' + (r.ok ? (r.ms < 1000 ? r.ms + 'ms' : Math.round(r.ms / 100) / 10 + 's') : '不通');
      }).join(' ｜ ');
      var localOn = !!YTStudio.localInfo().base;
      var tail = localOn
        ? '　→ 本地通道已接通，搜索走它。'
        : (bad ? '　→ 有 ' + bad + ' 项不通：双击「启动中转.bat」让 Node 代连。' : '　→ 都能通。');
      setYtStatus('诊断：' + txt + tail, localOn ? 'good' : bad ? 'bad' : 'good');
    });
  }

  function bindYT() {
    $('#openYT').addEventListener('click', openYT);
    $('#ytDrawer').addEventListener('click', function (e) {
      if (e.target.closest('[data-yt-close]')) closeYT();
    });
    $('#ytSearchBtn').addEventListener('click', runYtSearch);
    $('#ytQuery').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); runYtSearch(); }
    });
    $('#ytResults').addEventListener('click', function (e) {
      var b = e.target.closest('.yt-item');
      if (!b) return;
      ytEmbed(b.dataset.video);
      setYtStatus('正在播放：' + decodeURIComponent(b.dataset.title || ''), 'good');
    });

    // Key：保存 / 清除 / 粘贴即测
    $('#ytKeySave').addEventListener('click', function () { saveYtKey(false); });
    $('#ytKeyClear').addEventListener('click', function () {
      $('#ytKey').value = '';
      saveYtKey(true);
    });
    $('#ytKey').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); saveYtKey(false); }
    });
    $('#ytKey').addEventListener('paste', function () {
      setTimeout(function () {
        if ($('#ytKey').value.trim().length > 20) saveYtKey(true);
      }, 60);
    });

    // 搜索配方
    renderYtChips();
    $('#ytChips').addEventListener('click', function (e) {
      var c = e.target.closest('.yt-chip');
      if (!c) return;
      var q = recipeQuery(c.dataset.recipe);
      if (!q) { setYtStatus('先输入歌名，或从曲库载入一首曲子。', 'bad'); return; }
      $('#ytQuery').value = q;
      runYtSearch();
    });

    $('#ytOpenTab').addEventListener('click', function () {
      var q = $('#ytQuery').value.trim();
      window.open(YTStudio.searchUrl(q || (songState.song ? songState.song.title : '')), '_blank');
    });
    $('#ytDiag').addEventListener('click', runDiagnose);
  }

  function restoreCustomSong() {
    try {
      var raw = localStorage.getItem(CUSTOM_KEY);
      if (!raw) return;
      var parsed = SongLib.parse(raw);
      if (!parsed.measures.length) return;
      songState.custom = { name: parsed.title, text: raw, parsed: parsed };
    } catch (e) { /* 忽略 */ }
  }

  /* ============================================================
     模块切换 / Dock
     ============================================================ */
  function switchModule(name) {
    state.module = name;
    $$('.panel').forEach(function (p) { p.classList.toggle('is-active', p.dataset.panel === name); });
    $$('.dock__item').forEach(function (b) { b.classList.toggle('is-active', b.dataset.module === name); });
    $('#stage').scrollTop = 0;
    closePopover();
    savePrefs();
  }

  function bindDock() {
    $('#dock').addEventListener('click', function (e) {
      var b = e.target.closest('.dock__item');
      if (!b) return;
      ensureAudio();
      switchModule(b.dataset.module);

      // 首次进入练耳模块时自动出一道题（音频没就绪也先把题面准备好）
      if (b.dataset.module === 'ear' && !PR.earState().question) {
        ensureAudio();
        PR.setEarMode(PR.earState().mode || 'interval');
      }
    });
  }

  /* ============================================================
     Arena 子面板
     ============================================================ */
  function switchArena(tab) {
    state.arena.tab = tab;
    $$('.arena-pane').forEach(function (p) { p.classList.toggle('is-active', p.id === 'pane-' + tab); });
    $$('#arenaTabs .seg-btn').forEach(function (b) { b.classList.toggle('is-active', b.dataset.arena === tab); });
    savePrefs();
  }

  function bindArenaTabs() {
    $('#arenaTabs').addEventListener('click', function (e) {
      var b = e.target.closest('.seg-btn');
      if (!b) return;
      ensureAudio();
      switchArena(b.dataset.arena);
    });
  }

  function stopAllSequences() {
    if (playing.studio || AE.isPlaying()) {
      AE.stopSequence();
      playing.studio = false;
      markPlayingBar(null);
      $('#progPlay') && $('#progPlay').classList.remove('is-on');
    }
    if (playing.groove) {
      playing.groove = false;
      renderBeatViz();
      $('#groovePlay') && $('#groovePlay').classList.remove('is-on');
      var ind = $('#grooveBar');
      if (ind) { ind.classList.remove('is-live'); ind.innerHTML = '<span class="now-bar__dot"></span>未播放'; }
    }
    clearAllLights();
  }

  /* ============================================================
     全局快捷键
     ============================================================ */
  function bindShortcuts() {
    document.addEventListener('keydown', function (e) {
      if (isTypingTarget(e.target)) return;
      if (e.key === ' ') {
        e.preventDefault();
        handlePlayPause();
      } else if (e.key === 'r' || e.key === 'R') {
        if (e.metaKey || e.ctrlKey) return;
        e.preventDefault();
        handleReplay();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setKey(state.keyIndex + 1);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setKey(state.keyIndex - 1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        state.bpm = T.clamp(state.bpm - 5, 50, 140);
        renderBpm();
        AE.setBpm(state.bpm);
        savePrefs();
        toast('BPM ' + state.bpm);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        state.bpm = T.clamp(state.bpm + 5, 50, 140);
        renderBpm();
        AE.setBpm(state.bpm);
        savePrefs();
        toast('BPM ' + state.bpm);
      }
    });
  }

  function handlePlayPause() {
    if (state.module === 'studio') {
      if (playing.studio) stopProgression(); else playProgression();
    } else if (state.module === 'groove') {
      if (playing.groove) stopGroove(); else playGroove();
    } else if (state.module === 'ear') {
      ensureAudio();
      PR.earReplay();
    } else if (state.module === 'song') {
      if (songState.playing) stopSong(); else playSong();
    } else {
      if (state.arena.tab === 'flash') {
        if (PR.flashState().running) PR.stopFlash(); else PR.startFlash();
      } else if (state.arena.tab === 'minus') {
        if (PR.minusState().playing) PR.stopMinus(); else PR.playMinus();
      } else if (state.arena.tab === 'flow') {
        if (PR.flowState().playing) PR.stopFlow(); else PR.playFlow();
      } else {
        if (PR.lickState().playing) PR.stopLick(); else PR.playLick();
      }
    }
  }

  function handleReplay() {
    if (state.module === 'studio') {
      stopProgression();
      playProgression();
    } else if (state.module === 'groove') {
      stopGroove();
      playGroove();
    } else if (state.module === 'ear') {
      ensureAudio();
      PR.earReplay();
    } else if (state.module === 'song') {
      if (songState.playing) stopSong(); else playSong();
    } else {
      if (state.arena.tab === 'flash') {
        PR.startFlash();
      } else if (state.arena.tab === 'minus') {
        PR.stopMinus(); PR.playMinus();
      } else if (state.arena.tab === 'flow') {
        PR.stopFlow(); PR.playFlow();
      } else {
        PR.stopLick(); PR.playLick();
      }
    }
  }

  /* ============================================================
     Web MIDI
     ============================================================ */
  function setMidiCapsule(stateName, text) {
    var el = $('#midiStatus');
    el.dataset.state = stateName;
    $('#midiText').textContent = text;
  }

  function initMidi() {
    if (!navigator.requestMIDIAccess) {
      setMidiCapsule('sim', '键盘/鼠标模拟模式');
      return;
    }
    navigator.requestMIDIAccess({ sysex: false }).then(function (access) {
      midiAccess = access;
      bindMidiInputs();
      access.onstatechange = function () { bindMidiInputs(); };
    }).catch(function () {
      setMidiCapsule('sim', '键盘/鼠标模拟模式');
    });
  }

  function bindMidiInputs() {
    if (!midiAccess) return;
    var names = [];
    midiAccess.inputs.forEach(function (input) {
      names.push(input.name);
      input.onmidimessage = onMidiMessage;
    });
    if (names.length) {
      setMidiCapsule('connected', names[0] + (names.length > 1 ? ' +' + (names.length - 1) : ''));
    } else {
      setMidiCapsule('sim', '键盘/鼠标模拟模式');
    }
  }

  function onMidiMessage(msg) {
    var data = msg.data;
    var cmd = data[0] & 0xf0;
    var note = data[1];
    var vel = data[2];

    if (cmd === 0x90 && vel > 0) {
      ensureAudio();
      press(note, 'midi');
    } else if (cmd === 0x80 || (cmd === 0x90 && vel === 0)) {
      release(note, 'midi');
    }
  }

  /* ============================================================
     初始化
     ============================================================ */
  function initPracticeBridge() {
    PR.init({
      keyIndex: function () { return state.keyIndex; },
      bpm: function () { return state.bpm; },
      ts: function () { return state.ts; },
      flashKey: function (m, ms) { flashKey(m, ms); },
      clearFlash: function () { clearAllLights(); },
      toast: toast,
      onEar: function (s) {
        renderEarUI(s);
        var fb = $('#earFeedback');
        if (s.locked && s.total) {
          var lastOk = s.streak > 0;
          fb.textContent = lastOk
            ? '正确 · 连胜 ' + s.streak + ' · 正确率 ' + s.accuracy + '%'
            : '继续听，正确率 ' + s.accuracy + '%';
          fb.className = 'ear-feedback ' + (lastOk ? 'is-good' : 'is-bad');
        }
      },
      onFlash: function (s) { renderFlash(s); },
      onMinus: function (s) { renderMinus(s); },
      onFlow: function (s) { renderFlowState(s); },
      onLick: function (s) { renderLick(s); }
    });
  }

  function applyRestoredSelections() {
    $$('#extChips .chip').forEach(function (c) { c.classList.toggle('is-active', c.dataset.ext === state.studio.ext); });
    $$('#slashChips .chip').forEach(function (c) { c.classList.toggle('is-active', c.dataset.slash === state.studio.slash); });
    $$('#voicingTabs .seg-btn').forEach(function (b) { b.classList.toggle('is-active', b.dataset.voicing === state.studio.voicing); });
    $$('#flashKeys .seg-btn').forEach(function (b) { b.classList.toggle('is-active', b.dataset.keys === state.arena.flash.keys); });
    $$('#flashLevel .seg-btn').forEach(function (b) { b.classList.toggle('is-active', b.dataset.level === state.arena.flash.level); });
    $$('#flashGap .seg-btn').forEach(function (b) { b.classList.toggle('is-active', Number(b.dataset.gap) === state.arena.flash.gap); });
  }

  function init() {
    loadPrefs();

    state.mixer = { piano: true, drums: true, click: true };

    // 先接好训练模块的回调，后续渲染才能拿到正确的调性
    initPracticeBridge();

    // 顶栏
    renderKeyStrip();
    renderDisplayMode();
    renderBpm();
    renderTimeSig();
    renderPadState();

    // 键盘
    buildKeyboard();
    bindKeyboardInput();

    // 模块 1
    bindStudio();
    renderStudio();

    // 模块 2
    bindGroove();
    renderGroove();
    renderGrooveLabel();

    // 模块 3
    renderDegreePad();
    bindEar();
    renderEarUI(PR.earState());

    // 模块 4
    bindArenaTabs();
    bindFlash();
    bindMinus();
    bindFlow();
    bindLick();
    renderMinus(PR.minusState());
    renderFlowStatic();
    renderLickStatic();

    // 模块 5：跟弹曲库
    bindSong();
    bindYT();
    restoreCustomSong();
    renderSongLibrary();
    var customItem = libraryItems().filter(function (it) { return it.key === 'custom'; })[0];
    loadSong(customItem || libraryItems()[0], false);

    // 恢复选项
    PR.setFlashOption('keys', state.arena.flash.keys);
    PR.setFlashOption('level', state.arena.flash.level);
    PR.setFlashOption('gap', state.arena.flash.gap);
    PR.setRamp(state.arena.ramp);
    applyRestoredSelections();

    // 导航
    bindDock();
    bindTopbar();
    bindShortcuts();
    switchModule(state.module);
    switchArena(state.arena.tab);

    // 音频参数
    AE.setBpm(state.bpm);
    AE.setTimeSig(state.ts);
    AE.setMixer('piano', true);
    AE.setMixer('drums', true);
    AE.setMixer('click', true);

    initMidi();
    svgIcons();

    // 首次手势解锁音频
    var unlock = function () {
      AE.init();
      document.removeEventListener('pointerdown', unlock);
      document.removeEventListener('keydown', unlock);
    };
    document.addEventListener('pointerdown', unlock);
    document.addEventListener('keydown', unlock);

    // 离开页面释放
    window.addEventListener('beforeunload', function () {
      try { AE.stopSequence(); AE.padStop(); } catch (e) { /* noop */ }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
