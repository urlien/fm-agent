---
name: fm-agent
description: Launch the lightweight FM Agent companion radio mini-window (99 verified live FM stations, local multi-format audio loop, Bilibili mini-player, and custom theme palette) alongside Codex or any desktop coding agent. Use when the user asks to open the radio, play FM, listen to music/lo-fi while coding, or launch fm-agent.
---

# FM Agent Companion Radio

When the user asks to open the radio / play FM / put on background music while working in Codex:

1. Locate the `fm-agent` repository (or ask the user for its path if not already known).
2. Run the loopback companion launcher detached/in background so the mini-window pops up cleanly without blocking the chat turn:
   ```powershell
   node "<fm-agent-repo>/adapters/codex/launch.cjs"
   ```
   (On macOS/Linux, run the same command in bash.)
3. Confirm to the user that the 336×560 borderless mini-window has launched at `http://127.0.0.1:17891/` and note that the tiny local server automatically exits a few seconds after the window is closed.
