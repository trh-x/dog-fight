import type { FighterDef } from '../sim/types';
import { bulldog } from './bulldog';
import { cat } from './cat';
import { cockapoo } from './cockapoo';
import { collie } from './collie';
import { dachshund } from './dachshund';

/** Every playable fighter. Add new ones here. */
export const FIGHTERS: Record<string, FighterDef> = { cockapoo, bulldog, dachshund, collie, cat };

export function getDef(id: string): FighterDef {
  const def = FIGHTERS[id];
  if (!def) throw new Error(`Unknown fighter: ${id}`);
  return def;
}
