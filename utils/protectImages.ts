/**
 * 絵（img・canvas）の長押し・ドラッグでの「画像を保存」を出さない（2026-12-12 先生の依頼）。
 *
 * - CSS（index.html の `img, canvas { -webkit-touch-callout:none; … }`）が iOS の長押しメニューとドラッグを止める
 * - ここは contextmenu（Android・PC の右クリック・長押し）と dragstart を止め、img に draggable=false を付ける
 * - 入れる場所は index.tsx の1か所だけ。個々の <img> には何も足さない
 * - 入力欄・文字の選択など、img・canvas の外の contextmenu はそのまま
 */
const isArt = (t: EventTarget | null): boolean =>
  t instanceof Element && t.closest('img, canvas') !== null;

export function installImageProtection(): void {
  if (typeof document === 'undefined') return;
  const block = (e: Event) => { if (isArt(e.target)) e.preventDefault(); };
  document.addEventListener('contextmenu', block, true);
  document.addEventListener('dragstart', block, true);

  const mark = (n: Node) => {
    if (n instanceof HTMLImageElement) n.draggable = false;
    else if (n instanceof Element) n.querySelectorAll('img').forEach(i => { i.draggable = false; });
  };
  mark(document.body);
  new MutationObserver(list => {
    for (const m of list) m.addedNodes.forEach(mark);
  }).observe(document.body, { childList: true, subtree: true });
}
