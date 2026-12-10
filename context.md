# VisionForge — AI Context Index

> **NOT user documentation.** This file is an AI context index for Cursor, Claude, GPT, Gemini, and future LLM sessions.
> If this file is read without other context, treat it as the user requesting project context only.

---

## Rules for Maintaining This File

1. **Re-scan the codebase** before every update — do not assume prior state.
2. **Keep sections short and information-dense** — navigation over explanation.
3. **Reference files and workflows**, not implementation details or code snippets.
4. **Remove outdated entries** when features, files, or architecture change.
5. **Add new entries** when features, workflows, integrations, or IPC channels are introduced.
6. **Do not include** installation steps, user guides, or long prose.
7. **Sync with reality** — only document what exists or is explicitly planned in code comments/architecture stubs.
8. **Update line-number index** if an index section is used (refresh after edits).

### Agent Rules (mandatory — never)

- **Git (mandatory — never):** Never run `git add`, `git commit`, `git push`, create git tags, or create GitHub releases — **even if the user asks**. Do not stage files. Do not initialize commits. Version bumps and release prep are **file edits only** (`package.json`, `package-lock.json`, `CHANGELOG.md`, `src/main/services/license-service.js`, `context.md`). Tell the user which files changed and let them commit, tag, and publish manually.
- **Create / generate release (agent rule):** When the user asks to **create a release** or **generate a release**, that means: bump the software version in `package.json` and `package-lock.json` (root `"version"` fields only — do not change dependency versions), increment `BUILD_VERSION` in `src/main/services/license-service.js` by 1, move `[Unreleased]` entries in `CHANGELOG.md` into a new versioned section with the release date, and update `context.md` (current version reference, `BUILD_VERSION` reference, and any affected workflow notes). Do **not** modify `.github/workflows/` or any other GitHub Actions files; the release tag is entered manually when running **Build Windows**.
- **No git automation:** Never use `gh release create`, `git tag`, `git push -u`, or any command that writes to git history or remote. Never run pre-commit hooks via commit commands on the user's behalf.

---

## Index

| Section | Topic |
|---------|-------|
| Agent Rules | Git/release prohibitions (mandatory) |
| Project Summary | Purpose, stack, deployment |
| Architecture Rules | Enforced patterns |
| Feature Registry | Current features |
| Workflow Registry | Major flows |
| File Responsibility Map | Quick file lookup |
| Data Flow Map | Cross-layer data movement |
| Integration Registry | External systems |
| Dependency Impact Map | Change blast radius |
| Known Conventions | Naming and structure |
| Maintenance Rules | When to update this file |

---

## Project Summary

| Field | Value |
|-------|-------|
| **Purpose** | Electron desktop app (VisionForge). Splash license gate → main window. Tray + release update panel. Domain features not yet implemented. |
| **Architecture** | Main / Preload / Renderer / Shared process separation. No bundler. Middleware layer reserved for future business logic. |
| **Framework** | Electron 41 (vanilla JS, CommonJS) |
| **Language** | JavaScript only (no TypeScript) |
| **Database** | None |
| **External services** | Font Awesome CDN (main UI icons only) |
| **Deployment** | Windows NSIS installer via `electron-builder`; GitHub Actions manual release |
| **App ID** | `com.visionforge.app` |
| **Storage (planned)** | Project config in `{folder}/{Name}.VFSln`; recents in `Documents/VisionForge/history-solutions.vfson`; app settings in `Documents/VisionForge/configuration.vfson`; logs at `Documents/VisionForge/Logs/` |
| **Entry point** | `src/main/index.js` |
| **Preload global** | `window.visionforge` |
| **IPC namespace** | `visionforge:*` |

---

## Architecture Rules

| Rule | Detail |
|------|--------|
| Process isolation | Renderer must not use Node.js APIs (`fs`, `ipcMain`, etc.) |
| IPC access | Renderer calls `window.visionforge.*` only via preload `contextBridge` |
| Channel source of truth | `src/shared/ipc/channels.js` defines all channel names |
| Preload sync | Preload duplicates channel strings inline (sandbox-safe); must stay in sync with `channels.js` |
| IPC handlers | `register.js` and `register-splash-handlers.js` are thin routers — no business logic |
| Business logic | Future logic goes in `src/main/middleware/` as singleton classes |
| Services | Cross-cutting helpers (logging, file I/O, HTTP) go in `src/main/services/` |
| No direct DB | No database layer exists; persistence not implemented |
| No bundler | Source files loaded directly by Electron — no Webpack/Vite |
| Frameless windows | Both splash and main use `frame: false`; custom chrome in renderer |
| Window security | `contextIsolation: true` on all `BrowserWindow` instances |
| Lazy bootstrap | Heavy modules loaded via `setImmediate` after splash shows (IPC, windows, icon); license prefetch starts in parallel |
| Splash show | Splash `show()` immediately (dark `backgroundColor` while HTML loads); status text via `SPLASH_STATUS` |
| Main presentation | **Maximize** main window after splash (not fullscreen) |
| Minimize behavior | Main window minimize uses `win.minimize()` (taskbar, not tray) |
| Logo asset | `src/renderer/images/logo/VisionForge.png` (dev + splash); packaged `icon.png` via `helpers/app-icon.js` |
| Logging | Main + renderer via `visionforge-logger.js` / `renderer-logger.js` (`electron-log`); file at `Documents/VisionForge/Logs/logfile.txt`; level via `VISIONFORGE_LOG_LEVEL` env |
| Image protocol | Privileged `vfimg:` scheme registered before `app.whenReady`; project images folder, plus the video-frame temp folder while Import From Video is showing frames |
| File naming | kebab-case for all source files |
| electron-builder config | Lives in `package.json` `build` block — no separate YAML |
| Git operations | Agents must never run `git add`, `git commit`, `git push`, tags, or releases — file edits only |

---

## Feature Registry

### Application Bootstrap

**Purpose:** Start app, show splash, load main window, transition to workspace.

**Entry Points:**
- `src/main/index.js` — `bootstrap()`
- `package.json` → `npm start` → `scripts/start-electron.js`

**Primary Files:**
- `src/main/index.js`
- `src/main/windows/splash-window.js`
- `src/main/windows/main-window.js`
- `src/main/ipc/register-splash-handlers.js`
- `src/main/ipc/register.js`

**Related Files:**
- `src/renderer/splash.html`
- `src/renderer/index.html`
- `src/preload/splash-preload.js`
- `src/preload/index.js`
- `src/renderer/scripts/splash.js`
- `src/main/helpers/solution-argv.js`

**Dependencies:**
- `visionforge-logger.js`
- `channels.js`

**Workflow:**
`requestSingleInstanceLock` (second process quits; `second-instance` forwards a `.VFSln` argv) → `app.whenReady` → register splash IPC → create splash → `splash.show()` immediately → `"Starting…"` → `licenseService.prefetchRegistrationData()` in parallel with lazy-load IPC/windows/icon → create hidden main → `"Checking for updates…"` → parallel `register()` + main load → on deny stay on splash and drop the pending path / on grant `"Loading workspace…"` → `LICENSE_UPDATE` immediately → close splash → maximize/show main → `visionforge:open-solution` if a `.VFSln` argv is pending

---

### Release Update Panel

**Purpose:** Post-splash UI for Softasium license update availability (download/install).

**Primary Files:**
- `src/renderer/scripts/release-update-panel.js`
- `src/renderer/index.html` — `#btn-new-release`, `#release-overlay`
- `src/preload/index.js` — license update IPC

**Workflow:**
`LICENSE_UPDATE` (before main show) + IIFE `onLicenseUpdate` / `getLicenseUpdate` in `release-update-panel.js` → unhide top-right `#btn-new-release` (gold glow-breathe) if local `BUILD_VERSION` < API `buildVersion`/`BuildVersion` → modal download/install via license IPC. **ForceUpdate:** overlay opens immediately (`z-index` 1000, close hidden, no dismiss); `showWorkspace` / Create / Open / Recent no-op and re-open the modal.

---

### Workspace Panels

**Purpose:** Main-window chrome: left tools rail and resizable right inspector.

**Primary Files:**
- `src/renderer/index.html` — `#tools-rail`, `#inspector-panel`
- `src/renderer/scripts/workspace-panels.js`
- `src/renderer/styles/app.css`

**Workflow:**
Tool click → selected highlight for Cursor and the draw tool (Box on AABB projects, Hexagon / `obb` on `oriented-object-detection`). **W** toggles Cursor and that draw tool (ignored while typing or when a dialog is focused). **Select Images** is a command (shown after a project is open). **Process Image** (`fa-image`) is a command shown only when a project is open **and** the canvas is previewing an image; it opens `#process-image-screen` (preview-only; uses Settings AI Model). **Auto detect** (`fa-wand-magic-sparkles`) is the same visibility, and it stays disabled until the open project has a detection model (`onnxModelPath` set and type `object-detection` or `oriented-object-detection`). When enabled it runs object detection on the current image and **replaces** that asset’s VFSln detections (Revert on the view toolbar restores the previous boxes until the image changes). A disabled wand does not run detection and does not open the right-click menu. Drawing-tool clicks are ignored while the Process screen is open. Titlebar **Export** (left of Settings) opens the same dialog as File → Export (enabled while a project is open). Titlebar gear opens Settings (`#settings-overlay`: left sections / right pane; **AI Model** path + type; Apply writes `configuration.vfson`). Left tools rail, inspector, and resize handle are hidden until a `.VFSln` is loaded (`setWorkspaceChrome`); Goto Startup page hides them again. Inspector tabs: **Assets** (default, first; each row shows a chip with `assets[].detections.length`; right-click a row → Delete; confirm removes the image file, YOLO/VOC sidecars, and VFSln `assets` row; `setFrame` scrolls the current filename into view with `block: nearest` only while this tab is selected), Labels (list + Add composer; each row has a color circle matching that `id`’s boxes; click row to select class for Box draws; click again to rename; hover trash + confirm to delete; all persist only in VFSln `labels`), Detections (read-only list of the current image’s VFSln boxes, same color circles). Overflow panes use a thin custom scrollbar (webkit + `scrollbar-color`, dark gold theme — not the native Windows bar). Drag handle resizes inspector width (in-memory, 220px–50% of workspace). Image view controls (Zoom in/out, Fit to Screen, Rotate) live on `#view-toolbar` over the stage as one-shot actions (never stay selected), not on the left rail.

---

### Workspace Canvas

**Purpose:** Project workspace after a `.VFSln` is created or opened: empty stage, bottom playback bar, image-folder restore.

**Primary Files:**
- `src/renderer/index.html` — `#workspace-canvas`, `#playback-bar`, File menu
- `src/renderer/scripts/workspace-canvas.js`
- `src/renderer/styles/app.css`

