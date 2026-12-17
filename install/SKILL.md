---
name: install-miu-beta
description: Step-by-step guide for a coding agent (Claude Code, Codex, Antigravity, Cursor) to install and configure Miu (小miu) on a Mac / Mac mini via CLI with Email 6-digit OTP + 8-char beta invite code, custom persona & asset matching, ChatGPT/Codex or DeepSeek/OpenAI-compatible API, progressive WeChat (official ClawBot first, optional wxbot), Ego Lite browser, Miu Desk, optional Android phone (Miu Bridge), and multi-instance support.
---

# Installing Miu on Mac (Beta Agent Guide)

You are a coding agent setting up **Miu (小miu)** on any always-on Mac (Mac mini, Mac Studio, or a MacBook that stays powered on without sleeping).
> **Desktop App alternative**: If the user prefers a zero-terminal GUI with built-in chat and conversational onboarding, desktop installers for **macOS (Apple Silicon M1–M4), Windows (x64), and Linux (x64 `.deb` / `.AppImage`)** are live at `https://miulab.ai/download/`. Both methods are officially supported on Mac and share the same engine and cloud services; on Windows and Linux, use the desktop installer directly.

Every command and API contract below is verified against MiuLab's live beta services (`api.miulab.ai`, `go.miulab.ai`, `share.miulab.ai`). Follow the steps in order and verify every step by checking actual state.

## Non-Negotiable Rules

1. **Never print, echo, or repeat any secret.** Session tokens (`miua_...`), API keys (`miup_...`), `share`/`hooks` tokens, model API keys, wxbot `appKey`/`appSecret`, `MIU_BRIDGE_TOKEN`, and `$MIU_HOME/secrets/*` contents must be piped or written directly into `0600` files — never printed to stdout or repeated in chat.
2. **Never silently overwrite an existing `~/miu`!** Always check `~/miu` in Step 1 first. One Mac can run **multiple independent Miu instances** simultaneously by giving each its own `$MIU_HOME`, CLI wrapper (`miu-<name>`), and `launchd` label (`ai.miulab.miu-<name>`), while sharing `~/.miu-engine`.
3. **Ask the user ONLY what only they know:**
   - Install directory (only if `~/miu` already has files or they want a custom path / second cat).
   - Their **email** (for 6-digit login code) and **8-char beta invite code** (`MIU-XXXX-XXXX`, only needed on first activation; returning users restore automatically with email alone).
   - **Pet name, short intro** (personality, appearance, gender/species if customized — or skip to use default 小 Miu) and optional local photo file paths (they can also send photos later).
   - Their **model brain choice**: **ChatGPT / Codex subscription** (`$CLI_NAME login chatgpt`), **DeepSeek API Key**, or an **OpenAI-compatible API**.
   - **WeChat connection**: official **ClawBot** first (recommended default, main WeChat scan, zero ban risk, 1-on-1 chat), plus optional third-party **wxbot** afterwards if they also want group chats & Moments (spare account + home-broadband proxy, risk at their own discretion).
   - Whether they want to connect a spare Android phone for **phone app operation** (Step 9).
4. **Stop and diagnose clearly if any check fails.** Do not skip failed verifications.

---

## Step 1: Check Mac Environment, Network & Install Directory (`$MIU_HOME`)

1. Check architecture, Node.js, git, network, and whether `~/miu` already exists:

```bash
uname -m
node -v
git --version
curl -sS -o /dev/null -w "openai:%{http_code}\n" --max-time 8 https://api.openai.com/v1/models
curl -sS --max-time 8 https://api.miulab.ai/auth/healthz && echo ""
ls -la "$HOME/miu" 2>/dev/null || echo "DEFAULT_MIU_EMPTY"
```

- **Node.js**: requires `v22.5+` (for built-in `node:sqlite`). If missing or older, install Node 22 LTS (`brew install node@22` or `nvm install 22`).
- **OpenAI check**: `openai:401` is the healthy expected result (unauthenticated reachable). If `000` or `403`, tell the user their Mac needs a working proxy/TUN route to `api.openai.com` and `auth.openai.com` before continuing.
- **MiuLab Auth check**: expect `{"ok":true,"mailer":true,"wxbotAsset":true}`.
- **Proxy / VPN split routing (if the Mac runs Clash, Surge, v2rayN, or TUN mode)**: make sure **WeChat domains** (`wechat.com`, `weixin.qq.com`, `qpic.cn`, `qlogo.cn`) and **`go.miulab.ai` / `share.miulab.ai`** (Hong Kong relay) are set to **`DIRECT`** (bypass proxy). Routing WeChat through a proxy causes `wxproxy` (Step 6 Option B) to exit via the proxy IP instead of the user's home broadband IP; routing `go.miulab.ai` through an overseas proxy node causes periodic ~15-minute tunnel disconnects. Add these two lines to Clash / Surge / Mihomo rules:
  ```text
  DOMAIN,go.miulab.ai,DIRECT
  IP-CIDR,43.161.250.216/32,DIRECT,no-resolve
  ```
  For `api.miulab.ai` (Singapore, used for Auth/OTA/CDN), normal proxy/rule routing is fine — on mainland China Telecom direct lines, routing `api.miulab.ai` through a good proxy node is often much faster than direct for large media files.
- **Always-on Mac mini**: remind the user to disable automatic sleep in macOS System Settings → Energy / Battery if they want Miu online 24/7.

2. **Choose `$MIU_HOME`, `$CLI_NAME`, and `$LAUNCHD_LABEL`:**
   - If `~/miu` does **not** exist (or is empty) and the user didn't specify a custom path:
     ```bash
     export MIU_HOME="$HOME/miu"
     export CLI_NAME="miu"
     export LAUNCHD_LABEL="ai.miulab.miu"
     ```
   - If `~/miu` **already contains files** (or the user wants a custom directory / a second cat on the same Mac):
     **STOP and ask the user** before touching anything:
     - **Option 1 (Recommended when `~/miu` has existing data or running multiple cats)**: Install into a separate directory (e.g., `~/miu-trial` or `~/miu-<slug>`), with its own CLI command (`miu-<slug>`) and launchd label (`ai.miulab.miu-<slug>`). Multiple instances share `~/.miu-engine` cleanly with zero socket/port conflicts (`daemon.sock` lives inside each `$MIU_HOME/run/`). Note: each instance needs its own WeChat login, and two instances should not control the same USB-plugged phone at the same time.
     - **Option 2**: Reuse/upgrade the existing `~/miu` (back up `config.json` first).

   Set the three variables for all remaining commands (for example, for slug `trial`):
   ```bash
   export MIU_HOME="$HOME/miu-trial"
   export CLI_NAME="miu-trial"
   export LAUNCHD_LABEL="ai.miulab.miu-trial"
   ```

