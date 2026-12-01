/**
 * 0133 — DIE WIZYTÓWKA und WOHIN veröffentlicht wird: Kategorie, Bild, Ort der Karte und das Werkzeug dazu. Aus `AreaKindPanel.tsx`.
 */

import { useState } from 'react';

import { useT } from '../core/i18n';
import { WorkspaceError } from '../core/session';
import { eventImageUrl } from '../events/events';
import { type PageImageRow } from '../pages/pageImages';
import { FadeImg } from '../ui/fadeImage';
import { AreaPick } from './AreaPick';
import { savePage } from '../pages/page';
import { defaultPublishArea, publishChoices, saveProfile, sealCard, type CardText } from './profile';
import { failure, isPublic, nameOf, type Ctx } from './kindBase';

/**
 * Der Titel der Hauptseite folgt der Wizytówka — solange er leer ist oder noch
 * der alte Titel der Wizytówka (eigens Geschriebenes bleibt).
 */
async function syncMainTitle(ctx: Ctx, next: CardText): Promise<string | null> {
  const page = ctx.world.page;
  const path = ctx.main;
  if (page === null || path === null || page.locked === true || next.title.trim() === '') return null;
  const same = (a: string | null | undefined, b: string | null | undefined) => (a ?? '').trim() === (b ?? '').trim();
  const before = ctx.world.card;
  if ((page.title ?? '').trim() !== '' && !same(page.title, before?.title)) return null;
  const lead = (page.lead ?? '').trim() === '' || same(page.lead, before?.lead) ? (next.lead.trim() || null) : page.lead;
  if (same(page.title, next.title) && same(page.lead, lead)) return null;
  try {
    await savePage(path, { title: next.title.trim(), lead });
    return null;
  } catch (e) {
    return ctx.t('areasKind.card.titleNotSynced', { error: failure(e, ctx.t('areasSchool.school.error')) });
  }
}

const CATEGORIES = ['rekolekcje', 'pielgrzymka', 'wyjazd', 'obóz', 'warsztaty', 'koncert', 'spotkanie', 'kurs', 'schola', 'oaza']; // i18n-ignore — vorgeschlagene Werte (Daten)

/** Ein Bereich zur Wahl: der eigene und die, die ich führe — mit „każdy" / „tylko członkowie". */
export function WherePick({ ctx, label, value, onPick }: { ctx: Ctx; label: string; value: string; onPick: (areaId: string) => void }) {
  const { t } = ctx;
  const choices = publishChoices(ctx.areas, ctx.area.areaId);
  return (
    <div className="wk-field">
      <span>{label}</span>
      <AreaPick
        label={label}
        areas={ctx.areas}
        only={choices}
        value={value}
        disabled={ctx.busy}
        onChange={onPick}
        note={(areaId) => (isPublic(ctx, areaId) ? t('areasKind.where.everyone') : t('areasKind.where.members'))}
      />
    </div>
  );
}

function ImagePick({ images, value, busy, hasPage, onPick }: {
  images: readonly PageImageRow[]; value: string; busy: boolean; hasPage: boolean; onPick: (id: string) => void;
}) {
  const t = useT();
  if (images.length === 0 && value === '') {
    return (
      <p className="wk-kind-small">
        {hasPage ? t('areasKind.image.fromPage') : t('areasKind.image.later')}
      </p>
    );
  }
  const shown: readonly { id: string; name: string | null }[] = value !== '' && !images.some((one) => one.id === value)
    ? [{ id: value, name: t('areasKind.image.current') }, ...images] : images;
  return (
    <div className="wk-field">
      <span>{t('areasKind.image.label')}</span>
      <div className="wk-kind-images" role="radiogroup" aria-label={t('areasKind.image.label')}>
        <label className={`wk-kind-pick${value === '' ? ' is-on' : ''}`}>
          <input type="radio" name="kind-image" checked={value === ''} disabled={busy} onChange={() => onPick('')} />
          <span className="wk-kind-pick-none">{t('areasKind.image.none')}</span>
        </label>
        {shown.map((one) => (
          <label key={one.id} className={`wk-kind-pick${value === one.id ? ' is-on' : ''}`}>
            <input type="radio" name="kind-image" checked={value === one.id} disabled={busy} onChange={() => onPick(one.id)} />
            <FadeImg src={eventImageUrl(one.id)} alt={one.name ?? t('areasKind.image.alt')} loading="lazy" decoding="async" />
          </label>
        ))}
      </div>
    </div>
  );
}

