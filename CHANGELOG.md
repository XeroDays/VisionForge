# Changelog

All notable changes to VisionForge are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.0.15] - 2026-12-10

### Fixed

- Ctrl+V pastes a copied box when the clipboard has not changed. A screenshot or copied image taken after that copy is added as an asset.

### Changed

- The splash version label reads `Version 1.0.15 Build +15`.

## [1.0.14] - 2026-12-10

### Added

- Ctrl+V adds copied image files or a screenshot to the open project. A copied box still pastes when the clipboard has no image.

### Changed

- The splash version label reads `Version 1.0.14 Build +14`.

## [1.0.13] - 2026-11-29

### Changed

- Oriented Object Detection: with a box selected, Alt+wheel starts at 0.2° per notch and doubles up to 1° while the wheel keeps spinning. A pause or a direction change returns the step to 0.2°.
- The splash version label reads `Version 1.0.13 Build +13`.

## [1.0.12] - 2026-10-02

### Changed

- Shift+wheel no longer steps through images. With a box selected, it grows or shrinks that box by 3% from the top-left corner.
- The splash version label reads `Version 1.0.12 Build +12`.

## [1.0.11] - 2026-10-01

### Fixed

- Dragging one corner of a rotated box changes the size from that corner. The opposite corner stays in place.

### Changed

- The splash version label reads `Version 1.0.11 Build +11`.

## [1.0.10] - 2026-10-01

### Changed

- Import from video opens the file browser in the folder of the last video you chose. Until a video has been chosen, it opens in `Documents\VisionForge`.
- The Windows installer filename is `VisionForgev{version}.exe` (for example `VisionForgev1.0.10.exe`).
- The splash version label reads `Version 1.0.10 Build +10`.

## [1.0.9] - 2026-10-01

### Added

- Double-click a `.VFSln` file to open that project. If VisionForge is already running, the file opens in the existing window.

### Changed

- The splash version label reads `Version 1.0.9 Build +09`.

## [1.0.8] - 2026-09-30

### Added

- File → **Import images** copies a multi-select of images into the project folder. New names stay teal, and the canvas opens the first new image.
- File → **Import from video** extracts frames from MP4, M4V, or WebM. Set a frame jump, optionally run the project detection model, pick thumbnails, and import them with their boxes.

### Changed

- Images that have no added time are dated once from the file creation time, then stay in that order.
- A later import keeps earlier unvisited names teal until you leave those images.
- Auto detect stays disabled until the open project has a detection model.

### Removed

- **Auto detect all images** (batch detect across the folder).

## [1.0.7] - 2026-09-28

### Added

- Dropped images appear in the Assets list in the order they were added. New names stay teal until you leave that image for another one.
- After a drop, the canvas opens the first new image.

### Changed

- Assets and playback follow each image’s added time. Older images without that timestamp stay first, in name order.

## [1.0.6] - 2026-09-24

### Added

- Undo and redo for box and label edits (Ctrl+Z / Ctrl+Y), plus Edit and Help menus, a keyboard-shortcut list, and About.
- Copy, paste, and arrow-key nudge for the selected box. Class names show on hover or selection. Deleting a label warns when boxes still use that id.
- Process Image can apply its preview boxes to the project. Detections keep an optional score and can be sorted by it.
- Auto detect all images, with progress, cancel, and a list of frames that came back empty.
- Oriented export for DOTA, rotated rectangle (xywhr), 4-point quadrilaterals, and rotated COCO.
- Per-label show, hide, and solo. Assets search, labeled/unlabeled/flagged filters, a flag on each image, and optional thumbnails.
- Short motion on the splash, start page, workspace chrome, dialogs, frame changes, and auto detect.
- Font Awesome is bundled with the app so icons draw offline. An empty project stage asks for an image folder.
- `npm test` covers box math, sidecar import, and export modes.

## [1.0.5] - 2026-09-20

### Added

- Settings AI Model: **Oriented Object Detection** is selectable. Process Image and Auto detect run YOLO OBB ONNX (rotated boxes) when that type is applied.
- Settings model-type dropdown now matches the create-project catalog: Image Classification and Instance Segmentation are visible, disabled, and marked **Coming soon**.
- Settings AI Model **Confidence** slider (1–99%, default 25%). Stored on the open `.VFSln` as `onnxConfidence` and used by Process Image and Auto detect. Disabled on the start page until a project is open.
- Each solution stores its own ONNX model: `onnxModelPath` and `onnxModelType` live on the `.VFSln` with confidence. Settings, Process Image, and Auto detect use the open project’s model, not `configuration.vfson`.
- Drag image files onto the workspace canvas to copy them into the selected image folder. New names are appended to VFSln `assets`. A **Drop images here** overlay appears while dragging. Requires a project and an image folder.

## [1.0.4] - 2026-09-18

### Added

- Start page Recent projects: right-click a row and choose **Remove from list** to drop that entry from history (does not delete the project file).
- Oriented Object Detection: with a box selected, Alt+wheel rotates it by 1°.
- Oriented Object Detection **YOLO OBB** export writes `{basename}.txt` (`labelid` plus 8 normalized corners) and `classes.txt`.

### Changed

- Create Project annotation-type dropdown now shows all catalog types but only **Object Detection — Bounding Box** is selectable. All other types are visible, disabled, and marked with a **Coming soon** badge. The dialog defaults to Object Detection — Bounding Box.
- Removed the **Axis-aligned rectangle** annotation mode. Export mode radios now show the file extension, and each remaining mode writes its real format: YOLO and center-based `{basename}.txt` plus `classes.txt`, Pascal VOC `{basename}.xml`, and COCO `annotations.json`.
- Removed the unused Hexagon tool from the left tools rail on Bounding Box projects. Oriented Object Detection is now creatable; those projects show Hexagon instead of Box (**W** still toggles the draw tool). Draw a rectangle, then rotate it with the selected-box handle (Shift snaps 15°).

## [1.0.3] - 2026-08-25

### Fixed

- New Release Available and ForceUpdate now follow the Flowter splash handoff: Register during splash, `LICENSE_UPDATE` before the main window shows, gold glow button top-right, and a non-dismissible download modal that blocks Create / Open / Recent.

## [1.0.2] - 2026-08-25

### Added

- Project workspace: create/open `.VFSln` solutions, recent list, image-folder playback, and canvas preview (`vfimg:`).
- Inspector Assets / Labels / Detections tabs, Box-tool drawing, and YOLO/VOC detections stored on each asset.
- File and titlebar **Export** for YOLO `.txt` or Pascal VOC `.xml` sidecars plus `classes.txt`.
- Settings AI Model, Process Image preview, and Auto detect (ONNX). After Auto detect, **Revert** restores the previous boxes until the image changes.
- Assets-tab detection-count chips, right-click Delete (image + sidecars + VFSln row), and auto-scroll to the current file.
- Custom thin scrollbar matching the dark gold theme.

### Changed

- Main window minimize stays on the Windows taskbar (no system tray).

## [1.0.0] - 2026-08-17

### Added

- Splash license gate that registers with Softasium before the main window opens.
- Frameless main window with custom chrome (minimize, maximize/restore, close).
- System tray restore after minimize.
- In-app release update panel for download and install when an update is available.
- Workspace chrome: left tools rail and resizable right inspector (visual shell only; no domain tools yet).
- Structured logging in main and renderer, written to `Documents/VisionForge/Logs/logfile.txt`.
- Windows NSIS installer (`VisionForge Release LTS.exe`) via electron-builder.
- Manual GitHub Actions workflow to build Windows and attach the installer to a release.
