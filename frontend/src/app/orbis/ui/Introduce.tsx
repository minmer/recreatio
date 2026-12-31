/**
 * ORBIS — WITH A LINK THAT SEVERAL MAY HOLD: nobody learns as the link itself, that would mix them. Whoever says who they are gets a link of their own
 * and learns with it for good, exactly as on a page with an earlier world (`cogita/pageLearner.tsx`: the same form, nothing else is asked).
 */

import { useEffect, useState } from 'react';

import { useT } from '../../core/i18n';
import { IntroduceToLearn, learnLinkIn, OwnLinkNote, type LearnLink } from '../../cogita/pageLearner';
import { classIdOf } from '../../cogita/classes/classModel';
import { heldLinks } from '../../links/linkKeep';
import { partPath } from '../../routes';
import { Loading } from '../../ui/Loading';
import { Modal } from '../../ui/Modal';

/** The class a held code is for: there a pupil gets the place, with the words of the class. */
const classOf = (token: string): string | null => {
  const aim = heldLinks().find((l) => l.token === token)?.aim ?? '';
  return /^workspace\/klasa\//.test(aim) && classIdOf(aim.split('/').slice(2)) !== null ? `#/${aim}` : null;
};

export default function Introduce({ areaId, world, onClose, onDone }: { readonly areaId: string; readonly world: string; readonly onClose: () => void; readonly onDone: () => void }) {
  const t = useT();
  const [link, setLink] = useState<LearnLink | null | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    void learnLinkIn([areaId]).then((found) => { if (alive) setLink(found); }, () => { if (alive) setLink(null); });
    return () => { alive = false; };
  }, [areaId]);
  const klass = link == null ? null : classOf(link.token);
  return (
    <Modal title={t('orbisVisit.introduce')} onClose={onClose}>
      {link === undefined ? <Loading /> : link === null ? <p className="wk-error" role="alert">{t('orbisVisit.noLink')}</p>
        : klass !== null ? (
          <>
            <p>{t('orbisVisit.class')}</p>
            <div className="wk-actions"><a className="wk-btn" href={klass}>{t('orbisVisit.toClass')}</a></div>
          </>
        ) : <IntroduceToLearn world link={link} under={partPath('orbis', world).replace(/^#?\//, '')} onDone={() => { onClose(); onDone(); }} />}
    </Modal>
  );
}

/** The link of one's own, to keep: shown until it is put away. */
export const OwnLink = OwnLinkNote;
