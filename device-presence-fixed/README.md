# Device Presence Fixed 1.1.1

Experimental Unbound add-on based on [Device Presence 1.0.1](https://github.com/LittleStrawberry14/device-presence/tree/e5897189d317be5e5fef7394506f16a75aee8514) by LittleStrawberry.

## Installation

Disable the original Device Presence and Platform Spoof if installed. In Unbound, use Plugins → + → Install from URL and the `dist/manifest.json` raw URL from this branch. Enable the plugin. Desktop is selected by default; Web, Mobile, Console and VR remain selectable.

A fresh IDENTIFY is required for a new platform to be accepted. Restarting the app may resume an existing session. In settings, the server diagnostic refers only to this phone's session and does not guarantee what other clients display. If the server still reports Mobile, the optional **Reconnect once** action requests one ordinary close on the existing gateway if authentication, voice and session state are known. It waits while in a call. This might not change the platform and could result in a sign-in prompt. The plugin never calls logout, modifies a token, creates a separate gateway connection, or forces repeated reconnects. Disabling it restores the original identification behavior on the next handshake.

## Diagnostics (1.1.1)

Tap **View diagnostics** to open a local report even if the conditional notice is missing. The report distinguishes plugin startup, hooked Gateway methods, IDENTIFY and RESUME events, the phone session, and account-wide platform labels. It does not include tokens, user IDs, session IDs or message contents. Discovery also follows GatewayConnection.getSocket and can fall back to the store’s connection state.

## Changes

- Scoped original IDENTIFY patch plus a defensive existing GatewaySocket.send fallback for both supported payload forms.
- Both browser and device are changed; OS and remaining properties are unchanged.
- Retry discovery while the main gateway is not available, and re-attach if it is replaced.
- Distinguish this phone's server-reported client from other devices. Never change RESUME.
- Guard reconnects during calls or unknown authentication/session state and stop them after auth loss.
- One retry per explicit action, with cooldown; no automatic disconnect at startup.
- Remove listeners, timers and patches on stop.
- Build includes source JavaScript and matching Hermes bytecode version 98.

## Build and tests

Node 20+ and Hermes compiler with bytecode version 98:
```sh
npm test
HERMESC=/path/to/hermesc npm run build
```

Validated with local tests simulating Gateway, Flux, storage and the plugin loader. No live iOS/Discord test was performed. Discord controls actual platform reporting, and app modifications are unsupported by Discord.

GPL-3.0-only; see the repository LICENSE. Changes by lqqev's project, retaining attribution to the original author.
