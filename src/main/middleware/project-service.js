const { execFileSync } = require("child_process");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { fileURLToPath } = require("url");
const { app, dialog, BrowserWindow, clipboard } = require("electron");
const { createLogger } = require("../services/visionforge-logger");
const { parseHdrop } = require("../helpers/clipboard-files");
const { recordSolution } = require("../services/history-solutions-store");
const { setAllowedImagesDir, isAllowedImagePath } = require("../services/image-protocol");
const { isValidAnnotation, isSupportedAnnotation } = require("../../shared/enums/annotation-types");
const {
  DEFAULT_CONFIDENCE,
  DEFAULT_TYPE,
  isTypeAvailable,
  normalizeConfidence,
  normalizeType,
} = require("../../shared/enums/ai-model-types");
const { importEmptyDetections } = require("./detection-import-service");

const log = createLogger("project");

const VFSLN_EXT = ".VFSln";
const ILLEGAL_NAME_CHARS = /[<>:"/\\|?*\u0000-\u001f]/g;
const IMAGE_EXTENSIONS = new Set([".png", ".jpg", ".jpeg", ".webp", ".bmp", ".gif", ".tif", ".tiff"]);

function getDefaultProjectsDir() {
  return path.join(app.getPath("documents"), "VisionForge");
}

function ensureDefaultProjectsDir() {
  const dir = getDefaultProjectsDir();
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function sanitizeProjectName(name) {
  const trimmed = String(name || "").trim();
  const cleaned = trimmed.replace(ILLEGAL_NAME_CHARS, "").replace(/\s+/g, " ").trim();
  return cleaned || "Untitled";
}

function solutionFileName(projectName) {
  return `${sanitizeProjectName(projectName)}${VFSLN_EXT}`;
}

async function selectProjectFolder(sender) {
  const startedAt = log.enter("selectProjectFolder");
  const win = BrowserWindow.fromWebContents(sender);
  const defaultPath = ensureDefaultProjectsDir();

  const result = await dialog.showOpenDialog(win || undefined, {
    title: "Select project location",
    defaultPath,
    properties: ["openDirectory", "createDirectory"],
  });

  if (result.canceled || !result.filePaths?.[0]) {
    log.exit("selectProjectFolder", startedAt, { canceled: true });
    return { ok: true, canceled: true };
  }

  const folderPath = result.filePaths[0];
  log.exit("selectProjectFolder", startedAt, { folderPath });
  return { ok: true, canceled: false, folderPath };
}

function sanitizeOpenFileFilters(filters) {
  if (!Array.isArray(filters)) return undefined;
  const cleaned = filters
    .map((item) => ({
      name: String(item?.name || "File").trim() || "File",
      extensions: Array.isArray(item?.extensions)
        ? item.extensions.map((ext) => String(ext || "").replace(/^\./, "").trim()).filter(Boolean)
        : [],
    }))
    .filter((item) => item.extensions.length);
  return cleaned.length ? cleaned : undefined;
}

async function selectOpenFile(sender, options = {}) {
  const startedAt = log.enter("selectOpenFile");
  const win = BrowserWindow.fromWebContents(sender);
  const title = String(options?.title || "Select file").trim() || "Select file";
  const defaultPath = resolveDialogDefault(options?.defaultPath);
  const filters = sanitizeOpenFileFilters(options?.filters);

  const multiple = Boolean(options?.multiple);
  const result = await dialog.showOpenDialog(win || undefined, {
    title,
    defaultPath,
    properties: multiple ? ["openFile", "multiSelections"] : ["openFile"],
    ...(filters ? { filters } : {}),
  });

  if (result.canceled || !result.filePaths?.[0]) {
    log.exit("selectOpenFile", startedAt, { canceled: true });
    return { ok: true, canceled: true };
  }

  if (multiple) {
    const filePaths = result.filePaths;
    log.exit("selectOpenFile", startedAt, { count: filePaths.length });
    return { ok: true, canceled: false, filePaths };
  }

  const filePath = result.filePaths[0];
  log.exit("selectOpenFile", startedAt, { filePath });
  return { ok: true, canceled: false, filePath };
}

async function selectProjectFile(sender) {
  const startedAt = log.enter("selectProjectFile");
  const win = BrowserWindow.fromWebContents(sender);
  const defaultPath = ensureDefaultProjectsDir();

  const result = await dialog.showOpenDialog(win || undefined, {
    title: "Open existing project",
    defaultPath,
    properties: ["openFile"],
    filters: [
      { name: "VisionForge Solution", extensions: ["VFSln"] },
    ],
  });

  if (result.canceled || !result.filePaths?.[0]) {
    log.exit("selectProjectFile", startedAt, { canceled: true });
    return { ok: true, canceled: true };
  }

  const filePath = result.filePaths[0];
  const name = path.basename(filePath, path.extname(filePath));
  recordSolution({ name, filePath });
  log.exit("selectProjectFile", startedAt, { filePath });
  return { ok: true, canceled: false, filePath, name };
}

function createProject(name, location, annotation) {
  const startedAt = log.enter("createProject");
  const projectName = sanitizeProjectName(name);
  const folderPath = String(location || "").trim();
  const annotationType = String(annotation?.type || "").trim();
  const annotationMode = String(annotation?.mode || "").trim();

  if (!folderPath) {
    log.exit("createProject", startedAt, { ok: false, reason: "missing-location" });
    return { ok: false, reason: "missing-location" };
  }

  if (!fs.existsSync(folderPath) || !fs.statSync(folderPath).isDirectory()) {
    log.exit("createProject", startedAt, { ok: false, reason: "invalid-location" });
    return { ok: false, reason: "invalid-location" };
  }

  if (!isSupportedAnnotation(annotationType, annotationMode)) {
    log.exit("createProject", startedAt, { ok: false, reason: "invalid-annotation" });
    return { ok: false, reason: "invalid-annotation" };
  }

  const fileName = solutionFileName(projectName);
  const filePath = path.join(folderPath, fileName);

  if (fs.existsSync(filePath)) {
    log.warn("VFSln already exists", { filePath });
    log.exit("createProject", startedAt, { ok: false, reason: "exists" });
    return { ok: false, reason: "exists", filePath };
  }

  const payload = {
    format: "VFSln",
    version: 1,
    name: projectName,
    imagesFolder: "",
    labels: [],
    assets: [],
    annotationType,
    annotationMode,
    onnxModelPath: "",
    onnxModelType: DEFAULT_TYPE,
    onnxConfidence: DEFAULT_CONFIDENCE,
  };

  fs.writeFileSync(filePath, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
  recordSolution({ name: projectName, filePath });
  log.info("created VFSln", { filePath });
  log.exit("createProject", startedAt, { ok: true });
  return { ok: true, filePath, name: projectName };
}

function readSolution(filePath) {
  const resolved = String(filePath || "").trim();
  if (!resolved) {
    return { ok: false, reason: "missing-file" };
  }
  if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
    return { ok: false, reason: "missing-file" };
  }

  let project;
  try {
    project = JSON.parse(fs.readFileSync(resolved, "utf8"));
  } catch (err) {
    log.warn("VFSln parse failed", { filePath: resolved, error: String(err.message || err) });
    return { ok: false, reason: "invalid-file" };
  }

  if (!project || typeof project !== "object" || project.format !== "VFSln") {
    return { ok: false, reason: "invalid-format" };
  }

  const name = String(project.name || "").trim() || path.basename(resolved, path.extname(resolved));
  return { ok: true, filePath: resolved, name, project };
}

function isLabelsEmpty(labels) {
  return !Array.isArray(labels) || labels.length === 0;
}

function sameDir(a, b) {
  try {
    return path.resolve(String(a || "")) === path.resolve(String(b || ""));
  } catch {
    return false;
  }
}

function readClassesTxt(dir) {
  const folder = String(dir || "").trim();
  if (!folder) return null;
  const txtPath = path.join(folder, "classes.txt");
  if (!fs.existsSync(txtPath) || !fs.statSync(txtPath).isFile()) {
    return null;
  }

  const names = fs
    .readFileSync(txtPath, "utf8")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (!names.length) return null;
  return names.map((name, id) => ({ id, name }));
}

function importLabelsIfEmpty(result) {
  if (!result?.ok || !isLabelsEmpty(result.project?.labels)) {
    return result;
  }

  const slnDir = path.dirname(result.filePath);
  const dirs = [slnDir];
  const imagesFolder = String(result.project?.imagesFolder || "").trim();
  if (imagesFolder && !sameDir(imagesFolder, slnDir)) {
    dirs.push(imagesFolder);
  }

  let imported = null;
  let sourceDir = "";
  for (const dir of dirs) {
    const names = readClassesTxt(dir);
    if (names?.length) {
      imported = names;
      sourceDir = dir;
      break;
    }
  }

  if (!imported) {
    result.project.labels = [];
    return result;
  }

  const updated = updateProject(result.filePath, { labels: imported });
  if (!updated.ok) {
    log.warn("could not persist imported labels", { reason: updated.reason, sourceDir });
    result.project.labels = imported;
    return result;
  }

  log.info("imported labels from classes.txt", { count: imported.length, sourceDir });
  return updated;
}

function listImageFiles(folderPath) {
  const dir = String(folderPath || "").trim();
  if (!dir) {
    return { ok: false, reason: "missing-folder" };
  }

  try {
    if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) {
      return { ok: false, reason: "invalid-folder" };
    }
  } catch {
    return { ok: false, reason: "invalid-folder" };
  }

  const files = fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => ({
      name: entry.name,
      filePath: path.join(dir, entry.name),
    }))
    .filter((file) => IMAGE_EXTENSIONS.has(path.extname(file.name).toLowerCase()))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" }));

  return { ok: true, folderPath: dir, files };
}