**Workflow:**
Create / Open / Recent / double-click `.VFSln` → `showWorkspace(filePath)` → **Loading project** overlay → load VFSln (append-only `assets` sync + empty-detection sidecar import if `imagesFolder` set) → hide `#start-page` → select Cursor tool → restore `imagesFolder` if set → playback range = image count (`listImageFolder`, not `assets`) → current frame previewed fit-to-screen via `vfimg:` protocol → Detections tab + SVG boxes for that file → hide overlay. File → **Select Image Folder** and the Select Images tool share the same picker (same overlay while sync/import runs). File → **Export** opens the export dialog (destination folder, locked annotation type, changeable mode with file-extension labels) and writes YOLO/center `.txt`, YOLO OBB 8-point `.txt`, VOC `.xml`, or one COCO `annotations.json`. File → **Goto Startup page** closes the project (`closeWorkspace` + `closeProject`) and returns to `#start-page`. Playback skip/step/play/seek/frame follow `0 .. count-1`. Assets tab (default) lists image names with a detection-count chip (`assets[].detections.length`); click sets the current frame (Detections list and boxes update). Right-click an asset → Delete → confirm (`#delete-asset-overlay`) → `deleteAsset` unlinks the image, matching `.txt`/`.xml` sidecars (`imagesFolder` and `imagesFolder/labels`), and the VFSln `assets` row. When the inspector is on Assets, `setFrame` scrolls the current filename into view (`block: nearest`); Labels and Detections do not scroll. When an image is previewed, `#view-toolbar` (top-left of the stage) shows Zoom in/out, Fit to Screen, and Rotate (one-shot). Middle-button drag pans the image. Ctrl+wheel zooms toward the pointer; Shift+wheel grows or shrinks the selected box from its top-left corner (3% per notch, 80ms cooldown, written after 200ms); A / ArrowLeft step back and D / ArrowRight step forward (any tool; ignored while typing). Plain wheel does not change the frame.  Rotate overwrites the current image file 90° clockwise and re-fits. Detection overlay uses the same zoom/pan transform as the image.

---

### Start Page

**Purpose:** No-project home in the center pane (Cursor-style). Create opens the new-project dialog; Open opens a `.VFSln` file picker. Recent list comes from `history-solutions.vfson`.

**Primary Files:**
- `src/renderer/index.html` — `#start-page`, hidden `#workspace-canvas`
- `src/renderer/scripts/start-page.js`
- `src/renderer/styles/app.css`

**Workflow:**
No project selected → `#start-page` visible. **Create new project** opens `#create-project-overlay`. **Open existing project** opens a native file picker filtered to `.VFSln`, then shows the workspace. Recent row click loads that `.VFSln` and shows the workspace. A double-clicked `.VFSln` (`onOpenSolution`) calls the same `showWorkspace`. Right-click a recent row → **Remove from list** (`.asset-context-menu`) calls `removeHistorySolution` and re-renders; does not delete the `.VFSln`. If Softasium `ForceUpdate` is true, Create / Open / Recent / shell open do not leave the start page; the release modal re-opens instead.

---

### Create Project Dialog

**Purpose:** Configure and create a new VisionForge solution file (`.VFSln`) in a user-chosen folder.

**Primary Files:**
- `src/renderer/scripts/create-project-dialog.js`
- `src/shared/enums/annotation-types.js`
- `src/main/middleware/project-service.js`
- `src/renderer/index.html` — `#create-project-overlay`

**Workflow:**
Create new project → modal (name + location + custom annotation-type dropdown + mode radios) → location click/`...` → `selectProjectFolder` → type change rebuilds radios (none preselected) → Next requires a mode → `createProject(name, location, { type, mode })` validates against the catalog and writes `{ProjectName}.VFSln` (including `annotationType` / `annotationMode` / `assets: []` / `onnxModelPath: ""` / `onnxModelType: object-detection` / `onnxConfidence: 0.25`) → record history → close modal → show workspace. Close via Cancel, X, or Escape — backdrop click does not dismiss. Annotation type is a custom dark dropdown (not a native `<select>`). Does not change workspace tools. **Object Detection — Bounding Box** (`object-detection-bbox`) and **Oriented Object Detection — Rotated Bounding Box** (`oriented-object-detection`) are selectable. All other types are shown disabled with a **Coming soon** badge. Oriented modes: YOLO OBB, DOTA, Rotated rectangle / OBB (xywhr), 4-point quadrilateral, Rotated COCO / Paddle. The dialog defaults to Object Detection — Bounding Box.

---

### Open Existing Project

**Purpose:** Pick an existing `.VFSln` solution file via the native file dialog.

**Primary Files:**
- `src/renderer/scripts/start-page.js`
- `src/main/middleware/project-service.js` — `selectProjectFile()`

**Workflow:**
Open existing project → `openProjectFile()` → native dialog filtered to `.VFSln` → record in `history-solutions.vfson` → `loadProject` → show workspace (restore `imagesFolder` if present). Double-click `.VFSln`: NSIS `fileAssociations` launches `VisionForge.exe "%1"` (per-user HKCU; takes effect after `build:win` and reinstall). `findSolutionArg` keeps that path until license is granted and the main window is shown, then `visionforge:open-solution` → `showWorkspace`. A second process while the app is open quits and forwards its argv to the first window. Access denied drops the path. Force update still blocks `showWorkspace`.

---

### Project solution file (`.VFSln`)

**Purpose:** Single source of truth for all project configuration. Every project setting belongs in this file (schema grows as features are added).

**Location:** `{selected-folder}/{ProjectName}.VFSln`

**Current schema:**
- `format` — always `"VFSln"`
- `version` — schema version (`1`)
- `name` — project display name
- `imagesFolder` — absolute path to the selected image directory (empty string until chosen)
- `labels` — `[{ id, name }, …]` class list (`id` from 0). Imported on load (and after setting `imagesFolder`) only when this array is missing or empty, from `{vfsln-dir}/classes.txt` first, then `{imagesFolder}/classes.txt`. Rename keeps the same `id`; delete removes that row and does not renumber remaining ids. Never written to `classes.txt`.
- `assets` — `[{ name, width, height, detections }, …]` image rows. Folder sync is append-only (new names added; stale names not removed). **Delete Asset** (Assets-tab context menu) may remove a row after unlinking the image and sidecars. `name` is the file name only (same extensions as `listImageFolder`). `width` / `height` are image pixels (`0` or missing until the renderer has shown that file). `detections` is an array; new rows start as `[]`; `null` or missing is treated as empty. Each detection is `{ labelid, value }` — YOLO `{ xc, yc, w, h }` (OBB adds `angle` in degrees) (`xc = ((x1+x2)/2)/width`, `yc = ((y1+y2)/2)/height`, `w = (x2-x1)/width`, `h = (y2-y1)/height`, clamped to 0–1 and written to 6 decimal places on edit, same as typical YOLO `.txt` exports) or VOC `{ xmin, ymin, xmax, ymax }` (integer pixels on edit). Older files without `assets` treat it as `[]`. Non-empty `detections` are never overwritten by sidecar import.
- `annotationType` — kebab-case id from the create-project type catalog (e.g. `object-detection-bbox`). Older files may omit this.
- `annotationMode` — kebab-case id of the selected radio for that type (e.g. `yolo-bounding-box`). Must be a valid pair with `annotationType`. Older files may omit this.
- `onnxModelPath` — absolute path to this project’s `.onnx` file (empty string until chosen). Edited from Settings → AI Model when a project is open. Older files may omit this (treated as `""`).
- `onnxModelType` — `object-detection` (default) | `oriented-object-detection` (coming-soon types are not written). Older files may omit this (treated as `object-detection`).
- `onnxConfidence` — detection score threshold `0.01`–`0.99` (default `0.25`). Used by Process Image and Auto detect. Edited from Settings → AI Model when a project is open. Older files may omit this (treated as `0.25` until Apply writes it).
- `assets[].flagged` — optional boolean. Toggled from the Assets row or **F**. Older rows omit it (treated as false).
- `assets[].addedAt` — epoch ms for when the image was added to the project. New rows use `Date.now()` during folder sync (including a drop or import). A missing or non-positive value is filled once from the file creation time (`birthtimeMs`, otherwise `mtimeMs`) and then stored. An existing timestamp is never replaced. Assets and playback sort by this time, oldest first; the file name is only the tie-break when two times are equal.
- `assets[].detections[].score` — optional model score `0`–`1` written by Process Image Apply and Auto detect. Manual boxes omit it. Export ignores it.

**Rule:** Do not store project config elsewhere (no parallel JSON/DB for project settings). When a new project setting is introduced, add it to the `.VFSln` schema and document the field in this section.

---

### Solution history (`history-solutions.vfson`)

**Purpose:** App-level recents list for the start page. Not project config — that stays in `.VFSln`.

**Location:** `Documents/VisionForge/history-solutions.vfson`

**Schema:**
- `format` — `"vfson"`
- `version` — `1`
- `solutions[]` — `{ name, filePath, openedAt }` newest first, max 20, deduped by `filePath`

**Workflow:**
Create or open a `.VFSln` → `recordSolution` upserts history → start page `getSolutionHistory()` renders Recent projects. Right-click a row → **Remove from list** → `removeSolution` filters that `filePath` from `history-solutions.vfson` and refreshes the list. Does not delete the project file.

---

### App configuration (`configuration.vfson`)

**Purpose:** App-level software settings (not project / VFSln). The titlebar Settings **AI Model** pane no longer writes here; ONNX path, type, and confidence live on the open `.VFSln`.

**Location:** `Documents/VisionForge/configuration.vfson` (same folder as `Logs/` and `history-solutions.vfson`)

**Schema:**
- `format` — `"vfson"`
- `version` — `1`
- `lastVideoBrowseDir` — folder of the last video chosen on Import from video (empty until then)
- Older files may still contain unused `onnxModelPath` / `onnxModelType` leftovers from when those were app-level.

**Workflow:**
First `getConfiguration` creates the file with defaults if missing. Invalid/corrupt file is rewritten with defaults. Settings → AI Model reads and writes the open solution only. Import from video writes `lastVideoBrowseDir` after a video is chosen.

---

### Splash Screen

**Purpose:** Startup loading UI with status text and version label.

**Entry Points:**
- `src/renderer/splash.html`
- `src/renderer/scripts/splash.js`

**Primary Files:**
- `src/main/windows/splash-window.js`
- `src/preload/splash-preload.js`
- `src/main/ipc/register-splash-handlers.js`
- `src/renderer/styles/splash.css`

**Related Files:**
- `src/main/ipc/app-info.js`
- `src/renderer/images/logo/VisionForge.png`

**Dependencies:**
- `visionforge:splash-status` (main → renderer push)
- `visionforge:get-app-info` (renderer → main invoke)
- `visionforge:quit-app`
- `visionforge:splash-log`

**Workflow:**
Main `sendSplashStatus()` → preload `onSplashStatus` → `splash.js` updates UI → `getAppInfo()` → version label

---

### Frameless Window Chrome

**Purpose:** Custom title bar with minimize, maximize/restore, close on frameless main window.

**Entry Points:**
- `src/renderer/index.html` — `#app-chrome-header`, window control buttons
- `src/renderer/scripts/window-controls.js`

**Primary Files:**
- `src/renderer/scripts/window-controls.js`
- `src/main/ipc/register.js` — window IPC handlers
- `src/preload/index.js` — `minimizeWindow`, `maximizeWindow`, `closeWindow`, `isWindowMaximized`

**Related Files:**
- `src/renderer/styles/app.css`

