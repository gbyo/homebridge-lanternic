import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { CharacteristicValue, Logging, PlatformAccessory } from 'homebridge';

import type { MagicLanternBleClient } from './ble/magicLanternBleManager.js';
import type { LanternIcPlatform } from './platform.js';
import { LanternIcPlatformAccessory } from './platformAccessory.js';
import type { LanternIcAccessoryContext, LanternIcDeviceConfig } from './types.js';

type SetHandler = (value: CharacteristicValue, context?: unknown) => void | Promise<void>;
type GetHandler = () => CharacteristicValue | Promise<CharacteristicValue>;

class FakeCharacteristic {
  private setHandler?: SetHandler;
  private getHandler?: GetHandler;
  value?: CharacteristicValue;

  setProps(): this {
    return this;
  }

  updateValue(value: CharacteristicValue): this {
    this.value = value;
    return this;
  }

  onSet(handler: SetHandler): this {
    this.setHandler = handler;
    return this;
  }

  onGet(handler: GetHandler): this {
    this.getHandler = handler;
    return this;
  }

  async set(value: CharacteristicValue, context?: unknown): Promise<void> {
    assert.ok(this.setHandler, 'expected set handler to be registered');
    await this.setHandler(value, context);
  }

  async get(): Promise<CharacteristicValue> {
    assert.ok(this.getHandler, 'expected get handler to be registered');
    return await this.getHandler();
  }
}

class FakeService {
  private readonly characteristics = new Map<string, FakeCharacteristic>();

  readonly UUID: string;

  constructor(name: string, readonly subtype?: string) {
    this.UUID = name;
  }

  setCharacteristic(name: string, value: CharacteristicValue): this {
    this.characteristic(name).updateValue(value);
    return this;
  }

  updateCharacteristic(name: string, value: CharacteristicValue): this {
    return this.setCharacteristic(name, value);
  }

  addOptionalCharacteristic(): void {}

  testCharacteristic(name: string): boolean {
    return this.characteristics.has(name);
  }

  removeCharacteristic(): void {}

  getCharacteristic(name: string): FakeCharacteristic {
    return this.characteristic(name);
  }

  characteristic(name: string): FakeCharacteristic {
    let characteristic = this.characteristics.get(name);

    if (!characteristic) {
      characteristic = new FakeCharacteristic();
      this.characteristics.set(name, characteristic);
    }

    return characteristic;
  }
}

class FakeAccessory {
  readonly context: LanternIcAccessoryContext = {
    device: {
      address: 'be:16:4e:00:38:31',
      name: 'LED Strip',
    },
  };
  readonly displayName = 'LED Strip';
  services: FakeService[] = [];
  controllers: unknown[] = [];

  configureController(controller: unknown): void {
    this.controllers.push(controller);
  }

  constructor(options: Partial<LanternIcDeviceConfig> = {}) {
    Object.assign(this.context.device!, options);
  }

  getService(name: string): FakeService | undefined {
    return this.services.find(service => service.UUID === name && !service.subtype);
  }

  getServiceById(type: { UUID: string }, subtype: string): FakeService | undefined {
    return this.services.find(service => service.UUID === type.UUID && service.subtype === subtype);
  }

  addService(type: string | { UUID: string }, _name?: string, subtype?: string): FakeService {
    const service = new FakeService(typeof type === 'string' ? type : type.UUID, subtype);
    this.services.push(service);
    return service;
  }

  removeService(service: FakeService): void {
    this.services = this.services.filter(other => other !== service);
  }

  service(name: string): FakeService {
    const service = this.getService(name);
    assert.ok(service, `expected ${name} service to exist`);
    return service;
  }

  switch(subtype: string): FakeCharacteristic {
    const service = this.getServiceById({ UUID: 'Switch' }, subtype);
    assert.ok(service, `expected ${subtype} switch to exist`);
    return service.characteristic('On');
  }
}

const serviceNames = {
  AccessoryInformation: 'AccessoryInformation',
  Lightbulb: 'Lightbulb',
  Switch: { UUID: 'Switch' },
} as const;

const characteristicNames = {
  Brightness: 'Brightness',
  ColorTemperature: 'ColorTemperature',
  ConfiguredName: 'ConfiguredName',
  Hue: 'Hue',
  Manufacturer: 'Manufacturer',
  Model: 'Model',
  Name: 'Name',
  On: 'On',
  Saturation: 'Saturation',
  SerialNumber: 'SerialNumber',
} as const;

