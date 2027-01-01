import type { AdaptiveLightingController, CharacteristicValue, PlatformAccessory, Service } from 'homebridge';

import { applyColorOrder, clampPercent, hsbToRgb } from './color.js';
import type { MagicLanternBleClient } from './ble/magicLanternBleManager.js';
import {
  buildBasicEffectCommand,
  buildBrightnessCommand,
  buildColorCommand,
  buildEffectSpeedCommand,
  buildNativeBrightnessCommands,
  buildPowerOffCommands,
  buildPowerOnPrefixCommands,
  buildSceneCommand,
  buildWhiteCommand,
  shouldScaleRgbBrightness,
  shouldUseNativeBrightness,
  shouldUseRgbBlackOff,
} from './ble/magicLanternCommands.js';
import {
  buildTrionesColorCommand,
  buildTrionesEffectCommand,
  buildTrionesPowerCommand,
  describeLightType,
  TRIONES_EFFECTS,
} from './ble/trionesCommands.js';
import { EFFECTS, effectCode, MAX_MIREDS, MIN_MIREDS, SCENES, warmPercent } from './effects.js';
import type { BrightnessMode, LanternIcAccessoryContext, LanternIcDeviceConfig, PowerMode, WhiteMode } from './types.js';
import type { LanternIcPlatform } from './platform.js';

interface LightState {
  on: boolean;
  brightness: number;
  hue: number;
  saturation: number;
  colorTemperature: number;
  white: boolean;
  activeSwitch?: string;
  nativeDimmed: boolean;
}

interface LookSwitch {
  name: string;
  service: Service;
  commands: () => Buffer[];
}

export class LanternIcPlatformAccessory {
  private static readonly writeFailureLogWindowMs = 60_000;
  // A Home scene that includes this light sends its colour and its switches together; the switch should win.
  private static readonly switchPriorityMs = 500;

  private readonly device: LanternIcDeviceConfig;
  private readonly client: MagicLanternBleClient;
  private readonly accessory: PlatformAccessory<LanternIcAccessoryContext>;
  private readonly service: Service;
  private readonly state: LightState;
  private readonly switches = new Map<string, LookSwitch>();
  private adaptiveLighting?: AdaptiveLightingController;
  private switchActivatedAt = 0;
  private powerOnPending = false;
  private lookTimer?: ReturnType<typeof setTimeout>;
  private lookWriteWaiters: Array<{
    resolve: () => void;
    reject: (error: unknown) => void;
  }> = [];
  private readonly writeFailureLogTimes = new Map<string, number>();

  constructor(
    private readonly platform: LanternIcPlatform,
    accessory: PlatformAccessory<LanternIcAccessoryContext>,
  ) {
    if (!accessory.context.device) {
      throw new Error(`Accessory ${accessory.displayName} is missing LanternIC device context`);
    }

    this.accessory = accessory;
    this.device = accessory.context.device;
    this.client = this.platform.ble.createClient(this.device);
    this.state = {
      on: accessory.context.state?.on ?? false,
      brightness: accessory.context.state?.brightness ?? 100,
      hue: accessory.context.state?.hue ?? 0,
      saturation: accessory.context.state?.saturation ?? 0,
      colorTemperature: accessory.context.state?.colorTemperature ?? MAX_MIREDS,
      white: (accessory.context.state?.white ?? false) && this.whiteMode() === 'native',
      activeSwitch: accessory.context.state?.activeSwitch,
      nativeDimmed: accessory.context.state?.nativeDimmed ?? false,
    };

    const { manufacturer, model } = describeLightType(this.device.type ?? 'magicLantern');
    const informationService = accessory.getService(this.platform.Service.AccessoryInformation)
      ?? accessory.addService(this.platform.Service.AccessoryInformation);

    informationService
      .setCharacteristic(this.platform.Characteristic.Manufacturer, this.device.manufacturer ?? manufacturer)
      .setCharacteristic(this.platform.Characteristic.Model, this.device.model ?? model)
      .setCharacteristic(this.platform.Characteristic.SerialNumber, this.device.address);

    this.service = accessory.getService(this.platform.Service.Lightbulb)
      ?? accessory.addService(this.platform.Service.Lightbulb);

    this.service.setCharacteristic(this.platform.Characteristic.Name, this.device.name);

    this.service.getCharacteristic(this.platform.Characteristic.On)
      .onGet(() => this.state.on)
      .onSet(value => this.handleSet('On', () => this.setOn(Boolean(value))));

    this.service.getCharacteristic(this.platform.Characteristic.Brightness)
      .onGet(() => this.state.brightness)
      .onSet(value => this.handleSet('Brightness', () => this.setBrightness(Number(value))));

    this.service.getCharacteristic(this.platform.Characteristic.Hue)
      .onGet(() => this.state.hue)
      .onSet(value => this.handleSet('Hue', () => this.setHue(Number(value))));

    this.service.getCharacteristic(this.platform.Characteristic.Saturation)
      .onGet(() => this.state.saturation)
      .onSet(value => this.handleSet('Saturation', () => this.setSaturation(Number(value))));

    this.setupColorTemperature();
    this.setupSwitches();

    this.client.onReconnect(() => this.resyncAfterReconnect());
    this.client.start();
  }