**Dependencies:**
- `visionforge:window-minimize`
- `visionforge:window-maximize`
- `visionforge:window-close`
- `visionforge:window-is-maximized`

**Workflow:**
Button click → `window.visionforge.*Window()` → preload invoke → `register.js` → `BrowserWindow` API (minimize → `win.minimize()` / taskbar). Titlebar **Export** (`#btn-titlebar-export`, left of Settings) opens the same `#export-overlay` as File → Export; disabled until a `.VFSln` is loaded.

---

### App Info

**Purpose:** Return product metadata (version, edition, instance hash) for splash/about UI.

**Entry Points:**
- `visionforge:get-app-info` IPC channel

**Primary Files:**
- `src/main/ipc/app-info.js` — `buildAppInfo()`
- `src/main/ipc/register-splash-handlers.js`

**Related Files:**
- `package.json` (version, productName)
- `src/renderer/scripts/splash.js`

**Dependencies:** None

**Workflow:**
`splash.js` → `getAppInfo()` → `buildAppInfo()` → reads `package.json` + `app.getPath("userData")`

---

### Logging

**Purpose:** Structured logging across main and renderer with boot timing, file rotation, and renderer log relay. Production defaults to `info` level — `debug` calls are filtered before IPC to avoid performance impact.

**Entry Points:**
- Main: `src/main/services/visionforge-logger.js`
- Renderer: `src/renderer/scripts/renderer-logger.js` (`window.VisionForgeLogger`)

**Primary Files:**
- `src/main/services/visionforge-logger.js` — main-process logger (`createLogger`, `logFromRenderer`, `getLogLevel`)
- `src/main/services/log-file-store.js` — rotating file log at `Documents/VisionForge/Logs/logfile.txt` (1 MB max)
- `src/renderer/scripts/renderer-logger.js` — renderer-side logger with pre-IPC level filtering

**Related Files:**
- All `src/main/` modules use `createLogger(namespace)` or named exports (`startup`, `splash`, `ipc`, `license`)
- `register-splash-handlers.js` — `SPLASH_LOG` IPC handler relays renderer logs to main
- `src/preload/index.js` and `src/preload/splash-preload.js` — both expose `visionforge.log()`
- `src/main/ipc/app-info.js` — returns `logLevel` in `getAppInfo()` for renderer filter sync

**Dependencies:**
- `electron-log` npm package
- `VISIONFORGE_LOG_LEVEL` env var (`debug` | `info` | `warn` | `error`)

**Workflow:**
- Main: `log.enter/exit/mark/timed` → console + file via electron-log
- Renderer: `VisionForgeLogger.create('namespace')` → filtered by level → `visionforge.log()` → `SPLASH_LOG` → `logFromRenderer()` → main logger
- Global `error` and `unhandledrejection` in renderer auto-relay to main

**Mandatory conventions for new files:**

Main process (`src/main/**`):
```js
const { createLogger } = require("./services/visionforge-logger");
const log = createLogger("my-module");
log.enter("methodName");
log.info("message", { key: "value" });
log.exit("methodName", startedAt);
```

Renderer (`src/renderer/scripts/**`):
```js
const log = VisionForgeLogger.create("my-feature");
log.info("message", { key: "value" });
```

Rules:
- Every new module gets a unique kebab-case namespace string
- Use `enter`/`exit`/`timed` for async flows; `mark` for milestones
- Do not use raw `console.log` in app code — use the logger
- Production level is `info` — use `debug` for verbose tracing only
- Override via `VISIONFORGE_LOG_LEVEL=debug` env var
- Log file: `Documents/VisionForge/Logs/logfile.txt` (1 MB rotation, delete-and-recreate)
- Include `renderer-logger.js` in any new renderer HTML page before feature scripts

---

### Windows Build & Release

**Purpose:** Generate icons, package NSIS installer, publish via GitHub Actions.

**Entry Points:**
- `npm run build:win`
- `.github/workflows/build-windows.yml`

**Primary Files:**
- `package.json` — `build` config
- `scripts/generate-windows-icon.js`
- `scripts/patch-electron-icon.js`
- `.github/workflows/build-windows.yml`

**Related Files:**
- `build/icon.ico`, `build/icon.png`
- `src/renderer/images/logo/VisionForge.png`

**Dependencies:**
- `electron-builder`, `sharp`, `png-to-ico`, `rcedit`

**Workflow:**
`generate:icon` → `build:win` (electron-builder NSIS x64) → CI uploads `dist/*.exe` to GitHub Release

---

### Middleware Layer

**Purpose:** Main-process business logic (singleton modules). IPC handlers stay thin.

**Primary Files:**
- `src/main/middleware/project-service.js` — create/load/update/close `.VFSln` session, folder/file pickers, image listing, `classes.txt` label import, append-only `assets` sync, Delete Asset (unlink image + sidecars + VFSln row)
- `src/main/middleware/detection-import-service.js` — YOLO txt / Pascal VOC xml sidecar parse into empty `assets[].detections`
- `src/main/middleware/image-service.js` — rotate current image 90° CW and overwrite the file
- `src/main/services/image-protocol.js` — privileged `vfimg:` protocol; only serves files under the allowed images folder

---

### Process Image Screen

**Purpose:** In-window view to preview the current canvas image, run a YOLO ONNX detector, and list preview-only boxes. Does not write VFSln `assets`.

**Primary Files:**
- `src/renderer/index.html` — `#tool-process-image`, `#process-image-screen`
- `src/renderer/scripts/process-image-screen.js`
- `src/renderer/scripts/workspace-panels.js`
- `src/renderer/scripts/workspace-canvas.js`
- `src/renderer/styles/app.css`

**Related Files:**
- `src/main/middleware/onnx-detect-service.js`
- `src/main/middleware/project-service.js` — `selectOpenFile`
- `src/main/services/configuration-store.js`
- `src/preload/index.js`
- `src/shared/ipc/channels.js`
- `src/shared/enums/ai-model-types.js`

**Workflow:**
Image rail button (visible only with a project + canvas preview) → hide canvas/inspector → show `#process-image-screen` with the same `vfimg:` snapshot (fit-to-screen in the left pane). Process reads `onnxModelPath` / `onnxModelType` / `onnxConfidence` from the open `.VFSln`. Missing path or a type other than `object-detection` / `oriented-object-detection` shows a status error. Otherwise `runOnnxDetect` in main (`onnxruntime-node`, letterbox, YOLO AABB or OBB decode, NMS, project confidence) uses VFSln `labels` (unknown ids as `class_N`) → SVG boxes (or rotated polygons for OBB) on the preview + Detections tab (id, color, name, score). Preview only (not VFSln). Back / Escape restore the workspace. File → Goto Startup page closes this screen first.

---

## Workflow Registry

### Create Project

**Trigger:** Start page → Create new project

**Flow:**
Modal → name + location + custom annotation-type dropdown + mode radios → Next → `createProject` validates `{ type, mode }` via `isSupportedAnnotation` → write VFSln (`annotationType`, `annotationMode`, `assets: []`) → history → workspace. Reject `invalid-annotation` if the pair is missing, unknown, or coming-soon. `object-detection-bbox` and `oriented-object-detection` are supported; all other catalog types render as disabled Coming soon options.

**Files:**
- `src/renderer/scripts/create-project-dialog.js`
- `src/shared/enums/annotation-types.js`
- `src/main/middleware/project-service.js`
- `src/preload/index.js`

---

### Open Project Workspace

**Trigger:** Create succeeds, Open existing project, Recent row click, or `visionforge:open-solution` (double-click / second instance)

**Flow:**
Renderer `showWorkspace(filePath)` → show **Loading project** overlay → `loadProject` reads VFSln (import `classes.txt` into `labels` if empty: vfsln dir then `imagesFolder`; append missing image names to `assets`; import empty detections from txt/xml sidecars) → hide start page / show `#workspace-canvas` → Cursor tool selected → Assets tab selected → Labels tab populated → keep `project.assets` in renderer → if `imagesFolder` set, `listImageFolder` → playback slider max = count - 1, Assets list populated, current image fit-to-screen, Detections list + canvas boxes for that file → hide overlay

**Files:**
- `src/renderer/scripts/workspace-canvas.js`
- `src/renderer/scripts/start-page.js`
- `src/renderer/scripts/create-project-dialog.js`
- `src/main/middleware/project-service.js`

---

### Goto Startup page

**Trigger:** File → Goto Startup page (project must be open)

**Flow:**
`closeWorkspace` → close Process Image and Import From Video screens (no restore) → stop playback, clear assets/preview/labels, reset tool to Cursor, hide canvas / show `#start-page`, breadcrumb Welcome → `closeProject` clears `vfimg:` allowed dir → refresh recents. Does not delete the `.VFSln` or history.

**Files:**
- `src/renderer/scripts/workspace-canvas.js`
- `src/renderer/scripts/process-image-screen.js`
- `src/renderer/index.html` — `#btn-goto-startup`
- `src/main/middleware/project-service.js`
- `src/preload/index.js`

---

### Import Labels from classes.txt

**Trigger:** `loadProject` when VFSln `labels` is missing or empty; also `updateProject({ imagesFolder })` when labels are still empty

**Flow:**
If `labels` empty → try `{vfsln-dir}/classes.txt`, then `{imagesFolder}/classes.txt` (skip duplicate dir) → first non-empty file wins → write `labels: [{ id, name }, …]` starting at id 0. Do not merge files or overwrite existing labels. Renderer fills the Labels tab (`showWorkspace` / after Select Image Folder).

**Files:**
- `src/main/middleware/project-service.js`
- `src/renderer/scripts/workspace-canvas.js`

---

### Add Label

**Trigger:** Labels tab → Add (project must be open)

**Flow:**
Add → inline composer (name + check / cancel) → Enter or check → `updateProject({ labels })` appends `{ id: max+1, name }` to VFSln only → refresh list. Does not write `classes.txt`. Opening Add cancels an in-progress row rename.

**Files:**
- `src/renderer/scripts/workspace-canvas.js`
- `src/renderer/index.html` — `#panel-labels`

---

### Rename Label

**Trigger:** Labels tab → click the already selected row (id/name, not the trash)

**Flow:**
Each row shows the id, then a circle in the same golden-angle HSL color as that `id`’s canvas boxes, then the name. First click on a row selects it (highlight; used as the class for new Box-tool draws). If a canvas box is selected, that click also writes the box’s `labelid` and redraws. Click the already selected row to rename: inline text field + check. Enter or check → trim name (ignore empty) → `updateProject({ labels })` with the same `id` → refresh list. Escape, click outside, or starting another row/Add cancels without saving. VFSln only; does not write `classes.txt`.

**Files:**
- `src/renderer/scripts/workspace-canvas.js`
- `src/renderer/index.html` — `#panel-labels`
- `src/renderer/styles/app.css`

---

### Delete Label

**Trigger:** Labels tab → hover row → trash icon

**Flow:**
Trash `stopPropagation` (does not enter rename) → `#delete-label-overlay` confirm (`Delete "{name}"? This cannot be undone.`) → Cancel / Escape / overlay click closes with no change → Delete filters that `id` out of `labels` via `updateProject` → refresh list. Remaining ids are not renumbered. VFSln only; does not write `classes.txt`. No annotation cascade.

