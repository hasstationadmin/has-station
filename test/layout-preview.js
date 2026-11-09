import {spawn} from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const publicRoot = path.resolve('migration-runtime/has/public');

function contentType(file) {
  if (file.endsWith('.css')) return 'text/css';
  if (file.endsWith('.html')) return 'text/html';
  if (file.endsWith('.js')) return 'text/javascript';
  if (file.endsWith('.png')) return 'image/png';
  if (file.endsWith('.webp')) return 'image/webp';
  if (file.endsWith('.svg')) return 'image/svg+xml';
  return 'application/octet-stream';
}

export function previewServer(fixtures) {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    let file;
    if (url.pathname.startsWith('/__fixture/')) file = fixtures.get(url.pathname.slice('/__fixture/'.length));
    else {
      let rel = decodeURIComponent(url.pathname);
      if (rel.startsWith('/has/')) rel = rel.slice(4);
      file = path.join(publicRoot, rel);
    }
    if (!file || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      res.writeHead(404); res.end('missing'); return;
    }
    res.writeHead(200, {'Content-Type': contentType(file), 'Cache-Control': 'no-store'});
    fs.createReadStream(file).pipe(res);
  });
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve({
    server,
    origin: `http://127.0.0.1:${server.address().port}`,
  })));
}

function connect(wsUrl) {
  const ws = new WebSocket(wsUrl);
  let id = 0;
  const pending = new Map();
  const opened = new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve);
    ws.addEventListener('error', () => reject(new Error('Chrome DevTools socket failed')));
  });
  ws.addEventListener('message', event => {
    const message = JSON.parse(String(event.data));
    if (!message.id || !pending.has(message.id)) return;
    const {resolve, reject} = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) reject(new Error(JSON.stringify(message.error)));
    else resolve(message.result);
  });
  return {
    async send(method, params = {}, timeoutMs = 8000) {
      await opened;
      const call = ++id;
      const result = new Promise((resolve, reject) => pending.set(call, {resolve, reject}));
      const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error(`Chrome timed out during ${method}`)), timeoutMs));
      ws.send(JSON.stringify({id: call, method, params}));
      return Promise.race([result, timeout]);
    },
    close() { ws.close(); },
  };
}

async function debuggerUrl(port) {
  for (let attempt = 0; attempt < 40; attempt++) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/version`);
      if (response.ok) return (await response.json()).webSocketDebuggerUrl;
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error('Chrome DevTools did not start');
}

export async function launchChrome() {
  const port = 9400 + Math.floor(Math.random() * 400);
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'has-chrome-'));
  const chrome = spawn('/opt/google/chrome/chrome', [
    '--headless=new', '--disable-gpu', '--no-sandbox', '--disable-dev-shm-usage',
    `--user-data-dir=${dataDir}`, `--remote-debugging-port=${port}`, 'about:blank',
  ], {stdio: 'ignore'});
  const browser = connect(await debuggerUrl(port));
  return {
    async open(url, width, height) {
      const created = await browser.send('Target.createTarget', {url: 'about:blank'});
      const pages = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      const page = pages.find(item => item.id === created.targetId);
      const client = connect(page.webSocketDebuggerUrl);
      await client.send('Page.enable');
      await client.send('Emulation.setDeviceMetricsOverride', {width, height, deviceScaleFactor: 1, mobile: width <= 760});
      await client.send('Page.navigate', {url});
      for (let attempt = 0; attempt < 50; attempt++) {
        const state = await client.send('Runtime.evaluate', {expression: 'document.readyState', returnByValue: true});
        if (state.result.value === 'complete') break;
        await new Promise(resolve => setTimeout(resolve, 100));
      }
      return {
        async measure(expression) {
          const result = await client.send('Runtime.evaluate', {expression, returnByValue: true});
          if (result.exceptionDetails) throw new Error(result.exceptionDetails.text || 'Measurement failed');
          return result.result.value;
        },
        async screenshot(file) {
          const shot = await client.send('Page.captureScreenshot', {format: 'png'});
          fs.mkdirSync(path.dirname(file), {recursive: true});
          fs.writeFileSync(file, Buffer.from(shot.data, 'base64'));
        },
        close() { client.close(); },
      };
    },
    async close() {
      browser.close();
      chrome.kill('SIGKILL');
      fs.rmSync(dataDir, {recursive: true, force: true});
    },
  };
}

export function box(name) {
  return `(() => { const node = document.querySelector(${JSON.stringify(name)}); if (!node) return null; const rect = node.getBoundingClientRect(); const style = getComputedStyle(node); return {left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom, width: rect.width, height: rect.height, display: style.display, visibility: style.visibility}; })()`;
}
