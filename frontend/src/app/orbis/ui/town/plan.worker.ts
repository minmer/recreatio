/** ORBIS TOWN — A CITY IS PLANNED BESIDE THE PAGE (`planner.ts`): for 250 houses it is half a second of work in one piece. */

import { planFor, type Ask } from './kept';
import type { TownPlan } from './plan';

export interface PlanAsked { readonly n: number; readonly ask: Ask }
export interface PlanMade { readonly n: number; readonly plan: TownPlan }

self.addEventListener('message', (event: MessageEvent<PlanAsked>) => { const { n, ask } = event.data; self.postMessage({ n, plan: planFor(ask) } satisfies PlanMade); });
