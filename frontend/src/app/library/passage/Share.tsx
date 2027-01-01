/** A PASSAGE — its lasting address (to copy, as a code, to print) and its footnote. */
import { useT } from '../../core/i18n';
import { QrCode } from '../../ui/QrCode';
import { segText, type Seg } from '../libraryCite';
import { Segs } from '../markupView';
import { passagePath, type MadeAddress } from './address';
import { copyText } from './FindIt';
import { passageLink } from './link';

export function Share({ made, footnote, title, page = false }: { made: MadeAddress; footnote: readonly Seg[]; title: string; /** This is its own page: it can be printed as it stands. */ page?: boolean }) {
  const t = useT();
  const link = passageLink(made.address);
  return (
    <section className="psg-box" data-passage-share="">
      <h2 className="wk-h2">{t('passage.share.title')}</h2>
      <p className="psg-quiet psg-noprint">{t('passage.share.says')}</p>
      <div className="psg-share">
        <div className="psg-box">
          <p className="psg-address" data-passage-link="">{link}</p>
          <div className="wk-actions psg-noprint">
            <button type="button" className="wk-btn" onClick={() => copyText(link, t('common.copied'), t('common.failed'))}>{t('passage.share.copy')}</button>
            {page
              ? <button type="button" className="wk-btn wk-btn-quiet" onClick={() => window.print()}>{t('passage.share.print')}</button>
              : <a className="wk-btn wk-btn-quiet" href={passagePath(made.address)} target="_blank" rel="noopener">{t('passage.save.see')}</a>}
          </div>
          {made.narrow && <p className="wk-note">{t('passage.share.narrow')}</p>}
          {made.pageLeft && <p className="wk-note">{t('passage.share.pageLeft')}</p>}
        </div>
        <QrCode value={link} size={144} marginSize={2} title={title} data-passage-qr="" />
      </div>
      {footnote.length > 0 && (
        <>
          <h3 className="lib-box-h">{t('passage.share.footnote')}</h3>
          <p data-passage-footnote=""><Segs segs={footnote} /></p>
          <div className="wk-actions psg-noprint"><button type="button" className="wk-btn wk-btn-quiet" onClick={() => copyText(segText(footnote), t('common.copied'), t('common.failed'))}>{t('passage.share.copyFootnote')}</button></div>
        </>
      )}
    </section>
  );
}
