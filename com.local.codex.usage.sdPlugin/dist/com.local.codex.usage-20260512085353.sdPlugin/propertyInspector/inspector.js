"use strict";

const fields = {
  codexPath: document.getElementById("codexPath"),
  refreshSeconds: document.getElementById("refreshSeconds"),
  warnThreshold: document.getElementById("warnThreshold"),
  dangerThreshold: document.getElementById("dangerThreshold"),
  showResetTime: document.getElementById("showResetTime"),
  status: document.getElementById("status"),
  refresh: document.getElementById("refresh"),
};

let websocket = null;
let uuid = null;
let actionInfo = null;
let actionContext = null;

function connectElgatoStreamDeckSocket(inPort, inPluginUUID, inRegisterEvent, inInfo, inActionInfo) {
  uuid = inPluginUUID;
  actionInfo = JSON.parse(inActionInfo);
  actionContext = actionInfo.context;
  websocket = new WebSocket(`ws://127.0.0.1:${inPort}`);

  websocket.onopen = () => {
    websocket.send(JSON.stringify({ event: inRegisterEvent, uuid }));
    loadSettings(actionInfo.payload?.settings || {});
    setStatus("已连接");
  };

  websocket.onmessage = (event) => {
    const message = JSON.parse(event.data);
    if (message.event === "sendToPropertyInspector") {
      if (message.payload?.settings) {
        loadSettings(message.payload.settings);
      }
      if (message.payload?.state) {
        setStatus(message.payload.state.message || "已刷新");
      }
    }
  };
}

function loadSettings(settings) {
  fields.codexPath.value = settings.codexPath || "";
  fields.refreshSeconds.value = settings.refreshSeconds || 60;
  fields.warnThreshold.value = settings.warnThreshold || 70;
  fields.dangerThreshold.value = settings.dangerThreshold || 90;
  fields.showResetTime.checked = settings.showResetTime !== false;
}

function readSettings() {
  return {
    codexPath: fields.codexPath.value.trim(),
    refreshSeconds: Number(fields.refreshSeconds.value || 60),
    warnThreshold: Number(fields.warnThreshold.value || 70),
    dangerThreshold: Number(fields.dangerThreshold.value || 90),
    showResetTime: fields.showResetTime.checked,
  };
}

function sendSettings(refreshNow) {
  if (!websocket || !actionInfo) {
    return;
  }

  const payload = readSettings();
  websocket.send(JSON.stringify({
    event: "setSettings",
    context: actionContext,
    payload,
  }));
  websocket.send(JSON.stringify({
    action: actionInfo.action,
    event: "sendToPlugin",
    context: actionContext,
    payload: refreshNow ? { ...payload, refreshNow: true } : payload,
  }));
  setStatus(refreshNow ? "正在刷新..." : "设置已保存");
}

function setStatus(text) {
  fields.status.textContent = text;
}

for (const input of [fields.codexPath, fields.refreshSeconds, fields.warnThreshold, fields.dangerThreshold, fields.showResetTime]) {
  input.addEventListener("change", () => sendSettings(false));
}

fields.refresh.addEventListener("click", () => sendSettings(true));

window.connectElgatoStreamDeckSocket = connectElgatoStreamDeckSocket;