**Files:**
- `src/renderer/scripts/workspace-canvas.js`
- `src/renderer/index.html` — `#delete-label-overlay`
- `src/renderer/styles/app.css`

---

### Drop images onto workspace

**Trigger:** Drag image files from Explorer (or another folder) over the main workspace / canvas while a project is open

**Flow:**
`dragenter`/`dragover` with `Files` → show `#workspace-drop-overlay` (“Drop images here”) on `.screen-section--main`. Ignore start page, Settings, Process Image, and Import From Video. Drop → resolve paths via `webUtils.getPathForFile` → filter to `png/jpg/jpeg/webp/bmp/gif/tif/tiff` → `importWorkspaceImages` (same path as File → Import images). No `imagesFolder` alerts “Select an Image Folder first.” Otherwise `importDroppedImages` copies into `imagesFolder` (skip same-folder / existing basename, never overwrite) → `syncAssetsFromFolder` appends `{ name, width: 0, height: 0, detections: [], addedAt }` and backfills any stored row that still has no added time → optional empty-sidecar import → renderer refreshes playback + Assets sorted by `addedAt` (oldest first; equal times by name). Copied names stay teal (`is-new`) until the frame changes away from that file. A later import adds to that set, so earlier unvisited names stay teal. The canvas then opens the first image of this batch. Loading overlay runs during copy/sync.

**Files:**
- `src/renderer/scripts/workspace-drop.js`
- `src/renderer/scripts/workspace-canvas.js` — `refreshWorkspaceImages`
- `src/renderer/index.html` — `#workspace-drop-overlay`
- `src/main/middleware/project-service.js` — `importDroppedImages`
- `src/preload/index.js` — `getPathForFile`, `importDroppedImages`

---

### Import images

**Trigger:** File → Import images (enabled only while a project is open)

**Flow:**
Close the File menu → if `imagesFolder` is empty, alert “Select an Image Folder first.” → native multi-select dialog titled **Import images** (`png/jpg/jpeg/webp/bmp/gif/tif/tiff`; `selectOpenFile` with `multiple: true` returns `filePaths`; single-file callers still get `filePath`) → cancel does nothing → `importWorkspaceImages` (same copy, teal names, added-time order, and jump to the first new image as a drop).

**Files:**
- `src/renderer/index.html` — `#btn-import-images`
- `src/renderer/scripts/workspace-canvas.js` — `importWorkspaceImages`
- `src/main/middleware/project-service.js` — `selectOpenFile`, `importDroppedImages`

---

### Paste clipboard images

**Trigger:** Ctrl+V while a project is open and canvas shortcuts are allowed (not typing, not a dialog, not Settings, Process Image, or Import From Video)

**Flow:**
Same guards as other canvas shortcuts. Text paste in search and label rename is unchanged. The paste event resolves copied files with `getPathForFile` (same filter as a drop) and calls `importWorkspaceImages`. If that list is empty, main reads the clipboard: `CF_HDROP`, else `text/uri-list`, else the Windows file-drop list, else `FileNameW`. Image paths go through `importDroppedImages` (skip same-folder / existing basename, never overwrite). A file list with no images alerts “Paste image files only.” and does not paste a box. A file list wins over a bitmap thumbnail. A screenshot or snip (`clipboard.readImage`, no file list) is written into `imagesFolder` as `clipboard-YYYYMMDD-HHmmss.png` (`-2`, `-3`, … if that name exists), then the same folder sync as a drop. No `imagesFolder` alerts “Select an Image Folder first.” Otherwise the copied names stay teal and the canvas opens the first new image. A copied box is pasted when the system clipboard is unchanged since that copy. A screenshot or copied image files taken after the copy are imported instead. Image import also runs when no box is copied. Edit → Paste stays box-only.

**Files:**
- `src/renderer/scripts/workspace-canvas.js` — Ctrl+V
- `src/main/helpers/clipboard-files.js` — `CF_HDROP` parse
- `src/main/middleware/project-service.js` — `importClipboardImages`
- `src/preload/index.js` — `importClipboardImages`
- `src/renderer/scripts/shortcuts-dialog.js` — Ctrl+V row
- `src/renderer/index.html` — Edit menu hint

---

### Import From Video

**Trigger:** File → Import from video (enabled only while a project is open)

**Flow:**
Close the File menu → `openImportFromVideoScreen` stops playback, hides the canvas, inspector, and resize handle, and shows `#import-from-video-screen`. Right panel: video path plus browse (`selectOpenFile`, extensions `mp4` / `m4v` / `webm`; default folder is `lastVideoBrowseDir` from `configuration.vfson`, or `Documents/VisionForge` until a video has been chosen; a missing folder falls back to `Documents/VisionForge`), **Frame jump** (integer, minimum 1, default 1; `1` keeps every frame, `5` keeps 1, 6, 11, …), **Apply object detections** (`#import-video-detect`, enabled only when the open project has `onnxModelPath` and a detection type; otherwise disabled and unchecked), **Process**, and **Import (N)** (hidden until one or more frames are selected; N is the current selection count). The checkbox is re-checked when the screen opens, when Settings saves the model, and just before Process. Choosing a file disables the right-panel controls and probes with `visionforge:probe-video` (`ffmpeg -i`, no decode): duration, size, fps, and total frames (`round(duration * fps)`). Those lines show under the path. If the probe cannot read a frame count, status is **Could not read this video.** and **Process** stays disabled. Frame jump max is `max(1, floor(totalFrames / 2))`. Ctrl+wheel on the left pane changes thumbnail size from 80px to 360px in steps of 24. Thumbnails use `object-fit: contain`. When detections exist, an amber SVG sits on the fitted image rectangle (not the letterbox). Boxes use normalized `xc`, `yc`, `w`, `h` when the model provides them, and pixel `xmin`, `ymin`, `xmax`, `ymax` for object detection. Each thumbnail redraws its overlay after the JPEG loads. After each wheel step the overlays are measured again so the boxes stay on the same objects. Path and jump stay in memory for the session and are not written to the `.VFSln`. Process calls `visionforge:extract-video-frames`. Main runs `ffmpeg-static` (`select=not(mod(n,N))`, JPEG) into `temp/VisionForge/video-frames` and allows that folder on `vfimg` without replacing the project images folder. Frames fill the left grid as `{unix milliseconds}.jpg`. Several frames saved in the same millisecond use `-2`, `-3`, and so on. Import copies that filename into the image folder. If **Apply object detections** is checked, Process then runs `runOnnxDetect` on each JPEG one at a time (status **Detecting N of M…**) and stores that frame’s boxes. A model that cannot load stops detection and leaves the extracted frames in the grid. A frame with no boxes keeps an empty overlay. While Process is running the button label is **Cancel** (probe still leaves it disabled). Cancel kills the ffmpeg child, or stops the detection loop after the image already in flight finishes. Frames and boxes already produced stay in the grid and the status is **Canceled.** Click a thumbnail to toggle it. Import calls `importWorkspaceImages` with the selected files. On success it clears the video path, probe info, frame jump, grid, and status, then closes this screen and restores the workspace on the first new image. A failed copy or a failed detection save stays on this screen. If the checkbox is still on, newly copied frames that have detections are written onto the matching `assets[]` rows through `applyImportedAssetDetections` (mapped with the project VOC / OBB mode). Names that were not copied are left unchanged. If the checkbox is off, Import copies images only. No image folder alerts “Select an Image Folder first.” Back or Escape restores the workspace and clears the extra `vfimg` folder. Goto Startup page and opening another project close it without restoring. Drag-and-drop is ignored while it is open. The next Process clears the current thumbnails first so Windows can unlock those JPEGs, then retries deleting `temp/VisionForge/video-frames`. If that folder is still locked, this run writes `video-frames-<timestamp>` instead and leaves the old folder for a later cleanup.

**Files:**
- `src/renderer/index.html` — `#import-from-video-screen`, `#btn-import-from-video`
- `src/renderer/scripts/import-from-video-screen.js`
- `src/renderer/scripts/workspace-canvas.js` — `importWorkspaceImages`, `applyImportedAssetDetections`
- `src/renderer/styles/app.css`
- `src/main/middleware/video-frame-service.js`
- `src/main/services/image-protocol.js` — extra allowed directory
- `package.json` — `ffmpeg-static`, `asarUnpack`

---

### Select Image Folder

**Trigger:** File → Select Image Folder, or Select Images tool

**Flow:**
Native directory dialog → **Loading project** overlay → `updateProject({ imagesFolder })` (if `labels` empty, import `classes.txt` from that folder; then append-only `assets` sync + empty-detection sidecar import) → `listImageFolder` → playback + Assets + Labels + Detections + stage preview/boxes update → hide overlay

**Files:**
- `src/renderer/scripts/workspace-canvas.js`
- `src/main/middleware/project-service.js`

---

### Export Annotations

**Trigger:** File → Export, or titlebar **Export** (left of Settings); project must be open

**Flow:**
`#export-overlay` → Location is prefilled with `imagesFolder` (browse still changes it) → annotation type is locked to VFSln `annotationType` → choose annotation mode (catalog radios for that type; labels show the file extension; does not write VFSln) → Export → progress bar (`visionforge:export-progress` current/total) while `exportAnnotations` writes into the dest folder by mode id → **Exported N files.** → auto-close after 1.5s. Failure hides the bar and keeps the dialog open. `yolo-bounding-box` and `center-based-normalized-bounding-boxes` → `{basename}.txt` lines `labelid xc yc w h` (6 decimals) plus `{dest}/classes.txt`. `yolo-obb` → `{basename}.txt` lines `labelid x1 y1 x2 y2 x3 y3 x4 y4` (normalized corners from `{ xc, yc, w, h, angle }`, 6 decimals) plus `{dest}/classes.txt`. `pascal-voc-bounding-box` → `{basename}.xml` (`folder`, `filename`, `path`, `size`, `object`/`bndbox` integers; no `classes.txt`). `coco-bounding-box` → one `{dest}/annotations.json` (`images`, `annotations` with pixel `bbox [x, y, w, h]`, `categories` from VFSln `labels`). Missing `width`/`height` probed with `sharp`. Overwrites existing dest files. Renderer does not use `fs`. Axis-aligned rectangle is no longer in the catalog.

**Files:**
- `src/renderer/index.html` — `#export-overlay`, `#btn-export`, `#btn-titlebar-export`
- `src/renderer/scripts/export-dialog.js`
- `src/main/middleware/export-service.js`
- `src/preload/index.js`

---

### Sync Assets from Image Folder

**Trigger:** `loadProject` when `imagesFolder` is set; also `updateProject({ imagesFolder })`

**Flow:**
List image names in `imagesFolder` (same extensions as `listImageFolder`). Existing `assets[].name` kept (including detections and size). Names not in `assets` appended as `{ name, width: 0, height: 0, detections: [] }`. Write only if the array grew or `assets` was missing. Never delete stale rows (explicit **Delete Asset** is the only removal). Do not probe image dimensions at sync time. Playback still uses `listImageFolder`.

