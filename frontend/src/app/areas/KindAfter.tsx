/**
 * 0133 — „Po wydarzeniu" und das Archiv: die Seite danach, der Dank an die Teilnehmer, das Wydarzenie ins Archiv. Aus `AreaKindPanel.tsx`.
 */

import { useState } from 'react';

import { type T } from '../core/i18n';
import { WorkspaceError } from '../core/session';
import { PickPage } from '../pages/PickPage';
import { pagePath, pageSteps, viewPath } from '../routes';
import { ask } from '../ui/dialogs';
import { Segment } from '../ui/Segment';
import { createSubpage } from './kindCreate';
import { saveProfile, setArchived } from './profile';
import { type Held, type Ctx, Tool } from './kindBase';

export function AfterTool({ ctx }: { ctx: Ctx }) {
  const { t } = ctx;
  const [picked, setPicked] = useState('');
  const after = ctx.profile.after?.path ?? null;
  const unlink = async () => {
    const yes = await ask({
      title: t('areasKind.after.unlinkAsk'),
      body: t('areasKind.after.unlinkBody'),
      confirm: t('areas.audience.detach')
    });
    if (yes) void ctx.run(t('areasKind.after.unlinking'), t('areasKind.after.unlinked'), async () => { await saveProfile(ctx.area.areaId, { afterPath: '' }); });
  };
  return (
    <Tool id="after" name={t('areasKind.after.title')} ok={after !== null ? true : null}
      says={t('areasKind.after.says')}>
      {after !== null ? (
        <div className="wk-actions">
          <a className="wk-link" href={pagePath(after)}>{`recreatio.pl/${after}`}</a>
          <a className="wk-btn wk-btn-line wk-btn-small" href={viewPath('pages', ...pageSteps(after))}>{t('areasKind.main.edit')}</a>
          <button type="button" className="wk-link-btn" disabled={ctx.busy} onClick={() => void unlink()}>{t('areas.audience.detach')}</button>
        </div>
      ) : (
        <>
          <div className="wk-actions">
            {ctx.main === null ? <span className="wk-kind-small">{t('areasKind.mainFirst')}</span> : (
              <button type="button" className="wk-btn wk-btn-line wk-btn-small" disabled={ctx.busy} data-kind-after=""
                onClick={() => void ctx.run(t('areasKind.main.creating'), t('areasKind.after.ready'), (held) => makeAfterPage(ctx, held))}>
                {t('areasKind.after.make', { path: `${ctx.main}/po-wydarzeniu` })}
              </button>
            )}
          </div>
          <div className="wk-field">
            <span>{t('areasKind.main.existing')}</span>
            <PickPage value={picked} busy={ctx.busy} onPick={setPicked} />
          </div>
          {picked !== '' && picked !== ctx.main && (
            <div className="wk-actions">
              <button type="button" className="wk-btn wk-btn-line wk-btn-small" disabled={ctx.busy}
                onClick={() => void ctx.run(t('common.saving'), t('areasKind.after.set'), async () => { await saveProfile(ctx.area.areaId, { afterPath: picked }); })}>
                {t('areasKind.after.setAs')}
              </button>
            </div>
          )}
        </>
      )}
    </Tool>
  );
}

const dateText = (iso: string, t: T): string => new Date(iso).toLocaleDateString(t.locale, { day: 'numeric', month: 'long', year: 'numeric' });

export function ArchiveTool({ ctx }: { ctx: Ctx }) {
  const { t } = ctx;
  const p = ctx.profile;
  const archived = p.archivedAt !== null;
  const says = archived ? t('areasKind.archive.ended', { date: dateText(p.archivedAt!, t) })
    : p.archiveMode === 'manual' ? t('areasKind.archive.manual')
    : p.itemId === null ? t('areasKind.archive.autoNoTerm')
    : t('areasKind.archive.auto');

  const end = async () => {
    const yes = await ask({
      title: t('areasKind.archive.endAsk'),
      body: t('areasKind.archive.endBody'),
      confirm: t('areasKind.archive.end')
    });
    if (yes) void ctx.run(t('areasKind.archive.ending'), t('areasKind.archive.endedToast'), async () => { await setArchived(ctx.area.areaId, true); });
  };
  const restore = async () => {
    const yes = await ask({
      title: t('areasKind.archive.restoreAsk'),
      body: t('areasKind.archive.restoreBody'),
      confirm: t('areasKind.archive.restore')
    });
    if (yes) void ctx.run(t('areasKind.archive.restoring'), t('areasKind.archive.restored'), async () => { await setArchived(ctx.area.areaId, false); });
  };

  return (
    <Tool id="archive" name={t('areasKind.archive.title')} ok={archived ? true : null} says={says}>
      {!archived && (
        <Segment
          now={p.archiveMode}
          options={[{ value: 'auto', label: t('areasKind.archive.optAuto') }, { value: 'manual', label: t('areasKind.archive.optManual') }]}
          busy={ctx.busy}
          onPick={(mode) => void ctx.run(t('common.saving'), mode === 'auto' ? t('areasKind.archive.willAuto') : t('areasKind.archive.willManual'),
            async () => { await saveProfile(ctx.area.areaId, { archiveMode: mode }); })}
        />
      )}
      <div className="wk-actions">
        {archived
          ? <button type="button" className="wk-btn wk-btn-line wk-btn-small" disabled={ctx.busy} onClick={() => void restore()}>{t('areasKind.archive.restore')}</button>
          : <button type="button" className="wk-btn wk-btn-line wk-btn-small" disabled={ctx.busy} data-kind-end="" onClick={() => void end()}>{t('areasKind.archive.endNow')}</button>}
      </div>
    </Tool>
  );
}

async function makeAfterPage(ctx: Ctx, held: Held): Promise<string | void> {
  if (ctx.main === null) throw new WorkspaceError(ctx.t('areasKind.mainFirst'));
  const path = `${ctx.main}/po-wydarzeniu`;
  const made = await createSubpage({
    path, roleId: held.person.id, areaId: ctx.state.controller === null ? null : ctx.area.areaId,
    title: ctx.t('areasKind.act.afterTitle', { name: ctx.title }), lead: null,
    parts: [
      { kind: 'text', config: { title: ctx.t('areasKind.act.thanksTitle'), body: ctx.t('areasKind.act.thanksBody') }, box: { colSpan: 6, rowSpan: 3 } },
      /* Nur für die Menschen des Wydarzenie — leer, bis jemand Bilder oder Materialien einträgt. */
      { kind: 'text', config: { title: ctx.t('areasKind.act.forParticipants'), body: '' }, audienceAreaId: ctx.area.areaId, box: { colSpan: 6, rowSpan: 3 } }
    ]
  });
  await saveProfile(ctx.area.areaId, { afterPath: path });
  return made.note ?? undefined;
}
