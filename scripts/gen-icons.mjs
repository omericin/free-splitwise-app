import { deflateSync } from "node:zlib";
import { writeFileSync, mkdirSync } from "node:fs";

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function png(width, height, rgba) {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0;
    rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  }
  return Buffer.concat([
    sig,
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function hex(c) {
  return [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
}

function drawIcon(size, { maskable = false } = {}) {
  const [bgR, bgG, bgB] = hex("#059669");
  const s = size;
  const buf = Buffer.alloc(s * s * 4);
  const radius = maskable ? 0 : s * 0.2;
  const scale = maskable ? 0.72 : 1;

  const cx1 = s * 0.395;
  const cx2 = s * 0.605;
  const cy = s * 0.5;
  const r = s * 0.185 * scale;

  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const i = (y * s + x) * 4;
      let inside = true;
      if (!maskable) {
        const dx = Math.max(radius - x, x - (s - radius), 0);
        const dy = Math.max(radius - y, y - (s - radius), 0);
        inside = dx * dx + dy * dy <= radius * radius;
      }
      if (!inside) {
        buf[i] = 0;
        buf[i + 1] = 0;
        buf[i + 2] = 0;
        buf[i + 3] = 0;
        continue;
      }
      const d1 = Math.hypot(x - cx1, y - cy);
      const d2 = Math.hypot(x - cx2, y - cy);
      const inCircle = d1 <= r || d2 <= r;
      buf[i] = inCircle ? 255 : bgR;
      buf[i + 1] = inCircle ? 255 : bgG;
      buf[i + 2] = inCircle ? 255 : bgB;
      buf[i + 3] = 255;
    }
  }
  return png(s, s, buf);
}

mkdirSync("public/icons", { recursive: true });
writeFileSync("public/icons/icon-192.png", drawIcon(192));
writeFileSync("public/icons/icon-512.png", drawIcon(512));
writeFileSync("public/icons/maskable-512.png", drawIcon(512, { maskable: true }));
writeFileSync("app/icon.png", drawIcon(512));
writeFileSync("app/apple-icon.png", drawIcon(180));
console.log("icons generated");
