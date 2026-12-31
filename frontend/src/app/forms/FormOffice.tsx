/**
 * Das Formular von innen — Fragen stellen, Antworten lesen.
 *
 * <b>Drei Dinge müssen stehen, bevor ein Formular etwas sammeln darf:</b>
 *
 * <code>
 *   ein Bereich          dessen Schlüssel die Fragen versiegelt
 *   ein Annahmepaar      dessen öffentliche Hälfte die Antworten verschliesst
 *   eine Klausel         die sagt, wer für die Daten geradesteht
 * </code>
 *
 * Fehlt das dritte, sammelt die öffentliche Seite nichts — und sagt warum.
 * Das ist keine Vorsicht: Art. 13 verlangt, dass der Mensch VORHER weiss, wer
 * seine Daten verarbeitet.
 *
 * <b>Antworten öffnet nur, wer den Schlüssel des AMTES hat.</b> Der private
 * Annahmeschlüssel liegt darunter — nicht unter der Epoche des Bereichs. Sonst
 * läse jeder Helfer sämtliche Einsendungen, ohne dass ihm jemand etwas gegeben
 * hätte.
 */

import { useEffect } from 'react';

import { useHeld } from '../importPage/held';
import type { ReactNode } from 'react';

import { FormControllerNote } from '../areas/AreaController';
import { fmtDate, useT } from '../core/i18n';
import { toast } from '../ui/dialogs';
import { questionsAreaOf, updateModule } from '../modules/module';
import { QuestionsAreaSettings } from './QuestionsAreaSettings';
import { ModuleSettings } from '../modules/ModuleSettings';
import { MemberRoleSettings } from '../roles/MemberRoleSettings';
import { VirtualAreasSettings } from './VirtualAreasSettings';
import { Portal } from '../seats/Portal';
import { Unlock } from '../shell/Unlock';
import { StepsEditor, stepsKey } from '../steps/StepsEditor';
import { TaskSheets } from '../steps/TaskSheet';
import { Icon } from '../ui/icons';
import { Loading } from '../ui/Loading';
import { TidyList, toggled } from '../workspace/TidyList';
import { deskRows } from './entryDesk';
import { ExtensionSheet, OfficeAdd } from './ExtensionSheet';
import { FieldEditor, NewFieldForm } from './FieldEditors';
import { IDENTITY_LABEL, KIND_LABEL, removeField, restoreField } from './form';
import { FormBasics, FormFamily } from './FormFamily';
import { FormLayout } from './FormLayout';
import { LinkCheckBox } from './FormLinks';
import { FormLogic } from './FormLogic';
import { People } from './FormPeople';
import { AfterSendSettings, ExtensionOf, Extensions, IntakeMissing, Naming, NeedsPanel } from './FormSettings';
import { FormTable } from './FormTable';
import { FormExportButton } from './formExport';
import { ListJsonPanel } from './ListJsonPanel';
import { hideSubmission, removeSubmission } from './submissions';
import { FormLoading } from './FormLoading';
import { useFormOffice, type FormOfficeProps, type FormTabName } from './useFormOffice';
import { Marker } from '../ui/useMarker';
import { WhoReads } from '../people/WhoReadsBox';

