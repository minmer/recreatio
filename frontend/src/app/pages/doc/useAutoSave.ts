/**
 * 2026-12-29 — SAVED BY ITSELF: a moment after the last key, or at once when a thing is finished. One request at a time, the newest state wins;
 * what failed stays open, is said, and goes out again with the next change or by pressing.
 */

import { useCallback, useEffect, useRef, useState } from 'react';

import { WorkspaceError } from '../../core/session';

export type SaveState = 'saved' | 'waiting' | 'saving' | 'failed';
const WAIT_MS = 1800;

export interface AutoSave<T> {
  readonly state: SaveState;
  readonly error: string | null;
  /** `now`: do not wait for the next key. */
  readonly push: (value: T, now?: boolean) => void;
  readonly flush: () => Promise<boolean>;
  /** Give up what was not sent: another version of it is read now. */
  readonly drop: () => void;
}

export function useAutoSave<T>(send: (value: T) => Promise<unknown>, unknownError: string): AutoSave<T> {
  const [state, setState] = useState<SaveState>('saved');
  const [error, setError] = useState<string | null>(null);
  const open = useRef<{ value: T } | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const running = useRef<Promise<boolean> | null>(null);
  const sender = useRef(send);
  sender.current = send;
  const alive = useRef(true);

  const run = useCallback((): Promise<boolean> => {
    window.clearTimeout(timer.current);
    if (running.current !== null) return running.current.then(() => (open.current === null ? true : run()));
    if (open.current === null) return Promise.resolve(true);
    const job = (async () => {
      while (open.current !== null) {
        const value = open.current;
        open.current = null;
        if (alive.current) setState('saving');
        try {
          await sender.current(value.value);
        } catch (e) {
          open.current ??= value;
          if (alive.current) { setState('failed'); setError(e instanceof WorkspaceError ? e.message : unknownError); }
          return false;
        }
      }
      if (alive.current) { setState('saved'); setError(null); }
      return true;
    })().finally(() => { running.current = null; });
    running.current = job;
    return job;
  }, [unknownError]);

  const push = useCallback((value: T, now = false) => {
    open.current = { value };
    setState((had) => (had === 'saving' ? had : 'waiting'));
    window.clearTimeout(timer.current);
    if (now) void run(); else timer.current = window.setTimeout(() => void run(), WAIT_MS);
  }, [run]);

  useEffect(() => {
    alive.current = true;
    const guard = (e: BeforeUnloadEvent) => { if (open.current !== null || running.current !== null) e.preventDefault(); };
    /* A phone puts the app aside without asking: what is open goes out then. */
    const hide = () => { if (document.visibilityState === 'hidden') void run(); };
    window.addEventListener('beforeunload', guard);
    document.addEventListener('visibilitychange', hide);
    return () => {
      alive.current = false;
      window.removeEventListener('beforeunload', guard);
      document.removeEventListener('visibilitychange', hide);
      void run();
    };
  }, [run]);

  const drop = useCallback(() => {
    window.clearTimeout(timer.current);
    open.current = null;
    setState('saved');
    setError(null);
  }, []);

  return { state, error, push, flush: run, drop };
}