function storedAddedAt(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function fileAddedAt(filePath) {
  try {
    const stat = fs.statSync(filePath);
    const birth = Number(stat.birthtimeMs);
    if (Number.isFinite(birth) && birth > 0) return Math.round(birth);
    const modified = Number(stat.mtimeMs);
    if (Number.isFinite(modified) && modified > 0) return Math.round(modified);
  } catch {
    // Fall through to the current time when the file cannot be stated.
  }
  return Date.now();
}

function syncAssetsFromFolder(result) {
  if (!result?.ok) return result;
  const folder = String(result.project?.imagesFolder || "").trim();
  if (!folder) return result;

  const listed = listImageFiles(folder);
  if (!listed.ok) {
    log.warn("could not list images for assets sync", { folder, reason: listed.reason });
    return result;
  }

  const hadAssets = Array.isArray(result.project.assets);
  const byPath = new Map(listed.files.map((file) => [file.name, file.filePath]));
  let assets = hadAssets ? result.project.assets.slice() : [];
  let filled = 0;
  assets = assets.map((row) => {
    if (storedAddedAt(row?.addedAt)) return row;
    const filePath = byPath.get(String(row?.name || ""));
    if (!filePath) return row;
    filled += 1;
    return { ...row, addedAt: fileAddedAt(filePath) };
  });
  const existing = new Set(assets.map((row) => String(row?.name || "")));
  let added = 0;
  for (const file of listed.files) {
    if (existing.has(file.name)) continue;
    assets.push({ name: file.name, width: 0, height: 0, detections: [], addedAt: Date.now() });
    existing.add(file.name);
    added += 1;
  }

  if (!added && !filled && hadAssets) return result;

  const updated = updateProject(result.filePath, { assets }, { skipPostHooks: true });
  if (!updated.ok) {
    log.warn("could not persist synced assets", { reason: updated.reason, added, filled });
    result.project.assets = assets;
    return result;
  }

  log.info("synced assets from folder", { added, filled, total: assets.length, folder });
  return updated;
}

function applyDetectionImport(result) {
  if (!result?.ok) return result;
  const folder = String(result.project?.imagesFolder || "").trim();
  const imported = importEmptyDetections(result.project, folder);
  if (!imported.changed) return result;

  const updated = updateProject(result.filePath, { assets: imported.assets }, { skipPostHooks: true });
  if (!updated.ok) {
    log.warn("could not persist imported detections", { reason: updated.reason });
    result.project.assets = imported.assets;
    return result;
  }

  log.info("imported detections for empty assets", { filePath: result.filePath });
  return updated;
}

function refreshFolderDerivedState(result) {
  let next = result;
  if (isLabelsEmpty(next.project?.labels)) {
    next = importLabelsIfEmpty(next);
  }
  next = syncAssetsFromFolder(next);
  return applyDetectionImport(next);
}

function loadProject(filePath) {
  const startedAt = log.enter("loadProject");
  let result = importLabelsIfEmpty(readSolution(filePath));
  if (!result.ok) {
    log.exit("loadProject", startedAt, { ok: false, reason: result.reason });
    return result;
  }
  result = syncAssetsFromFolder(result);
  result = applyDetectionImport(result);
  recordSolution({ name: result.name, filePath: result.filePath });
  log.info("loaded VFSln", { filePath: result.filePath });
  log.exit("loadProject", startedAt, {
    ok: true,
    labels: result.project?.labels?.length || 0,
    assets: result.project?.assets?.length || 0,
  });
  return result;
}

function updateProject(filePath, patch, options = {}) {
  const startedAt = log.enter("updateProject");
  const result = readSolution(filePath);
  if (!result.ok) {
    log.exit("updateProject", startedAt, { ok: false, reason: result.reason });
    return result;
  }

  const nextPatch = patch && typeof patch === "object" ? patch : {};
  const project = {
    ...result.project,
    ...nextPatch,
    format: "VFSln",
  };
  if (!project.name) project.name = result.name;
  if (project.version == null) project.version = 1;
  if (Object.prototype.hasOwnProperty.call(nextPatch, "onnxModelPath")) {
    project.onnxModelPath = String(nextPatch.onnxModelPath || "").trim();
  }
  if (Object.prototype.hasOwnProperty.call(nextPatch, "onnxModelType")) {
    const type = normalizeType(nextPatch.onnxModelType);
    project.onnxModelType = isTypeAvailable(type) ? type : DEFAULT_TYPE;
  }
  if (Object.prototype.hasOwnProperty.call(nextPatch, "onnxConfidence")) {
    project.onnxConfidence = normalizeConfidence(nextPatch.onnxConfidence);
  }

  fs.writeFileSync(result.filePath, `${JSON.stringify(project, null, 2)}\n`, "utf8");
  log.info("updated VFSln", { filePath: result.filePath });

  let written = { ok: true, filePath: result.filePath, name: project.name, project };
  if (!options.skipPostHooks && Object.prototype.hasOwnProperty.call(nextPatch, "imagesFolder")) {
    written = refreshFolderDerivedState(written);
  }

  log.exit("updateProject", startedAt, {
    ok: true,
    labels: written.project?.labels?.length || 0,
    assets: written.project?.assets?.length || 0,
  });
  return written;
}

function resolveDialogDefault(defaultPath) {
  const raw = String(defaultPath || "").trim();
  if (!raw) return ensureDefaultProjectsDir();
  try {
    if (!fs.existsSync(raw)) return ensureDefaultProjectsDir();
    if (fs.statSync(raw).isFile()) return path.dirname(raw);
  } catch {
    return ensureDefaultProjectsDir();
  }
  return raw;
}

async function selectImagesFolder(sender, defaultPath) {
  const startedAt = log.enter("selectImagesFolder");
  const win = BrowserWindow.fromWebContents(sender);
  const fallback = resolveDialogDefault(defaultPath);

  const result = await dialog.showOpenDialog(win || undefined, {
    title: "Select Image Folder",
    defaultPath: fallback,
    properties: ["openDirectory"],
  });

  if (result.canceled || !result.filePaths?.[0]) {
    log.exit("selectImagesFolder", startedAt, { canceled: true });
    return { ok: true, canceled: true };
  }

  const folderPath = result.filePaths[0];
  log.exit("selectImagesFolder", startedAt, { folderPath });
  return { ok: true, canceled: false, folderPath };
}

function isSafeImageName(imageName) {
  const name = String(imageName || "").trim();
  if (!name) return false;
  if (name !== path.basename(name)) return false;
  if (name === "." || name === "..") return false;
  return IMAGE_EXTENSIONS.has(path.extname(name).toLowerCase());
}

function unlinkIfExists(filePath) {
  try {
    if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
      return { ok: true, existed: false };
    }
    fs.unlinkSync(filePath);
    return { ok: true, existed: true };
  } catch (err) {
    return { ok: false, error: String(err?.message || err) };
  }
}