export function CardEditor({ ctx }: { ctx: Ctx }) {
  const { profile, world, area, t } = ctx;
  /* Eine Grupa und eine Klasa zeigen ihre Wizytówka zuerst nur ihren Menschen. */
  const firstWhere = profile.card?.areaId ?? (profile.kind === 'group' || profile.kind === 'class' ? area.areaId : ctx.publishTo);
  const [title, setTitle] = useState(world.card?.title ?? '');
  const [lead, setLead] = useState(world.card?.lead ?? '');
  const [category, setCategory] = useState(profile.category ?? '');
  const [imageId, setImageId] = useState(profile.imageId ?? '');
  const [where, setWhere] = useState(firstWhere);

  const unreadable = profile.card !== null && world.card === null;
  const changed = title !== (world.card?.title ?? '') || lead !== (world.card?.lead ?? '') || category !== (profile.category ?? '')
    || imageId !== (profile.imageId ?? '') || where !== firstWhere || unreadable;

  const save = () => ctx.run(t('areasKind.card.saving'), t('areasKind.card.saved'), async (held) => {
    const empty = title.trim() === '' && lead.trim() === '';
    const card = empty ? { sealed: '' as const } : await sealCard(held.ring, area.areaId, where, { title, lead }).catch(() => {
      throw new WorkspaceError(t('areasKind.card.noKey', { name: nameOf(ctx, where) }));
    });
    await saveProfile(area.areaId, { card, category: category.trim(), ...(imageId !== (profile.imageId ?? '') ? { imageId } : {}) });
    return (await syncMainTitle(ctx, { title, lead })) ?? undefined;
  });

  return (
    <form className="wk-kind-form" id="kind-card" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      {unreadable && (
        <p className="wk-warn">{t('areasKind.card.unreadable', { name: nameOf(ctx, profile.card?.areaId ?? '') })}</p>
      )}
      <label className="wk-field">
        <span>{t('common.title')}</span>
        <input value={title} maxLength={200} disabled={ctx.busy} placeholder={area.name} data-kind-title="" onChange={(e) => setTitle(e.target.value)} />
      </label>
      <label className="wk-field">
        <span>{t('common.description')}</span>
        <textarea value={lead} rows={3} maxLength={600} disabled={ctx.busy} placeholder={t('areasKind.card.leadPlaceholder')} onChange={(e) => setLead(e.target.value)} />
      </label>
      <label className="wk-field">
        <span>{t('areasKind.card.category')}</span>
        <input value={category} maxLength={40} disabled={ctx.busy} list="kind-categories" placeholder={t('areasKind.card.categoryPlaceholder')} onChange={(e) => setCategory(e.target.value)} />
      </label>
      <datalist id="kind-categories">
        {CATEGORIES.map((one) => <option key={one} value={one} />)}
      </datalist>
      <ImagePick images={world.images} value={imageId} busy={ctx.busy} hasPage={ctx.main !== null} onPick={setImageId} />
      <WherePick ctx={ctx} label={t('areasKind.card.where')} value={where} onPick={setWhere} />
      <div className="wk-actions">
        <button type="submit" className="wk-btn wk-btn-small" disabled={ctx.busy || !changed} data-kind-save-card="">{t('areasKind.card.save')}</button>
      </div>
    </form>
  );
}

export function PublishSection({ ctx }: { ctx: Ctx }) {
  const { t } = ctx;
  const now = ctx.publishTo;
  const suggested = defaultPublishArea(ctx.areas, ctx.area.areaId);
  const pick = (next: string) => {
    if (next === now) return;
    void ctx.run(t('common.saving'), t('areasKind.check.publishedIn', { name: nameOf(ctx, next) }), async () => {
      await saveProfile(ctx.area.areaId, { publishAreaId: next === ctx.area.areaId ? '' : next });
    });
  };
  return (
    <section className="wk-kind-sec" aria-labelledby="kind-publish-h" id="kind-publish">
      <h2 className="wk-h2" id="kind-publish-h">{t('areasKind.publish.title')}</h2>
      <WherePick ctx={ctx} label={t('areasKind.publish.label')} value={now} onPick={pick} />
      {suggested !== now && isPublic(ctx, suggested) && (
        <div className="wk-actions">
          <button type="button" className="wk-link-btn" disabled={ctx.busy} onClick={() => pick(suggested)}>
            {t('areasKind.publish.suggested', { name: nameOf(ctx, suggested) })}
          </button>
        </div>
      )}
      <p className="wk-kind-small">
        {t('areasKind.publish.note')}
      </p>
    </section>
  );
}