  private setupColorTemperature(): void {
    const { ColorTemperature } = this.platform.Characteristic;

    if (this.whiteMode() === 'off') {
      if (this.service.testCharacteristic(ColorTemperature)) {
        this.service.removeCharacteristic(this.service.getCharacteristic(ColorTemperature));
      }
      return;
    }

    this.state.colorTemperature = Math.max(MIN_MIREDS, Math.min(MAX_MIREDS, this.state.colorTemperature));
    this.service.getCharacteristic(ColorTemperature)
      .updateValue(this.state.colorTemperature)
      .setProps({ minValue: MIN_MIREDS, maxValue: MAX_MIREDS })
      .onGet(() => this.state.colorTemperature)
      .onSet((value, context) => this.handleSet('ColorTemperature', () => {
        return this.setColorTemperature(Number(value), this.isAdaptiveLightingWrite(context));
      }));

    if (this.device.adaptiveLighting) {
      const { AdaptiveLightingController: Controller, AdaptiveLightingControllerMode: Mode } = this.platform.api.hap;
      this.adaptiveLighting = new Controller(this.service, { controllerMode: Mode.AUTOMATIC });
      this.accessory.configureController(this.adaptiveLighting);
    }
  }

  private isAdaptiveLightingWrite(context: unknown): boolean {
    return this.adaptiveLighting !== undefined
      && (context as { controller?: unknown } | undefined)?.controller === this.adaptiveLighting;
  }

  private setupSwitches(): void {
    // Each type of light has its own numbering, so the other type's switches would play the wrong thing.
    const { effects = [], scenes = [], trionesEffects = [] } = this.device;

    for (const { effect, name, speed } of this.isTriones() ? trionesEffects : []) {
      const entry = TRIONES_EFFECTS.find(({ id }) => id === effect);
      this.addSwitch('trionesEffect', effect, name, entry?.name, () => [buildTrionesEffectCommand(effect, speed ?? 50)]);
    }

    for (const { effect, name, speed } of this.isTriones() ? [] : effects) {
      const entry = EFFECTS.find(({ id }) => id === effect);
      this.addSwitch('effect', effect, name, entry?.name, () => [
        buildBasicEffectCommand(effectCode(effect, this.device.effectNumbering)),
        buildEffectSpeedCommand(speed ?? 50),
      ]);
    }

    for (const { scene, name } of this.isTriones() ? [] : scenes) {
      const entry = SCENES.find(({ id }) => id === scene);
      this.addSwitch('scene', scene, name, entry?.name, () => [buildSceneCommand(scene)]);
    }

    for (const service of [...this.accessory.services]) {
      if (service.UUID === this.platform.Service.Switch.UUID && !this.switches.has(service.subtype ?? '')) {
        this.accessory.removeService(service);
      }
    }

    if (this.state.activeSwitch && !this.switches.has(this.state.activeSwitch)) {
      this.state.activeSwitch = undefined;
    }
  }

  private addSwitch(kind: string, id: number, customName: string | undefined, catalogName: string | undefined, commands: () => Buffer[]): void {
    const subtype = `${kind}:${id}`;

    if (!catalogName || this.switches.has(subtype)) {
      this.platform.log.warn(`[${this.device.name}] Skipping ${catalogName ? 'duplicate' : 'unknown'} ${kind} ${id}`);
      return;
    }

    const { ConfiguredName, Name, On } = this.platform.Characteristic;
    const name = customName?.trim() || catalogName;
    const existing = this.accessory.getServiceById(this.platform.Service.Switch, subtype);
    const service = existing ?? this.accessory.addService(this.platform.Service.Switch, name, subtype);

    // Without ConfiguredName the Home app names every switch after the light. Setting it only when
    // the config changes keeps a name the user picked in Home.
    if (!existing || service.getCharacteristic(Name).value !== name) {
      service.addOptionalCharacteristic(ConfiguredName);
      service.setCharacteristic(Name, name);
      service.setCharacteristic(ConfiguredName, name);
    }

    service.getCharacteristic(On)
      .onGet(() => this.state.activeSwitch === subtype)
      .onSet(value => this.handleSet(name, () => this.setSwitch(subtype, Boolean(value))));

    this.switches.set(subtype, { name, service, commands });
  }

  private async handleSet(characteristicName: string, operation: () => Promise<void>): Promise<void> {
    try {
      await operation();
    } catch (error) {
      this.logWriteFailure(characteristicName, error);
    }
  }

