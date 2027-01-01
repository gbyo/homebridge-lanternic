import type { PlatformConfig } from 'homebridge';

export type ColorOrder = 'rgb' | 'rbg' | 'grb' | 'gbr' | 'brg' | 'bgr';

export type PowerMode = 'native' | 'rgbBlack' | 'both';

export type BrightnessMode = 'rgb' | 'native' | 'both';

/** How HomeKit colour temperature is produced; `off` leaves the control out. */
export type WhiteMode = 'off' | 'native' | 'rgb';

/** Which Bluetooth protocol the light speaks. */
export type LightType = 'magicLantern' | 'triones';

export type EffectNumbering = 'standard' | 'shifted';

export interface LanternIcEffectConfig {
  effect: number;
  name?: string;
  speed?: number;
}

export interface LanternIcSceneConfig {
  scene: number;
  name?: string;
}

export type NobleBinding = 'default' | 'hci' | 'mac' | 'win';

export type HciDriver = 'default' | 'native' | 'usb' | 'uart';

export type WriteMode = 'auto' | 'withResponse' | 'withoutResponse';

export interface LanternIcDeviceConfig {
  name: string;
  address: string;
  /** Defaults to `magicLantern`. */
  type?: LightType;
  showAdvanced?: boolean;
  manufacturer?: string;
  model?: string;
  colorOrder?: ColorOrder;
  powerMode?: PowerMode;
  brightnessMode?: BrightnessMode;
  whiteMode?: WhiteMode;
  adaptiveLighting?: boolean;
  effectNumbering?: EffectNumbering;
  effects?: LanternIcEffectConfig[];
  /** Triones lights have their own, shorter effect list. */
  trionesEffects?: LanternIcEffectConfig[];
  scenes?: LanternIcSceneConfig[];
}

export interface LanternIcDiscoveryConfig {
  enabled?: boolean;
  autoAdd?: boolean;
  showAdvanced?: boolean;
  scanSeconds?: number;
  minRssi?: number;
  namePrefixes?: string[];
  serviceUuids?: string[];
}

export interface LanternIcBleConfig {
  binding?: NobleBinding;
  hciDriver?: HciDriver;
  hciDeviceId?: number;
  hciUserChannel?: boolean;
  hciExtended?: boolean;
  serviceUuid?: string;
  characteristicUuid?: string;
  keepConnected?: boolean;
  connectTimeoutMs?: number;
  scanTimeoutMs?: number;
  writeTimeoutMs?: number;
  retryAttempts?: number;
  retryDelayMs?: number;
  maxRetryDelayMs?: number;
  reconnectDelayMs?: number;
  maxReconnectDelayMs?: number;
  writeDelayMs?: number;
  idleDisconnectMs?: number;
  writeMode?: WriteMode;
}

export interface LanternIcPlatformConfig extends PlatformConfig {
  name?: string;
  showAdvanced?: boolean;
  devices?: LanternIcDeviceConfig[];
  discovery?: LanternIcDiscoveryConfig;
  ble?: LanternIcBleConfig;
}

export interface LanternIcStoredState {
  on?: boolean;
  brightness?: number;
  hue?: number;
  saturation?: number;
  /** Mireds. */
  colorTemperature?: number;
  /** The white LEDs are lit instead of the RGB ones. */
  white?: boolean;
  /** Subtype of the effect or scene switch that is on. */
  activeSwitch?: string;
  /** The strip's own brightness was lowered, which would also dim an RGB-scaled colour. */
  nativeDimmed?: boolean;
}

export interface LanternIcAccessoryContext {
  autoDiscovered?: boolean;
  device?: LanternIcDeviceConfig;
  state?: LanternIcStoredState;
}
