// Simulation tools (Physics Lab, Math & Statistics Lab, chemistry simulations). Each opens the interactive Sim Lab.
import { consumer as c } from '../define';
import type { ToolDef } from '../types';
import { FAMILIES } from '../../physics/info';
import { CATALOG } from '../../physics/catalog.generated';

export const physicsTools: ToolDef[] = FAMILIES.map(f => { const cat = CATALOG[f.id]; return c(f.category, { id: f.id, name: f.name, icon: f.icon, input: 'none', custom: 'simlab', description: f.description, keywords: [...f.keywords, ...(cat ? cat.flatMap(s => [s.title, s.group, ...s.keywords]) : [])], run: () => '' }); });