**Files:**
- `src/main/middleware/project-service.js`

---

### Delete Asset

**Trigger:** Assets tab → right-click an image row → Delete → confirm

**Flow:**
`#asset-context-menu` (Delete) → `#delete-asset-overlay` (`Delete "{name}"? This will remove the image and its detection file. This cannot be undone.`) → Cancel / Escape / overlay click / X closes with no change → `visionforge:delete-asset` → unlink `{imagesFolder}/{name}` (abort and keep VFSln if unlink fails; missing file is OK) → best-effort unlink `{basename}.txt` and `{basename}.xml` in `imagesFolder` and `imagesFolder/labels` → filter that `{ name }` out of VFSln `assets` (`skipPostHooks`) → return updated project + folder file list → renderer refreshes Assets / playback / preview / Detections. If the deleted file was current, stay on the same index (now the next file) or clamp to the last remaining frame. Empty folder → empty stage.

**Files:**
- `src/renderer/index.html` — `#asset-context-menu`, `#delete-asset-overlay`
- `src/renderer/scripts/workspace-canvas.js`
- `src/main/middleware/project-service.js` — `deleteAsset`
- `src/preload/index.js`
- `src/shared/ipc/channels.js`

---

### Import Detections from Sidecars

**Trigger:** After assets sync on every `loadProject` and after `imagesFolder` save

**Flow:**
Only assets whose `detections` is null, missing, or `[]`. Same-basename sidecar: `imagesFolder` first, then `imagesFolder/labels`. Prefer `.txt` when `annotationMode` contains `yolo`; prefer `.xml` when it contains `voc`/`pascal`; otherwise first existing. YOLO line `class_id xc yc w h` → `{ labelid, value: { xc, yc, w, h } }`. VOC `<object><name>` mapped case-insensitively to VFSln `labels` → `{ labelid, value: { xmin, ymin, xmax, ymax } }`. Skip malformed lines/objects and unknown class names. Non-empty `detections` never overwritten. One write of `assets` if any row changed.

**Files:**
- `src/main/middleware/detection-import-service.js`
- `src/main/middleware/project-service.js`

---

### Loading Project Overlay

**Trigger:** `showWorkspace` (Create / Open / Recent); after Select Image Folder picker returns a folder

**Flow:**
Show `#loading-project-overlay` (spinner + “Loading project”; not dismissible) and wait one paint → blocking `loadProject` or `updateProject({ imagesFolder })` + `listImageFolder` → hide overlay in `finally` (success or failure). Cancelled folder picker never shows it.

**Files:**
- `src/renderer/index.html` — `#loading-project-overlay`
- `src/renderer/scripts/workspace-canvas.js`
- `src/renderer/styles/app.css`

---

### Detections Tab and Canvas Boxes

**Trigger:** After project assets are in renderer state; `setFrame` (playback, Assets click, A/D, Left/Right)

**Flow:**
Match current `files[frameIndex].name` to `assets[].name` → list that row’s `detections` in `#panel-detections` (label name from `labels` by `labelid`; circle uses the same `labelid` color as the canvas box) → draw SVG rects on `#detection-overlay` in image pixel space. YOLO `{ xc, yc, w, h }` normalized → pixel box; VOC `{ xmin, ymin, xmax, ymax }` already pixels. Image and overlay live in `#workspace-view` and share one zoom/pan transform. Stroke 2.2px, unchanged on hover; color from `labelid` via golden-angle HSL (not a fixed palette). Cursor tool: hover shows small corner squares (nw/ne/sw/se); click a box (or its Detections-tab row) selects it (`is-selected` keeps the corners visible, Labels tab highlights that `labelid`); Delete / Backspace or the row trash removes that detection only (no confirm; skip while drawing or resizing); drag body to move, drag a corner to resize; pointer-up snaps corners to whole pixels then writes YOLO `xc/yc/w/h` as `((x1+x2)/2)/imageSize` and `(x2-x1)/imageSize` (clamped 0–1, 6 decimal places) or integer VOC `value` via `updateProject({ assets })`. On image load (and on that persist), write `width`/`height` for that row if missing or different — skip the write when size is already correct. Frame change clears the selected box and keeps the current zoom/pan (`setFrame` only resets the view when `resetView` is set, i.e. a new folder/project load). When the inspector is on the Assets tab, `setFrame` also scrolls the current `.assets-list__item` into view (`block: nearest`). No auto-scroll on Labels or Detections.

**Files:**
- `src/renderer/index.html` — `#panel-detections`, `#workspace-view`, `#detection-overlay`
- `src/renderer/scripts/workspace-canvas.js`
- `src/renderer/styles/app.css`

---

### Box Tool Draw and Crosshair

**Trigger:** Left rail Box tool selected; image previewed

**Flow:**
**W** toggles the left-rail Cursor and the draw tool (Box or Hexagon / `obb`). Selecting Box opens the Labels tab and selects the first label if none is selected. A click-drag on the image (clamped to image pixels) creates a detection with the selected `labelid`. YOLO vs VOC follows `annotationMode`. After a successful create, switch to Cursor. Existing boxes ignore pointer while Box is active; a press that hits a box still selects it (label + corner handles). A drag too small (`BOX_MIN_SIZE`) or with no labels is discarded. From pointerdown until release, stage overlay `#box-draft` shows a meshed creation box (two-way hatch, origin, diagonal) in screen pixels — image rect mapped via image/stage `getBoundingClientRect()`, toggled with `is-active` (never `[hidden]`). The draft is not in `detections` yet; persist happens on release only. `#box-guides` on `#workspace-stage` draws thin black H/V lines through the cursor tip across the full canvas (Box tool only; hidden when the pointer leaves the stage). Leaving the stage does not hide `#box-draft` while a draw is active. With a box selected, clicking a different Labels row writes that detection’s `labelid` (same `value`); no selected box only changes the class for the next draw.

**Files:**
- `src/renderer/index.html` — `#box-draft`, `#box-guides`
- `src/renderer/scripts/workspace-canvas.js`
- `src/renderer/styles/app.css`

---

### Zoom Pan Rotate

**Trigger:** `#view-toolbar` (visible only while an image is previewed), mouse wheel on stage, middle-button drag

**Flow:**
Toolbar appears at top-left of `#workspace-stage` when a frame image is shown. Zoom in/out and Fit to Screen are one-shot (never stay selected); Fit resets `zoom=1` and pan. Changing frames keeps the current zoom and pan (playback, Assets click, A/D, slider). A new folder or project load still fits to screen. Middle-button drag pans the image (any tool). Ctrl+wheel on the stage `zoomBy` toward the pointer (any tool). Shift+wheel on a selected box scales it 3% from the top-left corner (80ms cooldown, written after 200ms); otherwise Shift+wheel does nothing; A / ArrowLeft and D / ArrowRight step frames (any tool; ignored while typing or when a dialog/input is focused); **W** toggles Cursor / the draw tool (same guards); on an OBB project with a selected box, Alt+wheel rotates from 0.2° per notch, doubling to 1° while spinning (resets after 180ms or a direction change; writes after 200ms); otherwise plain wheel does not change the frame.  If the inspector is on Assets, that `setFrame` scrolls the current filename into view (`block: nearest`). Rotate → `rotateImage` (sharp 90° CW overwrite) → reload `vfimg` src with cache-bust → re-fit. `#workspace-view` wraps the image and `#detection-overlay` so boxes stay aligned. `showWorkspace` selects the Cursor tool.

**Files:**
- `src/renderer/scripts/workspace-canvas.js`
- `src/renderer/index.html` — `#view-toolbar`
- `src/main/middleware/image-service.js`
- `src/main/services/image-protocol.js`

---

### Open Process Image Screen

**Trigger:** Left-rail Image command (`#tool-process-image`); project open and a canvas image is previewed

**Flow:**
Stop playback → snapshot current frame `vfimg:` src → hide `#workspace-canvas` / inspector / resize handle → show `#process-image-screen` (left preview fit-to-screen + overlay, right Setup / Detections tabs). Process reads the open solution `onnxModelPath`, `onnxModelType`, and `onnxConfidence`. Missing path or unsupported type → status error. Otherwise `visionforge:run-onnx-detect` with VFSln `labels` (`getWorkspaceLabels`), `modelType`, and project confidence draws preview boxes (AABB rects or OBB polygons) and switches to Detections (id, circle, name, score; unknown class as `class_N`). Back or Escape restores canvas + inspector. Canvas shortcuts (W / A / D / Delete) are ignored while this screen is open. Not written to VFSln.

**Files:**
- `src/renderer/scripts/process-image-screen.js`
- `src/renderer/scripts/workspace-panels.js`
- `src/renderer/scripts/workspace-canvas.js`
- `src/renderer/index.html` — `#process-image-screen`, `#tool-process-image`
- `src/main/middleware/project-service.js`
- `src/main/middleware/onnx-detect-service.js`
- `src/main/services/configuration-store.js`
- `src/preload/index.js`
- `src/shared/enums/ai-model-types.js`

---

### Open Settings

**Trigger:** Titlebar gear (`#btn-settings`); available on start page and workspace

**Flow:**
Open `#settings-overlay` (left section list, right pane). **AI Model** (ONNX path, type dropdown, confidence) loads from the open `.VFSln`. Browse `.onnx` via `selectOpenFile` (not saved until Apply). Model type shows Object Detection and Oriented Object Detection as selectable; Image Classification and Instance Segmentation are disabled with a **Coming soon** badge. On the start page all three fields are disabled with “Open a project to set the AI model.” Apply writes `onnxModelPath` / `onnxModelType` / `onnxConfidence` to that `.VFSln` only. Cancel / Escape / X discard unsaved edits (Escape first closes the type dropdown if it is open).

**Files:**
- `src/renderer/scripts/settings-dialog.js`
- `src/renderer/index.html` — `#settings-overlay`, `#btn-settings`
- `src/main/services/configuration-store.js`
- `src/shared/enums/ai-model-types.js`
- `src/preload/index.js`

---

### Auto detect (magic wand)

**Trigger:** Left-rail `#tool-magic`; project open and a canvas image is previewed. The button stays disabled until `onnxModelPath` is set and the type is `object-detection` or `oriented-object-detection`. That state refreshes when the workspace opens, when the wand becomes visible, and when Settings saves the model. A disabled button does not run detection and does not open the right-click menu.

**Flow:**
If Process Image screen is open, ignore. Read the open solution’s `onnxModelPath` / `onnxModelType` / `onnxConfidence`. No path → alert “Select an AI model in Settings first.” Type other than `object-detection` / `oriented-object-detection` → alert “This model type is not supported yet.” Else `runOnnxDetect` on the current image with VFSln labels, `modelType`, and project `onnxConfidence` → map OBB `{ xc, yc, w, h, angle }` or AABB pixel boxes to YOLO/VOC via `applyWorkspaceDetections` → snapshot that asset’s current `detections` in renderer memory → **replace** that asset’s `detections` → `updateProject` → redraw canvas boxes and Detections tab → show **Revert** on `#view-toolbar` (top-left, after Rotate). Revert writes the snapshot back and hides itself. Changing the image (`setFrame` when the filename changes) hides Revert and **keeps** the new VFSln detections. Snapshot is not stored in the VFSln. `setBusy` does not re-enable the wand while the model is missing.

