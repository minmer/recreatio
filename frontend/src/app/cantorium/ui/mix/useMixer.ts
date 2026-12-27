/**
 * 2026-12-25 — THE MIXER ON THE PAGE (documentation/CANTORIUM.md "Mix"): the session's mix document made whole and edited in memory,
 * the tracks' inputs sent to the mix worker (`analysis/mixClient.ts`) — first as they are (it plays at once), then with the edits
 * rendered by the editor's render client (`analysis/renderClient.ts` `renderFinal`) where none was kept —, every change mixed again
 * (debounced, the newest only) and swapped into the playing mix at the same place, the mix document saved a second after the last
 * change (only with write access; flushed on leaving), and the meters following the playhead.
 *
 * FINISHED VOICES OF THE BASE (2026-12-27, `session/baseVoices.ts`) stand among the tracks as guests (id `base:<line>`): the mix only
 * points at their files (`MixDoc.voices`). A replaced one keeps playing as it was mixed until the new one is taken; one that is gone is silent.
 *
 * THE DENOISE MODEL (DeepFilterNet3, `models/ortClient.ts` `denoiseModel`) is called FROM THE MAIN THREAD — `ortClient` runs its own
 * worker; the mix worker gives the track's input (`client.input`), the model's result goes back (`client.setDenoised`) and stands in
 * for the chain's own gating. It is offered only when installed (`models/loader.ts` `isCached` on its files) and allowed
 * (`models/settings.ts`); until its result is there the chain's own gating plays. Its preview: how deep it cut into the voice
 * (`voiceCutDb`) and 8 s of the track solo, with the model and with the chain's own gating. Browser glue.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { LibraryStore } from '../../../library/libraryStore';
import { secondsAt } from '../../../music/score/tempo';
import { MixClient } from '../../analysis/mixClient';
import { sessionScore } from '../../analysis/client';
import { renderFinal } from '../../analysis/renderClient';
import type { TrackStats } from '../../dsp/mix/chain';
import type { BusChain, TrackChain } from '../../dsp/mix/types';
import { usableNow } from '../../models/fetching';
import { denoiseModel } from '../../models/ortClient';
import { modelById } from '../../models/registry';
import { isAllowed, readSettings, subscribeSettings } from '../../models/settings';
import type { Doc } from '../../store/docs';
import type { MixDoc, MixVoice, SessionDoc, TakeDoc, TrackDoc } from '../../store/model';
import { saveMix } from '../../store/sessions';
import { errorWords } from '../errors';
import { baseMaster, mixVoiceNow, mixVoiceOf, type Base, type BaseVoice, type MixVoiceNow } from '../session/baseVoices';
import { fullBus, fullChain, usesDenoiseModel, withDenoiseModel } from './chainEdit';
import type { DenoiseModelState } from './ChainPanel';
import { envelopeDb, fitLength, MIX_RATE, voiceCutDb } from './mixAudio';
import type { MixResult, MixTrack, TrackInput } from './mixEngine';
import { MixPlayer } from './mixPlayer';
import { loadSessionRoomTone, loadTrackSource, sourceSignature, type FinalRenderer, type SourceState } from './mixSources';

/** A track of the console: mine, or a guest. */
type Row = Pick<Doc<TrackDoc>, 'id' | 'doc'>;
export type StripState = SourceState | 'loading' | 'rendering';

interface MixSummary {
  readonly target: 'demo' | 'master';
  readonly lufs: number;
  readonly truePeakDb: number;
  readonly momentaryMaxLufs: number;
  readonly shortTermMaxLufs: number;
  readonly rangeLu: number;
  readonly normalisedDb: number;
  readonly limitedDb: number;
  readonly peakGainDb: number;
  readonly ms: number;
  readonly seconds: number;
  readonly tracks: Readonly<Record<string, { readonly stats: TrackStats | null; readonly peakDb: number }>>;
}

const MIX_DEBOUNCE_MS = 120;
const SAVE_DEBOUNCE_MS = 1000;
const PREVIEW_S = 8;
const NO_MODEL: DenoiseModelState = { available: false, running: false, voiceCutDb: null, error: null };

