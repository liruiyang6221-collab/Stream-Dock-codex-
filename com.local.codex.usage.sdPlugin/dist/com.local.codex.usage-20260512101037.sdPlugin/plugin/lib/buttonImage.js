"use strict";

const zlib = require("node:zlib");

const WIDTH = 144;
const HEIGHT = 144;

const FONT = {
  "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00010", "00100", "01000", "11111"],
  "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "6": ["00110", "01000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00010", "01100"],
  "%": ["11001", "11010", "00010", "00100", "01000", "01011", "10011"],
  "/": ["00001", "00010", "00010", "00100", "01000", "01000", "10000"],
  "A": ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  "D": ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  "E": ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  "F": ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  "I": ["11111", "00100", "00100", "00100", "00100", "00100", "11111"],
  "L": ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  "N": ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  "O": ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  "R": ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  "T": ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  "W": ["10001", "10001", "10001", "10101", "10101", "10101", "01010"],
};

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const typeBuffer = Buffer.from(type, "ascii");
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])));
  return Buffer.concat([length, typeBuffer, data, checksum]);
}

function parseColor(hex) {
  const value = String(hex || "#6B7280").replace("#", "");
  return {
    r: parseInt(value.slice(0, 2), 16),
    g: parseInt(value.slice(2, 4), 16),
    b: parseInt(value.slice(4, 6), 16),
  };
}

function createCanvas(color) {
  const background = parseColor(color);
  const pixels = Buffer.alloc(WIDTH * HEIGHT * 4);
  for (let index = 0; index < pixels.length; index += 4) {
    pixels[index] = background.r;
    pixels[index + 1] = background.g;
    pixels[index + 2] = background.b;
    pixels[index + 3] = 255;
  }
  return pixels;
}

function blendPixel(pixels, x, y, color, alpha = 1) {
  if (x < 0 || y < 0 || x >= WIDTH || y >= HEIGHT) {
    return;
  }
  const offset = (y * WIDTH + x) * 4;
  pixels[offset] = Math.round(pixels[offset] * (1 - alpha) + color.r * alpha);
  pixels[offset + 1] = Math.round(pixels[offset + 1] * (1 - alpha) + color.g * alpha);
  pixels[offset + 2] = Math.round(pixels[offset + 2] * (1 - alpha) + color.b * alpha);
  pixels[offset + 3] = 255;
}

function fillRect(pixels, x, y, width, height, color, alpha = 1) {
  for (let row = 0; row < height; row += 1) {
    for (let col = 0; col < width; col += 1) {
      blendPixel(pixels, x + col, y + row, color, alpha);
    }
  }
}

function fillCircle(pixels, cx, cy, radius, color, alpha = 1) {
  const radiusSquared = radius * radius;
  for (let y = cy - radius; y <= cy + radius; y += 1) {
    for (let x = cx - radius; x <= cx + radius; x += 1) {
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy <= radiusSquared) {
        blendPixel(pixels, x, y, color, alpha);
      }
    }
  }
}

function measureText(text, scale) {
  let width = 0;
  for (const char of text) {
    const glyph = FONT[char] || FONT["0"];
    width += glyph[0].length * scale + scale;
  }
  return Math.max(0, width - scale);
}

function drawText(pixels, text, x, y, scale, color) {
  let cursor = x;
  for (const char of text) {
    if (char === " ") {
      cursor += 2 * scale;
      continue;
    }
    const glyph = FONT[char] || FONT["0"];
    for (let row = 0; row < glyph.length; row += 1) {
      for (let col = 0; col < glyph[row].length; col += 1) {
        if (glyph[row][col] === "1") {
          fillRect(pixels, cursor + col * scale, y + row * scale, scale, scale, color);
        }
      }
    }
    cursor += glyph[0].length * scale + scale;
  }
}

function drawCenteredText(pixels, text, y, scale, color) {
  const normalized = String(text).toUpperCase();
  const x = Math.round((WIDTH - measureText(normalized, scale)) / 2);
  drawText(pixels, normalized, x, y, scale, color);
}

function stateLabel(state) {
  if (state.status === "danger") return "LOW";
  if (state.status === "warning") return "WARN";
  if (state.status === "error") return "NO DATA";
  return "LEFT";
}

function encodePng(pixels) {
  const raw = Buffer.alloc((WIDTH * 4 + 1) * HEIGHT);
  for (let y = 0; y < HEIGHT; y += 1) {
    const rowStart = y * (WIDTH * 4 + 1);
    raw[rowStart] = 0;
    pixels.copy(raw, rowStart + 1, y * WIDTH * 4, (y + 1) * WIDTH * 4);
  }

  const header = Buffer.alloc(13);
  header.writeUInt32BE(WIDTH, 0);
  header.writeUInt32BE(HEIGHT, 4);
  header[8] = 8;
  header[9] = 6;
  header[10] = 0;
  header[11] = 0;
  header[12] = 0;

  return Buffer.concat([
    Buffer.from("89504e470d0a1a0a", "hex"),
    chunk("IHDR", header),
    chunk("IDAT", zlib.deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function createButtonImage(state) {
  const pixels = createCanvas(state.color);
  const white = { r: 255, g: 255, b: 255 };
  const dark = { r: 0, g: 0, b: 0 };

  fillCircle(pixels, 72, 72, 58, white, 0.16);
  fillCircle(pixels, 72, 72, 49, dark, 0.26);

  const label = stateLabel(state);
  const percent = state.status === "error" ? "" : `${state.remainingPercent ?? 0}%`;
  const date = state.status === "error" ? "" : state.resetDate || "";

  if (state.status === "error") {
    drawCenteredText(pixels, "NO", 35, 8, white);
    drawCenteredText(pixels, "DATA", 78, 6, white);
  } else {
    drawCenteredText(pixels, label, 16, 5, white);
    drawCenteredText(pixels, percent, 52, percent.length <= 3 ? 6 : 5, white);
    if (date) {
      drawCenteredText(pixels, date, 106, 4, white);
    }
  }

  return `data:image/png;base64,${encodePng(pixels).toString("base64")}`;
}

module.exports = { createButtonImage, encodePng };