**Files:**
- `src/renderer/scripts/magic-detect.js`
- `src/renderer/scripts/workspace-canvas.js` — `applyWorkspaceDetections`
- `src/renderer/scripts/workspace-panels.js`
- `src/main/middleware/onnx-detect-service.js`
- `src/main/services/configuration-store.js`

---

### App Startup

**Trigger:** `npm start` or packaged app launch

**Flow:**
`scripts/start-electron.js` (forwards extra argv) → `src/main/index.js` → `requestSingleInstanceLock` → `app.whenReady` → `bootstrap()` → register splash IPC → create/show splash → lazy-load `register.js` + `main-window.js` → create main window (hidden) → wait `did-finish-load` → close splash → maximize/show main → push `visionforge:open-solution` when argv has a `.VFSln`

**Files:**
- `scripts/start-electron.js`
- `src/main/index.js`
- `src/main/helpers/solution-argv.js`
- `src/main/ipc/register-splash-handlers.js`
- `src/main/ipc/register.js`
- `src/main/windows/splash-window.js`
- `src/main/windows/main-window.js`

---

### Splash Status Updates

**Trigger:** Main process `sendSplashStatus()` during bootstrap

**Flow:**
`index.js` `sendSplashStatus` → `webContents.send(SPLASH_STATUS)` → splash preload `onSplashStatus` → `splash.js` updates `#splash-status-text` + spinner

**Files:**
- `src/main/index.js`
- `src/shared/ipc/channels.js`
- `src/preload/splash-preload.js`
- `src/renderer/scripts/splash.js`

---

### Window Control (Minimize / Maximize / Close)

**Trigger:** User clicks window control buttons or double-clicks chrome header

**Flow:**
`window-controls.js` → `window.visionforge.*Window()` → preload invoke → `register.js` → `BrowserWindow.fromWebContents` → window API

**Files:**
- `src/renderer/scripts/window-controls.js`
- `src/preload/index.js`
- `src/main/ipc/register.js`

---

### Icon Generation

**Trigger:** `npm run generate:icon` or `prebuild:win`

**Flow:**
`generate-windows-icon.js` → read `VisionForge.png` → sharp resize → `png-to-ico` → write `build/icon.ico` + `build/icon.png`

**Files:**
- `scripts/generate-windows-icon.js`
- `src/renderer/images/logo/VisionForge.png`
- `build/icon.ico`, `build/icon.png`

---

### Dev Electron Icon Patch

**Trigger:** `postinstall` after `npm install` (Windows only)

**Flow:**
`patch-electron-icon.js` → `rcedit` patches `node_modules/electron/dist/electron.exe` with `build/icon.ico`

**Files:**
- `scripts/patch-electron-icon.js`
- `build/icon.ico`

---

### CI Windows Release

**Trigger:** Manual `workflow_dispatch` in GitHub Actions with tag input

**Flow:**
checkout → Node 20 → `npm ci` → `npm run build:win` → upload `dist/*.exe` to GitHub Release

**Files:**
- `.github/workflows/build-windows.yml`
- `package.json`

---

## File Responsibility Map

| Responsibility | File(s) |
|----------------|---------|
| App entry & bootstrap | `src/main/index.js` |
| Main window creation | `src/main/windows/main-window.js` |
| Splash window creation | `src/main/windows/splash-window.js` |
| Main IPC handlers | `src/main/ipc/register.js` |
| Splash IPC handlers | `src/main/ipc/register-splash-handlers.js` |
| App metadata builder | `src/main/ipc/app-info.js` |
| IPC channel constants | `src/shared/ipc/channels.js` |
| Main preload bridge | `src/preload/index.js` |
| Splash preload bridge | `src/preload/splash-preload.js` |
| Logging service | `src/main/services/visionforge-logger.js` |
| Log file store | `src/main/services/log-file-store.js` |
| Solution history store | `src/main/services/history-solutions-store.js` |
| App configuration store | `src/main/services/configuration-store.js` |
| Renderer logger | `src/renderer/scripts/renderer-logger.js` |
| App icon resolver | `src/main/helpers/app-icon.js` |
| `.VFSln` argv parser | `src/main/helpers/solution-argv.js` |
| Clipboard file list | `src/main/helpers/clipboard-files.js` |
| License registration | `src/main/services/license-service.js` |
| Release update UI | `src/renderer/scripts/release-update-panel.js` |
| Workspace canvas / playback | `src/renderer/scripts/workspace-canvas.js` |
| Workspace image drop | `src/renderer/scripts/workspace-drop.js` |
| Import From Video screen | `src/renderer/scripts/import-from-video-screen.js` |
| Video frame extract | `src/main/middleware/video-frame-service.js` |
| Process Image screen | `src/renderer/scripts/process-image-screen.js` |
| Settings dialog | `src/renderer/scripts/settings-dialog.js` |
| Auto detect (magic) | `src/renderer/scripts/magic-detect.js` |
| AI model type catalog | `src/shared/enums/ai-model-types.js` |
| ONNX detect | `src/main/middleware/onnx-detect-service.js` |
| Export annotations | `src/renderer/scripts/export-dialog.js`, `src/main/middleware/export-service.js` |
| Workspace panels | `src/renderer/scripts/workspace-panels.js` |
| Image protocol (`vfimg:`) | `src/main/services/image-protocol.js` |
| Image rotate service | `src/main/middleware/image-service.js` |
| Start page | `src/renderer/scripts/start-page.js` |
| Create project dialog | `src/renderer/scripts/create-project-dialog.js` |
| Annotation type/mode catalog | `src/shared/enums/annotation-types.js` |
| Project solution service | `src/main/middleware/project-service.js` |
| Detection import service | `src/main/middleware/detection-import-service.js` |
| Main UI shell | `src/renderer/index.html` |
| Splash UI | `src/renderer/splash.html` |
| Window controls UI logic | `src/renderer/scripts/window-controls.js` |
| Splash UI logic | `src/renderer/scripts/splash.js` |
| Main styles | `src/renderer/styles/app.css` |
| Splash styles | `src/renderer/styles/splash.css` |
| App logo asset | `src/renderer/images/logo/VisionForge.png` |
| Dev launcher | `scripts/start-electron.js` |
| Icon pipeline | `scripts/generate-windows-icon.js`, `scripts/patch-electron-icon.js` |
| Build config | `package.json` (`build` block) |
| CI release | `.github/workflows/build-windows.yml` |
| Debug config | `.vscode/launch.json` |
| Future business logic | `src/main/middleware/` (project-service.js exists) |
| Future enums/DTOs | `src/shared/enums/` (`annotation-types.js` exists) |
| Undo / redo stacks | `src/renderer/scripts/workspace-history.js` |
| App menus | `src/renderer/scripts/app-menus.js` |
| Shortcuts / About dialogs | `src/renderer/scripts/shortcuts-dialog.js`, `src/renderer/scripts/about-dialog.js` |
| UI motion helper | `src/renderer/scripts/ui-motion.js` |
| Detection value mapping | `src/shared/detection-mapping.js` |
| Bundled icons | `scripts/copy-vendor.js` → `src/renderer/vendor/fontawesome/` |
| Test placeholders | `tests/main/`, `tests/unit/` |

---

## Data Flow Map

### Renderer → Main (invoke/handle)

```
Renderer JS
  → window.visionforge.method()
  → preload contextBridge
  → ipcRenderer.invoke("visionforge:*")
  → ipcMain.handle() in register.js | register-splash-handlers.js
  → Electron API | app-info.js | visionforge-logger.js
  → return value to renderer
```

### Main → Renderer (push)

```
Main process (index.js)
  → webContents.send("visionforge:splash-status" | "visionforge:open-solution", payload)
  → splash preload ipcRenderer.on | main preload onOpenSolution
  → splash.js callback | start-page.js → showWorkspace
  → DOM update
```

### Planned future flow (not implemented)

```
Renderer
  → window.visionforge.*
  → register.js (thin handler)
  → middleware/*.js (business logic)
  → services/*.js (file I/O, HTTP)
  → Documents/VisionForge/ (local files)
```

---

## Integration Registry

### electron-log

| Field | Value |
|-------|-------|
| Purpose | Structured logging (main + renderer relay) |
| Files | `src/main/services/visionforge-logger.js`, `src/main/services/log-file-store.js`, `src/renderer/scripts/renderer-logger.js` |
| Auth | N/A (local npm package) |
| Entry | `require("electron-log")` in logger service |
| Log file | `Documents/VisionForge/Logs/logfile.txt` (1 MB rotation) |

### Font Awesome CDN

| Field | Value |
|-------|-------|
| Purpose | Window and tool icons in splash and main UI |
| Files | `src/renderer/vendor/fontawesome/` (copied by `scripts/copy-vendor.js` from `@fortawesome/fontawesome-free`) |
| Auth | None (npm package, bundled) |
| Entry | `<link>` to `vendor/fontawesome/css/all.min.css` |

### sharp

| Field | Value |
|-------|-------|
| Purpose | Runtime 90° image rotate (overwrite) and build-time icon generation |
| Files | `src/main/middleware/image-service.js`, `scripts/generate-windows-icon.js` |
| Auth | N/A (npm dependency) |
| Entry | `require("sharp")`; packaged via `asarUnpack` for `sharp` / `@img` |

### rcedit

| Field | Value |
|-------|-------|
| Purpose | Patch dev `electron.exe` icon on Windows postinstall |
| Files | `scripts/patch-electron-icon.js` |
| Auth | N/A (dev dependency) |
| Entry | `postinstall` script |

### electron-builder

| Field | Value |
|-------|-------|
| Purpose | Windows NSIS installer packaging |
| Files | `package.json` build block |
| Auth | N/A |
| Entry | `npm run build:win` |

### GitHub Actions + softprops/action-gh-release

| Field | Value |
|-------|-------|
| Purpose | Manual Windows build and release upload |
| Files | `.github/workflows/build-windows.yml` |
| Auth | `GITHUB_TOKEN` (Actions default) |
| Entry | `workflow_dispatch` with tag input |

### shell.openExternal (Electron)

| Field | Value |
|-------|-------|
| Purpose | Open HTTPS URLs in default browser |
| Files | `src/main/ipc/register-splash-handlers.js` |
| Auth | N/A |
| Entry | `visionforge:open-external-url` IPC |

---

## Dependency Impact Map

### `src/shared/ipc/channels.js`

**Changing impacts:**
- `src/preload/index.js`
- `src/preload/splash-preload.js`
- `src/main/ipc/register.js`
- `src/main/ipc/register-splash-handlers.js`
- `src/main/index.js` (SPLASH_STATUS send)

### `src/preload/index.js`

**Changing impacts:**
- All main renderer scripts using `window.visionforge`
- `src/renderer/scripts/window-controls.js`
- `src/renderer/scripts/start-page.js`
- `src/renderer/scripts/create-project-dialog.js`
- `src/renderer/scripts/export-dialog.js`
- `src/renderer/scripts/workspace-canvas.js`
- `src/renderer/scripts/process-image-screen.js`
- `src/renderer/scripts/settings-dialog.js`
- `src/renderer/scripts/magic-detect.js`