  private logWriteFailure(characteristicName: string, error: unknown): void {
    const message = error instanceof Error ? error.message : String(error);
    const key = `${characteristicName}:${message}`;
    const now = Date.now();

    const lastLoggedAt = this.writeFailureLogTimes.get(key);

    if (typeof lastLoggedAt === 'number' && now - lastLoggedAt < LanternIcPlatformAccessory.writeFailureLogWindowMs) {
      this.platform.log.debug(`[${this.device.name}] Suppressed repeated ${characteristicName} BLE write failure: ${message}`);
      return;
    }

    this.writeFailureLogTimes.set(key, now);
    this.platform.log.warn(`[${this.device.name}] Could not apply ${characteristicName} update over BLE: ${message}`);

    if (error instanceof Error && error.stack) {
      this.platform.log.debug(`[${this.device.name}] ${characteristicName} BLE write failure stack:`, error.stack);
    }
  }

  private async setOn(onValue: boolean): Promise<void> {
    const commands = onValue ? [] : this.buildOffCommands();
    this.state.on = onValue;

    if (!onValue) {
      this.activateSwitch(undefined);
      this.powerOnPending = false;
      this.saveState();
      await this.client.writeCommands(commands);
      return;
    }

    this.saveState();
    await this.writeLook(true);
  }

  private async setBrightness(value: CharacteristicValue): Promise<void> {
    this.state.brightness = clampPercent(Number(value));
    this.saveState();

    if (!this.state.on) {
      return;
    }

    if (this.usesNativeLook()) {
      if (this.isTriones()) {
        // Triones effects can't be dimmed. The new level applies to the next color.
        return;
      }

      this.state.nativeDimmed = true;
      await this.client.writeCommands([buildBrightnessCommand(this.state.brightness)]);
      return;
    }

    await this.client.writeCommands(this.buildBrightnessUpdateCommands());
  }

  private async setHue(value: CharacteristicValue): Promise<void> {
    this.state.hue = Number(value);
    this.selectColor(false);
    await this.scheduleLookWrite();
  }

  private async setSaturation(value: CharacteristicValue): Promise<void> {
    this.state.saturation = clampPercent(Number(value));
    this.selectColor(false);
    await this.scheduleLookWrite();
  }

  private async setColorTemperature(mireds: number, adaptive: boolean): Promise<void> {
    const previous = this.describeBaseLook();
    const { Hue, Saturation } = this.platform.Characteristic;
    const { hue, saturation } = this.platform.api.hap.ColorUtils.colorTemperatureToHueAndSaturation(mireds);
    this.state.colorTemperature = mireds;
    this.state.hue = hue;
    this.state.saturation = saturation;
    // Home draws the light from hue and saturation, so keep them in step.
    this.service.updateCharacteristic(Hue, hue);
    this.service.updateCharacteristic(Saturation, saturation);
    const white = this.whiteMode() === 'native';

    if (adaptive) {
      // Adaptive Lighting writes every minute. Let a running effect play on, and leave the strip
      // disconnected when the step is too small to change what it shows.
      this.state.white = white;
      this.saveState();

      if (this.state.activeSwitch || this.describeBaseLook() === previous) {
        return;
      }
    } else {
      this.selectColor(white);
    }

    await this.scheduleLookWrite();
  }

  private async setSwitch(subtype: string, on: boolean): Promise<void> {
    if (!on && this.state.activeSwitch !== subtype) {
      return;
    }

    this.activateSwitch(on ? subtype : undefined);

    if (on) {
      this.switchActivatedAt = Date.now();

      if (!this.state.on) {
        this.state.on = true;
        this.powerOnPending = true;
        this.service.updateCharacteristic(this.platform.Characteristic.On, true);
      }
    }

    this.saveState();
    await this.scheduleLookWrite();
  }

  private selectColor(white: boolean): void {
    this.state.white = white;

    if (Date.now() - this.switchActivatedAt > LanternIcPlatformAccessory.switchPriorityMs) {
      this.activateSwitch(undefined);
    }

    this.saveState();
  }

  private activateSwitch(subtype: string | undefined): void {
    this.state.activeSwitch = subtype;

    for (const [key, { service }] of this.switches) {
      service.updateCharacteristic(this.platform.Characteristic.On, key === subtype);
    }
  }

  private async scheduleLookWrite(): Promise<void> {
    if (!this.state.on) {
      return;
    }

    if (this.lookTimer) {
      clearTimeout(this.lookTimer);
    }

    await new Promise<void>((resolve, reject) => {
      this.lookWriteWaiters.push({ resolve, reject });
      this.lookTimer = setTimeout(() => {
        const waiters = this.lookWriteWaiters.splice(0);
        this.lookTimer = undefined;

        // The light may have been turned off while this was waiting.
        const write = this.state.on ? this.writeLook(this.powerOnPending) : Promise.resolve();
        this.powerOnPending = false;

        write
          .then(() => {
            for (const waiter of waiters) {
              waiter.resolve();
            }
          })
          .catch(error => {
            for (const waiter of waiters) {
              waiter.reject(error);
            }
          });
      }, 150);
    });
  }