/** −60…0 dBFS as 0…1. */
const level01 = (db: number): number => Math.max(0, Math.min(1, (db + 60) / 60));
/** A meter falls back at most this fast (dB per second), as a peak meter does; it rises at once. */
const METER_FALL_DB_S = 24;

function summaryOf(r: MixResult, target: 'demo' | 'master'): MixSummary {
  const tracks: Record<string, { stats: TrackStats | null; peakDb: number }> = {};
  for (const t of r.tracks) tracks[t.track] = { stats: t.stats, peakDb: t.peakDb };
  return {
    target, lufs: r.lufs, truePeakDb: r.truePeakDb,
    momentaryMaxLufs: r.momentaryMaxLufs, shortTermMaxLufs: r.shortTermMaxLufs, rangeLu: r.rangeLu, normalisedDb: r.normalisedDb,
    limitedDb: r.limitedDb, peakGainDb: r.peakGainDb, ms: r.ms, seconds: r.left.length / r.sr, tracks
  };
}

/** Whether the denoise model may run here (allowed by the device's settings, its files local or fetched without asking). */
async function denoiseModelReady(): Promise<boolean> {
  try {
    const m = modelById('deepfilternet3');
    if (!isAllowed(m, readSettings())) return false;
    return await usableNow(m.id);
  } catch {
    return false;
  }
}

/** A finished voice of the base in this mix. */
export interface Guest {
  /** As a track of the mixer; its takes are none. */
  readonly track: Row;
  readonly now: MixVoiceNow;
}

export interface Mixer {
  readonly client: MixClient;
  readonly player: MixPlayer;
  readonly chainOf: (track: Row) => TrackChain;
  readonly bus: BusChain;
  readonly setChain: (track: string, chain: TrackChain) => void;
  readonly resetChain: (track: Row) => void;
  readonly setBus: (bus: BusChain) => void;
  readonly resetBus: () => void;
  readonly states: Readonly<Record<string, StripState>>;
  readonly summary: MixSummary | null;
  readonly mixing: boolean;
  readonly error: string | null;
  readonly playing: boolean;
  readonly modelOf: (track: string) => DenoiseModelState;
  readonly setModel: (track: Row, on: boolean) => void;
  readonly preview: (track: Row, kind: 'model' | 'gating') => Promise<void>;
  readonly meterRef: (key: string) => (el: HTMLElement | null) => void;
  /** The tracks in mix order with their chains (for exports). */
  readonly order: () => MixTrack[];
  readonly renderer: FinalRenderer;
  readonly roomTone: () => Promise<{ readonly audio: Float32Array; readonly sr: number } | null>;
  /** The finished voices of the base in this mix. */
  readonly guests: readonly Guest[];
  /** One more, or the version that stands there now in place of the old one; `role` for a new one. */
  readonly addGuest: (voice: BaseVoice, role: TrackDoc['role']) => void;
  readonly dropGuest: (id: string) => void;
  /** Every track has been sent once. */
  readonly ready: boolean;
}

