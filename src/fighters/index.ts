import type { FighterDef } from '../sim/types';
import { bulldog } from './bulldog';
import { cockapoo } from './cockapoo';
import { dachshund } from './dachshund';

/** Every playable fighter. Add new ones here. */
export const FIGHTERS: Record<string, FighterDef> = { cockapoo, bulldog, dachshund };

export function getDef(id: string): FighterDef {
  const def = FIGHTERS[id];
  if (!def) throw new Error(`Unknown fighter: ${id}`);
  return def;
}