function sidecarCandidates(folder, imageName) {
  const base = path.parse(imageName).name;
  const dirs = [folder, path.join(folder, "labels")];
  const paths = [];
  for (const dir of dirs) {
    for (const ext of [".txt", ".xml"]) {
      paths.push(path.join(dir, `${base}${ext}`));
    }
  }
  return paths;
}

function deleteAsset(filePath, imageName) {
  const startedAt = log.enter("deleteAsset");
  const result = readSolution(filePath);
  if (!result.ok) {
    log.exit("deleteAsset", startedAt, { ok: false, reason: result.reason });
    return result;
  }

  const folder = String(result.project?.imagesFolder || "").trim();
  if (!folder) {
    log.exit("deleteAsset", startedAt, { ok: false, reason: "missing-folder" });
    return { ok: false, reason: "missing-folder" };
  }

  const name = String(imageName || "").trim();
  if (!isSafeImageName(name)) {
    log.exit("deleteAsset", startedAt, { ok: false, reason: "invalid-name" });
    return { ok: false, reason: "invalid-name" };
  }

  const assets = Array.isArray(result.project.assets) ? result.project.assets : [];
  if (!assets.some((row) => String(row?.name || "") === name)) {
    log.exit("deleteAsset", startedAt, { ok: false, reason: "missing-asset" });
    return { ok: false, reason: "missing-asset" };
  }

  setAllowedImagesDir(folder);
  const imagePath = path.resolve(folder, name);
  if (!isAllowedImagePath(imagePath)) {
    log.exit("deleteAsset", startedAt, { ok: false, reason: "forbidden" });
    return { ok: false, reason: "forbidden" };
  }

  const unlinked = unlinkIfExists(imagePath);
  if (!unlinked.ok) {
    log.warn("could not delete image", { imagePath, error: unlinked.error });
    log.exit("deleteAsset", startedAt, { ok: false, reason: "unlink-failed" });
    return { ok: false, reason: "unlink-failed" };
  }

  let sidecarsRemoved = 0;
  for (const candidate of sidecarCandidates(folder, name)) {
    const resolved = path.resolve(candidate);
    if (!isAllowedImagePath(resolved)) continue;
    const removed = unlinkIfExists(resolved);
    if (removed.ok && removed.existed) {
      sidecarsRemoved += 1;
    } else if (!removed.ok) {
      log.warn("could not delete sidecar", { sidecar: resolved, error: removed.error });
    }
  }

  const nextAssets = assets.filter((row) => String(row?.name || "") !== name);
  const updated = updateProject(result.filePath, { assets: nextAssets }, { skipPostHooks: true });
  if (!updated.ok) {
    log.exit("deleteAsset", startedAt, { ok: false, reason: updated.reason });
    return updated;
  }

  const listed = listImageFiles(folder);
  const files = listed.ok ? listed.files : [];
  log.info("deleted asset", { name, sidecarsRemoved, remaining: files.length });
  log.exit("deleteAsset", startedAt, { ok: true, name, remaining: files.length });
  return {
    ok: true,
    filePath: updated.filePath,
    name: updated.name,
    project: updated.project,
    folderPath: folder,
    files,
  };
}

