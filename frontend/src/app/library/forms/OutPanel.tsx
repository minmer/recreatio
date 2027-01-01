/** FORMS — an arrangement shown, shared and printed with what exists for it (`liturgy/show`, `liturgy/export.ts`). What does not go along is named before anything goes. */
import { useEffect, useState } from 'react';

import { useT } from '../../core/i18n';
import type { Me } from '../../core/me';
import { useRememberedAll } from '../../core/prefs';
import { Loading } from '../../ui/Loading';
import type { LibraryStore } from '../libraryStore';
import { openPrint, printBooklet } from '../liturgy/export';
import { storeById } from '../liturgy/rooms';
import { useOwnBook } from '../liturgy/show/ownSheets';
import { ShowActions } from '../liturgy/show/ShowActions';
import { ShowScreen } from '../liturgy/show/ShowScreen';
import type { ShowSource } from '../liturgy/show/source';
import type { Ground } from '../versions/load';
import type { Row } from './arrangement';
import { outOf, type Out, type Way } from './outside';

const PICK = 'lit.pick:';
interface What { readonly title: string; readonly rows: readonly Row[]; readonly ground: Ground; readonly nameOf: (row: Row) => string }
/** `null`: books are still being opened. Made anew when a word, a right or the order changes. */
function useOuts(ways: readonly Way[], { title, rows, ground }: What): readonly Out[] | null | 'failed' {
  const choices = useRememberedAll(PICK), key = ways.join(), [made, setMade] = useState<readonly Out[] | null | 'failed'>(null);
  useEffect(() => {
    let alive = true;
    Promise.all(key.split(',').map((w) => outOf(title, rows, ground, w as Way, choices))).then((all) => { if (alive) setMade(all); }, () => { if (alive) setMade('failed'); });
    return () => { alive = false; };
  }, [key, title, rows, ground, choices]);
  return made;
}

export default function OutPanel({ me, store, writes, href, ...what }: What & { me: Me; store: LibraryStore; writes: boolean; href: string }) {
  const t = useT(), outs = useOuts(['print', 'screen', 'link'], what), [paper, setPaper] = useState<'A5' | 'A4'>('A5');
  if (outs === null) return <Loading lines={2} label={t('common.loading')} />;
  if (outs === 'failed') return <p className="wk-error" role="alert">{t('common.failed')}</p>;
  const [print, screen, link] = outs as readonly [Out, Out, Out];
  return (
    <div className="wk-panel brv-panel" data-arrangement-out="">
      {(screen.source !== null || link.source !== null) && <ShowActions me={me} store={store} writes={writes} href={href} source={() => link.source} storeFor={storeById} />}
      <p className="brv-row"><button type="button" className="wk-btn wk-btn-quiet" disabled={print.source === null} onClick={() => { if (print.source !== null) openPrint(printBooklet(print.source.doc, paper)); }} data-arrangement-print="">{t('songbook.print')}</button>
        <select aria-label={t('liturgy.paper')} value={paper} onChange={(e) => setPaper(e.target.value as 'A4' | 'A5')}><option>A5</option><option>A4</option></select></p>
      {([['print', print], ['screen', screen], ['link', link]] as const).map(([way, out]) => out.stays.length > 0 && (
        <p key={way} className="brv-quiet" data-stays={way}>{t(`arrangements.out.${way}`)} {out.stays.map(({ row, why }) => `${what.nameOf(row)} (${t(`arrangements.out.why.${why}`)})`).join('; ')}</p>
      ))}
    </div>
  );
}

export function OnScreen({ back, ...what }: What & { back: string }) {
  const t = useT(), outs = useOuts(['screen'], what);
  if (outs === null) return <Loading label={t('common.loading')} />;
  const source = outs === 'failed' ? null : outs[0]!.source;
  return source === null ? <><p className="wk-note">{t('songbook.nothing')}</p><a href={back}>{t('liturgy.back')}</a></> : <Screen source={source} back={back} />;
}
function Screen({ source, back }: { source: ShowSource; back: string }) {
  const { doc, book } = useOwnBook(source);
  return doc === null ? null : <ShowScreen doc={doc} book={book} onClose={() => { window.location.hash = back.replace(/^#/, ''); }} />;
}
