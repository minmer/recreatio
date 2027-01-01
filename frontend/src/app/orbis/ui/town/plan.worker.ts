/** ORBIS TOWN — A CITY IS PLANNED BESIDE THE PAGE (`planner.ts`): for 250 houses it is half a second of work in one piece. */

import { layTown, type TownPlan, type TownQuarter } from './plan';

export interface PlanAsked { readonly n: number; readonly quarters: readonly TownQuarter[] }
export interface PlanMade { readonly n: number; readonly plan: TownPlan }

self.addEventListener('message', (event: MessageEvent<PlanAsked>) => { const { n, quarters } = event.data; self.postMessage({ n, plan: layTown(quarters) } satisfies PlanMade); });
