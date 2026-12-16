<div align="center">

# YourAgentStudio

**A living pixel-art office for your Codex and Antigravity agents.**

![Platform: Windows](https://img.shields.io/badge/Windows-10%20%2F%2011-635bff?style=flat-square)
![Node.js: 24 LTS](https://img.shields.io/badge/Node.js-24%20LTS-2d8a55?style=flat-square&logo=nodedotjs&logoColor=white)
![PixiJS: v8](https://img.shields.io/badge/PixiJS-v8-d83e72?style=flat-square)
![Local server](https://img.shields.io/badge/server-loopback-0f9488?style=flat-square)
[![License: MIT](https://img.shields.io/badge/license-MIT-357a48?style=flat-square)](LICENSE)

[Install on Windows](#install-on-windows) · [Connect your agents](#3-connect-your-agents) · [Studio controls](#studio-controls) · [Troubleshooting](#troubleshooting)

<img src="docs/media/studio-demo.gif" width="960" alt="Six agents and four sub-agents plan, code, run tests, take a café break, print, read, and play with pets as the studio shifts to dusk.">

*An 11-second loop from the studio renderer using simulated sessions.*

</div>

## What you can do

| | |
| --- | --- |
| **See what is happening** | Each project gets its own isometric office. Watch agents move between Planning, Dev, and QA as their work changes. Sub-agents appear alongside their parent. |
| **Spot the sessions that need you** | Follow an agent, inspect recent activity, and get a tab-title alert, sound, or optional desktop notification when a session is waiting. Codex and Antigravity usage windows appear as HP bars. |
| **Watch the office between tasks** | While idle, agents grab coffee, visit the printer, read, nap, or play with the cat and dog. Choose daylight, dusk, night, or automatic lighting, and toggle rain and sound. |
| **Make it your own** | Move, rotate, and duplicate furniture in the shared layout editor. Walkability checks help keep the entrance, aisles, and activity spots reachable. |

The studio server listens on **loopback only** at `127.0.0.1:43110` by default. Hooks submit lifecycle events to that local server.

## Install on Windows

### 1. Get the prerequisites and source

- Use **Windows 10 or 11** and install **Node.js 24 LTS** with npm. Reopen PowerShell after installation, then check that both commands print a version. [Node.js downloads](https://nodejs.org/en/download)
- On the GitHub repository page, choose **Code → Download ZIP** and extract the archive. If you use Git, copy the HTTPS clone URL from the **Code** menu and clone it instead.
- Open the extracted or cloned folder that contains `start.bat` and `package.json`.

```powershell
node --version
npm --version
```

### 2. Launch the studio

Double-click **[start.bat](start.bat)**, or run this from the project folder in PowerShell.

```powershell
.\start.bat
```

The first run installs dependencies and builds the client. The launcher opens [http://127.0.0.1:43110](http://127.0.0.1:43110) once the local server is ready. If it is already running, the launcher opens the existing studio. The server started by the launcher shuts down about 15 seconds after every studio tab disconnects.

<details>
<summary>Manual install and launch</summary>

Run these commands from the project folder.

```powershell
npm ci
npm run build
npm start
```

Open [http://127.0.0.1:43110](http://127.0.0.1:43110). Keep the terminal open while using the studio and press <kbd>Ctrl</kbd> + <kbd>C</kbd> to stop the server. After updating the source, run `npm ci` and `npm run build` again before restarting.

</details>

### 3. Connect your agents

1. Install and sign in to **Codex Desktop**, **Antigravity Desktop**, or both.
2. In the studio toolbar, click the **plug icon** to open **Hook Setup**.
3. Click **Install Hook** for your provider or **Install Both (CX + AG)**. The installer backs up existing hook configurations before adding Agent Studio entries.
4. For **Codex Desktop**, open **Settings → Hooks** and choose **Trust** for the installed hooks.
5. Click **Send Test Event** for your provider. A sample agent should appear and move through planning, coding, and QA. Then start a real task in the provider to verify live events.

> [!TIP]
> **Send Test Event** checks the studio with a simulated session. A real task checks that the provider is sending events through its installed hook.

<details>
<summary>Local files and hook lifecycle</summary>

| File | Purpose |
| --- | --- |
| `%USERPROFILE%\.codex\hooks.json` | Codex hook configuration |
| `%USERPROFILE%\.gemini\config\hooks.json` | Antigravity hook configuration |
| `%LOCALAPPDATA%\agent-studio\emitter.mjs` | Shared event emitter |
| `%LOCALAPPDATA%\agent-studio\layout.json` | Saved studio layout |
| `%LOCALAPPDATA%\agent-studio\layout.backup.json` | Previous valid layout revision |
| `%LOCALAPPDATA%\agent-studio\suspended-hooks.json` | Hook entries saved during graceful shutdown |

On graceful server shutdown, Agent Studio suspends its installed hook entries and restores them at the next launch. **Uninstall** in Hook Setup removes the entries managed by Agent Studio.

</details>

## Studio controls

| Action | Control |
| --- | --- |
| Pan, zoom, or reset the camera | Drag, scroll, or double-click the studio |
| Inspect a character or pet | Hover for a status card or click for details |
| Jump to and follow an agent | Press <kbd>1</kbd>–<kbd>9</kbd> or use the bottom hotbar |
| Close a modal or inspector | <kbd>Esc</kbd> |
| Change lighting, visibility, volume, or notifications | **System Settings** in the top-right toolbar |

### Edit the layout

Open **Edit shared layout** in the toolbar. Drag furniture or partitions to move them, or pick an item from the catalog to add it. Use **Walkable** and **Layout Check** to find blocked routes. On save, the new layout applies to every studio room, including the standby view.

| Shortcut | Action |
| --- | --- |
| <kbd>R</kbd> | Rotate the selected furniture or placement preview |
| <kbd>Ctrl</kbd> + <kbd>D</kbd> | Duplicate the selected item |
| <kbd>Delete</kbd> | Remove optional furniture |
| <kbd>Ctrl</kbd> + <kbd>Z</kbd> / <kbd>Ctrl</kbd> + <kbd>Y</kbd> | Undo / redo |
| <kbd>Ctrl</kbd> + <kbd>S</kbd> | Validate and save the layout |
| <kbd>Esc</kbd> | Cancel the current drag, placement, or dialog |

Choose **Reset** and then **Save** to restore the built-in floorplan. If a newer revision arrives from another tab or a save fails, the editor keeps your draft so you can review or retry. An unreadable saved layout can be recovered from the previous valid revision.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| `node` or `npm` is missing | Install Node.js 24 LTS and open a new terminal. Run `node --version` and `npm --version` before launching. |
| The browser cannot open the studio | Try the manual launch to see errors in the terminal. Check [`/api/health`](http://127.0.0.1:43110/api/health) for `"ok": true` and `"app": "agent-studio"`. |
| The test works but no real Codex agent appears | In Codex Desktop, check **Settings → Hooks → Trust**, then start another task. |
| Hook install reports malformed JSON | Fix the syntax at the path shown in Hook Setup, then retry. The installer preserves malformed config files. |
| Port `43110` is already in use | Reuse the running studio if it responds to the health check. To restart a launcher-managed instance, close every studio tab and wait for it to exit. |

## Development

```powershell
npm ci
npm run dev
npm run typecheck
npm test
npm run build
```

Vite serves the developer UI on port `5173`. The local API and WebSocket server run on port `43110`. The production build lands in `dist/client/` and is served by `npm start`.

```mermaid
flowchart LR
  CX["Codex Desktop"] --> E["Local hook emitter"]
  AG["Antigravity Desktop"] --> E
  E -->|HTTP events| S["Local Node.js server"]
  S -->|WebSocket| UI["React HUD and PixiJS studio"]
  S --> L["Shared layout and backup"]
```

<details>
<summary>Project structure and server configuration</summary>

| Path | Contents |
| --- | --- |
| `client/` | React UI, layout editor, simulation, PixiJS renderer, and Web Audio |
| `server/` | Loopback HTTP and WebSocket server, usage readers, hook management, and layout persistence |
| `shared/` | Event protocol, furniture catalog, default floorplan, and layout validation |
| `hooks/` | Standalone event emitter |
| `tests/` | Vitest tests and fixtures |

The server exposes `/api/health`, `/api/state`, `/api/events`, `/api/layout`, `/api/usage`, `/api/hooks/*`, and `/ws`.

| Environment variable | Effect |
| --- | --- |
| `PORT` | Override the server port for manual launches |
| `AGENT_STUDIO_IDLE_EXIT_MS` | Exit after all clients disconnect for this many milliseconds |
| `AGENT_STUDIO_AUTO_MANAGE_HOOKS=0` | Leave installed hooks in place across server shutdown and startup |

</details>

## License

The [MIT License](LICENSE) covers Agent Studio's original code and assets, including the pixel art and demo GIF. Third-party dependencies retain their respective licenses.
