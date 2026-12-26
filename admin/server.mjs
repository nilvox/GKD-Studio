/**
 * GKD 规则工作室 公告与版本管理后台服务。
 * 纯 Node 原生标准库，零外部依赖，任何服务器或本地环境即开即用。
 */
import { execFile } from "node:child_process";
import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { existsSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_FILE = process.env.ANNOUNCEMENT_DATA_FILE || resolve(__dirname, "../announcement.json");
const HISTORY_FILE = process.env.ANNOUNCEMENT_HISTORY_FILE || resolve(__dirname, "../announcement-history.json");
const PUBLIC_DIR = resolve(__dirname, "public");

const PORT = Number(process.env.PORT || process.env.ADMIN_PORT || 8421);
const RAW_PASSWORD = String(process.env.ADMIN_PASSWORD || "");
const RAW_PASSWORD_HASH = String(process.env.ADMIN_PASSWORD_HASH || "");
const SESSION_TTL_MS = (() => {
  const value = Number(process.env.ADMIN_SESSION_TTL_MS || 30 * 60 * 1000);
  if (!Number.isFinite(value) || value <= 0) return 30 * 60 * 1000;
  return Math.min(Math.max(value, 30_000), 24 * 60 * 60 * 1000);
})();
const LOGIN_MAX_ATTEMPTS = 5;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const ALLOWED_ADMIN_ORIGINS = new Set(
  String(process.env.ADMIN_ALLOWED_ORIGINS || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean)
);
const PASSWORD_KEYLEN = 32;

// 启动时把密码转成带随机盐的 scrypt 哈希，避免在内存中保留明文比较。
const passwordCredential = (() => {
  if (RAW_PASSWORD_HASH) {
    const parts = RAW_PASSWORD_HASH.split("$");
    if (parts.length !== 3 || parts[0] !== "scrypt") {
      throw new Error("ADMIN_PASSWORD_HASH 格式应为 scrypt$<saltHex>$<hashHex>");
    }
    const salt = Buffer.from(parts[1], "hex");
    const hash = Buffer.from(parts[2], "hex");
    if (salt.length < 8 || hash.length !== PASSWORD_KEYLEN) {
      throw new Error("ADMIN_PASSWORD_HASH 的长度无效");
    }
    return { salt, hash };
  }
  if (!RAW_PASSWORD) return null;
  const salt = randomBytes(16);
  return { salt, hash: scryptSync(RAW_PASSWORD, salt, PASSWORD_KEYLEN) };
})();

function verifyPassword(candidate) {
  if (!passwordCredential) return false;
  if (typeof candidate !== "string") {
    // 仍执行一次哈希，避免凭类型差异暴露计时信号。
    scryptSync("", passwordCredential.salt, PASSWORD_KEYLEN);
    return false;
  }
  const derived = scryptSync(candidate, passwordCredential.salt, PASSWORD_KEYLEN);
  return timingSafeEqual(derived, passwordCredential.hash);
}

// 内存会话 Token 管理：token -> 过期时间（毫秒）
const activeSessions = new Map();
// 登录失败限流：ip -> { count, resetAt }
const loginAttempts = new Map();

function pruneSessions(now = Date.now()) {
  for (const [token, expiresAt] of activeSessions) {
    if (expiresAt <= now) activeSessions.delete(token);
  }
}

function generateToken() {
  const token = randomBytes(32).toString("hex");
  activeSessions.set(token, Date.now() + SESSION_TTL_MS);
  return token;
}

function extractToken(req) {
  const auth = req.headers["authorization"] || "";
  return auth.replace(/^Bearer\s+/i, "").trim();
}

function verifyToken(req) {
  const token = extractToken(req);
  if (!token) return false;
  const expiresAt = activeSessions.get(token);
  if (!expiresAt) return false;
  if (expiresAt <= Date.now()) {
    activeSessions.delete(token);
    return false;
  }
  return true;
}

function revokeToken(req) {
  const token = extractToken(req);
  return token ? activeSessions.delete(token) : false;
}

function loginRateState(ip) {
  const now = Date.now();
  const state = loginAttempts.get(ip);
  if (!state) return null;
  if (state.resetAt <= now) {
    loginAttempts.delete(ip);
    return null;
  }
  return state;
}

function isLoginRateLimited(ip) {
  const state = loginRateState(ip);
  if (!state) return { limited: false, retryAfter: 0 };
  if (state.count >= LOGIN_MAX_ATTEMPTS) {
    return { limited: true, retryAfter: Math.max(1, Math.ceil((state.resetAt - Date.now()) / 1000)) };
  }
  return { limited: false, retryAfter: 0 };
}

function recordLoginFailure(ip) {
  const state = loginRateState(ip);
  if (!state) {
    loginAttempts.set(ip, { count: 1, resetAt: Date.now() + LOGIN_WINDOW_MS });
    return;
  }
  state.count += 1;
  if (loginAttempts.size > 10_000) {
    const now = Date.now();
    for (const [key, value] of loginAttempts) {
      if (value.resetAt <= now) loginAttempts.delete(key);
    }
  }
}

function clearLoginFailures(ip) {
  loginAttempts.delete(ip);
}

function loadAnnouncement() {
  if (!existsSync(DATA_FILE)) {
    const initial = {
      id: "init",
      enabled: false,
      title: "欢迎使用 GKD 规则工作室",
      content: "在这里可以发布给用户的通知、交流群号或使用提示。",
      type: "notice",
      forced: false,
      updatedAt: new Date().toISOString().slice(0, 19).replace("T", " "),
    };
    saveAnnouncement(initial);
    return initial;
  }
  try {
    return JSON.parse(readFileSync(DATA_FILE, "utf8"));
  } catch {
    return {
      id: "fallback",
      enabled: false,
      title: "暂无公告",
      content: "",
      type: "notice",
    };
  }
}

function writeJsonAtomic(filePath, data) {
  const tmpPath = `${filePath}.${process.pid}.${randomBytes(6).toString("hex")}.tmp`;
  try {
    writeFileSync(tmpPath, JSON.stringify(data, null, 2) + "\n", "utf8");
    renameSync(tmpPath, filePath);
  } catch (err) {
    try {
      unlinkSync(tmpPath);
    } catch {
      // 忽略清理失败
    }
    throw err;
  }
}

function saveAnnouncement(data) {
  writeJsonAtomic(DATA_FILE, data);
}

function loadHistory() {
  if (!existsSync(HISTORY_FILE)) return [];
  try {
    const raw = readFileSync(HISTORY_FILE, "utf8");
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

function appendHistory(item) {
  const list = loadHistory();
  list.unshift(item);
  // 保留最近 50 条历史记录
  const trimmed = list.slice(0, 50);
  writeJsonAtomic(HISTORY_FILE, trimmed);
}

function isAllowedAdminOrigin(origin, req) {
  if (!origin || origin === "null") return false;
  let parsed;
  try {
    parsed = new URL(origin);
  } catch {
    return false;
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
  if (ALLOWED_ADMIN_ORIGINS.has(parsed.origin)) return true;
  if (["localhost", "127.0.0.1", "::1", "[::1]"].includes(parsed.hostname)) return true;
  const host = req.headers.host;
  return Boolean(host && parsed.host === host);
}

function corsHeadersFor(req, isPublicRoute) {
  if (isPublicRoute) {
    return {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    };
  }
  const origin = req.headers.origin;
  if (!origin) return {};
  if (!isAllowedAdminOrigin(origin, req)) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Vary": "Origin",
  };
}

function jsonResponse(req, res, statusCode, data, headers = {}, options = {}) {
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    ...corsHeadersFor(req, Boolean(options.publicRoute)),
    ...headers,
  });
  res.end(JSON.stringify(data));
}

const MAX_BODY_BYTES = 1024 * 512;

function readRequestBody(req, limit = MAX_BODY_BYTES) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let tooLarge = false;
    let settled = false;
    const fail = (err) => {
      if (settled) return;
      settled = true;
      reject(err);
    };
    req.on("data", (chunk) => {
      if (tooLarge || settled) return;
      size += chunk.length;
      if (size > limit) {
        tooLarge = true;
        chunks.length = 0;
        return;
      }
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    });
    req.on("end", () => {
      if (tooLarge) {
        const err = new Error("Payload Too Large");
        err.statusCode = 413;
        fail(err);
        return;
      }
      if (settled) return;
      if (chunks.length === 0) {
        settled = true;
        resolve({});
        return;
      }
      try {
        // Buffer.concat 后再整体按 UTF-8 解码，避免多字节汉字跨 chunk 时被截坏。
        const body = Buffer.concat(chunks).toString("utf8");
        const parsed = JSON.parse(body);
        settled = true;
        resolve(parsed);
      } catch {
        const err = new Error("Invalid JSON body");
        err.statusCode = 400;
        fail(err);
      }
    });
    req.on("aborted", () => {
      const err = new Error("Request Aborted");
      err.statusCode = 400;
      fail(err);
    });
    req.on("error", (err) => {
      if (!err.statusCode) err.statusCode = 400;
      fail(err);
    });
  });
}

