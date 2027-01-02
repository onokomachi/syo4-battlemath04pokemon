// 録画の共通部品。時計を止めて 1/30 秒ずつ進め、1コマずつ撮る。
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const BASE = process.env.CM_URL || 'http://127.0.0.1:5189/';
export const FRAMES = process.env.CM_FRAMES || path.join(HERE, '..', 'frames');
export const FPS = 30;

const FONTDIR = [path.join(HERE, 'node_modules', '@fontsource'), path.join(HERE, '..', 'fontpkg', 'node_modules', '@fontsource')].find((d) => fs.existsSync(path.join(d, 'bungee')));
// ゲームの字（Google Fonts）は 外への通信を止めているので、手元の 同じ字を 使う
const FONT_CSS = (() => {
  let css = '';
  for (const [fam, ws] of [['m-plus-rounded-1c', [500, 700, 800]], ['mochiy-pop-one', [400]], ['bungee', [400]]]) {
    for (const w of ws) css += fs.readFileSync(path.join(FONTDIR, fam, w + '.css'), 'utf8').replace(/url\(\.\/files\//g, `url(/__cmfont/${fam}/`).replace(/font-display: swap/g, 'font-display: block');
  }
  return css + '\n*{cursor:none!important;caret-color:transparent!important}';
})();

export async function openGame({ vw = 1536, vh = 864, dsf = 1.25, storage = {}, seed = 7, css = '' } = {}) {
  const browser = await chromium.launch({
    args: ['--no-sandbox', '--no-proxy-server', '--proxy-bypass-list=<-loopback>', '--use-gl=angle', '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=user-gesture-required'],
  });
  const context = await browser.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: dsf, locale: 'ja-JP', timezoneId: 'Asia/Tokyo', serviceWorkers: 'block' });
  await context.route('**/*', async (route) => {
    const u = new URL(route.request().url());
    if (u.hostname !== '127.0.0.1') return route.abort(); // 外へは何も送らない
    const m = u.pathname.match(/^\/__cmfont\/([^/]+)\/([^/]+)$/);
    if (m) return route.fulfill({ body: fs.readFileSync(path.join(FONTDIR, m[1], 'files', m[2])), contentType: 'font/woff2' });
    return route.continue();
  });
  await context.addInitScript(({ storage, seed, css }) => {
    let s = seed >>> 0;
    Math.random = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    window.__cmRandom = Math.random;
    window.__cwSkipIntro = true;
    if (!sessionStorage.getItem('__cm')) { localStorage.clear(); for (const [k, v] of Object.entries(storage)) localStorage.setItem(k, v); sessionStorage.setItem('__cm', '1'); }
    const add = () => { const el = document.createElement('style'); el.textContent = css + '[data-testid=pinch-hint]{display:none!important}'; document.head.appendChild(el); };
    document.addEventListener('DOMContentLoaded', add);
    // CSS アニメ・トランジションは 時計と いっしょに 進める
    const seen = new WeakMap();
    // 紹介に いらない帯・知らせ（デモの札・コインの知らせ）は 撮るときだけ 消す
    window.__cmHide = () => {
      if (!document.body) return;
      if (window.__cmHideEmpty) {
        for (const e of document.querySelectorAll('.absolute.inset-0.z-30.items-end')) {
          const text = e.textContent.replace(/[▼\s]*タップで(つぎへ|とじる)/, '').trim();
          e.style.setProperty('visibility', text ? 'visible' : 'hidden', 'important');
        }
      }
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let n = w.nextNode(); n; n = w.nextNode()) {
        if (/^DEMO$|^おためし$|体験版|おためし中/.test(n.nodeValue.trim())) {
          let e = n.parentElement;
          while (e && e !== document.body && !['fixed', 'absolute'].includes(getComputedStyle(e).position)) e = e.parentElement;
          if (e && e !== document.body) e.style.setProperty('visibility', 'hidden', 'important');
        }
      }
    };
    window.__cmAnim = (vt) => {
      window.__cmHide();
      for (const a of document.getAnimations()) {
        if (!seen.has(a)) seen.set(a, vt);
        try { a.pause(); a.currentTime = vt - seen.get(a); } catch { /* 消えたアニメ */ }
      }
    };
  }, { storage, seed, css: FONT_CSS + '\n' + css });
  const page = await context.newPage();
  page.on('pageerror', (e) => console.error('pageerror', e.message));
  await page.clock.install({ time: new Date('2027-01-08T17:10:00+09:00') });
  page.setDefaultTimeout(120000);
  await page.goto(BASE, { timeout: 120000 });
  const g = new Game(browser, page);
  return g;
}

