"use strict";

const fs = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");

function defaultCodexPath() {
  return process.env.CODEX_HOME || path.join(os.homedir(), ".codex");
}

function toNumber(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function normalizeTokenUsage(value) {
  const source = value && typeof value === "object" ? value : {};
  return {
    inputTokens: toNumber(source.input_tokens),
    cachedInputTokens: toNumber(source.cached_input_tokens),
    outputTokens: toNumber(source.output_tokens),
    reasoningOutputTokens: toNumber(source.reasoning_output_tokens),
    totalTokens: toNumber(source.total_tokens),
  };
}

function extractUsageFromLine(line, file) {
  if (!line.includes('"token_count"')) {
    return null;
  }

  let event;
  try {
    event = JSON.parse(line);
  } catch {
    return null;
  }

  if (event?.type !== "event_msg" || event?.payload?.type !== "token_count") {
    return null;
  }

  const primary = event.payload.rate_limits?.primary || {};
  const info = event.payload.info || {};

  return {
    timestamp: event.timestamp || null,
    file,
    usedPercent: toNumber(primary.used_percent),
    resetAt: primary.resets_at == null ? null : toNumber(primary.resets_at, null),
    windowMinutes: primary.window_minutes == null ? null : toNumber(primary.window_minutes, null),
    total: normalizeTokenUsage(info.total_token_usage),
    last: normalizeTokenUsage(info.last_token_usage),
  };
}

async function collectJsonlFiles(dir) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...await collectJsonlFiles(fullPath));
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith(".jsonl")) {
      files.push(fullPath);
    }
  }

  return files;
}

function compareUsage(a, b) {
  const aTime = Date.parse(a.timestamp || "") || 0;
  const bTime = Date.parse(b.timestamp || "") || 0;
  return aTime - bTime;
}

async function readLatestCodexUsage(options = {}) {
  const codexPath = options.codexPath || defaultCodexPath();
  const sessionsPath = path.join(codexPath, "sessions");

  let files;
  try {
    files = await collectJsonlFiles(sessionsPath);
  } catch (error) {
    throw new Error(`Cannot read Codex sessions at ${sessionsPath}: ${error.message}`);
  }

  let latest = null;
  for (const file of files) {
    let content;
    try {
      content = await fs.readFile(file, "utf8");
    } catch {
      continue;
    }

    for (const line of content.split(/\r?\n/)) {
      const usage = extractUsageFromLine(line, file);
      if (usage && (!latest || compareUsage(latest, usage) < 0)) {
        latest = usage;
      }
    }
  }

  if (!latest) {
    throw new Error("No token_count events found");
  }

  return latest;
}

module.exports = {
  collectJsonlFiles,
  defaultCodexPath,
  extractUsageFromLine,
  readLatestCodexUsage,
};