function importDroppedImages(filePath, sourcePaths) {
  const startedAt = log.enter("importDroppedImages");
  const result = readSolution(filePath);
  if (!result.ok) {
    log.exit("importDroppedImages", startedAt, { ok: false, reason: result.reason });
    return result;
  }

  const folder = String(result.project?.imagesFolder || "").trim();
  if (!folder) {
    log.exit("importDroppedImages", startedAt, { ok: false, reason: "missing-folder" });
    return { ok: false, reason: "missing-folder" };
  }
  if (!fs.existsSync(folder) || !fs.statSync(folder).isDirectory()) {
    log.exit("importDroppedImages", startedAt, { ok: false, reason: "invalid-folder" });
    return { ok: false, reason: "invalid-folder" };
  }

  const destDir = path.resolve(folder);
  const inputs = Array.isArray(sourcePaths) ? sourcePaths : [];
  const newlyCopied = [];
  let copied = 0;
  let skipped = 0;

  for (const raw of inputs) {
    const source = path.resolve(String(raw || "").trim());
    if (!source || !fs.existsSync(source)) {
      skipped += 1;
      continue;
    }
    let stat;
    try {
      stat = fs.statSync(source);
    } catch {
      skipped += 1;
      continue;
    }
    if (!stat.isFile()) {
      skipped += 1;
      continue;
    }
    const name = path.basename(source);
    if (!isSafeImageName(name)) {
      skipped += 1;
      continue;
    }
    const dest = path.join(destDir, name);
    if (sameDir(path.dirname(source), destDir) || fs.existsSync(dest)) {
      skipped += 1;
      continue;
    }
    try {
      fs.copyFileSync(source, dest);
      newlyCopied.push(name);
      copied += 1;
    } catch (err) {
      log.warn("could not copy dropped image", {
        source,
        dest,
        error: String(err?.message || err),
      });
      skipped += 1;
    }
  }

  const synced = refreshFolderDerivedState(result);
  const listed = listImageFiles(destDir);
  if (listed.ok) setAllowedImagesDir(listed.folderPath);

  log.info("imported dropped images", { copied, skipped, folder: destDir });
  log.exit("importDroppedImages", startedAt, { ok: true, copied, skipped });
  return {
    ok: true,
    copied,
    skipped,
    filePath: synced.filePath || result.filePath,
    name: synced.name || result.name,
    project: synced.project || result.project,
    folderPath: destDir,
    files: listed.ok ? listed.files : [],
    newFiles: newlyCopied,
  };
}

