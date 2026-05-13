"use strict";

const { defaultCodexPath } = require("./usageReader");

const DEFAULT_SETTINGS = {
  refreshSeconds: 60,
  warnThreshold: 70,
  dangerThreshold: 90,
  showResetTime: true,
  codexPath: defaultCodexPath(),
};

function clamp(number, min, max) {
  return Math.min(max, Math.max(min, number));
}

function normalizeSettings(settings = {}) {
  const dangerThreshold = clamp(Number(settings.dangerThreshold ?? DEFAULT_SETTINGS.dangerThreshold) || 90, 1, 100);
  const warnThreshold = clamp(
    Number(settings.warnThreshold ?? DEFAULT_SETTINGS.warnThreshold) || 70,
    0,
    dangerThreshold - 1,
  );

  return {
    refreshSeconds: clamp(Number(settings.refreshSeconds ?? DEFAULT_SETTINGS.refreshSeconds) || 60, 10, 3600),
    warnThreshold,
    dangerThreshold,
    showResetTime: settings.showResetTime === false ? false : true,
    codexPath: typeof settings.codexPath === "string" && settings.codexPath.trim()
      ? settings.codexPath.trim()
      : DEFAULT_SETTINGS.codexPath,
  };
}

function formatResetDate(resetAt, now) {
  if (!resetAt) {
    return null;
  }

  const date = new Date(resetAt * 1000);
  if (Number.isNaN(date.getTime()) || date < now) {
    return null;
  }

  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${month}/${day}`;
}

function buildDisplayState(usage, options = {}) {
  if (!usage) {
    return {
      status: "error",
      title: "无数据",
      color: "#6B7280",
      message: options.error || "No usage data available",
    };
  }

  const settings = normalizeSettings(options);
  const usedPercent = clamp(Math.round(Number(usage.usedPercent) || 0), 0, 100);
  const remaining = 100 - usedPercent;
  const now = options.now || new Date();
  const resetDate = settings.showResetTime ? formatResetDate(usage.resetAt, now) : null;

  let status = "normal";
  let color = "#00A884";
  let lines = [`${remaining}%`, "left"];

  if (usedPercent >= settings.dangerThreshold) {
    status = "danger";
    color = "#D92D20";
    lines = ["快满了", `${remaining}%`, "left"];
  } else if (usedPercent >= settings.warnThreshold) {
    status = "warning";
    color = "#F2B705";
    lines = ["注意", `${remaining}%`, "left"];
  }

  if (resetDate) {
    lines.push(resetDate);
  }

  return {
    status,
    title: lines.join("\n"),
    color,
    usedPercent,
    remainingPercent: remaining,
    resetDate,
    message: `${remaining}% remaining; ${usedPercent}% used`,
    totals: {
      totalTokens: usage.total?.totalTokens || 0,
      lastTokens: usage.last?.totalTokens || 0,
    },
  };
}

module.exports = {
  DEFAULT_SETTINGS,
  buildDisplayState,
  normalizeSettings,
};
