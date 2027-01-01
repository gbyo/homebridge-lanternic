# Homebridge LanternIC

[![npm version](https://img.shields.io/npm/v/homebridge-lanternic.svg)](https://www.npmjs.com/package/homebridge-lanternic)
[![npm downloads](https://img.shields.io/npm/dm/homebridge-lanternic.svg)](https://www.npmjs.com/package/homebridge-lanternic)
[![CI](https://github.com/gbyo/homebridge-lanternic/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/gbyo/homebridge-lanternic/actions/workflows/ci.yml)
[![Node.js](https://img.shields.io/node/v/homebridge-lanternic.svg)](https://www.npmjs.com/package/homebridge-lanternic)
[![Homebridge](https://img.shields.io/badge/homebridge-1.8%20%7C%202.x-blue.svg)](https://homebridge.io/)
[![License](https://img.shields.io/npm/l/homebridge-lanternic.svg)](LICENSE)
[![verified-by-homebridge](https://img.shields.io/badge/homebridge-verified-blueviolet?color=%23491F59&style=flat)](https://github.com/homebridge/homebridge/wiki/Verified-Plugins)
Homebridge plugin for BLE RGBIC/RGBWIC light strips controlled by the Magic Lantern app, and for Triones BLE lights.

## Features

These unbranded Magic Lantern BLE strips ship with multiple firmware variants so it's hard to ensure compatibility for all strips.

- HomeKit Lightbulb service
- On/off with RGB-black fallback plus optional native Magic Lantern power frames
- Brightness via RGB scaling by default, with optional native Magic Lantern brightness frames
- HomeKit on/off, brightness, and color control confirmed on a `MELK-OC21WCT31` strip
- Optional white temperature control, using separate white LEDs or mixed from RGB, with optional Adaptive Lighting
- Optional switches for the strip's built-in effects and scenes
- Triones lights, which use a different Bluetooth protocol (not yet confirmed on a real light)
- Homebridge UI config schema
- BLE discovery with log snippets and optional auto-add
- Serialized BLE writes with timeout, retry/backoff, background recovery search, reconnect, and optional keep-alive

Segment control is not supported as there is no good way to expose it in Apple Home (that i've found)

## Install

Install it like any other Homebridge plugin:

```sh
sudo npm install -g homebridge-lanternic
```

For local development from this repository:

```sh
npm install
npm run build
sudo hb-service link
```
> [!CAUTION]
>
> Only the following platforms are supported:
>
> - **macOS**
>   - If using macOS, you'll need to give Node.js permission to use Bluetooth in **System Settings → Privacy & Security → Bluetooth**.
> - **Linux**
>   - 64-bit, not tested on 32-bit systems

## Homebridge UI Setup

LanternIC can be set up from Homebridge UI without editing raw JSON.

### Option 1: Auto-Add

1. Install the plugin.
2. Open Homebridge UI.
3. Go to Plugins, select LanternIC, then Settings.
4. Leave `Scan For Light Strips On Startup` enabled.
5. Turn on `Automatically Add Discovered Strips`.
6. Save and restart Homebridge.
7. Open the logs and confirm LanternIC found the right strip.

If you're in a crowded environment, I would keep auto-add off to avoid interferring with nearby devices.

### Option 2: Manual Add

1. Leave `Scan For Light Strips On Startup` enabled.
2. Save and restart Homebridge.
3. Open the logs and look for `Discovered BLE candidate`.
4. Copy the candidate address, for example `BE:16:70:00:08:2A`.
5. In LanternIC settings, click `Add Light Strip`.
6. Enter a friendly name and the Bluetooth address.
7. Save and restart Homebridge.

The `LanternIC device config: {...}` log line is only a shortcut for people using Homebridge's JSON editor. In the normal settings UI, you only need the strip name and address.

Use `Show Advanced Settings` only for Bluetooth adapter options, discovery filters, or protocol fallback tuning.

You can also use the local scanner:

```sh
lanternic-scan
```

Useful scanner filters:

```sh
LANTERNIC_MIN_RSSI=-75 lanternic-scan
LANTERNIC_SCAN_SECONDS=45 lanternic-scan
LANTERNIC_SCAN_ALL=1 lanternic-scan
```
...or just use bluetoothctl (it doesn't matter)

When working from this repository instead of a global install, use `npm run scan` in place of `lanternic-scan`.

`Automatically Add Discovered Strips` can create HomeKit accessories for matching BLE candidates. Leave it off until you are nearby and ready to test, because nearby BLE devices may advertise similar services.

## CLI Tools

LanternIC has a few BLE helpers for setup and firmware troubleshooting:

```sh
lanternic-scan
lanternic-explore <address>
lanternic-send <address> rgb ff0000
lanternic-send <address> brightness 50
lanternic-send-sequence <address> 7e070503ff000010ef 7e07050300ff0010ef
lanternic-calibrate <address>
```

All tools default to Noble's cross-platform `default` binding. Override it only when needed:

```sh
LANTERNIC_BINDING=hci lanternic-scan
LANTERNIC_BINDING=mac lanternic-scan
```

## Linux / Raspberry Pi

This plugin uses `@stoprocent/noble`. Homebridge should run on any Node.js version supported by this package.

Install Bluetooth dependencies:

```sh
sudo apt-get update
sudo apt-get install -y bluetooth bluez libbluetooth-dev libudev-dev libcap2-bin
```

Allow the Node binary used by Homebridge to access BLE:

```sh
sudo setcap cap_net_raw,cap_net_admin+eip "$(eval readlink -f "$(which node)")"
```

If Homebridge runs under `hb-service`, make sure you run the `setcap` command against the same `node` binary that service uses. The safest path is to run it in the same shell/environment where Homebridge was installed, or from the Homebridge UI terminal.

Recommended Linux BLE settings:

```json
{
  "ble": {
    "binding": "default",
    "hciDriver": "native",
    "hciDeviceId": 0,
    "writeMode": "withoutResponse"
  }
}
```

`binding: "default"` auto-selects Linux HCI on Linux. Set `hciDeviceId` to `1` for `hci1`, etc. If scanning sees nothing on a Raspberry Pi, try adding this to `/etc/bluetooth/main.conf`, then reboot:

```ini
DisablePlugins=pnat
```

If Linux discovery works from the CLI but Homebridge cannot connect, run the `setcap` command against the exact Node binary used by `hb-service`, then restart Homebridge. If `keepConnected` is enabled, expect the Magic Lantern iPhone app to fail or hang while Homebridge owns the BLE connection.

## Manual JSON Config

Most users should use the Homebridge UI instead. If you prefer editing `config.json`, start with discovery enabled and no devices:

```json
{
  "platform": "LanternIC",
  "name": "LanternIC",
  "showAdvanced": false,
  "devices": [],
  "discovery": {
    "enabled": true,
    "scanSeconds": 20
  }
}
```

Restart Homebridge and look for candidate device addresses in the logs. Then add a strip with just a name and address:

```json
{
  "platform": "LanternIC",
  "name": "LanternIC",
  "devices": [
    {
      "name": "TV Strip",
      "address": "BE:16:70:00:08:2A"
    }
  ],
  "discovery": {
    "enabled": true
  }
}
```

Add advanced fields only if you need them. for example:

```json
{
  "ble": {
    "keepConnected": true,
    "writeMode": "withoutResponse"
  }
}
```

## White Temperature

Set `White Temperature` on a strip to add warm-to-cool white in Apple Home:

- `White LEDs` (`"whiteMode": "native"`) lights the strip's separate white LEDs.
- `Mixed From RGB` (`"whiteMode": "rgb"`) is for strips without white LEDs.

To check for white LEDs, stop Homebridge, turn the strip on, and send full warm white. If the strip goes dark, use `Mixed From RGB`.

```sh
lanternic-send <address> raw 7e0605026400ff08ef
```

### Adaptive Lighting

`Adaptive Lighting` (`"adaptiveLighting": true`) lets Apple Home shift the white from cool to warm through the day. It needs `White Temperature` and a home hub, and is off by default. Turn it on for the light in the Home app after restarting Homebridge.

- Picking a color or white yourself stops it, as with any light. Effects and scenes pause it.
- The strip is only contacted when the white visibly changes, but Homebridge still reconnects often. Leave this off if you also use a phone app with the strip.

## Effects and Scenes

Add the effects and scenes you want under `Effect Switches` and `Scene Switches`. Each becomes a switch that works with Siri, automations, and Home scenes:

```json
{
  "name": "TV Strip",
  "address": "BE:16:70:00:08:2A",
  "whiteMode": "native",
  "effects": [{ "effect": 208, "name": "Marquee", "speed": 60 }],
  "scenes": [{ "scene": 13 }]
}
```

- One switch can be on at a time. Turning it off returns to the last color or white.
- Picking a color or white, or turning the light off, turns the switch off.
- If the names don't match what plays (Yellow Marquee is cyan), set `Effect Numbering` (`effectNumbering`) to `shifted` in the advanced strip settings.

White LEDs, effects, and scenes are dimmed with the native brightness frame, whatever `brightnessMode` is. White LEDs are confirmed on the `MELK-OC21WCT31` below; effects and scenes have not been confirmed on it yet.

## Triones Lights

Lights whose Bluetooth name starts with `Triones` use a different protocol. Discovery recognizes them, and auto-add sets them up. If you add one by hand, set `Light Type` to `Triones`:

```json
{
  "name": "Shelf",
  "address": "AA:BB:CC:DD:EE:FF",
  "type": "triones",
  "trionesEffects": [{ "effect": 37, "speed": 60 }]
}
```

- Power, color, brightness, `colorOrder`, white mixed from RGB, and effect switches work. Scenes, `powerMode`, `brightnessMode`, and `effectNumbering` do not apply.
- Triones lights have no brightness command, so colors are dimmed by scaling RGB and effects always play at full brightness.
- Separate white LEDs are not used.
- Changes made with the light's remote do not show up in Apple Home.

To test a light directly:

```sh
LANTERNIC_LIGHT_TYPE=triones lanternic-send <address> rgb ff0000
```

`lanternic-calibrate` is for Magic Lantern strips only.

Triones support is written from published protocol notes and has not been confirmed on a real light yet. Please open an issue with your results.

## Troubleshooting
Since each strip is different, you may need to configure your settings differently.

1. Pair/configure the strip in the Magic Lantern app first so it is powered, reachable, and known-good.
2. Fully quit the Magic Lantern app before testing Homebridge. BLE devices usually allow only one active central connection.
3. Start Homebridge in debug mode and confirm the plugin logs your strip during discovery.
4. Add the address to config and restart.
5. Test in this order: On, Off, Brightness 10/50/100, Red, Green, Blue, White
7. If colors are swapped, change `colorOrder`.
8. If Off leaves the strip visibly on, keep `powerMode` as `both` or try `rgbBlack`.
9. If brightness does not change, keep `brightnessMode` as `rgb`; if it double-dims, try `native`.

## Reconnect

Each HomeKit command already scans for the strip if Homebridge is not connected. If a command times out or the strip disconnects during a write, LanternIC starts a background recovery search and resends the cached desired HomeKit state after reconnecting.

## Protocol Notes (so far)

Known Magic Lantern BLE writes go to:

- Service UUID: `FFF0`
- Characteristic UUID: `FFF3`

Confirmed through HomeKit against a `MELK-OC21WCT31` / firmware string `WCKJ3016FV25HCV6` strip:

- RGB: `7e070503RRGGBB10ef`
- Off fallback: `7e07050300000010ef`
- Brightness: RGB scaling through the same RGB frame

The core frames available here are:

- On: `7e0404f00001ff00ef`
- Off: `7e0404000000ff00ef`
- RGB: `7e070503RRGGBB10ef`
- Brightness: `7e0401xx01ffff00ef`, where `xx` is 0-100 decimal encoded as one byte
- Effect speed: `7e0402xxffffff00ef`, where `xx` is 0-100 decimal encoded as one byte
- Basic effect: `7e0503xx06ffff00ef`
- Scene: `7e0531xx07ffff01ef`, where `xx` is 1-28
- White LEDs: `7e060502wwccff08ef`, where `ww` and `cc` are the warm and cold shares, 0-100

Triones lights use service `FFD5` and characteristic `FFD9`:

- On: `cc2333`
- Off: `cc2433`
- RGB: `56RRGGBB00f0aa`
- Effect: `bbmmss44`, where `mm` is the mode (37-56, 97, or 98) and `ss` is the speed, from 31 (slow) to 1 (fast)

> The Triones frames come from [@8none1](https://github.com/8none1)'s [nimble_triones](https://github.com/8none1/nimble_triones) and [@madhead](https://github.com/madhead)'s [saberlight](https://github.com/madhead/saberlight).

> These Magic Lantern BLE frame notes are based on some packet-captures from [@kassabov](https://github.com/kassabov) in Home Assistant Core issue [#145934](https://github.com/home-assistant/core/issues/145934). (thanks!)
>
> Scene and white frames, and the effect and scene lists, come from [@wxx9248](https://github.com/wxx9248)'s [MELK protocol notes](https://github.com/wxx9248/Corner-Floor-Lamp-Controller).

- Home Assistant Core issue: <https://github.com/home-assistant/core/issues/145934>
- Home Assistant community thread: <https://community.home-assistant.io/t/new-integration-for-ble-magic-lantern/454055>
- Magic Lantern app overview: <https://magiclantern.app/>
- Modern Noble fork used for BLE: <https://github.com/stoprocent/noble>

The default `powerMode` is `both`, which sends RGB black before the native off frame. The default `brightnessMode` is `rgb`, which scales RGB values instead of relying on the native brightness frame. These defaults favor the RGB command that is confirmed on real hardware.

The command builders are isolated so we can add variants if your strip uses a slightly different firmware.

## Known Hardware Notes

- HomeKit on/off, brightness, and RGB color control are confirmed on the MELK firmware above.
- The white LED frame lights separate warm and cool white LEDs on the same `MELK-OC21WCT31` strip.
- Native power and brightness frames are implemented, but still need more real-strip validation because some Magic Lantern-family firmware appears to accept RGB frames while ignoring one or both native frames.
- If color works but power or brightness does not, use `lanternic-send <address> raw <hex-frame>` while testing candidate frames and open an issue with the model name, firmware string from `lanternic-explore`, and the working frame.
- Avoid enabling discovery `autoAdd` until your filters are tight. Some nearby BLE devices can share generic names or services and should not be bridged as lights.

## Reliability Choices

- All BLE operations are serialized through a single manager queue.
- Every characteristic write has a timeout and is retried with exponential backoff.
- Failed writes force a disconnect, rediscovery, and a background recovery search.
- Desired HomeKit state is cached and resent after a background reconnect.
- Connections are closed after an idle timeout by default, so the Magic Lantern app or another controller is less likely to be locked out forever. (unless you attempt to control the device again)
- Set `ble.keepConnected` to `true` for the most reliable HomeKit behavior. This keeps Homebridge attached to the strip and automatically reconnects after drops, but the Magic Lantern app may not be able to connect until Homebridge releases the device.

Default settings:

```json
{
  "ble": {
    "keepConnected": false,
    "idleDisconnectMs": 30000,
    "writeMode": "auto",
    "writeTimeoutMs": 5000,
    "retryAttempts": 3,
    "retryDelayMs": 500,
    "maxRetryDelayMs": 5000,
    "reconnectDelayMs": 1000,
    "maxReconnectDelayMs": 60000
  }
}
```