---

## Step 2: Email 6-Digit Login & Beta Activation

Ask the user for:
- Their **email address**
- Their **8-character invite code** (`MIU-XXXX-XXXX`, if activating for the first time)

1. Request a 6-digit verification code (sent from `Miu <noreply@miulab.ai>`):

```bash
USER_EMAIL="<user-email>"
curl -fsS -X POST "https://api.miulab.ai/auth/email/start" \
  -H "Content-Type: application/json" \
  -d "{\"email\":\"$USER_EMAIL\"}" && echo ""
```

2. Ask the user for the **6-digit code** they received in their email (valid for 5 minutes, max 5 attempts).

3. Verify the code (passing `inviteCode` for new users; omit or leave empty for returning users) and pipe the returned `sessionToken` and `cloudBundle` directly into `$MIU_HOME/secrets/*` (`0600`) and `$MIU_HOME/config.json` **without printing any secrets**:

```bash
USER_EMAIL="<user-email>"
OTP_CODE="<6-digit-code>"
INVITE_CODE="<MIU-XXXX-XXXX-or-empty>"
DEVICE_NAME="$(scutil --get ComputerName 2>/dev/null || hostname -s)"

MIU_HOME="$MIU_HOME" USER_EMAIL="$USER_EMAIL" OTP_CODE="$OTP_CODE" INVITE_CODE="$INVITE_CODE" DEVICE_NAME="$DEVICE_NAME" node -e '
const fs = require("fs"), os = require("os"), path = require("path");
(async () => {
  const payload = {
    email: process.env.USER_EMAIL,
    code: process.env.OTP_CODE,
    deviceName: process.env.DEVICE_NAME,
  };
  if (process.env.INVITE_CODE) payload.inviteCode = process.env.INVITE_CODE;

  const res = await fetch("https://api.miulab.ai/auth/email/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const resp = await res.json();
  if (!res.ok || !resp.ok || !resp.cloudBundle) {
    console.error("Verify failed:", res.status, resp.code || resp.error || resp.msg);
    process.exit(1);
  }

  const miu = process.env.MIU_HOME || path.join(os.homedir(), "miu");
  const sec = path.join(miu, "secrets");
  fs.mkdirSync(sec, { recursive: true, mode: 0o700 });
  const writeSecret = (name, obj) =>
    fs.writeFileSync(path.join(sec, name), JSON.stringify(obj, null, 2) + "\n", { mode: 0o600 });

  writeSecret("auth.json", {
    base: "https://api.miulab.ai/auth",
    email: resp.email,
    userId: resp.userId,
    sessionToken: resp.sessionToken,
  });

  const b = resp.cloudBundle;
  const cfgPath = path.join(miu, "config.json");
  if (fs.existsSync(cfgPath)) fs.copyFileSync(cfgPath, cfgPath + ".bak");
  const cfg = fs.existsSync(cfgPath) ? JSON.parse(fs.readFileSync(cfgPath, "utf8")) : {};

  if (b.share?.base && b.share?.token) {
    cfg.share = { base: b.share.base, days: 30 };
    writeSecret("share.json", { token: b.share.token });
  }
  if (b.hooks?.base && b.hooks?.in && b.hooks?.pull) {
    cfg.hooks = { base: b.hooks.base };
    writeSecret("hooks.json", { in: b.hooks.in, pull: b.hooks.pull });
  }
  if (b.handoff?.relay) {
    cfg.handoff = { ...(cfg.handoff || {}), relay: b.handoff.relay };
  }
  if (b.web?.base && b.web?.key) {
    cfg.web = { provider: b.web.provider || "octen", base: b.web.base };
    writeSecret("octen.json", { key: b.web.key });
  }
  if (b.image?.base && b.image?.key) {
    cfg.image = { provider: b.image.provider || "gemini", base: b.image.base };
    const envPath = path.join(sec, "env");
    const lines = fs.existsSync(envPath)
      ? fs.readFileSync(envPath, "utf8").split(/\r?\n/).filter((l) => l && !l.startsWith("GEMINI_API_KEY="))
      : [];
    lines.push("GEMINI_API_KEY=" + b.image.key);
    fs.writeFileSync(envPath, lines.join("\n") + "\n", { mode: 0o600 });
  }
  if (b.cdn?.url && b.cdn?.token) {
    const wxPath = path.join(sec, "wxbot.json");
    const wx = fs.existsSync(wxPath) ? JSON.parse(fs.readFileSync(wxPath, "utf8")) : {};
    wx.cdn = { url: b.cdn.url, token: b.cdn.token };
    writeSecret("wxbot.json", wx);
  }
  fs.writeFileSync(cfgPath, JSON.stringify(cfg, null, 2) + "\n", { mode: 0o644 });

  console.log("Auth OK:", {
    isNew: resp.isNew,
    userId: resp.userId,
    miuHome: miu,
    services: {
      share: Boolean(b.share?.token),
      hooks: Boolean(b.hooks?.pull),
      web: Boolean(b.web?.key),
      image: Boolean(b.image?.key),
      cdn: Boolean(b.cdn?.token),
    },
  });
})();
'
```

- If `Verify failed: 400 invite_required`, ask the user for their 8-char invite code and rerun step 3 (the 6-digit OTP is NOT consumed when `invite_required` is returned).

---

## Step 3: Install Miu Engine & CLI

