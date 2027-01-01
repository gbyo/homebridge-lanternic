import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { TRIONES_EFFECTS } from './ble/trionesCommands.js';
import { effectCode, EFFECTS, SCENES, warmPercent } from './effects.js';

test('effect ids line up with the documented table', () => {
  const expected: Record<number, string> = {
    0: 'Auto Play', 2: 'Magic Back', 3: 'Rainbow Transition', 22: 'Rainbow to White Transition Reverse', 23: 'Rainbow Tail',
    39: 'Rainbow Water', 57: 'Rainbow Curtain Close', 77: 'Rainbow Race', 83: 'Rainbow Wave', 89: 'Red Running',
    113: 'Red on White Dots', 142: 'Rainbow on White Dots Reverse', 143: 'White Red White Flow', 167: 'Green on Blue Dots',
    181: 'Rainbow Flush', 192: 'Yellow Cyan Purple Flush Open', 193: 'Rainbow Jump', 196: 'Rainbow Strobe', 199: 'Rainbow Fade',
    205: 'Red Marquee', 208: 'Yellow Marquee', 212: 'Rainbow Energy',
  };

  for (const [id, name] of Object.entries(expected)) {
    assert.equal(EFFECTS[Number(id)]?.name, name);
  }
  assert.equal(EFFECTS.length, 213);
  assert.equal(new Set(EFFECTS.map(({ name }) => name)).size, 213);
  assert.equal(SCENES.length, 28);
});

test('shifted numbering matches the Magic Lantern captures', () => {
  assert.deepEqual([0, 2, 208].map(id => effectCode(id, 'shifted')), [0x00, 0x01, 0xcf]);
  assert.equal(effectCode(208), 208);
});

test('color temperature maps to a warm share', () => {
  assert.deepEqual([100, 153, 370, 500].map(warmPercent), [0, 0, 100, 100]);
});

test('config schema lists every effect and scene (npm run schema)', () => {
  const strip = JSON.parse(readFileSync('config.schema.json', 'utf8')).schema.properties.devices.items.properties;
  const listed = (options: Array<{ title: string; enum: number[] }>) => options.map(option => ({ id: option.enum[0], name: option.title }));

  assert.deepEqual(listed(strip.effects.items.properties.effect.oneOf), EFFECTS);
  assert.deepEqual(listed(strip.trionesEffects.items.properties.effect.oneOf), TRIONES_EFFECTS);
  assert.deepEqual(listed(strip.scenes.items.properties.scene.oneOf), SCENES);
});

test('per-strip settings are shown from that strip\'s own values', () => {
  const strip = JSON.parse(readFileSync('config.schema.json', 'utf8')).schema.properties.devices.items.properties;
  const devices = [
    { showAdvanced: true, whiteMode: 'native' },
    { whiteMode: 'off' },
    { type: 'triones', showAdvanced: true, whiteMode: 'rgb' },
    { type: 'triones' },
  ];
  const visible = (index: number) => Object.keys(strip).filter(key => strip[key].condition).filter(key => {
    return new Function('model', 'arrayIndices', strip[key].condition.functionBody)({ devices }, [index]);
  });

  assert.deepEqual(visible(0), [
    'adaptiveLighting', 'effects', 'scenes', 'model', 'manufacturer', 'colorOrder', 'powerMode', 'brightnessMode', 'effectNumbering',
  ]);
  assert.deepEqual(visible(1), ['effects', 'scenes']);
  assert.deepEqual(visible(2), ['adaptiveLighting', 'trionesEffects', 'model', 'manufacturer', 'colorOrder']);
  assert.deepEqual(visible(3), ['trionesEffects']);
});
