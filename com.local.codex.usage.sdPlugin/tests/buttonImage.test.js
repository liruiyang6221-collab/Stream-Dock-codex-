const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const { CodexUsagePlugin } = require("../plugin/app");
const { createButtonImage } = require("../plugin/lib/buttonImage");

function dataUrlBuffer(dataUrl) {
  assert.match(dataUrl, /^data:image\/png;base64,/);
  return Buffer.from(dataUrl.replace(/^data:image\/png;base64,/, ""), "base64");
}

function pngSize(buffer) {
  assert.equal(buffer.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  assert.equal(buffer.subarray(12, 16).toString("ascii"), "IHDR");
  return {
    width: buffer.readUInt32BE(16),
    height: buffer.readUInt32BE(20),
  };
}

test("createButtonImage returns a 144x144 PNG data URL", () => {
  const image = createButtonImage({
    status: "danger",
    color: "#D92D20",
    remainingPercent: 8,
    resetDate: "05/18",
  });

  const buffer = dataUrlBuffer(image);
  assert.deepEqual(pngSize(buffer), { width: 144, height: 144 });
  assert.ok(buffer.length > 1000);
});

test("createButtonImage renders different images for usage states", () => {
  const normal = createButtonImage({ status: "normal", color: "#00A884", remainingPercent: 49, resetDate: "05/18" });
  const warning = createButtonImage({ status: "warning", color: "#F2B705", remainingPercent: 29, resetDate: "05/18" });
  const danger = createButtonImage({ status: "danger", color: "#D92D20", remainingPercent: 8, resetDate: "05/18" });
  const error = createButtonImage({ status: "error", color: "#6B7280", message: "No data" });

  assert.notEqual(normal, warning);
  assert.notEqual(warning, danger);
  assert.notEqual(danger, error);
});

test("refresh sends a PNG image and clears the title layer", async () => {
  const codexDir = fs.mkdtempSync(path.join(os.tmpdir(), "codex-refresh-"));
  const sessionDir = path.join(codexDir, "sessions", "2026", "05", "12");
  fs.mkdirSync(sessionDir, { recursive: true });
  fs.writeFileSync(
    path.join(sessionDir, "sample.jsonl"),
    JSON.stringify({
      timestamp: "2026-05-12T03:00:00.000Z",
      type: "event_msg",
      payload: {
        type: "token_count",
        info: {
          total_token_usage: { total_tokens: 100 },
          last_token_usage: { total_tokens: 20 },
        },
        rate_limits: {
          primary: { used_percent: 92, resets_at: 1779070416, window_minutes: 10080 },
        },
      },
    }),
    "utf8",
  );

  const plugin = Object.create(CodexUsagePlugin.prototype);
  plugin.contexts = new Map([
    [
      "ctx1",
      {
        settings: {
          codexPath: codexDir,
          refreshSeconds: 60,
          warnThreshold: 70,
          dangerThreshold: 90,
          showResetTime: true,
        },
        timer: null,
        lastState: null,
      },
    ],
  ]);
  const sent = [];
  plugin.setTitle = (context, title) => sent.push(["title", context, title]);
  plugin.setImage = (context, image) => sent.push(["image", context, image]);
  plugin.sendToInspector = () => {};

  await plugin.refresh("ctx1");

  assert.deepEqual(sent[0], ["title", "ctx1", ""]);
  assert.equal(sent[1][0], "image");
  assert.match(sent[1][2], /^data:image\/png;base64,/);
  assert.deepEqual(pngSize(dataUrlBuffer(sent[1][2])), { width: 144, height: 144 });
});