function listImageFolder(folderPath) {
  const startedAt = log.enter("listImageFolder");
  const listed = listImageFiles(folderPath);
  if (!listed.ok) {
    log.exit("listImageFolder", startedAt, { ok: false, reason: listed.reason });
    return listed;
  }

  setAllowedImagesDir(listed.folderPath);
  log.exit("listImageFolder", startedAt, { folderPath: listed.folderPath, count: listed.files.length });
  return listed;
}

function closeProject() {
  const startedAt = log.enter("closeProject");
  setAllowedImagesDir("");
  log.exit("closeProject", startedAt, { ok: true });
  return { ok: true };
}

function safeReadBuffer(format) {
  try {
    const value = clipboard.readBuffer(format);
    return Buffer.isBuffer(value) ? value : Buffer.alloc(0);
  } catch (err) {
    log.warn("could not read clipboard format", { format, error: String(err?.message || err) });
    return Buffer.alloc(0);
  }
}

function clipboardLikelyHasFiles() {
  try {
    return clipboard.availableFormats().some((format) => {
      const name = String(format || "").toLowerCase();
      return name === "text/uri-list" || name.includes("hdrop") || name === "filenamew" || name === "filename";
    });
  } catch (err) {
    log.warn("could not list clipboard formats", { error: String(err?.message || err) });
    return false;
  }
}

