// DROPFILES: pFiles at 0, fWide at 16, then null-separated paths (UTF-16 when fWide).

const DROPFILES_BYTES = 20;
const WIDE_FLAG_OFFSET = 16;

function asBuffer(value) {
  if (Buffer.isBuffer(value)) return value;
  if (value instanceof Uint8Array) return Buffer.from(value);
  return Buffer.alloc(0);
}

function decodeWideList(raw, start) {
  const paths = [];
  let offset = start;
  while (offset + 1 < raw.length) {
    let end = offset;
    while (end + 1 < raw.length && raw.readUInt16LE(end) !== 0) end += 2;
    if (end === offset || end + 1 >= raw.length) break;
    paths.push(raw.toString("utf16le", offset, end));
    offset = end + 2;
  }
  return paths;
}

function decodeAnsiList(raw, start) {
  const paths = [];
  let offset = start;
  while (offset < raw.length) {
    let end = offset;
    while (end < raw.length && raw[end] !== 0) end += 1;
    if (end === offset || end >= raw.length) break;
    paths.push(raw.toString("latin1", offset, end));
    offset = end + 1;
  }
  return paths;
}

function parseHdrop(value) {
  const raw = asBuffer(value);
  if (raw.length < DROPFILES_BYTES) return [];
  const pFiles = raw.readUInt32LE(0);
  if (pFiles < DROPFILES_BYTES || pFiles >= raw.length) return [];
  const wide = raw.readUInt32LE(WIDE_FLAG_OFFSET) !== 0;
  return wide ? decodeWideList(raw, pFiles) : decodeAnsiList(raw, pFiles);
}

module.exports = {
  parseHdrop,
};
