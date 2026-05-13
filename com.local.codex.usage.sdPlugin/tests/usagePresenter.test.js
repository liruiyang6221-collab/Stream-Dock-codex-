const test = require("node:test");
const assert = require("node:assert/strict");

const {
  buildDisplayState,
  normalizeSettings,
} = require("../plugin/lib/usagePresenter");

test("buildDisplayState shows remaining percentage in the normal state", () => {
  const state = buildDisplayState(
    { usedPercent: 51, resetAt: 1779070416, total: { totalTokens: 173024 }, last: { totalTokens: 45282 } },
    { showResetTime: true, now: new Date("2026-05-12T08:00:00Z") },
  );

  assert.equal(state.status, "normal");
  assert.equal(state.title, "49%\nleft\n05/18");
  assert.equal(state.color, "#00A884");
});

test("buildDisplayState warns with text when usage reaches the warning threshold", () => {
  const state = buildDisplayState(
    { usedPercent: 75, resetAt: 1779070416, total: { totalTokens: 1 }, last: { totalTokens: 1 } },
    { warnThreshold: 70, dangerThreshold: 90, showResetTime: false },
  );

  assert.equal(state.status, "warning");
  assert.equal(state.title, "注意\n25%\nleft");
  assert.equal(state.color, "#F2B705");
});

test("buildDisplayState shows danger text when usage reaches the danger threshold", () => {
  const state = buildDisplayState(
    { usedPercent: 93, resetAt: 1779070416, total: { totalTokens: 1 }, last: { totalTokens: 1 } },
    { warnThreshold: 70, dangerThreshold: 90, showResetTime: false },
  );

  assert.equal(state.status, "danger");
  assert.equal(state.title, "快满了\n7%\nleft");
  assert.equal(state.color, "#D92D20");
});

test("buildDisplayState returns a readable error state", () => {
  const state = buildDisplayState(null, { error: "No token_count events found" });

  assert.equal(state.status, "error");
  assert.equal(state.title, "无数据");
  assert.equal(state.color, "#6B7280");
  assert.equal(state.message, "No token_count events found");
});

test("normalizeSettings clamps refresh and thresholds to safe values", () => {
  const settings = normalizeSettings({
    refreshSeconds: 2,
    warnThreshold: 95,
    dangerThreshold: 80,
    showResetTime: false,
    codexPath: "C:\\Users\\LENOVO\\.codex",
  });

  assert.equal(settings.refreshSeconds, 10);
  assert.equal(settings.warnThreshold, 79);
  assert.equal(settings.dangerThreshold, 80);
  assert.equal(settings.showResetTime, false);
  assert.equal(settings.codexPath, "C:\\Users\\LENOVO\\.codex");
});
