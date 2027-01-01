# Device Presence Fixed 1.1.4

Experimental Unbound add-on based on [Device Presence 1.0.1](https://github.com/LittleStrawberry14/device-presence/tree/e5897189d317be5e5fef7394506f16a75aee8514) by LittleStrawberry. Desktop is the default; Web, Mobile, Console and VR remain selectable.

## Important change

The previous version's manual WebSocket close could lead to Discord signing the user out. This version removes every forced disconnect/reconnect path. It patches only identifications that Discord already initiates. It never alters RESUME, credentials or session state and never issues login/logout, connect or close calls.

The selected platform persists through normal login, even if AuthenticationStore briefly reports false during the handshake. If authentication is observed false for at least 2.5 seconds following a confirmed authenticated state and a modified outgoing IDENTIFY is still unconfirmed, the plugin pauses changes to avoid repeated failed logins. A LOGOUT Flux action alone does not trigger the pause; the old pause flag is migrated to a new schema key. **Apply on next identification** clears the safety pause without disconnecting Discord. No action forces an existing Mobile session to become Desktop; Discord may resume its existing session or use a native fast-connect path outside the plugin. The server may also reject modified properties, and account sign-out cannot be ruled out.

## Native fast-connect interception (1.1.4)

Uses the Unbound SDK's named gateway module, `modules/gateway/native/fast_connect.tsx`, and known exports `createFastConnectSocket` and `identifyWebSocket`. When the installed build exposes these exports and calls them after add-on startup, only existing browser/device labels in their recognized identify options are changed. It never invokes these functions on its own. The actual native call shape and startup order vary; if these hooks are not called, native identification may have already happened before JavaScript loads.

## Diagnostics

**View diagnostics** shows the plugin state, hooked methods, counts of IDENTIFY/target/RESUME/fast-identify events and early native hooks/calls/changes, recent events, whether the patch paused, and server-reported platform for this phone plus account-wide platform labels. It contains no account credentials, user/session IDs or message contents.

## Install

Disable/remove the previous Device Presence and Platform Spoof versions. Use the raw `dist/manifest.json` URL for this commit in Unbound. Enable the plugin, select Desktop and allow Discord's next normal identification. Check the platform using another account if possible.

## Build and tests

Requires Node 20+ and Hermes compiler with bytecode version 98:

```sh
HERMESC=/path/to/hermesc npm run build
npm test
```

Local simulation tests only. No live iOS or Discord server validation of this release. Discord controls actual platform reporting, and modified clients are unsupported.

GPL-3.0-only; see the repository LICENSE. Modified for lqqev's project, retaining attribution to the original author.
