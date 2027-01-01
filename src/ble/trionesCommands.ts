import { clampByte, clampPercent, type RgbColor } from '../color.js';
import type { CatalogEntry } from '../effects.js';
import type { LightType } from '../types.js';
import { normalizeUuid } from '../util/bluetooth.js';

// Triones controllers speak a different protocol from Magic Lantern strips. The frames come from
// https://github.com/8none1/nimble_triones and https://github.com/madhead/saberlight, which agree.
export const TRIONES_SERVICE_UUID = 'ffd5';
export const TRIONES_CHARACTERISTIC_UUID = 'ffd9';

export const buildTrionesPowerCommand = (on: boolean): Buffer => {
  return Buffer.from([0xcc, on ? 0x23 : 0x24, 0x33]);
};

export const buildTrionesColorCommand = ({ red, green, blue }: RgbColor): Buffer => {
  return Buffer.from([0x56, clampByte(red), clampByte(green), clampByte(blue), 0x00, 0xf0, 0xaa]);
};

/** `speed` is 0-100 like Magic Lantern effects; the frame counts the other way, 31 (slow) to 1 (fast). */
export const buildTrionesEffectCommand = (mode: number, speed: number): Buffer => {
  return Buffer.from([0xbb, clampByte(mode), 31 - Math.round(clampPercent(speed) * 0.3), 0x44]);
};

const colors = ['Red', 'Green', 'Blue', 'Yellow', 'Cyan', 'Purple', 'White'];

export const TRIONES_EFFECTS: readonly CatalogEntry[] = [
  ...[
    'Rainbow Fade',
    ...colors.map(color => `${color} Pulse`),
    'Red Green Fade', 'Red Blue Fade', 'Green Blue Fade',
    'Rainbow Strobe',
    ...colors.map(color => `${color} Strobe`),
    'Rainbow Jump',
  ].map((name, index) => ({ id: 37 + index, name })),
  { id: 97, name: 'Red Green Blue Fade' },
  { id: 98, name: 'Red Green Blue Cycle' },
];

/** Tells the two kinds of light apart from what they advertise. */
export const guessLightType = (name: string | undefined, serviceUuids: string[] = []): LightType => {
  return name?.toLowerCase().startsWith('triones') || serviceUuids.map(normalizeUuid).includes(TRIONES_SERVICE_UUID)
    ? 'triones'
    : 'magicLantern';
};

/** Default accessory details for a discovered light. */
export const describeLightType = (type: LightType): { type?: LightType; manufacturer: string; model: string } => {
  return type === 'triones'
    ? { type, manufacturer: 'Triones', model: 'Triones RGB' }
    : { manufacturer: 'Magic Lantern', model: 'Magic Lantern RGBIC' };
};