export function FormOffice(props: FormOfficeProps) {
  const { who, module, onModuleChanged, partId, standsOn } = props;
  const {
    act, allFields, areaLabel, areas, areasHere, busy, byId, conf, crooked, crookedKey, current, design, designLocked,
    editing, extData, failed, fields, hiddenNotice, intakes, isExtension, keyOf, layout, loadStepInfo, locks, look,
    moduleAct, moduleAttempt, newSince, note, openAll, opened, person, readAreas, reading, readsHere, removedFields, removedNote,
    reread, resealFor, ring, saveDesignNow, saveField, saveTable, setEditing, setFailed, setRemovedNote, setSaved,
    setShowHidden, setSkipped, setTab, setTidyOpen, showHidden, shutAreas, skipped, staleNotice, stepInfo, straighten,
    stage, submissions, tab: chosen, tableToo, tidyFields, tidyOpen
  } = useFormOffice(props);
  const t = useT();
  /* 2026-12-20 — solange die Fragen und ihre Worte noch kommen, steht die Ladetafel statt des Reiters da (die Reiter selbst schon). */
  const tab: FormTabName | null = stage === 'ready' ? chosen : null;
  /* A list from the import page: the tab with the list's import takes it (the form's own import stands below every tab). */
  const held = useHeld();
  useEffect(() => { if (held?.id === 'form-entries') setTab('entries'); }, [held]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      {failed !== null && <p className="wk-error">{failed}</p>}
      {busy !== null && <p className="wk-hint" role="status">{busy}</p>}

      {/*
        NICHT NUR SAGEN, SONDERN ÖFFNEN. Hier stand bloss der Satz — und wer
        ihn las, hatte keinen Ort, das Passwort einzugeben, ausser in einer
        anderen Ansicht.
      */}
      {ring === null && stage === 'ready' && (
        <Unlock
          who={who}
          why={t('formsOffice.unlockWhy')}
          onDone={() => void look()}
        />
      )}

      {/* 0096 — das Hauptformular und seine Unterformulare: öffnen, bearbeiten, eines dazu; die Karte. */}
      {module !== undefined && module.kind === 'form' && <FormFamily module={module} onChanged={() => void onModuleChanged?.()} />}

      <div className="wk-tabs mo-bar" role="tablist" aria-label={t('forms.sheet.form')}>
        <FormTab now={chosen} mine="people" onPick={setTab}>
          {t('formsOffice.tab.people')}
          {(submissions.length > 0 ? submissions.length : module?.entries ?? 0) > 0 && (
            <span className="wk-tab-n">{submissions.length > 0 ? submissions.length : module?.entries ?? 0}</span>
          )}
        </FormTab>
        <FormTab now={chosen} mine="questions" onPick={setTab}>{t('formsOffice.tab.questions')}</FormTab>
        {module !== undefined && !isExtension && <FormTab now={chosen} mine="steps" onPick={setTab}>{t('formsOffice.tab.steps')}</FormTab>}
        {module !== undefined && <FormTab now={chosen} mine="settings" onPick={setTab}>{t('common.settings')}</FormTab>}
        {/* Werkzeuge: leiser, rechts — da, ohne umzuschalten. */}
        <span className="wk-tab-tools">
          {module !== undefined && <FormTab now={chosen} mine="layout" onPick={setTab}>{t('formsOffice.tab.layout')}</FormTab>}
          {module !== undefined && <FormTab now={chosen} mine="logic" onPick={setTab}>{t('formsOffice.tab.logic')}</FormTab>}
          {(!isExtension || tableToo) && <FormTab now={chosen} mine="entries" onPick={setTab}>{t('formsOffice.tab.entries')}</FormTab>}
        </span>
        <Marker on={chosen} />
      </div>

      {(stage !== 'ready' || reading !== null) && (
        <FormLoading partId={partId} stage={stage} questions={fields.length} reading={reading} answers={readsHere(chosen)} />
      )}

      {/* == 1. DAS FORMULAR ALS GANZES ======================================= */}

      {tab === 'settings' && module !== undefined && (
        <div className="wk-narrow wk-form-settings">
          {/* Wer „czy formularz jest czytelny dla wszystkich" fragt, steht HIER. */}
          {staleNotice}
          {hiddenNotice}

          {/* Name, Bereich, wessen Formular — und neu versiegeln, wenn der Bereich wechselt. */}
          <ModuleSettings
            row={module}
            areas={areas}
            busy={busy !== null}
            onAct={moduleAttempt}
            reseal={resealFor}
          />

          {/* 0133 — unter welchem Bereich die Fragen liegen (der, in dem das Formular veröffentlicht ist). */}
          <QuestionsAreaSettings module={module} areas={areas} ring={ring} busy={busy !== null} onAct={moduleAct} />

          {/* 0096 — Gruppe, und bei einem Unterformular wer es ausfüllt (der Name steht schon oben). */}
          <FormBasics module={module} busy={busy !== null} onAct={moduleAct} withName={false} />

          {/*
            OFFEN ODER GESCHLOSSEN (0042). Geschlossen nimmt das Formular
            nichts mehr an — es bleibt stehen, mit allem, was eingegangen ist.
          */}
          <div className="wk-field">
            <span>{t('formsOffice.accepting')}</span>
            <div className="wk-seg" role="group" aria-label={t('formsOffice.accepting')}>
              {([false, true] as const).map((closed) => (
                <button
                  key={String(closed)}
                  type="button"
                  aria-pressed={module.closed === closed}
                  className={module.closed === closed ? 'wk-seg-opt wk-seg-on' : 'wk-seg-opt'}
                  disabled={busy !== null || module.closed === closed}
                  onClick={() => void moduleAct(closed ? t('formsOffice.closing') : t('forms.ext.opening'),
                    () => updateModule(module.moduleId, { closed }))}
                >
                  {closed ? t('formsOffice.closed') : t('formsOffice.open')}
                </button>
              ))}
            </div>
            {module.closed && (
              <span className="wk-hint">{t('formsOffice.closedHint')}</span>
            )}
          </div>

          {/* Der Administrator danych steht beim Obszar; hier nur, welcher gilt. */}
          <FormControllerNote areaId={module.areaId} />
          {/* Paket 6 — wer die Einträge dieses Bogens liest, und warum. */}
          {module.areaId !== null && <WhoReads areaId={module.areaId} />}

          {/*
            DIE ÜBERSCHRIFT DES BOGENS — wie er auf der Seite heisst. Der Name
            oben ist der, unter dem man ihn in der Liste wiederfindet.
          */}
          <Naming
            partId={partId}
            value={conf.title ?? ''}
            busy={busy !== null}
            onSaved={setSaved}
            onError={setFailed}
          />

          {/* 0083 — WAS NACH DEM ABSENDEN DASTEHT, und ob unterschrieben werden muss. */}
          <AfterSendSettings
            partId={partId}
            config={conf}
            fields={fields}
            busy={busy !== null}
            onSaved={setSaved}
            onError={setFailed}
            onNeeds={module === undefined ? undefined : () => setTab('questions')}
          />

          {isExtension ? (
            /*
             * EINE ERWEITERUNG (0047): wessen, und wer sie ausfüllt. Portal und
             * Link gehören dem erweiterten Formular — die Ergänzung kommt über
             * denselben Link.
             */
            <ExtensionOf
              row={module}
              busy={busy !== null}
              onRepeat={(repeat) => moduleAct(t('common.saving'), () => updateModule(module.moduleId, { repeat }))}
            />
          ) : (
            <>
              {/* WAS NACH DEM ABSENDEN KOMMT — und was der Mensch mit seinem Link bekommt. */}
              <Portal
                moduleId={partId}
                standsOn={standsOn ?? []}
                portalUnder={(conf.portalUnder ?? '').trim()}
                portalAt={(conf.portalAt ?? '').trim()}
                ownerRoleId={person?.id ?? null}
                onSet={(where, at) => {
                  const next: Record<string, string> = { ...conf, portalUnder: where };
                  if (at === '') delete next.portalAt;
                  else if (at !== undefined) next.portalAt = at;
                  setSaved(next);
                }}
              />

              {/* 0091 — WELCHE ROLLE die Menschen dieses Formulars bekommen, und wozu sie führt. */}
              <MemberRoleSettings partId={partId} ring={ring} person={person} areas={areas} onRingChanged={() => void look()} />

              {/* 0120 — DIE OBSZARY OSÓB: je Regel ein eigener Bereich jeder Person, und wer ihn sieht. */}
              <VirtualAreasSettings partId={partId} ring={ring} person={person} />

              {/*
                DAS ERSTE ÖFFNEN EINES LINKS (0046) — was gefragt wird. Die
                Nachricht selbst schreibt die Kanzlei dort, wo sie sie verschickt:
                unter „Osoby", mit „Napisz SMS".
              */}
              <LinkCheckBox
                partId={partId}
                fields={fields}
                busy={busy !== null}
                onSaved={() => void look()}
                onError={setFailed}
              />

              {/* WAS DIESES FORMULAR ERWEITERT (0047) — für die Kanzlei, und für den Menschen später. */}
              <Extensions
                base={module}
                extensions={stepInfo?.extensions ?? []}
                busy={busy !== null}
                onCreated={() => act(t('formsOffice.creatingExt'), async () => { await onModuleChanged?.(); })}
                onError={setFailed}
              />
            </>
          )}
        </div>
      )}

      {/* == DIE SCHRITTE (0047) =============================================== */}

      {/* 0099 — LISTA OBECNOŚCI: je Aufgabe an Terminen, je Termin — wer kommt, welche Funktion, wer war da. */}
      {tab === 'steps' && module !== undefined && !isExtension && stepInfo !== null && readAreas !== null && (
        <TaskSheets steps={stepInfo.steps} rows={deskRows({ registrations: submissions, opened, fields }, stepInfo)} onChanged={reread} />
      )}

      {tab === 'steps' && module !== undefined && !isExtension && (
        stepInfo === null ? (
          <Loading label={t('formsOffice.loadingSteps')} />
        ) : (
          <StepsEditor
            key={stepsKey(stepInfo.steps)}
            partId={partId}
            steps={stepInfo.steps}
            extensions={stepInfo.extensions}
            formKey={module.areaId === null || ring === null ? null : async () => {
              const { key, epoch } = await keyOf(module.areaId!);
              return { areaId: module.areaId!, epoch, key };
            }}
            busy={busy !== null}
            onSaved={async () => { if (ring !== null) await loadStepInfo(ring); }}
            onError={setFailed}
          />
        )
      )}

      {/* == DIE ERWEITERUNG: je Mensch des erweiterten Formulars (0047) ======== */}

      {tab === 'people' && isExtension && (
        <ExtensionSheet
          extensionId={partId}
          baseId={module!.extendsId!}
          audience={module!.audience}
          who={who}
          repeat={module!.repeat}
          name={module!.name}
        />
      )}

      {/* == 2. DIE FRAGEN ================================================= */}

      {tab === 'questions' && (
        <>
          {/*
            WO DIE FRAGEN LIEGEN (0042). Unter dem Schlüssel des Formulars —
            lesen kann sie, wer diesen Bereich liest. Ist er nicht jawny, sieht
            draussen niemand die Fragen, und das muss man VOR dem Veröffentlichen
            erfahren, nicht danach.
          */}
          {module !== undefined && module.areaId === null && (
            <p className="wk-warn">
              {t('formsOffice.noArea')}
            </p>
          )}

          {hiddenNotice}

          {staleNotice}

          {/* Antwortbereiche ohne Annahme — dort nimmt eine Frage nichts an. */}
          {ring !== null && person !== null && areasHere
            .filter((areaId) => intakes.get(areaId) === false)
            .map((areaId) => (
              <IntakeMissing
                key={areaId}
                areaId={areaId}
                areaName={areaLabel(areaId)}
                ring={ring}
                officeRoleId={person.id}
                busy={busy !== null}
                onAct={act}
              />
            ))}

          {/*
            0086 — WYMAGANIA zum Ankreuzen: Niepełnoletni (mit Ausdruck), Zdrowie,
            Ubezpieczenie, Zasady. Ihre Fragen lassen sich nicht löschen, solange
            sie eingeschaltet sind — verschieben schon.
          */}
          {module !== undefined && ring !== null && (
            <NeedsPanel
              module={module}
              who={who}
              config={conf}
              answersTo={areasHere[0] ?? module.areaId}
              areas={areas}
              busy={busy !== null}
              onAct={(what, todo) => act(what, todo)}
              onConfig={setSaved}
            />
          )}

          {removedNote !== null && <p className="wk-done" role="status">{removedNote}</p>}

          {fields.length === 0 ? (
            <p className="wk-empty">{t('formsOffice.noQuestions')}</p>
          ) : (
            <ul className="wk-list">
              {fields.map((f) => editing === f.fieldId && ring !== null ? (
                <li className="wk-row wk-row-open" key={f.fieldId}>
                  <FieldEditor
                    field={f}
                    areas={areas}
                    taken={fields.filter((o) => o.fieldId !== f.fieldId)
                      .map((o) => o.identityRole).filter((r) => r !== 'none')}
                    busy={busy !== null}
                    optionsOf={locks.options.get(f.fieldId)}
                    onCancel={() => setEditing(null)}
                    onSave={(change) => void act(t('formsOffice.savingQuestion'), async () => {
                      await saveField(f, change);
                      setEditing(null);
                    })}
                  />
                </li>
              ) : (
                <li className="wk-row" key={f.fieldId}>
                  <span>
                    <strong>{f.label ?? t('forms.card.sealed')}</strong>
                    <span className="wk-row-side">
                      {' · '}{KIND_LABEL[f.kind]}
                      {f.isRequired && ` · ${t('formsOffice.required')}`}
                      {f.personOnly === true ? ` · ${t('formsOffice.personOnly')}` : !f.selfEdit && ` · ${t('formsOffice.readOnlyAfter')}`}
                      {f.identityRole !== 'none' && ` · ${IDENTITY_LABEL[f.identityRole]}`}
                      {' · → '}{areaLabel(f.areaId)}
                    </span>
                    {locks.fields.has(f.fieldId) && (
                      <span className="wk-tag wk-tag-need" title={t('formsOffice.lockedTitle')}>
                        {t('formsOffice.lockedTag', { need: locks.fields.get(f.fieldId) ?? '' })}
                      </span>
                    )}
                  </span>

                  <span className="wk-row-side">
                    <button
                      type="button" className="wk-link-btn" disabled={busy !== null || ring === null || f.label === null}
                      onClick={() => setEditing(f.fieldId)}
                    >
                      {t('common.edit')}
                    </button>
                    {' · '}
                    <button
                      type="button" className="wk-link-btn" disabled={busy !== null || locks.fields.has(f.fieldId)}
                      title={locks.fields.has(f.fieldId) ? t('formsOffice.lockedDelete', { need: locks.fields.get(f.fieldId) ?? '' }) : undefined}
                      onClick={() => void act(t('formsOffice.deleting'), async () => {
                        setRemovedNote(null);
                        const done = await removeField(f.fieldId);
                        /* 0086 — mit Antworten: vom Formular genommen, nicht gelöscht. */
                        if (done.kept === true) {
                          setRemovedNote(t('formsOffice.takenOff', { label: f.label ?? t('formsOffice.question') }));
                        }
                      })}
                    >
                      {t('common.delete')}
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          )}

          {/* 0086 — VOM FORMULAR GENOMMEN: ihre Antworten bleiben; zurückholen geht. */}
          {removedFields.length > 0 && (
            <details className="wk-fold wk-taken-off">
              <summary>{t('formsOffice.takenOffList', { count: removedFields.length })}</summary>
              <ul className="wk-list">
                {removedFields.map((f) => (
                  <li className="wk-row wk-row-muted" key={f.fieldId}>
                    <span>
                      <strong>{f.label ?? t('forms.card.sealed')}</strong>
                      <span className="wk-row-side">
                        {' · '}{KIND_LABEL[f.kind]}
                        {f.removedAt != null && ` · ${t('formsOffice.takenOffAt', { date: fmtDate(new Date(f.removedAt), { dateStyle: 'short' }, t.lang) })}`}
                      </span>
                    </span>
                    <span className="wk-row-side">
                      <button
                        type="button" className="wk-link-btn" disabled={busy !== null}
                        onClick={() => void act(t('formsOffice.restoring'), async () => { setRemovedNote(null); await restoreField(f.fieldId); })}
                      >
                        {t('formsOffice.restore')}
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          )}

          {ring !== null && (
            <NewFieldForm
              areas={areas}
              ring={ring}
              partId={partId}
              position={allFields.length}
              taken={fields.map((f) => f.identityRole).filter((r) => r !== 'none')}
              formAreaId={module === undefined ? null : questionsAreaOf(module)}
              officeRoleId={person?.id ?? null}
              busy={busy !== null}
              onAdded={() => void look()}
              onError={setFailed}
            />
          )}
        </>
      )}

      {/* == 3. AUFBAU UND LOGIK (0043) ======================================= */}

      {(tab === 'layout' || tab === 'logic') && module !== undefined && (
        module.areaId === null ? (
          <p className="wk-warn">
            {t('formsOffice.designNoArea')}
          </p>
        ) : ring === null ? (
          <p className="wk-empty">{t('formsOffice.designNoPassword')}</p>
        ) : designLocked ? (
          <p className="wk-warn">
            {t('formsOffice.designLocked')}
          </p>
        ) : fields.length === 0 ? (
          <p className="wk-empty">{t('formsOffice.designNoQuestions')}</p>
        ) : tab === 'layout' ? (
          <FormLayout
            layout={layout}
            fields={byId}
            busy={busy !== null}
            onSave={(next) => void act(t('formsFormat.msg.savingLayout'),
              () => saveDesignNow({ ...current, layout: next }))}
          />
        ) : (
          <FormLogic
            design={current}
            layout={layout}
            fields={fields}
            locked={locks}
            busy={busy !== null}
            onSave={(nodes, edges) => void act(t('formsOffice.savingLogic'),
              () => saveDesignNow({ ...current, layout, nodes, edges }))}
          />
        )
      )}

      {/* == 2 und 3: was dafür aufgemacht werden muss ======================== */}

      {tab !== null && readsHere(tab) && (
        <>
          {areasHere.length === 0 ? (
            <p className="wk-empty">{t('formsOffice.noQuestionsNoEntries')}</p>
          ) : readAreas === null ? (
            <div className="wk-actions">
              <button
                type="button" className="wk-btn"
                disabled={busy !== null || ring === null}
                onClick={() => openAll(t('formsOffice.openingEntries'))}
              >
                {t('formsOffice.openEntries')}
              </button>
            </div>
          ) : areasHere.length > 1 && (
            /* Welche Bereiche offen sind — ALLE zugleich — und welche nicht. */
            <p className="wk-hint">
              {t('formsOffice.openTogether', { list: readAreas.map((id) => areaLabel(id)).join(' · ') || t('formsOffice.none') })}
              {shutAreas.length > 0 && <> · {t('formsOffice.noKey', { list: shutAreas.map((id) => areaLabel(id)).join(' · ') })}</>}
            </p>
          )}

          {note !== null && <p className="wk-note">{note}</p>}

          {/*
            2026-10-17 — EINE ZEILE WERKZEUGE über der Liste: „+ Dodaj osobę" und
            der Filter „Ukryte". Vorher ein Häkchen auf eigener Zeile und darunter
            ein grosser Knopf — die erste Person stand weit unten. „Dodaj osobę"
            bleibt hier, ausserhalb der Liste: die verschwindet beim Neulesen und
            nähme das offene Formular mitten beim Eintragen mit.
          */}
          {readAreas !== null && (
            <div className="wk-list-tools">
              {tab === 'people' && !isExtension && ring !== null && (
                <OfficeAdd formId={partId} fields={fields} design={design} onAdded={reread} />
              )}
              <button
                type="button" className="ui-filter" aria-pressed={showHidden}
                title={t('formsOffice.showHiddenTitle')}
                onClick={() => {
                  /* Mit dem NEUEN Wert lesen — der Zustand ist beim Aufruf noch der alte. */
                  const hidden = !showHidden;
                  setShowHidden(hidden);
                  openAll(t('common.loading'), hidden);
                }}
              >
                <Icon name="eye" />{t('formsOffice.hidden')}
              </button>
            </div>
          )}
        </>
      )}

      {/* == 2. LESEN ======================================================= */}

      {tab === 'entries' && readAreas !== null && reading === null && (
        <FormTable
          fields={fields}
          removed={removedFields}
          submissions={submissions}
          opened={opened}
          stepInfo={isExtension ? null : stepInfo}
          fileName={module?.name ?? conf.title ?? t('formsOffice.fileName')}
          onSave={ring === null ? undefined : saveTable}
          canAdd={!isExtension}
        />
      )}

      {/* == 3. HANDELN ===================================================== */}

      {/*
        0077 — JEMANDEN SELBST EINTRAGEN: wer am Telefon zusagt, auf einem
        Zettel steht oder gar nicht selbst handelt, kommt so auf die Liste —
        seit 2026-10-17 aus der Werkzeugzeile oben (`wk-list-tools`).
      */}

      {tab === 'people' && readAreas !== null && reading === null && !isExtension && (
        <>
          {/*
            „UPORZĄDKUJ DANE" STEHT IMMER DA, sobald das Formular nach einer
            Nummer oder einer Adresse fragt — und nicht erst, wenn etwas krumm
            ist. Abgeblendet, mit dem Grund darunter. 0082: auch Adressen, mit
            einer Vorschau zum Abhaken.
          */}
          {tidyFields.length > 0 && (
            <div className="wk-actions">
              <button
                type="button" className="wk-link-btn"
                disabled={busy !== null || crooked.length === 0}
                onClick={() => setTidyOpen((was) => !was)}
              >
                {crooked.length === 0 ? t('formsOffice.tidy') : t('formsOffice.tidyCount', { count: crooked.length })}
              </button>
              <span className="wk-hint">
                {crooked.length === 0
                  ? t('formsOffice.tidyDone')
                  : t('formsOffice.tidyFound', {
                    list: [
                      ['formsOffice.numbers', crooked.filter((c) => c.kind === 'phone').length] as const,
                      ['formsOffice.addresses', crooked.filter((c) => c.kind === 'address').length] as const
                    ].filter(([, n]) => n > 0).map(([key, n]) => t(key, { count: n })).join(t('formsOffice.and'))
                  })}
              </span>
            </div>
          )}
          {tidyOpen && crooked.length > 0 && (
            <section className="wk-tidy">
              <p className="wk-hint">
                {t('formsOffice.tidyHint')}
              </p>
              <TidyList
                items={crooked.map((c) => ({ key: crookedKey(c), before: c.value, after: c.tidy, doubt: c.doubt }))}
                skipped={skipped} busy={busy !== null} onToggle={(key) => setSkipped((was) => toggled(was, key))} />
              <div className="wk-actions">
                <button type="button" className="wk-btn" disabled={busy !== null || crooked.every((c) => skipped.has(crookedKey(c)))}
                  onClick={() => void act(t('formsOffice.tidying'), straighten)}>
                  {t('formsOffice.saveTicked', { count: crooked.filter((c) => !skipped.has(crookedKey(c))).length })}
                </button>
                <button type="button" className="wk-link-btn" disabled={busy !== null} onClick={() => setTidyOpen(false)}>{t('common.cancel')}</button>
              </div>
            </section>
          )}

          <People
            partId={partId}
            formName={module?.name ?? ''}
            config={conf}
            onConfig={setSaved}
            newSince={newSince?.partId === partId ? newSince.at : null}
            submissions={submissions}
            opened={opened}
            fields={fields}
            removed={removedFields}
            seatAreas={areasHere}
            formAreas={[module?.areaId ?? null, ...areasHere]}
            areas={areas}
            stepInfo={stepInfo}
            extData={extData}
            ring={ring}
            busy={busy !== null}
            onHide={(s) => void act(s.hidden ? t('formsOffice.restoring') : t('formsOffice.hiding'), async () => {
              await hideSubmission(s.registrationId, !s.hidden);
              await reread();
            })}
            onRemove={(s) => void act(t('formsOffice.deleting'), async () => {
              if ((await removeSubmission(s.registrationId)).stays === true) toast(t('formsOffice.stays'));
              await reread();
            })}
            onError={setFailed}
            onChanged={reread}
          />

          {/* 0077 — die ganze Liste als JSON: eine vorhandene Liste in einem Zug herein, oder hinaus zum Bearbeiten. */}
          {ring !== null && (
            <FormExportButton
              who={who}
              formId={partId}
              formName={module?.name ?? conf.title ?? t('forms.sheet.form')}
              extensions={stepInfo?.extensions ?? []}
            />
          )}
          {ring !== null && (
            <ListJsonPanel
              who={who}
              formId={partId}
              formName={module?.name ?? conf.title ?? t('forms.sheet.form')}
              extensions={stepInfo?.extensions ?? []}
              onDone={reread}
            />
          )}
        </>
      )}
    </>
  );
}

/** Ein Reiter — dieselbe Gestalt wie in den Obszary. */
function FormTab({ now, mine, onPick, children }: {
  now: FormTabName;
  mine: FormTabName;
  onPick: (tab: FormTabName) => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={now === mine}
      className={now === mine ? 'wk-tab wk-tab-on' : 'wk-tab'}
      onClick={() => onPick(mine)}
    >
      {children}
    </button>
  );
}

