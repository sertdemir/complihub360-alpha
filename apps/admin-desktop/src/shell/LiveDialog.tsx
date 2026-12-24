import { useEffect, useState } from 'react';
import { Button } from '@ui/components/ui/Button';
import { Input } from '@ui/components/ui/Input';
import { useFocusTrap } from '@ui/hooks/useFocusTrap';
import { useLiveGuard } from '../liveGuard';
import { useAppStrings } from '../strings';

export function LiveDialog() {
  const { pending, answer } = useLiveGuard();
  const first = pending[0];
  return first ? <Body key={`${pending.length}-${first.path}`} what={`${first.method} ${first.path.replace('/api/v1', '')}`} answer={answer} /> : null;
}

function Body({ what, answer }: { what: string; answer: (ok: boolean) => void }) {
  const { a } = useAppStrings();
  const [typed, setTyped] = useState('');
  const ref = useFocusTrap<HTMLFormElement>(true);
  useEffect(() => {
    // Vor dem Drawer der Seite: Escape schließt nur diese Rückfrage.
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); answer(false); } };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [answer]);
  const ok = typed.trim() === 'LIVE';
  return (
    <div className="holo-scrim z-[200]">
      <form ref={ref} role="alertdialog" aria-modal="true" aria-labelledby="live-t" aria-describedby="live-b" tabIndex={-1} className="holo-glass w-[440px] max-w-[92vw] p-6" onSubmit={(e) => { e.preventDefault(); if (ok) answer(true); }}>
        <span className="holo-pill live">LIVE</span>
        <p id="live-t" className="mt-3 text-[17px] font-semibold text-fg">{a('liveTitle')}</p>
        <p id="live-b" className="mt-1.5 text-[13px] leading-relaxed text-fg-secondary">{a('liveBody')}</p>
        <p className="mt-3 break-all font-mono text-[11px] text-fg-tertiary">{what}</p>
        <label className="mt-4 block space-y-1.5 text-[12px] text-fg-secondary">{a('liveType')}
          <Input autoFocus value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" spellCheck={false} />
        </label>
        <div className="mt-5 flex justify-end gap-2">
          <Button type="button" variant="secondary" size="sm" onClick={() => answer(false)}>{a('cancel')}</Button>
          <Button type="submit" variant="danger" size="sm" disabled={!ok}>{a('run')}</Button>
        </div>
      </form>
    </div>
  );
}