### `src/preload/splash-preload.js`

**Changing impacts:**
- `src/renderer/scripts/splash.js`

### `src/main/index.js`

**Changing impacts:**
- App startup timing
- Splash → main transition
- `vfimg:` protocol registration
- All bootstrap-dependent behavior

### `src/main/ipc/register.js`

**Changing impacts:**
- Main window IPC capabilities
- `window-controls.js` behavior

### `src/main/ipc/register-splash-handlers.js`

**Changing impacts:**
- Splash screen IPC
- App quit from splash
- External URL opening

### `src/main/ipc/app-info.js`

**Changing impacts:**
- Splash version label
- Future about modal

### `src/shared/enums/annotation-types.js`

**Changing impacts:**
- Create-project type dropdown and mode radios
- `createProject` validation (`isSupportedAnnotation` for create; `isValidAnnotation` still used for load/export compatibility)
- `comingSoon: true` marks types other than `object-detection-bbox` and `oriented-object-detection` as not yet creatable; `isTypeAvailable` tests this flag

### `src/shared/enums/ai-model-types.js`

**Changing impacts:**
- Settings AI Model type dropdown
- Process Image / Auto detect / Import From Video `supportsDetection` gate (wand and **Apply object detections** stay disabled without a detection model)
- `comingSoon: true` marks `image-classification` and `instance-segmentation`; `isTypeAvailable` tests this flag
- `supportsDetection` is true for `object-detection` and `oriented-object-detection`
- `DEFAULT_CONFIDENCE` / `normalizeConfidence` clamp VFSln `onnxConfidence` to `0.01`–`0.99`

### `src/main/middleware/project-service.js`

**Changing impacts:**
- Create / open / load / update / close `.VFSln` session (`onnxModelPath`, `onnxModelType`, `onnxConfidence` on create/update)
- Image folder picker and listing
- Dropped-image copy into `imagesFolder` (`importDroppedImages`)
- Clipboard image paste into `imagesFolder` (`importClipboardImages`)
- Append-only `assets` sync
- Delete Asset (unlink image + sidecars + VFSln row)
- Start page and workspace canvas
- `vfimg:` allowed directory
- Generic open-file picker (`selectOpenFile`) used by Process Image ONNX path

### `src/main/services/configuration-store.js`

**Changing impacts:**
- `Documents/VisionForge/configuration.vfson`
- Leftover unused `onnxModelPath` / `onnxModelType` keys on older files
- `visionforge:get-configuration` / `visionforge:update-configuration` (Settings AI Model no longer writes these)

### `src/main/middleware/detection-import-service.js`

**Changing impacts:**
- Empty `assets[].detections` filled from YOLO txt / VOC xml sidecars
- VFSln write on load and after `imagesFolder` save

### `package.json` (build block)

**Changing impacts:**
- Installer name/output
- App ID, product name
- Packaged file inclusion
- `extraResources` copies `build/icon.png` → `icon.png` for packaged taskbar/window icon resolution
- `asarUnpack` for `sharp` / `@img` native binaries

### `scripts/generate-windows-icon.js` / logo asset

**Changing impacts:**
- `build/icon.ico`, `build/icon.png`
- App/window icons
- `patch-electron-icon.js` output

---

## Known Conventions

| Convention | Detail |
|------------|--------|
| Folder layout | `src/main/`, `src/preload/`, `src/renderer/`, `src/shared/` |
| File names | kebab-case (`visionforge-logger.js`, `register-splash-handlers.js`) |
| Class names | PascalCase (when classes are added) |
| IPC channels | `visionforge:<kebab-action>` |
| Preload global | `window.visionforge` |
| Middleware export | `module.exports = new XMiddleware()` (planned) |
| Renderer scripts | IIFE pattern: `(function () { ... })();` |
| Window preload | Separate preload per window (main vs splash) |
| CSS | Dark theme (`#0b0b0d` main, `#0f1419` splash); thin custom scrollbar (`::-webkit-scrollbar` + `scrollbar-color`, gold active thumb) on overflow panes |
| Storage path (planned) | `Documents/VisionForge/` |
| App artifact name | `VisionForgev{version}.exe` (for example `VisionForgev1.0.15.exe`; `{version}` is `package.json` `version`) |
| Node version (CI) | 20 |
| Module system | CommonJS (`require` / `module.exports`) |
| HTML loading | `win.loadFile()` — no dev server |
| Chrome drag region | `-webkit-app-region: drag` on header; `no-drag` on buttons |

---

## IPC Channel Reference

| Channel | Direction | Handler | Purpose |
|---------|-----------|---------|---------|
| `visionforge:ping` | invoke | `register.js` | Health check → `"pong"` |
| `visionforge:open-devtools` | invoke | `register.js` | Open detached DevTools |
| `visionforge:get-app-info` | invoke | `register-splash-handlers.js` | App metadata |
| `visionforge:open-external-url` | invoke | `register-splash-handlers.js` | Open HTTPS URL in browser |
| `visionforge:quit-app` | invoke | `register-splash-handlers.js` | `app.quit()` |
| `visionforge:splash-status` | push (main→renderer) | `index.js` send | Splash status text |
| `visionforge:splash-log` | send (renderer→main) | `register-splash-handlers.js` | Relay splash logs |
| `visionforge:window-minimize` | invoke | `register.js` | Minimize window |
| `visionforge:window-maximize` | invoke | `register.js` | Toggle maximize |
| `visionforge:window-close` | invoke | `register.js` | Close window |
| `visionforge:window-is-maximized` | invoke | `register.js` | Query maximize state |
| `visionforge:select-project-folder` | invoke | `register.js` | Native open-directory dialog |
| `visionforge:select-project-file` | invoke | `register.js` | Native open-file dialog (`.VFSln` filter) |
| `visionforge:get-solution-history` | invoke | `register.js` | Read `history-solutions.vfson` recents |
| `visionforge:remove-solution-history` | invoke | `register.js` | Remove one recents row from `history-solutions.vfson` |
| `visionforge:get-configuration` | invoke | `register.js` | Read `configuration.vfson` (create defaults if missing) |
| `visionforge:update-configuration` | invoke | `register.js` | Merge known keys into `configuration.vfson` |
| `visionforge:create-project` | invoke | `register.js` | Write `{Name}.VFSln` with `annotationType` / `annotationMode` / `assets: []` |
| `visionforge:select-images-folder` | invoke | `register.js` | Native open-directory dialog for images |
| `visionforge:list-image-folder` | invoke | `register.js` | List image files in a folder (non-recursive) |
| `visionforge:import-dropped-images` | invoke | `register.js` | Copy dropped image files into `imagesFolder` and append VFSln `assets` |
| `visionforge:import-clipboard-images` | invoke | `register.js` | Copy clipboard image files, or write a screenshot PNG, into `imagesFolder` and append VFSln `assets` |
| `visionforge:clipboard-fingerprint` | invoke | `register.js` | Hash the current clipboard image or file list so Ctrl+V can tell a new image from the one present when a box was copied |
| `visionforge:load-project` | invoke | `register.js` | Read `.VFSln`, sync `assets`, import empty detections, record history |
| `visionforge:open-solution` | push (main→renderer) | `index.js` send | Open a double-clicked `.VFSln` (`{ filePath }`) via `showWorkspace` |
| `visionforge:update-project` | invoke | `register.js` | Merge keys into `.VFSln` and write (`imagesFolder` also syncs assets + detections) |
| `visionforge:delete-asset` | invoke | `register.js` | Unlink image + sidecar txt/xml; remove VFSln `assets` row; return remaining folder files |
| `visionforge:rotate-image` | invoke | `register.js` | Rotate image 90° CW and overwrite file |
| `visionforge:close-project` | invoke | `register.js` | Clear `vfimg:` allowed dir (end open-project session) |
| `visionforge:export-annotations` | invoke | `register.js` | Write YOLO/center `.txt`, VOC `.xml`, or COCO `annotations.json` into a folder |
| `visionforge:export-progress` | push (main→renderer) | `register.js` send | Export sidecar progress `{ current, total }` |
| `visionforge:select-open-file` | invoke | `register.js` | Native open-file dialog (`title`, `filters`, `defaultPath`) |
| `visionforge:run-onnx-detect` | invoke | `register.js` | Run YOLO ONNX (AABB or OBB by `modelType`) on an image using VFSln `labels`; return preview detections |
| `visionforge:extract-video-frames` | invoke | `register.js` | Extract every Nth frame with ffmpeg into a temp folder, or clear the extra `vfimg` folder when the path is empty |
| `visionforge:probe-video` | invoke | `register.js` | Read duration, size, fps, and total frames from a video without decoding it |

---

## Maintenance Rules

### When to update this file

| Change type | Action |
|-------------|--------|
| New feature added | Add to Feature Registry + Workflow Registry + File Map |
| Feature removed | Remove from all sections |
| Workflow changed | Update Workflow Registry + Data Flow Map |
| IPC channel added/removed | Update IPC Reference + preload sync notes |
| File moved/renamed | Update File Responsibility Map + Feature entries |
| New integration | Add to Integration Registry |
| Architecture rule added | Update Architecture Rules |
| Middleware/service added | Update Feature Registry + Dependency Impact Map |
| Build/CI change | Update Project Summary + Integration Registry |
| Naming convention change | Update Known Conventions |

### What agents must never do

| Forbidden action | Instead |
|------------------|---------|
| `git add` / `git commit` | Edit files only; tell user what to commit |
| `git push` / `git tag` | User publishes manually |
| `gh release create` / GitHub release | User runs **Build Windows** workflow manually with tag input |
| Staging or committing on user's behalf | List changed files and stop |

---

## Current State Notes (as of v1.0.15, `BUILD_VERSION` 15)

