/* ============================================================
   yt-proxy.js — 本机 YouTube API 中转（零依赖，只用 Node 内置模块）
   ------------------------------------------------------------
   为什么需要它：
     浏览器（尤其是内嵌 webview）经常不走你开的代理，直连 googleapis.com
     在国内必然超时。这个脚本由 Node 负责翻墙那一半，浏览器只需要访问
     127.0.0.1，永远不碰外网。

   用法：
     node yt-proxy.js          # 启动，默认端口 8787
     node yt-proxy.js 9000     # 换端口

   它会在启动时自动试几条路（直连 / 7897 / 7890 / 10809 / 1080 / 8080），
   挑最快的可用线路，并把结果打印出来。
   ============================================================ */
'use strict';

const http = require('http');
const https = require('https');
const net = require('net');
const tls = require('tls');
const { URL } = require('url');

const PORT = Number(process.argv[2] || 8787);
const TARGET_HOSTS = ['www.googleapis.com', 'youtube.googleapis.com'];
const CANDIDATE_PROXIES = [7897, 7890, 7891, 10809, 10808, 1080, 8080, 8888];

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET,OPTIONS',
  'Access-Control-Allow-Headers': '*',
  'Access-Control-Allow-Private-Network': 'true',
  'Access-Control-Max-Age': '86400',
  'Content-Type': 'application/json; charset=utf-8'
};

/* ---------- 建隧道：先 CONNECT 到本地代理，再在隧道上做 TLS ---------- */
function tunnelToProxy(proxyPort, targetHost, timeout) {
  return new Promise((resolve, reject) => {
    let done = false;
    const t0 = Date.now();
    const sock = net.connect(proxyPort, '127.0.0.1');
    const fail = (m) => {
      if (done) return;
      done = true;
      try { sock.destroy(); } catch (e) {}
      reject(new Error(m));
    };
    const timer = setTimeout(() => fail('CONNECT 超时'), timeout || 10000);

    sock.on('error', (e) => { clearTimeout(timer); fail('代理连接失败: ' + e.message); });

    sock.on('connect', () => {
      sock.write(`CONNECT ${targetHost}:443 HTTP/1.1\r\nHost: ${targetHost}:443\r\n\r\n`);
    });

    let buf = '';
    const onData = (d) => {
      buf += d.toString('latin1');
      const idx = buf.indexOf('\r\n\r\n');
      if (idx < 0) return;
      sock.removeListener('data', onData);
      const head = buf.slice(0, idx);
      if (!/^HTTP\/1\.[01] 200/.test(head)) {
        clearTimeout(timer);
        return fail('代理拒绝 CONNECT: ' + head.split('\r\n')[0]);
      }
      const ts = tls.connect({ socket: sock, servername: targetHost }, () => {
        clearTimeout(timer);
        if (done) return;
        done = true;
        resolve({ socket: ts, handshakeMs: Date.now() - t0 });
      });
      ts.on('error', (e) => { clearTimeout(timer); fail('TLS 失败: ' + e.message); });
    };
    sock.on('data', onData);
  });
}

/* ---------- 线路探测 ---------- */
function probeDirect(host) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    const req = https.request({ host, path: '/youtube/v3/videos?part=id&id=x&key=x', timeout: 6000 }, (r) => {
      r.resume();
      r.on('end', () => resolve({ kind: 'direct', label: '直连', ms: Date.now() - t0, status: r.statusCode }));
    });
    req.on('error', (e) => resolve({ kind: 'direct', label: '直连', ok: false, err: e.message }));
    req.on('timeout', () => { req.destroy(); resolve({ kind: 'direct', label: '直连', ok: false, err: 'timeout' }); });
    req.end();
  });
}

function probeProxy(port, host) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    tunnelToProxy(port, host, 7000).then(({ socket }) => {
      const req = https.request(
        { host, path: '/youtube/v3/videos?part=id&id=x&key=x', method: 'GET', createConnection: () => socket },
        (r) => {
          r.resume();
          r.on('end', () => resolve({ kind: 'proxy', port, label: '代理 127.0.0.1:' + port, ms: Date.now() - t0, status: r.statusCode }));
        }
      );
      req.on('error', (e) => resolve({ kind: 'proxy', port, label: '代理 ' + port, ok: false, err: e.message }));
      req.end();
    }).catch((e) => resolve({ kind: 'proxy', port, label: '代理 ' + port, ok: false, err: e.message }));
  });
}

/* ---------- 线路可用后，用 keep-alive 复用连接（TLS 握手很贵） ---------- */
const agents = {};

