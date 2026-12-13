import { deflateSync, inflateSync } from "node:zlib"

/*
 * Minimal PNG read/write for the night-lights static frame (server only,
 * node:zlib, no dependency). Reads 8-bit, non-interlaced PNGs of colour type
 * 0 (grey), 2 (RGB), 4 (grey + alpha) or 6 (RGBA) and keeps the first channel:
 * the frame atlases are 8-bit greyscale (FRAMES.md). Writes 8-bit grey +
 * alpha (colour type 4) and RGB (colour type 2, the poster frames).
 */

export type Grey = { width: number; height: number; data: Uint8Array }

const SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
const CHANNELS: Record<number, number> = { 0: 1, 2: 3, 4: 2, 6: 4 }

export function readGrey(buf: Buffer): Grey {
  if (!buf.subarray(0, 8).equals(SIG)) throw new Error("not a PNG")
  let pos = 8
  let width = 0
  let height = 0
  let channels = 1
  const idat: Buffer[] = []
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos)
    const type = buf.toString("latin1", pos + 4, pos + 8)
    const body = buf.subarray(pos + 8, pos + 8 + len)
    if (type === "IHDR") {
      width = body.readUInt32BE(0)
      height = body.readUInt32BE(4)
      const depth = body[8]
      const colour = body[9]
      if (depth !== 8 || !(colour in CHANNELS) || body[12] !== 0)
        throw new Error(`unsupported PNG (depth ${depth}, colour ${colour}, interlace ${body[12]})`)
      channels = CHANNELS[colour]
    } else if (type === "IDAT") idat.push(body)
    else if (type === "IEND") break
    pos += 12 + len
  }
  const raw = inflateSync(Buffer.concat(idat))
  const stride = width * channels
  const out = new Uint8Array(width * height)
  let prev = new Uint8Array(stride)
  let cur = new Uint8Array(stride)
  for (let y = 0; y < height; y++) {
    const f = raw[y * (stride + 1)]
    const row = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1))
    for (let i = 0; i < stride; i++) {
      const a = i >= channels ? cur[i - channels] : 0
      const b = prev[i]
      const c = i >= channels ? prev[i - channels] : 0
      let v = row[i]
      if (f === 1) v += a
      else if (f === 2) v += b
      else if (f === 3) v += (a + b) >> 1
      else if (f === 4) {
        const p = a + b - c
        const pa = Math.abs(p - a)
        const pb = Math.abs(p - b)
        const pc = Math.abs(p - c)
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c
      }
      cur[i] = v & 255
    }
    for (let x = 0; x < width; x++) out[y * width + x] = cur[x * channels]
    ;[prev, cur] = [cur, prev]
  }
  return { width, height, data: out }
}

const CRC = new Uint32Array(256).map((_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
function crc32(b: Buffer) {
  let c = 0xffffffff
  for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
function chunk(type: string, data: Buffer) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const td = Buffer.concat([Buffer.from(type, "latin1"), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(td))
  return Buffer.concat([len, td, crc])
}

/** Encode width × height grey + alpha pixels (interleaved, 2 bytes each) as a PNG. */
export function writeGreyAlpha(width: number, height: number, ga: Uint8Array): Buffer {
  const stride = width * 2
  const raw = Buffer.alloc((stride + 1) * height)
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0
    raw.set(ga.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1)
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8
  ihdr[9] = 4
  return Buffer.concat([SIG, chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))])
}

/**
 * Encode width × height RGB pixels (interleaved, 3 bytes each) as a PNG, each
 * row with the Paeth filter (smooth fields compress far better).
 */
export function writeRGB(width: number, height: number, rgb: Uint8Array): Buffer {
  const stride = width * 3
  const raw = Buffer.alloc((stride + 1) * height)
  for (let y = 0; y < height; y++) {
    const o = y * (stride + 1)
    const row = y * stride
    raw[o] = 4
    for (let i = 0; i < stride; i++) {
      const a = i >= 3 ? rgb[row + i - 3] : 0
      const b = y > 0 ? rgb[row - stride + i] : 0
      const c = i >= 3 && y > 0 ? rgb[row - stride + i - 3] : 0
      const p = a + b - c
      const pa = Math.abs(p - a)
      const pb = Math.abs(p - b)
      const pc = Math.abs(p - c)
      raw[o + 1 + i] = (rgb[row + i] - (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 255
    }
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8
  ihdr[9] = 2
  return Buffer.concat([SIG, chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))])
}
