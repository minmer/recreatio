/** WHAT IS KNOWN OF A SOUND OR FILM (2026-12-26): its SHA-256, its seconds, its bytes — of the file as it is, before it is sealed. */

import { sha256Of } from '../../core/sha256';
import type { MediaRef } from '../schema';
import { probeMedia, type MediaProbe } from './mediaStore';

export async function mediaFacts(file: Blob, name: string, probe?: MediaProbe): Promise<Pick<MediaRef, 'sha256' | 'seconds' | 'bytes'>> {
  const whole = file instanceof File ? file : new File([file], name, { type: file.type });
  const { duration } = probe ?? await probeMedia(whole);
  return { sha256: await sha256Of(file), bytes: file.size, ...(duration === null ? {} : { seconds: Math.round(duration) }) };
}
