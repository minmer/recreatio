/** FORMS — under one place of an arrangement: the other versions of this text side by side with it, where else it stands, its sheet music and recordings. */
import { useMemo } from 'react';

import { useT } from '../../core/i18n';
import { MusicOfSong } from '../liturgy/songs/SongMusic';
import type { Ground } from '../versions/load';
import { versionName } from '../versions/names';
import { textPage } from '../versions/page';
import { asWording, type Version } from '../versions/version';
import { targetOf } from '../versions/types';
import { Other } from '../versions/VersionPage';
import { langOf } from '../versions/open';
import { pointingAt } from '../versions/useWorld';
import type { Row } from './arrangement';
import { InForms } from './InForms';
import { useSaid } from './said';

export default function PlaceMore({ row, ground, stamp }: { row: Extract<Row, { block: 'passage' }>; ground: Ground; stamp: string }) {
  const t = useT(), said = useSaid(row.from, ground, row.loose === true), entry = row.from.in === 'source' ? undefined : ground.get(targetOf(row.from));
  const look = useMemo(() => ({ get: (id: string) => ground.get(id), byKey: () => undefined }), [ground]);
  const main = useMemo(() => (entry === undefined ? null : asWording(entry, look)), [entry, look]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const page = useMemo(() => (main === null ? null : textPage(main, { look, equal: null, pointing: (id) => pointingAt(id, ground) })), [main, look, stamp]);
  if (main === null || page === null) return null;
  const others: [Version, string][] = [...(page.original === null ? [] : [[page.original, 'original'] as [Version, string]]), ...page.translations.map((v): [Version, string] => [v, 'translation']), ...page.others.map((v): [Version, string] => [v, 'version'])];
  const words = said?.words.state === 'same' ? said.words : null, units = words?.divisions.find((d) => d.id === row.division)?.units ?? words?.divisions[0]?.units;
  const side = words === null ? null : { text: words.text, ...(units === undefined ? {} : { units }), counted: main.origin === 'liturgy' };
  /* the music of a song hangs on its words in Liturgia; another version of the song has the same music */
  const sung = [main, ...page.same, ...others.map(([v]) => v)].find((v) => v.entry?.kind === 'lit_text')?.entry;
  return (
    <div className="arr-more">
      {others.length > 0 && <section className="lib-box" data-ver="others">
        <h2 className="lib-box-h">{t('versions.other.title')}</h2>
        <ul className="ver-list">{others.map(([v, how]) => <Other key={v.id} v={v} ground={ground} how={how} side={side} name={versionName(v, look)} lang={langOf(main, ground)} onJoin={null} />)}</ul>
      </section>}
      <InForms same={[main, ...page.same]} others={others.map(([v]) => v)} ground={ground} stamp={stamp} not={row.id} />
      {sung !== undefined && <MusicOfSong text={sung} words={others.length === 0} />}
    </div>
  );
}
