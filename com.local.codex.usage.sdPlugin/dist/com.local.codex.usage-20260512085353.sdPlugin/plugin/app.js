"use strict";

const { createWebSocket } = require("./lib/localWebSocket");
const { readLatestCodexUsage } = require("./lib/usageReader");
const { buildDisplayState, normalizeSettings } = require("./lib/usagePresenter");

function parseArgs(argv) {
  const result = {};
  for (let index = 2; index < argv.length; index += 2) {
    const key = argv[index]?.replace(/^-/, "");
    if (key) {
      result[key] = argv[index + 1];
    }
  }
  return result;
}

function svgDataUri(color, status) {
  const label = status === "danger" ? "!" : status === "warning" ? "!" : "%";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144"><rect width="144" height="144" rx="24" fill="${color}"/><circle cx="72" cy="72" r="48" fill="rgba(255,255,255,0.18)"/><text x="72" y="88" text-anchor="middle" font-family="Arial, sans-serif" font-size="58" font-weight="700" fill="#fff">${label}</text></svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

class CodexUsagePlugin {
  constructor(options) {
    this.options = options;
    this.uuid = options.pluginUUID;
    this.registerEvent = options.registerEvent;
    this.contexts = new Map();
    this.ws = createWebSocket(`ws://127.0.0.1:${options.port}`);
    this.ws.onopen = () => this.register();
    this.ws.onmessage = (event) => this.handleMessage(event.data);
    this.ws.onerror = (error) => console.error("[codex-usage]", error.message || error);
  }

  register() {
    this.sendRaw({ event: this.registerEvent, uuid: this.uuid });
  }

  sendRaw(message) {
    this.ws.send(JSON.stringify(message));
  }

  send(event, context, payload = {}) {
    this.sendRaw({ event, context, payload });
  }

  setTitle(context, title) {
    this.send("setTitle", context, { title, target: 0 });
  }

  setImage(context, image) {
    this.send("setImage", context, { image, target: 0 });
  }

  setSettings(context, settings) {
    this.send("setSettings", context, settings);
  }

  sendToInspector(context, payload) {
    this.send("sendToPropertyInspector", context, payload);
  }

  handleMessage(data) {
    let message;
    try {
      message = JSON.parse(data);
    } catch {
      return;
    }

    const context = message.context;
    if (!context) {
      return;
    }

    if (message.event === "willAppear") {
      this.startContext(context, message.payload?.settings);
    } else if (message.event === "willDisappear") {
      this.stopContext(context);
    } else if (message.event === "keyDown") {
      this.refresh(context);
    } else if (message.event === "didReceiveSettings") {
      this.updateSettings(context, message.payload?.settings);
    } else if (message.event === "sendToPlugin") {
      this.updateSettings(context, message.payload);
      this.refresh(context);
    } else if (message.event === "propertyInspectorDidAppear") {
      const entry = this.contexts.get(context);
      if (entry) {
        this.sendToInspector(context, { type: "settings", settings: entry.settings, lastState: entry.lastState });
      }
    }
  }

  startContext(context, settings) {
    const normalized = normalizeSettings(settings);
    this.contexts.set(context, { settings: normalized, timer: null, lastState: null });
    this.schedule(context);
    this.refresh(context);
  }

  stopContext(context) {
    const entry = this.contexts.get(context);
    if (entry?.timer) {
      clearInterval(entry.timer);
    }
    this.contexts.delete(context);
  }

  updateSettings(context, settings) {
    const existing = this.contexts.get(context) || { timer: null, lastState: null };
    const normalized = normalizeSettings({ ...existing.settings, ...settings });
    if (existing.timer) {
      clearInterval(existing.timer);
    }
    this.contexts.set(context, { ...existing, settings: normalized, timer: null });
    this.setSettings(context, normalized);
    this.schedule(context);
  }

  schedule(context) {
    const entry = this.contexts.get(context);
    if (!entry) {
      return;
    }
    entry.timer = setInterval(() => this.refresh(context), entry.settings.refreshSeconds * 1000);
  }

  async refresh(context) {
    const entry = this.contexts.get(context);
    if (!entry) {
      return;
    }

    try {
      const usage = await readLatestCodexUsage({ codexPath: entry.settings.codexPath });
      entry.lastState = buildDisplayState(usage, entry.settings);
    } catch (error) {
      entry.lastState = buildDisplayState(null, { error: error.message });
    }

    this.setTitle(context, entry.lastState.title);
    this.setImage(context, svgDataUri(entry.lastState.color, entry.lastState.status));
    this.sendToInspector(context, { type: "state", state: entry.lastState, settings: entry.settings });
  }
}

if (require.main === module) {
  const options = parseArgs(process.argv);
  if (options.port && options.pluginUUID && options.registerEvent) {
    new CodexUsagePlugin(options);
  } else {
    console.error("Missing StreamDock launch arguments.");
  }
}

module.exports = { CodexUsagePlugin, parseArgs, svgDataUri };