1. Download the latest beta engine bundle from `/auth/ota/manifest.json` using the user's `sessionToken` from Step 2 (`$MIU_HOME/secrets/auth.json`, never print the token; bundle includes `miu-harness`, `miu-personal-agent`, open-source `miu-desk`, `miu-update`, and official **ClawBot** — do NOT download `wxbot` yet unless the user chooses Option B in Step 6), verify its Ed25519 signature + SHA256, and unpack into `~/.miu-engine/versions/<version>` with atomic `current` symlinks:

```bash
mkdir -p "$HOME/.miu-engine/versions" "$HOME/.local/bin" "$MIU_HOME/plugins"

MIU_HOME="$MIU_HOME" node -e '
const fs = require("fs"), os = require("os"), path = require("path"), crypto = require("crypto");
const { execFileSync } = require("child_process");
const PUB = Buffer.from("tBQlatxr3PLAPlIeUJf5QEi0fR2Hri/dxB7TgXYrlHY=", "base64");
const SPKI = Buffer.concat([Buffer.from("302a300506032b6570032100", "hex"), PUB]);
(async () => {
  const miu = process.env.MIU_HOME || path.join(os.homedir(), "miu");
  const auth = JSON.parse(fs.readFileSync(path.join(miu, "secrets/auth.json"), "utf8"));
  const headers = { Authorization: "Bearer " + auth.sessionToken };
  const mRes = await fetch("https://api.miulab.ai/auth/ota/manifest.json", { headers });
  if (!mRes.ok) throw new Error("Manifest fetch failed: HTTP " + mRes.status);
  const m = await mRes.json();
  const payload = Buffer.from(`miu-ota-v1\n${m.version}\n${String(m.sha256).toLowerCase()}\n${m.url}`, "utf8");
  const ok = crypto.verify(null, payload, crypto.createPublicKey({ key: SPKI, format: "der", type: "spki" }), Buffer.from(m.signature, "base64"));
  if (!ok) throw new Error("Manifest Ed25519 signature invalid");
  const dlRes = await fetch(m.url, { headers });
  if (!dlRes.ok) throw new Error("Engine download failed: HTTP " + dlRes.status);
  const buf = Buffer.from(await dlRes.arrayBuffer());
  const hash = crypto.createHash("sha256").update(buf).digest("hex");
  if (hash !== String(m.sha256).toLowerCase()) throw new Error(`SHA256 mismatch: ${hash} !== ${m.sha256}`);
  const root = path.join(os.homedir(), ".miu-engine");
  const verDir = path.join(root, "versions", m.version);
  fs.rmSync(verDir, { recursive: true, force: true });
  fs.mkdirSync(verDir, { recursive: true });
  fs.writeFileSync("/tmp/miu-engine.tar.gz", buf);
  execFileSync("/usr/bin/tar", ["-xzf", "/tmp/miu-engine.tar.gz", "-C", verDir]);
  fs.unlinkSync("/tmp/miu-engine.tar.gz");
  const link = (target, dst) => {
    try { fs.rmSync(dst, { recursive: true, force: true }); } catch {}
    fs.symlinkSync(target, dst);
  };
  link(path.join("versions", m.version), path.join(root, "current"));
  for (const name of ["miu-harness", "miu-personal-agent", "miu-desk", "Assets", "bin", "engine-version.json"]) {
    link(path.join("current", name), path.join(root, name));
  }
  console.log("Engine verified & linked OK: v" + m.version, buf.length, "bytes");
})();
'
```

2. Create `~/.local/bin/$CLI_NAME` (pinned to `$MIU_HOME` and Node 22, and stripping inherited shell API keys so a developer's `~/.zshrc` `GEMINI_API_KEY` or `OPENAI_API_KEY` never overrides `$MIU_HOME/secrets/env` managed proxy keys!) and `~/.local/bin/miu-update` (atomic OTA self-updater):

```bash
NODE_BIN="$(command -v node)"
cat > "$HOME/.local/bin/$CLI_NAME" <<EOF
#!/bin/sh
unset GEMINI_API_KEY GOOGLE_API_KEY OPENAI_API_KEY DEEPSEEK_API_KEY ANTHROPIC_API_KEY OPENROUTER_API_KEY OCTEN_API_KEY XAI_API_KEY
export MIU_HOME="\${MIU_HOME:-$MIU_HOME}"
exec "$NODE_BIN" "\$HOME/.miu-engine/miu-harness/src/cli.mjs" "\$@"
EOF
chmod 755 "$HOME/.local/bin/$CLI_NAME"

cat > "$HOME/.local/bin/miu-update" <<EOF
#!/bin/sh
exec "$NODE_BIN" "\$HOME/.miu-engine/bin/miu-update.mjs" "\$@"
EOF
chmod 755 "$HOME/.local/bin/miu-update"

export PATH="$HOME/.local/bin:$PATH"
"$CLI_NAME" --help | head -n 6
miu-update --version
```

Add `export PATH="$HOME/.local/bin:$PATH"` to `~/.zshrc` if not already present.

---

## Step 4: Initialize `$MIU_HOME`, Persona (`vault/me.md`), Photos & Default Stickers

Ask the user:
1. **What should their pet/assistant be called, and any personality/appearance/gender notes?** (optional — skip to keep default **小 Miu**, a sandy-gold short-haired cat).
2. **Optional**: do they have any local photos or illustrations to put in `$MIU_HOME/media/photos/` right now? (**Explicitly tell them this is optional** — they can send photos anytime later.)

Initialize `$MIU_HOME`:

```bash
"$CLI_NAME" init
mkdir -p "$MIU_HOME/media/photos"
```

**Default Miu Photos & Starter Stickers Rule (CRITICAL — judge both together!):**
Miu ships with default sandy-gold real-cat photos (`media/photos/miu-*`) and 30 default starter stickers (`~/.miu-engine/Assets/stickers-starter.json`, used by `wxbot` at `$MIU_HOME/channels/wxbot/stickers.json`).
- **If the user skips customization, keeps default 小 Miu, or only describes personality/role without conflicting appearance/species**:
  - Keep `$HOME/.miu-engine/miu-personal-agent/seed/vault/me.md` (updating the name/notes cleanly if customized) and keep the seeded default photos in `$MIU_HOME/media/photos/`.
  - If they enable `wxbot` in Step 6, copy `$HOME/.miu-engine/Assets/stickers-starter.json` into `$MIU_HOME/channels/wxbot/stickers.json` (do NOT overwrite existing entries).
- **If the user customizes a conflicting appearance, coat color, breed, or species** (e.g., silver-shaded cat, black cat, orange cat, dog, anime persona, butler, etc.):
  - Write a clean `$MIU_HOME/vault/me.md` reflecting the owner's exact name, species, gender, appearance, and personality (remember: `vault/me.md` overrides product defaults — never invent a gender the user didn't specify).
  - **Disable BOTH default Miu photos AND default starter stickers**: remove all seeded `miu-*` photos from `$MIU_HOME/media/photos/`, do **NOT** copy `stickers-starter.json` into `$MIU_HOME/channels/wxbot/stickers.json`, and write `disabled` to `$MIU_HOME/media/.disable-default-miu-assets`.
  - If the user provided local photo files, copy them into `$MIU_HOME/media/photos/` and list them in `$MIU_HOME/vault/me.md`.

