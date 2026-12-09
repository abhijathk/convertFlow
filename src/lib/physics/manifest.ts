import type { SimDef } from './types';
export const LOADERS: Record<string, () => Promise<{ sims: SimDef[] }>> = {
  'mechanics-lab': () => import('./families/mechanics'),
  'spring-lab': () => import('./families/springs'),
  'pendulum-lab': () => import('./families/pendulums'),
};
