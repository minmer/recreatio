/**
 * ABOUT THIS PAGE — for a page that fills the window (slides, a presentation, one part as the whole page) and therefore has no foot: one
 * quiet sign opens what stands at the foot of every other page (`PageFooter.tsx`): in the header where the page has a menu, else as a narrow
 * tab at the left edge, so that no header appears because of it.
 */
import { useState, type ComponentProps } from 'react';
import { useT } from '../core/i18n';
import { Icon } from '../ui/icons';
import { Modal } from '../ui/Modal';
import { PageFooter } from './PageFooter';

export function AboutPage(props: ComponentProps<typeof PageFooter>) {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="wk-about-page" aria-label={t('legal.links.info')} title={t('legal.links.info')} onClick={() => setOpen(true)} data-about-page=""><Icon name="info" /></button>
      {open && <Modal title={t('legal.links.info')} onClose={() => setOpen(false)}><PageFooter {...props} /></Modal>}
    </>
  );
}