function pathsFromUriList(text) {
  return String(text || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#") && /^file:/i.test(line))
    .map((line) => {
      try {
        return fileURLToPath(line);
      } catch {
        return "";
      }
    })
    .filter(Boolean);
}

function readFileNameW() {
  const wide = safeReadBuffer("FileNameW");
  if (wide.length < 2) return [];
  const text = wide.toString("utf16le").split("\u0000").find((part) => part.trim()) || "";
  const name = text.replace(/^\uFEFF/, "").trim();
  return name ? [name] : [];
}

function readWindowsFileDrop() {
  if (process.platform !== "win32") return [];
  const script = [
    "[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)",
    "Add-Type -AssemblyName System.Windows.Forms",
    "[System.Windows.Forms.Clipboard]::GetFileDropList() | ForEach-Object { $_ }",
  ].join("; ");
  try {
    const output = execFileSync(
      "powershell.exe",
      ["-NoProfile", "-STA", "-Command", script],
      { encoding: "utf8", windowsHide: true, timeout: 8000, maxBuffer: 10 * 1024 * 1024 },
    );
    return String(output || "")
      .split(/\r?\n/)
      .map((line) => line.replace(/^\uFEFF/, "").trim())
      .filter(Boolean);
  } catch (err) {
    log.warn("could not read Windows file drop", { error: String(err?.message || err) });
    return [];
  }
}

function readClipboardFilePaths() {
  const hdrop = safeReadBuffer("CF_HDROP");
  const fromDrop = parseHdrop(hdrop);
  if (fromDrop.length) return fromDrop;
  if (hdrop.length) log.warn("CF_HDROP present but no paths", { bytes: hdrop.length });
  if (!clipboardLikelyHasFiles()) return [];

  try {
    const fromUri = pathsFromUriList(clipboard.read("text/uri-list"));
    if (fromUri.length) return fromUri;
  } catch (err) {
    log.warn("could not read text/uri-list", { error: String(err?.message || err) });
  }

  const fromShell = readWindowsFileDrop();
  if (fromShell.length) return fromShell;
  return readFileNameW();
}

function clipboardStamp(date) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
}

