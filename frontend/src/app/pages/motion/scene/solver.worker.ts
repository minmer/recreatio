/**
 * 2026-12-21 — THE WORKER OF A SCENE (`solverClient.ts` asks, `solverEngine.ts` solves). `workerWindow` comes first: in the development
 * server the shared words (`core/i18n.tsx`) expect a window for the refreshing of components.
 */
import './workerWindow';
import { SolverEngine } from './solverEngine';
import type { SolverRequest } from './solverClient';

const channel = new MessageChannel();
let waiting: (() => void) | null = null;
channel.port1.onmessage = () => { const work = waiting; waiting = null; work?.(); };

const engine = new SolverEngine((answer) => self.postMessage(answer), (work) => { waiting = work; channel.port2.postMessage(0); });
self.addEventListener('message', (event: MessageEvent<SolverRequest>) => engine.hear(event.data));
