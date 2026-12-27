/** 2026-12-27 — „Show this voice to …": the session's frame opens the dialog (`exports/PublishDialog.tsx`), any line of a finished voice asks for it. */
import { createContext, useContext } from 'react';

export const PassOnContext = createContext<((trackId: string) => void) | null>(null);
export const usePassOn = (): ((trackId: string) => void) | null => useContext(PassOnContext);
