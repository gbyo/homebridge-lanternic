# Changelog

Dates are when each version was published to npm.

## Unreleased

### Added

- Support for Triones lights (`type`, `trionesEffects`): power, color, brightness, and effect switches. Not confirmed on a real light yet.

### Fixed

- Lights named `Triones` were offered during discovery but could never be controlled.
- A light without the expected Bluetooth service now logs what to change instead of "Could not find all requested services".

## 0.3.0 - 2026-12-26

### Added

- White temperature control in Apple Home (`whiteMode`), using the strip's separate white LEDs or mixed from RGB. ([#24](https://github.com/gbyo/homebridge-lanternic/pull/24))
- Switches for the strip's built-in effects and scenes (`effects`, `scenes`). They work with Siri, automations, and Home scenes. ([#24](https://github.com/gbyo/homebridge-lanternic/pull/24))
- `effectNumbering`, for strips where the effect names don't match what plays. ([#24](https://github.com/gbyo/homebridge-lanternic/pull/24))
- Adaptive Lighting for strips with white temperature turned on (`adaptiveLighting`). ([#26](https://github.com/gbyo/homebridge-lanternic/pull/26))

All of these are off by default. Effects, scenes, and Adaptive Lighting have not been confirmed on a real strip yet.

### Fixed

- One strip that hangs while connecting no longer stops every other strip from responding. ([#25](https://github.com/gbyo/homebridge-lanternic/pull/25))
- A connection attempt that fails partway is now closed, so it can't keep hold of the strip. ([#25](https://github.com/gbyo/homebridge-lanternic/pull/25))
- A color change still waiting when the light is turned off no longer turns the strip back on. ([#24](https://github.com/gbyo/homebridge-lanternic/pull/24))
- Advanced settings for each strip, such as color order and power mode, now appear in Homebridge UI. They had been hidden since 0.2.1. ([#26](https://github.com/gbyo/homebridge-lanternic/pull/26))
- The README now lists the correct default Bluetooth settings.

## 0.2.4 - 2026-06-15

### Fixed

- After a failed command, LanternIC keeps looking for the strip in the background and applies the last HomeKit state once it reconnects, even with `keepConnected` off. ([#6](https://github.com/gbyo/homebridge-lanternic/pull/6))
- A strip that should be off is now turned off after reconnecting. ([#6](https://github.com/gbyo/homebridge-lanternic/pull/6))

## 0.2.3 - 2026-06-14

### Fixed

- Failed Bluetooth writes are logged as warnings instead of being passed to Homebridge as errors. Repeats of the same failure are logged at most once a minute. ([#5](https://github.com/gbyo/homebridge-lanternic/pull/5))

## 0.2.2 - 2026-06-14

### Added

- Support for Node.js 18 and 20. ([#4](https://github.com/gbyo/homebridge-lanternic/pull/4))

## 0.2.1 - 2026-06-13

### Changed

- Simpler setup in Homebridge UI. `Show Advanced Settings` replaces the setup mode added in 0.2.0. ([#3](https://github.com/gbyo/homebridge-lanternic/pull/3))

### Removed

- The effect switches added in 0.2.0. ([#2](https://github.com/gbyo/homebridge-lanternic/pull/2))

## 0.2.0 - 2026-06-13

### Added

- Switches for the strip's built-in effects. ([#1](https://github.com/gbyo/homebridge-lanternic/pull/1))
- Auto and manual setup modes in Homebridge UI. ([#1](https://github.com/gbyo/homebridge-lanternic/pull/1))

## 0.1.3 - 2026-06-13

- README and package link updates only.

## 0.1.2 - 2026-06-13

- Package link updates only.

## 0.1.1 - 2026-06-13

- Package link updates only.

## 0.1.0 - 2026-06-13

First release.

- On/off, brightness, and color control in Apple Home for Magic Lantern Bluetooth strips.
- Bluetooth discovery, with optional automatic setup of the strips it finds.
- Retries and reconnection when a Bluetooth command fails.
- Settings in Homebridge UI, including color order and power and brightness modes for different firmware.
- Command-line tools to scan for strips, inspect them, send commands, and calibrate colors.
