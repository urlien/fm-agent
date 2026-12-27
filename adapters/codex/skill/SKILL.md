---
name: fm-agent
description: Open FM Agent radio, search live stations, change volume, or stop playback. Prefer the local fm-radio MCP panel. The optional Windows companion also handles local audio and Bilibili.
---

# FM Agent

Use the installed fm-radio tools for live radio. For 打开电台, call open_radio without starting a stream. Use radio_status with a query to find station IDs. Use radio_control only for requested playback changes. Closing a panel does not stop playback.

If fm-radio is missing, explain that the plugin may need a fresh session. For local library or Bilibili playback, or if the user chooses the companion, locate the repository and run the Windows launcher in the background:

```powershell
node "<fm-agent-repo>/adapters/codex/launch.cjs"
```

Report the actual loopback port. Do not claim a window or sidebar appeared unless verified. The companion and plugin have separate playback engines. To stop the background plugin player without MCP, run `node adapters/codex/sidebar/audio.cjs stop` from the repository.
