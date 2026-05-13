# Codex Usage Monitor

This StreamDock plugin monitors local Codex usage from the Codex session files on this computer.

It reads only `token_count` events and returns usage numbers such as used percentage, reset date, and token totals. It does not store or display conversation text.

## Use

1. Put `com.local.codex.usage.sdPlugin` into the StreamDock plugin folder.
2. Restart StreamDock if the plugin does not appear immediately.
3. Add the `Codex Usage` action to a key.
4. Open the property inspector to adjust refresh interval, thresholds, and the Codex path.

## Defaults

- Codex path: `%USERPROFILE%\.codex`
- Refresh interval: 60 seconds
- Warning threshold: 70%
- Danger threshold: 90%
- Button mode: remaining quota percentage

## Development Checks

Run tests with:

```powershell
node --test tests/*.test.js
```

Build the distributable folder and zip with:

```powershell
node scripts/package.js
```