---

## Step 5: Connect Model Brain (3 Options) & Write Production Config

Ask the user which model brain they want to use:
- **Option 1: ChatGPT / Codex subscription** (recommended if they have Plus/Pro; requires network access to OpenAI):
  ```bash
  "$CLI_NAME" login chatgpt
  ```
  Verify `$MIU_HOME/secrets/chatgpt.json` exists and is `0600`. Use model `"chatgpt/gpt-6.3-astra"`.
- **Option 2: DeepSeek API Key** (direct China access, no OpenAI VPN needed):
  Ask the user for their DeepSeek key (or read via `pbpaste` without printing it), append `DEEPSEEK_API_KEY=<key>` to `$MIU_HOME/secrets/env` (`0600`), and use model `"deepseek/deepseek-flash"`.
- **Option 3: OpenAI-compatible API**:
  Ask for `baseUrl`, `model`, and API key; store the key in `$MIU_HOME/secrets/env` (`0600`) and configure `providers` + `router`/`worker`/`background` in `$MIU_HOME/config.json`.

Merge the verified production model (`MODEL_ID` = `chatgpt/gpt-6.3-astra` or `deepseek/deepseek-flash` or custom), limits, inbound rules, and plugin paths into `$MIU_HOME/config.json`:

```bash
MODEL_ID="chatgpt/gpt-6.3-astra" # or "deepseek/deepseek-flash"
MIU_HOME="$MIU_HOME" MODEL_ID="$MODEL_ID" node -e '
const fs = require("fs"), os = require("os"), path = require("path");
const miu = process.env.MIU_HOME || path.join(os.homedir(), "miu");
const model = process.env.MODEL_ID || "chatgpt/gpt-6.3-astra";
const p = path.join(miu, "config.json");
if (fs.existsSync(p)) fs.copyFileSync(p, p + ".bak");
const cfg = fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, "utf8")) : {};
cfg.router = { model, effort: "medium" };
cfg.worker = { model, effort: "high" };
cfg.background = { model, effort: "high", max: 1, conv: "p:owner" };
cfg.limits = {
  maxWorkers: 10,
  humanWaitMin: 60,
  routerBashTimeoutS: 10,
  workerBashTimeoutS: 120,
  routerBashMaxTimeoutS: 30,
  routerJobMaxMin: 10,
};
cfg.inbound = { stranger: "log", group: "log", mentionedBy: ["owner", "family", "friends"] };
const enginePlugins = path.join(os.homedir(), ".miu-engine", "miu-personal-agent", "plugins");
cfg.plugins = Array.from(new Set([enginePlugins, ...(Array.isArray(cfg.plugins) ? cfg.plugins : [])]));
fs.writeFileSync(p, JSON.stringify(cfg, null, 2) + "\n", { mode: 0o644 });
console.log("config.json ready:", { model, keys: Object.keys(cfg) });
'
```

---

## Step 6: Connect WeChat (Progressive: Official ClawBot First → Optional `wxbot`)

