const test = require("node:test");
const assert = require("node:assert/strict");
const { parseHdrop } = require("../../src/main/helpers/clipboard-files");

function buildHdrop(paths, { wide = true, offset = 20 } = {}) {
  const header = Buffer.alloc(offset);
  header.writeUInt32LE(offset, 0);
  header.writeUInt32LE(wide ? 1 : 0, 16);
  const chunks = [header];
  for (const item of paths) {
    chunks.push(Buffer.from(wide ? `${item}\u0000` : `${item}\0`, wide ? "utf16le" : "latin1"));
  }
  chunks.push(wide ? Buffer.alloc(2) : Buffer.from([0]));
  return Buffer.concat(chunks);
}

test("parseHdrop reads wide paths and stops at the extra null", () => {
  const raw = buildHdrop(["C:\\shots\\a.png", "D:\\b.jpg"]);
  assert.deepEqual(parseHdrop(raw), ["C:\\shots\\a.png", "D:\\b.jpg"]);
});

test("parseHdrop reads ansi paths from a larger header offset", () => {
  const raw = buildHdrop(["C:\\images\\frame 1.bmp"], { wide: false, offset: 24 });
  assert.deepEqual(parseHdrop(raw), ["C:\\images\\frame 1.bmp"]);
});

test("parseHdrop ignores padding after the list", () => {
  const raw = Buffer.concat([buildHdrop(["C:\\one.webp"]), Buffer.alloc(8)]);
  assert.deepEqual(parseHdrop(raw), ["C:\\one.webp"]);
});

test("parseHdrop returns empty for a short or invalid buffer", () => {
  assert.deepEqual(parseHdrop(Buffer.alloc(8)), []);
  assert.deepEqual(parseHdrop(null), []);
  const bad = Buffer.alloc(20);
  bad.writeUInt32LE(0, 0);
  assert.deepEqual(parseHdrop(bad), []);
  const pastEnd = Buffer.alloc(20);
  pastEnd.writeUInt32LE(40, 0);
  assert.deepEqual(parseHdrop(pastEnd), []);
});