export function useMixer({ store, session, tracks: own, takes, mixDoc, base, canWrite, t }: {
  store: LibraryStore;
  session: Doc<SessionDoc>;
  tracks: readonly Row[];
  takes: ReadonlyMap<string, Doc<TakeDoc>>;
  mixDoc: MixDoc | undefined;
  base: Base;
  canWrite: boolean;
  t: (key: string, values?: Readonly<Record<string, string | number>>) => string;
}): Mixer {
  const [client] = useState(() => new MixClient());
  const [player] = useState(() => new MixPlayer(MIX_RATE));
  const gen = useRef(0);
  const sent = useRef(new Map<string, string>());

  /* -- The mix as edited ---------------------------------------------------------------------------------------------------------- */
  const [chains, setChains] = useState<Readonly<Record<string, TrackChain>>>(() => {
    const out: Record<string, TrackChain> = {};
    for (const tr of own) out[tr.id] = fullChain(tr.doc.role, mixDoc?.tracks[tr.id]);
    for (const id of Object.keys(mixDoc?.voices ?? {})) out[id] = fullChain(mixDoc!.tracks[id]?.role ?? 'harmony', mixDoc!.tracks[id]);
    return out;
  });
  const [voices, setVoices] = useState<Readonly<Record<string, MixVoice>>>(() => mixDoc?.voices ?? {});
  const roles = Object.keys(voices).map((id) => chains[id]?.role ?? 'harmony').join(' ');
  const guests = useMemo(() => Object.entries(voices).map(([id, v], i): Guest => ({
    track: { id, doc: { v: 1, session: session.id, name: v.name, role: roles.split(' ')[i] as TrackDoc['role'], takes: [] } }, now: mixVoiceNow(id, v, base)
  })), [voices, roles, base, session.id]);
  const tracks = useMemo(() => [...own, ...guests.map((g) => g.track)], [own, guests]);
  const [bus, setBusState] = useState<BusChain>(() => fullBus(mixDoc?.bus));
  const dirty = useRef(false);
  const chainOf = useCallback((tr: Row): TrackChain => {
    const c = chains[tr.id] ?? fullChain(tr.doc.role, mixDoc?.tracks[tr.id]);
    return c.role === tr.doc.role ? c : fullChain(tr.doc.role, c);
  }, [chains, mixDoc]);
  const setChain = useCallback((track: string, chain: TrackChain) => { dirty.current = true; setChains((cs) => ({ ...cs, [track]: chain })); }, []);
  const resetChain = useCallback((tr: Row) => {
    dirty.current = true;
    setChains((cs) => {
      const now = cs[tr.id];
      const d = fullChain(tr.doc.role);
      /* The fader, pan, mute and solo stay: "reset" is about the chain. */
      return { ...cs, [tr.id]: now === undefined ? d : { ...d, gainDb: now.gainDb, pan: now.pan, mute: now.mute, solo: now.solo } };
    });
  }, []);
  const addGuest = useCallback((voice: BaseVoice, role: TrackDoc['role']) => {
    dirty.current = true;
    setChains((cs) => (cs[voice.id] === undefined ? { ...cs, [voice.id]: fullChain(role) } : cs));
    setVoices((vs) => ({ ...vs, [voice.id]: mixVoiceOf(voice) }));
  }, []);
  const dropGuest = useCallback((id: string) => {
    dirty.current = true;
    setVoices(({ [id]: _out, ...rest }) => { void _out; return rest; });
    setChains(({ [id]: _out, ...rest }) => { void _out; return rest; });
  }, []);
  const setBus = useCallback((b: BusChain) => { dirty.current = true; setBusState(b); }, []);
  const resetBus = useCallback(() => { dirty.current = true; setBusState((b) => ({ ...fullBus(), target: b.target })); }, []);

  const order = useCallback((): MixTrack[] => tracks.map((tr) => ({ track: tr.id, chain: chainOf(tr) })), [tracks, chainOf]);
  const orderRef = useRef(order);
  orderRef.current = order;
  const busRef = useRef(bus);
  busRef.current = bus;
  const voicesRef = useRef(voices);
  voicesRef.current = voices;

  /* -- Saving ------------------------------------------------------------------------------------------------------------------- */
  const saveNow = useCallback(() => {
    if (!canWrite || !dirty.current) return;
    dirty.current = false;
    const doc: MixDoc = { v: 1, session: session.id, tracks: Object.fromEntries(orderRef.current().map((m) => [m.track, m.chain])), bus: busRef.current, ...(Object.keys(voicesRef.current).length === 0 ? {} : { voices: voicesRef.current }) };
    void saveMix(store, doc).catch(() => { dirty.current = true; });
  }, [canWrite, session.id, store]);
  useEffect(() => {
    if (!dirty.current) return undefined;
    const timer = window.setTimeout(saveNow, SAVE_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [chains, bus, voices, saveNow]);
  const saveRef = useRef(saveNow);
  saveRef.current = saveNow;
  useEffect(() => () => saveRef.current(), []);

  /* -- Lifetime of the worker and the player -------------------------------------------------------------------------------------- */
  const [playing, setPlaying] = useState(false);
  useEffect(() => player.subscribe(() => setPlaying(player.playing)), [player]);
  useEffect(() => () => { gen.current += 1; sent.current.clear(); client.dispose(); player.dispose(); }, [client, player]);

  /* -- Inputs ------------------------------------------------------------------------------------------------------------------- */
  const [states, setStates] = useState<Readonly<Record<string, StripState>>>({});
  const [inputs, setInputs] = useState(0);
  /* Per track: how often its input was sent (the denoise model runs again for a new input only). */
  const [versions, setVersions] = useState<Readonly<Record<string, number>>>({});
  const sentInput = (track: string) => { setVersions((v) => ({ ...v, [track]: (v[track] ?? 0) + 1 })); setInputs((n) => n + 1); };
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const renderer = useMemo<FinalRenderer>(() => async (takeId) => {
    const r = await renderFinal(store, takeId, { keep: canWrite });
    return { audio: r.audio, sr: r.sr };
  }, [store, canWrite]);
  const tone = useRef<{ key: string; p: Promise<{ readonly audio: Float32Array; readonly sr: number } | null> } | null>(null);
  const roomTone = useCallback(() => {
    const key = session.doc.roomTone?.file.file ?? '';
    if (tone.current === null || tone.current.key !== key) tone.current = { key, p: loadSessionRoomTone(store, session.doc) };
    return tone.current.p;
  }, [store, session.doc]);
  const guestSource = async (g: Guest, at: number, q: Float64Array | undefined): Promise<{ readonly state: 'raw' | 'empty'; readonly input: TrackInput }> => {
    /* What cannot be read is silent; the other voices sound. */
    const x = g.now.file === null ? null : await baseMaster(store, g.now.file, g.now.voice === undefined ? [] : [g.now.voice.line.library]).catch(() => null);
    return { state: x === null ? 'empty' : 'raw', input: { pieces: x === null ? [] : [{ audio: x.audio, sr: x.sr, at }], ...(q === undefined ? {} : { quarters: q }) } };
  };
  const quarters = useCallback(async (): Promise<Float64Array | undefined> => {
    if (!tracks.some((tr) => tr.doc.role === 'vp')) return undefined;
    const score = await sessionScore(store, session.doc).catch(() => null);
    if (score === null) return undefined;
    const n = Math.ceil(score.length) + 9;
    const q = new Float64Array(n);
    for (let i = 0; i < n; i += 1) q[i] = secondsAt(score, i);
    return q;
  }, [store, session.doc, tracks]);

  const guestOf = (id: string) => guests.find((g) => g.track.id === id);
  const sigs = useMemo(() => new Map(tracks.map((tr) => { const g = guests.find((x) => x.track.id === tr.id); return [tr.id, g === undefined ? sourceSignature(tr.doc, takes) : g.now.file?.file ?? '']; })), [tracks, guests, takes]);
  const sigKey = useMemo(() => JSON.stringify([...sigs.entries(), session.doc.roomTone?.file.file ?? '', session.doc.score?.file?.file ?? '', guests.length > 0 && base.known]), [sigs, session.doc, guests, base.known]);
  useEffect(() => {
    const g = gen.current;
    let stop = false;
    const live = () => !stop && g === gen.current;
    void (async () => {
      try {
        const room = await roomTone();
        const q = await quarters();
        const unrendered: Row[] = [];
        for (const tr of tracks) {
          const sig = sigs.get(tr.id) ?? '';
          if (sent.current.get(tr.id) === sig) continue;
          setStates((s) => (s[tr.id] === undefined ? { ...s, [tr.id]: 'loading' } : s));
          const guest = guestOf(tr.id);
          const src = guest === undefined ? await loadTrackSource(store, session.doc, tr, takes, { roomTone: room, ...(q === undefined ? {} : { quarters: q }) }) : await guestSource(guest, voicesRef.current[tr.id]?.at ?? 0, q);
          if (!live()) return;
          if (src.state === 'empty') await client.dropTrack(tr.id); else await client.setTrack(tr.id, src.input);
          if (!live()) return;
          /* A voice of the base that could not be read is asked for again once the Libraries are there. */
          if (guest !== undefined && src.state === 'empty' && guest.now.file !== null) sent.current.delete(tr.id); else sent.current.set(tr.id, sig);
          setStates((s) => ({ ...s, [tr.id]: src.state === 'unrendered' ? 'rendering' : src.state }));
          sentInput(tr.id);
          if (src.state === 'unrendered') unrendered.push(tr);
        }
        for (const id of [...sent.current.keys()]) {
          if (tracks.some((tr) => tr.id === id)) continue;
          sent.current.delete(id);
          await client.dropTrack(id);
        }
        if (!live()) return;
        setReady(true);
        for (const tr of unrendered) {
          const src = await loadTrackSource(store, session.doc, tr, takes, { render: renderer, roomTone: room, ...(q === undefined ? {} : { quarters: q }) });
          if (!live()) return;
          if (src.state !== 'empty') await client.setTrack(tr.id, src.input);
          if (!live()) return;
          setStates((s) => ({ ...s, [tr.id]: src.state }));
          sentInput(tr.id);
        }
      } catch (e) {
        if (live()) setError(errorWords(e, t));
      }
    })();
    return () => { stop = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the signature names everything the inputs depend on
  }, [sigKey, client]);

  /* -- The denoise model -------------------------------------------------------------------------------------------------------- */
  const [modelReady, setModelReady] = useState(false);
  useEffect(() => {
    let on = true;
    const check = () => { void denoiseModelReady().then((r) => { if (on) setModelReady(r); }); };
    check();
    const off = subscribeSettings(check);
    return () => { on = false; off(); };
  }, []);
  const [models, setModels] = useState<Readonly<Record<string, Omit<DenoiseModelState, 'available'>>>>({});
  const modelDone = useRef(new Map<string, string>());
  const modelOf = useCallback((track: string): DenoiseModelState => (modelReady ? { ...NO_MODEL, ...models[track], available: true } : NO_MODEL), [modelReady, models]);
  const setModel = useCallback((tr: Row, on: boolean) => setChain(tr.id, withDenoiseModel(chainOf(tr), on)), [chainOf, setChain]);
  const modelWants = useMemo(() => (modelReady ? tracks.filter((tr) => { const c = chainOf(tr); return usesDenoiseModel(c) && c.denoise.on; }).map((tr) => `${tr.id}:${chainOf(tr).denoise.maxDb}:${versions[tr.id] ?? 0}`) : []), [modelReady, tracks, chainOf, versions]);
  useEffect(() => {
    const g = gen.current;
    let stop = false;
    void (async () => {
      for (const want of modelWants) {
        const [track, max, ver] = want.split(':') as [string, string, string];
        const key = `${max}|${ver}`;
        if (modelDone.current.get(track) === key || !sent.current.has(track)) continue;
        setModels((m) => ({ ...m, [track]: { running: true, voiceCutDb: m[track]?.voiceCutDb ?? null, error: null } }));
        try {
          const x = await client.input(track);
          const y = fitLength(await denoiseModel(x, MIX_RATE, Number(max)), x.length);
          if (stop || g !== gen.current) return;
          await client.setDenoised(track, { maxDb: Number(max), audio: y });
          modelDone.current.set(track, key);
          setModels((m) => ({ ...m, [track]: { running: false, voiceCutDb: voiceCutDb(x, y), error: null } }));
          setInputs((n) => n + 1);
        } catch (e) {
          modelDone.current.set(track, key);
          setModels((m) => ({ ...m, [track]: { running: false, voiceCutDb: null, error: errorWords(e, t) } }));
        }
      }
    })();
    return () => { stop = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs when what the model must do changes
  }, [modelWants.join(','), client]);

  const preview = useCallback(async (tr: Row, kind: 'model' | 'gating') => {
    const chain = withDenoiseModel({ ...chainOf(tr), mute: false, solo: false }, kind === 'model');
    const [y] = await client.stem(tr.id, chain, true);
    if (y === undefined || y.length === 0) return;
    const len = Math.round(PREVIEW_S * MIX_RATE);
    const at = Math.max(0, Math.min(y.length - len, Math.round(player.position * MIX_RATE)));
    await player.playClip([y.subarray(at, at + len)], MIX_RATE);
  }, [chainOf, client, player]);

  /* -- Mixing ------------------------------------------------------------------------------------------------------------------- */
  const [summary, setSummary] = useState<MixSummary | null>(null);
  const [mixing, setMixing] = useState(false);
  const meters = useRef<{ envL: Float32Array | null; envR: Float32Array | null; tracks: Map<string, Float32Array> }>({ envL: null, envR: null, tracks: new Map() });
  const mixKey = useMemo(() => JSON.stringify([order(), bus]), [order, bus]);
  useEffect(() => {
    if (!ready) return undefined;
    const g = gen.current;
    const timer = window.setTimeout(() => {
      setMixing(true);
      const target = busRef.current.target;
      client.mixLatest(busRef.current, orderRef.current(), { meters: true }).then((r) => {
        if (r === null || g !== gen.current) return;
        player.setMix(r.left, r.right);
        meters.current = { envL: r.envL, envR: r.envR, tracks: new Map(r.tracks.flatMap((x) => (x.env === null ? [] : [[x.track, x.env] as const]))) };
        setSummary(summaryOf(r, target));
        setMixing(false);
        setError(null);
      }, (e: unknown) => { if (g === gen.current) { setMixing(false); setError(errorWords(e, t)); } });
    }, MIX_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the key names the mix; inputs count new track audio
  }, [mixKey, inputs, ready, client, player]);

  /* -- Meters ------------------------------------------------------------------------------------------------------------------- */
  const els = useRef(new Map<string, HTMLElement>());
  const refs = useRef(new Map<string, (el: HTMLElement | null) => void>());
  const meterRef = useCallback((key: string) => {
    let r = refs.current.get(key);
    if (r === undefined) {
      r = (el: HTMLElement | null) => { if (el === null) els.current.delete(key); else els.current.set(key, el); };
      refs.current.set(key, r);
    }
    return r;
  }, []);
  useEffect(() => {
    const held = new Map<string, number>();
    let last = performance.now();
    const fall = (key: string, db: number, dt: number): number => {
      const shown = Math.max(db, (held.get(key) ?? -120) - METER_FALL_DB_S * dt);
      held.set(key, shown);
      return shown;
    };
    const show = (at: number | null) => {
      const m = meters.current;
      const now = performance.now(), dt = (now - last) / 1000;
      last = now;
      for (const [key, el] of els.current) {
        if (key === 'bus') {
          const l = at === null || m.envL === null ? -120 : envelopeDb(m.envL, at);
          const r = at === null || m.envR === null ? -120 : envelopeDb(m.envR, at);
          el.style.setProperty('--ct-mx-l', String(level01(at === null ? -120 : fall('bus:l', l, dt))));
          el.style.setProperty('--ct-mx-r', String(level01(at === null ? -120 : fall('bus:r', r, dt))));
          el.dataset.clip = Math.max(l, r) > -0.1 ? 'on' : '';
        } else {
          const env = m.tracks.get(key);
          const db = at === null || env === undefined ? -120 : envelopeDb(env, at);
          el.style.setProperty('--ct-mx-l', String(level01(at === null ? -120 : fall(key, db, dt))));
          el.dataset.clip = db > -0.1 ? 'on' : '';
        }
      }
    };
    if (!playing) { show(null); return undefined; }
    let frame = 0;
    const tick = () => { show(player.position); frame = requestAnimationFrame(tick); };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, player]);

  return {
    client, player, chainOf, bus, setChain, resetChain, setBus, resetBus, states, summary, mixing, error, playing,
    modelOf, setModel, preview, meterRef, order, renderer, roomTone, guests, addGuest, dropGuest, ready
  };
}