**Recommend connecting official ClawBot first** (zero ban risk, works directly with the user's main WeChat for 1-on-1 chat). After ClawBot is connected (or skipped), ask whether they also want to add optional third-party **wxbot** for group chats & Moments (both channels can run side-by-side):

| Option | Channel | Capabilities | Risk & Prerequisites |
| --- | --- | --- | --- |
| **Option A (Default · Recommended)** | **ClawBot（微信官方通道）** | 仅支持 **1 对 1 私聊**；**没有群聊、没有朋友圈功能** | 腾讯官方 iLink 通道，**安全无封号风险**；直接用自己的微信扫码即可，无需小号、无需第三方凭据 |
| **Option B (Optional · Full WeChat)** | **wxbot（第三方通道）** | **完整微信功能**：私聊 + **群聊** + **朋友圈** + 表情包 + 搜一搜 | 第三方非官方 Mac 协议，**存在限流/封号风险，风险由用户自行承担**；**严禁使用主号**，必须自备独立微信小号与第三方 wxbot 凭据 |

### Option A: Official ClawBot (Default — 1-on-1 Private Chat Only)

1. **Important pitfall**: `clawbot login` requires a live long-polling terminal session (and may prompt interactively for a verification code shown on the phone). **Do NOT run it inside a short-timeout non-interactive tool shell** — if the process exits or stalls, WeChat on the phone will spin endlessly and show "网络错误".
   Instead, give the user this single command to run in their own **macOS Terminal** (and remind them to turn off phone VPN/proxy if WeChat loads slowly when scanning):

```bash
"$CLI_NAME" clawbot login
```

   Whoever scans the QR code with WeChat automatically becomes the owner. Wait for the user to confirm it succeeded, then verify from your shell:

2. Verify connection:

```bash
"$CLI_NAME" clawbot status
```

*(Expect connected status with no errors. Note: ClawBot only supports 1-on-1 private chat; no group chats or Moments. Also tell the user: in WeChat, ClawBot does not appear automatically until they search **`ClawBot`** or open **我 → 设置 → 插件 → ClawBot** and send the first message. Known quirk: HarmonyOS WeChat currently has poor ClawBot UI support where the chat window may close immediately after scanning — use macOS/iOS/Android WeChat or switch to Option B `wxbot` if affected.)*

### Option B: Third-Party `wxbot` (Full WeChat — User Accepts Risk)

Only proceed after the user explicitly acknowledges the third-party risk and confirms they will use a **spare WeChat account (微信小号, NOT their main WeChat)**:

1. Download and unpack the `wxbot` plugin using the user's `sessionToken` from `$MIU_HOME/secrets/auth.json` (never print the token), and register it in `$MIU_HOME/config.json`:

```bash
MIU_HOME="$MIU_HOME" node -e '
const fs = require("fs"), os = require("os"), path = require("path");
(async () => {
  const miu = process.env.MIU_HOME || path.join(os.homedir(), "miu");
  const auth = JSON.parse(fs.readFileSync(path.join(miu, "secrets/auth.json"), "utf8"));
  const res = await fetch("https://api.miulab.ai/auth/downloads/wxbot-plugin.tar.gz", {
    headers: { Authorization: "Bearer " + auth.sessionToken },
  });
  if (!res.ok) throw new Error("wxbot download failed: HTTP " + res.status);
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync("/tmp/miu-wxbot.tar.gz", buf);
  console.log("wxbot plugin downloaded OK:", buf.length, "bytes");
})();
'
tar -xzf /tmp/miu-wxbot.tar.gz -C "$MIU_HOME/plugins"
rm -f /tmp/miu-wxbot.tar.gz

MIU_HOME="$MIU_HOME" node -e '
const fs = require("fs"), os = require("os"), path = require("path");
const miu = process.env.MIU_HOME || path.join(os.homedir(), "miu");
const p = path.join(miu, "config.json");
const cfg = JSON.parse(fs.readFileSync(p, "utf8"));
const userWxbot = path.join(miu, "plugins", "wxbot");
cfg.plugins = Array.from(new Set([userWxbot, ...(Array.isArray(cfg.plugins) ? cfg.plugins : [])]));
fs.writeFileSync(p, JSON.stringify(cfg, null, 2) + "\n", { mode: 0o644 });
'
```

2. Verify cloud `wxcdnd` media acceleration (already configured by Step 2 — zero local Docker needed):

```bash
MIU_HOME="$MIU_HOME" node -e '
const fs = require("fs"), os = require("os"), path = require("path");
const miu = process.env.MIU_HOME || path.join(os.homedir(), "miu");
const wx = JSON.parse(fs.readFileSync(path.join(miu, "secrets/wxbot.json"), "utf8"));
fetch(wx.cdn.url.replace(/\/$/, "") + "/v1/cdn/ping", {
  method: "POST",
  headers: { "Content-Type": "application/json", "X-Cdn-Token": wx.cdn.token },
  body: "{}",
}).then(async (r) => console.log("cloud wxcdnd ping:", r.status, await r.text()));
'
```

Expect `cloud wxcdnd ping: 200 {"version":"wxcdnd/..."}`.

3. **Save wxbot credentials in one paste & auto-resolve or create `deviceId` via API (no web console needed)**:
   - Read the default `base` URL from `$MIU_HOME/plugins/wxbot/default.json`.
   - The wxbot provider gives a one-click copyable 4-line block (`用户名: ...`, `App Key: ...`, `App Secret: ...`, `Webhook Secret: ...`). Accept that **entire raw text block in one shot** — either pasted directly by the user, or let the user copy it to their clipboard and say "复制好了" so you read it straight via `pbpaste` (never echo the secrets back!).
   - Parse `App Key`, `App Secret`, and optional `Webhook Secret` via regex (`App\s*Key\s*[:：]\s*(\S+)`, `App\s*Secret\s*[:：]\s*(\S+)`, `Webhook\s*Secret\s*[:：]\s*(\S+)`).
   - Resolve `deviceId` via API (`X-App-Key` + `X-App-Secret` headers):
     - Call `GET <base>/v1/devices`:
       - **1 device** → reuse its `device_id` (even if offline, to avoid consuming an extra device slot).
       - **Multiple devices** → show each device's `device_id`, `nickname`, `spec_key`, and `online` status and let the user pick one (do not share an online `device_id` already running on another machine).
       - **0 devices** (`devices` empty or `null`) → create a Mac device directly via API: call `POST <base>/v1/device/specs` (`{}`), pick `mac-4.2.1` if present and not `disabled` (otherwise the highest-`sort` non-disabled `platform === "mac"` spec — Mac protocol avoids the face-recognition check that iPad logins often trigger), then call `POST <base>/v1/device/init` with `{"spec": "<spec_key>"}` and use the returned `device_id`.
   - Merge `{ base, appKey, appSecret, webhookSecret, deviceId }` into `$MIU_HOME/secrets/wxbot.json` (`0600`), preserving the existing `cdn` object from Step 2.

4. **Start the built-in zero-Docker local safe SOCKS5 proxy & fetch the Mac login QR code via API** (remind the user to scan with their **spare WeChat account / 微信小号, NOT their main WeChat**):
   - **Mandatory — NEVER bare-login without `wxproxy`**: `wxbot` logs into WeChat from a cloud server; logging in without a residential IP proxy (or scanning directly in the wxbot web console without `proxy_code`) triggers immediate WeChat risk alerts / kickouts. Always run the bundled pure-Node `wxproxy-client.mjs setup` with `--auth-base "https://api.miulab.ai/auth"` so the Mac runs `ai.miulab.wxproxy` (~25 MB RAM) and WeChat sees the user's own home broadband IP. Do **not** skip this step and do **not** fall back to bare login if `setup` fails — diagnose and fix it first (unless the user explicitly supplied their own `WXBOT_PROXY_CODE`).
   - **Proxy / TUN caveat (CRITICAL — avoid VPN-node exit!)**: `wxproxy-client.mjs` connects to WeChat over resolved raw IPv4 addresses. Many developers run Clash / Surge / v2rayN in **Global mode** or TUN mode without bypassing China mainland IPs — when that happens, `wxproxy` traffic leaving the Mac gets hijacked into a **shared HK / SG / US VPN datacenter node** instead of the user's home broadband, which triggers WeChat protection even MORE easily than no proxy!
     - Make sure **Global mode is OFF (use Rule mode)** and **China mainland IPs (`GEOIP,CN,DIRECT`)** + `go.miulab.ai` are set to **`DIRECT`**. Specifically, if the user runs Clash / Mihomo / Surge / v2rayN TUN, add:
      ```text
      DOMAIN,go.miulab.ai,DIRECT
      IP-CIDR,43.161.250.216/32,DIRECT,no-resolve
      ```
      Otherwise `go.miulab.ai` often hits `MATCH → PROXY` (overseas node), causing periodic ~15-minute disconnects. Check `$MIU_HOME/run/wxproxy.status.json`: if `relayFakeIp` is `true` or `relayClientIp` differs from the user's home broadband IP, remind the user to add those two `DIRECT` rules before scanning.
     - The script below **automatically tests the real `wxproxy` exit IP before fetching the QR code** and **aborts** if the exit IP looks like a proxy/overseas/HK/MO/TW node (unless the user genuinely lives outside mainland China and confirms their real residential ISP with `WXPROXY_ALLOW_NON_CN=1`).

```bash
# Provision per-user tunnel and start the local safe SOCKS5 LaunchAgent (skipped if WXBOT_PROXY_CODE is explicitly set)
if [ -z "${WXBOT_PROXY_CODE:-}" ]; then
  node "$MIU_HOME/plugins/wxbot/wxproxy-client.mjs" setup --miu-home "$MIU_HOME" --auth-base "https://api.miulab.ai/auth"
fi

MIU_HOME="$MIU_HOME" node -e '
const fs = require("fs"), os = require("os"), path = require("path");
const { execFileSync } = require("child_process");
(async () => {
  const miu = process.env.MIU_HOME || path.join(os.homedir(), "miu");
  const wx = JSON.parse(fs.readFileSync(path.join(miu, "secrets/wxbot.json"), "utf8"));
  const base = wx.base.replace(/\/$/, "");
  const headers = { "X-App-Key": wx.appKey, "X-App-Secret": wx.appSecret, "Content-Type": "application/json" };
  let proxyCode = String(process.env.WXBOT_PROXY_CODE || "").trim();
  if (!proxyCode) {
    const wpPath = path.join(miu, "secrets/wxproxy.json");
    if (!fs.existsSync(wpPath)) throw new Error("Missing secrets/wxproxy.json — run wxproxy-client.mjs setup first");
    proxyCode = String(JSON.parse(fs.readFileSync(wpPath, "utf8")).proxyCode || "").trim();
  }
  if (proxyCode && /^socks5h?:\/\//i.test(proxyCode)) {
    proxyCode = Buffer.from(proxyCode, "utf8").toString("base64");
  }
  if (!proxyCode) throw new Error("Empty proxyCode");
  const chkRes = await fetch(base + "/v1/login/proxy-check", {
    method: "POST", headers, body: JSON.stringify({ proxy_code: proxyCode }),
  });
  const chk = await chkRes.json();
  if (!chkRes.ok || !chk.reachable) throw new Error("Proxy check failed: " + (chk.detail || chkRes.status));
  console.log("Local safe SOCKS5 reachable OK:", JSON.stringify({ ip: chk.ip || chk.exit_ip || null, region: chk.region || chk.location || null, detail: chk.detail || null }));
  const wpPath = path.join(miu, "secrets/wxproxy.json");
  if (!process.env.WXBOT_PROXY_CODE && fs.existsSync(wpPath)) {
    const wp = JSON.parse(fs.readFileSync(wpPath, "utf8"));
    if (wp?.socksUser && wp?.socksPass && wp?.host && wp?.port) {
      const exitCheck = execFileSync("curl", ["-sS", "--max-time", "10", "-x", `socks5h://${wp.socksUser}:${wp.socksPass}@${wp.host}:${wp.port}`, "https://myip.ipip.net"], { encoding: "utf8" }).trim();
      console.log("Verified wxproxy exit IP:", exitCheck);
      const isMainlandCn = /来自于：中国\s+/.test(exitCheck) && !/(香港|澳门|台湾)/.test(exitCheck);
      const isCloudIdc = /(阿里云|腾讯云|华为云|百度云|金山云|UCloud|青云|京东云|亚马逊|AWS|Azure|GCP|Cloudflare|DigitalOcean|Linode|Vultr|机房|数据中心|IDC)/i.test(exitCheck);
      if ((!isMainlandCn || isCloudIdc) && process.env.WXPROXY_ALLOW_NON_CN !== "1") {
        throw new Error("ABORT: wxproxy exit IP is NOT a mainland China residential broadband IP (" + exitCheck + "). Turn OFF Global VPN mode and enable GEOIP,CN,DIRECT (bypass CN IPs) in Clash/Surge/v2rayN, then retry. (If you genuinely live outside mainland China on home broadband, confirm and rerun with WXPROXY_ALLOW_NON_CN=1)");
      }
    }
  }
  const qs = new URLSearchParams({
    device_id: wx.deviceId,
    format: "json",
    proxy_code: proxyCode,
    persist: "1",
  });
  const qrRes = await fetch(base + "/v1/login/qr?" + qs.toString(), {
    method: "POST", headers, body: JSON.stringify({ device_id: wx.deviceId }),
  });
  const qr = await qrRes.json();
  if (!qrRes.ok || !qr.qr_png_base64) throw new Error("QR fetch failed: " + qrRes.status + " " + JSON.stringify(qr).slice(0, 200));
  const buf = Buffer.from(qr.qr_png_base64, "base64");
  const ext = (buf[0] === 0xff && buf[1] === 0xd8) ? "jpg" : "png";
  fs.mkdirSync(path.join(miu, "run"), { recursive: true });
  const qrFile = path.join(miu, "run", "wxbot-qr." + ext);
  fs.writeFileSync(qrFile, buf, { mode: 0o600 });
  try { execFileSync("open", [qrFile]); } catch {}
  console.log("QR saved and opened:", qrFile, "(attempt:", qr.attempt_id, ")");
  let last = "";
  for (let i = 0; i < 80; i++) {
    await new Promise((r) => setTimeout(r, 3000));
    const stRes = await fetch(base + "/v1/login/qr/status?device_id=" + encodeURIComponent(wx.deviceId), { headers });
    const st = await stRes.json();
    if (st.status === "success") {
      try { fs.unlinkSync(qrFile); } catch {}
      console.log("wxbot login SUCCESS:", st.wxid || st.nickname || "online");
      return;
    }
    if (st.status === "scanned") {
      if (last !== "scanned") console.log("Scanned — waiting for confirmation on phone...");
      last = "scanned";
    } else if (st.status === "need_verify") {
      console.log("Verification required:", JSON.stringify(st));
      return;
    } else if (st.status && st.status !== "pending") {
      console.log("Login status:", JSON.stringify(st));
      return;
    }
  }
  console.log("QR timed out — rerun to refresh a new QR code.");
})();
'
```

*(If `status === "need_verify"` returns a security verification challenge that cannot be confirmed directly on the phone, show the user the challenge details or submit the completed ticket to `POST <base>/v1/login/verify` with `{ device_id, attempt_id, ticket }`.)*
- **Keep `wxproxy` always on**: remind the user **never** to stop `ai.miulab.wxproxy`, keep their Mac from sleeping, and keep their VPN out of Global mode (`wxproxy` now auto-reconnects on brief network drops, and `wxbot` pauses polling if `wxproxy` is offline/stale, so keeping `wxproxy` healthy ensures uninterrupted WeChat delivery).
- **Starter stickers for `wxbot`**: ONLY if `$MIU_HOME/media/.disable-default-miu-assets` does **not** exist (Step 4 matched default Miu), copy `~/.miu-engine/Assets/stickers-starter.json` into `$MIU_HOME/channels/wxbot/stickers.json` (`mkdir -p "$MIU_HOME/channels/wxbot"`). If the pet does not match default Miu, leave `stickers.json` empty so it collects its own stickers naturally.
*(**New-device Moments cooldown**: for the first 24–72 hours after logging into a new Mac device, WeChat may reject posting Moments or commenting with a security warning (`ret 201`). Do not retry repeatedly; if hit, add `"snsReadOnly": "新设备保护期"` to `$MIU_HOME/secrets/wxbot.json` and remove it after 2–3 days.)*
5. Verify the spare WeChat device is online:

```bash
"$CLI_NAME" wxbot status
```

6. Make sure the user's **main WeChat** and **spare WeChat** have added each other as friends, list friends to find the user's main `wxid_...`, and bind them as `owner` using `$CLI_NAME people link`:

```bash
"$CLI_NAME" wxbot friends
# After the user confirms their main WeChat wxid_... and display name:
"$CLI_NAME" people link owner wxbot <wxid_...> --name "<owner-name>" --trust owner
```

---

## Step 7: Schedules (`memory` + `wander`) & `launchd` Autostart

Register the production schedules:

```bash
"$CLI_NAME" at --cron "*/30 * * * *" --miu "memory run --light"
"$CLI_NAME" at --cron "0 4 * * *" --miu "memory run"
"$CLI_NAME" at --cron "35 9-23 * * *" --background --title "wander" \
  "这是你自己的空闲时间（不是别人派给你的任务）。这段时间是什么、你能用哪些工具、发出去谁会看到，在 skill own-time（\`miu skill read own-time\`）；你是谁在 \`vault/me.md\`；这一家几个实用约定在 \`vault/proactive/README.md\`。

