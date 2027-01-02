// 録画の共通部品。時計を止めて 1/30 秒ずつ進め、1コマずつ撮る。
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const BASE = process.env.CM_URL || 'http://127.0.0.1:5179/';
export const FRAMES = process.env.CM_FRAMES || path.join(HERE, '..', 'frames');
export const FPS = 30;

const pkg = (p) => path.join(HERE, 'node_modules', '@fontsource', p, 'files');
// ゲームの字は Google Fonts（外への通信は止めている）と端末の日本語フォント。録画では手元の同じ字＋丸すぎない日本語で代える。
const FONT_CSS = (() => {
  const faces = [];
  const jp = 'U+3000-30FF,U+3400-9FFF,U+FF00-FFEF,U+F900-FAFF,U+2460-24FF';
  for (const [fam, w, jw] of [['Inter', 400, 500], ['Inter', 700, 700], ['Inter', 900, 900], ['Orbitron', 700, 700], ['Orbitron', 900, 900]]) {
    const dir = fam.toLowerCase();
    faces.push(`@font-face{font-family:'${fam}';font-weight:${w};src:url(/__cmfont/${dir}/${dir}-latin-${w}-normal.woff2)}`);
    faces.push(`@font-face{font-family:'${fam}';font-weight:${w};unicode-range:${jp};src:url(/__cmfont/zen-kaku-gothic-new/zen-kaku-gothic-new-japanese-${jw}-normal.woff2)}`);
  }
  return faces.join('\n') + '\n*{cursor:none!important;caret-color:transparent!important}';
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
    if (m) return route.fulfill({ body: fs.readFileSync(path.join(pkg(m[1]), m[2])), contentType: 'font/woff2' });
    return route.continue();
  });
  await context.addInitScript(({ storage, seed, css }) => {
    let s = seed >>> 0;
    Math.random = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    window.__cmRandom = Math.random;
    if (!sessionStorage.getItem('__cm')) { localStorage.clear(); for (const [k, v] of Object.entries(storage)) localStorage.setItem(k, v); sessionStorage.setItem('__cm', '1'); }
    const add = () => { const el = document.createElement('style'); el.textContent = css; document.head.appendChild(el); };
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
        if (/DEMO ・|^DEMO$|ガチャコインを|しょうごうを 手に入れた/.test(n.nodeValue.trim())) {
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