function agentFor(host) {
  if (agents[host]) return agents[host];
  const route = state.route;
  const agent = new https.Agent({ keepAlive: true, maxSockets: 4 });

  agent.createConnection = (opts, cb) => {
    if (route.kind === 'direct') {
      const s = net.connect(443, host, () => cb(null, s));
      s.on('error', cb);
      return s;
    }
    tunnelToProxy(route.port, host, 12000).then(({ socket }) => cb(null, socket)).catch((e) => cb(e));
    return undefined;
  };

  agents[host] = agent;
  return agent;
}

/* ---------- 转发一次 API 调用 ---------- */
function forward(host, pathWithQuery) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    let tried = 0;

    const attempt = () => {
      const req = https.request(
        { host, path: pathWithQuery, method: 'GET', agent: agentFor(host), timeout: 20000 },
        (r) => {
          let body = '';
          r.setEncoding('utf8');
          r.on('data', (c) => { body += c; });
          r.on('end', () => resolve({ status: r.statusCode, body, ms: Date.now() - t0 }));
        }
      );
      req.on('error', (e) => {
        // 连接被复用坏了（代理断了）就重建 agent 再试一次
        if (tried++ < 1) {
          try { agents[host].destroy(); } catch (err) {}
          delete agents[host];
          return setTimeout(attempt, 150);
        }
        resolve({ status: 0, body: JSON.stringify({ error: { message: '中转请求失败: ' + e.message } }), ms: Date.now() - t0 });
      });
      req.on('timeout', () => { req.destroy(); });
      req.end();
    };
    attempt();
  });
}

/* ---------- 启动 ---------- */
const state = { route: { kind: 'direct', label: '直连' }, ready: false, startedAt: Date.now() };

async function detectRoute() {
  console.log('正在探测可用线路…');
  const results = [];

  const d = await probeDirect(TARGET_HOSTS[0]);
  if (d.status) {
    results.push(d);
    console.log(`  ✓ ${d.label.padEnd(18)} ${d.ms}ms`);
  } else {
    console.log(`  ✗ ${d.label.padEnd(18)} ${d.err || '不通'}`);
  }

  for (const p of CANDIDATE_PROXIES) {
    const r = await probeProxy(p, TARGET_HOSTS[0]);
    if (r.status) {
      results.push(r);
      console.log(`  ✓ ${r.label.padEnd(18)} ${r.ms}ms`);
    } else {
      console.log(`  ✗ ${r.label.padEnd(18)} ${r.err || '不通'}`);
    }
    if (results.length >= 2) break; // 找到两条能用就够了
  }

  if (!results.length) {
    console.log('\n  没找到可用线路。请确认代理客户端已开启（比如 Clash / v2rayN），');
    console.log('  或手动指定端口后再运行：set YT_PROXY_PORT=7897 && node yt-proxy.js\n');
    return false;
  }

  results.sort((a, b) => a.ms - b.ms);
  state.route = results[0];
  state.ready = true;
  console.log(`\n  采用线路：${results[0].label}（${results[0].ms}ms）`);
  return true;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');

  if (req.method === 'OPTIONS') {
    res.writeHead(204, CORS);
    return res.end();
  }

  if (url.pathname === '/ping') {
    const body = JSON.stringify({
      ok: state.ready,
      route: state.route.label,
      ms: state.route.ms || null,
      uptime: Math.round((Date.now() - state.startedAt) / 1000)
    });
    res.writeHead(200, CORS);
    return res.end(body);
  }

  // /yt/search?q=...&key=...  →  https://<host>/youtube/v3/search?...
  if (url.pathname.startsWith('/yt/')) {
    const api = url.pathname.slice(4);
    const qs = url.search || '';
    const path = '/youtube/v3/' + api + qs;

    let last = null;
    for (const host of TARGET_HOSTS) {
      const r = await forward(host, path);
      last = r;
      if (r.status && r.status !== 0) break; // 拿到 HTTP 响应就算成功（400/403 也是有效答复）
    }
    res.writeHead(200, CORS);
    return res.end(last.body);
  }

  res.writeHead(404, CORS);
  res.end(JSON.stringify({ error: 'not found' }));
});

server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') {
    console.error(`\n端口 ${PORT} 已被占用。可能已经启动过一个了，直接打开工作台即可；`);
    console.error(`或换端口：node yt-proxy.js 9000\n`);
  } else {
    console.error(e);
  }
  process.exit(1);
});

(async () => {
  await detectRoute();
  server.listen(PORT, '127.0.0.1', () => {
    console.log(`\n  ✅ 中转已就绪：http://127.0.0.1:${PORT}`);
    console.log(`     工作台会自动发现它，不需要任何设置。`);
    console.log(`     关掉这个窗口即停止。\n`);
  });
})();

process.on('SIGINT', () => {
  console.log('\n已停止。');
  process.exit(0);
});