function uniqueClipboardPngName(destDir, date = new Date()) {
  const stem = `clipboard-${clipboardStamp(date)}`;
  let name = `${stem}.png`;
  let n = 2;
  while (fs.existsSync(path.join(destDir, name))) {
    name = `${stem}-${n}.png`;
    n += 1;
  }
  return name;
}

function writeClipboardPng(filePath, pngBuffer) {
  const startedAt = log.enter("writeClipboardPng");
  const result = readSolution(filePath);
  if (!result.ok) {
    log.exit("writeClipboardPng", startedAt, { ok: false, reason: result.reason });
    return { ...result, kind: "bitmap" };
  }

  const folder = String(result.project?.imagesFolder || "").trim();
  if (!folder) {
    log.exit("writeClipboardPng", startedAt, { ok: false, reason: "missing-folder" });
    return { ok: false, kind: "bitmap", reason: "missing-folder" };
  }
  if (!fs.existsSync(folder) || !fs.statSync(folder).isDirectory()) {
    log.exit("writeClipboardPng", startedAt, { ok: false, reason: "invalid-folder" });
    return { ok: false, kind: "bitmap", reason: "invalid-folder" };
  }

  const destDir = path.resolve(folder);
  const name = uniqueClipboardPngName(destDir);
  const dest = path.join(destDir, name);
  try {
    fs.writeFileSync(dest, pngBuffer);
  } catch (err) {
    log.warn("could not write clipboard image", { dest, error: String(err?.message || err) });
    log.exit("writeClipboardPng", startedAt, { ok: false, reason: "write-failed" });
    return { ok: false, kind: "bitmap", reason: "write-failed" };
  }

  const synced = refreshFolderDerivedState(result);
  const listed = listImageFiles(destDir);
  if (listed.ok) setAllowedImagesDir(listed.folderPath);

  log.info("imported clipboard image", { name, folder: destDir });
  log.exit("writeClipboardPng", startedAt, { ok: true, name });
  return {
    ok: true,
    kind: "bitmap",
    copied: 1,
    skipped: 0,
    filePath: synced.filePath || result.filePath,
    name: synced.name || result.name,
    project: synced.project || result.project,
    folderPath: destDir,
    files: listed.ok ? listed.files : [],
    newFiles: [name],
  };
}

