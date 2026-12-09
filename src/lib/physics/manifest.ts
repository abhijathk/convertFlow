import type { SimDef } from './types';
export const LOADERS: Record<string, () => Promise<{ sims: SimDef[] }>> = {
  'wave-lab': () => import('./families/waves'),
  'track-lab': () => import('./families/tracks'),
  'rotation-lab': () => import('./families/rotation'),
  'mechanics-lab': () => import('./families/mechanics'),
  'spring-lab': () => import('./families/springs'),
  'pendulum-lab': () => import('./families/pendulums'),
};
