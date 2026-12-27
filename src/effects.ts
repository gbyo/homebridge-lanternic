import { clampPercent } from './color.js';
import type { EffectNumbering } from './types.js';

export interface CatalogEntry {
  id: number;
  name: string;
}

// Effect and scene ids come from the MELK notes at https://github.com/wxx9248/Corner-Floor-Lamp-Controller.
const trio = ['Rainbow', 'Red Green Blue', 'Yellow Cyan Purple'];
const solids = ['Red', 'Green', 'Blue', 'Yellow', 'Cyan', 'Purple', 'White'];

const buildEffects = (): CatalogEntry[] => {
  const effects: CatalogEntry[] = [];
  const single = (names: string[]) => {
    for (const name of names) {
      effects.push({ id: effects.length, name });
    }
  };
  const paired = (names: string[], suffix: string, directions = ['', ' Reverse']) => {
    single(names.flatMap(name => directions.map(direction => `${name} ${suffix}${direction}`)));
  };

  // Ids are assigned in sequence, so the order here is the protocol.
  single(['Auto Play', 'Magic Forward', 'Magic Back']);
  paired([...trio, ...['Red', 'Green', 'Blue', 'Cyan', 'Yellow', 'Purple', 'White'].map(color => `Rainbow to ${color}`)], 'Transition');
  paired(['Rainbow', ...solids], 'Tail');
  paired([...trio, 'Red Green', 'Green Blue', 'Yellow Blue', 'Yellow Cyan', 'Cyan Purple', 'White'], 'Water');
  paired([...trio, ...solids], 'Curtain', [' Close', ' Open']);
  paired(trio, 'Race');
  paired(trio, 'Wave');
  paired([...solids, ...trio, 'Blue Purple Cyan Yellow', 'Blue Green Cyan Yellow'], 'Running');
  paired([
    'Red on White', 'Green on Red', 'Blue on Green', 'Yellow on Blue', 'Cyan on Yellow', 'Purple on Cyan', 'White on Purple', 'White on Red',
    ...solids.map(color => `Rainbow on ${color}`),
  ], 'Dots');
  const flowing = solids.slice(0, 6);
  paired([...flowing.map(color => `White ${color} White`), ...flowing.map(color => `${color} White ${color}`)], 'Flow');
  paired([
    'Green on Blue', 'Green on Red 2', 'Red on Blue', 'Cyan on Yellow 2', 'Yellow on Purple', 'White on Yellow', 'Yellow on White',
  ], 'Dots');
  paired(trio, 'Flush');
  paired(trio, 'Flush', [' Close', ' Open']);
  single(trio.map(name => `${name} Jump`));
  single(trio.map(name => `${name} Strobe`));
  single(['Rainbow', 'Red Yellow', 'Red Purple', 'Green Cyan', 'Green Yellow', 'Blue Purple'].map(name => `${name} Fade`));
  single(solids.map(name => `${name} Marquee`));
  single(['Rainbow Energy']);

  return effects;
};

export const EFFECTS: readonly CatalogEntry[] = buildEffects();

export const SCENES: readonly CatalogEntry[] = [
  'Sunrise', 'Sunset', 'Birthday', 'Candlelight', 'Fireworks', 'Party', 'Date Night', 'Starry Sky', 'Romantic', 'Disco',
  'Rainbow', 'Movie', 'Christmas', 'Flowing', 'Sleeping', 'Ocean', 'Forest', 'Reading', 'Working', 'Dazzle',
  'Gentle', 'Wedding', 'Snow', 'Fire', 'Lightning', 'Valentine\'s Day', 'Halloween', 'Warning',
].map((name, index) => ({ id: index + 1, name }));

/** Magic Lantern captures number effects one lower than the MELK notes (yellow marquee is 207, not 208). */
export const effectCode = (id: number, numbering: EffectNumbering = 'standard'): number => {
  return numbering === 'shifted' && id > 0 ? id - 1 : id;
};

// Typical range for warm/cool white LEDs: 6500 K to 2700 K, in the mireds HomeKit uses.
export const MIN_MIREDS = 153;
export const MAX_MIREDS = 370;

/** Warm share of the white LEDs, 0-100, for a HomeKit colour temperature. */
export const warmPercent = (mireds: number): number => {
  return clampPercent(((mireds - MIN_MIREDS) / (MAX_MIREDS - MIN_MIREDS)) * 100);
};