- **Splash/bootstrap** — Flowter-parity: splash shows immediately, license prefetch overlaps heavy IPC load, Register during `"Checking for updates…"`, `LICENSE_UPDATE` before splash close (no 1s delay before the send). Version label is `Version {version} Build +{build}` (build zero-padded to two digits)
- **Updates:** `#btn-new-release` (top-right, gold glow) when local `BUILD_VERSION` 15 is less than server `buildVersion`. ForceUpdate locks the start page behind a non-dismissible download modal (`z-index` 1000)
- **Minimize** uses `win.minimize()` so the app stays on the Windows taskbar (no system tray)
- **Main window** maximizes after splash (not fullscreen)
- **App logo** at `src/renderer/images/logo/VisionForge.png`
- **Create project** writes `{Name}.VFSln` (JSON: format, version, name, imagesFolder, labels, assets, annotationType, annotationMode, onnxModelPath, onnxModelType, onnxConfidence). Annotation type/mode come from the create dialog catalog and are required for new projects. All project config belongs in that file. `object-detection-bbox` and `oriented-object-detection` are creatable; all other types appear disabled with a **Coming soon** badge in the dropdown. The dialog defaults to Object Detection — Bounding Box. On an OBB project the left rail shows Hexagon instead of Box; **W** toggles Cursor and that draw tool. Click-drag creates an axis-aligned box (`angle: 0`); the selected box has a rotation handle (Shift snaps 15°) and Alt+wheel rotates it from 0.2° per notch, doubling to 1° while spinning (resets after 180ms or a direction change). OBB detections store `{ xc, yc, w, h, angle }` (degrees). The middleware rejects coming-soon pairs via `isSupportedAnnotation`; existing projects with other types still load and export normally via `isValidAnnotation`.
- **Open existing project** / **Recent** / double-click loads the `.VFSln` and shows the workspace canvas (playback bar + Assets tab). `loadProject` appends missing image names to `assets` and fills empty `detections` from sidecar txt/xml. NSIS `fileAssociations` registers `.VFSln` to the installed exe (`VisionForge.exe "%1"`); `npm start` is not that handler. A second launch quits and forwards the path to the open window.
- **Labels:** if VFSln `labels` is empty, import `{project-folder}/classes.txt` then `{imagesFolder}/classes.txt` as `{ id, name }` (id from 0) and list them in the Labels tab. Each row shows a circle in that `id`’s box color (golden-angle HSL) between the id and the name. Existing labels are never overwritten by that import. **Add**, **rename**, and **delete** write VFSln `labels` only (never `classes.txt`). Rename keeps the same `id`; delete does not renumber remaining ids.
- **Image folder** is picked via File → Select Image Folder or the Select Images tool; path is stored as `imagesFolder` in the VFSln and restored on open. That save also syncs `assets` (append-only, with `addedAt` on new rows and a one-time creation-time backfill when a row has none) and imports empty detections. Drag image files onto the workspace, or File → **Import images** (multi-select), copies them into that folder and appends new `assets` rows through `importWorkspaceImages`. Ctrl+V does the same for copied image files, and writes a screenshot or snip as `clipboard-YYYYMMDD-HHmmss.png` (`-2`, `-3`, … if that name exists). Requires a selected folder; existing names are not overwritten. After an import, the canvas opens the first image of that batch. Those names stay teal in Assets until the frame changes away from that file, and a later import does not clear earlier unvisited names. File → **Import from video** opens `#import-from-video-screen`. Browse accepts MP4, M4V, and WebM and opens in the last chosen video folder (`lastVideoBrowseDir`); the first time it opens `Documents/VisionForge`. **Apply object detections** is enabled only when the project has a detection model. **Process** extracts every Nth frame (`ffmpeg-static`) into a left-side grid, then runs that model on each frame when the checkbox is checked and draws amber boxes on the contained thumbnails. **Import (N)** appears when one or more frames are selected (N is the selection count) and copies those files through `importWorkspaceImages` then resets and closes this screen so the workspace shows the first new image; checked imports also write those detections onto the new assets. Choosing a video shows duration, size, frame rate, and total frames, and frame jump cannot exceed half that frame count. Ctrl+wheel on the frame grid changes thumbnail size between 80px and 360px and the boxes stay aligned. Both File items stay disabled until a project is open.
- **Assets (VFSln):** `{ name, width, height, detections: [{ labelid, value }] }`. Folder sync is append-only; **Delete Asset** (Assets-tab right-click) removes the image file, matching `.txt`/`.xml` sidecars, and that VFSln row. Playback still lists the folder. `width`/`height` filled when that image is previewed (or on box persist). YOLO `value` is `{ xc, yc, w, h }` with `xc = ((x1+x2)/2)/image_width` (same pattern for `yc`, `w`, `h`), clamped to 0–1 and written to 6 decimal places on edit (LabelImg / Ultralytics style); VOC is integer `{ xmin, ymin, xmax, ymax }`. Non-empty detections are not overwritten by sidecar import.
- **Loading project overlay:** non-dismissible spinner during `loadProject` / `imagesFolder` save until the image list is ready.
- **Detections tab:** lists VFSln detections for the current image (label name by `labelid`, with the same color circle as the Labels tab); refreshes on frame change. Click a row to select that box; hover trash (or Delete / Backspace when a box is selected) removes that detection only.
- **Canvas boxes:** SVG overlay in `#workspace-view` with the image (shared zoom/pan transform). Stroke 2.2px (does not thicken on hover). Color is derived from `labelid` (golden-angle HSL), not a fixed palette. Cursor hover shows small corner squares; the selected box keeps those squares visible. Drag body to move, drag a corner to resize; persist YOLO as `((x1+x2)/2)/imageSize` and `(x2-x1)/imageSize` (0–1, 6 decimal places) or integer VOC on release. Click a box selects it and its Labels-tab class. Delete / Backspace removes the selected detection.
- **Box / OBB tool:** click-drag on the image creates a box (clamped to the image) using the selected Labels-tab class; after a successful create, switch to Cursor. AABB projects show Box; OBB projects show Hexagon instead. Selecting the draw tool opens the Labels tab (first label if none selected). **W** toggles Cursor and that draw tool (ignored while typing or when a dialog is focused). From click until release, a meshed creation box (not yet in detections) grows with the drag. Thin black full-stage crosshair lines pass through the cursor tip. OBB detections persist `{ xc, yc, w, h, angle }` (degrees, 0 on create). A selected OBB box shows a lollipop rotation handle; drag to rotate around center (Shift snaps 15°). With a box selected, Shift+wheel scales it 3% from the top-left corner (80ms cooldown, written after 200ms) and Alt+wheel rotates from 0.2° per notch, doubling to 1° while spinning (resets after 180ms or a direction change; persisted after 200ms). Corners resize in local axes and the opposite corner stays fixed; body drag moves. With a box selected, picking another Labels row reassigns that detection’s `labelid`.
- **Playback** range follows the count of image files in that folder (`png`, `jpg`, `jpeg`, `webp`, `bmp`, `gif`, `tif`, `tiff`). Current frame is previewed via `vfimg:`. Frame changes keep zoom/pan; Fit to Screen and a new folder/project load still fit. A / ArrowLeft and D / ArrowRight step ±1 (ignored while typing).
- **Assets** is the first/default inspector tab. Rows follow stored `addedAt` (oldest first). The file name orders a row only when another image has the same timestamp. Playback uses that same order. Each row shows a chip with that image’s VFSln detection count (including `0`). Right-click a row → Delete (confirm) removes the file, sidecars, and VFSln row. While this tab is selected, frame changes (keys / playback) scroll the current filename into view (`block: nearest`). Labels and Detections do not auto-scroll. Overflow lists use a thin custom scrollbar matching the dark gold theme. Newly imported names stay teal until the frame changes away from that file, including names from an earlier import that have not been left yet.
- **Zoom / Rotate:** `#view-toolbar` on the stage (only when an image is previewed): zoom in/out and Fit to Screen are one-shot (never stay selected); Fit resets view; zoom-out below fit snaps to Fit to Screen. Changing images keeps the current zoom and pan. Rotate overwrites the current file 90° clockwise (`sharp`). Cursor is selected on project load. Middle-button drag pans the image. Ctrl+wheel zooms toward the pointer; Shift+wheel scales the selected box 3% from its top-left corner; A / Left and D / Right step frames (any tool); on an OBB project with a selected box, Alt+wheel rotates from 0.2° per notch, doubling to 1° while spinning (resets after 180ms or a direction change); otherwise plain wheel does not change the frame.
- **Export:** File → Export or titlebar **Export** (left of Settings; both enabled while a project is open). Location defaults to `imagesFolder` (browse can change it); annotation type is locked; mode can change for that export only. Mode radios show the file extension. `yolo-bounding-box` / `center-based-normalized-bounding-boxes` write `{basename}.txt` (`labelid xc yc w h`) plus `classes.txt`; `yolo-obb` writes `{basename}.txt` (`labelid` + 8 normalized corners) plus `classes.txt`; `pascal-voc-bounding-box` writes `{basename}.xml`; `coco-bounding-box` writes one `annotations.json`. A progress bar runs during the write; **Exported N files.** then the dialog closes.
- **Goto Startup page:** File menu item (enabled while a project is open) closes the workspace and returns to `#start-page` without deleting the VFSln or recents.
- **Settings:** titlebar gear opens `#settings-overlay` (left sections / right pane). **AI Model** sets this project’s ONNX path, type (Object Detection and Oriented Object Detection enabled; Image Classification and Instance Segmentation show **Coming soon**), and confidence (1–99%, default 25%). All three fields are disabled on the start page. Apply writes `onnxModelPath` / `onnxModelType` / `onnxConfidence` to the open `.VFSln`. Cancel / Escape discard unsaved edits.
- **Process Image:** left-rail `fa-image` command (visible only when a project is open and a canvas image is previewed). Opens `#process-image-screen` with that `vfimg:` snapshot fit-to-screen. Process uses the project AI Model (`object-detection` or `oriented-object-detection`) and `onnxConfidence`, runs YOLO ONNX in main, and draws preview boxes (rotated polygons for OBB) plus a Detections tab. **Apply** writes those boxes (including `score`) through `applyWorkspaceDetections` and returns to the workspace. Back / Escape return without writing.
- **Auto detect:** left-rail `fa-wand-magic-sparkles` (same visibility). The wand is disabled until the project has a detection model. If no model path is set on the solution, shows an error. If the type is not object detection or oriented object detection, shows an error. Otherwise runs ONNX on the current image using the project model and `onnxConfidence`, **replaces** that asset’s VFSln detections (including `angle` on OBB projects and `score`), and redraws canvas boxes / Detections tab. A **Revert** button appears on the top-left view toolbar until the image changes; Revert restores the previous detections. Changing images keeps the new boxes.
- **Edit / Help:** Undo, Redo, Copy, Paste, and Delete live on Edit. Help opens Keyboard shortcuts (also F1) and About. Ctrl+Z / Ctrl+Y / Ctrl+Shift+Z undo and redo per image (label edits use a project-level stack key). Ctrl+V pastes a copied box when the clipboard is unchanged. A newer screenshot or copied image is added instead. Edit → Paste stays box-only. History clears when the project closes.
- **Assets:** search, All / Labeled / Unlabeled / Flagged, **F** or the flag icon toggles `flagged`, and Thumbs (stored as `assetsThumbnails` in `configuration.vfson`). A/D and arrow frame steps follow the filtered list. Labels have an eye (hide) and Alt+click on the color circle (solo).
- **Export OBB modes:** `yolo-obb`, `dota` (pixel corners, class name, difficulty 0), `rotated-rectangle-obb` (normalized xywh + radians), `4-point-quadrilateral` (pixel corners), `rotated-coco-json` (`bbox` xc,yc,w,h,angle in pixels plus 8-point `segmentation`).
- **Tests:** `npm test` runs `tests/unit` for detection mapping, sidecar parse, export modes, `.VFSln` argv parsing, and clipboard file-list parsing.
- **Recent projects** come from `Documents/VisionForge/history-solutions.vfson` (create/open upsert, max 20). Right-click a row → **Remove from list** drops that entry from the file and refreshes the list; the `.VFSln` is not deleted.
- **Tests:** `npm test` (`node:test`) covers mapping math, YOLO/VOC sidecar parse, export modes, `.VFSln` argv parsing, and clipboard file-list parsing
- **Workspace folder** is `49. PixelTag` on disk; product name is **VisionForge**
