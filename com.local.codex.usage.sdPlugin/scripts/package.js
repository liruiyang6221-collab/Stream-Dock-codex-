"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const dist = path.join(root, "dist");
const packageName = "com.local.codex.usage.sdPlugin";
const preferredTarget = path.join(dist, packageName);

function copyRequiredFiles(target) {
  fs.mkdirSync(target, { recursive: true });

  for (const entry of ["assets", "plugin", "propertyInspector"]) {
    fs.cpSync(path.join(root, entry), path.join(target, entry), { recursive: true });
  }

  for (const file of ["manifest.json", "README.md", "package.json"]) {
    fs.copyFileSync(path.join(root, file), path.join(target, file));
  }
}

function uniqueTarget() {
  if (!fs.existsSync(preferredTarget)) {
    return preferredTarget;
  }

  const stamp = new Date().toISOString().replace(/[-:T.Z]/g, "").slice(0, 14);
  return path.join(dist, `com.local.codex.usage-${stamp}.sdPlugin`);
}

fs.mkdirSync(dist, { recursive: true });
const target = uniqueTarget();
copyRequiredFiles(target);

const zipPath = `${target}.zip`;
if (fs.existsSync(zipPath)) {
  fs.unlinkSync(zipPath);
}

function quotePowerShellPath(value) {
  return `'${value.replace(/'/g, "''")}'`;
}

const result = spawnSync(
  "powershell.exe",
  [
    "-NoProfile",
    "-Command",
    `$ErrorActionPreference='Stop'; Compress-Archive -LiteralPath ${quotePowerShellPath(target)} -DestinationPath ${quotePowerShellPath(zipPath)} -Force`,
  ],
  { stdio: "inherit" },
);

if (result.status !== 0) {
  process.exit(result.status || 1);
}

console.log(`Created ${target}`);
console.log(`Created ${zipPath}`);
