import { crc32, deflateSync, inflateSync } from "node:zlib";
import type { Page } from "./page.ts";

const sizes = { desktop: [1280, 800], mobile: [390, 844] } as const;
const baselines = new WeakMap<Page, Map<string, string>>();

export function discardBaseline(page: Page) {
  baselines.delete(page);
}

export async function visualReview(
  page: Page,
  phase: string,
  viewport: string,
  check: () => void,
) {
  if (phase !== "before" && phase !== "after")
    throw new Error("Expected before or after");
  if (viewport !== "desktop" && viewport !== "mobile")
    throw new Error("Expected desktop or mobile");
  const [width, height] = sizes[viewport];
  const frames = baselines.get(page) ?? new Map<string, string>();
  const before = frames.get(viewport);
  if (phase === "after" && !before)
    throw new Error("Capture before on this page and viewport first");
  await page.send("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: 1,
    mobile: false,
  });
  check();
  // Background tabs can suspend animation frames indefinitely.
  await page.send("Page.getLayoutMetrics");
  const { data } = await page.send("Page.captureScreenshot", { format: "png" });
  check();
  if (phase === "before") {
    frames.set(viewport, data);
    baselines.set(page, frames);
    return { label: "Punto de partida guardado", width, height };
  }
  const left = decodeCapture(before!, width, height);
  const right = decodeCapture(data, width, height);
  if (left.channels !== right.channels)
    throw new Error("Screenshot formats differ");
  const stride = width * left.channels;
  const rows = Buffer.alloc(height * (1 + 2 * stride));
  for (let y = 0; y < height; y++) {
    const offset = y * (1 + 2 * stride) + 1;
    left.pixels.copy(rows, offset, y * stride, (y + 1) * stride);
    right.pixels.copy(rows, offset + stride, y * stride, (y + 1) * stride);
  }
  left.header.writeUInt32BE(width * 2);
  const png = Buffer.concat([
    left.signature,
    chunk("IHDR", left.header),
    chunk("IDAT", deflateSync(rows, { level: 1 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
  return {
    label: "Antes (izquierda) y después (derecha)",
    data: png.toString("base64"),
  };
}

function chunk(name: string, body: Buffer) {
  const output = Buffer.alloc(12 + body.length);
  output.writeUInt32BE(body.length);
  output.write(name, 4);
  body.copy(output, 8);
  output.writeUInt32BE(crc32(output.subarray(4, -4)), output.length - 4);
  return output;
}

// CDP emits non-interlaced, eight-bit RGB or RGBA screenshots.
function decodeCapture(data: string, width: number, height: number) {
  const png = Buffer.from(data, "base64");
  const header = Buffer.from(png.subarray(16, 29));
  if (
    header.readUInt32BE(0) !== width ||
    header.readUInt32BE(4) !== height ||
    header[8] !== 8 ||
    ![2, 6].includes(header[9]) ||
    header[12] !== 0
  )
    throw new Error("Unexpected Chromium screenshot format");
  const channels = header[9] === 2 ? 3 : 4;
  const parts: Buffer[] = [];
  for (let pos = 8; pos + 12 <= png.length;) {
    const length = png.readUInt32BE(pos);
    if (png.toString("ascii", pos + 4, pos + 8) === "IDAT")
      parts.push(png.subarray(pos + 8, pos + 8 + length));
    pos += 12 + length;
  }
  const stride = width * channels;
  const raw = inflateSync(Buffer.concat(parts), {
    maxOutputLength: (stride + 1) * height,
  });
  if (raw.length !== (stride + 1) * height)
    throw new Error("Incomplete Chromium capture");
  const pixels = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const row = y * (stride + 1);
    const filter = raw[row];
    if (filter > 4) throw new Error("Unknown PNG filter");
    for (let x = 0; x < stride; x++) {
      const i = y * stride + x;
      const a = x >= channels ? pixels[i - channels] : 0;
      const b = y ? pixels[i - stride] : 0;
      const c = y && x >= channels ? pixels[i - stride - channels] : 0;
      let predictor = 0;
      switch (filter) {
        case 1:
          predictor = a;
          break;
        case 2:
          predictor = b;
          break;
        case 3:
          predictor = (a + b) >>> 1;
          break;
        case 4: {
          const p = a + b - c,
            pa = Math.abs(p - a),
            pb = Math.abs(p - b),
            pc = Math.abs(p - c);
          predictor = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
        }
      }
      pixels[i] = raw[row + 1 + x] + predictor;
    }
  }
  return { signature: png.subarray(0, 8), header, channels, pixels };
}
