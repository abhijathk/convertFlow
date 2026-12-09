import type { SimDef } from './types';
import { LOADERS } from './manifest';
/** Each family of simulations is a separate chunk loaded when its tool opens. */
export async function loadFamily(id: string): Promise<SimDef[]> { const l = LOADERS[id]; if (!l) throw new Error(`Unknown simulation set “${id}”.`); return (await l()).sims; }