function bodyErrorResponse(req, res, err) {
  if (err && err.statusCode === 413) {
    jsonResponse(req, res, 413, { success: false, message: "请求体过大" });
    return;
  }
  jsonResponse(req, res, 400, { success: false, message: "无效的请求格式" });
}

function runGit(rootDir, args) {
  return new Promise((resolvePush, rejectPush) => {
    execFile("git", args, { cwd: rootDir, timeout: 30000, killSignal: "SIGTERM" }, (err, stdout, stderr) => {
      if (err) rejectPush(new Error(stderr || err.message));
      else resolvePush(stdout);
    });
  });
}

export function createAppServer() {
  if (!passwordCredential) {
    throw new Error("未配置 ADMIN_PASSWORD 或 ADMIN_PASSWORD_HASH，拒绝启动");
  }
  pruneSessions();
  return createServer(async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
    const pathname = url.pathname;
    const isPublicRoute = pathname === "/api/announcement";

    // 处理 CORS 预检
    if (req.method === "OPTIONS") {
      res.writeHead(204, corsHeadersFor(req, isPublicRoute));
      res.end();
      return;
    }

    // 1. 公开接口：手机端 App 拉取公告
    if (pathname === "/api/announcement" && req.method === "GET") {
      const current = loadAnnouncement();
      jsonResponse(req, res, 200, current, {
        "Cache-Control": "public, max-age=15, stale-while-revalidate=60",
      }, { publicRoute: true });
      return;
    }

    // 2. 管理接口：登录验证（失败限流 + 哈希恒定时间比较）
    if (pathname === "/api/admin/login" && req.method === "POST") {
      const ip = req.socket.remoteAddress || "unknown";
      const rate = isLoginRateLimited(ip);
      if (rate.limited) {
        jsonResponse(req, res, 429, { success: false, message: "登录尝试过于频繁，请稍后再试" }, {
          "Retry-After": String(rate.retryAfter),
        });
        return;
      }
      let body;
      try {
        body = await readRequestBody(req, 16 * 1024);
      } catch (err) {
        bodyErrorResponse(req, res, err);
        return;
      }
      if (verifyPassword(body && body.password)) {
        clearLoginFailures(ip);
        pruneSessions();
        const token = generateToken();
        jsonResponse(req, res, 200, { success: true, token });
      } else {
        recordLoginFailure(ip);
        jsonResponse(req, res, 401, { success: false, message: "密码错误，请重新输入" });
      }
      return;
    }

    // 2b. 管理接口：登出（使当前会话立即失效）
    if (pathname === "/api/admin/logout" && req.method === "POST") {
      if (!verifyToken(req)) {
        jsonResponse(req, res, 401, { success: false, message: "未登录或登录已过期" });
        return;
      }
      revokeToken(req);
      jsonResponse(req, res, 200, { success: true });
      return;
    }

    // 3. 管理接口：获取当前状态与历史
    if (pathname === "/api/admin/status" && req.method === "GET") {
      if (!verifyToken(req)) {
        jsonResponse(req, res, 401, { success: false, message: "未登录或登录已过期" });
        return;
      }
      const current = loadAnnouncement();
      const history = loadHistory();
      jsonResponse(req, res, 200, { success: true, current, history });
      return;
    }

    // 4. 管理接口：发布新公告
    if (pathname === "/api/admin/publish" && req.method === "POST") {
      if (!verifyToken(req)) {
        jsonResponse(req, res, 401, { success: false, message: "未登录或登录已过期" });
        return;
      }
      let body;
      try {
        body = await readRequestBody(req, 128 * 1024);
      } catch (err) {
        bodyErrorResponse(req, res, err);
        return;
      }
      try {
        if (!body.title || !body.content) {
          jsonResponse(req, res, 400, { success: false, message: "标题和内容不能为空" });
          return;
        }

        // 自动生成唯一新 ID，唤醒手机端弹窗
        const now = new Date();
        const timestampStr = now.toISOString().replace(/[-:T]/g, "").slice(0, 14);
        const newId = `ann-${timestampStr}-${Math.random().toString(36).slice(2, 8)}`;
        const updatedAt = now.toISOString().slice(0, 19).replace("T", " ");
        let versionCode;
        if (body.versionCode !== undefined && body.versionCode !== null && body.versionCode !== "") {
          const parsedVersionCode = Number(body.versionCode);
          if (!Number.isInteger(parsedVersionCode) || parsedVersionCode <= 0) {
            jsonResponse(req, res, 400, { success: false, message: "versionCode 必须为正整数" });
            return;
          }
          versionCode = parsedVersionCode;
        }
        const mirrors = Array.isArray(body.mirrors)
          ? body.mirrors
              .filter((item) => typeof item === "string")
              .map((item) => item.trim())
              .filter(Boolean)
          : undefined;

        const announcement = {
          id: newId,
          enabled: body.enabled ?? true,
          title: String(body.title).trim(),
          content: String(body.content).trim(),
          type: body.type === "update" ? "update" : "notice",
          forced: Boolean(body.forced),
          updatedAt,
          versionName: body.versionName ? String(body.versionName).trim() : undefined,
          versionCode,
          apkUrl: body.apkUrl ? String(body.apkUrl).trim() : undefined,
          mirrors: mirrors && mirrors.length > 0 ? mirrors : undefined,
          sha256: body.sha256 ? String(body.sha256).trim() : undefined,
          actionUrl: body.actionUrl ? String(body.actionUrl).trim() : undefined,
          actionText: body.actionText ? String(body.actionText).trim() : undefined,
        };

        saveAnnouncement(announcement);
        appendHistory(announcement);

        // 尝试自动提交并推送到 GitHub，使手机端即刻同步（单测环境下跳过）
        let pushed = false;
        let pushError = "";
        if (process.env.NODE_ENV !== "test" && !process.env.VITEST) {
          try {
            const rootDir = resolve(__dirname, "..");
            await runGit(rootDir, ["add", "announcement.json", "announcement-history.json"]);
            await runGit(rootDir, ["commit", "-m", `chore(announcement): 发布新公告 ${newId}`]);
            await runGit(rootDir, ["push", "origin", "main"]);
            pushed = true;
          } catch (err) {
            pushError = err instanceof Error ? err.message : String(err);
            console.warn("[Admin] Auto push failed:", pushError);
          }
        }

        jsonResponse(req, res, 200, { success: true, announcement, pushed, pushError });
      } catch (err) {
        jsonResponse(req, res, 500, { success: false, message: err instanceof Error ? err.message : "保存失败" });
      }
      return;
    }

    // 5. 管理接口：一键启停总开关
    if (pathname === "/api/admin/toggle" && req.method === "POST") {
      if (!verifyToken(req)) {
        jsonResponse(req, res, 401, { success: false, message: "未登录或登录已过期" });
        return;
      }
      let body;
      try {
        body = await readRequestBody(req, 16 * 1024);
      } catch (err) {
        bodyErrorResponse(req, res, err);
        return;
      }
      try {
        const current = loadAnnouncement();
        current.enabled = Boolean(body.enabled);
        saveAnnouncement(current);

        let pushed = false;
        if (process.env.NODE_ENV !== "test" && !process.env.VITEST) {
          try {
            const rootDir = resolve(__dirname, "..");
            await runGit(rootDir, ["add", "announcement.json"]);
            await runGit(rootDir, ["commit", "-m", `chore(announcement): 切换公告开关 (${current.enabled ? "启用" : "停用"})`]);
            await runGit(rootDir, ["push", "origin", "main"]);
            pushed = true;
          } catch (err) {
            console.warn("[Admin] Toggle auto push failed:", err);
          }
        }

        jsonResponse(req, res, 200, { success: true, enabled: current.enabled, pushed });
      } catch {
        jsonResponse(req, res, 400, { success: false, message: "操作失败" });
      }
      return;
    }

    // 6. 前端静态页面托管
    if (pathname === "/" || pathname === "/index.html") {
      const htmlPath = join(PUBLIC_DIR, "index.html");
      if (existsSync(htmlPath)) {
        const html = readFileSync(htmlPath, "utf8");
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        res.end(html);
        return;
      }
    }

    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("404 Not Found");
  });
}

// 直接运行本文件时启动服务器
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!passwordCredential) {
    console.error("[GKD 规则工作室] 未配置 ADMIN_PASSWORD 或 ADMIN_PASSWORD_HASH，拒绝启动。请通过环境变量配置管理密码。");
    process.exit(1);
  }
  const server = createAppServer();
  server.listen(PORT, "127.0.0.1", () => {
    console.log(`\n==================================================`);
    console.log(`[GKD 规则工作室] 公告管理后台服务已启动（仅监听本机 127.0.0.1）！`);
    console.log(`管理后台网址: http://localhost:${PORT}`);
    console.log(`手机拉取接口: http://localhost:${PORT}/api/announcement`);
    console.log(`==================================================\n`);
  });
}
