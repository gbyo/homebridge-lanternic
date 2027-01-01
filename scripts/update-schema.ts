#!/usr/bin/env node
// Rewrites the effect and scene drop-downs in config.schema.json from src/effects.ts.
import { readFile, writeFile } from 'node:fs/promises';

import { TRIONES_EFFECTS } from '../src/ble/trionesCommands.js';
import { EFFECTS, SCENES, type CatalogEntry } from '../src/effects.js';

const path = 'config.schema.json';
const schema = JSON.parse(await readFile(path, 'utf8'));
const strip = schema.schema.properties.devices.items.properties;
const options = (entries: readonly CatalogEntry[]) => entries.map(({ id, name }) => ({ title: name, enum: [id] }));

strip.effects.items.properties.effect.oneOf = options(EFFECTS);
strip.trionesEffects.items.properties.effect.oneOf = options(TRIONES_EFFECTS);
strip.scenes.items.properties.scene.oneOf = options(SCENES);
await writeFile(path, `${JSON.stringify(schema, null, 2)}\n`);