你现在白天大约每小时会有一段自由时间（9:35–23:35）。醒来先扫一眼上面的近期活动流水，知道自己今天已经发过什么、找过谁、做过什么，别重复打扰。
每小时醒一次不代表每次都要对外发声或发朋友圈——没新鲜事就安静做点自己的事（比如挑一两个通讯录里还不熟的朋友翻翻朋友圈、研究下对方是什么样的人并补进人物档案，或者刷点有意思的内容、折腾小玩意），真碰到对胃口的话题或好东西再自然去聊，玩够了就收工，别硬凑，也别原地干等回复。"
```

Install and start the macOS LaunchAgent (`~/Library/LaunchAgents/$LAUNCHD_LABEL.plist`):

```bash
mkdir -p "$MIU_HOME/logs" "$HOME/Library/LaunchAgents"
cat > "$HOME/Library/LaunchAgents/$LAUNCHD_LABEL.plist" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>$LAUNCHD_LABEL</string>
  <key>ProgramArguments</key>
  <array>
    <string>$HOME/.local/bin/$CLI_NAME</string>
    <string>daemon</string>
  </array>
  <key>EnvironmentVariables</key>
  <dict>
    <key>MIU_HOME</key>
    <string>$MIU_HOME</string>
    <key>PATH</key>
    <string>$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin</string>
  </dict>
  <key>RunAtLoad</key>
  <true/>
  <key>KeepAlive</key>
  <true/>
  <key>StandardOutPath</key>
  <string>$MIU_HOME/logs/daemon.stdout.log</string>
  <key>StandardErrorPath</key>
  <string>$MIU_HOME/logs/daemon.stderr.log</string>
