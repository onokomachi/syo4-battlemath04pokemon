/**
 * components/DueBridge.tsx — kit の わすれかけ（useDueSkills）を 1か所だけで読んで、services/dueState に置く。
 * 名乗っていない子（おためし・体験・デモ）は studentId が無いので 通信しない・何も置かない。
 * 読むのは kit の覚え（30分）だけ。固定の setInterval は足さない（kit が 開いたときと 画面にもどったときだけ）。
 */
import { useEffect } from 'react';
import { useDueSkills } from 'learning-app-kit/react';
import { PORTAL } from '../services/portal';
import { setDueResult } from '../services/dueState';

const DueBridge: React.FC<{ studentId: string | null }> = ({ studentId }) => {
  const d = useDueSkills(PORTAL, studentId);
  useEffect(() => {
    if (!studentId) { setDueResult(null, null); return; }
    setDueResult(studentId, { ok: d.ok, rows: d.rows, due: d.due, at: d.at });
  }, [studentId, d.ok, d.rows, d.due, d.at]);
  return null;
};

export default DueBridge;
