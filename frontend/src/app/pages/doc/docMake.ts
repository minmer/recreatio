/** 2026-12-29 — FROM WHAT THE AUTHOR CHOSE TO A STORED PART. Pure: the kinds and keys are the ones every page has (`pages/parts/`). */

import type { ControllerInfo } from '../../areas/controllers';
import type { ModuleRow } from '../../modules/module';
import { newPart } from './docModel';
import type { DraftPart } from '../page';

type Config = Record<string, string>;
const json = (value: unknown): string => JSON.stringify(value);

export interface Stored { readonly ref: string; readonly name: string; readonly image: boolean; readonly says: string }

/** One picture is a picture, several are a gallery; other files are a list to download. */
export function partsOfFiles(files: readonly Stored[], id: () => string): DraftPart[] {
  const images = files.filter((f) => f.image);
  const rest = files.filter((f) => !f.image);
  return [
    ...(images.length === 1 ? [newPart(id(), 'image', { url: images[0].ref, alt: '', caption: '' })] : []),
    ...(images.length > 1 ? [newPart(id(), 'gallery', { json: json({ shots: images.map((f) => ({ url: f.ref, caption: null, alt: null })), shuffle: false }) })] : []),
    ...(rest.length > 0 ? [newPart(id(), 'files', { json: json({ files: rest.map((f) => ({ label: plainName(f.name), url: f.ref, note: null, size: f.says })) }) })] : [])
  ];
}

/** "plan_2027-09.pdf" → "plan 2027-09" */
export const plainName = (name: string): string => name.replace(/\.[a-z0-9]{1,5}$/i, '').replace(/_+/g, ' ').trim() || name;

export const contactOf = (from: Pick<ControllerInfo, 'address' | 'email' | 'phone'> | null): Config =>
  ({ title: '', address: from?.address ?? '', phone: from?.phone ?? '', email: from?.email ?? '' });

/** A place somebody pasted: a link of a map, or the two numbers. Nothing is asked from any service. */
export function placeIn(said: string): { readonly lat: number; readonly lon: number } | null {
  const text = decodeURIComponent(safe(said.trim()));
  const patterns = [
    /!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)/, /[?&](?:q|query|ll|center|daddr|destination)=(-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)/,
    /@(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)/, /mlat=(-?\d{1,2}\.\d+)&mlon=(-?\d{1,3}\.\d+)/, /#map=[\d.]+\/(-?\d{1,2}\.\d+)\/(-?\d{1,3}\.\d+)/,
    /^geo:(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)/, /^(-?\d{1,2}\.\d+)\s*[,;\s]\s*(-?\d{1,3}\.\d+)$/
  ];
  for (const one of patterns) {
    const m = one.exec(text);
    if (m === null) continue;
    const [lat, lon] = [Number(m[1]), Number(m[2])];
    if (Math.abs(lat) <= 85 && Math.abs(lon) <= 180) return { lat, lon };
  }
  return null;
}
const safe = (s: string): string => { try { decodeURIComponent(s); return s; } catch { return s.replace(/%/g, ''); } };

export const mapOf = (at: { readonly lat: number; readonly lon: number }, label: string): Config =>
  ({ json: json({ points: [{ label, lat: at.lat, lon: at.lon, detail: null, isStop: true }], tracks: [], zoom: 14, showTrack: true, note: null }) });

/** Forms a page can show to everybody. An extension and an office form belong to something else. */
export const formsToShow = (modules: readonly ModuleRow[]): readonly ModuleRow[] =>
  modules.filter((m) => m.kind === 'form' && m.extendsId === null && m.audience === 'public').sort((a, b) => Number(a.closed) - Number(b.closed) || a.name.localeCompare(b.name));
