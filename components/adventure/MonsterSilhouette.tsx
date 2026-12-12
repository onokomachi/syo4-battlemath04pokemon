import React from 'react';

/**
 * まだ つかまえていない モンスターの「かげ」。
 *
 * 本物の絵のファイル（assets/adventure/monsters/…）を **読みこまない**。CSS の brightness(0) でかげに
 * しても、長押しで本物の絵を見る・保存できてしまうため（2026-12-12 先生の依頼）。
 * 形はどのモンスターでも同じ（だれの かげかは 分からない）。
 */
export const MonsterSilhouette: React.FC<{ className?: string; faint?: boolean }> = ({ className, faint }) => (
  <svg
    viewBox="0 0 100 100"
    className={className}
    role="img"
    aria-label="まだ つかまえていない モンスター"
  >
    <g fill="#000" fillOpacity={faint ? 0.35 : 0.45}>
      <ellipse cx="50" cy="62" rx="30" ry="26" />
      <circle cx="50" cy="38" r="20" />
      <path d="M33 26 L28 6 L45 20 Z" />
      <path d="M67 26 L72 6 L55 20 Z" />
      <ellipse cx="30" cy="86" rx="10" ry="6" />
      <ellipse cx="70" cy="86" rx="10" ry="6" />
    </g>
  </svg>
);
