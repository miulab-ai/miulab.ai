#!/bin/sh
set -eu
# Parse the complete installer before running it, including when piped from curl.
install_miu() {
umask 077
for arg in "$@"; do
  case "$arg" in
    --setup|--login|--install-only) ;;
    -h|--help) echo 'sh install.sh [--login] [--setup | --install-only]'; exit 0 ;;
    *) echo "未知选项 $arg" >&2; exit 1 ;;
  esac
done
case "$(uname -s)-$(uname -m)" in
  Darwin-arm64) target=darwin-arm64; ver=v22.13.0; sum=bc1e374e7393e2f4b20e5bbc157d02e9b1fb2c634b2f992136b38fb8ca2023b7 ;;
  Darwin-x86_64) target=darwin-x64; ver=v22.13.0; sum=cfaaf5edde585a15547f858f5b3b62a292cf5929a23707b6f1e36c29a32487be ;;
  Linux-aarch64|Linux-arm64) target=linux-arm64; ver=v22.14.0; sum=8cf30ff7250f9463b53c18f89c6c606dfda70378215b2c905d0a9a8b08bd45e0 ;;
  Linux-x86_64) target=linux-x64; ver=v22.14.0; sum=9d942932535988091034dc94cc5f42b6dc8784d6366df3a36c4c9ccb3996f0c2 ;;
  *) echo "Unsupported platform" >&2; exit 1 ;;
