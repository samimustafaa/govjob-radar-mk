// Draws the app icons as PNG files with no image library: raw RGBA, then zlib.
import { deflateSync } from 'node:zlib'
import { mkdirSync, writeFileSync } from 'node:fs'

const SIZE = { 192: 192, 512: 512 }
const NAVY = [20, 49, 95]
const WHITE = [255, 255, 255]
const GREEN = [95, 206, 154]
const AMBER = [240, 163, 32]

function crc32(buffer) {
  let crc = 0xffffffff
  for (const byte of buffer) {
    crc ^= byte
    for (let i = 0; i < 8; i++) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1
  }
  return (crc ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const typeBuf = Buffer.from(type, 'ascii')
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])))
  return Buffer.concat([length, typeBuf, data, crc])
}

function encodePng(width, height, pixels) {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header[8] = 8
  header[9] = 6
  const raw = Buffer.alloc((width * 4 + 1) * height)
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0
    pixels.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4)
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

function mix(base, top, alpha) {
  return base.map((value, index) => Math.round(value * (1 - alpha) + top[index] * alpha))
}

function insideRoundedRect(x, y, size, radius) {
  const min = 0
  const max = size
  const cx = Math.min(Math.max(x, min + radius), max - radius)
  const cy = Math.min(Math.max(y, min + radius), max - radius)
  return (x - cx) ** 2 + (y - cy) ** 2 <= radius ** 2 && x >= min && x <= max && y >= min && y <= max
}

function draw(size, maskable) {
  const pixels = Buffer.alloc(size * size * 4)
  const scale = size / 512
  const center = size / 2
  const radius = 512 * scale * (maskable ? 0.3 : 0.28)
  const ringOuter = 150 * scale * (maskable ? 0.82 : 1)
  const ringInner = 92 * scale * (maskable ? 0.82 : 1)
  const dot = 26 * scale * (maskable ? 0.82 : 1)
  const amber = { x: center + 74 * scale * (maskable ? 0.82 : 1), y: center - 60 * scale * (maskable ? 0.82 : 1), r: 16 * scale }
  const samples = 3

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let color = [0, 0, 0]
      let alpha = 0
      for (let sy = 0; sy < samples; sy++) {
        for (let sx = 0; sx < samples; sx++) {
          const px = x + (sx + 0.5) / samples
          const py = y + (sy + 0.5) / samples
          let sample = [0, 0, 0, 0]
          const inShape = maskable || insideRoundedRect(px, py, size, radius)
          if (inShape) {
            sample = [...NAVY, 1]
            const d = Math.hypot(px - center, py - center)
            if (Math.abs(d - ringOuter) <= 9 * scale) sample = [...mix(NAVY, WHITE, 0.3), 1]
            if (Math.abs(d - ringInner) <= 7 * scale) sample = [...mix(NAVY, WHITE, 0.5), 1]
            const angle = Math.atan2(py - center, px - center)
            if (d < ringOuter && d > dot && angle >= -Math.PI / 2 && angle <= -Math.PI / 4) sample = [...GREEN, 1]
            if (d <= dot) sample = [...WHITE, 1]
            if (Math.hypot(px - amber.x, py - amber.y) <= amber.r) sample = [...AMBER, 1]
          }
          color = color.map((value, index) => value + sample[index])
          alpha += sample[3]
        }
      }
      const count = samples * samples
      const offset = (y * size + x) * 4
      pixels[offset] = Math.round(color[0] / count)
      pixels[offset + 1] = Math.round(color[1] / count)
      pixels[offset + 2] = Math.round(color[2] / count)
      pixels[offset + 3] = Math.round((alpha / count) * 255)
    }
  }
  return encodePng(size, size, pixels)
}

mkdirSync(new URL('../public/icons', import.meta.url), { recursive: true })
for (const size of Object.values(SIZE)) {
  writeFileSync(new URL(`../public/icons/icon-${size}.png`, import.meta.url), draw(size, false))
}
writeFileSync(new URL('../public/icons/icon-maskable-512.png', import.meta.url), draw(512, true))
writeFileSync(new URL('../public/icons/apple-touch-icon.png', import.meta.url), draw(180, false))
console.log('icons written')