  private buildCurrentColorCommand(): Buffer {
    const brightness = shouldScaleRgbBrightness(this.brightnessMode()) ? this.state.brightness : 100;
    const rgb = hsbToRgb(this.state.hue, this.state.saturation, brightness);
    const ordered = applyColorOrder(rgb, this.device.colorOrder ?? 'rgb');
    return this.isTriones() ? buildTrionesColorCommand(ordered) : buildColorCommand(ordered);
  }

  /** Effects, scenes and white LEDs can only be dimmed by the strip's own brightness command. */
  private usesNativeLook(): boolean {
    return this.state.white || this.state.activeSwitch !== undefined;
  }

  private buildWhiteLookCommand(): Buffer {
    const warm = warmPercent(this.state.colorTemperature);
    return buildWhiteCommand(warm, 100 - warm);
  }

  /** The color or white underneath any running effect. */
  private describeBaseLook(): string {
    return (this.state.white ? this.buildWhiteLookCommand() : this.buildCurrentColorCommand()).toString('hex');
  }

  private buildNativeLookCommands(): Buffer[] {
    const active = this.state.activeSwitch ? this.switches.get(this.state.activeSwitch) : undefined;

    return [
      ...(active ? active.commands() : [this.buildWhiteLookCommand()]),
      buildBrightnessCommand(this.state.brightness),
    ];
  }

  private async writeLook(powerOn: boolean): Promise<void> {
    if (this.isTriones()) {
      const active = this.state.activeSwitch ? this.switches.get(this.state.activeSwitch) : undefined;
      await this.client.writeCommands([
        ...(powerOn ? [buildTrionesPowerCommand(true)] : []),
        ...(active ? active.commands() : [this.buildCurrentColorCommand()]),
      ]);
      return;
    }

    if (this.usesNativeLook()) {
      this.state.nativeDimmed = true;
      this.saveState();
      await this.client.writeCommands([
        ...(powerOn ? buildPowerOnPrefixCommands(this.powerMode()) : []),
        ...this.buildNativeLookCommands(),
      ]);
      return;
    }

    const undim = this.state.nativeDimmed;
    await this.client.writeCommands([
      ...(powerOn ? buildPowerOnPrefixCommands(this.powerMode(), this.brightnessMode(), this.state.brightness) : []),
      ...(undim ? [buildBrightnessCommand(shouldUseNativeBrightness(this.brightnessMode()) ? this.state.brightness : 100)] : []),
      this.buildCurrentColorCommand(),
    ]);

    if (undim && !this.usesNativeLook()) {
      this.state.nativeDimmed = false;
      this.saveState();
    }
  }

  private buildOffCommands(): Buffer[] {
    if (this.isTriones()) {
      return [buildTrionesPowerCommand(false)];
    }

    return [
      // RGB black does not reach the white LEDs.
      ...(this.state.white && shouldUseRgbBlackOff(this.powerMode()) ? [buildWhiteCommand(0, 0)] : []),
      ...buildPowerOffCommands(this.powerMode()),
    ];
  }

  private buildBrightnessUpdateCommands(): Buffer[] {
    return [
      ...buildNativeBrightnessCommands(this.state.brightness, this.brightnessMode()),
      ...(shouldScaleRgbBrightness(this.brightnessMode()) ? [this.buildCurrentColorCommand()] : []),
    ];
  }

  private isTriones(): boolean {
    return this.device.type === 'triones';
  }

  private powerMode(): PowerMode {
    return this.device.powerMode ?? 'both';
  }

  private whiteMode(): WhiteMode {
    const mode = this.device.whiteMode ?? 'off';
    // The white LED frame is Magic Lantern only.
    return this.isTriones() && mode === 'native' ? 'rgb' : mode;
  }

  private brightnessMode(): BrightnessMode {
    // Triones lights have no brightness command.
    return this.isTriones() ? 'rgb' : this.device.brightnessMode ?? 'rgb';
  }

  private async resyncAfterReconnect(): Promise<void> {
    this.platform.log.debug(`[${this.device.name}] Resyncing desired state after BLE reconnect`);

    if (this.state.on) {
      await this.writeLook(true);
    } else {
      await this.client.writeCommands(this.buildOffCommands());
    }
  }

  private saveState(): void {
    this.accessory.context.state = { ...this.state };
    this.platform.api.updatePlatformAccessories([this.accessory]);
  }
}
