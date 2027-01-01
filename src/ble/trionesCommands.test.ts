import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  buildTrionesColorCommand,
  buildTrionesEffectCommand,
  buildTrionesPowerCommand,
  guessLightType,
  TRIONES_EFFECTS,
} from './trionesCommands.js';

test('Triones frames match the published protocol notes', () => {
  assert.equal(buildTrionesPowerCommand(true).toString('hex'), 'cc2333');
  assert.equal(buildTrionesPowerCommand(false).toString('hex'), 'cc2433');
  assert.equal(buildTrionesColorCommand({ red: 0x5a, green: 0, blue: 0x9d }).toString('hex'), '565a009d00f0aa');
});

test('Triones effect speed runs from 31 (slow) to 1 (fast)', () => {
  assert.equal(buildTrionesEffectCommand(0x27, 0).toString('hex'), 'bb271f44');
  assert.equal(buildTrionesEffectCommand(0x34, 50).toString('hex'), 'bb341044');
  assert.equal(buildTrionesEffectCommand(0x25, 100).toString('hex'), 'bb250144');
  assert.equal(buildTrionesEffectCommand(0x25, 500).toString('hex'), 'bb250144');
});

test('Triones effect ids land on the documented modes', () => {
  const name = (id: number) => TRIONES_EFFECTS.find(effect => effect.id === id)?.name;

  assert.deepEqual(TRIONES_EFFECTS.map(({ id }) => id), [...Array.from({ length: 20 }, (_, index) => 37 + index), 97, 98]);
  assert.equal(name(44), 'White Pulse');
  assert.equal(name(47), 'Green Blue Fade');
  assert.equal(name(48), 'Rainbow Strobe');
  assert.equal(name(55), 'White Strobe');
  assert.equal(name(56), 'Rainbow Jump');
});

test('light type is guessed from the advertised name or service', () => {
  assert.equal(guessLightType('Triones:A10203040506'), 'triones');
  assert.equal(guessLightType('Something', ['FFD5']), 'triones');
  assert.equal(guessLightType('MELK-OC21W', ['fff0']), 'magicLantern');
  assert.equal(guessLightType(undefined), 'magicLantern');
});
