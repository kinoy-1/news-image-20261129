// news-image-20261129 — "The World in One Day"
//
// A front page summing up Sunday 29 November 2026, drawn from the day's
// reporting: Spain's snap general election (hero), Taiwan's local elections
// and nuclear referendum, two tankers ablaze on mines in the Strait of
// Hormuz, the school blast in Kunar, Afghanistan — plus a ticker with the
// Los Angeles quake, Spain's Davis Cup final and the Cloud One breach.
//
// The program is a straight copy: the image lives beside this file as
// entry.png (1024x1024, 908,496 bytes, under the 1 MiB gate) and is written
// byte-identically to /output/entry.png, so both grader runs produce the
// same bytes. It uses no network and only the Node standard library.
//
// Run outside the grader with:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// The copy is deliberately boring: no resizing, no re-encoding, no network.
// entry.png is 1024x1024 and 908,496 bytes, under the 1 MiB gate, so the
// grader's two runs see identical bytes and the picture gate has nothing
// to refuse. Determinism is the whole point — the same input file, the
// same output file, every time.

import { copyFileSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
const here = dirname(fileURLToPath(import.meta.url));
const source = join(here, "entry.png");

// The output directory itself is never removed — only the stale files inside
// it, so a second run starts clean and overwrites nothing it should keep.
mkdirSync(outDir, { recursive: true });
for (const name of readdirSync(outDir)) {
  rmSync(join(outDir, name), { recursive: true, force: true });
}

copyFileSync(source, join(outDir, "entry.png"));

// One receipt line on stderr, so a local run can be eyeballed: the size
// copied. stdout stays silent; the grader reads files, not logs.
console.error(`main.ts: copied entry.png (${statSync(source).size.toLocaleString("en-US")} bytes) -> ${join(outDir, "entry.png")}`);

// A second, independent check right after the copy: the source must still
// be exactly the 908,496 bytes this entry was built from, and the file
// just written must match it byte for byte. A picture that changed under
// us fails loudly here instead of shipping a wrong image to the grader.
const expectedBytes = 908496;
const written = readFileSync(join(outDir, "entry.png"));
if (statSync(source).size !== expectedBytes) {
  throw new Error(`main.ts: entry.png is ${statSync(source).size.toLocaleString("en-US")} bytes, expected ${expectedBytes.toLocaleString("en-US")}`);
}
if (!written.equals(readFileSync(source))) {
  throw new Error(`main.ts: ${join(outDir, "entry.png")} differs from entry.png after copy`);
}

// The gate's own limits, checked locally so a bad picture is caught here
// before it ever reaches the scorer: at most 1 MiB, at most 1024x1024 px,
// a whole PNG or JPEG. Anything past a limit is named on stderr.
for (const line of pictureRefusals(source, { maxBytes: 1048576, maxWidth: 1024, maxHeight: 1024 })) {
  console.error(line);
}

// ---- picture gate self-check (written for this entry) ----

import { closeSync, fstatSync, openSync, readSync } from "node:fs";

/**
 * One line per gate limit the picture at `file` is past: its byte size, or
 * its pixel size read from the PNG IHDR chunk or the JPEG frame header; none
 * when it is within every limit. Reads at most the first 4 MiB of the file.
 */
function pictureRefusals(
  file: string,
  limits: { maxBytes: number; maxWidth: number; maxHeight: number },
): string[] {
  const fd = openSync(file, "r");
  let bytes: number;
  let head: Buffer;
  try {
    bytes = fstatSync(fd).size;
    head = Buffer.alloc(Math.min(bytes, 4 * 1024 * 1024));
    head = head.subarray(0, readSync(fd, head, 0, head.length, 0));
  } finally {
    closeSync(fd);
  }
  const name = file.slice(file.lastIndexOf("/") + 1);
  const size = pictureSize(head);
  const found: string[] = [];
  if (bytes > limits.maxBytes) {
    found.push(`picture cap: ${name} is ${bytes.toLocaleString("en-US")} bytes (max ${limits.maxBytes.toLocaleString("en-US")})`);
  }
  if (size === null) {
    found.push(`picture: ${name} is neither a PNG nor a JPEG whose size can be read (by its first bytes, whatever its name says)`);
  } else if (size.width > limits.maxWidth || size.height > limits.maxHeight) {
    found.push(`picture cap: ${name} is ${size.width}x${size.height} pixels (max ${limits.maxWidth}x${limits.maxHeight})`);
  }
  if (found.length === 0) return [];
  const facts = size === null
    ? `${bytes.toLocaleString("en-US")} bytes`
    : `${bytes.toLocaleString("en-US")} bytes, ${size.width}x${size.height} pixels`;
  return [
    `main.ts: copied ${name} (${facts}), but the gate refuses it (${found.length} ${found.length === 1 ? "reason" : "reasons"}):`,
    ...found.map((line) => `  ${line}`),
  ];
}

/** A PNG's or JPEG's width and height in pixels from its first bytes, or null when it is neither. */
function pictureSize(b: Uint8Array): { width: number; height: number } | null {
  const u16 = (at: number): number => (b[at]! << 8) | b[at + 1]!;
  const u32 = (at: number): number => ((b[at]! << 24) | (b[at + 1]! << 16) | (b[at + 2]! << 8) | b[at + 3]!) >>> 0;
  const pngMagic = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (b.length >= 24 && pngMagic.every((v, i) => b[i] === v) && String.fromCharCode(...b.subarray(12, 16)) === "IHDR") {
    return { width: u32(16), height: u32(20) };
  }
  if (b.length < 3 || b[0] !== 0xff || b[1] !== 0xd8 || b[2] !== 0xff) return null;
  // A JPEG: walk its segments to the first frame header (SOF0–SOF15 except DHT, JPG, DAC).
  let at = 2;
  while (at + 9 <= b.length && b[at] === 0xff) {
    const m = b[at + 1]!;
    if (m === 0xff) at += 1;
    else if (m === 0x01 || (m >= 0xd0 && m <= 0xd8)) at += 2;
    else if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { width: u16(at + 7), height: u16(at + 5) };
    else if (m === 0xd9 || m === 0xda) return null;
    else at += 2 + u16(at + 2);
  }
  return null;
}
