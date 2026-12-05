/* ============================================================
   youtube.js — YouTube 检索与内嵌播放
   · 填了 YouTube Data API v3 Key → 应用内搜索（可测试连接）
   · 没填 Key → 生成搜索链接 / 用 oEmbed 解析粘贴的链接
   ============================================================ */
window.YTStudio = (function () {
  'use strict';

  var KEY_STORE = 'accompanist.youtube.key';
  var META_STORE = 'accompanist.youtube.meta';
  var memKey = ''; // localStorage 被禁（file:// 某些配置）时的内存兜底

  /* ---------- Key 存取 ---------- */
  function getKey() {
    try { return localStorage.getItem(KEY_STORE) || memKey; } catch (e) { return memKey; }
  }
  function setKey(k) {
    var v = String(k || '').trim();
    memKey = v;
    try {
      if (v) {
        localStorage.setItem(KEY_STORE, v);
        localStorage.setItem(META_STORE, JSON.stringify({ savedAt: Date.now() }));
      } else {
        localStorage.removeItem(KEY_STORE);
        localStorage.removeItem(META_STORE);
      }
    } catch (e) { /* 隐私模式 / file:// 禁用存储时靠内存值工作 */ }
  }
  function clearKey() { setKey(''); }
  function hasKey() { return !!getKey(); }
  function getMeta() {
    try { return JSON.parse(localStorage.getItem(META_STORE) || '{}') || {}; } catch (e) { return {}; }
  }
  function maskKey(k) {
    var s = String(k || getKey());
    if (!s) return '';
    if (s.length <= 10) return s.slice(0, 3) + '…';
    return s.slice(0, 6) + '…' + s.slice(-4);
  }
  // Google 的 Key 通常是 AIza + 35 位，共 39 位；这里只做友好提醒，不做硬拦截
  function looksValid(k) { return /^AIza[0-9A-Za-z_-]{35}$/.test(String(k || '').trim()); }

  /* ---------- URL 工具 ---------- */
  function searchUrl(q) {
    return 'https://www.youtube.com/results?search_query=' + encodeURIComponent(q || '');
  }
  function watchUrl(id) { return 'https://www.youtube.com/watch?v=' + id; }
  function embedUrl(id, autoplay) {
    return 'https://www.youtube.com/embed/' + id + '?rel=0&modestbranding=1' + (autoplay ? '&autoplay=1' : '');
  }

  function parseVideoId(input) {
    var s = String(input || '').trim();
    if (!s) return '';
    var m = s.match(/(?:youtu\.be\/|[?&]v=|\/embed\/|\/live\/|\/shorts\/)([A-Za-z0-9_-]{11})/);
    if (m) return m[1];
    if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;
    return '';
  }

  /* ---------- 错误翻译 ---------- */
  // 把 Google 的英文 reason 翻成能直接照做的中文提示
  function explain(err, httpStatus) {
    var e = err || {};
    var list = e.errors || [];
    var reason = (list[0] && list[0].reason) || e.status || '';
    var raw = e.message || '';

    // 先看原文，Google 常把真实原因塞在 message 里、reason 却只给 badRequest
    if (/api key not valid|api_key_invalid|invalid api key|bad api key/i.test(raw)) {
      return { reason: 'keyInvalid', message: 'Key 无效。确认复制的是完整 39 位（AIza 开头），没有多空格或换行；新建的 Key 有时要等 1–2 分钟才生效。' };
    }
    if (/referer|referrer/i.test(raw)) {
      return {
        reason: 'referrer',
        message: 'Key 的「应用限制」把当前来源拦住了。用 file:// 打开时浏览器不发 Referer，受限 Key 会被拒 —— 到云端控制台把该 Key 的应用限制改成「无」，或给「网站」加上 http://localhost。'
      };
    }
    if (/has not been used in project|is disabled|service_disabled|not enabled/i.test(raw)) {
      return { reason: 'accessNotConfigured', message: '这个项目还没启用 YouTube Data API v3。到「API 和服务 → 库」搜到它并点启用，等 1–2 分钟再试。' };
    }
    if (/quota|daily limit/i.test(raw)) {
      return { reason: 'quotaExceeded', message: '今天的免费配额用完了（10,000 单位/天，一次搜索约 100）。等太平洋时间零点重置，或换个项目建新 Key。' };
    }

    switch (reason) {
      case 'keyInvalid':
      case 'keyExpired':
      case 'API_KEY_INVALID':
        return { reason: reason, message: 'Key 无效或已失效，请重新复制（AIza 开头、共 39 位）。' };
      case 'keyDisabled':
        return { reason: reason, message: '这个 Key 已被停用，去控制台重新启用。' };
      case 'dailyLimitExceeded':
      case 'quotaExceeded':
        return { reason: reason, message: '今天的免费配额用完了（10,000 单位/天，一次搜索约 100）。要么等太平洋时间零点重置，要么换个项目建新 Key。' };
      case 'accessNotConfigured':
      case 'SERVICE_DISABLED':
        return { reason: reason, message: '这个项目还没启用 YouTube Data API v3。到「API 和服务 → 库」里搜到它并点启用，等 1–2 分钟再试。' };
      case 'rateLimitExceeded':
        return { reason: reason, message: '请求太快被限流，歇几秒再搜。' };
      case 'forbidden':
        return { reason: reason, message: '被拒绝（403）：多为 Key 限制或该 Key 不属于已启用 API 的项目。' };
      case 'badRequest':
        return { reason: reason, message: raw ? ('Key 被拒绝：' + raw) : '请求格式有问题，检查 Key 是否粘多了空格或换行。' };
      default:
        return { reason: reason || 'unknown', message: raw || ('请求失败' + (httpStatus ? '（HTTP ' + httpStatus + '）' : '')) };
    }
  }

  /* ---------- 本机中转（yt-proxy.js）---------- */
  // 浏览器经常不走系统代理，直连 Google 必然超时；如果用户在项目目录跑了
  // `node yt-proxy.js`，我们就改从这里走，浏览器永远不碰外网。
  var LOCAL_PORTS = [8787, 8788, 9000];
  var localBase = '';      // '' 未检测 / 字符串 可用地址 / null 不可用
  var localRoute = '';     // 中转自己报告的线路，如「代理 127.0.0.1:7897」

  function pingLocal(port, timeout) {
    var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, timeout || 1200);
    var opts = { cache: 'no-store' };
    if (ctrl) opts.signal = ctrl.signal;
    return fetch('http://127.0.0.1:' + port + '/ping', opts)
      .then(function (r) { return r.json(); })
      .then(function (d) { clearTimeout(timer); return d && d.ok ? d : null; })
      .catch(function () { clearTimeout(timer); return null; });
  }

  function discoverLocal(force) {
    if (!force && localBase !== '') return Promise.resolve(localBase);
    var i = 0;
    function next() {
      if (i >= LOCAL_PORTS.length) { localBase = null; return Promise.resolve(null); }
      var port = LOCAL_PORTS[i++];
      return pingLocal(port, 1500).then(function (d) {
        if (d) {
          localBase = 'http://127.0.0.1:' + port;
          localRoute = d.route || '';
          return localBase;
        }
        return next();
      });
    }
    return next();
  }

  /* ---------- 网络请求（带超时） ---------- */
  // Google 的 YouTube API 有两个等价的入口域名，代理规则/线路对二者的表现常常不一样，
  // 所以一个连不上就换另一个，并把能用的那个记下来，本次会话后续都用它。
  var HOSTS = ['https://www.googleapis.com', 'https://youtube.googleapis.com'];
  var preferredHost = HOSTS[0];

  function hostList() {
    var list = [preferredHost];
    HOSTS.forEach(function (h) { if (list.indexOf(h) < 0) list.push(h); });
    return list;
  }

  function request(url, timeout) {
    var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = null;
    var opts = { method: 'GET', cache: 'no-store' };
    if (ctrl) opts.signal = ctrl.signal;
    if (timeout) timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, timeout);
    var t0 = Date.now();

    return fetch(url, opts).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (body) {
        if (timer) clearTimeout(timer);
        if (res.ok && !body.error) return { ok: true, data: body, ms: Date.now() - t0 };
        return { ok: false, data: body, status: res.status, ms: Date.now() - t0, info: explain(body.error, res.status) };
      });
    }).catch(function (e) {
      if (timer) clearTimeout(timer);
      var aborted = e && (e.name === 'AbortError' || /abort/i.test(e.message || ''));
      return {
        ok: false,
        reason: aborted ? 'timeout' : 'network',
        ms: Date.now() - t0,
        info: {
          reason: aborted ? 'timeout' : 'network',
          message: aborted
            ? '等了 ' + Math.round(timeout / 1000) + ' 秒没有响应。代理节点太慢或被限速时会这样，换个节点通常立刻好转。'
            : '连接被中断（' + (e.message || '网络错误') + '）。'
        }
      };
    });
  }

  // api: 'videos' | 'search'
  // 优先走本机中转；没有中转就在两个 Google 域名之间换
  function apiGet(api, params, timeout) {
    var kv = [];
    for (var k in params) kv.push(k + '=' + encodeURIComponent(params[k]));
    var qs = kv.join('&');

    return discoverLocal().then(function (base) {
      if (base) {
        return request(base + '/yt/' + api + '?' + qs, timeout).then(function (r) {
          r.host = '本地中转 ' + base.replace('http://', '');
          r.viaLocal = true;
          return r;
        });
      }

      var hosts = hostList();
      var i = 0;
      function attempt() {
        var host = hosts[i];
        return request(host + '/youtube/v3/' + api + '?' + qs, timeout).then(function (r) {
          // 网络层失败（超时/中断）才换域名；400/403 这类是业务错误，换域名没用
          if (!r.ok && (r.reason === 'network' || r.reason === 'timeout') && i < hosts.length - 1) {
            i++;
            return attempt();
          }
          // 只要这个域名在传输层答上了话（哪怕返回 400/403），就记住它，
          // 下次不必再拿那个连不上的域名先耗一次超时
          if (r.ok || typeof r.status === 'number') preferredHost = host;
          r.host = host;
          return r;
        });
      }
      return attempt();
    });
  }

  /* ---------- 测试 Key ---------- */
  // 用 videos.list 探一下（1 单位配额，比 search 的 100 便宜）
  function testKey(key) {
    var k = String(key || getKey() || '').trim();
    if (!k) return Promise.resolve({ ok: false, info: { reason: 'no-key', message: '还没填 Key。' } });

    return apiGet('videos', { part: 'id', id: 'dQw4w9WgXcQ', maxResults: 1, key: k }, 18000)
      .then(function (r) {
        if (r.ok) return { ok: true, info: { message: '连接正常（' + r.ms + 'ms）。' }, ms: r.ms, host: r.host, viaLocal: r.viaLocal };
        return { ok: false, info: r.info || { message: '测试失败。' }, ms: r.ms, host: r.host, viaLocal: r.viaLocal };
      });
  }

  /* ---------- 搜索 ---------- */
  function search(q, opts) {
    var key = getKey();
    if (!key) return Promise.resolve({ ok: false, reason: 'no-key', message: '没有配置 API Key。' });

    var o = opts || {};
    var params = {
      part: 'snippet',
      type: 'video',
      maxResults: o.maxResults || 9,
      order: o.order || 'relevance',
      q: q || '',
      key: key
    };

    return apiGet('search', params, 22000).then(function (r) {
      if (!r.ok) {
        var info = r.info || {};
        return { ok: false, reason: info.reason || r.reason || 'api', message: info.message || '接口返回错误。', ms: r.ms };
      }
      var items = (r.data.items || []).filter(function (it) {
        return it.id && it.id.videoId;
      }).map(function (it) {
        var th = it.snippet.thumbnails || {};
        return {
          id: it.id.videoId,
          title: it.snippet.title,
          channel: it.snippet.channelTitle,
          thumb: (th.medium || th.default || {}).url || '',
          published: (it.snippet.publishedAt || '').slice(0, 10)
        };
      });
      return { ok: true, items: items, ms: r.ms, host: r.host };
    });
  }

  /* ---------- 网络诊断：只测「通不通 + 多久」，不耗配额 ---------- */
  // no-cors 拿不到状态码，但能区分「连上了」和「连不上」，足够定位问题
  function ping(url, timeout) {
    var t0 = Date.now();
    var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, timeout || 8000);
    var opts = { mode: 'no-cors', cache: 'no-store' };
    if (ctrl) opts.signal = ctrl.signal;
    return fetch(url + '/generate_204?_=' + Date.now(), opts).then(function () {
      clearTimeout(timer);
      return { ok: true, ms: Date.now() - t0 };
    }).catch(function () {
      clearTimeout(timer);
      return { ok: false, ms: Date.now() - t0 };
    });
  }

  function diagnose() {
    var t0 = Date.now();
    var localRow = discoverLocal(true).then(function (base) {
      if (!base) return { name: '本地中转 yt-proxy.js', ok: false, ms: 0, dead: true };
      var s = Date.now();
      return fetch(base + '/ping', { cache: 'no-store' })
        .then(function (r) { return r.json(); })
        .then(function (d) {
          return { name: '本地中转(→' + (d.route || '?') + ')', ok: !!d.ok, ms: Date.now() - s };
        })
        .catch(function () { return { name: '本地中转', ok: false, ms: 0, dead: true }; });
    });

    var targets = [
      { name: 'www.googleapis.com', url: 'https://www.googleapis.com' },
      { name: 'youtube.googleapis.com', url: 'https://youtube.googleapis.com' },
      { name: 'i.ytimg.com（缩略图）', url: 'https://i.ytimg.com' },
      { name: 'www.youtube.com（内嵌播放）', url: 'https://www.youtube.com' }
    ];

    return localRow.then(function (first) {
      return Promise.all(targets.map(function (t) {
        return ping(t.url, 10000).then(function (r) {
          return { name: t.name, ok: r.ok, ms: r.ms };
        });
      })).then(function (rows) {
        return [first].concat(rows);
      });
    });
  }

  // 无需 Key：用 oEmbed 拿标题与作者
  function lookup(videoUrl) {
    return fetch('https://www.youtube.com/oembed?url=' + encodeURIComponent(videoUrl) + '&format=json')
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      });
  }

  /* ---------- 搜索词配方：给伴奏练习用的常用后缀 ---------- */
  var RECIPES = [
    { key: 'backing', label: '伴奏 / Backing', make: function (n) { return n + ' backing track'; } },
    { key: 'karaoke', label: '去人声', make: function (n) { return n + ' karaoke'; } },
    { key: 'piano', label: '钢琴教学', make: function (n) { return n + ' piano tutorial'; } },
    { key: 'chord', label: '和弦谱', make: function (n) { return n + ' chords'; } },
    { key: 'drum', label: '鼓点', make: function (n) { return n + ' drumless'; } }
  ];

  return {
    getKey: getKey,
    setKey: setKey,
    clearKey: clearKey,
    hasKey: hasKey,
    getMeta: getMeta,
    maskKey: maskKey,
    looksValid: looksValid,
    testKey: testKey,
    search: search,
    lookup: lookup,
    diagnose: diagnose,
    discoverLocal: discoverLocal,
    localInfo: function () { return { base: localBase || '', route: localRoute }; },
    apiHost: function () { return preferredHost.replace('https://', ''); },
    searchUrl: searchUrl,
    watchUrl: watchUrl,
    embedUrl: embedUrl,
    parseVideoId: parseVideoId,
    recipes: RECIPES
  };
})();