const createLog = () => {
  const warnings: string[] = [];
  const debugMessages: string[] = [];

  return {
    debug: (...message: unknown[]) => debugMessages.push(message.map(String).join(' ')),
    error: () => undefined,
    info: () => undefined,
    warn: (...message: unknown[]) => warnings.push(message.map(String).join(' ')),
    warnings,
    debugMessages,
  };
};

const createPlatformAccessory = (
  writeCommands: MagicLanternBleClient['writeCommands'],
  options: Partial<LanternIcDeviceConfig> = {},
  accessory = new FakeAccessory(options),
) => {
  const log = createLog();
  let reconnectHandler: (() => Promise<void> | void) | undefined;
  const client = {
    onReconnect: (handler: () => Promise<void> | void) => {
      reconnectHandler = handler;
      return () => undefined;
    },
    start: () => undefined,
    writeCommands,
  };
  const platform = {
    Characteristic: characteristicNames,
    Service: serviceNames,
    api: {
      hap: {
        AdaptiveLightingController: class {},
        AdaptiveLightingControllerMode: { AUTOMATIC: 1 },
        ColorUtils: { colorTemperatureToHueAndSaturation: () => ({ hue: 28, saturation: 65 }) },
      },
      updatePlatformAccessories: () => undefined,
    },
    ble: {
      createClient: () => client,
    },
    log: log as unknown as Logging,
  } as unknown as LanternIcPlatform;

  new LanternIcPlatformAccessory(
    platform,
    accessory as unknown as PlatformAccessory<LanternIcAccessoryContext>,
  );

  return {
    accessory,
    log,
    reconnect: async () => {
      assert.ok(reconnectHandler, 'expected reconnect handler to be registered');
      await reconnectHandler();
    },
  };
};

test('characteristic write handlers log BLE failures without rejecting to Homebridge', async () => {
  const error = new Error('Timed out scanning for LED Strip (be:16:4e:00:38:31)');
  const { accessory, log } = createPlatformAccessory(async () => {
    throw error;
  });
  const light = accessory.service(serviceNames.Lightbulb);

  await assert.doesNotReject(light.characteristic(characteristicNames.On).set(true));
  await assert.doesNotReject(light.characteristic(characteristicNames.Brightness).set(50));
  await assert.doesNotReject(light.characteristic(characteristicNames.Hue).set(120));
  await assert.doesNotReject(light.characteristic(characteristicNames.Saturation).set(80));

  assert.equal(log.warnings.length, 4);
  assert.match(log.warnings[0], /\[LED Strip\] Could not apply On update over BLE/);
  assert.match(log.warnings[0], /Timed out scanning for LED Strip/);
  assert.equal(await light.characteristic(characteristicNames.On).get(), true);
  assert.equal(await light.characteristic(characteristicNames.Brightness).get(), 50);
  assert.equal(await light.characteristic(characteristicNames.Hue).get(), 120);
  assert.equal(await light.characteristic(characteristicNames.Saturation).get(), 80);
});

test('repeated characteristic write failures are throttled', async () => {
  const error = new Error('Timed out scanning for LED Strip (be:16:4e:00:38:31)');
  const { accessory, log } = createPlatformAccessory(async () => {
    throw error;
  });
  const on = accessory.service(serviceNames.Lightbulb).characteristic(characteristicNames.On);

  await on.set(true);
  await on.set(false);

  assert.equal(log.warnings.length, 1);
  assert.equal(log.debugMessages.length, 2);
  assert.match(log.debugMessages[1], /Suppressed repeated On BLE write failure/);
});

test('reconnect resync sends off commands when cached HomeKit state is off', async () => {
  const writes: string[][] = [];
  const { reconnect } = createPlatformAccessory(async commands => {
    writes.push(commands.map(command => command.toString('hex')));
  });

  await reconnect();

  assert.deepEqual(writes, [[
    '7e07050300000010ef',
    '7e0404000000ff00ef',
  ]]);
});

const recordingAccessory = (options: Partial<LanternIcDeviceConfig>) => {
  const frames: string[] = [];
  const result = createPlatformAccessory(async commands => {
    frames.push(...commands.map(command => command.toString('hex')));
  }, options);
  const light = result.accessory.service(serviceNames.Lightbulb);

  return {
    ...result,
    light,
    take: () => frames.splice(0),
  };
};

