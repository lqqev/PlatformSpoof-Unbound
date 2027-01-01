# Device Presence Fixed 1.1.6

Experimental Unbound add-on based on [Device Presence 1.0.1](https://github.com/LittleStrawberry14/device-presence/tree/e5897189d317be5e5fef7394506f16a75aee8514) by LittleStrawberry. Desktop is default, Web, Mobile, Console and VR are selectable.

## Compatibility fix

Version 1.1.4 succeeded at showing Desktop on an iPhone, but the user reported that sending messages and loading channels failed. Disabling the add-on and restarting restored normal Discord operation. This release removes all shared super-property writes. It changes only the existing browser label inside a recognized Gateway IDENTIFY payload or explicit fast-connect identification options; actual device, OS, HTTP headers and credentials are left untouched by the plugin. The native client's subsequent use of altered arguments is outside the plugin's control. If no explicit IDENTIFY options match, the build tries the first recognizable label object in the named native Fast Connect function's copied arguments. If there are no recognizable labels, a narrowly scoped fallback returns at most one copied browser label from getSuperProperties during that synchronous call. The real shared object is never written, and asynchronous or later reads are untouched. The native client's handling of a copied value is not known; it may still affect compatibility.

The add-on never creates a connection, closes a WebSocket, invokes login/logout, modifies RESUME or mutates session state. A safety pause is maintained only after a sustained observed authentication loss following an unconfirmed patched identification. The selected mode persists across restarts.

The server may reject the mismatch between an altered Gateway browser and the real mobile app. Desktop and normal API operation cannot be guaranteed together; no request bypass or workaround is implemented. If Discord stops sending/loading, disable the add-on and restart the app. This build has no live iOS test.

## Install

Remove the preceding build, install the raw `dist/manifest.json` URL in Unbound and enable. Restart the app. Verify sending a message, loading an uncached channel/profile, and that another account sees Desktop. If the session is still Mobile, check **View diagnostics**. Existing RESUME sessions and native startup before the add-on loads may remain Mobile.

## Build and tests

Requires Node 20+ and Hermes compiler with bytecode version 98:

```sh
HERMESC=/path/to/hermesc npm run build
npm test
```

GPL-3.0-only; see the repository LICENSE. Modified for lqqev's project, retaining attribution to the original author.
