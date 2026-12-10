// Writes small solid-colour PNG files, so tests can upload several distinct photos.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
};

// Returns the path of a width x height PNG filled with [r, g, b], creating it under dir if needed.
function solidPng(dir, name, [r, g, b], width = 240, height = 240) {
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, name);
  if (fs.existsSync(file)) return file;
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const row = Buffer.alloc(1 + width * 3);
  for (let x = 0; x < width; x++) { row[1 + x * 3] = r; row[2 + x * 3] = g; row[3 + x * 3] = b; }
  const raw = Buffer.concat(Array.from({ length: height }, () => row));
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0)),
  ]);
  fs.writeFileSync(file, png);
  return file;
}

// A valid PNG of exactly `bytes` bytes: a small image padded with a text chunk before IEND.
function sizedPng(dir, name, bytes, width = 64, height = 64) {
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, name);
  if (fs.existsSync(file) && fs.statSync(file).size === bytes) return file;
  const base = fs.readFileSync(solidPng(dir, `base-${name}`, [120, 120, 200], width, height));
  const iend = base.length - 12;
  const pad = bytes - base.length - 12;
  if (pad < 8) throw new Error('target size too small');
  const text = Buffer.concat([Buffer.from('Comment\0'), Buffer.alloc(pad - 8, 0x61)]);
  fs.writeFileSync(file, Buffer.concat([base.subarray(0, iend), chunk('tEXt', text), base.subarray(iend)]));
  return file;
}

// A 1x1 GIF (a valid image type the wallet QR does not accept).
function tinyGif(dir) {
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'tiny.gif');
  if (!fs.existsSync(file)) fs.writeFileSync(file, Buffer.from('R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==', 'base64'));
  return file;
}

// A GIF whose declared screen size is width x height (what image-size checks read).
function sizedGif(dir, width, height) {
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `gif-${width}x${height}.gif`);
  const gif = Buffer.from('R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==', 'base64');
  gif.writeUInt16LE(width, 6); gif.writeUInt16LE(height, 8);
  fs.writeFileSync(file, gif);
  return file;
}

module.exports = { solidPng, sizedPng, tinyGif, sizedGif };
