# VisionForge

VisionForge is a Windows desktop app for labeling images for object detection. Draw bounding boxes, assign class labels, run a YOLO-style ONNX model, and export annotations.

## Features

### Annotate images

Open a project and label objects on the image stage. Boxes use the color of the selected class. The Labels panel lists classes, and the playback bar steps through the image folder. Zoom, fit, and rotate sit on the view toolbar.

![Annotation workspace with labeled vehicles](.github/resources/VisionForge%20Space.png)

### Choose a detection model

In Settings → AI Model, browse an ONNX file, set the model type to Object Detection, and choose a confidence threshold. The choice is saved on the open project and is used by Auto detect and by video-frame detection.

![Settings dialog for selecting an ONNX detection model](.github/resources/VisionForge%20Model%20Select.png)

### Import frames from video

File → Import from video reads a video and shows its duration, size, frame rate, and frame count. Frame jump skips frames (1 keeps every frame). Apply object detections runs the project model on each extracted frame, then Process writes the frames into the project.

![Import frames from a video file](.github/resources/Vision%20Forge%20import%20from%20video.png)

## Prerequisites

- Node.js 20+
- npm

## Development

```bash
npm install
npm run generate:icon
npm start
```

## Build (Windows)

```bash
npm run build:win
```

The installer is written to `dist/VisionForgev{version}.exe` (for the current version, `dist/VisionForgev1.0.12.exe`). `{version}` is the `version` field in `package.json`.

## Project Structure

```
src/
├── main/       # Electron main process (windows, IPC, services)
├── preload/    # contextBridge API exposed to renderer
├── renderer/   # HTML, CSS, and UI scripts
└── shared/     # IPC channel names and shared constants
```