esac
export MIU_HOME="${MIU_HOME:-$HOME/miu}"
case "$MIU_HOME" in /*) ;; *) echo 'MIU_HOME must be absolute' >&2; exit 1;; esac
for cmd in miu miu-update; do
  file="$HOME/.local/bin/$cmd"
  if [ -L "$file" ] || { [ -e "$file" ] && ! grep -qx '# Miu CLI installer' "$file"; }; then
    echo "已有命令，未覆盖 $file" >&2; exit 1
  fi
done
dir="$HOME/.local/share/miu-cli"
mkdir -p "$dir" "$HOME/.local/bin"
tmp=$(mktemp -d "$dir/tmp.XXXXXXXX")
terminal=
cleanup() {
  if [ -n "$terminal" ]; then stty "$terminal" </dev/tty || true; fi
  rm -rf "$tmp"
}
trap cleanup EXIT
unset MIU_OTA_MANIFEST_URL MIU_OTA_PUBKEY_B64 MIU_UPDATE_ALLOW_HTTP_LOOPBACK NODE_OPTIONS
name=node-$ver-$target
node="$dir/$name/node"
if [ ! -x "$node" ]; then node=$(command -v node || true); fi
if ! "$node" -e 'if (+process.versions.node.split(".")[0]<22) process.exit(1); require("node:sqlite")' 2>/dev/null; then
  curl -fsSL --retry 2 "https://nodejs.org/dist/$ver/$name.tar.gz" -o "$tmp/node.tar.gz"
  if command -v sha256sum >/dev/null; then
    echo "$sum  $tmp/node.tar.gz" | sha256sum -c -
  else
    echo "$sum  $tmp/node.tar.gz" | shasum -a 256 -c -
  fi
  tar -xzf "$tmp/node.tar.gz" -C "$tmp" "$name/bin/node"
  mkdir -p "$dir/$name"
  node="$dir/$name/node"
  mv "$tmp/$name/bin/node" "$node"
fi
cat >"$tmp/update.mjs" <<'MIU_UPDATE'
#!/usr/bin/env node
// Miu CLI / Engine OTA Updater (zero external dependencies, Node >= 22).
// Verifies Ed25519 signature + SHA256 + safe tar entries before swapping ~/.miu-engine/current
// atomically, updates wxbot plugin / MiuDesk when needed, restarts launchd daemons, and rolls
// back automatically if any daemon fails to start. Never touches ~/miu personal data or secrets.
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const DEFAULT_MANIFEST_URL = "https://api.miulab.ai/auth/ota/manifest.json";
const PINNED_PUBKEY_B64 = "tBQlatxr3PLAPlIeUJf5QEi0fR2Hri/dxB7TgXYrlHY=";
// ASN.1 SPKI DER prefix for 32-byte raw Ed25519 public key
const ED25519_SPKI_PREFIX = Buffer.from("302a300506032b6570032100", "hex");
const TOP_LINKS = ["miu-harness", "miu-personal-agent", "miu-desk", "Assets", "bin", "engine-version.json"];

export function compareVersions(a, b) {
  const parse = (s) =>
    String(s || "")
      .trim()
      .replace(/^[vV]/, "")
      .split(".")
      .map((part) => {
        const m = /^\d+/.exec(part);
        return m ? Number(m[0]) : 0;
      });
  const va = parse(a);
  const vb = parse(b);
  const n = Math.max(va.length, vb.length);
  for (let i = 0; i < n; i++) {
    const x = i < va.length ? va[i] : 0;
    const y = i < vb.length ? vb[i] : 0;
    if (x < y) return -1;
    if (x > y) return 1;
  }
  return 0;
}

export function verifyEd25519(message, signatureB64, pubKeyB64 = PINNED_PUBKEY_B64) {
  if (!signatureB64 || typeof signatureB64 !== "string") return false;
  try {
    const rawPub = Buffer.from(pubKeyB64, "base64");
    if (rawPub.length !== 32) return false;
    const pubKey = crypto.createPublicKey({
      key: Buffer.concat([ED25519_SPKI_PREFIX, rawPub]),
      format: "der",
      type: "spki",
    });
    const sig = Buffer.from(signatureB64.trim(), "base64");
    return crypto.verify(null, Buffer.from(message, "utf8"), pubKey, sig);
  } catch {
    return false;
  }
}

export function validateDownloadUrl(raw, { allowLoopbackHttp = false } = {}) {
  const u = new URL(String(raw || "").trim());
  if (u.protocol === "https:") return u.href;
  if (allowLoopbackHttp && u.protocol === "http:" && (u.hostname === "127.0.0.1" || u.hostname === "localhost" || u.hostname === "::1")) {
    return u.href;
  }
  throw new Error(`Unsafe URL rejected (HTTPS required): ${raw}`);
}

export function validateTarArchive(tarPath, stagingDir, { allowInternalSymlinks = true } = {}) {
  const listing = execFileSync("/usr/bin/tar", ["-tvzf", tarPath], { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
  const stagingCanon = path.resolve(stagingDir);
  for (const rawLine of listing.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const kind = line[0];
    if (kind === "h" || kind === "b" || kind === "c" || kind === "p") {
      throw new Error(`Tar rejected: forbidden hard link or device node (${line})`);
    }
    const parts = line.split(/\s+/);
    if (parts.length < 9) continue;
    const rest = parts.slice(8).join(" ");
    const checkRel = (p) => {
      let s = p.trim();
      if (!s || s.startsWith("/") || s.startsWith("\\")) throw new Error(`Tar rejected: absolute path (${p})`);
      while (s.startsWith("./")) s = s.slice(2);
      const segs = s.split("/");
      if (segs.includes("..")) throw new Error(`Tar rejected: path traversal (${p})`);
    };
    if (kind === "l") {
      const idx = rest.indexOf(" -> ");
      if (!allowInternalSymlinks || idx < 0) {
        throw new Error(`Tar rejected: forbidden symlink (${rest})`);
      }
      const linkPath = rest.slice(0, idx);
      const linkTarget = rest.slice(idx + 4);
      checkRel(linkPath);
      if (linkTarget.startsWith("/")) throw new Error(`Tar rejected: absolute symlink target (${rest})`);
      const linkDir = path.dirname(path.resolve(stagingCanon, linkPath));
      const resolvedTarget = path.resolve(linkDir, linkTarget);
      if (resolvedTarget !== stagingCanon && !resolvedTarget.startsWith(stagingCanon + path.sep)) {
        throw new Error(`Tar rejected: symlink escapes staging dir (${rest})`);
      }
    } else {
      checkRel(rest);
    }
  }
}

function atomicSymlink(target, linkPath) {
  const tmp = `${linkPath}.tmp.${process.pid}.${Date.now()}`;
  try { fs.unlinkSync(tmp); } catch {}
  fs.symlinkSync(target, tmp);
  fs.renameSync(tmp, linkPath);
}

function readJsonSafe(p) {
  try { return JSON.parse(fs.readFileSync(p, "utf8")); } catch { return null; }
}

function isSymlink(p) {
  try { return fs.lstatSync(p).isSymbolicLink(); } catch { return false; }
}

function ensureVersionedLayout(engineRoot) {
  const versionsDir = path.join(engineRoot, "versions");
  const currentLink = path.join(engineRoot, "current");
  fs.mkdirSync(versionsDir, { recursive: true });

  // Migrate legacy flat ~/.miu-engine/ into versions/<oldVer>/ if needed
  if (!isSymlink(currentLink) && fs.existsSync(path.join(engineRoot, "miu-harness"))) {
    const oldMeta = readJsonSafe(path.join(engineRoot, "engine-version.json"));
    const oldVer = (oldMeta?.version && /^[A-Za-z0-9._-]+$/.test(oldMeta.version)) ? oldMeta.version : "0.1.0-legacy";
    const dest = path.join(versionsDir, oldVer);
    if (!fs.existsSync(dest)) {
      fs.mkdirSync(dest, { recursive: true });
      for (const name of TOP_LINKS) {
        const src = path.join(engineRoot, name);
        if (fs.existsSync(src) && !isSymlink(src)) {
          fs.renameSync(src, path.join(dest, name));
        }
      }
    }
    atomicSymlink(path.join("versions", oldVer), currentLink);
  }

  // Ensure top-level compatibility symlinks point through `current/`
  if (isSymlink(currentLink)) {
    for (const name of TOP_LINKS) {
      const p = path.join(engineRoot, name);
      if (!isSymlink(p) && !fs.existsSync(p)) {
        fs.symlinkSync(path.join("current", name), p);
      } else if (isSymlink(p) && fs.readlinkSync(p) !== path.join("current", name)) {
        atomicSymlink(path.join("current", name), p);
      }
    }
  }
}

function refreshTopLinks(engineRoot) {
  for (const name of TOP_LINKS) {
    const p = path.join(engineRoot, name);
    const desired = path.join("current", name);
    if (fs.existsSync(p) && !isSymlink(p)) {
      fs.rmSync(p, { recursive: true, force: true });
    }
    atomicSymlink(desired, p);
  }
}

function activeVersionOf(engineRoot) {
  const meta = readJsonSafe(path.join(engineRoot, "engine-version.json"));
  return meta || { version: "0.0.0" };
}

function findSystemdUserServices(homeDir, prefix = "miu") {
  const base = process.env.XDG_CONFIG_HOME || path.join(homeDir, ".config");
  const dir = path.join(base, "systemd", "user");
  const units = [];
  if (!fs.existsSync(dir)) return units;
  const re = prefix === "wxproxy"
    ? /^wxproxy(?:-[^.]+)?\.service$/
    : /^miu(?:-[^.]+)?\.service$/;
  for (const file of fs.readdirSync(dir)) {
    if (!re.test(file)) continue;
    const full = path.join(dir, file);
    const text = fs.readFileSync(full, "utf8");
    const mHome = /Environment=["']?MIU_HOME=([^"'\r\n]+)["']?/.exec(text);
    units.push({
      kind: "systemd",
      label: file,
      unitFile: full,
      miuHome: mHome ? mHome[1].trim() : path.join(homeDir, "miu"),
    });
  }
  return units;
}

function findMiuLaunchAgents(homeDir) {
  if (process.platform === "linux") return findSystemdUserServices(homeDir, "miu");
  const dir = path.join(homeDir, "Library", "LaunchAgents");
  const agents = [];
  if (!fs.existsSync(dir)) return agents;
  for (const file of fs.readdirSync(dir)) {
    if (!file.endsWith(".plist")) continue;
    if (file === "ai.miulab.miu-update.plist") continue;
    if (!/^ai\.miulab\.miu.*\.plist$/.test(file)) continue;
    const full = path.join(dir, file);
    const text = fs.readFileSync(full, "utf8");
    const mLabel = /<key>Label<\/key>\s*<string>([^<]+)<\/string>/.exec(text);
    const mHome = /<key>MIU_HOME<\/key>\s*<string>([^<]+)<\/string>/.exec(text);
    if (mLabel) {
      agents.push({
        kind: "launchd",
        label: mLabel[1].trim(),
        plist: full,
        miuHome: mHome ? mHome[1].trim() : path.join(homeDir, "miu"),
      });
    }
  }
  return agents;
}

export function findWxproxyLaunchAgents(homeDir) {
  if (process.platform === "linux") return findSystemdUserServices(homeDir, "wxproxy");
  const dir = path.join(homeDir, "Library", "LaunchAgents");
  const agents = [];
  if (!fs.existsSync(dir)) return agents;
  for (const file of fs.readdirSync(dir)) {
    if (!file.endsWith(".plist")) continue;
    if (!/^ai\.miulab\.wxproxy(?:-[^.]+)?\.plist$/.test(file)) continue;
    const full = path.join(dir, file);
    const text = fs.readFileSync(full, "utf8");
    const mLabel = /<key>Label<\/key>\s*<string>([^<]+)<\/string>/.exec(text);
    if (!mLabel) continue;
    const mScript = /<string>([^<]+)\/plugins\/wxbot\/wxproxy-client\.mjs<\/string>/.exec(text);
    const mCfg = /<string>([^<]+)\/secrets\/wxproxy\.json<\/string>/.exec(text);
    agents.push({
      kind: "launchd",
      label: mLabel[1].trim(),
      plist: full,
      miuHome: mScript ? mScript[1].trim() : (mCfg ? mCfg[1].trim() : null),
    });
  }
  return agents;
}

function restartWxproxyAgents(agents, updatedHomes, uid, log) {
  if (!agents.length) return;
  const resolvedUpdated = new Set((updatedHomes || []).map((p) => path.resolve(p)));
  for (const a of agents) {
    if (resolvedUpdated.size > 0 && a.miuHome && !resolvedUpdated.has(path.resolve(a.miuHome))) {
      continue;
    }
    try {
      if (a.kind === "systemd") {
        execFileSync("systemctl", ["--user", "restart", a.label], { stdio: "ignore" });
        log(`Restarted wxproxy systemd user unit: ${a.label}`);
      } else {
        execFileSync("/bin/launchctl", ["kickstart", "-k", `gui/${uid}/${a.label}`], { stdio: "ignore" });
        log(`Restarted wxproxy LaunchAgent: ${a.label}`);
      }
    } catch (err) {
      log(`Warning: restart failed for wxproxy ${a.label} (continuing): ${err.message}`);
    }
  }
}

export function parseDeskHomeFromPlist(plistText) {
  const mSock = /<string>([^<]+)\/run\/desk\.sock<\/string>/.exec(plistText);
  if (mSock) return mSock[1].trim();
  const mEnv = /<key>MIU_DESK_HOME<\/key>\s*<string>([^<]+)<\/string>/.exec(plistText);
  if (mEnv) return mEnv[1].trim();
  return null;
}

function findDeskAgent(homeDir) {
  const plist = path.join(homeDir, "Library", "LaunchAgents", "org.miu.desk.plist");
  if (!fs.existsSync(plist)) return null;
  const text = fs.readFileSync(plist, "utf8");
  const miuHome = parseDeskHomeFromPlist(text);
  return miuHome ? { plist, miuHome } : null;
}

function isDaemonRunning(uid, agent) {
  try {
    if (agent.kind === "systemd") {
      const out = execFileSync("systemctl", ["--user", "is-active", agent.label], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
      return out.trim() === "active";
    }
    const out = execFileSync("/bin/launchctl", ["print", `gui/${uid}/${agent.label}`], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    return /state = running/.test(out);
  } catch {
    return false;
  }
}

async function restartAgentsAndVerify(agents, uid, log) {
  if (!agents.length) return { ok: true };
  for (const a of agents) {
    try {
      if (a.kind === "systemd") {
        execFileSync("systemctl", ["--user", "restart", a.label], { stdio: "ignore" });
      } else {
        execFileSync("/bin/launchctl", ["kickstart", "-k", `gui/${uid}/${a.label}`], { stdio: "ignore" });
      }
    } catch (err) {
      return { ok: false, error: `restart failed for ${a.label}: ${err.message}` };
    }
  }
  for (let i = 0; i < 10; i++) {
    await new Promise((r) => setTimeout(r, 500));
    if (agents.every((a) => isDaemonRunning(uid, a))) {
      log(`All ${agents.length} Miu daemon(s) healthy after restart.`);
      return { ok: true };
    }
  }
  const failed = agents.filter((a) => !isDaemonRunning(uid, a)).map((a) => a.label);
  return { ok: false, error: `daemon(s) failed to stay running: ${failed.join(", ")}` };
}

async function updateWxbotPlugins(manifest, instances, { allowLoopbackHttp, pubKeyB64, log }) {
  const wx = manifest.wxbot;
  if (!wx?.url || !wx?.sha256 || !wx?.signature || !wx?.version) return { updated: 0 };
  const url = validateDownloadUrl(wx.url, { allowLoopbackHttp });
  const msg = `miu-wxbot-v1\n${wx.version}\n${String(wx.sha256).toLowerCase()}\n${url}`;
  if (!verifyEd25519(msg, wx.signature, pubKeyB64)) {
    throw new Error("wxbot manifest Ed25519 signature verification failed");
  }

  let updated = 0;
  const updatedHomes = [];
  for (const miuHome of instances) {
    const wxDir = path.join(miuHome, "plugins", "wxbot");
    const authFile = path.join(miuHome, "secrets", "auth.json");
    if (!fs.existsSync(wxDir) || !fs.existsSync(authFile)) continue;
    const stampFile = path.join(wxDir, ".ota-sha256");
    const curSha = fs.existsSync(stampFile) ? fs.readFileSync(stampFile, "utf8").trim().toLowerCase() : "";
    if (curSha === String(wx.sha256).toLowerCase()) continue;

    const auth = readJsonSafe(authFile);
    if (!auth?.sessionToken) continue;

    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${auth.sessionToken}` },
      redirect: "error",
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) {
      log(`Skipping wxbot update for ${miuHome}: HTTP ${res.status}`);
      continue;
    }
    const buf = Buffer.from(await res.arrayBuffer());
    const gotSha = crypto.createHash("sha256").update(buf).digest("hex");
    if (gotSha !== String(wx.sha256).toLowerCase()) {
      throw new Error(`wxbot SHA256 mismatch: ${gotSha} !== ${wx.sha256}`);
    }

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "miu-wxbot-upd-"));
    const tarFile = path.join(tmpDir, "wxbot.tar.gz");
    const stageDir = path.join(tmpDir, "stage");
    try {
      fs.writeFileSync(tarFile, buf, { mode: 0o600 });
      fs.mkdirSync(stageDir, { recursive: true });
      validateTarArchive(tarFile, stageDir, { allowInternalSymlinks: false });
      execFileSync("/usr/bin/tar", ["-xzf", tarFile, "-C", stageDir]);
      const extracted = path.join(stageDir, "wxbot");
      if (!fs.existsSync(path.join(extracted, "index.mjs"))) {
        throw new Error("wxbot archive missing wxbot/index.mjs");
      }
      fs.writeFileSync(path.join(extracted, ".ota-sha256"), gotSha + "\n");
      const backupDir = `${wxDir}.bak.${Date.now()}`;
      fs.renameSync(wxDir, backupDir);
      try {
        fs.cpSync(extracted, wxDir, { recursive: true });
        // Preserve locally installed runtime binaries/assets under cdn/ (e.g. macOS wxcdnd binary)
        const oldCdn = path.join(backupDir, "cdn");
        const newCdn = path.join(wxDir, "cdn");
        if (fs.existsSync(oldCdn)) {
          fs.mkdirSync(newCdn, { recursive: true });
          for (const ent of fs.readdirSync(oldCdn)) {
            const dst = path.join(newCdn, ent);
            if (!fs.existsSync(dst)) {
              fs.cpSync(path.join(oldCdn, ent), dst, { recursive: true, verbatimSymlinks: true });
            }
          }
        }
        fs.rmSync(backupDir, { recursive: true, force: true });
      } catch (err) {
        fs.rmSync(wxDir, { recursive: true, force: true });
        fs.renameSync(backupDir, wxDir);
        throw err;
      }
      updated++;
      updatedHomes.push(miuHome);
      log(`Updated wxbot plugin in ${miuHome} to v${wx.version}`);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  }
  return { updated, updatedHomes };
}

function pruneOldVersions(engineRoot, keepNames) {
  const versionsDir = path.join(engineRoot, "versions");
  if (!fs.existsSync(versionsDir)) return;
  const keep = new Set(keepNames.filter(Boolean));
  const entries = fs.readdirSync(versionsDir)
    .map((name) => ({ name, mtime: fs.statSync(path.join(versionsDir, name)).mtimeMs }))
    .sort((a, b) => b.mtime - a.mtime);
  for (const e of entries.slice(2)) {
    if (!keep.has(e.name)) {
      fs.rmSync(path.join(versionsDir, e.name), { recursive: true, force: true });
    }
  }
}

function findSessionToken(homeDir, agents) {
  const candidates = [];
  if (process.env.MIU_AUTH_TOKEN) return String(process.env.MIU_AUTH_TOKEN).trim();
  if (process.env.MIU_HOME) candidates.push(path.join(process.env.MIU_HOME, "secrets", "auth.json"));
  for (const a of agents) candidates.push(path.join(a.miuHome, "secrets", "auth.json"));
  candidates.push(path.join(homeDir, "miu", "secrets", "auth.json"));
  for (const f of candidates) {
    const j = readJsonSafe(f);
    if (j?.sessionToken) return String(j.sessionToken).trim();
  }
  return "";
}

export async function runUpdate(opts = {}) {
  const homeDir = opts.homeDir || os.homedir();
  const engineRoot = opts.engineRoot || path.join(homeDir, ".miu-engine");
  const manifestUrl = opts.manifestUrl || process.env.MIU_OTA_MANIFEST_URL || DEFAULT_MANIFEST_URL;
  const pubKeyB64 = opts.pubKeyB64 || process.env.MIU_OTA_PUBKEY_B64 || PINNED_PUBKEY_B64;
  const allowLoopbackHttp = opts.allowLoopbackHttp ?? (process.env.MIU_UPDATE_ALLOW_HTTP_LOOPBACK === "1");
  const checkOnly = opts.checkOnly === true;
  const force = opts.force === true;
  const rollback = opts.rollback === true;
  const skipRestart = opts.skipRestart === true;
  const quiet = opts.quiet === true;
  const log = opts.log || ((m) => { if (!quiet) console.log(m); });

  fs.mkdirSync(engineRoot, { recursive: true });
  ensureVersionedLayout(engineRoot);

  const currentLink = path.join(engineRoot, "current");
  const prevTarget = isSymlink(currentLink) ? fs.readlinkSync(currentLink) : null;
  const prevVersionDir = prevTarget ? path.basename(prevTarget) : null;
  const uid = process.getuid ? process.getuid() : 501;
  const agents = skipRestart ? [] : findMiuLaunchAgents(homeDir);

  if (rollback) {
    const versionsDir = path.join(engineRoot, "versions");
    const hasCli = (dir) =>
      fs.existsSync(path.join(dir, "miu-personal-agent", "node_modules", "miu-harness", "src", "cli.mjs")) ||
      fs.existsSync(path.join(dir, "miu-harness", "src", "cli.mjs"));
    const candidates = fs.readdirSync(versionsDir)
      .filter((n) => n !== prevVersionDir && hasCli(path.join(versionsDir, n)))
      .map((n) => ({ n, mtime: fs.statSync(path.join(versionsDir, n)).mtimeMs }))
      .sort((a, b) => b.mtime - a.mtime);
    if (!candidates.length) throw new Error("No previous engine version available to roll back to.");
    const targetVer = candidates[0].n;
    atomicSymlink(path.join("versions", targetVer), currentLink);
    refreshTopLinks(engineRoot);
    if (!skipRestart) {
      await restartAgentsAndVerify(agents, uid, log);
    }
    log(`Rolled back engine: ${prevVersionDir || "(none)"} -> ${targetVer}`);
    return { status: "rolled_back", from: prevVersionDir, to: targetVer };
  }

  const curMeta = activeVersionOf(engineRoot);
  const sessionToken = opts.sessionToken ?? findSessionToken(homeDir, agents);
  const authHeaders = sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {};
  const safeManifestUrl = validateDownloadUrl(manifestUrl, { allowLoopbackHttp });
  const mRes = await fetch(safeManifestUrl, {
    headers: { "cache-control": "no-cache", ...authHeaders },
    redirect: "error",
    signal: AbortSignal.timeout(15_000),
  });
  if (mRes.status === 401) throw new Error("OTA manifest requires authentication (missing or expired secrets/auth.json sessionToken)");
  if (!mRes.ok) throw new Error(`Failed to fetch manifest: HTTP ${mRes.status}`);
  const manifest = await mRes.json();

  if (!manifest?.version || !manifest?.url || !manifest?.sha256 || !manifest?.signature) {
    throw new Error("Invalid manifest: missing version, url, sha256, or signature");
  }
  const dlUrl = validateDownloadUrl(manifest.url, { allowLoopbackHttp });
  const sigPayload = `miu-ota-v1\n${manifest.version}\n${String(manifest.sha256).toLowerCase()}\n${dlUrl}`;
  if (!verifyEd25519(sigPayload, manifest.signature, pubKeyB64)) {
    throw new Error("Security error: manifest Ed25519 signature verification FAILED");
  }

  const cmp = compareVersions(manifest.version, curMeta.version || "0.0.0");
  const engineNeedsUpdate = force || cmp > 0;
  if (checkOnly) {
    log(engineNeedsUpdate
      ? `Update available: v${curMeta.version} -> v${manifest.version} (${manifest.notes || ""})`
      : `Engine v${curMeta.version} is up to date.`);
    return { status: engineNeedsUpdate ? "update_available" : "up_to_date", current: curMeta.version, latest: manifest.version };
  }

  let engineChanged = false;
  let deskChanged = false;

  if (engineNeedsUpdate) {
    const safeVer = String(manifest.version).trim();
    if (!/^[A-Za-z0-9._-]+$/.test(safeVer)) throw new Error(`Unsafe version string: ${safeVer}`);

    log(`Downloading Miu engine v${safeVer}...`);
    const dlRes = await fetch(dlUrl, { headers: authHeaders, redirect: "error", signal: AbortSignal.timeout(60_000) });
    if (!dlRes.ok) throw new Error(`Engine download failed: HTTP ${dlRes.status}`);
    const buf = Buffer.from(await dlRes.arrayBuffer());
    const gotSha = crypto.createHash("sha256").update(buf).digest("hex");
    if (gotSha !== String(manifest.sha256).toLowerCase()) {
      throw new Error(`SHA256 mismatch: ${gotSha} !== ${manifest.sha256}`);
    }

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "miu-ota-"));
    const tarFile = path.join(tmpDir, "engine.tar.gz");
    const stageDir = path.join(tmpDir, "stage");
    try {
      fs.writeFileSync(tarFile, buf, { mode: 0o600 });
      fs.mkdirSync(stageDir, { recursive: true });
      validateTarArchive(tarFile, stageDir, { allowInternalSymlinks: true });
      execFileSync("/usr/bin/tar", ["-xzf", tarFile, "-C", stageDir]);
      if (
        !fs.existsSync(path.join(stageDir, "miu-personal-agent", "node_modules", "miu-harness", "src", "cli.mjs")) &&
        !fs.existsSync(path.join(stageDir, "miu-harness", "src", "cli.mjs"))
      ) {
        throw new Error("Invalid engine bundle: missing miu-harness/src/cli.mjs");
      }

      const targetDir = path.join(engineRoot, "versions", safeVer);
      fs.rmSync(targetDir, { recursive: true, force: true });
      fs.cpSync(stageDir, targetDir, { recursive: true, verbatimSymlinks: true });

      const newMeta = readJsonSafe(path.join(targetDir, "engine-version.json")) || {};
      deskChanged = Boolean(newMeta.deskSha256 && newMeta.deskSha256 !== curMeta.deskSha256);

      atomicSymlink(path.join("versions", safeVer), currentLink);
      refreshTopLinks(engineRoot);
      engineChanged = true;
      log(`Switched engine to v${safeVer} (from v${curMeta.version || "none"}).`);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  } else {
    log(`Engine v${curMeta.version} is already up to date.`);
  }

  // Update wxbot plugin for any installed Miu instances that use wxbot
  const miuHomes = new Set(agents.map((a) => a.miuHome));
  if (process.env.MIU_HOME) miuHomes.add(process.env.MIU_HOME);
  else if (fs.existsSync(path.join(homeDir, "miu"))) miuHomes.add(path.join(homeDir, "miu"));
  const wxResult = await updateWxbotPlugins(manifest, [...miuHomes], { allowLoopbackHttp, pubKeyB64, log });

  // Rebuild MiuDesk ONLY if installed and miu-desk actually changed
  if (engineChanged && deskChanged && !skipRestart) {
    const desk = findDeskAgent(homeDir);
    const deskDir = path.join(engineRoot, "miu-desk");
    if (desk && fs.existsSync(path.join(deskDir, "desk", "install.sh"))) {
      try {
        log(`Rebuilding MiuDesk (desk source changed) for ${desk.miuHome}...`);
        execFileSync("/bin/sh", ["desk/install.sh"], {
          cwd: deskDir,
          env: { ...process.env, MIU_DESK_HOME: desk.miuHome },
          stdio: quiet ? "ignore" : "inherit",
        });
        try { fs.chmodSync(path.join(desk.miuHome, "secrets", "desk-signing.keychain-db"), 0o600); } catch {}
      } catch (err) {
        log(`Warning: MiuDesk rebuild failed (engine update continues): ${err.message}`);
      }
    }
  }

  // Restart wxproxy LaunchAgent(s) when wxbot plugin files were replaced so updated wxproxy-client.mjs takes effect
  if (wxResult.updated > 0 && !skipRestart) {
    const wxproxyAgents = findWxproxyLaunchAgents(homeDir);
    restartWxproxyAgents(wxproxyAgents, wxResult.updatedHomes, uid, log);
  }

  // Restart daemons & auto-rollback engine if startup fails
  if ((engineChanged || wxResult.updated > 0) && !skipRestart && agents.length > 0) {
    const verify = await restartAgentsAndVerify(agents, uid, log);
    if (!verify.ok && engineChanged && prevTarget) {
      log(`ERROR: ${verify.error} — rolling back engine to ${prevVersionDir}!`);
      atomicSymlink(prevTarget, currentLink);
      refreshTopLinks(engineRoot);
      await restartAgentsAndVerify(agents, uid, log);
      throw new Error(`Update failed healthcheck and was rolled back to ${prevVersionDir}: ${verify.error}`);
    }
  }

  if (engineChanged) {
    pruneOldVersions(engineRoot, [manifest.version, prevVersionDir]);
  }

  return {
    status: engineChanged || wxResult.updated > 0 ? "updated" : "up_to_date",
    from: curMeta.version,
    to: engineChanged ? manifest.version : curMeta.version,
    wxbotUpdated: wxResult.updated,
    deskRebuilt: deskChanged,
  };
}

const isMain = process.argv[1] && pathToFileURL(fs.realpathSync(process.argv[1])).href === import.meta.url;
if (isMain) {
  const args = new Set(process.argv.slice(2));
  const manifestIdx = process.argv.indexOf("--manifest");
  const manifestUrl = manifestIdx >= 0 ? process.argv[manifestIdx + 1] : undefined;
  if (args.has("--help") || args.has("-h")) {
    console.log("Usage: miu-update [--check] [--apply] [--force] [--rollback] [--quiet] [--version] [--manifest <url>]");
    console.log("  Default without --apply is read-only --check (never silently replaces ~/.miu-engine or restarts daemons).");
    process.exit(0);
  }
  if (args.has("--version")) {
    const meta = activeVersionOf(path.join(os.homedir(), ".miu-engine"));
    console.log(`Miu engine v${meta.version || "unknown"}${meta.publishedAt ? ` (${meta.publishedAt})` : ""}`);
    process.exit(0);
  }
  const explicitApply = args.has("--apply") || args.has("--now") || args.has("--force") || args.has("--rollback");
  runUpdate({
    manifestUrl,
    checkOnly: args.has("--check") || !explicitApply,
    force: args.has("--force"),
    rollback: args.has("--rollback"),
    quiet: args.has("--quiet"),
  }).catch((err) => {
    console.error("[miu-update]", err.message);
    process.exit(1);
  });
}
MIU_UPDATE
cat >"$tmp/service.mjs" <<'MIU_SERVICE'
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import os from 'node:os';
import { createHash } from 'node:crypto';
import { spawn, execFileSync } from 'node:child_process';
import { setTimeout as wait } from 'node:timers/promises';

export function status(home) {
  let socket = path.join(home, 'run', 'daemon.sock');
  if (Buffer.byteLength(socket) > 100)
    socket = '/tmp/miu-' + createHash('sha256').update(home).digest('hex').slice(0, 16) + '.sock';
  return new Promise((resolve) => {
    const client = net.createConnection(socket);
    function done(result) {
      client.destroy();
      resolve(result);
    }
    client.setTimeout(1200, () => done(false));
    client.on('error', () => done(false));
    client.on('connect', () => client.write('{"op":"app_status"}\n'));
    let data = '';
    client.on('data', (chunk) => {
      data += chunk;
      if (data.includes('\n')) {
        try {
          const message = JSON.parse(data);
          done(
            message.ok &&
              message.pid === Number(fs.readFileSync(path.join(home, 'run', 'daemon.pid'), 'utf8')),
          );
        } catch {
          done(false);
        }
      }
    });
    client.on('close', () => resolve(false));
  });
}
const MIULAB_NO_PROXY =
  '127.0.0.1,localhost,miulab.ai,.miulab.ai,api.miulab.ai,app.miulab.ai,go.miulab.ai,share.miulab.ai';
function mergedNoProxy() {
  const seen = new Set();
  const out = [];
  for (const src of [process.env.NO_PROXY, process.env.no_proxy, MIULAB_NO_PROXY]) {
    if (!src) continue;
    for (const part of String(src).split(',')) {
      const t = part.trim();
      if (!t || seen.has(t.toLowerCase())) continue;
      seen.add(t.toLowerCase());
      out.push(t);
    }
  }
  return out.join(',');
}
function servicePath(mac) {
  const parts = [
    path.dirname(process.execPath),
    path.join(os.homedir(), '.local', 'bin'),
    ...(mac ? ['/opt/homebrew/bin', '/usr/local/bin'] : ['/usr/local/bin']),
    '/usr/bin',
    '/bin',
  ];
  return [...new Set(parts.filter(Boolean))].join(':');
}
const xml = (s) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const unit = (s) =>
  '"' + s.replaceAll('\\', '\\\\').replaceAll('"', '\\"').replaceAll('%', '%%').replaceAll('$', '$$') + '"';
export function serviceFile(mac, label, home, args, log) {
  if ([home, log, ...args].some((v) => /[\r\n\x00]/.test(v))) throw Error('安装路径包含换行');
  const noProxy = mergedNoProxy();
  const svcPath = servicePath(mac);
  const lang = mac ? 'en_US.UTF-8' : 'C.UTF-8';
  if (mac)
    return (
      '<?xml version="1.0" encoding="UTF-8"?>\n<plist version="1.0"><dict>\n' +
      '<key>Label</key><string>' +
      label +
      '</string>\n<key>ProgramArguments</key><array>' +
      args.map((a) => '<string>' + xml(a) + '</string>').join('') +
      '</array>\n' +
      '<key>EnvironmentVariables</key><dict>' +
      '<key>MIU_HOME</key><string>' + xml(home) + '</string>' +
      '<key>MIU_NODE</key><string>' + xml(process.execPath) + '</string>' +
      '<key>PATH</key><string>' + xml(svcPath) + '</string>' +
      '<key>NO_PROXY</key><string>' + xml(noProxy) + '</string>' +
      '<key>no_proxy</key><string>' + xml(noProxy) + '</string>' +
      '<key>LANG</key><string>' + xml(lang) + '</string>' +
      '</dict>\n' +
      '<key>RunAtLoad</key><true/><key>KeepAlive</key><true/>\n' +
      '<key>StandardOutPath</key><string>' +
      xml(log) +
      '</string><key>StandardErrorPath</key><string>' +
      xml(log) +
      '</string></dict></plist>\n'
    );
  const envLine = (k, v) => 'Environment=' + unit(k + '=' + v).replaceAll('$$', '$');
  return [
    '[Unit]',
    'Description=Miu CLI ' + label,
    'After=network.target',
    '[Service]',
    envLine('MIU_HOME', home),
    envLine('MIU_NODE', process.execPath),
    envLine('PATH', svcPath),
    envLine('NO_PROXY', noProxy),
    envLine('no_proxy', noProxy),
    envLine('LANG', lang),
    'ExecStart=' + args.map(unit).join(' '),
    'Restart=on-failure',
    'RestartSec=5',
    '[Install]',
    'WantedBy=default.target',
    '',
  ].join('\n');
}
function register(home, name, args, log) {
  const mac = process.platform === 'darwin';
  const suffix =
    home === path.join(os.homedir(), 'miu')
      ? ''
      : '-' + createHash('sha256').update(home).digest('hex').slice(0, 10);
  const label = (mac ? 'ai.miulab.' + name : name) + suffix;
  const dir = mac
    ? path.join(os.homedir(), 'Library/LaunchAgents')
    : path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'systemd/user');
  const file = path.join(dir, label + (mac ? '.plist' : '.service'));
  fs.mkdirSync(dir, { recursive: true });
  const data = serviceFile(mac, label, home, args, log);
  const existed = fs.existsSync(file);
  if (existed) {
    const prev = fs.readFileSync(file, 'utf8');
    const isOurs = mac ? prev.includes('<string>' + label + '</string>') : prev.includes('Description=Miu CLI ');
    if (prev !== data) {
      if (!isOurs) throw Error('已有其他启动配置，未覆盖 ' + file);
      fs.writeFileSync(file, data, { mode: 0o600 });
    }
  } else {
    fs.writeFileSync(file, data, { flag: 'wx', mode: 0o600 });
  }
  const run = (...argv) =>
    execFileSync(mac ? '/bin/launchctl' : 'systemctl', mac ? argv : ['--user', ...argv], { stdio: 'ignore' });
  const domain = 'gui/' + process.getuid();
  function undo() {
    if (existed) return;
    try {
      if (mac) run('bootout', domain, file);
      else run('disable', '--now', label + '.service');
    } catch {}
    fs.unlinkSync(file);
    if (!mac)
      try {
        run('daemon-reload');
      } catch {}
  }
  try {
    if (mac) run('bootstrap', domain, file);
    else {
      run('daemon-reload');
      run('enable', '--now', label + '.service');
    }
    return undo;
  } catch {
    undo();
    throw Error(
      mac
        ? '无法注册登录启动项，请在已登录的 macOS 桌面重试。'
        : '无法启用 systemd 用户服务，请检查 systemctl --user 或选仅本次启动。',
    );
  }
}
export async function start(home, name, args, auto, ready = () => status(home)) {
  const log = path.join(home, 'logs', name + '.log');
  let child,
    undo,
    failed = false;
  if (auto) undo = register(home, name, args, log);
  else {
    const fd = fs.openSync(log, 'a', 0o600);
    try {
      const noProxy = mergedNoProxy();
      child = spawn(args[0], args.slice(1), {
        env: { ...process.env, MIU_HOME: home, MIU_NODE: process.execPath, NO_PROXY: noProxy, no_proxy: noProxy },
        detached: true,
        stdio: ['ignore', fd, fd],
      });
      child.on('error', () => {
        failed = true;
      });
      child.unref();
    } finally {
      fs.closeSync(fd);
    }
  }
  for (let i = 0; i < 60; i++) {
    await wait(250);
    if (failed || child?.exitCode != null || child?.signalCode) break;
    if (await ready())
      return (
        undo ||
        (() => {
          if (child?.pid && child.exitCode == null) child.kill();
        })
      );
  }
  undo?.();
  if (child?.pid && child.exitCode == null) child.kill();
  throw Error(
    name + ' 未就绪，请检查 ' + (auto && process.platform === 'linux' ? 'journalctl --user -u ' + name : log),
  );
}
MIU_SERVICE
cat >"$tmp/wxbot.mjs" <<'MIU_WXBOT'
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { randomBytes } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';
import { execFileSync, spawn } from 'node:child_process';
import { runUpdate } from './update.mjs';
import { start } from './service.mjs';

export function parseCredentials(text) {
  let obj = {};
  if (text.startsWith('{')) {
    try {
      obj = JSON.parse(text);
    } catch {
      throw Error('请将配置 JSON 粘贴为一行');
    }
  }
  const pick = (re) => text.match(re)?.[1];
  return {
    appKey: obj.appKey || obj.app_key || pick(/App\s*Key\s*[:：]\s*(\S+)/i),
    appSecret: obj.appSecret || obj.app_secret || pick(/App\s*Secret\s*[:：]\s*(\S+)/i),
    webhookSecret: obj.webhookSecret || obj.webhook_secret || pick(/Webhook\s*Secret\s*[:：]\s*(\S+)/i),
    deviceId: obj.deviceId || obj.device_id || pick(/Device\s*ID\s*[:：]\s*(\S+)/i),
  };
}
async function scan(call, deviceId, proxy) {
  const params = new URLSearchParams({
    device_id: deviceId,
    proxy_code: proxy,
    persist: '1',
    format: 'json',
  });
  const qr = await call('/login/qr?' + params, { device_id: deviceId });
  if (!qr.qr_png_base64) throw Error('未取得微信二维码');
  const bytes = Buffer.from(qr.qr_png_base64.replace(/^data:image\/\w+;base64,/, ''), 'base64');
  const route = '/' + randomBytes(20).toString('hex');
  const server = http.createServer((req, res) => {
    if (req.url !== route) return res.writeHead(404).end();
    res.writeHead(200, {
      'Content-Type': bytes[0] === 255 ? 'image/jpeg' : 'image/png',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(bytes);
  });
  await new Promise((ok, fail) => server.once('error', fail).listen(0, '127.0.0.1', ok));
  try {
    const port = server.address().port;
    const url = 'http://127.0.0.1:' + port + route;
    if (process.env.SSH_CONNECTION || (process.platform === 'linux' && !process.env.DISPLAY)) {
      console.log(
        '在本地另开终端，替换 SSH 地址后执行 ssh -N -L ' + port + ':127.0.0.1:' + port + ' 用户@主机',
      );
    } else {
      spawn(process.platform === 'darwin' ? 'open' : 'xdg-open', [url], { stdio: 'ignore' })
        .on('error', () => {})
        .unref();
    }
    console.log('在浏览器打开以下临时地址，用独立微信小号扫码确认：\n' + url);
    for (let i = 0; i < 80; i++) {
      await wait(3000);
      const r = await call('/login/qr/status?device_id=' + encodeURIComponent(deviceId));
      if (qr.attempt_id && r.attempt_id && qr.attempt_id !== r.attempt_id)
        throw Error('扫码会话已切换，请重试');
      const s = r.status || r.data?.status;
      if (['success', 'confirmed', 'logged_in', 'online'].includes(s)) return;
      if (['expired', 'failed'].includes(s)) break;
      if (s === 'need_verify') console.log('请在手机微信上完成安全验证。');
      if (s === 'scanned') console.log('请在微信小号上确认登录。');
    }
    throw Error('扫码未完成，请重新运行安装脚本');
  } finally {
    server.close();
    server.closeAllConnections();
  }
}
async function proxy(ctx, dir, call) {
  const { home, sec, read, base, state, save, choose } = ctx;
  const file = path.join(sec, 'wxproxy.json');
  const script = path.join(dir, 'wxproxy-client.mjs');
  const ready = () => {
    try {
      const current = read(path.join(home, 'run', 'wxproxy.status.json'));
      if (!current.connected || !(current.pid > 1)) return false;
      process.kill(current.pid, 0);
      return true;
    } catch {
      return false;
    }
  };
  if (!ready()) {
    if (state.auto === undefined)
      save({ auto: choose('登录系统后自动启动 Miu 和微信代理？', ['是', '否，仅本次启动'], 2) === 1 });
    if (!fs.existsSync(file))
      execFileSync(
        process.execPath,
        [script, 'setup', '--no-launchd', '--miu-home', home, '--auth-base', base],
        { stdio: 'ignore' },
      );
    try {
      ctx.stopProxy = await start(
        home,
        'wxproxy',
        [process.execPath, script, 'run', '--miu-home', home],
        state.auto,
        ready,
      );
    } catch (err) {
      delete state.auto;
      save({});
      throw err;
    }
  }
  const wp = read(file);
  if (!wp.proxyCode || !wp.socksUser || !wp.socksPass || !wp.host || !wp.port)
    throw Error('微信代理配置不完整');
  const check = await call('/login/proxy-check', { proxy_code: wp.proxyCode });
  if (!check.reachable) throw Error('微信代理不可用，未申请二维码');
  const endpoint =
    'socks5h://' +
    encodeURIComponent(wp.socksUser) +
    ':' +
    encodeURIComponent(wp.socksPass) +
    '@' +
    wp.host +
    ':' +
    wp.port;
  const exit = execFileSync(
    'curl',
    ['-q', '-fsS', '--noproxy', '', '--max-time', '12', '-K', '-', 'https://myip.ipip.net'],
    {
      input: 'proxy = ' + JSON.stringify(endpoint) + '\n',
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'ignore'],
    },
  );
  if (
    !/来自于：中国\s+/.test(exit) ||
    /香港|澳门|台湾|阿里云|腾讯云|华为云|百度云|金山云|UCloud|青云|京东云|亚马逊|AWS|Azure|GCP|Cloudflare|DigitalOcean|Linode|Vultr|机房|数据中心|IDC/i.test(
      exit,
    )
  )
    throw Error('无法确认家宽出口，请检查代理或改用 ClawBot。未申请二维码。');
  return wp.proxyCode;
}
export async function connectWxbot(ctx) {
  try {
    await configureWxbot(ctx);
  } catch (e) {
    ctx.stopProxy?.();
    if (ctx.stopProxy) {
      delete ctx.state.auto;
      ctx.save({});
    }
    throw e;
  }
}
async function configureWxbot(ctx) {
  const { home, sec, cli, read, write, ask, choose, required, config, state, save } = ctx;
  const dir = path.join(home, 'plugins', 'wxbot');
  const file = path.join(sec, 'wxbot.json');
  console.log('仅限独立微信小号。需要家宽出口，云服务器建议选 ClawBot。');
  fs.mkdirSync(dir, { recursive: true });
  if (!fs.existsSync(path.join(dir, 'index.mjs'))) await runUpdate({ skipRestart: true });
  if (!fs.existsSync(path.join(dir, 'index.mjs'))) throw Error('微信插件未安装，请检查内测权限');
  const old = fs.existsSync(file) ? read(file) : {};
  const creds =
    old.appKey && old.appSecret && choose('微信小号凭据', ['继续使用已保存的凭据', '重新粘贴']) === 1
      ? old
      : parseCredentials(ask('粘贴服务商配置，换行后再按一次回车结束（隐藏输入）：\n', true, true));
  const base = read(path.join(dir, 'default.json')).base.replace(/\/+$/, '');
  if (!creds.appKey || !creds.appSecret || !base.startsWith('https://')) throw Error('未识别到小号凭据');
  async function call(route, body) {
    const res = await fetch(base + '/v1' + route, {
      method: body ? 'POST' : 'GET',
      headers: {
        'X-App-Key': creds.appKey,
        'X-App-Secret': creds.appSecret,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      redirect: 'error',
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) throw Error('微信服务返回 HTTP ' + res.status);
    return res.json();
  }
  const devices = (await call('/devices')).devices;
  if (!Array.isArray(devices) && devices !== null) throw Error('设备列表读取失败');
  let deviceId = creds.deviceId;
  if (!deviceId && devices?.length) {
    const list = devices.filter((d) => !d.online && d.status !== 'expired');
    if (!list.length) throw Error('没有可使用的离线设备，请检查小号设备状态');
    deviceId =
      list.length === 1
        ? list[0].device_id
        : list[
            choose(
              '选择设备',
              list.map((d) => d.device_id),
            ) - 1
          ].device_id;
  }
  if (!deviceId && choose('没有设备，是否使用账户配额创建？', ['创建', '取消'], 2) === 1) {
    const specs = (await call('/device/specs', {})).specs.filter((s) => !s.disabled && s.platform === 'mac');
    const spec = specs.find((s) => s.key === 'mac-4.2.1') || specs.sort((a, b) => b.sort - a.sort)[0];
    if (spec) deviceId = (await call('/device/init', { spec: spec.key })).device_id;
  }
  if (!deviceId) throw Error('未选择设备');
  const device = devices?.find((d) => d.device_id === deviceId);
  if (device?.status === 'expired' || (device?.online && state.scanned !== deviceId))
    throw Error('该设备已过期或已在线，未接管');
  write(file, { ...old, ...creds, base, deviceId });
  const proxyCode = await proxy(ctx, dir, call);
  if (!device?.online) {
    await scan(call, deviceId, proxyCode);
    save({ scanned: deviceId });
  }
  const friends = (await call('/contacts?device_id=' + encodeURIComponent(deviceId))).contacts.filter(
    (c) =>
      c.username &&
      !c.username.endsWith('@chatroom') &&
      !c.username.startsWith('gh_') &&
      (!c.contact_type || c.contact_type === 'friend'),
  );
  const search = required('输入主人主号的微信昵称、备注或 wxid：');
  const matches = friends.filter((c) => [c.username, c.remark, c.nickname, c.alias].includes(search));
  if (!matches.length) throw Error('没有找到主号，请先互加好友，再运行安装脚本');
  const pick = choose(
    '确认哪位好友拥有主人权限',
    matches
      .map((c) =>
        [c.remark, c.nickname, c.username]
          .filter(Boolean)
          .join(' ')
          .replace(/[\x00-\x1f]/g, ''),
      )
      .concat('取消'),
    matches.length + 1,
  );
  const owner = matches[pick - 1];
  if (!owner) throw Error('未绑定主人');
  // The CLI validates the channel against the registered plugins before binding.
  const before = read(config);
  write(config, { ...before, plugins: [...new Set([dir, ...(before.plugins || [])])] });
  try {
    execFileSync(
      cli,
      [
        'people',
        'link',
        'owner',
        'wxbot',
        owner.username,
        '--name',
        owner.remark || owner.nickname || '主人',
        '--trust',
        'owner',
      ],
      { stdio: 'ignore' },
    );
  } catch (e) {
    write(config, before);
    throw e;
  }
}
MIU_WXBOT
cat >"$tmp/wizard.mjs" <<'MIU_WIZARD'
import fs from 'node:fs';
import path from 'node:path';
import { isatty } from 'node:tty';
import { spawn, execFileSync } from 'node:child_process';
import { start, status } from './service.mjs';
import { connectWxbot } from './wxbot.mjs';

function line() {
  const b = Buffer.alloc(1),
    bytes = [];
  while (fs.readSync(0, b, 0, 1, null)) {
    if (b[0] === 10) return Buffer.from(bytes).toString().trim();
    bytes.push(b[0]);
  }
  throw Error('安装已暂停，再运行安装脚本即可继续');
}
export function ask(label, hidden = false, multiline = false) {
  const mute = hidden && isatty(0);
  const stty = (arg) => execFileSync('stty', [arg], { stdio: ['inherit', 'pipe', 'inherit'] });
  const old = mute && stty('-g').toString().trim();
  if (mute) stty('-echo');
  try {
    fs.writeSync(1, label);
    let value = line();
    if (multiline && value && !value.startsWith('{')) {
      for (;;) {
        const next = line();
        if (!next) break;
        value += '\n' + next;
      }
    }
    return value;
  } finally {
    if (mute) stty(old);
    if (hidden) console.log();
  }
}
function choose(title, options, def = 1) {
  console.log('\n' + title);
  options.forEach((v, i) => console.log('  ' + (i + 1) + '. ' + v));
  for (;;) {
    const n = Number(ask('输入数字，回车选 ' + def + '：') || def);
    if (Number.isInteger(n) && n >= 1 && n <= options.length) return n;
  }
}
function setKey(file, key, value, write) {
  const rows = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').split('\n') : [];
  const keep = rows.filter((l) => l && !l.startsWith(key + '='));
  if (value) keep.push(key + '=' + value);
  write(file, keep.join('\n') + '\n');
}
function required(label, hidden = false) {
  for (;;) {
    const value = ask(label, hidden);
    if (value && !/[\x00-\x1f]/.test(value)) return value;
  }
}
function authorize(cli) {
  return new Promise((resolve, reject) => {
    const child = spawn(cli, ['login', 'chatgpt'], { stdio: ['inherit', 'pipe', 'inherit'] });
    let output = '',
      hinted = false;
    child.stdout.on('data', (data) => {
      process.stdout.write(data);
      output += data;
      const port = output.match(/127\.0\.0\.1(?:%3A|:)(\d+)/i)?.[1];
      if (
        port &&
        !hinted &&
        (process.env.SSH_CONNECTION || (process.platform === 'linux' && !process.env.DISPLAY))
      ) {
        console.log('远程登录时先在本地另开终端，将 用户@主机 换成实际 SSH 地址，执行');
        console.log('ssh -N -L ' + port + ':127.0.0.1:' + port + ' 用户@主机');
        console.log('保持隧道连接，再用本地浏览器打开上面的授权链接。');
        hinted = true;
      }
    });
    child.on('error', reject);
    child.on('close', (code) => (code === 0 ? resolve() : reject(Error('ChatGPT 授权未完成'))));
  });
}
async function brain(ctx) {
  const { cli, sec, config, read, write } = ctx;
  const cfg = read(config);
  const envFile = path.join(sec, 'env');
  const envText = fs.existsSync(envFile) ? fs.readFileSync(envFile, 'utf8') : '';
  const hasFreeLlm =
    /^DEEPSEEK_API_KEY=miup_/m.test(envText) &&
    /miulab\.ai/i.test(String(cfg.providers?.deepseek?.baseUrl || ''));
  const opts = hasFreeLlm
    ? ['免费试用额度（MiuLab 托管 DeepSeek，已自动配好）', 'ChatGPT / Codex 订阅', 'DeepSeek API Key（自备）', 'OpenAI 兼容 API']
    : ['ChatGPT / Codex 订阅', 'DeepSeek API Key（自备）', 'OpenAI 兼容 API'];
  const picked = choose('选择大脑', opts);
  const choice = hasFreeLlm ? picked - 1 : picked;
  let model;
  if (choice === 0) {
    model = cfg.router?.model || 'deepseek/deepseek-flash';
    console.log('已使用免费试用额度 ' + model);
    return;
  } else if (choice === 1) {
    const models = ['gpt-6.3-astra', 'gpt-6.1-terra', 'gpt-6.2-sol'];
    model = 'chatgpt/' + models[choose('选择模型', models) - 1];
    const signed = () => {
      const file = path.join(sec, 'chatgpt.json');
      if (!fs.existsSync(file)) return false;
      const token = read(file);
      return (
        Boolean(token.refresh_token || token.access_token) &&
        String(token.scope).split(' ').includes('chatgpt.tokens.use.direct')
      );
    };
    if (!signed()) await authorize(cli);
    if (!signed()) throw Error('尚未获得 ChatGPT 订阅使用权限');
  } else if (choice === 2) {
    model = 'deepseek/deepseek-flash';
    if (cfg.providers?.deepseek?.baseUrl && /miulab\.ai/i.test(cfg.providers.deepseek.baseUrl)) {
      delete cfg.providers.deepseek.baseUrl;
    }
    setKey(
      envFile,
      'DEEPSEEK_API_KEY',
      required('DeepSeek API Key（隐藏输入）：', true),
      write,
    );
  } else {
    let url;
    for (;;) {
      try {
        url = new URL(required('API 地址（含 /v1）：'));
        if (
          !url.username &&
          !url.password &&
          !url.search &&
          !url.hash &&
          (url.protocol === 'https:' ||
            (url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)))
        )
          break;
      } catch {}
      console.log('请使用 HTTPS 或本机 HTTP 地址。');
    }
    model = 'custom/' + required('模型 ID：').replace(/^custom\//, '');
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    const key = local ? ask('API Key（本地可留空）：', true) : required('API Key（隐藏输入）：', true);
    cfg.providers ??= {};
    cfg.providers.custom = {
      api: 'openai-chat',
      baseUrl: url.href.replace(/\/+$/, ''),
      keyEnv: key ? 'CUSTOM_OPENAI_API_KEY' : null,
    };
    setKey(envFile, 'CUSTOM_OPENAI_API_KEY', key, write);
  }
  for (const role of ['router', 'worker', 'background']) cfg[role] = { ...cfg[role], model };
  write(config, cfg);
  console.log('已配置 ' + model);
}
export async function wizard(ctx) {
  const { home, cli, write, read, sec, marker } = ctx;
  const state = read(marker);
  function save(changes) {
    Object.assign(state, changes);
    write(marker, state);
  }
  if (await status(home)) {
    if (state.channel && state.model) {
      fs.unlinkSync(marker);
      console.log('✓ Miu 已在运行。');
      return;
    }
    throw Error('Miu 正在运行，请先暂停 Miu，再运行安装脚本继续设置。');
  }
  if (!state.named) {
    const file = path.join(home, 'vault', 'me.md');
    const before = fs.readFileSync(file, 'utf8');
    const current = before.match(/^我叫([^，,\n]+)/m)?.[1];
    if (current) {
      let name;
      do {
        name = ask('给小 Miu 取个名字（回车保留 ' + current + '）：');
      } while (name.length > 40 || /[\x00-\x1f，,]/.test(name));
      if (name) {
        write(
          file,
          before.replace(/^我叫[^，,\n]+/m, () => '我叫' + name),
        );
        try {
          execFileSync(
            'git',
            [
              '-C',
              path.dirname(file),
              '-c',
              'user.name=miu',
              '-c',
              'user.email=miu@localhost',
              'commit',
              '-qm',
              '设置名字',
              '--',
              'me.md',
            ],
            { stdio: 'ignore' },
          );
        } catch {}
      }
    }
    save({ named: true });
  }
  while (!state.model) {
    try {
      await brain(ctx);
      save({ model: true });
    } catch (e) {
      if (e.message.startsWith('安装已暂停')) throw e;
      console.log('模型配置未完成，请重新选择。按 Ctrl+C 暂停。');
    }
  }
  while (!state.channel) {
    try {
      const channel = choose('连接微信', [
        'ClawBot · 微信私聊',
        '微信小号 · 第三方 wxbot，存在封号风险',
        '稍后连接',
      ]);
      if (channel === 1) {
        console.log('请用主人微信扫码，扫码者会成为主人。');
        execFileSync(cli, ['clawbot', 'login'], { stdio: 'inherit' });
        const account = read(path.join(sec, 'weixin.json'));
        const stateFile = path.join(sec, 'weixin-state.json');
        const connection = fs.existsSync(stateFile) ? read(stateFile) : {};
        if (!account.token || (connection.botId === account.botId && connection.stale))
          throw Error('ClawBot 尚未连接');
        execFileSync(cli, ['clawbot', 'status'], { stdio: 'inherit' });
      }
      if (channel === 2) {
        await connectWxbot({ ...ctx, ask, choose, required, save, state });
      }
      save({ channel });
    } catch (e) {
      if (e.message.startsWith('安装已暂停')) throw e;
      console.log(e.cmd ? '微信连接未完成。' : e.message);
      console.log('可以重试或稍后连接。');
    }
  }
  if (state.auto === undefined)
    save({ auto: choose('登录系统后自动启动 Miu？', ['是', '否，仅本次启动'], 2) === 1 });
  if (!(await status(home))) {
    try {
      await start(home, 'miu', [cli, 'daemon'], state.auto);
    } catch (e) {
      const wasAuto = state.auto;
      delete state.auto;
      save({});
      if (!wasAuto) throw e;
      console.log(e.message);
      if (choose('改为仅本次启动？', ['启动', '暂停安装']) === 2)
        throw Error('已暂停，重新执行安装脚本即可继续。');
      save({ auto: false });
      await start(home, 'miu', [cli, 'daemon'], false);
    }
  }
  fs.unlinkSync(marker);
  console.log('✓ Miu 已启动。运行 ~/.local/bin/miu status 查看状态。');
  if (state.channel === 3) console.log('稍后可运行 ~/.local/bin/miu clawbot login 连接微信。');
}
MIU_WIZARD
cat >"$tmp/install.mjs" <<'MIU_INSTALL'
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync, spawnSync } from 'node:child_process';
import { ask, wizard } from './wizard.mjs';
import { runUpdate } from './update.mjs';

const home = process.env.MIU_HOME;
const root = path.join(os.homedir(), '.miu-engine');
const sec = path.join(home, 'secrets');
const config = path.join(home, 'config.json');
const auth = path.join(sec, 'auth.json');
const base = 'https://api.miulab.ai/auth';
const read = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
function write(file, value) {
  const temp = file + '.new-' + process.pid;
  fs.writeFileSync(temp, typeof value === 'string' ? value : JSON.stringify(value, null, 2) + '\n', {
    flag: 'wx',
    mode: 0o600,
  });
  fs.renameSync(temp, file);
}
async function post(route, data) {
  const result = await fetch(base + route, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
    redirect: 'error',
    signal: AbortSignal.timeout(30000),
  });
  const reply = await result.json();
  if (!result.ok || reply.ok === false) throw new Error(reply.code || '登录失败 ' + result.status);
  return reply;
}
async function login() {
  const email = ask('Miu 邮箱：');
  const inviteCode = ask('邀请码（已有账号按回车）：', true);
  await post('/email/start', { email });
  const code = ask('邮件验证码：', true);
  const r = await post('/email/verify', {
    email,
    code,
    deviceName: os.hostname(),
    ...(inviteCode && { inviteCode }),
  });
  if (!r.sessionToken) throw Error('登录未返回会话');
  fs.mkdirSync(sec, { recursive: true, mode: 0o700 });
  write(auth, { base, email, userId: r.userId, sessionToken: r.sessionToken });
  return r.cloudBundle || {};
}
const CANONICAL_CLI_ENTRY = 'miu-personal-agent/node_modules/miu-harness/src/cli.mjs';
const FALLBACK_CLI_ENTRY = 'miu-harness/src/cli.mjs';
const MIULAB_NO_PROXY =
  '127.0.0.1,localhost,miulab.ai,.miulab.ai,api.miulab.ai,app.miulab.ai,go.miulab.ai,share.miulab.ai';

function resolveCliEntry() {
  if (fs.existsSync(path.join(root, CANONICAL_CLI_ENTRY))) return CANONICAL_CLI_ENTRY;
  return FALLBACK_CLI_ENTRY;
}

function seedPluginsEntry() {
  const paPlugins = path.join(root, 'miu-personal-agent', 'plugins');
  const cfg = fs.existsSync(config) ? read(config) : {};
  const list = Array.isArray(cfg.plugins) ? cfg.plugins : [];
  if (!list.includes(paPlugins)) {
    cfg.plugins = [paPlugins, ...list];
    write(config, cfg);
  }
}

function upsertEnvKey(file, key, value) {
  if (!value) return;
  const rows = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n').split('\n') : [];
  const keep = rows.filter((l) => l && !l.startsWith(key + '='));
  keep.push(key + '=' + String(value).replace(/[\r\n]/g, ''));
  write(file, keep.join('\n') + '\n');
}

// Transitional fallback until OTA >= 2026.12.23.14 ships `miu bootstrap` everywhere (sunset: 2027-01-06).
function fallbackBootstrap(cli, bundle) {
  const cfg = fs.existsSync(config) ? read(config) : {};
  const b = bundle || {};
  cfg.plugins = [...new Set([path.join(root, 'miu-personal-agent', 'plugins'), ...(Array.isArray(cfg.plugins) ? cfg.plugins : [])])];
  cfg.limits = {
    maxWorkers: 10, humanWaitMin: 60, routerBashTimeoutS: 10, workerBashTimeoutS: 120,
    routerBashMaxTimeoutS: 30, routerJobMaxMin: 10, workerContextTokens: 140000, memoryTokens: 2500,
    ...(cfg.limits || {}),
  };
  cfg.inbound ??= { stranger: 'log', group: 'log', mentionedBy: ['owner', 'family', 'friends'] };
  if (b.share?.token && b.share.base) {
    cfg.share = { base: String(b.share.base).replace(/\/+$/, ''), days: 30 };
    write(path.join(sec, 'share.json'), { token: b.share.token });
  }
  if (b.hooks?.base && b.hooks.in && b.hooks.pull) {
    cfg.hooks = { base: String(b.hooks.base).replace(/\/+$/, '') };
    write(path.join(sec, 'hooks.json'), { in: b.hooks.in, pull: b.hooks.pull });
  }
  if (b.handoff?.relay) {
    cfg.handoff = {
      ...(cfg.handoff || {}),
      relay: String(b.handoff.relay).replace(/\/+$/, ''),
      event: cfg.handoff?.event || 'case "$MIU_DESK_EVENT" in return|idle|closed) miu task steer "$MIU_DESK_HOLDER" "[交接页面] $MIU_DESK_TEXT" ;; takeover) grep -q \'"state": *"running"\' "${MIU_HOME:-$HOME/miu}/tasks/$MIU_DESK_HOLDER/status.json" 2>/dev/null && miu task steer "$MIU_DESK_HOLDER" "[交接页面] $MIU_DESK_TEXT" ;; esac',
    };
  }
  if (b.web?.base && b.web.key) {
    cfg.web = { base: String(b.web.base).replace(/\/+$/, ''), provider: b.web.provider || 'octen' };
    write(path.join(sec, 'octen.json'), { key: b.web.key });
  }
  if (b.image?.base && b.image.key) {
    cfg.image = { base: String(b.image.base).replace(/\/+$/, ''), provider: b.image.provider || 'gemini' };
    upsertEnvKey(path.join(sec, 'env'), 'GEMINI_API_KEY', b.image.key);
  }
  if (b.cdn?.url && b.cdn.token) {
    const wxPath = path.join(sec, 'wxbot.json');
    const wx = fs.existsSync(wxPath) ? read(wxPath) : {};
    write(wxPath, { ...wx, cdn: { url: String(b.cdn.url).replace(/\/+$/, ''), token: b.cdn.token } });
  }
  if (b.llm?.key && !cfg.router?.model) {
    const m = b.llm.model || 'deepseek/deepseek-flash';
    cfg.providers = { ...(cfg.providers || {}), deepseek: { ...((cfg.providers && cfg.providers.deepseek) || {}), baseUrl: String(b.llm.base || 'https://api.miulab.ai/llm').replace(/\/+$/, '') } };
    cfg.router = { model: m, effort: 'medium' };
    cfg.worker = { model: m, effort: 'high' };
    cfg.background = { model: m, effort: 'high', max: 1, conv: 'p:owner' };
    upsertEnvKey(path.join(sec, 'env'), 'DEEPSEEK_API_KEY', b.llm.key);
  }
  write(config, cfg);
  try {
    const existing = execFileSync(cli, ['at', 'list'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    if (!existing.includes('15 4,13,18 * * *') && !existing.includes('0 4 * * *')) {
      execFileSync(cli, ['at', '--cron', '15 4,13,18 * * *', '--miu', 'memory run'], { stdio: 'ignore' });
    }
  } catch {}
}

function bootstrapWithEngine(cli, bundle) {
  seedPluginsEntry();
  const r = spawnSync(cli, ['bootstrap', '--bundle', '-'], {
    input: JSON.stringify(bundle || {}),
    encoding: 'utf8',
  });
  if (r.status === 0) return;
  const errTxt = `${r.stdout || ''}\n${r.stderr || ''}`;
  if (/unknown command|bootstrap/i.test(errTxt) && r.status !== 0) {
    fallbackBootstrap(cli, bundle);
    return;
  }
  throw new Error(errTxt.trim() || 'miu bootstrap 失败');
}

const quote = (s) => "'" + s.replaceAll("'", "'\\''") + "'";
function wrapper(name, entry) {
  const file = path.join(os.homedir(), '.local', 'bin', name);
  write(
    file,
    [
      '#!/bin/sh',
      '# Miu CLI installer',
      'unset CUSTOM_OPENAI_API_KEY GEMINI_API_KEY GOOGLE_API_KEY OPENAI_API_KEY DEEPSEEK_API_KEY ANTHROPIC_API_KEY OPENROUTER_API_KEY OCTEN_API_KEY XAI_API_KEY',
      '[ -n "$MIU_HOME" ] || MIU_HOME=' + quote(home),
      'export MIU_HOME',
      'export MIU_NODE=' + quote(process.execPath),
      'export NO_PROXY="${NO_PROXY:+$NO_PROXY,}' + MIULAB_NO_PROXY + '"',
      'export no_proxy="$NO_PROXY"',
      'export PATH=' + quote(path.dirname(process.execPath)) + ':"$HOME/.local/bin:$PATH"',
      'exec ' + quote(process.execPath) + ' ' + quote(path.join(root, entry)) + ' "$@"',
      '',
    ].join('\n'),
  );
  fs.chmodSync(file, 0o755);
  return file;
}
async function install() {
  const fresh = !fs.existsSync(config);
  const marker = path.join(sec, 'cli-setup.json');
  const manual = process.argv.includes('--setup');
  const minimal = process.argv.includes('--install-only');
  if (!minimal && (fresh || manual || fs.existsSync(marker)))
    console.log('欢迎使用 Miu。中断后可重新执行安装脚本继续。');
  const pending = path.join(sec, 'cli-bundle.json');
  const didLogin = process.argv.includes('--login') || !fs.existsSync(auth);
  if (didLogin) {
    const bundle = await login();
    write(pending, bundle);
  }
  if (fresh && !minimal && !fs.existsSync(marker)) write(marker, { initializing: true });
  if (!fresh && manual && !fs.existsSync(marker)) write(marker, { named: true });
  const { sessionToken } = read(auth);
  if (!sessionToken) throw new Error('请加 --login 重新登录');
  // Mac-produced archives can contain harmless extended attributes.
  if (process.platform === 'linux') {
    const tar = execFileSync('/usr/bin/tar', ['--version'], { encoding: 'utf8' });
    if (tar.includes('GNU tar')) process.env.TAR_OPTIONS = '--warning=no-unknown-keyword';
  }
  if (
    !fs.existsSync(path.join(root, CANONICAL_CLI_ENTRY)) &&
    !fs.existsSync(path.join(root, FALLBACK_CLI_ENTRY))
  ) {
    await runUpdate({ sessionToken, skipRestart: true });
  }
  const cli = wrapper('miu', resolveCliEntry());
  wrapper('miu-update', 'bin/miu-update.mjs');
  const needsBootstrap = fresh || didLogin || fs.existsSync(pending) || (fs.existsSync(marker) && read(marker).initializing);
  if (needsBootstrap) {
    if (fresh || (fs.existsSync(marker) && read(marker).initializing)) {
      execFileSync(cli, ['init'], { stdio: 'ignore' });
    }
    bootstrapWithEngine(cli, fs.existsSync(pending) ? read(pending) : {});
    if (fresh || (fs.existsSync(marker) && read(marker).initializing)) {
      execFileSync(cli, ['init'], { stdio: 'ignore' });
    }
  }
  if (fs.existsSync(marker) && read(marker).initializing) write(marker, {});
  if (fs.existsSync(pending)) fs.unlinkSync(pending);
  execFileSync(cli, ['--help'], { stdio: 'ignore' });
  console.log('命令已安装到 ~/.local/bin。');
  if (!minimal && fs.existsSync(marker)) {
    await wizard({ cli, home, root, config, sec, base, read, write, marker });
  } else if (fresh) {
    const cfgAfter = fs.existsSync(config) ? read(config) : {};
    if (cfgAfter.router?.model) {
      console.log('已就绪（当前模型：' + cfgAfter.router.model + '）。运行 miu daemon 启动。');
    } else {
      console.log('运行 miu login chatgpt 授权，或配置模型后运行 miu daemon 启动。');
    }
  } else console.log('保留已有配置并已刷新云端凭据。运行 ~/.local/bin/miu doctor 检查环境。');
  if (!process.env.PATH.split(':').includes(path.dirname(cli)))
    console.log('当前终端可执行 export PATH="$HOME/.local/bin:$PATH"');
}
install().catch((e) => {
  console.error('安装未完成。', e.cmd ? '命令执行失败，请检查上方提示。' : e.message);
  process.exitCode = 1;
});
MIU_INSTALL
if ( : </dev/tty ) 2>/dev/null; then terminal=$(stty -g </dev/tty); fi
if [ -t 0 ] || [ -z "$terminal" ]; then
  "$node" "$tmp/install.mjs" "$@"
else
  "$node" "$tmp/install.mjs" "$@" </dev/tty
fi
}
install_miu "$@"
