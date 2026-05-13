const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const {
  extractUsageFromLine,
  readLatestCodexUsage,
} = require("../plugin/lib/usageReader");

test("extractUsageFromLine returns only usage fields from token_count events", () => {
  const line = JSON.stringify({
    timestamp: "2026-05-12T08:18:03.342Z",
    type: "event_msg",
    payload: {
      type: "token_count",
      info: {
        total_token_usage: {
          input_tokens: 169681,
          cached_input_tokens: 35840,
          output_tokens: 3343,
          reasoning_output_tokens: 2364,
          total_tokens: 173024,
        },
        last_token_usage: {
          input_tokens: 44594,
          cached_input_tokens: 30080,
          output_tokens: 688,
          reasoning_output_tokens: 450,
          total_tokens: 45282,
        },
      },
      rate_limits: {
        primary: {
          used_percent: 51,
          window_minutes: 10080,
          resets_at: 1779070416,
        },
      },
    },
    message: "private text that must not be returned",
  });

  const usage = extractUsageFromLine(line, "sample.jsonl");

  assert.deepEqual(usage, {
    timestamp: "2026-05-12T08:18:03.342Z",
    file: "sample.jsonl",
    usedPercent: 51,
    resetAt: 1779070416,
    windowMinutes: 10080,
    total: {
      inputTokens: 169681,
      cachedInputTokens: 35840,
      outputTokens: 3343,
      reasoningOutputTokens: 2364,
      totalTokens: 173024,
    },
    last: {
      inputTokens: 44594,
      cachedInputTokens: 30080,
      outputTokens: 688,
      reasoningOutputTokens: 450,
      totalTokens: 45282,
    },
  });
});

test("readLatestCodexUsage selects the newest token_count event from session files", async () => {
  const codexDir = fs.mkdtempSync(path.join(os.tmpdir(), "codex-usage-"));
  const sessionDir = path.join(codexDir, "sessions", "2026", "05", "12");
  fs.mkdirSync(sessionDir, { recursive: true });

  fs.writeFileSync(
    path.join(sessionDir, "old.jsonl"),
    JSON.stringify({
      timestamp: "2026-05-12T01:00:00.000Z",
      type: "event_msg",
      payload: {
        type: "token_count",
        info: { total_token_usage: { total_tokens: 10 } },
        rate_limits: { primary: { used_percent: 20 } },
      },
    }),
    "utf8",
  );

  fs.writeFileSync(
    path.join(sessionDir, "new.jsonl"),
    [
      JSON.stringify({ timestamp: "2026-05-12T01:30:00.000Z", type: "event_msg", payload: { type: "other" } }),
      JSON.stringify({
        timestamp: "2026-05-12T02:00:00.000Z",
        type: "event_msg",
        payload: {
          type: "token_count",
          info: { total_token_usage: { input_tokens: 25, total_tokens: 40 } },
          rate_limits: { primary: { used_percent: 63, resets_at: 1779070416 } },
        },
      }),
    ].join("\n"),
    "utf8",
  );

  const usage = await readLatestCodexUsage({ codexPath: codexDir });

  assert.equal(usage.usedPercent, 63);
  assert.equal(usage.total.totalTokens, 40);
  assert.equal(usage.total.inputTokens, 25);
  assert.equal(usage.resetAt, 1779070416);
  assert.match(usage.file, /new\.jsonl$/);
});