test('strips without the new settings expose no switches or color temperature', () => {
  const { accessory, light } = recordingAccessory({});

  assert.equal(light.testCharacteristic(characteristicNames.ColorTemperature), false);
  assert.equal(accessory.services.length, 2);
});

test('white LEDs are driven by color temperature and dimmed natively', async () => {
  const { light, take } = recordingAccessory({ whiteMode: 'native' });
  await light.characteristic('On').set(true);
  take();

  await light.characteristic('ColorTemperature').set(370);
  assert.deepEqual(take(), ['7e0605026400ff08ef', '7e04016401ffff00ef']);
  assert.equal(await light.characteristic('Hue').get(), 28);

  await light.characteristic('ColorTemperature').set(153);
  assert.deepEqual(take(), ['7e0605020064ff08ef', '7e04016401ffff00ef']);

  await light.characteristic('Brightness').set(30);
  assert.deepEqual(take(), ['7e04011e01ffff00ef']);

  await light.characteristic('On').set(false);
  assert.deepEqual(take(), ['7e0605020000ff08ef', '7e07050300000010ef', '7e0404000000ff00ef']);
});

test('color after dimmed white restores native brightness once', async () => {
  const { light, take } = recordingAccessory({ whiteMode: 'native' });
  await light.characteristic('On').set(true);
  await light.characteristic('ColorTemperature').set(153);
  await light.characteristic('Brightness').set(50);
  await light.characteristic('Saturation').set(100);
  take();

  await light.characteristic('Hue').set(0);
  assert.deepEqual(take(), ['7e07050380000010ef']);
});

test('RGB-mixed white never uses the white LED frame', async () => {
  const { light, take } = recordingAccessory({ whiteMode: 'rgb' });
  await light.characteristic('On').set(true);
  await light.characteristic('ColorTemperature').set(300);

  assert.ok(take().every(frame => !frame.startsWith('7e060502')));
});

test('effect switches turn the light on, exclude each other, and return to the color', async () => {
  const { accessory, light, take } = recordingAccessory({
    effects: [{ effect: 208, speed: 80 }],
    scenes: [{ scene: 5, name: 'Boom' }],
  });

  await accessory.switch('effect:208').set(true);
  assert.deepEqual(take(), ['7e0404f00001ff00ef', '7e0503d006ffff00ef', '7e040250ffffff00ef', '7e04016401ffff00ef']);
  assert.equal(await light.characteristic('On').get(), true);

  await accessory.switch('scene:5').set(true);
  assert.deepEqual(take(), ['7e05310507ffff01ef', '7e04016401ffff00ef']);
  assert.equal(await accessory.switch('effect:208').get(), false);

  await light.characteristic('Brightness').set(20);
  assert.deepEqual(take(), ['7e04011401ffff00ef']);

  await accessory.switch('effect:208').set(false);
  assert.deepEqual(take(), []);

  await accessory.switch('scene:5').set(false);
  assert.deepEqual(take(), ['7e04016401ffff00ef', '7e07050333333310ef']);
});

test('a switch wins over the color sent with it in one Home scene', async () => {
  for (const order of [['color', 'switch'], ['switch', 'color']]) {
    const { accessory, light, take } = recordingAccessory({ scenes: [{ scene: 1 }] });
    await light.characteristic('On').set(true);
    take();

    await Promise.all(order.map(item => item === 'color'
      ? light.characteristic('Hue').set(200)
      : accessory.switch('scene:1').set(true)));
    assert.deepEqual(take(), ['7e05310107ffff01ef', '7e04016401ffff00ef'], order.join(' then '));
    assert.equal(await accessory.switch('scene:1').get(), true);
  }
});

test('turning the light off clears switches and cancels a waiting write', async () => {
  const { accessory, light, take } = recordingAccessory({ scenes: [{ scene: 1 }] });
  const pending = accessory.switch('scene:1').set(true);
  await light.characteristic('On').set(false);
  await pending;

  assert.deepEqual(take(), ['7e07050300000010ef', '7e0404000000ff00ef']);
  assert.equal(await accessory.switch('scene:1').get(), false);
});

test('reconnect resync restores a running effect', async () => {
  const { accessory, reconnect, take } = recordingAccessory({ effects: [{ effect: 208 }], effectNumbering: 'shifted' });
  await accessory.switch('effect:208').set(true);
  take();

  await reconnect();
  assert.equal(take()[1], '7e0503cf06ffff00ef');
});

