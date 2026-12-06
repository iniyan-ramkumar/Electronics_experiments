// Dependency-free PNG icon generator (power symbol on a gradient tile).
import { deflateSync } from 'node:zlib'
import { writeFileSync, mkdirSync } from 'node:fs'

const crcTable = new Uint32Array(256).map((_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
const crc = (buf) => {
  let c = 0xffffffff
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
const chunk = (type, data) => {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length)
  const td = Buffer.concat([Buffer.from(type), data])
  const c = Buffer.alloc(4); c.writeUInt32BE(crc(td))
  return Buffer.concat([len, td, c])
}

function render(size, { rounded, scale }) {
  const SS = 3
  const raw = Buffer.alloc((size * 4 + 1) * size)
  const mix = (a, b, t) => a + (b - a) * t
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0, a = 0
      for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
        const u = (x + (sx + 0.5) / SS) / size, v = (y + (sy + 0.5) / SS) / size
        // tile coverage
        let inTile = true
        if (rounded) {
          const rad = 0.22, cx = Math.min(Math.max(u, rad), 1 - rad), cy = Math.min(Math.max(v, rad), 1 - rad)
          inTile = (u - cx) ** 2 + (v - cy) ** 2 <= rad * rad
        }
        if (!inTile) continue
        const t = (u + v) / 2
        let pr = mix(56, 99, t), pg = mix(189, 102, t), pb = mix(248, 241, t)
        // power symbol, centred, in 0..1 space
        const px = (u - 0.5) / scale, py = (v - 0.5) / scale
        const d = Math.hypot(px, py)
        const ang = Math.atan2(px, -py) // 0 at top
        const ring = Math.abs(d - 0.25) <= 0.039 && Math.abs(ang) > 0.62
        const bar = Math.abs(px) <= 0.039 && py >= -0.32 && py <= -0.02
        if (ring || bar) { pr = pg = pb = 255 }
        r += pr; g += pg; b += pb; a += 255
      }
      const n = SS * SS, o = y * (size * 4 + 1) + 1 + x * 4
      const cov = a / 255
      raw[o] = cov ? Math.round(r / cov) : 0
      raw[o + 1] = cov ? Math.round(g / cov) : 0
      raw[o + 2] = cov ? Math.round(b / cov) : 0
      raw[o + 3] = Math.round((cov / n) * 255)
    }
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0)),
  ])
}

mkdirSync('public', { recursive: true })
writeFileSync('public/icon-192.png', render(192, { rounded: true, scale: 1 }))
writeFileSync('public/icon-512.png', render(512, { rounded: true, scale: 1 }))
writeFileSync('public/icon-maskable-512.png', render(512, { rounded: false, scale: 0.8 }))
writeFileSync('public/apple-touch-icon.png', render(180, { rounded: false, scale: 0.9 }))
console.log('Icons written to public/')
