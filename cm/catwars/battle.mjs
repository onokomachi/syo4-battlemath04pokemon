// 第8章の 戦いに 入る 共通の 手順
import { openGame } from './lib.mjs';
import { storage } from './saves.mjs';
export const click = async (g, id, wait = 700) => { await g.page.getByTestId(id).first().dispatchEvent('click'); await g.page.waitForTimeout(wait); };
export async function toBase(opts = {}, st = {}) {
  const g = await openGame({ vw: 1536, vh: 864, dsf: 1, storage: storage(st), ...opts });
  await g.page.waitForSelector('[data-testid=home]'); await g.page.waitForTimeout(600);
  await click(g, 'hub-fight'); await click(g, 'hub-sortie');
  await g.page.locator('[data-chapter="ch8"]').first().dispatchEvent('click'); await g.page.waitForTimeout(400);
  await click(g, 'stage-launch'); await click(g, 'formation-proceed', 900);
  // 出る 問題を 分数に そろえる（おためしの 端末だけの 設定。ゲームの 中身は 変えない）
  await g.eval(async () => { const m = await import('/catwars/portal/usePortal.ts'); m.usePortalStore.setState({ scope: ['fraction'] }); });
  return g;
}
export async function toBattle(opts, st) {
  const g = await toBase(opts, st);
  await click(g, 'sortie-go', 2500);
  await g.page.getByText('作戦かいし！').first().dispatchEvent('click');
  await g.page.waitForTimeout(1500);
  return g;
}
export const answer = (g) => g.eval(() => { const e = document.querySelector('[data-testid=problem][data-steps]'); return e ? { a: e.dataset.answer, steps: JSON.parse(e.dataset.steps), text: e.innerText } : null; });

// 本物の 入力で 解く。digits は キーを 押す 順（'▶' は つぎの 箱へ）
export function keysFor(step) {
  const { n, d, kind } = step;
  if (kind !== 'any') return null;
  const whole = Math.floor(n / d), rest = n % d;
  if (rest === 0) return ['整数', ...String(whole)];
  if (whole === 0) return ['分数', ...String(rest), '▶', ...String(d)];
  return ['帯分数', ...String(whole), '▶', ...String(rest), '▶', ...String(d)];
}
export const keyButton = (g, k) => {
  const box = g.page.locator('[data-testid=quiz-overlay]');
  if (k === '▶') return box.getByRole('button', { name: /つぎの 箱へ/ }).first();
  return box.getByRole('button', { name: k, exact: true }).first();
};
export const submit = (g) => g.page.locator('[data-testid=quiz-overlay]').getByRole('button', { name: /こたえる|けってい|これで/ }).first();
export const quizButtons = (g) => g.eval(() => [...document.querySelectorAll('[data-testid=quiz-overlay] button')].map((b) => b.innerText.replace(/\n/g, '|')).join(' , '));
export async function solve(g) {
  const p = await answer(g);
  for (const st of p.steps) {
    for (const k of keysFor(st)) {
      const b = keyButton(g, k);
      if ((k === '帯分数' || k === '分数' || k === '整数') && !(await b.count())) continue;
      await b.dispatchEvent('click', {}, { timeout: 5000 }).catch(async (e) => { console.log('KEY', k, JSON.stringify(p), await quizButtons(g)); throw e; });
      await g.page.waitForTimeout(100);
    }
    await submit(g).dispatchEvent('click', {}, { timeout: 5000 });
    await g.page.waitForTimeout(600);
  }
}
export const CARD = (g, i) => g.page.locator('[data-testid=hand] button[data-band]').nth(i);
/** カードを 1まい 本当に 解いて ⚡を もらう（撮らない） */
export async function earn(g, i = 2) {
  await CARD(g, i).dispatchEvent('click'); await g.page.waitForTimeout(1200);
  const p = await answer(g);
  if (!p || !p.steps.every((s) => s.kind === 'any')) {
    await g.page.getByText('やめて もどる').first().dispatchEvent('click'); await g.page.waitForTimeout(500);
    return i > 0 ? earn(g, i - 1) : false;
  }
  await solve(g); await g.page.waitForTimeout(500);
  await g.page.getByText('戦場へもどる').first().dispatchEvent('click'); await g.page.waitForTimeout(500);
  return p.a;
}
export const energy = (g) => g.eval(() => document.querySelector('[data-testid=energy]')?.innerText.trim());
export const board = (g) => g.eval(() => { const r = [...document.querySelectorAll('[data-testid=commander-art]')].map((e) => e.getBoundingClientRect()); const u = [...document.querySelectorAll('[data-testid=unit-art]')].map((e) => { const b = e.getBoundingClientRect(); return [Math.round(b.x + b.width / 2), Math.round(b.y + b.height / 2), Math.round(b.width), e.closest('[data-team]')?.dataset.team ?? '']; }); return { r: r.map((b) => [b.x, b.y, b.width, b.height]), u }; });
export const deploy = async (g, cat, x, y) => { await g.page.locator('[data-testid=battle-hotbar] button').filter({ hasText: cat }).first().dispatchEvent('click'); await g.page.mouse.click(x, y); };