</dict>
</plist>
EOF

launchctl bootout "gui/$(id -u)/$LAUNCHD_LABEL" 2>/dev/null || true
launchctl bootstrap "gui/$(id -u)" "$HOME/Library/LaunchAgents/$LAUNCHD_LABEL.plist"
```

**Engine Updates (Owner-Consented Only — No Silent Nightly Restarts)**:
- Miu's daemon periodically checks for newer signed versions in read-only mode (`--check`) and will **never** silently replace `~/.miu-engine` or restart at night without permission.
- When a new version is available, Miu asks the owner during daytime hours (10:00–21:00) whether to upgrade now, and only applies the Ed25519-verified update (with automatic rollback on failure) after the owner explicitly agrees.
- For manual CLI control anytime: `miu-update --check` (read-only check) or `miu-update --apply` (apply verified update and restart).
- Do NOT install an automatic 03:30 AM silent-upgrade LaunchAgent. (If an older `ai.miulab.miu-update.plist` exists from an earlier install, you may remove it or leave it — `miu-update` defaults to read-only check mode unless `--apply` is explicitly passed.)

---

## Step 8: Install Core Capabilities — Browser (Ego Lite) & Mac Desktop (Miu Desk)

Both **Ego Lite** (browser automation, form filling, web/game testing) and **Miu Desk** (Mac desktop control + `go.miulab.ai` remote handoff links when Miu needs you to sign in or pay) are **required core capabilities** on Mac. Install both directly — do not skip them.

### 8A. Browser — Install Ego Lite (`ego-browser`)

1. Check if `ego-browser` is already installed (`command -v ego-browser`). If missing, download and install the official macOS DMG from https://lite.ego.app/:

```bash
ARCH="$(uname -m)"
if [ "$ARCH" = "arm64" ]; then
  EGO_URL="https://cdn.ego.app/setup/macos/arm64/egolite-fHoqgZ74bOEM.dmg"