export class Game {
  constructor(browser, page) { this.browser = browser; this.page = page; this.vt = 0; this.acc = 0; this.paused = false; }
  async pause() { const now = await this.page.evaluate(() => Date.now()); await this.page.clock.pauseAt(now + 1500); this.paused = true; }
  /** 1/30 秒 進める */
  async tick() {
    this.acc += 1000 / FPS;
    const ms = Math.round(this.acc); this.acc -= ms;
    await this.page.clock.runFor(ms);
    this.vt += ms;
    await this.page.evaluate((vt) => window.__cmAnim(vt), this.vt);
  }
  /** 撮らずに 秒だけ 進める */
  async skip(sec) { for (let i = 0; i < Math.round(sec * FPS); i++) await this.tick(); }
  async settle(real = 600) { await this.page.waitForTimeout(real); await this.page.evaluate(async () => { await document.fonts.ready; await Promise.all([...document.images].map((i) => i.decode().catch(() => {}))); }); }
  async shot(file, q = 94) { await this.page.evaluate(() => window.__cmHide()); await this.page.screenshot({ path: file, type: 'jpeg', quality: q }); }
  /** name の 下に sec 秒ぶんの コマを 撮る。events は {コマ番号: 非同期の操作} */
  async record(name, sec, events = {}) {
    const dir = path.join(FRAMES, name);
    fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
    const n = Math.round(sec * FPS);
    const t0 = Date.now();
    for (let i = 0; i < n; i++) {
      if (events[i]) await events[i](this);
      await this.tick();
      await this.shot(path.join(dir, String(i).padStart(4, '0') + '.jpg'));
    }
    console.log(`${name}: ${n} frames in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  }
  eval(fn, arg) { return this.page.evaluate(fn, arg); }
  async click(text, opts) { await this.page.getByRole('button', { name: text, ...opts }).first().dispatchEvent('click'); }
  close() { return this.browser.close(); }
}

export const F = (t) => Math.round(t * FPS);
const ease = (t) => t * t * (3 - 2 * t);
export const mix = (a, b, p) => a.map((v, i) => v + (b[i] - v) * p);
/** 時計を 止めて 1コマずつ。cam(i, g) は 画面の 中の 切りとる 場所 [中心x, 中心y, はば]（CSS px）。1920×1080 で そのまま 撮る */
export async function recordCam(g, name, from, to, cam, events = {}) {
  const dir = path.join(FRAMES, name);
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  g.cdp ??= await g.page.context().newCDPSession(g.page);
  const n = F(to) - F(from);
  const t0 = Date.now();
  for (let i = 0; i < n; i++) {
    if (events[i]) await events[i](g, i);
    await g.tick();
    await g.eval(() => window.__cmHide());
    const [cx, cy, w] = typeof cam === 'function' ? await cam(i, g, n) : cam;
    const size = g.page.viewportSize();
    const h = w * 9 / 16;
    const x = Math.min(size.width - w, Math.max(0, cx - w / 2)), y = Math.min(size.height - h, Math.max(0, cy - h / 2));
    const r = await g.cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 93, clip: { x, y, width: w, height: h, scale: 1920 / w }, optimizeForSpeed: true });
    fs.writeFileSync(path.join(dir, String(i).padStart(4, '0') + '.jpg'), Buffer.from(r.data, 'base64'));
  }
  console.log(`${name}: ${n} frames in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
}
export const push = (a, b) => (i, g, n) => mix(a, b, i / Math.max(1, n - 1));
export const pushEase = (a, b) => (i, g, n) => mix(a, b, ease(i / Math.max(1, n - 1)));
