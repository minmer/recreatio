/**
 * 2026-12-25 — THE AUDIO DEVICES OF THIS COMPUTER (documentation/CANTORIUM.md "Recording engine", order §1.1/§1.3): inputs and
 * outputs (labels appear only after the microphone was allowed), the permission state, Firefox's output picker, and the device
 * profiles of this device — the measured latency and drift per pair of input and output, kept in localStorage (never sent; a take
 * carries a copy in its `TakeDoc.device`). Browser-only.
 */

import type { DeviceProfile } from '../store/model';
import { sameDevices, type DeviceInfo } from './ready';

const PROFILES_KEY = 'cantorium.devices.v1';
const MAX_PROFILES = 12;

/** A device profile as kept here: with whether the 60 s drift test was made. */
export interface StoredProfile {
  readonly profile: DeviceProfile;
  readonly driftMeasured: boolean;
}

export async function listDevices(): Promise<{ readonly inputs: DeviceInfo[]; readonly outputs: DeviceInfo[]; readonly labelled: boolean }> {
  const md = navigator.mediaDevices;
  if (md?.enumerateDevices === undefined) return { inputs: [], outputs: [], labelled: false };
  const all = await md.enumerateDevices();
  const of = (kind: MediaDeviceKind): DeviceInfo[] =>
    all.filter((d) => d.kind === kind && d.deviceId !== '').map((d) => ({ id: d.deviceId, label: d.label, group: d.groupId }));
  const inputs = of('audioinput');
  const outputs = of('audiooutput');
  return { inputs, outputs, labelled: inputs.some((d) => d.label !== '') };
}

/** The microphone permission without asking ('unknown' where the Permissions API does not know the name). */
export async function micPermission(): Promise<'granted' | 'denied' | 'prompt' | 'unknown'> {
  try {
    const s = await navigator.permissions.query({ name: 'microphone' as PermissionName });
    return s.state;
  } catch {
    return 'unknown';
  }
}

/** Ask for the microphone once (the device labels appear after it). True when allowed. */
export async function askMicrophone(): Promise<boolean> {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    for (const t of stream.getTracks()) t.stop();
    return true;
  } catch {
    return false;
  }
}

/** Firefox: let the person pick the output (it lists outputs only after this). Null when not available or cancelled. */
export async function pickOutput(): Promise<DeviceInfo | null> {
  const md = navigator.mediaDevices as MediaDevices & { selectAudioOutput?: () => Promise<MediaDeviceInfo> };
  if (md.selectAudioOutput === undefined) return null;
  try {
    const d = await md.selectAudioOutput();
    return { id: d.deviceId, label: d.label, group: d.groupId };
  } catch {
    return null;
  }
}

/** Call `fn` when devices come or go. Returns the unsubscribe. */
export function onDevicesChanged(fn: () => void): () => void {
  const md = navigator.mediaDevices;
  if (md === undefined) return () => undefined;
  md.addEventListener('devicechange', fn);
  return () => md.removeEventListener('devicechange', fn);
}

/** How many channels an input offers (opens it briefly; 1 when it does not say). */
export async function inputChannels(deviceId: string | null): Promise<number> {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: deviceId === null ? undefined : { exact: deviceId }, echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    const track = stream.getAudioTracks()[0];
    const max = (track?.getCapabilities?.().channelCount as { max?: number } | undefined)?.max;
    const now = track?.getSettings().channelCount;
    for (const t of stream.getTracks()) t.stop();
    return Math.max(1, max ?? now ?? 1);
  } catch {
    return 1;
  }
}

/* -- profiles ----------------------------------------------------------------------------------------------------------------- */

function readAll(): StoredProfile[] {
  try {
    const raw = localStorage.getItem(PROFILES_KEY);
    const list = raw === null ? [] : (JSON.parse(raw) as unknown);
    return Array.isArray(list) ? (list as StoredProfile[]).filter((s) => typeof s?.profile?.latencyMs === 'number') : [];
  } catch {
    return [];
  }
}

/** Every profile kept on this device, newest first. */
const loadProfiles =(): StoredProfile[] => readAll().sort((a, b) => Date.parse(b.profile.measuredAt) - Date.parse(a.profile.measuredAt));

/** The newest profile for these devices (by id, or by label when ids changed). */
export function profileFor(inputId: string | null, outputId: string | null, inputLabel?: string, outputLabel?: string): StoredProfile | null {
  return loadProfiles().find((s) => sameDevices(s.profile, inputId, outputId, inputLabel, outputLabel)) ?? null;
}

/** Keep a profile (replacing the one of the same devices). */
export function saveProfile(profile: DeviceProfile, driftMeasured: boolean): void {
  const rest = loadProfiles().filter((s) => !(s.profile.inputId === profile.inputId && s.profile.outputId === profile.outputId));
  const next = [{ profile, driftMeasured }, ...rest].slice(0, MAX_PROFILES);
  try { localStorage.setItem(PROFILES_KEY, JSON.stringify(next)); } catch { /* storage full: the take still carries its profile */ }
}