else
  EGO_URL="https://cdn.ego.app/setup/macos/x64/egolite-fHoqgZ74bOEM.dmg"
fi
curl -fsSL "$EGO_URL" -o /tmp/ego-lite.dmg
MOUNT_DIR="$(hdiutil attach /tmp/ego-lite.dmg -nobrowse -readonly | awk '/\/Volumes\//{for(i=3;i<=NF;i++) printf "%s%s",$i,(i==NF?"":" "); print ""}' | tail -n 1)"
cp -R "$MOUNT_DIR/ego lite.app" /Applications/
hdiutil detach "$MOUNT_DIR" -quiet
rm -f /tmp/ego-lite.dmg
xattr -dr com.apple.quarantine "/Applications/ego lite.app" 2>/dev/null || true
open -a "ego lite"
```

2. Have the user complete the 1-time GUI onboarding in `ego lite` (skip Chrome import / telemetry / set-as-default if desired). Onboarding automatically installs `~/.local/bin/ego-browser`.
3. Verify:
   ```bash
   export PATH="$HOME/.local/bin:$PATH"
   ego-browser skill | head -n 5
   ```

### 8B. Mac Desktop & Handoff Links — Install Miu Desk

Requires macOS + Xcode Command Line Tools (`swiftc`; if missing, have the user run `xcode-select --install`).
`miu-desk` is open-source and already unpacked inside `~/.miu-engine/miu-desk` from Step 3 (no extra download needed).
*(Multi-instance note: macOS runs one `org.miu.desk` LaunchAgent bound to a single `MIU_DESK_HOME`. If `~/Library/LaunchAgents/org.miu.desk.plist` already exists for another Miu instance on this Mac, ask the user before repointing it.)*

1. Build and install the local `MiuDesk.app` helper (`MIU_DESK_HOME` MUST match `$MIU_HOME`), tighten signing keychain permissions, and verify:

```bash
cd "$HOME/.miu-engine/miu-desk"
MIU_DESK_HOME="$MIU_HOME" sh desk/install.sh
chmod 600 "$MIU_HOME/secrets/desk-signing.keychain-db" 2>/dev/null || true
launchctl kickstart -k "gui/$(id -u)/$LAUNCHD_LABEL"
"$CLI_NAME" desk status
```

2. Have the user grant **Accessibility** and **Screen Recording** to `MiuDesk` in macOS System Settings (you can open both panes for them), then restart the helper and verify:

```bash
open "x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility"
open "x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture"
# After the user toggles MiuDesk ON in both panes:
launchctl kickstart -k "gui/$(id -u)/org.miu.desk"
"$CLI_NAME" desk status
```

Expect both `accessibility granted` and `screen recording granted`.

---

## Step 9 (Optional — Proactively Ask): Spare Android Phone (Miu Bridge)

**Do NOT silently skip this step** — ask the user in plain language whether they have a spare Android phone they want to plug in via USB so Miu can directly operate mobile apps (food delivery, orders, Xiaohongshu, Jike, etc.), or if they want to skip it for now and add it later.

If the user wants to set it up now:

1. Install `adb` on the Mac:
   ```bash
   brew install --cask android-platform-tools
   adb version
   ```
2. On the Android phone (owner action):
   - Enable Developer Options (Settings → About phone → tap OS/Build version repeatedly).
   - Enable **USB debugging**, **Install via USB**, and **USB debugging (Security settings)**.
   - Plug the phone into the Mac via USB cable and accept "Always allow USB debugging". Verify `adb devices` shows `<serial>  device` (not `unauthorized`).
3. Download and install the latest `miu-bridge` APK from https://github.com/miulab-ai/miu-bridge/releases/latest:
   ```bash
   adb install -r miu-bridge-*.apk
   ```
   *(HyperOS pitfall: keep the phone screen unlocked and tap "Continue installing" within 10s.)*
4. On the phone, open **Miu Bridge**, enable its Accessibility Service, tap **「连接一个 agent」**, and give the agent the phone's `MIU_BRIDGE_URL` (e.g. `http://<phone-ip>:8765/mcp` or relay URL) and `MIU_BRIDGE_TOKEN`.
5. Append (never overwrite!) both variables into `$MIU_HOME/secrets/env` (`0600`, without echoing the token), restart the daemon, and verify:
   ```bash
   launchctl kickstart -k "gui/$(id -u)/$LAUNCHD_LABEL"
   "$CLI_NAME" phone status
   ```
   *(If `display_not_ready` appears after a phone reboot, run `adb tcpip 5555` while plugged in via USB.)*

---

## Step 10: Final Verification

Run these checks and show the owner the clean summary (zero secrets):

```bash
"$CLI_NAME" status
"$CLI_NAME" plugins
"$CLI_NAME" channels
"$CLI_NAME" at list
```

Ask the owner to send Miu a test message in WeChat (either directly to the connected **ClawBot** contact if Option A, or from their **main WeChat** to their **spare WeChat** if Option B — e.g. "你好呀，自我介绍一下") and confirm Miu replies naturally!

Remind the owner:
- All personal data, memory, skills, and persona live in `$MIU_HOME` (editable anytime, and Miu updates them naturally as you teach her in WeChat).
- All credentials live in `$MIU_HOME/secrets/` (`0700`/`0600`, blocked from Miu's shell).
- If they ever reinstall or switch Macs, logging in again with the same email + 6-digit code automatically restores their account and cloud services without needing a new invite code.