function clipboardFingerprint() {
  const fromDrop = parseHdrop(safeReadBuffer("CF_HDROP"));
  if (fromDrop.length) return `files:${fromDrop.join("\n")}`;
  if (clipboardLikelyHasFiles()) {
    const named = readFileNameW();
    if (named.length) return `files:${named.join("\n")}`;
  }
  try {
    const image = clipboard.readImage();
    if (image && !image.isEmpty()) {
      const png = image.toPNG();
      if (png?.length) {
        const hash = crypto.createHash("sha1").update(png).digest("hex");
        return `bitmap:${png.length}:${hash}`;
      }
    }
  } catch (err) {
    log.warn("could not fingerprint clipboard image", { error: String(err?.message || err) });
  }
  let text = "";
  try {
    text = String(clipboard.readText() || "").slice(0, 80);
  } catch {
    text = "";
  }
  return `text:${text}`;
}

function importClipboardImages(filePath) {
  const startedAt = log.enter("importClipboardImages");
  let paths = [];
  try {
    paths = readClipboardFilePaths();
  } catch (err) {
    log.error("importClipboardImages failed", { error: String(err?.message || err) });
    log.exit("importClipboardImages", startedAt, { ok: false, reason: "clipboard" });
    return { ok: false, reason: "clipboard" };
  }

  if (paths.length) {
    const imagePaths = paths.filter((item) => isSafeImageName(path.basename(String(item || "").trim())));
    if (!imagePaths.length) {
      log.exit("importClipboardImages", startedAt, { ok: false, reason: "no-images" });
      return { ok: false, kind: "files", reason: "no-images" };
    }
    const imported = importDroppedImages(filePath, imagePaths);
    log.exit("importClipboardImages", startedAt, {
      ok: Boolean(imported.ok),
      kind: "files",
      reason: imported.reason,
    });
    return { ...imported, kind: "files" };
  }

  let png = null;
  try {
    const image = clipboard.readImage();
    if (image && !image.isEmpty()) png = image.toPNG();
  } catch (err) {
    log.error("importClipboardImages failed", { error: String(err?.message || err) });
    log.exit("importClipboardImages", startedAt, { ok: false, reason: "clipboard" });
    return { ok: false, reason: "clipboard" };
  }

  if (!png?.length) {
    log.exit("importClipboardImages", startedAt, { ok: true, kind: "none" });
    return { ok: true, kind: "none" };
  }

  const written = writeClipboardPng(filePath, png);
  log.exit("importClipboardImages", startedAt, {
    ok: Boolean(written.ok),
    kind: "bitmap",
    reason: written.reason,
  });
  return written;
}

module.exports = {
  getDefaultProjectsDir,
  ensureDefaultProjectsDir,
  selectProjectFolder,
  selectProjectFile,
  selectOpenFile,
  createProject,
  loadProject,
  updateProject,
  deleteAsset,
  closeProject,
  selectImagesFolder,
  listImageFolder,
  importDroppedImages,
  importClipboardImages,
  clipboardFingerprint,
};