test('switches removed from the config are removed from the accessory', () => {
  const { accessory } = recordingAccessory({ scenes: [{ scene: 1 }, { scene: 2 }, { scene: 2 }, { scene: 99 }] });
  assert.equal(accessory.services.filter(service => service.UUID === 'Switch').length, 2);

  accessory.context.device!.scenes = [{ scene: 2 }];
  createPlatformAccessory(async () => undefined, {}, accessory);
  assert.deepEqual(accessory.services.filter(service => service.UUID === 'Switch').map(service => service.subtype), ['scene:2']);
});

test('adaptive lighting is only offered when enabled with a white mode', () => {
  assert.equal(recordingAccessory({ whiteMode: 'native' }).accessory.controllers.length, 0);
  assert.equal(recordingAccessory({ adaptiveLighting: true }).accessory.controllers.length, 0);
  assert.equal(recordingAccessory({ whiteMode: 'rgb', adaptiveLighting: true }).accessory.controllers.length, 1);
});

test('adaptive lighting skips invisible steps and does not interrupt effects', async () => {
  const { accessory, light, take } = recordingAccessory({ whiteMode: 'native', adaptiveLighting: true, scenes: [{ scene: 1 }] });
  const adapt = (mireds: number) => light.characteristic('ColorTemperature').set(mireds, { controller: accessory.controllers[0] });
  await adapt(200);
  assert.deepEqual(take(), [], 'light is off');

  await light.characteristic('On').set(true);
  assert.equal(take()[1], '7e060502164eff08ef');
  await adapt(200.5);
  assert.deepEqual(take(), [], 'same frame');
  await adapt(300);
  assert.equal(take()[0], '7e0605024420ff08ef');

  await accessory.switch('scene:1').set(true);
  take();
  await adapt(370);
  assert.deepEqual(take(), [], 'effect keeps playing');
  assert.equal(await accessory.switch('scene:1').get(), true);

  await accessory.switch('scene:1').set(false);
  assert.equal(take()[0], '7e0605026400ff08ef', 'returns to the current adaptive white');
});

test('Triones lights use their own power and color frames and scale brightness', async () => {
  // Settings that only make sense for Magic Lantern strips must not leak their frames through.
  const { accessory, light, reconnect, take } = recordingAccessory({
    type: 'triones', colorOrder: 'grb', powerMode: 'both', brightnessMode: 'both', whiteMode: 'native',
  });
  await reconnect();
  assert.deepEqual(take(), ['cc2433']);

  await light.characteristic('On').set(true);
  assert.deepEqual(take(), ['cc2333', '56ffffff00f0aa']);

  await light.characteristic('Saturation').set(100);
  assert.deepEqual(take(), ['5600ff0000f0aa']);

  await light.characteristic('Brightness').set(20);
  assert.deepEqual(take(), ['5600330000f0aa']);

  await light.characteristic('ColorTemperature').set(300);
  assert.match(take().join(), /^56[0-9a-f]{6}00f0aa$/);

  await light.characteristic('On').set(false);
  assert.deepEqual(take(), ['cc2433']);
  assert.equal(accessory.service('AccessoryInformation').characteristic('Manufacturer').value, 'Triones');
});

test('Triones effects ignore brightness and return to the dimmed color', async () => {
  const { accessory, light, reconnect, take } = recordingAccessory({
    type: 'triones', trionesEffects: [{ effect: 37, speed: 100 }, { effect: 208 }], effects: [{ effect: 208 }], scenes: [{ scene: 1 }],
  });
  assert.deepEqual(
    accessory.services.filter(service => service.UUID === 'Switch').map(service => service.subtype),
    ['trionesEffect:37'],
  );

  await accessory.switch('trionesEffect:37').set(true);
  assert.deepEqual(take(), ['cc2333', 'bb250144']);

  await light.characteristic('Brightness').set(20);
  assert.deepEqual(take(), []);

  await reconnect();
  assert.deepEqual(take(), ['cc2333', 'bb250144']);

  await accessory.switch('trionesEffect:37').set(false);
  assert.deepEqual(take(), ['5633333300f0aa']);
});

test('Magic Lantern strips ignore Triones effects', () => {
  const { accessory } = recordingAccessory({ trionesEffects: [{ effect: 37 }] });
  assert.equal(accessory.services.length, 2);
});
