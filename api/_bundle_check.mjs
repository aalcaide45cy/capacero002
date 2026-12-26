var __defProp = Object.defineProperty;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });
var __esm = (fn, res, err) => function __init() {
  if (err) throw err[0];
  try {
    return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
  } catch (e) {
    throw err = [e], e;
  }
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// api/_lib/db.js
import pg from "pg";
function getPool() {
  if (!pool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) throw new Error("DATABASE_URL no configurada");
    pool = new pg.Pool({ connectionString, max: 3, idleTimeoutMillis: 1e4, connectionTimeoutMillis: 8e3 });
    pool.on("error", (err) => console.error("db idle error:", err.message));
  }
  return pool;
}
var pool;
var init_db = __esm({
  "api/_lib/db.js"() {
    __name(getPool, "getPool");
  }
});

// api/_lib/adminSecurity.js
import crypto from "crypto";
function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
  return `s1$${salt.toString("base64")}$${hash.toString("base64")}`;
}
function verifyPassword(password, stored) {
  const fallback = dummyHash();
  const parts = String(stored || fallback).split("$");
  const valid = parts.length === 3 && parts[0] === "s1";
  const [, saltB64, hashB64] = valid ? parts : fallback.split("$");
  const expected = Buffer.from(hashB64, "base64");
  const actual = crypto.scryptSync(String(password), Buffer.from(saltB64, "base64"), expected.length, { N: 16384, r: 8, p: 1 });
  return crypto.timingSafeEqual(actual, expected) && valid && Boolean(stored);
}
function newTotpSecret() {
  const bytes = crypto.randomBytes(20);
  let bits = "";
  for (const b of bytes) bits += b.toString(2).padStart(8, "0");
  return bits.match(/.{5}/g).map((c) => B32[parseInt(c, 2)]).join("");
}
function b32decode(s) {
  let bits = "";
  for (const ch of s.replace(/=+$/, "")) bits += B32.indexOf(ch).toString(2).padStart(5, "0");
  return Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)));
}
function totpAt(secret, step) {
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(step));
  const h = crypto.createHmac("sha1", b32decode(secret)).update(buf).digest();
  const o = h[h.length - 1] & 15;
  const code = ((h[o] & 127) << 24 | h[o + 1] << 16 | h[o + 2] << 8 | h[o + 3]) % 1e6;
  return String(code).padStart(6, "0");
}
function verifyTotp(secret, code, now = Date.now()) {
  const c = String(code || "").replace(/\s/g, "");
  if (!/^\d{6}$/.test(c)) return null;
  const cur = Math.floor(now / 3e4);
  let found = null;
  for (const d of [-1, 0, 1]) {
    const ok = crypto.timingSafeEqual(Buffer.from(totpAt(secret, cur + d)), Buffer.from(c));
    if (ok) found = cur + d;
  }
  return found;
}
function otpauthUrl(secret, email) {
  return `otpauth://totp/${encodeURIComponent("Capa Cero 3D")}:${encodeURIComponent(email)}?secret=${secret}&issuer=${encodeURIComponent("Capa Cero 3D")}&algorithm=SHA1&digits=6&period=30`;
}
function encKey() {
  const k = Buffer.from(process.env.ADMIN_ENC_KEY || "", "base64");
  if (k.length !== 32) throw new Error("ADMIN_ENC_KEY debe ser 32 bytes en base64");
  return k;
}
function encrypt(text2) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", encKey(), iv);
  const ct = Buffer.concat([c.update(String(text2), "utf8"), c.final()]);
  return [iv, c.getAuthTag(), ct].map((b) => b.toString("base64")).join(".");
}
function decrypt(blob) {
  const [iv, tag, ct] = String(blob).split(".").map((p) => Buffer.from(p, "base64"));
  const d = crypto.createDecipheriv("aes-256-gcm", encKey(), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(ct), d.final()]).toString("utf8");
}
function hmac(data, purpose) {
  return crypto.createHmac("sha256", encKey()).update(`${purpose}:${data}`).digest("base64url");
}
function csrfFor(sessionToken) {
  return hmac(sessionToken, "csrf");
}
function safeEqual(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}
function signState(obj, ttlMs) {
  const body2 = Buffer.from(JSON.stringify({ ...obj, exp: Date.now() + ttlMs })).toString("base64url");
  return `${body2}.${hmac(body2, "state")}`;
}
function readState(token) {
  const [body2, sig] = String(token || "").split(".");
  if (!body2 || !sig || !safeEqual(sig, hmac(body2, "state"))) return null;
  try {
    const obj = JSON.parse(Buffer.from(body2, "base64url").toString());
    return obj.exp > Date.now() ? obj : null;
  } catch {
    return null;
  }
}
function parseCookies(header) {
  const out = {};
  for (const part of String(header || "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}
var B32, dummy, dummyHash, sha256, randomToken;
var init_adminSecurity = __esm({
  "api/_lib/adminSecurity.js"() {
    B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
    __name(hashPassword, "hashPassword");
    dummyHash = /* @__PURE__ */ __name(() => dummy ||= hashPassword("dummy-password-for-constant-time"), "dummyHash");
    __name(verifyPassword, "verifyPassword");
    __name(newTotpSecret, "newTotpSecret");
    __name(b32decode, "b32decode");
    __name(totpAt, "totpAt");
    __name(verifyTotp, "verifyTotp");
    __name(otpauthUrl, "otpauthUrl");
    __name(encKey, "encKey");
    __name(encrypt, "encrypt");
    __name(decrypt, "decrypt");
    sha256 = /* @__PURE__ */ __name((s) => crypto.createHash("sha256").update(String(s)).digest("hex"), "sha256");
    randomToken = /* @__PURE__ */ __name((bytes = 32) => crypto.randomBytes(bytes).toString("base64url"), "randomToken");
    __name(hmac, "hmac");
    __name(csrfFor, "csrfFor");
    __name(safeEqual, "safeEqual");
    __name(signState, "signState");
    __name(readState, "readState");
    __name(parseCookies, "parseCookies");
  }
});

// api/_lib/access/google.js
import crypto2 from "crypto";
function redirectUri(req, env = process.env) {
  const host = String(req?.headers?.["x-forwarded-host"] || req?.headers?.host || "").split(",")[0].trim().toLowerCase();
  const base = /^(www\.)?capacero3d\.com$/.test(host) ? `https://${host}` : (env.SITE_URL || DEFAULT_SITE).replace(/\/+$/, "");
  return `${base}/api/auth/callback`;
}
function pkcePair() {
  const verifier = crypto2.randomBytes(48).toString("base64url");
  return { verifier, challenge: crypto2.createHash("sha256").update(verifier).digest("base64url") };
}
function buildAuthUrl({ clientId, redirectUri: ru, scope, state, nonce, challenge, loginHint, offline = false }) {
  const q = new URLSearchParams({
    client_id: clientId,
    redirect_uri: ru,
    response_type: "code",
    scope,
    state,
    nonce,
    code_challenge: challenge,
    code_challenge_method: "S256",
    include_granted_scopes: "true"
  });
  if (loginHint) q.set("login_hint", loginHint);
  if (offline) {
    q.set("access_type", "offline");
    q.set("prompt", "consent");
  } else q.set("prompt", "select_account");
  return `${AUTH_URL}?${q}`;
}
async function postForm(body2, f) {
  const res = await f(TOKEN_URL, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(body2), signal: AbortSignal.timeout(1e4) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const e = new Error(json.error_description || json.error || `HTTP ${res.status}`);
    e.code = json.error || "http_" + res.status;
    throw e;
  }
  return json;
}
function exchangeCode({ code, verifier, redirectUri: ru }, env = process.env, f = fetch) {
  return postForm({ code, code_verifier: verifier, client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, redirect_uri: ru, grant_type: "authorization_code" }, f);
}
function refreshAccessToken(refreshToken, env = process.env, f = fetch) {
  return postForm({ refresh_token: refreshToken, client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, grant_type: "refresh_token" }, f);
}
function parseIdToken(idToken, { clientId, nonce }, now = Date.now()) {
  const parts = String(idToken || "").split(".");
  if (parts.length !== 3) throw new Error("id_token inv\xE1lido");
  let c;
  try {
    c = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
  } catch {
    throw new Error("id_token ilegible");
  }
  if (c.iss !== "https://accounts.google.com" && c.iss !== "accounts.google.com") throw new Error("emisor no v\xE1lido");
  if (c.aud !== clientId) throw new Error("audiencia no v\xE1lida");
  if (!(Number(c.exp) * 1e3 > now)) throw new Error("id_token caducado");
  if (!nonce || c.nonce !== nonce) throw new Error("nonce no v\xE1lido");
  if (!c.sub || !c.email) throw new Error("faltan datos de la cuenta");
  if (c.email_verified !== true && c.email_verified !== "true") throw new Error("email de Google sin verificar");
  return { sub: String(c.sub), email: String(c.email).toLowerCase(), name: c.name || null, picture: c.picture || null };
}
var AUTH_URL, TOKEN_URL, SCOPE_LOGIN, SCOPE_CHANNEL, SCOPE_MEMBERS, DEFAULT_SITE, googleConfigured;
var init_google = __esm({
  "api/_lib/access/google.js"() {
    AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
    TOKEN_URL = "https://oauth2.googleapis.com/token";
    SCOPE_LOGIN = "openid email profile";
    SCOPE_CHANNEL = "https://www.googleapis.com/auth/youtube.readonly";
    SCOPE_MEMBERS = "https://www.googleapis.com/auth/youtube.channel-memberships.creator";
    DEFAULT_SITE = "https://www.capacero3d.com";
    googleConfigured = /* @__PURE__ */ __name((env = process.env) => Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET), "googleConfigured");
    __name(redirectUri, "redirectUri");
    __name(pkcePair, "pkcePair");
    __name(buildAuthUrl, "buildAuthUrl");
    __name(postForm, "postForm");
    __name(exchangeCode, "exchangeCode");
    __name(refreshAccessToken, "refreshAccessToken");
    __name(parseIdToken, "parseIdToken");
  }
});

// api/_lib/access/core.js
function safeNext(next, fallback = "/") {
  const n = String(next || "");
  return /^\/(?!\/)[A-Za-z0-9\-._~!$&'()*+,;=:@/%?#]*$/.test(n) && !n.includes("\\") ? n : fallback;
}
function addCookie(res, cookie) {
  const prev = res.getHeader("Set-Cookie");
  res.setHeader("Set-Cookie", prev ? [].concat(prev, cookie) : cookie);
}
function toolsFor(user, data, now = Date.now()) {
  const enabled = data.tools.filter((t) => t.enabled);
  if (user.is_owner) return enabled.map((t) => t.slug);
  const open = new Set(enabled.filter((t) => t.access === "members").map((t) => t.slug));
  const out = new Set(enabled.filter((t) => t.access === "public").map((t) => t.slug));
  const g = data.guest;
  if (g && !g.revoked_at && (!g.expires_at || new Date(g.expires_at).getTime() > now)) {
    if (g.all_tools) open.forEach((s) => out.add(s));
    else for (const s of g.tool_slugs || []) if (open.has(s)) out.add(s);
  }
  const m = data.member;
  if (m && m.status === "active") {
    for (const lvl of ["*", ...m.level_ids || []]) for (const s of data.levelTools.get(lvl) || []) if (open.has(s)) out.add(s);
  }
  return [...out];
}
async function dataFor(pool2, user) {
  const [tools, lt, guest, member] = await Promise.all([
    pool2.query("SELECT slug, name, path, description, enabled, access, sort_order FROM access_tools ORDER BY sort_order, slug"),
    pool2.query("SELECT level_id, tool_slug FROM access_level_tools"),
    pool2.query("SELECT * FROM access_guests WHERE lower(email) = $1 AND revoked_at IS NULL", [String(user.email).toLowerCase()]),
    user.channel_id ? pool2.query("SELECT * FROM yt_members WHERE channel_id = $1", [user.channel_id]) : { rows: [] }
  ]);
  return { tools: tools.rows, levelTools: rowsToLevelTools(lt.rows), guest: guest.rows[0] || null, member: member.rows[0] || null };
}
async function loadAccessContext(pool2, req) {
  const token = parseCookies(req.headers.cookie)[SITE_COOKIE];
  if (!token || token.length < 30) return null;
  const { rows } = await pool2.query(
    `SELECT s.id AS sid, u.* FROM site_sessions s JOIN site_users u ON u.id = s.user_id
      WHERE s.token_hash = $1 AND s.revoked_at IS NULL AND s.expires_at > now()`,
    [sha256(token)]
  );
  const user = rows[0];
  if (!user) return null;
  const data = await dataFor(pool2, user);
  const allowed = new Set(toolsFor(user, data));
  const via = user.is_owner ? "propietario" : data.member?.status === "active" ? "miembro" : data.guest ? "invitado" : null;
  return { sessionId: Number(user.sid), user, isOwner: user.is_owner, allowed, tools: data.tools, via, member: data.member };
}
async function checkTool(pool2, req, slug) {
  if (!googleConfigured() || !process.env.DATABASE_URL) return { ok: true, ctx: null };
  const ctx = await loadAccessContext(pool2, req);
  if (!ctx) {
    const { rows } = await pool2.query(`SELECT 1 FROM access_tools WHERE slug = $1 AND enabled AND access = 'public'`, [slug]);
    return rows[0] ? { ok: true, ctx: null } : { ok: false, status: 401, ctx: null };
  }
  return ctx.allowed.has(slug) ? { ok: true, ctx } : { ok: false, status: 403, ctx };
}
async function createSiteSession(pool2, req, userId, ip) {
  const token = randomToken(32);
  await pool2.query(
    `INSERT INTO site_sessions (user_id, token_hash, ip, user_agent, expires_at) VALUES ($1,$2,$3,$4, now() + ($5 || ' days')::interval)`,
    [userId, sha256(token), ip, String(req.headers["user-agent"] || "").slice(0, 300), String(SESSION_DAYS)]
  );
  return token;
}
async function revokeSession(pool2, req, reason = "logout") {
  const token = parseCookies(req.headers.cookie)[SITE_COOKIE];
  if (token) await pool2.query(`UPDATE site_sessions SET revoked_at = now(), revoked_reason = $2 WHERE token_hash = $1 AND revoked_at IS NULL`, [sha256(token), reason]);
}
async function revokeLostAccess(pool2) {
  const [tools, lt, guests, members, users] = await Promise.all([
    pool2.query("SELECT slug, enabled, access FROM access_tools"),
    pool2.query("SELECT level_id, tool_slug FROM access_level_tools"),
    pool2.query("SELECT * FROM access_guests WHERE revoked_at IS NULL"),
    pool2.query(`SELECT * FROM yt_members WHERE status = 'active'`),
    pool2.query(`SELECT * FROM site_users WHERE NOT is_owner AND (
        EXISTS (SELECT 1 FROM site_sessions s WHERE s.user_id = site_users.id AND s.revoked_at IS NULL AND s.expires_at > now())
        OR EXISTS (SELECT 1 FROM call_links l WHERE l.user_id = site_users.id))`)
  ]);
  const levelTools = rowsToLevelTools(lt.rows);
  tools.rows = tools.rows.filter((t) => t.access !== "public");
  const guestBy = new Map(guests.rows.map((g) => [g.email.toLowerCase(), g]));
  const memberBy = new Map(members.rows.map((m) => [m.channel_id, m]));
  let sessions = 0, links = 0, affected = 0;
  for (const u of users.rows) {
    const allowed = toolsFor(u, { tools: tools.rows, levelTools, guest: guestBy.get(u.email.toLowerCase()), member: u.channel_id ? memberBy.get(u.channel_id) : null });
    if (!allowed.length) {
      const r = await pool2.query(`UPDATE site_sessions SET revoked_at = now(), revoked_reason = 'sin acceso' WHERE user_id = $1 AND revoked_at IS NULL`, [u.id]);
      sessions += r.rowCount;
      if (r.rowCount) affected++;
    }
    if (!allowed.includes("llamadas")) {
      const r = await pool2.query("DELETE FROM call_links WHERE user_id = $1", [u.id]);
      links += r.rowCount;
    }
  }
  return { users: affected, sessions, links };
}
var SITE_COOKIE, SESSION_DAYS, JOIN_URL, siteCookie, rowsToLevelTools;
var init_core = __esm({
  "api/_lib/access/core.js"() {
    init_adminSecurity();
    init_google();
    SITE_COOKIE = "__Host-cc_site";
    SESSION_DAYS = 30;
    JOIN_URL = "https://www.youtube.com/channel/UCWKLBuYTfVEDwsCFc5GyEOQ/join";
    __name(safeNext, "safeNext");
    __name(addCookie, "addCookie");
    siteCookie = /* @__PURE__ */ __name((token, maxAgeSec = SESSION_DAYS * 86400) => `${SITE_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAgeSec}`, "siteCookie");
    __name(toolsFor, "toolsFor");
    rowsToLevelTools = /* @__PURE__ */ __name((rows) => {
      const map = /* @__PURE__ */ new Map();
      for (const r of rows) {
        if (!map.has(r.level_id)) map.set(r.level_id, /* @__PURE__ */ new Set());
        map.get(r.level_id).add(r.tool_slug);
      }
      return map;
    }, "rowsToLevelTools");
    __name(dataFor, "dataFor");
    __name(loadAccessContext, "loadAccessContext");
    __name(checkTool, "checkTool");
    __name(createSiteSession, "createSiteSession");
    __name(revokeSession, "revokeSession");
    __name(revokeLostAccess, "revokeLostAccess");
  }
});

// src/utils/emailCheck.js
function oneSlip(a, b) {
  if (a === b || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const x = a.slice(i), y = b.slice(i);
  return x.slice(1) === y || x === y.slice(1) || x.slice(1) === y.slice(1) || x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2);
}
function checkEmail(value) {
  const typed = String(value || "").trim().toLowerCase();
  if (!typed) return null;
  let email = typed.replace(/\s+/g, "").replace(/^mailto:/, "").replace(/,/g, ".").replace(/@{2,}/g, "@").replace(/\.{2,}/g, ".").replace(/\.?@\.?/, "@").replace(/\.+$/, "");
  if (!email.includes("@")) {
    const p = PROVIDERS.find((d) => email.endsWith(d) && email.length > d.length);
    if (p) email = `${email.slice(0, -p.length).replace(/\.$/, "")}@${p}`;
  }
  const at = email.lastIndexOf("@"), user = email.slice(0, at);
  let domain = email.slice(at + 1);
  if (at < 1 || !domain) return { sure: true, suggestion: "" };
  if (/[^\x21-\x7e]/.test(email)) return { sure: true, suggestion: "" };
  const parts = domain.split(".");
  if (parts.length === 1) {
    const name = FIXED.get(domain) || domain, p = PROVIDERS.find((d) => d.split(".")[0] === name || d.replace(".", "") === name);
    if (!p) return { sure: true, suggestion: "" };
    domain = p;
  } else {
    const end = parts.at(-1);
    if (Object.hasOwn(ENDINGS, end)) parts[parts.length - 1] = ENDINGS[end];
    if (parts.length === 2 && FIXED.has(parts[0])) parts[0] = FIXED.get(parts[0]);
    domain = parts.join(".");
  }
  const fixed = `${user}@${domain}`;
  if (!SHAPE.test(fixed)) return { sure: true, suggestion: "" };
  if (!PROVIDERS.includes(domain) && !REAL.has(domain)) {
    const p = PROVIDERS.find((d) => oneSlip(domain, d));
    if (p) return { sure: fixed !== typed, suggestion: `${user}@${p}` };
  }
  return fixed === typed ? null : { sure: true, suggestion: fixed };
}
var PROVIDERS, REAL, ENDINGS, NAMES, FIXED, SHAPE;
var init_emailCheck = __esm({
  "src/utils/emailCheck.js"() {
    PROVIDERS = ["gmail.com", "hotmail.com", "hotmail.es", "outlook.com", "outlook.es", "yahoo.com", "yahoo.es", "icloud.com", "telefonica.net", "protonmail.com"];
    REAL = /* @__PURE__ */ new Set(["mail.com", "ymail.com", "email.com", "gmail.es", "gmx.com", "gmx.es", "hotmail.co", "hotmail.fr", "hotmail.it", "outlook.fr", "outlook.it", "outlook.pt", "yahoo.fr", "yahoo.it", "yahoo.pt", "yahoo.co", "cloud.com"]);
    ENDINGS = { con: "com", cmo: "com", ocm: "com", vom: "com", xom: "com", cpm: "com", cim: "com", clm: "com", comm: "com", coom: "com", ccom: "com", conm: "com", cok: "com", comn: "com", ney: "net", nte: "net", nett: "net", ess: "es", esp: "es", orgg: "org", ogr: "org" };
    NAMES = {
      gmail: ["gmial", "gmai", "gamil", "gmal", "gmil", "gmaill", "gmaul", "gnail", "gmeil", "ggmail", "gimail", "gmailc"],
      hotmail: ["hotmal", "hotmai", "hotmial", "hotmil", "hotnail", "hotmaill", "hormail", "hotamil", "hitmail", "homail", "hotmeil"],
      outlook: ["outlok", "outloo", "outlock", "outllok", "outluk", "oulook", "autlook"],
      yahoo: ["yaho", "yahooo", "yhoo", "yahho"],
      icloud: ["iclod", "icloude", "iclud", "icoud"]
    };
    FIXED = new Map(Object.entries(NAMES).flatMap(([good, bad2]) => bad2.map((b) => [b, good])));
    SHAPE = /^[^\s@<>"(),;:\\[\]]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z][a-z0-9-]+$/i;
    __name(oneSlip, "oneSlip");
    __name(checkEmail, "checkEmail");
  }
});

// api/_lib/panel/layout.js
function sortHead(label, key, sort, url, { desc = false, pick: pick2 = "" } = {}) {
  const on = sort.key === key, next = on ? -sort.dir : desc ? -1 : 1;
  return `<th${on ? ` aria-sort="${sort.dir > 0 ? "ascending" : "descending"}"` : ""}${pick2 ? ` data-pick="${pick2}"` : ""}><a class="th" href="${esc2(url(`${next < 0 ? "-" : ""}${key}`))}" title="Ordenar por ${esc2(label)}">${label}</a></th>`;
}
function readSort(value, allowed, usual = "") {
  const pick2 = /* @__PURE__ */ __name((v) => {
    const key = v.replace(/^-/, "");
    return allowed.includes(key) ? { key, dir: v.startsWith("-") ? -1 : 1, value: v === usual ? "" : v } : null;
  }, "pick");
  return pick2(String(value || "")) || pick2(usual) || { key: "", dir: 1, value: "" };
}
function head(title, { sub = "", actions = "", back = null } = {}) {
  return `<div class="ph"><div>${back ? `<a class="back" href="${esc2(back[0])}">${icon("back")}${esc2(back[1])}</a>` : ""}<h1>${title}</h1>${sub ? `<p class="sub">${sub}</p>` : ""}</div>${actions ? `<div class="do">${actions}</div>` : ""}</div>`;
}
function page(res, title, body2, { nonce, session, status = 200, nav = true, script = "", src = "", css = "", route = "", badges = {}, pins = null } = {}) {
  const shell = nav && session;
  const link2 = /* @__PURE__ */ __name(([p, l]) => `<a href="/admin${p ? "/" + p : ""}"${isHere(p, route) ? ' class="on" aria-current="page"' : ""}>${icon(p)}<span>${l}</span>${badges[p] ? `<b class="badge">${Number(badges[p]) > 99 ? "99+" : Number(badges[p])}</b>` : ""}</a>`, "link");
  const menu = NAV.map((g) => `${g.label ? `<div class="sect">${g.label}</div>` : ""}${g.items.map(link2).join("")}`).join("");
  const layout2 = shell ? `<div class="shell"><div class="top"><button type="button" data-nav-open aria-controls="menu" aria-expanded="false">${icon("menu")}<span>${esc2(sectionOf(route) || "Men\xFA")}</span></button><a href="/admin" aria-label="Inicio"><img src="/logo-emblem.png" alt=""></a></div>
<aside id="menu"><a class="brand" href="/admin"><img src="/logo-emblem.png" alt=""><div>Capa Cero 3D<small>Panel de control</small></div></a>
<nav class="menu" aria-label="Apartados del panel">${menu}</nav>
<div class="foot"><a href="/" ${VIEW} data-title="capacero3d.com">${icon("eye")}<span>Ver la web</span></a>${themeBtn("Tema claro u oscuro")}<form method="post" action="/admin/logout"><input type="hidden" name="csrf" value="${esc2(session.csrf)}"><button>${icon("logout")}<span>Salir</span></button></form></div></aside>
<div class="scrim" data-nav-close></div>
<div class="content"><main${pins ? ` data-pins="${esc2(JSON.stringify(pins.map((x) => x.href)))}"` : ""}>${body2}</main></div></div>` : `<div class="auth">${themeBtn("")}<div class="brand"><img src="/logo-emblem.png" alt=""><div>Capa Cero 3D</div></div>${body2}</div>`;
  const js = [shell ? SHELL_JS : EYE_JS, shell && TABLE_JS, shell && VIEW_JS, THEME_JS].concat(script).filter(Boolean).map((code) => `<script nonce="${nonce}">${code}</script>`).join("") + (src ? `<script nonce="${nonce}" src="${esc2(src)}" defer></script>` : "");
  const html3 = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><link rel="icon" href="/favicon-48x48.png"><title>${esc2(title)} \xB7 Panel Capa Cero 3D</title>
<script nonce="${nonce}">${THEME_HEAD}</script><style nonce="${nonce}">${ADMIN_CSS}${css}</style></head><body>${layout2}${js}</body></html>`;
  res.status(status).setHeader("Content-Type", "text/html; charset=utf-8").send(html3);
}
var esc2, ICONS, icon, NAV, isHere, sectionOf, ADMIN_CSS, EYE_JS, THEME_HEAD, THEME_JS, SHELL_JS, TABLE_JS, sortPick, VIEW_JS, themeBtn, VIEW, btn, kpis;
var init_layout = __esm({
  "api/_lib/panel/layout.js"() {
    esc2 = /* @__PURE__ */ __name((s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]), "esc");
    ICONS = {
      "": '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
      videos: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m10 9.5 5 2.5-5 2.5z"/>',
      campaigns: '<path d="M3 10v4a1 1 0 0 0 1 1h3l8 4.5V4.5L7 9H4a1 1 0 0 0-1 1z"/><path d="M7 15l1.5 5h2.5l-1-4M18.5 9a4 4 0 0 1 0 6"/>',
      models: '<path d="m12 3 8 4.5v9L12 21l-8-4.5v-9z"/><path d="m4 7.5 8 4.5 8-4.5M12 12v9"/>',
      subscribers: '<path d="M16 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 18.5V20"/><circle cx="10" cy="8" r="3.5"/><path d="M20 20v-1.5a3.5 3.5 0 0 0-2.5-3.3M15.5 4.7a3.5 3.5 0 0 1 0 6.6"/>',
      collaborations: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m4 8 8 5 8-5"/>',
      emails: '<path d="M22 2 11 13M22 2l-7 20-4-9-9-4z"/>',
      messages: '<path d="M21 12a8 8 0 0 1-8 8H4l2-3.2A8 8 0 1 1 21 12z"/><path d="M9 10.5h7M9 14h4"/>',
      notifications: '<path d="M6 9a6 6 0 1 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
      stats: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
      settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
      members: '<path d="M12 3 4 6v6c0 4.5 3.2 8 8 9 4.8-1 8-4.5 8-9V6z"/><circle cx="12" cy="10" r="2.5"/><path d="M7.5 16c.9-1.7 2.6-2.5 4.5-2.5s3.6.8 4.5 2.5"/>',
      tools: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z"/>',
      audit: '<path d="M12 3 4 6v6c0 4.5 3.2 8 8 9 4.8-1 8-4.5 8-9V6z"/><path d="m9 12 2 2 4-4"/>',
      sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
      moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
      logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
      menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
      close: '<path d="M6 6l12 12M18 6 6 18"/>',
      plus: '<path d="M12 5v14M5 12h14"/>',
      out: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
      eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
      back: '<path d="M15 5l-7 7 7 7"/>',
      pin: '<path d="M12 17v5"/><path d="M9 10.8a2 2 0 0 1-1.1 1.8l-1.8.9A2 2 0 0 0 5 15.2V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.8a2 2 0 0 0-1.1-1.8l-1.8-.9a2 2 0 0 1-1.1-1.8V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/>',
      calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>'
    };
    icon = /* @__PURE__ */ __name((k) => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[k] || ""}</svg>`, "icon");
    NAV = [
      { items: [["", "Inicio"], ["stats", "Estad\xEDsticas"]] },
      { label: "Contenido", items: [["campaigns", "Campa\xF1as"], ["videos", "V\xEDdeos"], ["models", "Modelos"]] },
      { label: "Emails", items: [["emails", "Newsletter"], ["subscribers", "Suscriptores"]] },
      { label: "Comunicaci\xF3n", items: [["messages", "Mensajes privados"], ["collaborations", "Colaboraciones"], ["notifications", "Notificaciones push"]] },
      { label: "Membres\xEDa", items: [["members", "Miembros"], ["tools", "Herramientas"]] },
      { label: "Sistema", items: [["settings", "Ajustes"], ["audit", "Auditor\xEDa"]] }
    ];
    isHere = /* @__PURE__ */ __name((p, route) => p === route || p !== "" && route.startsWith(p + "/"), "isHere");
    sectionOf = /* @__PURE__ */ __name((route) => NAV.flatMap((g) => g.items).find(([p]) => isHere(p, route))?.[1] || "", "sectionOf");
    ADMIN_CSS = `
:root{color-scheme:dark;--bg:#0b0d13;--side:#0e1118;--card:#141822;--card2:#181d29;--line:#232938;--line2:#30384b;--text:#eef0f6;--mut:#949cb0;--acc:#4cc3f7;--acc2:#6b6ff2;--ok:#3ecf8e;--bad:#f77b7b;--warn:#f5c04e;--r:12px;
--input:#0d1017;--sec:#1c2130;--sec2:#262c3f;--hover:rgba(255,255,255,.055);--hover2:rgba(255,255,255,.025);--shadow:rgba(0,0,0,.28);--okbg:rgba(62,207,142,.10);--oktx:#bff3dc;--badbg:rgba(247,123,123,.10);--badtx:#fdd1d1;--btn:linear-gradient(135deg,#2e97e6,#5a5ee6)}
:root[data-theme=light]{color-scheme:light;--bg:#f4f5f9;--side:#fff;--card:#fff;--card2:#fff;--line:#e3e6ee;--line2:#cfd4e0;--text:#161a25;--mut:#5d6579;--acc:#0b74c9;--acc2:#4b4fd8;--ok:#0c8a5c;--bad:#cf3636;--warn:#a86a10;
--input:#f7f8fb;--sec:#eef0f6;--sec2:#e2e6f0;--hover:rgba(20,24,50,.055);--hover2:rgba(20,24,50,.03);--shadow:rgba(30,40,90,.10);--okbg:#e7f8f0;--oktx:#0b6b49;--badbg:#fdeceb;--badtx:#a32020;--btn:linear-gradient(135deg,#1687dc,#4b4fd8)}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--text);font:15px/1.55 Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;min-height:100vh}
a{color:var(--acc);text-underline-offset:3px}
:focus-visible{outline:2px solid var(--acc);outline-offset:2px}
.ic{width:19px;height:19px;flex:none}

/* Marco: men\xFA a la izquierda y contenido */
.shell{display:grid;grid-template-columns:244px minmax(0,1fr);min-height:100vh}
aside{background:var(--side);border-right:1px solid var(--line);position:sticky;top:0;height:100vh;display:flex;flex-direction:column}
.brand{display:flex;align-items:center;gap:11px;padding:18px 18px 14px;font-weight:700;font-size:16px;letter-spacing:.2px;color:var(--text);text-decoration:none}
.brand img{width:34px;height:34px;border-radius:9px}.brand small{display:block;color:var(--mut);font-weight:500;font-size:12px;letter-spacing:.3px}
nav.menu{flex:1;min-height:0;overflow-y:auto;padding:0 10px 10px;scrollbar-width:thin}
.menu .sect{margin:16px 0 4px;padding:0 10px;color:var(--mut);font-size:11px;font-weight:700;letter-spacing:.9px;text-transform:uppercase;opacity:.85}
.menu a,.foot a,.foot button{display:flex;align-items:center;gap:11px;width:100%;padding:8px 10px;border-radius:9px;color:var(--mut);text-decoration:none;font:inherit;font-size:14.5px;font-weight:500;text-align:left;background:none;box-shadow:none;border:0;cursor:pointer;transition:background .15s,color .15s}
.menu a:hover,.foot a:hover,.foot button:hover{background:var(--hover);color:var(--text);filter:none}
.menu a.on{background:color-mix(in srgb,var(--acc) 13%,transparent);color:var(--text);font-weight:600}.menu a.on .ic{color:var(--acc)}
.menu a span{flex:1;min-width:0}
.badge{flex:none;min-width:20px;padding:1px 6px;border-radius:99px;background:var(--acc);color:#04121d;font-size:11.5px;font-weight:700;line-height:1.5;text-align:center}
.foot{padding:8px 10px 12px;border-top:1px solid var(--line)}.foot form{margin:0}
button.theme .sun{display:none}:root[data-theme=light] button.theme .sun{display:flex}:root[data-theme=light] button.theme .moon{display:none}button.theme .moon{display:flex}
.top,.scrim{display:none}
.content{min-width:0}
main{max-width:1100px;margin:0 auto;padding:30px 30px 70px}

/* Cabecera de cada pantalla */
h1{font-size:25px;margin:0 0 20px;letter-spacing:-.3px;font-weight:700;line-height:1.25;overflow-wrap:anywhere}h2{font-size:16px;margin:0 0 12px;font-weight:650}h3{font-size:14px;margin:20px 0 4px}
.ph{display:flex;flex-wrap:wrap;align-items:flex-end;justify-content:space-between;gap:12px 24px;margin:0 0 20px}.ph>div:first-child{min-width:0;flex:1 1 320px}
.ph h1{margin:0}.ph .sub{margin:5px 0 0;color:var(--mut);font-size:14px;max-width:72ch}
.ph .do{display:flex;flex-wrap:wrap;gap:8px}
.back{display:inline-flex;align-items:center;gap:4px;margin:0 0 8px;color:var(--mut);font-size:13px;font-weight:600;text-decoration:none}.back:hover{color:var(--text)}.back .ic{width:15px;height:15px}
a.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:38px;padding:0 16px;border-radius:9px;background:var(--btn);color:#fff;font-size:14px;font-weight:600;text-decoration:none;white-space:nowrap}a.btn:hover{filter:brightness(1.08)}
a.btn.sec{background:var(--sec);color:var(--text);box-shadow:inset 0 0 0 1px var(--line2)}a.btn.sec:hover{background:var(--sec2);filter:none}a.btn .ic{width:17px;height:17px}
.toc{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 18px}.toc::-webkit-scrollbar{display:none}
.toc a{flex:none;max-width:230px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:5px 12px;border-radius:99px;color:var(--mut);font-size:13px;font-weight:600;text-decoration:none;box-shadow:inset 0 0 0 1px var(--line2)}.toc a:hover{color:var(--text);background:var(--hover)}

/* Tarjetas y cifras */
.card{background:var(--card);border:1px solid var(--line);border-radius:var(--r);padding:20px;margin-bottom:16px;scroll-margin-top:72px}
:root[data-theme=light] .card{box-shadow:0 1px 2px var(--shadow)}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(132px,1fr));gap:12px;margin-bottom:16px}.grid .card{margin:0;padding:15px 16px;color:var(--text);text-decoration:none}
.grid a.card{transition:border-color .15s,background .15s}.grid a.card:hover{border-color:var(--line2);background:var(--card2)}
.big{font-size:27px;font-weight:700;letter-spacing:-.5px;line-height:1.2;margin:3px 0 2px}.mut{color:var(--mut);font-size:13px}.ok{color:var(--ok)}.bad{color:var(--bad)}.warn{color:var(--warn)}
details.card>summary{display:flex;align-items:center;gap:10px;cursor:pointer;font-weight:650;list-style:none}details.card>summary::-webkit-details-marker{display:none}
details.card>summary::before{content:"";flex:none;width:7px;height:7px;margin:0 3px 0 2px;border-right:2px solid var(--mut);border-bottom:2px solid var(--mut);transform:rotate(-45deg);transition:transform .15s}
details.card[open]>summary::before{transform:rotate(45deg)}details.card[open]>summary{margin-bottom:14px}details.card>summary:hover{color:var(--acc)}
details.card>summary small{color:var(--mut);font-size:13px;font-weight:500}
/* Formulario que solo aparece al pulsar su bot\xF3n de la cabecera */
details.card.pop:not([open]){display:none}details.card.pop{border-color:var(--line2)}

/* Formularios y botones */
label{display:block;margin:14px 0 6px;color:var(--mut);font-size:13px;font-weight:500}
input,select,textarea{width:100%;background:var(--input);border:1px solid var(--line2);border-radius:9px;color:var(--text);padding:10px 12px;font:inherit;transition:border-color .15s,box-shadow .15s}
textarea{line-height:1.5;resize:vertical}
input:focus,select:focus,textarea:focus{outline:0;border-color:var(--acc);box-shadow:0 0 0 3px color-mix(in srgb,var(--acc) 22%,transparent)}
input[type=checkbox],input[type=radio]{width:18px;height:18px;margin-right:10px;accent-color:var(--acc);flex:none}.chk{display:flex;align-items:center;margin:14px 0;color:var(--text);font-size:15px}
.form{max-width:760px}
button{background:var(--btn);color:#fff;border:0;border-radius:9px;padding:10px 17px;font:inherit;font-size:14.5px;font-weight:600;cursor:pointer;transition:transform .1s,filter .15s,background .15s}
button:hover{filter:brightness(1.08)}button:active{transform:translateY(1px)}button:disabled{opacity:.45;cursor:default}
button.sec{background:var(--sec);color:var(--text);box-shadow:inset 0 0 0 1px var(--line2)}button.sec:hover{background:var(--sec2);filter:none}
button.link{background:none;box-shadow:none;padding:4px 6px;font-weight:500;color:var(--mut)}button.link:hover{color:var(--text)}
button.danger{background:color-mix(in srgb,var(--bad) 10%,transparent);color:var(--bad);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--bad) 45%,transparent)}button.danger:hover{background:color-mix(in srgb,var(--bad) 20%,transparent);filter:none}
form.inline{display:inline}
.acts{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:flex-end}.acts form{margin:0;display:flex}
.acts a,.acts button{display:inline-flex;align-items:center;justify-content:center;height:34px;padding:0 13px;border-radius:8px;font-size:13px;font-weight:600;line-height:1;white-space:nowrap;text-decoration:none;color:var(--text);background:var(--sec);box-shadow:inset 0 0 0 1px var(--line2);transition:background .15s,color .15s}
.acts a:hover,.acts button:hover{background:var(--sec2);filter:none}
.acts button.go{color:var(--ok);background:color-mix(in srgb,var(--ok) 13%,transparent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--ok) 38%,transparent)}.acts button.go:hover{background:color-mix(in srgb,var(--ok) 22%,transparent)}
.acts button.del,.acts button.danger{color:var(--bad)}.acts button.main,.acts a.main{background:var(--btn);color:#fff;box-shadow:none}.acts button.main:hover,.acts a.main:hover{background:var(--btn);filter:brightness(1.08)}
.acts.left{justify-content:flex-start}

/* Tablas y listas */
table{width:100%;border-collapse:collapse;font-size:14px}th,td{text-align:left;padding:11px 10px;border-bottom:1px solid var(--line);vertical-align:top}
th{color:var(--mut);font-weight:600;font-size:11.5px;text-transform:uppercase;letter-spacing:.6px;white-space:nowrap}tr:last-child td{border-bottom:0}
tr[data-off]{display:none!important}
th .th{display:inline-flex;align-items:center;gap:5px;height:auto;min-height:0;margin:-5px -7px;padding:5px 7px;border:0;border-radius:7px;background:none;box-shadow:none;color:inherit;font:inherit;letter-spacing:inherit;text-transform:inherit;text-decoration:none;white-space:nowrap;cursor:pointer}
th .th::after{content:'\u2195';font-size:12px;opacity:.45}th .th:hover{color:var(--text);background:var(--hover);filter:none}th .th:hover::after{opacity:1}
th[aria-sort] .th{color:var(--acc)}th[aria-sort] .th::after{opacity:1}th[aria-sort=ascending] .th::after{content:'\u2191'}th[aria-sort=descending] .th::after{content:'\u2193'}
.colf{position:relative;display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;margin:-5px 0 -5px 8px;border-radius:7px;vertical-align:middle;opacity:.6}.colf .ic{width:14px;height:14px}
.colf:hover,.colf:focus-within{opacity:1;color:var(--text);background:var(--hover)}.colf.on{opacity:1;color:var(--acc);background:color-mix(in srgb,var(--acc) 14%,transparent)}.colf.on .ic{fill:currentColor}
.colf select{position:absolute;inset:0;width:100%;height:100%;min-height:0;margin:0;padding:0;border:0;opacity:0;cursor:pointer;text-transform:none;letter-spacing:0;font-size:14px}
.tools{display:flex;flex-wrap:wrap;align-items:center;gap:8px}.tools:has(>:not([hidden])){margin:0 0 10px}.tools .by{display:none;width:auto;margin:0}.filters select.only-m{display:none}.filters a.btn{min-height:38px}
button.unf{height:38px;margin:0;padding:0 14px;font-size:13.5px;white-space:nowrap}button.unf:disabled{opacity:.45;cursor:default}tbody tr:hover td,table tr:hover td{background:var(--hover2)}
a.t{color:var(--text);font-weight:600;text-decoration:none}a.t:hover{color:var(--acc);text-decoration:underline}
.pin{display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;margin:-6px 0 -6px 6px;padding:0;border:0;border-radius:8px;background:none;box-shadow:none;color:var(--mut);opacity:.6;vertical-align:middle;cursor:pointer;transition:opacity .15s,color .15s,background .15s}
.pin .ic{width:16px;height:16px;transform:rotate(35deg)}.pin:hover,.pin:focus-visible{opacity:1;color:var(--text);background:var(--hover);filter:none}
.pin[aria-pressed=true]{opacity:1;color:var(--acc)}.pin[aria-pressed=true] .ic{fill:currentColor}
h1 .pin{margin-left:8px}h1 .pin .ic{width:18px;height:18px}
.quick .pinned{position:relative;display:flex}.quick .pinned>a{flex:1;min-width:0;padding-right:44px}.quick .pinned .pin{position:absolute;top:50%;right:8px;margin:-14px 0 0}
.toast{position:fixed;left:50%;bottom:24px;z-index:80;transform:translateX(-50%);max-width:calc(100vw - 32px);padding:10px 16px;border-radius:10px;background:var(--text);color:var(--bg);font-size:14px;font-weight:600;box-shadow:0 8px 30px rgba(0,0,0,.35)}.toast.err{background:var(--bad);color:#fff}
td.num,th.num{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
.scroll{overflow-x:auto}
.filters{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin:14px 0}.filters input{flex:1 1 240px;width:auto}.filters select{flex:0 1 190px;width:auto}.filters form{display:flex;flex-wrap:wrap;gap:8px}
.bulk{justify-content:flex-start;margin:0 0 14px}.bulk select{width:auto;height:34px;padding:0 10px;font-size:13px}.pager{justify-content:center;margin-top:16px}.pick{width:34px}.pick input{margin:0}
.rows td{vertical-align:middle}.rows .acts{min-width:max-content;flex-wrap:nowrap}.rows .acts.wrap{min-width:340px;flex-wrap:wrap}
@media(min-width:1280px){.rows .acts.wrap{min-width:max-content;flex-wrap:nowrap}}
.tabs{display:inline-flex;gap:4px;max-width:100%;padding:4px;margin:0 0 18px;border-radius:11px;background:var(--sec);box-shadow:inset 0 0 0 1px var(--line)}
.tabs a{padding:7px 15px;border-radius:8px;color:var(--mut);text-decoration:none;font-size:14px;font-weight:600;white-space:nowrap}.tabs a:hover{color:var(--text)}.tabs a.on{background:var(--card);color:var(--text);box-shadow:0 1px 4px var(--shadow)}
.tag{display:inline-block;padding:2px 9px;border-radius:99px;font-size:12px;font-weight:600;white-space:nowrap;color:var(--mut);box-shadow:inset 0 0 0 1px var(--line2)}.tag.ok{color:var(--ok);background:color-mix(in srgb,var(--ok) 12%,transparent);box-shadow:none}
.tag.warn{color:var(--warn);background:color-mix(in srgb,var(--warn) 13%,transparent);box-shadow:none}.tag.bad{color:var(--bad);background:color-mix(in srgb,var(--bad) 12%,transparent);box-shadow:none}
.tags{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}
.flash{background:var(--okbg);border:1px solid color-mix(in srgb,var(--ok) 38%,transparent);color:var(--oktx);border-radius:11px;padding:12px 16px;margin-bottom:16px}
.flash.err{background:var(--badbg);border-color:color-mix(in srgb,var(--bad) 42%,transparent);color:var(--badtx)}
.row{display:flex;gap:12px;flex-wrap:wrap}.row>*{flex:1 1 200px}
code{background:var(--input);border:1px solid var(--line);padding:2px 7px;border-radius:6px;word-break:break-all;font-size:13px}
hr{border:0;border-top:1px solid var(--line);margin:18px 0}

/* Inicio: pendientes, atajos y estado */
.todo{list-style:none;margin:0;padding:0}.todo li{display:flex;flex-wrap:wrap;align-items:center;gap:8px 14px;padding:12px 0;border-top:1px solid var(--line)}.todo li:first-child{border-top:0;padding-top:0}.todo li:last-child{padding-bottom:0}
.todo .t{flex:1 1 280px;min-width:0}.todo .t::before{content:"";display:inline-block;width:8px;height:8px;margin-right:10px;border-radius:50%;background:var(--warn);vertical-align:1px}
.quick{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:10px}.quick.two{grid-template-columns:repeat(auto-fit,minmax(330px,1fr))}.quick.fill{grid-template-columns:repeat(auto-fill,minmax(250px,1fr))}
.quick a{display:flex;align-items:center;gap:10px;padding:12px 14px;border-radius:10px;background:var(--sec);color:var(--text);font-weight:600;font-size:14.5px;text-decoration:none;box-shadow:inset 0 0 0 1px var(--line);transition:background .15s}.quick a:hover{background:var(--sec2)}.quick .ic{color:var(--acc)}
.quick a small{display:block;color:var(--mut);font-size:12.5px;font-weight:500}
.state{list-style:none;margin:0;padding:0}.state li{display:flex;gap:10px;align-items:baseline;padding:6px 0}.state li::before{content:"";flex:none;width:8px;height:8px;border-radius:50%;background:var(--ok);transform:translateY(-1px)}.state li.no::before{background:var(--bad)}.state li.off::before{background:var(--mut)}
.cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:16px;margin-bottom:16px}.cols>.card{margin:0}

/* Newsletter: calendario y lector de emails */
.days{display:flex;flex-wrap:wrap;gap:4px 18px}.days .chk{margin:6px 0}
.cal{margin-bottom:12px}.wd,.days7{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px}.wd span{color:var(--mut);font-size:12px;font-weight:600;padding:0 8px 6px}
.day{min-height:104px;padding:8px;border-radius:10px;background:var(--card);box-shadow:inset 0 0 0 1px var(--line);overflow:hidden}.day.out{opacity:.45}.day.today{box-shadow:inset 0 0 0 2px var(--acc)}.day.sel{box-shadow:inset 0 0 0 2px var(--acc2)}.day.over{background:var(--sec2)}
.day.paused{background:repeating-linear-gradient(135deg,var(--card),var(--card) 8px,var(--sec) 8px,var(--sec) 16px)}.day .n{display:block;color:var(--mut);font-size:13px;font-weight:600;text-decoration:none}.day .n span{display:none}
.ev{display:block;margin-top:6px;padding:6px 8px;border-radius:7px;font-size:12.5px;line-height:1.3;color:var(--text);text-decoration:none;background:color-mix(in srgb,var(--acc) 16%,transparent);border-left:3px solid var(--acc);cursor:grab}.ev.pin{border-left-color:var(--ok);background:color-mix(in srgb,var(--ok) 15%,transparent)}.ev.no{border-left-color:var(--mut);background:var(--sec);color:var(--mut)}.ev.done{border-left-color:var(--mut);background:var(--sec);cursor:pointer}
.read{width:min(720px,100vw);height:min(900px,94vh);max-width:none;max-height:none;padding:0;border:0;border-radius:16px;background:var(--card);color:var(--text);overflow:hidden}.read[open]{display:flex;flex-direction:column}.read::backdrop{background:rgba(5,7,14,.65)}
.read header,.read footer{display:flex;align-items:center;gap:12px;padding:12px 16px}.read header b{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.read footer{justify-content:space-between}.read footer label{display:flex;align-items:center;margin:0;color:inherit}.read footer label[hidden]{display:none}.read button:disabled{opacity:.4}
.read.wide{width:min(1240px,96vw);height:94vh}.read.wide .mail{background:var(--bg)}.read.dark .mail{background:#000}
.read .hint{margin:0;padding:0 16px 12px;color:var(--mut);font-size:13px;line-height:1.45}.read .mail{flex:1;min-height:0;background:#fff}.read iframe{display:block;width:100%;height:100%;border:0}
progress{height:8px;border:0;border-radius:99px;overflow:hidden;background:var(--sec2);accent-color:var(--acc)}progress::-webkit-progress-bar{background:var(--sec2)}progress::-webkit-progress-value{background:var(--acc)}progress::-moz-progress-bar{background:var(--acc)}

/* Mensajes privados */
.pre{white-space:pre-wrap;overflow-wrap:anywhere;font:inherit;margin:14px 0;padding:14px;border-radius:10px;background:var(--input);border:1px solid var(--line)}
.nets{display:flex;flex-wrap:wrap;gap:8px}.nets label{display:flex;align-items:center;margin:0;padding:7px 14px 7px 12px;border-radius:99px;color:var(--text);font-size:14.5px;cursor:pointer;box-shadow:inset 0 0 0 1px var(--line2)}.nets label:has(input:checked){background:color-mix(in srgb,var(--acc) 15%,transparent);box-shadow:inset 0 0 0 1.5px var(--acc)}.nets input{margin:0 8px 0 0}

/* Entrada al panel */
.qr svg{width:200px;height:200px;background:#fff;padding:8px;border-radius:12px}
.pw{position:relative}.pw input{padding-right:46px}.pw .eye{position:absolute;right:6px;top:50%;transform:translateY(-50%);background:none;box-shadow:none;color:var(--mut);padding:8px;border-radius:8px;display:flex}
.pw .eye:hover{color:var(--text);background:var(--hover)}.pw .eye .ic{width:20px;height:20px}
.auth{min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:24px 16px}
.auth .theme{position:fixed;top:14px;right:14px;padding:10px;border-radius:10px;color:var(--mut);display:flex;background:none;box-shadow:none}.auth .theme:hover{background:var(--hover);color:var(--text)}
.auth .brand{flex-direction:column;text-align:center;gap:10px;padding:0 0 22px;font-size:20px}.auth .brand img{width:62px;height:62px;border-radius:16px;box-shadow:0 10px 30px rgba(60,90,230,.3)}
.auth .card{width:100%;max-width:420px;margin:0 auto!important;padding:28px}.auth h1{font-size:22px;margin-bottom:6px}.auth .card button[type=submit],.auth .card form>p>button,.auth .card button:not(.eye){width:100%}
.auth .sub{color:var(--mut);margin:0 0 8px}

@media(max-width:900px){
 .shell{display:block}
 .top{display:flex;position:sticky;top:0;z-index:30;align-items:center;gap:6px;height:54px;padding:0 8px;background:var(--side);border-bottom:1px solid var(--line)}
 .top button{display:flex;align-items:center;gap:8px;padding:9px 10px;background:none;box-shadow:none;color:var(--text);font-size:15px;font-weight:650}.top button .ic{width:22px;height:22px}
 .top a{display:flex;margin-left:auto;padding:6px}.top img{width:30px;height:30px;border-radius:8px;display:block}
 aside{position:fixed;inset:0 auto 0 0;z-index:50;width:min(300px,86vw);height:100dvh;border-right:1px solid var(--line);transform:translateX(-102%);visibility:hidden;transition:transform .2s ease,visibility .2s}
 :root[data-nav=open] aside{transform:none;visibility:visible;box-shadow:0 0 40px rgba(0,0,0,.45)}
 .scrim{display:block;position:fixed;inset:0;z-index:40;background:rgba(4,6,12,.6);opacity:0;pointer-events:none;transition:opacity .2s}:root[data-nav=open] .scrim{opacity:1;pointer-events:auto}
 :root[data-nav=open] body{overflow:hidden}
 .menu a,.foot a,.foot button{padding:10px;font-size:15.5px}
 main{padding:20px 16px 60px}h1{font-size:22px}.big{font-size:24px}.card{padding:16px}
 .ph .do{width:100%}.ph .do>*{flex:1 1 auto}
}
@media(max-width:700px){
 .read,.read.wide{width:100vw;height:100dvh;border-radius:0}
 .tabs{display:flex;overflow-x:auto;scrollbar-width:none}.tabs::-webkit-scrollbar{display:none}.tabs a{flex:none;padding:8px 12px;text-align:center;font-size:13.5px}
 .wd,.day.empty:not(.today){display:none}.days7{grid-template-columns:1fr}.day{min-height:0}.day .n span{display:inline}.day.out{display:none}
 .rows tr{display:block;padding:14px 0;border-bottom:1px solid var(--line)}.rows tr:first-child{display:none}.rows tr:last-child{border-bottom:0}.rows td{display:block;border:0;padding:4px 0;width:auto}
 .rows td.num{text-align:left}.rows td[data-l]::before{content:attr(data-l) ": ";color:var(--mut);font-size:13px}
 .rows .acts,.rows .acts.wrap{min-width:0;flex-wrap:wrap;justify-content:flex-start;margin-top:8px}
 .grid{grid-template-columns:repeat(2,minmax(0,1fr))}
 .tools .by,.filters select.only-m{display:block;flex:1 1 180px}
 .toc{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;padding-bottom:4px}
 .filters input[type=search]{flex-basis:100%}.filters select{flex:1 1 140px}
}
@media(prefers-reduced-motion:reduce){*{transition:none!important;scroll-behavior:auto!important}}`;
    EYE_JS = `(function(){var open='<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',shut='<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M17.9 17.9A10.9 10.9 0 0 1 12 19C5.5 19 2 12 2 12a18.5 18.5 0 0 1 5.1-5.9M9.9 5.1A10.4 10.4 0 0 1 12 5c6.5 0 10 7 10 7a18.6 18.6 0 0 1-2.2 3.2M1 1l22 22"/></svg>';
document.querySelectorAll('input[type=password]').forEach(function(i){var w=document.createElement('div');w.className='pw';i.parentNode.insertBefore(w,i);w.appendChild(i);var b=document.createElement('button');b.type='button';b.className='eye';b.setAttribute('aria-label','Mostrar contrase\xF1a');b.innerHTML=open;b.onclick=function(){var s=i.type==='password';i.type=s?'text':'password';b.innerHTML=s?shut:open;b.setAttribute('aria-label',s?'Ocultar contrase\xF1a':'Mostrar contrase\xF1a');};w.appendChild(b);});})();`;
    THEME_HEAD = `try{var t=localStorage.getItem('cc_theme');if(!t&&matchMedia('(prefers-color-scheme: light)').matches)t='light';if(t)document.documentElement.dataset.theme=t}catch(e){}`;
    THEME_JS = `document.querySelectorAll('[data-theme-toggle]').forEach(function(b){b.onclick=function(){var d=document.documentElement,n=d.dataset.theme==='light'?'dark':'light';d.dataset.theme=n;try{localStorage.setItem('cc_theme',n)}catch(e){}}});`;
    SHELL_JS = `(function(){var d=document.documentElement,burger=document.querySelector('[data-nav-open]');
function nav(o){if(o)d.dataset.nav='open';else delete d.dataset.nav;if(burger)burger.setAttribute('aria-expanded',o?'true':'false')}
function unfold(t,focus){if(!t||t.tagName!=='DETAILS')return false;t.open=true;if(focus){var f=t.querySelector('input:not([type=hidden]):not([type=checkbox]),textarea,select');if(f)setTimeout(function(){f.focus({preventScroll:true})},300)}return true}
document.addEventListener('click',function(e){
if(e.target.closest('[data-nav-open]'))return nav(d.dataset.nav!=='open');
if(e.target.closest('[data-nav-close]'))return nav(false);
var a=e.target.closest('[data-open]'),t=a&&document.getElementById(a.dataset.open);
if(t&&unfold(t,true)){e.preventDefault();t.scrollIntoView({behavior:'smooth',block:'start'})}});
document.addEventListener('keydown',function(e){if(e.key==='Escape')nav(false)});
function hash(){var t=location.hash.length>1&&document.getElementById(decodeURIComponent(location.hash.slice(1)));if(t){unfold(t);t.scrollIntoView({block:'start'})}}
window.addEventListener('hashchange',hash);
var m=document.querySelector('main');if(!m)return hash();
function txt(h){return (h.firstChild&&h.firstChild.nodeType===3?h.firstChild.textContent:h.textContent).trim()||h.textContent.trim()}
function slug(t){return t.normalize('NFD').toLowerCase().replace(/[\\u0300-\\u036f]/g,'').replace(/\\(.*?\\)|\xAB.*?\xBB/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,40)}
// Cada bloque recibe un nombre fijo en la direcci\xF3n (#enviados-y-borradores) para poder enlazarlo y fijarlo.
var all=[].filter.call(m.querySelectorAll('.card>h2,details.card>summary'),function(h){return !h.closest('[data-loose]')}),used={};
[].forEach.call(m.querySelectorAll('[id]'),function(e){used[e.id]=1});
all.forEach(function(h){var c=h.parentNode;if(c.id)return;var b=slug(txt(h))||'bloque',id=b,n=2;while(used[id])id=b+'-'+(n++);used[id]=1;c.id=id});
hash();
// Chinchetas: fijan una pantalla o un bloque en Inicio.
var csrf=(document.querySelector('.foot input[name=csrf]')||{}).value,pins=null;try{pins=JSON.parse(m.dataset.pins)}catch(e){}
function toast(t,bad){var o=document.querySelector('.toast');if(o)o.remove();var n=document.createElement('div');n.className='toast'+(bad?' err':'');n.setAttribute('role','status');n.textContent=t;document.body.appendChild(n);setTimeout(function(){n.remove()},bad?5000:2200)}
function mark(b,on){var l=on?'Quitar de Inicio':'Fijar en Inicio';b.setAttribute('aria-pressed',on?'true':'false');b.title=l;b.setAttribute('aria-label',l+': '+b.dataset.label)}
function pinBtn(href,label){var b=document.createElement('button');b.type='button';b.className='pin';b.dataset.pin=href;b.dataset.label=label;b.innerHTML='${icon("pin")}';mark(b,pins.indexOf(href)>=0);return b}
var path=location.pathname.replace(/\\/+$/,''),h1=m.querySelector('.ph h1');
if(csrf&&pins&&h1&&path!=='/admin'&&!m.querySelector('.ph .back')){
var name=document.title.split(' \xB7 ')[0],tab=m.querySelector('.tabs a.on');
if(tab&&tab.getAttribute('href')===path&&tab.textContent.trim()!==name)name+=' \xB7 '+tab.textContent.trim();
h1.appendChild(pinBtn(path,name));
all.forEach(function(h){h.appendChild(pinBtn(path+'#'+h.parentNode.id,name+' \xB7 '+txt(h)))})}
document.addEventListener('click',function(e){var b=e.target.closest('.pin');if(!b)return;e.preventDefault();if(b.disabled)return;
var on=b.getAttribute('aria-pressed')!=='true',href=b.dataset.pin;b.disabled=true;
fetch('/admin/pins',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF':csrf},body:JSON.stringify({href:href,label:b.dataset.label,on:on})})
.then(function(r){return r.json().catch(function(){return {}}).then(function(j){if(!r.ok||!j.ok)throw new Error(j.error||'No se ha podido guardar. Recarga la p\xE1gina.')})})
.then(function(){b.disabled=false;var i=pins?pins.indexOf(href):-1;if(on&&pins&&i<0)pins.push(href);if(!on&&i>=0)pins.splice(i,1);
var tile=b.closest('.pinned');if(tile&&!on){var box=tile.parentNode;tile.remove();if(!box.children.length&&box.closest('.card'))box.closest('.card').remove()}else mark(b,on);
toast(on?'Fijado en Inicio':'Quitado de Inicio')})
.catch(function(err){b.disabled=false;toast(err.message,true)})});
var hs=all.filter(function(h){return h.offsetParent});
if(hs.length<5||path==='/admin')return;
var toc=document.createElement('nav');toc.className='toc';toc.setAttribute('aria-label','En esta pantalla');
hs.forEach(function(h){var a=document.createElement('a');a.href='#'+h.parentNode.id;a.textContent=txt(h);toc.appendChild(a)});
var at=m.querySelector('.tabs')||m.querySelector('.ph');if(at)at.insertAdjacentElement('afterend',toc)})();`;
    TABLE_JS = `(function tableTools() {
  var main = document.querySelector('main'); if (!main) return;
  var DATE = /^(\\d{1,2})\\/(\\d{1,2})\\/(\\d{2,4})(?:,? (\\d{1,2}):(\\d{2}))?/; // 25/12/26, 23:10 o 25/12/2026: se ordena por lo que la celda dice primero
  var FUNNEL = '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5h16l-6 7.5V19l-4-2v-4.5z"/></svg>';
  var text = function (c) { return c.textContent.replace(/\\s+/g, ' ').trim(); };
  var raw = function (c) { return c.dataset.s !== undefined ? c.dataset.s : text(c); };
  // El valor por el que se puede filtrar una celda: su etiqueta o, si no lleva, su primer dato, cuando es corto. null = esta columna no se presta a filtrar.
  var label = function (c) {
    var g = c.querySelectorAll('.tag'), t = '', i; if (g.length > 1) return null;
    if (g.length) t = text(g[0]); else for (i = 0; i < c.childNodes.length && !t; i++) t = text(c.childNodes[i]); // sin etiqueta, lo primero que dice: \xABs\xED\xBB, \xABno lleg\xF3\xBB
    return t.length > 32 ? null : t || '(vac\xEDo)';
  };
  // Listas paginadas: ordena y filtra el servidor. El embudo de un t\xEDtulo (th[data-pick=campo]) maneja el desplegable de ese campo en el formulario de filtros.
  [].forEach.call(main.querySelectorAll('form.filters'), function (form) {
    var by = form.querySelector('select[name=orden]'); if (by) by.addEventListener('change', function () { form.submit(); });
    [].forEach.call(main.querySelectorAll('table[data-server] th[data-pick]'), function (th) {
      var from = form.querySelector('select[name="' + th.dataset.pick + '"]'); if (!from) return;
      var box = document.createElement('span'), sel = from.cloneNode(true), name = from.getAttribute('aria-label') || text(th);
      box.className = 'colf' + (from.value ? ' on' : ''); box.innerHTML = FUNNEL; box.title = from.value ? 'Solo: ' + from.options[from.selectedIndex].text : 'Filtrar por ' + name;
      sel.removeAttribute('name'); sel.className = ''; sel.value = from.value; sel.setAttribute('aria-label', 'Filtrar por ' + name);
      sel.addEventListener('change', function () { from.value = sel.value; form.submit(); });
      box.appendChild(sel); th.appendChild(box);
    });
  });
  [].forEach.call(main.querySelectorAll('table'), function (table) {
    if (table.hasAttribute('data-nosort') || table.hasAttribute('data-server')) return;
    var body = table.tBodies[0], head = table.tHead ? table.tHead.rows[0] : body && body.rows[0];
    if (!body || !head || !head.querySelector('th')) return;
    var rows = [].slice.call(body.rows, table.tHead ? 0 : 1), n = head.cells.length;
    if (rows.length < 2 || rows.some(function (r) { return r.cells.length !== n; })) return;
    rows.forEach(function (r, i) { r._i = i; });
    var bar = table.id && document.querySelector('[data-list="' + table.id + '"]'), find = bar && bar.querySelector('input[type=search]'), sels = bar ? [].slice.call(bar.querySelectorAll('select')) : [];
    var state = { col: -1, dir: 1 }, only = {}, types = {}, picks = [], cols = [];
    function type(i) {
      if (types[i]) return types[i];
      var d = 0, num = 0, k = 0;
      rows.forEach(function (r) { var c = r.cells[i], v = raw(c); if (!v || v === '\u2014') return; k++; if (c.dataset.s !== undefined) { if (!isNaN(v)) num++; } else if (DATE.test(v)) d++; else if (/^[-+]?\\d/.test(v)) num++; });
      return (types[i] = k && d / k >= 0.6 ? 'd' : k && num / k >= 0.6 ? 'n' : 't');
    }
    function key(r, i, ty) {
      var c = r.cells[i], v = raw(c), m;
      if (ty === 't') return v.toLowerCase();
      if (c.dataset.s !== undefined) return v === '' || isNaN(v) ? null : Number(v);
      if (ty === 'd') { m = DATE.exec(v); return m ? Date.UTC(m[3].length < 3 ? 2000 + Number(m[3]) : Number(m[3]), m[2] - 1, Number(m[1]), Number(m[4] || 0), Number(m[5] || 0)) : null; }
      m = /-?\\d[\\d.]*(?:,\\d+)?/.exec(v); return m ? Number(m[0].replace(/\\./g, '').replace(',', '.')) : null;
    }
    function order() {
      var i = state.col, list = rows.slice(), ty = i >= 0 && type(i), keys = new Map();
      if (i >= 0) rows.forEach(function (r) { keys.set(r, key(r, i, ty)); });
      var none = function (x) { return x === null || x === ''; };
      list.sort(function (a, b) {
        if (i < 0) return a._i - b._i;
        var x = keys.get(a), y = keys.get(b);
        if (none(x) || none(y)) return none(x) && none(y) ? a._i - b._i : none(x) ? 1 : -1; // lo vac\xEDo, siempre al final
        var c = ty === 't' ? x.localeCompare(y, 'es', { numeric: true, sensitivity: 'base' }) : x - y;
        return c ? c * state.dir : a._i - b._i;
      });
      list.forEach(function (r) { body.appendChild(r); });
    }
    function show() {
      rows.forEach(function (r) { var off = Object.keys(only).some(function (i) { return label(r.cells[i]) !== only[i]; }); if (off) r.setAttribute('data-off', ''); else r.removeAttribute('data-off'); });
      table.dispatchEvent(new Event('cc:list'));
    }
    function paint() {
      cols.forEach(function (c) { if (state.col === c.i) c.th.setAttribute('aria-sort', state.dir > 0 ? 'ascending' : 'descending'); else c.th.removeAttribute('aria-sort'); });
      picks.forEach(function (p) { p.sel.value = only[p.i] || ''; p.box.classList.toggle('on', Boolean(only[p.i])); p.box.title = only[p.i] ? 'Solo: ' + only[p.i] : 'Filtrar por ' + p.name; });
      by.value = state.col < 0 ? '' : state.col + ':' + state.dir;
      var active = state.col >= 0 || Object.keys(only).length > 0 || Boolean(find && find.value) || sels.some(function (x) { return x.value; });
      if (bar) reset.disabled = !active; else reset.hidden = !active;
    }
    function sortBy(i, dir) { if (dir) { state.col = i; state.dir = dir; } else if (state.col === i) state.dir = -state.dir; else { state.col = i; state.dir = type(i) === 't' ? 1 : -1; } order(); paint(); }
    var tools = document.createElement('div'); tools.className = 'tools';
    var by = document.createElement('select'); by.className = 'by'; by.setAttribute('aria-label', 'Ordenar por'); by.innerHTML = '<option value="">Ordenar por\u2026</option>';
    var reset = document.createElement('button'); reset.type = 'button'; reset.className = 'sec unf'; reset.textContent = 'Quitar filtros';
    [].forEach.call(head.cells, function (th, i) {
      var name = text(th); if (!name || th.querySelector('input,select,button,a')) return;
      var b = document.createElement('button'); b.type = 'button'; b.className = 'th'; b.title = 'Ordenar por ' + name;
      while (th.firstChild) b.appendChild(th.firstChild); th.appendChild(b);
      b.addEventListener('click', function () { sortBy(i); });
      cols.push({ i: i, th: th });
      [[1, ' \u2191'], [-1, ' \u2193']].forEach(function (d) { var o = document.createElement('option'); o.value = i + ':' + d[0]; o.textContent = name + d[1]; by.appendChild(o); });
      if (rows.length > 1500 || type(i) !== 't') return;
      var count = {}, vals = [], ok = rows.every(function (r) { var l = label(r.cells[i]); if (l === null) return false; if (!count[l]) { count[l] = 0; vals.push(l); } count[l]++; return vals.length <= 8; });
      if (!ok || vals.length < 2 || vals.length === rows.length) return;
      var box = document.createElement('span'), sel = document.createElement('select'); box.className = 'colf'; box.innerHTML = FUNNEL; sel.setAttribute('aria-label', 'Filtrar por ' + name);
      sel.innerHTML = '<option value="">Todos</option>'; vals.sort(function (a, b) { return a.localeCompare(b, 'es'); }).forEach(function (v) { var o = document.createElement('option'); o.value = v; o.textContent = v + ' (' + count[v] + ')'; sel.appendChild(o); });
      sel.addEventListener('change', function () { if (sel.value) only[i] = sel.value; else delete only[i]; show(); paint(); });
      box.appendChild(sel); th.appendChild(box); picks.push({ i: i, sel: sel, box: box, name: name });
    });
    if (!cols.length) return;
    by.addEventListener('change', function () { var v = by.value.split(':'); if (by.value) sortBy(Number(v[0]), Number(v[1])); else { state.col = -1; order(); paint(); } });
    reset.addEventListener('click', function () {
      state.col = -1; only = {};
      if (find) { find.value = ''; find.dispatchEvent(new Event('input', { bubbles: true })); }
      sels.forEach(function (x) { if (x.value) { x.value = ''; x.dispatchEvent(new Event('change', { bubbles: true })); } });
      order(); show(); paint();
    });
    if (table.classList.contains('rows')) tools.appendChild(by);
    if (bar) { bar.appendChild(reset); bar.addEventListener('input', paint); bar.addEventListener('change', paint); } else tools.appendChild(reset);
    table.parentNode.insertBefore(tools, table);
    paint();
  });
})();`;
    __name(sortHead, "sortHead");
    __name(readSort, "readSort");
    sortPick = /* @__PURE__ */ __name((sort, cols) => `<select name="orden" class="only-m" aria-label="Ordenar por"><option value="">Ordenar por\u2026</option>${cols.flatMap(([key, label]) => [[key, "\u2191"], [`-${key}`, "\u2193"]].map(([v, arrow]) => `<option value="${v}"${sort.key === key && sort.dir < 0 === v.startsWith("-") ? " selected" : ""}>${label} ${arrow}</option>`)).join("")}</select>`, "sortPick");
    VIEW_JS = `(function(){var d,box,title;
function shut(){if(d.open)d.close();box.replaceChildren()}
function build(){d=document.createElement('dialog');d.className='read wide';d.innerHTML='<header><b></b><button type="button" class="sec" data-x>Cerrar</button></header><div class="mail"></div>';document.body.appendChild(d);
box=d.querySelector('.mail');title=d.querySelector('b');
d.addEventListener('click',function(e){if(e.target===d||e.target.closest('[data-x]'))shut()});d.addEventListener('close',shut)}
document.addEventListener('click',function(e){var a=e.target.closest('a[data-view]');if(!a||e.ctrlKey||e.metaKey||e.shiftKey||e.button)return;e.preventDefault();if(!d)build();
delete document.documentElement.dataset.nav;
var f=document.createElement('iframe'),out=a.dataset.view;f.title=a.dataset.title||a.textContent.trim();
if(out){f.referrerPolicy='strict-origin-when-cross-origin';f.allow='autoplay; encrypted-media; picture-in-picture; fullscreen'}
f.allowFullscreen=true;f.src=out||a.getAttribute('href');box.replaceChildren(f);title.textContent=f.title;d.classList.toggle('dark',Boolean(out));d.showModal()})})();`;
    themeBtn = /* @__PURE__ */ __name((label) => `<button type="button" class="theme" data-theme-toggle aria-label="Cambiar entre tema claro y oscuro"><span class="moon">${icon("moon")}</span><span class="sun">${icon("sun")}</span>${label ? `<span>${label}</span>` : ""}</button>`, "themeBtn");
    __name(head, "head");
    VIEW = 'data-view target="_blank" rel="noopener"';
    btn = /* @__PURE__ */ __name((label, { href = "#", open = "", ic = "", sec = false, blank = false, view = false } = {}) => `<a class="btn${sec ? " sec" : ""}" href="${esc2(open ? `#${open}` : href)}"${open ? ` data-open="${esc2(open)}"` : ""}${view ? ` ${VIEW}${view === true ? "" : ` data-title="${esc2(view)}"`}` : blank ? ' target="_blank" rel="noopener"' : ""}>${ic ? icon(ic) : ""}${label}</a>`, "btn");
    kpis = /* @__PURE__ */ __name((list) => `<div class="grid">${list.filter(Boolean).map(([label, value, note, href]) => {
      const inner = `<div class="mut">${label}</div><div class="big">${value}</div>${note ? `<div class="mut">${note}</div>` : ""}`;
      return href ? `<a class="card" href="${esc2(href)}">${inner}</a>` : `<div class="card">${inner}</div>`;
    }).join("")}</div>`, "kpis");
    __name(page, "page");
  }
});

// api/_lib/mail.js
import tls from "node:tls";
import nodemailer from "nodemailer";
function cloudflareSocket({ host, port }, done) {
  let settled = false;
  const finish2 = /* @__PURE__ */ __name((err) => {
    if (settled) return;
    settled = true;
    clearTimeout(timer);
    if (err) {
      socket.destroy();
      done(err);
    } else done(null, { connection: socket, secured: true });
  }, "finish");
  const socket = tls.connect({ host, port, servername: host });
  const timer = setTimeout(() => finish2(new Error("El servidor de correo no responde")), 1e4);
  socket.once("secureConnect", () => finish2());
  socket.on("error", finish2);
}
function getTransport() {
  if (!transport) {
    const port = Number(process.env.SMTP_PORT) || 465;
    transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST || "smtp.ionos.es",
      port,
      secure: port === 465,
      requireTLS: port !== 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
      pool: true,
      maxConnections: 1,
      connectionTimeout: 1e4,
      greetingTimeout: 1e4,
      socketTimeout: 2e4,
      ...ON_CLOUDFLARE && port === 465 ? { getSocket: cloudflareSocket } : {}
    });
  }
  return transport;
}
async function sendMail(message) {
  if (!mailConfigured()) throw new Error("El correo no est\xE1 configurado (SMTP_USER / SMTP_PASS)");
  const full = { from: mailFrom(), ...message };
  return override ? override(full) : getTransport().sendMail(full);
}
var transport, override, mailConfigured, mailFrom, ON_CLOUDFLARE;
var init_mail = __esm({
  "api/_lib/mail.js"() {
    mailConfigured = /* @__PURE__ */ __name(() => Boolean(override || process.env.SMTP_USER && process.env.SMTP_PASS), "mailConfigured");
    mailFrom = /* @__PURE__ */ __name(() => ({ name: process.env.SMTP_FROM_NAME || "Capa Cero 3D", address: process.env.SMTP_USER || "pruebas@example.com" }), "mailFrom");
    ON_CLOUDFLARE = globalThis.navigator?.userAgent === "Cloudflare-Workers";
    __name(cloudflareSocket, "cloudflareSocket");
    __name(getTransport, "getTransport");
    __name(sendMail, "sendMail");
  }
});

// api/_lib/newsletter/core.js
function cleanEmail(value) {
  const email = String(value || "").trim().toLowerCase();
  return email.length <= 200 && EMAIL.test(email) ? email : null;
}
function readUnsubToken(token) {
  const m = /^(\d{1,18})\.([\w-]{20,})$/.exec(String(token || ""));
  return m && safeEqual(m[2], hmac(m[1], "newsletter-unsub")) ? m[1] : null;
}
function viewCopy(html3) {
  return String(html3 || "").replace(/<img\b[^>]*\/newsletter\/a\?d=[^>]*>/g, "").replace(/(https:\/\/[^"'\s<>?]+)\/newsletter\/c\?d=\d+\.[\w-]+(&amp;|&)u=([^"'\s<>&]+)/g, (all, base, amp, u) => {
    try {
      return clickUrl(TEST_ID, decodeURIComponent(u), base).replace("&u=", `${amp}u=`);
    } catch {
      return `${base}/`;
    }
  }).replace(/\/newsletter\/baja\?t=\d+\.[\w-]+/g, `/newsletter/baja?t=${unsubToken(TEST_ID)}`);
}
function readTrack(token, url = "") {
  const m = /^(\d{1,18})\.([\w-]{20,})$/.exec(String(token || ""));
  return m && safeEqual(m[2], trackSig(m[1], url)) ? m[1] : null;
}
function firstName(value) {
  const w = String(value || "").trim().split(/\s+/)[0] || "";
  if (!/^\p{L}[\p{L}'’-]{1,29}$/u.test(w)) return "";
  return w.charAt(0).toLocaleUpperCase("es") + w.slice(1).toLocaleLowerCase("es");
}
function fillName(text2, name) {
  const n = firstName(name);
  return n ? String(text2).replaceAll("{nombre}", n) : String(text2).replace(/,?\s*\{nombre\}/g, "");
}
function inline(text2) {
  let out = "", last = 0;
  const plain = /* @__PURE__ */ __name((s) => esc3(s).replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>"), "plain");
  for (const m of text2.matchAll(LINK)) {
    out += plain(text2.slice(last, m.index)) + `<a href="${esc3(absolute(m[2]))}" style="color:#0b6fb8">${plain(m[1])}</a>`;
    last = m.index + m[0].length;
  }
  return out + plain(text2.slice(last));
}
function bodyToHtml(body2, { members = "" } = {}) {
  return String(body2 || "").replace(/\r\n?/g, "\n").split(/\n{2,}/).map((b) => b.trim()).filter(Boolean).map((block) => {
    const lines = block.split("\n");
    const cta = BUTTON.exec(block), img = IMAGE.exec(block);
    if (block === "{miembros}") return members;
    if (RULE.test(block)) return '<hr style="border:0;border-top:1px solid #e5e7eb;margin:26px 0">';
    if (img) return `<p style="margin:0 0 20px"><img src="${esc3(absolute(img[2]))}" width="548" alt="${esc3(img[1])}" style="display:block;width:100%;max-width:548px;height:auto;border:0;border-radius:10px"></p>`;
    if (cta) return `<p style="margin:0 0 20px">${button(absolute(cta[2]), cta[1])}</p>`;
    if (lines.length === 1 && /^##\s+/.test(block)) return `<h2 style="font-size:19px;line-height:1.35;margin:26px 0 10px;color:#111827">${inline(block.replace(/^##\s+/, ""))}</h2>`;
    if (lines.every((l) => /^[-*]\s+/.test(l))) return `<ul style="margin:0 0 16px;padding-left:22px">${lines.map((l) => `<li style="margin:0 0 6px">${inline(l.replace(/^[-*]\s+/, ""))}</li>`).join("")}</ul>`;
    return `<p style="margin:0 0 16px">${lines.map(inline).join("<br>")}</p>`;
  }).filter(Boolean).join("\n");
}
function layout({ preheader = "", hero = "", content, footer }) {
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;background:#eef1f6;font-family:Arial,Helvetica,sans-serif;color:#1f2937">
<div style="display:none;max-height:0;overflow:hidden">${esc3(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:12px;overflow:hidden">
<tr><td style="background:#0a0b10;padding:18px 26px"><a href="${MAIL_BASE}/" style="color:#ffffff;text-decoration:none;font-weight:700;font-size:17px"><img src="${MAIL_BASE}/logo-emblem.png" width="36" height="36" alt="" style="vertical-align:middle;border:0;margin-right:10px">Capa Cero 3D</a></td></tr>
${hero && `<tr><td style="padding:0">${hero}</td></tr>`}
<tr><td style="padding:28px 26px;font-size:16px;line-height:1.6">${content}</td></tr>
<tr><td style="padding:18px 26px;border-top:1px solid #e5e7eb;font-size:12px;line-height:1.6;color:#6b7280">${footer}</td></tr>
</table></td></tr></table></body></html>`;
}
function campaignEmail(campaign, video, unsubscribe2, { name = "", delivery = null, members = false } = {}) {
  const greeting = String(campaign.image || "").startsWith("/email/fiestas-");
  const guide2 = String(campaign.image || "").startsWith("/email/guia-");
  const placed = MEMBERS_MARK.test(campaign.body);
  const mention = placed || members && video?.youtube_id !== MEMBERS_VIDEO.youtube_id && !campaign.body.includes(MEMBERS_VIDEO.youtube_id) && !campaign.body.includes(JOIN_URL) ? greeting || guide2 ? MEMBERS_BOX.at(-1) : membersBox(campaign.subject) : null;
  const membersUrl = youtubeUrl(MEMBERS_VIDEO.youtube_id);
  const fill = /* @__PURE__ */ __name((t) => fillName(t, name), "fill");
  const url = video && youtubeUrl(video.youtube_id);
  const ad = "Publicidad: este v\xEDdeo incluye una colaboraci\xF3n pagada.";
  const card = video ? `<div style="margin:22px 0 24px"><a href="${esc3(url)}"><img src="https://i.ytimg.com/vi/${esc3(video.youtube_id)}/hqdefault.jpg" width="548" alt="${esc3(video.title)}" style="width:100%;max-width:548px;height:auto;border:0;border-radius:10px;display:block"></a>
<p style="font-weight:700;margin:14px 0">${esc3(video.title)}</p>${button(url, "Ver el v\xEDdeo en YouTube")}${video.sponsored ? `<p style="margin:12px 0 0;font-size:13px;color:#6b7280">${ad}</p>` : ""}</div>` : "";
  const cardText = video ? `${video.title}
${url}${video.sponsored ? `
${ad}` : ""}` : "";
  const [before, ...rest] = fill(campaign.body).replace(/\r\n?/g, "\n").split(/^\s*\{video\}\s*$/m);
  const after = rest.join("\n\n");
  const box2 = /* @__PURE__ */ __name((margin) => mention ? `<div style="margin:${margin};padding:22px;background:#0a1730;border-radius:10px;color:#dbe7ff"><p style="margin:0 0 8px;font-size:19px;font-weight:700;color:#ffffff">${esc3(mention[0])}</p><p style="margin:0 0 16px">${esc3(mention[1])}</p><a href="${esc3(JOIN_URL)}" style="display:inline-block;background:#38bdf8;color:#06202f;font-weight:700;text-decoration:none;padding:12px 22px;border-radius:8px">Hazte miembro</a></div>` : "", "box");
  const boxText = mention ? `${mention[0]}
${mention[1]}
Hazte miembro: ${JOIN_URL}` : "";
  const inBody = { members: box2("8px 0 24px") }, inText = { members: boxText };
  let content = bodyToHtml(before, inBody) + card + bodyToHtml(after, inBody) + (placed ? "" : box2("28px 0 0"));
  const picture = campaign.image ? `<img src="${esc3(campaign.image.startsWith("/") ? MAIL_BASE + campaign.image : campaign.image)}" width="600" alt="${greeting ? esc3(oneLine(fill(campaign.subject), 200)) : guide2 ? "Gu\xEDa \xAB\xBFPor qu\xE9 ha fallado?\xBB" : "Qu\xE9 tienes si te haces miembro"}" style="display:block;width:100%;max-width:600px;height:auto;border:0">` : "";
  let hero = picture && !greeting ? `<a href="${esc3(guide2 ? guideLink() : membersUrl)}">${picture}</a>` : picture;
  if (delivery) {
    const unesc = /* @__PURE__ */ __name((u) => u.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&"), "unesc");
    const tracked = /* @__PURE__ */ __name((html3) => html3.replace(/href="(https:[^"]+)"/g, (_, u) => `href="${esc3(clickUrl(delivery, unesc(u)))}"`), "tracked");
    content = tracked(content);
    hero = tracked(hero);
    content += `<img src="${esc3(openUrl(delivery))}" width="1" height="1" alt="" style="display:block;width:1px;height:1px;border:0">`;
  }
  const why = `Emails de Capa Cero 3D (capacero3d.com). Los recibes porque te apuntaste. ${NO_REPLY}`;
  return {
    subject: oneLine(fill(campaign.subject), 200),
    html: layout({
      preheader: fill(campaign.preheader),
      hero,
      content,
      footer: `${why}<br><a href="${esc3(unsubscribe2)}" style="color:#6b7280">Darme de baja</a> \xB7 <a href="${PRIVACY}" style="color:#6b7280">Privacidad</a>`
    }),
    text: `${[bodyToText(before, inText), cardText, bodyToText(after, inText), !placed && boxText].filter(Boolean).join("\n\n")}

--
${why}
Darme de baja: ${unsubscribe2}`
  };
}
function confirmEmail(url, { course, guide: guide2 } = {}) {
  if (guide2) return {
    subject: "Confirma tu email y te mando la gu\xEDa",
    html: layout({
      preheader: "Falta un toque para recibirla.",
      content: `<p style="margin:0 0 16px">\xA1Hola!</p><p style="margin:0 0 20px">Has pedido la gu\xEDa con los 10 fallos m\xE1s t\xEDpicos de la impresi\xF3n 3D. Confirma que este correo es tuyo y te la env\xEDo:</p><p style="margin:0 0 20px">${button(url, "Confirmar y recibir la gu\xEDa")}</p><p style="margin:0 0 16px">Con ella tambi\xE9n recibir\xE1s mis trucos por email. Te das de baja cuando quieras.</p><p style="margin:0;color:#6b7280;font-size:14px">El enlace vale 7 d\xEDas.</p>`,
      footer: `Si no has sido t\xFA, ignora este mensaje: no te enviaremos nada m\xE1s. ${NO_REPLY}`
    }),
    text: `Has pedido la gu\xEDa con los 10 fallos m\xE1s t\xEDpicos de la impresi\xF3n 3D. Confirma que este correo es tuyo y te la env\xEDo:
${url}

Con ella tambi\xE9n recibir\xE1s mis trucos por email. Te das de baja cuando quieras.

El enlace vale 7 d\xEDas. Si no has sido t\xFA, ignora este mensaje: no te enviaremos nada m\xE1s. ${NO_REPLY}`
  };
  const what = course ? "las novedades de Capa Cero 3D y el aviso del curso" : "las novedades de Capa Cero 3D";
  return {
    subject: "Confirma tu suscripci\xF3n a Capa Cero 3D",
    html: layout({
      preheader: "Falta un paso para terminar tu suscripci\xF3n.",
      content: `<p style="margin:0 0 16px">\xA1Hola!</p><p style="margin:0 0 20px">Has pedido recibir ${what}. Confirma que este correo es tuyo:</p><p style="margin:0 0 20px">${button(url, "Confirmar suscripci\xF3n")}</p><p style="margin:0;color:#6b7280;font-size:14px">El enlace vale 7 d\xEDas.</p>`,
      footer: `Si no has sido t\xFA, ignora este mensaje: no te enviaremos nada m\xE1s. ${NO_REPLY}`
    }),
    text: `Has pedido recibir ${what}. Confirma que este correo es tuyo:
${url}

El enlace vale 7 d\xEDas. Si no has sido t\xFA, ignora este mensaje: no te enviaremos nada m\xE1s. ${NO_REPLY}`
  };
}
var MAIL_BASE, INTERESTS, GUIDE_URL, GUIDE_FILE, guideKey, guideKeyOk, guideLink, esc3, EMAIL, looksMistyped, oneLine, unsubToken, UNSUB_REASONS, unsubUrl, CAN_RECEIVE, ADMIN_TRACKING, COURSE_TRACKING, TEST_ID, trackSig, openUrl, clickUrl, LINK, BUTTON, IMAGE, RULE, MEMBERS_MARK, absolute, bodyToText, button, NO_REPLY, PRIVACY, youtubeUrl, MEMBERS_VIDEO, MEMBERS_BOX, membersBox;
var init_core2 = __esm({
  "api/_lib/newsletter/core.js"() {
    init_emailCheck();
    init_core();
    init_adminSecurity();
    MAIL_BASE = "https://capacero3d.aalcaide45cy.workers.dev";
    INTERESTS = ["curso"];
    GUIDE_URL = `${MAIL_BASE}/newsletter/guia`;
    GUIDE_FILE = "/guia/por-que-ha-fallado.pdf";
    guideKey = /* @__PURE__ */ __name(() => hmac("guia", "newsletter-guia"), "guideKey");
    guideKeyOk = /* @__PURE__ */ __name((key) => safeEqual(String(key || ""), guideKey()), "guideKeyOk");
    guideLink = /* @__PURE__ */ __name(() => `${GUIDE_URL}?k=${guideKey()}`, "guideLink");
    esc3 = /* @__PURE__ */ __name((s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]), "esc");
    EMAIL = /^[^\s@<>"(),;:\\[\]]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/i;
    __name(cleanEmail, "cleanEmail");
    looksMistyped = /* @__PURE__ */ __name((email) => Boolean(checkEmail(email)?.sure), "looksMistyped");
    oneLine = /* @__PURE__ */ __name((s, max) => String(s ?? "").replace(/[\r\n\t]+/g, " ").trim().slice(0, max), "oneLine");
    unsubToken = /* @__PURE__ */ __name((id) => `${id}.${hmac(String(id), "newsletter-unsub")}`, "unsubToken");
    __name(readUnsubToken, "readUnsubToken");
    UNSUB_REASONS = {
      muchos: "Recibo demasiados emails",
      esperaba: "No es lo que esperaba",
      interes: "Ya no me interesa la impresi\xF3n 3D",
      recuerdo: "No recuerdo haberme apuntado",
      otro: "Otro motivo"
    };
    unsubUrl = /* @__PURE__ */ __name((id, base = MAIL_BASE) => `${base}/newsletter/baja?t=${unsubToken(id)}`, "unsubUrl");
    CAN_RECEIVE = `s.status = 'active' AND s.consent_marketing AND s.receives`;
    ADMIN_TRACKING = "Medido por decisi\xF3n del administrador, sin aceptaci\xF3n de la persona";
    COURSE_TRACKING = "Acept\xF3 al apuntarse al curso, seg\xFAn Alfonso";
    TEST_ID = "0";
    trackSig = /* @__PURE__ */ __name((id, url) => hmac(`${id}|${url}`, "newsletter-track"), "trackSig");
    openUrl = /* @__PURE__ */ __name((id, base = MAIL_BASE) => `${base}/newsletter/a?d=${id}.${trackSig(id, "")}`, "openUrl");
    clickUrl = /* @__PURE__ */ __name((id, url, base = MAIL_BASE) => `${base}/newsletter/c?d=${id}.${trackSig(id, url)}&u=${encodeURIComponent(url)}`, "clickUrl");
    __name(viewCopy, "viewCopy");
    __name(readTrack, "readTrack");
    __name(firstName, "firstName");
    __name(fillName, "fillName");
    LINK = /\[([^\]\n]+)\]\((https:\/\/[^\s)]+|\/[^\s)]*)\)/g;
    BUTTON = /^\[\[([^\]\n]+)\]\]\((https:\/\/[^\s)]+|\/[^\s)]*)\)$/;
    IMAGE = /^!\[([^\]\n]*)\]\((https:\/\/[^\s)]+|\/[^\s)]*)\)$/;
    RULE = /^-{3,}$/;
    MEMBERS_MARK = /^[ \t]*\{miembros\}[ \t]*$/m;
    absolute = /* @__PURE__ */ __name((url) => {
      const u = url.startsWith("/") ? MAIL_BASE + url : url;
      return u === GUIDE_URL ? guideLink() : u;
    }, "absolute");
    __name(inline, "inline");
    __name(bodyToHtml, "bodyToHtml");
    bodyToText = /* @__PURE__ */ __name((body2, { members = "" } = {}) => String(body2 || "").replace(/\r\n?/g, "\n").replace(/^!\[[^\]\n]*\]\([^\s)]+\)[ \t]*$/gm, "").replace(/^-{3,}[ \t]*$/gm, "").replace(new RegExp(MEMBERS_MARK.source, "gm"), () => members).replace(/\n{3,}/g, "\n\n").replace(/\[\[([^\]\n]+)\]\]/g, "[$1]").replace(LINK, (_, t, u) => `${t} (${absolute(u)})`).replace(/\*\*([^*\n]+)\*\*/g, "$1").replace(/^##\s+/gm, "").trim(), "bodyToText");
    button = /* @__PURE__ */ __name((url, label) => `<a href="${esc3(url)}" style="display:inline-block;background:#0b6fb8;color:#ffffff;font-weight:700;text-decoration:none;padding:12px 22px;border-radius:8px">${esc3(label)}</a>`, "button");
    __name(layout, "layout");
    NO_REPLY = "Este buz\xF3n no se atiende: por favor, no respondas a este email.";
    PRIVACY = `${MAIL_BASE}/politica-privacidad#newsletter`;
    youtubeUrl = /* @__PURE__ */ __name((id) => `https://www.youtube.com/watch?v=${id}`, "youtubeUrl");
    MEMBERS_VIDEO = { youtube_id: "skuAHe8m0oQ", title: "Qu\xE9 tienes si te haces miembro del canal", sponsored: false };
    MEMBERS_BOX = [
      ["\xBFSe te resiste una pieza?", "Los miembros Taller Pro me ense\xF1an la foto en el Discord privado y vemos por d\xF3nde empezar."],
      ["El v\xEDdeo es para todos. El taller, para ti", "Si te haces miembro Taller Pro, miramos tu pieza, con tu impresora y tu material."],
      ["\xBFLo pruebas y no te sale?", "En el Discord de los miembros Taller Pro me lo cuentas y lo resolvemos paso a paso."],
      ["\xDAnete al taller", "Discord privado y ayuda con tus fallos, paso a paso. Est\xE1 en los niveles Taller Pro."]
    ];
    membersBox = /* @__PURE__ */ __name((subject) => MEMBERS_BOX[[...String(subject)].reduce((n, c) => n + c.codePointAt(0), 0) % MEMBERS_BOX.length], "membersBox");
    __name(campaignEmail, "campaignEmail");
    __name(confirmEmail, "confirmEmail");
  }
});

// api/_lib/newsletter/bounces.js
import tls2 from "node:tls";
function classifyBounce(code, text2) {
  const t = `${code || ""} ${text2 || ""}`, enhanced = /\b[45]\.(\d)\.\d+\b/.exec(t)?.[1];
  if (enhanced === "7") return "spam";
  if (enhanced === "1" || /user unknown|unknown user|no such user|does not exist|user not found|invalid recipient/i.test(t)) return "direccion";
  if (/\b[45]\.2\.2\b|quota|mailbox (is )?full/i.test(t)) return "lleno";
  if (/spam|junk|unsolicited|blacklist|blocklist|blocked|reputation/i.test(t)) return "spam";
  return "otro";
}
function parseBounce(raw) {
  const text2 = String(raw).replace(/\r\n/g, "\n").replace(/\n[ \t]+/g, " ");
  const field = /* @__PURE__ */ __name((name) => new RegExp(`^${name}:\\s*(.+)$`, "im").exec(text2)?.[1].trim(), "field");
  const exim = /^([^\s,]+@[^\s,]+)/.exec(field("X-Failed-Recipients") || "")?.[1].toLowerCase();
  if (exim && !field("Final-Recipient")) {
    const reason2 = /\b(5\d\d[ -].+)$/m.exec(text2)?.[1].trim() || "";
    return { email: exim, kind: classifyBounce("", reason2), reason: reason2.slice(0, 300) };
  }
  const email = /^(?:rfc822\s*;)?\s*<?([^\s<>;]+@[^\s<>;]+?)>?$/i.exec(field("Final-Recipient") || field("Original-Recipient") || "")?.[1].toLowerCase();
  const status = field("Status") || "";
  if (!email || !/failed/i.test(field("Action") || "") || !/^5\./.test(status)) return null;
  const reason = (field("Diagnostic-Code") || "").replace(/^smtp;\s*/i, "");
  return { email, kind: classifyBounce(status, reason), reason: `${status} ${reason}`.trim().slice(0, 300) };
}
function connect({ host, port }) {
  const socket = tls2.connect({ host, port, servername: host });
  socket.setEncoding("latin1");
  let buffer = "", waiting = null, failure = null, n = 0;
  const fail = /* @__PURE__ */ __name((err) => {
    failure ||= err;
    waiting?.reject(failure);
    waiting = null;
  }, "fail");
  const check = /* @__PURE__ */ __name(() => {
    if (!waiting) return;
    const out = waiting.match(buffer);
    if (out === null) return;
    buffer = buffer.slice(out.length);
    const { resolve } = waiting;
    waiting = null;
    resolve(out);
  }, "check");
  socket.on("data", (d) => {
    buffer += d;
    check();
  });
  socket.on("error", fail);
  socket.on("close", () => fail(new Error("El buz\xF3n ha cerrado la conexi\xF3n")));
  const timer = setTimeout(() => {
    fail(new Error("El buz\xF3n no responde"));
    socket.destroy();
  }, 12e3);
  const wait = /* @__PURE__ */ __name((match) => new Promise((resolve, reject) => {
    if (failure) return reject(failure);
    waiting = { match, resolve, reject };
    check();
  }), "wait");
  const line = /* @__PURE__ */ __name((b) => {
    const i = b.indexOf("\r\n");
    return i < 0 ? null : b.slice(0, i + 2);
  }, "line");
  const until = /* @__PURE__ */ __name((tag) => (b) => {
    for (let pos = 0; ; ) {
      const end = b.indexOf("\r\n", pos);
      if (end < 0) return null;
      const current = b.slice(pos, end), literal = /\{(\d+)\}$/.exec(current);
      if (current.startsWith(`${tag} `)) return b.slice(0, end + 2);
      pos = end + 2 + (literal ? Number(literal[1]) : 0);
      if (pos > b.length) return null;
    }
  }, "until");
  const finish2 = /* @__PURE__ */ __name(async (tag) => {
    const out = await wait(until(tag));
    const last = out.slice(out.lastIndexOf(`${tag} `));
    if (!last.startsWith(`${tag} OK`)) throw new Error(`El buz\xF3n ha rechazado la petici\xF3n: ${last.slice(tag.length + 1).trim().slice(0, 120)}`);
    return out;
  }, "finish");
  return {
    greeting: /* @__PURE__ */ __name(() => wait(line), "greeting"),
    async command(text2) {
      const tag = `a${++n}`;
      socket.write(`${tag} ${text2}\r
`);
      return finish2(tag);
    },
    async login(user, pass) {
      const tag = `a${++n}`;
      socket.write(`${tag} AUTHENTICATE PLAIN\r
`);
      if (!(await wait(line)).startsWith("+")) throw new Error("El buz\xF3n no admite el acceso");
      socket.write(`${Buffer.from(`\0${user}\0${pass}`).toString("base64")}\r
`);
      return finish2(tag);
    },
    close() {
      clearTimeout(timer);
      socket.destroy();
    }
  };
}
async function readMailbox(state) {
  const host = process.env.IMAP_HOST || (process.env.SMTP_HOST || "smtp.ionos.es").replace(/^smtp\./, "imap.");
  const box2 = connect({ host, port: Number(process.env.IMAP_PORT) || 993 });
  try {
    await box2.greeting();
    await box2.login(process.env.SMTP_USER, process.env.SMTP_PASS);
    const validity = /UIDVALIDITY (\d+)/i.exec(await box2.command("EXAMINE INBOX"))?.[1] || "";
    let uid = state.validity === validity ? Number(state.uid) || 0 : 0;
    const found = /^\* SEARCH([ \d]*)/im.exec(await box2.command(`UID SEARCH UID ${uid + 1}:* OR FROM "mailer-daemon" FROM "postmaster"`))?.[1] || "";
    const uids = found.trim().split(/\s+/).map(Number).filter((u) => u > uid).sort((a, b) => a - b).slice(0, MAX_PER_RUN);
    const mails = [];
    for (const u of uids) {
      mails.push(await box2.command(`UID FETCH ${u} BODY.PEEK[]<0.${MAX_BYTES}>`));
      uid = u;
    }
    return { mails, validity, uid };
  } finally {
    box2.close();
  }
}
async function collectBounces(pool2, { force = false } = {}) {
  if (!process.env.SMTP_USER || !process.env.SMTP_PASS) return { skipped: "sin buz\xF3n" };
  if (!force && !(await pool2.query(`SELECT 1 FROM email_deliveries WHERE attempted_at > now() - interval '7 days' LIMIT 1`)).rows.length) return { skipped: "sin env\xEDos" };
  const state = await bounceState(pool2);
  const save = /* @__PURE__ */ __name((value) => pool2.query(`INSERT INTO settings (key, value, updated_at) VALUES ($1, $2, now()) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`, [KEY, JSON.stringify(value)]), "save");
  let read;
  try {
    read = await reader(state);
  } catch (err) {
    await save({ ...state, error: String(err.message || err).slice(0, 200), error_at: (/* @__PURE__ */ new Date()).toISOString() });
    throw err;
  }
  let bounced = 0, unknown = 0;
  for (const raw of read.mails) {
    const b = parseBounce(raw);
    if (!b) {
      unknown++;
      continue;
    }
    const { rows } = await pool2.query(
      `UPDATE email_deliveries SET status = 'failed', bounce = $2, error = $3 WHERE id = (
         SELECT d.id FROM email_deliveries d JOIN subscribers s ON s.id = d.subscriber_id
         WHERE lower(s.email) = $1 AND d.status = 'sent' AND d.attempted_at > now() - interval '7 days' ORDER BY d.attempted_at DESC LIMIT 1) RETURNING subscriber_id`,
      [b.email, b.kind, b.reason]
    );
    if (!rows.length) continue;
    bounced++;
    await retireIfDead(pool2, rows[0].subscriber_id);
  }
  await save({ validity: read.validity, uid: read.uid, unknown: (Number(state.unknown) || 0) + unknown, at: (/* @__PURE__ */ new Date()).toISOString() });
  return { read: read.mails.length, bounced, unknown };
}
var KEY, MAX_PER_RUN, MAX_BYTES, BOUNCES, reader, bounceState, retireIfDead, REJECTED;
var init_bounces = __esm({
  "api/_lib/newsletter/bounces.js"() {
    KEY = "newsletter_bounces";
    MAX_PER_RUN = 40;
    MAX_BYTES = 4e4;
    BOUNCES = { spam: "Rechazado por spam o seguridad", direccion: "La direcci\xF3n no existe", lleno: "Buz\xF3n lleno", otro: "Otro rechazo" };
    __name(classifyBounce, "classifyBounce");
    __name(parseBounce, "parseBounce");
    __name(connect, "connect");
    __name(readMailbox, "readMailbox");
    reader = readMailbox;
    bounceState = /* @__PURE__ */ __name(async (pool2) => (await pool2.query("SELECT value FROM settings WHERE key = $1", [KEY])).rows[0]?.value || {}, "bounceState");
    __name(collectBounces, "collectBounces");
    retireIfDead = /* @__PURE__ */ __name((pool2, id) => pool2.query(
      `WITH last AS (SELECT status = 'failed' AND bounce IN ('direccion','lleno','otro') AS bad, bounce, row_number() OVER (ORDER BY attempted_at DESC) AS n
     FROM email_deliveries WHERE subscriber_id = $1 AND status IN ('sent','failed'))
   UPDATE subscribers SET status = 'bounced' WHERE id = $1 AND status = 'active' AND EXISTS (SELECT 1 FROM last WHERE n = 1 AND bad)
     AND (EXISTS (SELECT 1 FROM last WHERE n = 1 AND bounce <> 'otro') OR EXISTS (SELECT 1 FROM last WHERE n = 2 AND bad)
       OR (SELECT count(DISTINCT subscriber_id) FROM email_deliveries WHERE status = 'failed' AND bounce = 'otro' AND attempted_at > now() - interval '1 day') < 3)`,
      [id]
    ), "retireIfDead");
    REJECTED = /* @__PURE__ */ __name((email) => `EXISTS (SELECT 1 FROM newsletter_rechazadas x WHERE x.email_hash = encode(sha256(convert_to(lower(${email}), 'UTF8')), 'hex'))`, "REJECTED");
  }
});

// api/_lib/newsletter/config.js
async function getConfig(pool2) {
  const { rows } = await pool2.query("SELECT value FROM settings WHERE key = $1", [KEY2]);
  return { ...DEFAULTS, ...rows[0]?.value || {} };
}
async function saveConfig(pool2, patch) {
  const next = { ...await getConfig(pool2), ...patch };
  await pool2.query(`INSERT INTO settings (key, value, updated_at) VALUES ($1, $2, now()) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`, [KEY2, JSON.stringify(next)]);
  return next;
}
var KEY2, DEFAULTS;
var init_config = __esm({
  "api/_lib/newsletter/config.js"() {
    KEY2 = "newsletter_auto";
    DEFAULTS = { on: false, since: null, every: 3, time: "18:30", max: 3, replace: true, track: true, members: true, days: [1, 2, 3, 4, 5, 6, 7], pauses: [], v1: true, v2: true, v2days: 1, videoAny: true };
    __name(getConfig, "getConfig");
    __name(saveConfig, "saveConfig");
  }
});

// api/_lib/newsletter/schedule.js
async function loadPlan(pool2, cfg, day2) {
  const [{ rows }, { rows: [last] }, { rows: sent }, { rows: yearly }] = await Promise.all([
    pool2.query(`SELECT to_char(p.day, 'YYYY-MM-DD') AS day, p.template_id, t.subject, t.topic, t.approved FROM email_plan p LEFT JOIN email_templates t ON t.id = p.template_id
                WHERE p.day > $1::date - 60 AND (p.template_id IS NULL OR (p.day >= $1::date AND NOT t.discarded)) ORDER BY p.day`, [day2]),
    pool2.query(`SELECT to_char(max(auto_day), 'YYYY-MM-DD') AS day FROM email_campaigns WHERE auto_day IS NOT NULL AND ($1 OR kind = 'cola')`, [cfg.replace]),
    // Los enviados solo a personas elegidas (pruebas) no cuentan para el tope.
    pool2.query(`SELECT to_char(d, 'YYYY-MM-DD') AS day FROM (SELECT coalesce(auto_day, (started_at AT TIME ZONE 'Europe/Madrid')::date) d FROM email_campaigns WHERE status <> 'draft' AND audience <> 'sel') x WHERE d > $1::date - 7`, [day2]),
    pool2.query(`SELECT id, yearly, subject, topic, approved FROM email_templates WHERE yearly IS NOT NULL AND approved AND NOT discarded`)
  ]);
  return {
    pins: new Map(rows.filter((r) => r.template_id).map((r) => [r.day, { id: r.template_id, subject: r.subject, topic: r.topic, approved: r.approved }])),
    skips: new Set(rows.filter((r) => !r.template_id).map((r) => r.day)),
    greetings: new Map(yearly.map(({ yearly: md, ...t }) => [md, { ...t, yearly: md }])),
    last: last.day,
    sent: sent.map((r) => r.day)
  };
}
function queueBlock(cfg, plan, day2) {
  if (sentInWeek(plan, day2) >= cfg.max) return "tope semanal";
  if (plan.skips.has(day2)) return "quitado a mano";
  if (!cfg.days.includes(weekday(day2))) return "d\xEDa de la semana";
  const last = [plan.last, ...plan.skips].filter((d) => d && d < day2).sort().at(-1);
  if (last && daysBetween(last, day2) < cfg.every) return "ritmo";
  if ([...plan.pins.keys()].some((p) => p > day2 && daysBetween(day2, p) < cfg.every)) return "hay uno fijado cerca";
  for (let i = 1; i < cfg.every; i++) if (greetingOn(plan, addDays(day2, i))) return "hay uno fijado cerca";
  return null;
}
function project(cfg, plan, queue, from, to) {
  const state = { ...plan, sent: [...plan.sent] }, left = [...queue], out = [];
  for (let day2 = from; day2 <= to; day2 = addDays(day2, 1)) {
    const greeting = greetingOn(state, day2);
    if (!greeting && isPaused(cfg, day2)) continue;
    const pin = !greeting && state.pins.get(day2), t = greeting ? { ...greeting, subject: fillYear(greeting.subject, day2) } : pin || (left.length && !queueBlock(cfg, state, day2) ? left.shift() : null);
    if (!t) continue;
    out.push({ day: day2, t, pinned: Boolean(pin), greeting: Boolean(greeting) });
    state.last = day2;
    state.sent.push(day2);
  }
  return out;
}
async function queueList(pool2, { day: day2, all = false, people = false, limit = 5e3 }) {
  const { rows } = await pool2.query(
    `SELECT t.id, t.subject, t.topic, t.approved FROM email_templates t WHERE t.kind = 'cola' AND t.yearly IS NULL AND ($2 OR t.approved) AND ${SENDABLE}
       AND NOT EXISTS (SELECT 1 FROM email_campaigns c WHERE c.template_id = t.id AND c.kind = 'cola' AND (t.requeued_at IS NULL OR c.created_at > t.requeued_at))
       AND NOT EXISTS (SELECT 1 FROM email_plan p WHERE p.template_id = t.id AND p.day >= $3::date)
       AND (NOT $4 OR EXISTS (SELECT 1 FROM subscribers s WHERE ${reaches("t.audience", "$3::date")}))
     ORDER BY t.requeued_at NULLS FIRST, t.position LIMIT $5`,
    [MEMBERS_VIDEO.youtube_id, all, day2, people, limit]
  );
  return rows;
}
var addDays, daysBetween, weekday, isPaused, WELCOME_DAYS, reaches, fillYear, nextYearly, greetingOn, sentInWeek, SENDABLE;
var init_schedule = __esm({
  "api/_lib/newsletter/schedule.js"() {
    init_core2();
    addDays = /* @__PURE__ */ __name((day2, n) => new Date(Date.parse(`${day2}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10), "addDays");
    daysBetween = /* @__PURE__ */ __name((a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5), "daysBetween");
    weekday = /* @__PURE__ */ __name((day2) => (/* @__PURE__ */ new Date(`${day2}T12:00:00Z`)).getUTCDay() || 7, "weekday");
    isPaused = /* @__PURE__ */ __name((cfg, day2) => cfg.pauses.some((p) => p.from <= day2 && day2 <= p.to), "isPaused");
    WELCOME_DAYS = 2;
    reaches = /* @__PURE__ */ __name((audience, day2) => `${CAN_RECEIVE} AND (${audience} = 'all' OR ${audience} = ANY(s.interests) OR (${audience} = 'sin_guia' AND s.guide_at IS NULL))
  AND (${day2} IS NULL OR s.guide_at IS NULL OR (s.guide_at AT TIME ZONE 'Europe/Madrid')::date + ${WELCOME_DAYS} < ${day2})`, "reaches");
    fillYear = /* @__PURE__ */ __name((text2, day2) => String(text2).replace(/\{solo (\d{4})\}([\s\S]*?)\{\/solo\}/g, (_, y, t) => y === day2.slice(0, 4) ? t : "").replaceAll("{a\xF1o_nuevo}", Number(day2.slice(0, 4)) + 1).replaceAll("{a\xF1o}", day2.slice(0, 4)), "fillYear");
    nextYearly = /* @__PURE__ */ __name((md, today) => `${Number(today.slice(0, 4)) + (md < today.slice(5) ? 1 : 0)}-${md}`, "nextYearly");
    greetingOn = /* @__PURE__ */ __name((plan, day2) => plan.skips.has(day2) ? void 0 : plan.greetings?.get(day2.slice(5)), "greetingOn");
    __name(loadPlan, "loadPlan");
    sentInWeek = /* @__PURE__ */ __name((plan, day2) => plan.sent.filter((d) => d > addDays(day2, -7)).length, "sentInWeek");
    __name(queueBlock, "queueBlock");
    __name(project, "project");
    SENDABLE = `NOT t.discarded AND (t.youtube_id IS NULL OR t.youtube_id = $1 OR EXISTS (SELECT 1 FROM videos v WHERE v.youtube_id = t.youtube_id AND NOT v.hidden AND v.yt_public AND NOT v.is_scheduled))`;
    __name(queueList, "queueList");
  }
});

// api/_lib/newsletter/videoText.js
function points(lines) {
  const start = lines.findIndex((l) => /aprender[aá]s|ver[aá]s|veremos/i.test(l) && !BULLET.test(l) && lines.slice(lines.indexOf(l) + 1, lines.indexOf(l) + 4).some((n) => BULLET.test(n)));
  const out = [];
  if (start >= 0) {
    for (const l of lines.slice(start + 1)) {
      if (!l.trim()) {
        if (out.length) break;
        continue;
      }
      const m = BULLET.exec(l);
      if (!m) break;
      out.push(m[1]);
    }
  }
  const list = out.length >= 2 ? out : lines.map((l) => CHAPTER.exec(l)?.[1]).filter(Boolean).filter((t) => !/^(intro|presentaci|conclusi|despedida|resumen|cierre)/i.test(clean(t)));
  return list.map((t) => clean(t.split(/[💬👍📌🔗]/u)[0]).replace(/[.;:,]+$/, "")).filter((t) => t.length > 3 && t.length <= 160 && !JUNK.test(t)).slice(0, 5);
}
function summary(lines, title) {
  const t = new Set(words(title));
  const intro = [];
  for (const l of lines) {
    if (CHAPTER.test(l) || BULLET.test(l) || intro.length && HEADING.test(l) && l.trim().length < 60) break;
    if (l.trim()) intro.push(l);
  }
  const sentences = intro.filter((l) => !JUNK.test(l)).flatMap((l) => clean(l).match(/[^.!?]+[.!?]+(?=\s|$|[¿¡A-ZÁÉÍÓÚ])/g) || []).map((s) => s.trim());
  const good = sentences.filter((s) => {
    const w = words(s);
    return w.length >= 5 && w.filter((x) => t.has(x)).length / w.length < 0.7;
  });
  let out = "";
  for (const s of good.slice(0, 2)) if ((out + " " + s).length <= 320) out = `${out} ${s}`.trim();
  return out;
}
function videoFields({ title, description }) {
  const lines = String(description || "").replace(/\r\n?/g, "\n").split("\n");
  return { titulo: clean(title), resumen: summary(lines, title), puntos: points(lines).map((p) => `- ${p}`).join("\n") };
}
function fillVideo(text2, fields) {
  const out = [];
  for (const block of String(text2).replace(/\r\n?/g, "\n").split(/\n{2,}/)) {
    const keys = [...block.matchAll(/\{(titulo|resumen|puntos)\}/g)].map((m) => m[1]);
    if (keys.some((k) => !fields[k])) {
      if (/:\s*$/.test(out.at(-1) || "") && !/^hola/i.test(out.at(-1))) out.pop();
      continue;
    }
    out.push(block.replace(/\{(titulo|resumen|puntos)\}/g, (_, k) => fields[k]));
  }
  return out.join("\n\n");
}
var EMOJI, clean, words, BULLET, CHAPTER, HEADING, JUNK, isSponsored;
var init_videoText = __esm({
  "api/_lib/newsletter/videoText.js"() {
    EMOJI = /[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu;
    clean = /* @__PURE__ */ __name((s) => s.replace(EMOJI, "").replace(/[*_[\]{}]/g, "").replace(/\bvs\./gi, "vs").replace(/\s+/g, " ").trim(), "clean");
    words = /* @__PURE__ */ __name((s) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").match(/[a-z0-9]{3,}/g) || [], "words");
    BULLET = /^\s*(?:[•▸▪·*-]|✅|✔️?|☑️?|👉)\s*(.+)$/u;
    CHAPTER = /^\s*(?:\d+:)?\d{1,2}:\d{2}\s*[-–—:]?\s*(.+)$/;
    HEADING = /aprender[aá]s|ver[aá]s|veremos|cap[ií]tulos|colaboraci[oó]n|enlace|herramientas|s[ií]gueme|m[uú]sica/i;
    JUNK = /https?:|www\.|#\w|@\w|suscr[ií]b|\blike\b|comentarios|descuento|c[oó]digo/i;
    __name(points, "points");
    __name(summary, "summary");
    __name(videoFields, "videoFields");
    isSponsored = /* @__PURE__ */ __name((description) => /(colaboraci[oó]n|promoci[oó]n)\s+(remunerada|pagada)|patrocinad[oa]|v[ií]deo\s+(incluye|contiene)\s+(una\s+)?publicidad/i.test(description || ""), "isSponsored");
    __name(fillVideo, "fillVideo");
  }
});

// api/_lib/newsletter/campaigns.js
async function campaignVideo(pool2, youtubeId) {
  if (!youtubeId) return null;
  if (youtubeId === MEMBERS_VIDEO.youtube_id) return MEMBERS_VIDEO;
  const { rows } = await pool2.query("SELECT youtube_id, title, description FROM videos WHERE youtube_id = $1 AND NOT hidden AND yt_public AND NOT is_scheduled", [youtubeId]);
  return rows[0] ? { ...rows[0], sponsored: isSponsored(rows[0].description) } : null;
}
async function startCampaign(pool2, id) {
  const { rows } = await pool2.query(
    `WITH c AS (UPDATE email_campaigns SET status = 'sending', started_at = now(), last_error = NULL WHERE id = $1 AND status = 'draft'
                  AND EXISTS (SELECT 1 FROM subscribers s WHERE ${reaches("email_campaigns.audience", "email_campaigns.auto_day")})
                RETURNING id, audience, auto_day),
          d AS (INSERT INTO email_deliveries (campaign_id, subscriber_id) SELECT c.id, s.id FROM c JOIN subscribers s ON ${reaches("c.audience", "c.auto_day")} RETURNING 1)
     SELECT (SELECT count(*)::int FROM c) started, (SELECT count(*)::int FROM d) total`,
    [id]
  );
  return rows[0].started ? rows[0].total : null;
}
async function startSelected(pool2, m, ids) {
  const { rows: [r] } = await pool2.query(
    `WITH p AS (SELECT s.id FROM subscribers s WHERE s.id = ANY($1::bigint[]) AND ${CAN_RECEIVE}
                AND NOT EXISTS (SELECT 1 FROM email_deliveries d JOIN email_campaigns c ON c.id = d.campaign_id WHERE d.subscriber_id = s.id AND d.status IN ('pending','sending') AND c.status IN ('sending','paused') AND c.template_id = $7 AND c.audience = 'sel')),
          c AS (INSERT INTO email_campaigns (subject, preheader, body, youtube_id, image, template_id, audience, status, started_at)
                SELECT $2, $3, $4, $5, $6, $7, 'sel', 'sending', now() WHERE EXISTS (SELECT 1 FROM p) RETURNING id),
          d AS (INSERT INTO email_deliveries (campaign_id, subscriber_id) SELECT c.id, p.id FROM c, p RETURNING 1)
     SELECT (SELECT count(*)::int FROM d) total`,
    [ids, m.subject, m.preheader, m.body, m.youtube_id, m.image, m.template_id]
  );
  return r.total || null;
}
async function sendNext(pool2) {
  if (!mailConfigured()) return { wait: null, skipped: "sin SMTP" };
  await pool2.query(`UPDATE email_deliveries SET status = 'failed', error = 'Env\xEDo interrumpido' WHERE status = 'sending' AND attempted_at < now() - interval '10 minutes'`);
  await finish(pool2);
  const { rows: [c] } = await pool2.query(
    `SELECT * FROM email_campaigns c WHERE status = 'sending' AND EXISTS (SELECT 1 FROM email_deliveries WHERE campaign_id = c.id AND status = 'pending') ORDER BY kind = 'guia1' DESC, started_at, id LIMIT 1`
  );
  if (!c) return { wait: null };
  const { rows: [full] } = await pool2.query(
    `SELECT extract(epoch FROM attempted_at + interval '1 hour' - now())::float8 AS secs FROM email_deliveries WHERE attempted_at > now() - interval '1 hour' ORDER BY attempted_at DESC OFFSET $1 LIMIT 1`,
    [(c.kind === "guia1" ? PACE.guideHourly : PACE.hourly) - 1]
  );
  if (full) return { wait: Math.ceil(full.secs * 1e3) + 1e3, stopped: "cupo" };
  if (!await takeTurn(pool2)) return { wait: PACE.gapMs };
  try {
    return await deliver(pool2, c);
  } finally {
    await releaseTurn(pool2);
  }
}
async function deliver(pool2, c) {
  const [video, { track, members }] = await Promise.all([campaignVideo(pool2, c.youtube_id), getConfig(pool2)]);
  const { rows: [d] } = await pool2.query(
    `UPDATE email_deliveries d SET status = 'sending', attempts = attempts + 1, attempted_at = now() FROM subscribers s
     WHERE s.id = d.subscriber_id AND d.id = (SELECT id FROM email_deliveries WHERE campaign_id = $1 AND status = 'pending' AND EXISTS (SELECT 1 FROM email_campaigns WHERE id = $1 AND status = 'sending') ORDER BY attempts, id LIMIT 1 FOR UPDATE SKIP LOCKED)
     RETURNING d.id, d.attempts, s.id AS subscriber_id, s.email, s.first_name, s.tracking_ok, (${CAN_RECEIVE}) AS ok`,
    [c.id]
  );
  if (!d) return { wait: PACE.gapMs };
  const mark = /* @__PURE__ */ __name((status, error = null) => pool2.query("UPDATE email_deliveries SET status = $2, error = $3 WHERE id = $1", [d.id, status, error]), "mark");
  if (!d.ok) {
    await mark("skipped");
    await finish(pool2);
    return { wait: PACE.gapMs };
  }
  const url = unsubUrl(d.subscriber_id), measured = track && d.tracking_ok;
  const mail = campaignEmail(c, video, url, { name: d.first_name, delivery: measured ? d.id : null, members: members && (c.kind !== "manual" || c.template_id) });
  try {
    await sendMail({ to: d.email, ...mail, headers: { "List-Unsubscribe": `<${url}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } });
  } catch (err) {
    const msg = String(err.message || err).slice(0, 300);
    if (retryable(err)) {
      const ownFault = !err.responseCode || err.code === "EAUTH", quota = /limit exceeded/i.test(msg);
      await mark(!ownFault && !quota && d.attempts >= MAX_ATTEMPTS ? "failed" : "pending", msg);
      await pool2.query("UPDATE email_campaigns SET last_error = $2 WHERE id = $1", [c.id, msg]);
      return { wait: ownFault ? null : RETRY_MS, stopped: "error" };
    }
    await mark("failed", msg);
    await pool2.query("UPDATE email_deliveries SET bounce = $2 WHERE id = $1", [d.id, classifyBounce(err.responseCode, msg)]);
    await retireIfDead(pool2, d.subscriber_id);
    await finish(pool2);
    return { wait: PACE.gapMs, failed: 1 };
  }
  await pool2.query(`UPDATE email_deliveries SET status = 'sent', error = NULL, tracked = $2 WHERE id = $1`, [d.id, measured]);
  await pool2.query("UPDATE email_deliveries SET sent_subject = $2, sent_html = $3 WHERE id = $1", [d.id, mail.subject, mail.html]).catch((err) => console.error("newsletter copy error:", err.message));
  await pool2.query("UPDATE email_campaigns SET last_error = NULL WHERE id = $1 AND last_error IS NOT NULL", [c.id]);
  await finish(pool2);
  return { wait: PACE.gapMs, sent: 1 };
}
async function dispatch(pool2, budgetMs) {
  if (!mailConfigured()) return { skipped: "sin SMTP" };
  if (!waker) return processCampaigns(pool2, budgetMs);
  const { rowCount } = await pool2.query(`SELECT 1 FROM email_campaigns WHERE status = 'sending' LIMIT 1`);
  if (rowCount) await waker();
  return { queued: rowCount > 0 };
}
async function processCampaigns(pool2, budgetMs = 2e4) {
  const end = Date.now() + budgetMs;
  let sent = 0, failed = 0;
  for (; ; ) {
    const r = await sendNext(pool2);
    if (r.skipped) return { skipped: r.skipped };
    sent += r.sent || 0;
    failed += r.failed || 0;
    if (r.stopped || r.wait === null) return { sent, failed, stopped: r.stopped || null };
    if (Date.now() + r.wait > end) return { sent, failed, stopped: "tiempo" };
    await new Promise((resolve) => {
      setTimeout(resolve, r.wait);
    });
  }
}
var PACE, RETRY_MS, MAX_ATTEMPTS, retryable, finish, takeTurn, releaseTurn, waker, wake;
var init_campaigns = __esm({
  "api/_lib/newsletter/campaigns.js"() {
    init_mail();
    init_core2();
    init_bounces();
    init_config();
    init_schedule();
    init_videoText();
    PACE = { gapMs: 5e3, hourly: 30, guideHourly: 40 };
    RETRY_MS = 10 * 6e4;
    MAX_ATTEMPTS = 3;
    __name(campaignVideo, "campaignVideo");
    __name(startCampaign, "startCampaign");
    __name(startSelected, "startSelected");
    retryable = /* @__PURE__ */ __name((err) => err.responseCode >= 400 && err.responseCode < 500 || ["EAUTH", "EDNS", "ECONNECTION"].includes(err.code) || err.command === "CONN", "retryable");
    finish = /* @__PURE__ */ __name((pool2) => pool2.query(
      `UPDATE email_campaigns c SET status = 'sent', finished_at = now(), last_error = NULL WHERE status = 'sending'
     AND NOT EXISTS (SELECT 1 FROM email_deliveries WHERE campaign_id = c.id AND status IN ('pending','sending'))`
    ), "finish");
    takeTurn = /* @__PURE__ */ __name(async (pool2) => (await pool2.query(
      `INSERT INTO settings (key, value, updated_at) VALUES ('newsletter_turn', '{}', clock_timestamp() + interval '1 minute')
   ON CONFLICT (key) DO UPDATE SET updated_at = EXCLUDED.updated_at WHERE settings.updated_at <= clock_timestamp() - make_interval(secs => $1) RETURNING 1`,
      [PACE.gapMs / 1e3]
    )).rowCount === 1, "takeTurn");
    releaseTurn = /* @__PURE__ */ __name((pool2) => pool2.query(`UPDATE settings SET updated_at = clock_timestamp() WHERE key = 'newsletter_turn'`), "releaseTurn");
    __name(sendNext, "sendNext");
    __name(deliver, "deliver");
    waker = null;
    wake = /* @__PURE__ */ __name(async () => {
      if (waker) await waker();
    }, "wake");
    __name(dispatch, "dispatch");
    __name(processCampaigns, "processCampaigns");
  }
});

// api/_lib/newsletter/auto.js
function madrid(now = /* @__PURE__ */ new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}
var TZ, DAY_END;
var init_auto = __esm({
  "api/_lib/newsletter/auto.js"() {
    init_mail();
    init_campaigns();
    init_config();
    init_core2();
    init_schedule();
    init_videoText();
    TZ = "Europe/Madrid";
    DAY_END = "22:00";
    __name(madrid, "madrid");
  }
});

// api/_lib/newsletter/guide.js
async function enqueue(pool2, kind, ids) {
  if (!ids.length) return 0;
  const { rowCount } = await pool2.query(
    `WITH c AS (
       INSERT INTO email_campaigns (kind, subject, preheader, body, image, template_id, audience, status, started_at)
       SELECT kind, subject, preheader, body, image, id, 'sel', 'sending', now() FROM email_templates WHERE kind = $1 AND approved AND NOT discarded ORDER BY position LIMIT 1
       ON CONFLICT (kind) WHERE kind IN ('guia1','guia2') DO UPDATE SET subject = EXCLUDED.subject, preheader = EXCLUDED.preheader, body = EXCLUDED.body, image = EXCLUDED.image, template_id = EXCLUDED.template_id,
         status = CASE WHEN email_campaigns.status = 'paused' THEN 'paused' ELSE 'sending' END
       RETURNING id)
     INSERT INTO email_deliveries (campaign_id, subscriber_id) SELECT c.id, p.id FROM c, unnest($2::bigint[]) p(id)
     ON CONFLICT (campaign_id, subscriber_id) DO UPDATE SET status = 'pending', attempts = 0, error = NULL, bounce = NULL WHERE $1 = 'guia1' AND email_deliveries.status NOT IN ('pending','sending')
     RETURNING 1`,
    [kind, ids]
  );
  return rowCount;
}
async function guideStats(pool2, guideUrl) {
  const { rows: [r] } = await pool2.query(
    `WITH d AS (SELECT d.id, d.subscriber_id, d.tracked, c.kind FROM email_deliveries d JOIN email_campaigns c ON c.id = d.campaign_id LEFT JOIN email_templates t ON t.id = c.template_id
                WHERE d.status = 'sent' AND (c.kind IN ('guia1','guia2') OR t.audience = 'sin_guia')),
          e AS (SELECT d.*, bool_or(e.type IN ('open','click')) opened, bool_or(e.type = 'click' AND e.url = $1) got, bool_or(e.type = 'click' AND e.url LIKE '%/join') levels FROM d LEFT JOIN email_events e ON e.delivery_id = d.id GROUP BY d.id, d.subscriber_id, d.tracked, d.kind)
     SELECT count(DISTINCT subscriber_id) FILTER (WHERE kind <> 'guia2')::int sent, count(DISTINCT subscriber_id) FILTER (WHERE kind <> 'guia2' AND opened)::int opened, count(DISTINCT subscriber_id) FILTER (WHERE got)::int got,
       count(*) FILTER (WHERE kind = 'guia2')::int invited, count(*) FILTER (WHERE kind = 'guia2' AND opened)::int invite_opened, count(*) FILTER (WHERE kind = 'guia2' AND levels)::int levels,
       (SELECT coalesce(sum(n), 0)::int FROM newsletter_stats WHERE place = 'guia' AND step = 'download') downloads FROM e`,
    [guideUrl]
  );
  return r;
}
var init_guide = __esm({
  "api/_lib/newsletter/guide.js"() {
    init_mail();
    init_config();
    init_core2();
    init_auto();
    init_schedule();
    __name(enqueue, "enqueue");
    __name(guideStats, "guideStats");
  }
});

// src/utils/newsletterCopy.js
var CONSENT_COPY, SIGNUP_PLACES, GUIDE_SOURCE, GUIDE_LINK_SOURCE, SIGNUP_STEPS, LINE_HOOKS, POPUP_COPY;
var init_newsletterCopy = __esm({
  "src/utils/newsletterCopy.js"() {
    CONSENT_COPY = "Acepto recibir emails de Capa Cero 3D, seg\xFAn la pol\xEDtica de privacidad";
    SIGNUP_PLACES = { "web: portada": "linea", "web: ventana": "ventana", "web: guia": "enlace", "web: campa\xF1a": "campana" };
    GUIDE_SOURCE = "web: ventana";
    GUIDE_LINK_SOURCE = "web: guia";
    SIGNUP_STEPS = ["view", "open", "fill", "sent"];
    LINE_HOOKS = [
      "Falla menos piezas",
      "Clava la primera capa",
      "Nivela la cama sin l\xEDos",
      "Afina la altura del Z",
      "Sin pata de elefante",
      "\xBFSe te despega?",
      "Despega sin rayar",
      "Frena el warping",
      "\xBFCon brim o sin \xE9l?",
      "\xBFLaca o pegamento?",
      "Elige bien tu placa",
      "Lava bien la placa",
      "Una base lisa y limpia",
      "Adi\xF3s a los hilos",
      "Esconde la costura",
      "Soportes f\xE1ciles",
      "Imprime sin soportes",
      "Voladizos menos feos",
      "Puentes bien rectos",
      "\xBFSoportes en \xE1rbol?",
      "Desatasca la boquilla",
      "\xBFTu extrusor hace clic?",
      "\xBFBoquilla gastada?",
      "\xBFBoquilla 0,4 o 0,6?",
      "Seca tu filamento",
      "Guarda tus bobinas",
      "\xBFPLA o PETG?",
      "Domina el PETG",
      "Atr\xE9vete con el TPU",
      "\xBFProbamos el ABS?",
      "Apura la bobina",
      "\xBFFilamento partido?",
      "\xBFLlegar\xE1 la bobina?",
      "Gasta menos pl\xE1stico",
      "Imprime m\xE1s deprisa",
      "Elige bien el relleno",
      "Piezas m\xE1s fuertes",
      "\xBFParedes o relleno?",
      "Orienta bien la pieza",
      "\xBFAbierta o cerrada?",
      "Une bien las capas",
      "Capas a tu medida",
      "\xBFQu\xE9 altura de capa?",
      "Curvas sin escalones",
      "Un techo sin agujeros",
      "Prueba el alisado",
      "Esquinas m\xE1s limpias",
      "Paredes sin ecos",
      "\xBFCapas desplazadas?",
      "Piezas que encajan",
      "\xBFAgujero peque\xF1o?",
      "Acierta la tolerancia",
      "Roscas que s\xED entran",
      "Insertos bien puestos",
      "Tapas que cierran",
      "Clips que aguantan",
      "Bisagras impresas",
      "Piezas articuladas",
      "Uniones discretas",
      "Pega bien tus piezas",
      "\xBFNo cabe en la placa?",
      "Aprovecha la placa",
      "Imprime a color",
      "Purga menos",
      "Textos que se leen",
      "Lija menos",
      "Pinta tus impresiones",
      "Entiende tu laminador",
      "Ajustes que importan",
      "\xBFFirmware nuevo?",
      "Crea tu propio perfil",
      "Calibra lo justo",
      "Calibra el flujo",
      "\xBFQu\xE9 temperatura uso?",
      "Afina la retracci\xF3n",
      "Ventila lo justo",
      "\xBFQu\xE9 velocidad uso?",
      "Mira la vista previa",
      "Repara ese STL roto",
      "\xBFSTL, 3MF o STEP?",
      "Escala sin estropear",
      "Empieza a dise\xF1ar",
      "Dise\xF1a para imprimir",
      "Bocetos m\xE1s s\xF3lidos",
      "Mide con calibre",
      "Copia esa pieza rota",
      "Arregla cosas de casa",
      "Haz regalos impresos",
      "\xBFQu\xE9 imprimo hoy?",
      "Ventila la habitaci\xF3n",
      "Organiza tus cajones",
      "Imprime tus \xFAtiles",
      "Imprime una l\xE1mpara",
      "Macetas sin goteos",
      "Piezas para el exterior",
      "\xBFAguantar\xE1 el sol?",
      "\xBFAguanta en el coche?",
      "\xBFSirve para alimentos?",
      "Estantes m\xE1s firmes",
      "Engranajes suaves",
      "Coloca bien un im\xE1n",
      "Encaja un rodamiento",
      "Etiqueta tus bobinas",
      "Limpia y engrasa",
      "Correas en su punto",
      "Menos ruido",
      "\xBFTe vibra la mesa?",
      "\xBFImprimir de noche?",
      "Revisa antes de darle",
      "Para el fallo a tiempo",
      "Entiende por qu\xE9 fall\xF3",
      "Un ajuste cada vez",
      "\xBFOrca o Bambu Studio?",
      "\xBFOtra vez espaguetis?",
      "S\xE1cale partido al AMS",
      "\xBFEl AMS se atasca?",
      "\xBFImpresora nueva?",
      "Empieza con buen pie",
      "Mejora sin gastar",
      "Mejoras \xFAtiles",
      "Monta tu kit b\xE1sico",
      "\xBFCu\xE1nto te cuesta?",
      "Pon buen precio",
      "Vende tus piezas",
      "\xBFLo puedo vender?",
      "Series sin sorpresas",
      "Repite lo que va bien",
      "Cambia bien de bobina",
      "\xBFFilamento nuevo?",
      "Mate, seda o brillo",
      "Filamentos con fibra",
      "Piezas transparentes",
      "Figuras con detalle",
      "Piezas finas y firmes",
      "Piezas altas estables",
      "Paredes sin marcas",
      "Quita esos granitos",
      "\xBFPared con huecos?",
      "L\xEDneas que se tocan",
      "Domina el modo vaso",
      "Texturas con un clic",
      "Haz una litofan\xEDa",
      "Imprime sobre tela",
      "Tuercas por dentro",
      "Juntas flexibles",
      "Cajas a medida",
      "Ordena tus cables",
      "Ganchos con aguante",
      "Prototipos r\xE1pidos",
      "Exprime tu impresora"
    ];
    POPUP_COPY = {
      title: "\xBFSe te despega, hace hilos o sale a medias?",
      text: "Ll\xE9vate gratis la gu\xEDa con los 10 fallos m\xE1s t\xEDpicos y c\xF3mo arreglarlos.",
      button: "Quiero la gu\xEDa",
      form: "Te la env\xEDo por email, y con ella mis trucos de impresi\xF3n 3D. Te das de baja cuando quieras.",
      submit: "Enviarme la gu\xEDa",
      done: "para recibir la gu\xEDa",
      dismiss: "Ahora no"
    };
  }
});

// src/campaign/model.js
function item(raw, i) {
  const type = ["texto", "boton", "imagen", "video", "escena", "forma"].includes(raw?.type) ? raw.type : null;
  if (!type) return null;
  const words2 = type === "texto" || type === "boton";
  const d = box(raw.d, BASE, words2);
  const it = {
    id: /^[a-z0-9]{1,12}$/.test(String(raw.id)) ? String(raw.id) : `e${i}`,
    type,
    d,
    m: box(raw.m, d, words2),
    rot: num(raw.rot, -180, 180, 0),
    op: num(raw.op, 5, 100, 100),
    radius: num(raw.radius, 0, 400, 0),
    enter: pick(raw.enter, ITEM_ENTER, "nada"),
    delay: num(raw.delay, 0, 15, 0),
    loop: pick(raw.loop, ITEM_LOOP, "nada")
  };
  if (words2) Object.assign(it, {
    text: text(raw.text, 600),
    font: pick(raw.font, FONTS, "inter"),
    weight: num(raw.weight, 100, 900, 700),
    italic: raw.italic === true,
    align: ["left", "center", "right"].includes(raw.align) ? raw.align : type === "boton" ? "center" : "left",
    c: color(raw.c, "#ffffff") || "#ffffff",
    c2: color(raw.c2, "#22d3ee") || "#22d3ee",
    lh: num(raw.lh, 0.8, 2.2, 1.15),
    ls: num(raw.ls, -5, 30, 0),
    look: pick(raw.look, LOOKS, "liso"),
    bg: color(raw.bg),
    bg2: color(raw.bg2),
    pad: num(raw.pad, 0, 80, 0)
  });
  if (type === "boton") Object.assign(it, { act: action(raw.act, "guia"), shadow: raw.shadow !== false });
  if (type === "imagen") Object.assign(it, { src: isVideo(media(raw.src)) ? "" : media(raw.src), alt: text(raw.alt, 200), fit: raw.fit === "contain" ? "contain" : "cover", shadow: raw.shadow === true, tilt: num(raw.tilt, -45, 45, 0) });
  if (type === "video") Object.assign(it, { src: isVideo(media(raw.src)) ? media(raw.src) : "", alt: text(raw.alt, 200), fit: raw.fit === "contain" ? "contain" : "cover", shadow: raw.shadow === true, tilt: num(raw.tilt, -45, 45, 0) });
  if (type === "escena") Object.assign(it, { scene: pick(raw.scene, SCENES, "impresora"), c: color(raw.c, "#22d3ee") || "#22d3ee", c2: color(raw.c2, "#94a3b8") || "#94a3b8" });
  if (type === "forma") Object.assign(it, { shape: pick(raw.shape, SHAPES, "rect"), bg: color(raw.bg, "#2575c4"), bg2: color(raw.bg2), bw: num(raw.bw, 0, 30, 0), bc: color(raw.bc, "#ffffff") || "#ffffff", shadow: raw.shadow === true });
  return it;
}
function cleanDesign(raw) {
  const w = raw?.win || {}, c = raw?.card || {}, bg = c.bg || {}, used = /* @__PURE__ */ new Set();
  const items = (Array.isArray(raw?.items) ? raw.items.slice(0, MAX_ITEMS) : []).map(item).filter(Boolean);
  for (const it of items) {
    while (used.has(it.id)) it.id = `${it.id.slice(0, 9)}${used.size}`;
    used.add(it.id);
  }
  return {
    v: 1,
    win: {
      pos: { d: pick(w.pos?.d, POSITIONS, "centro"), m: pick(w.pos?.m, POSITIONS, "abajo") },
      enter: pick(w.enter, WINDOW_ENTER, "zoom"),
      loop: pick(w.loop, WINDOW_LOOP, "nada"),
      particles: pick(w.particles, PARTICLES, "nada"),
      dim: num(w.dim, 0, 95, 65),
      blur: w.blur === true,
      x: color(w.x, "#ffffff") || "#ffffff",
      xbg: color(w.xbg, "#00000080")
    },
    card: {
      d: { w: num(c.d?.w, 160, 1400, 720), h: num(c.d?.h, 40, 1e3, 420) },
      m: { w: num(c.m?.w, 200, 480, 360), h: num(c.m?.h, 40, 900, 440) },
      bg: { type: ["color", "degradado", "imagen", "nada"].includes(bg.type) ? bg.type : "degradado", c1: color(bg.c1, "#0b1220") || "#0b1220", c2: color(bg.c2, "#1e3a5f") || "#1e3a5f", angle: num(bg.angle, 0, 360, 135), src: isVideo(media(bg.src)) ? "" : media(bg.src), shade: num(bg.shade, 0, 100, 40) },
      radius: num(c.radius, 0, 80, 20),
      bw: num(c.bw, 0, 20, 0),
      bc: color(c.bc, "#22d3ee") || "#22d3ee",
      glow: color(c.glow),
      shadow: c.shadow !== false,
      clip: c.clip !== false
    },
    items
  };
}
function cleanRules(raw) {
  return {
    when: pick(raw?.when, WHEN, "entrar"),
    wait: num(raw?.wait, 0, 120, 1),
    scroll: num(raw?.scroll, 5, 95, 40),
    freq: pick(raw?.freq, FREQ, "siempre"),
    pages: pick(raw?.pages, PAGES, "portada"),
    devices: pick(raw?.devices, DEVICES, "todos"),
    signed: raw?.signed === true,
    whole: raw?.whole !== false,
    act: action(raw?.act, "guia")
  };
}
function problems(design, rules) {
  const out = [], seen = design.items.filter((it) => !it.d.hide || !it.m.hide);
  if (!seen.length) out.push("La campa\xF1a est\xE1 vac\xEDa.");
  if (design.items.some((it) => (it.type === "imagen" || it.type === "video") && !it.src)) out.push("Hay una foto o un v\xEDdeo sin elegir.");
  if (design.items.some((it) => it.type === "boton" && it.act.type === "url" && !it.act.url) || rules.whole && rules.act.type === "url" && !rules.act.url) out.push("Falta la direcci\xF3n a la que lleva.");
  if (!rules.whole && !design.items.some((it) => it.type === "boton" && it.act.type !== "cerrar")) out.push("No se puede pulsar en ning\xFAn sitio: a\xF1ade un bot\xF3n o haz pulsable toda la ventana.");
  return out;
}
var CAMPAIGN_SOURCE, POSITIONS, FONTS, LOOKS, WINDOW_ENTER, WINDOW_LOOP, ITEM_ENTER, ITEM_LOOP, PARTICLES, SCENES, SHAPES, ACTIONS, WHEN, FREQ, PAGES, DEVICES, MAX_ITEMS, num, pick, text, color, link, media, isVideo, box, action, BASE, day, cleanDates;
var init_model = __esm({
  "src/campaign/model.js"() {
    CAMPAIGN_SOURCE = "web: campa\xF1a";
    POSITIONS = {
      "arriba-izq": "Arriba a la izquierda",
      arriba: "Arriba",
      "arriba-der": "Arriba a la derecha",
      izquierda: "Izquierda",
      centro: "Centro",
      derecha: "Derecha",
      "abajo-izq": "Abajo a la izquierda",
      abajo: "Abajo",
      "abajo-der": "Abajo a la derecha",
      "tira-arriba": "Tira arriba",
      "tira-abajo": "Tira abajo",
      completa: "Pantalla completa"
    };
    FONTS = {
      inter: ["Inter", '"CC Inter",system-ui,sans-serif', "/fonts/inter.woff2", "100 900"],
      anton: ["Cartel", '"CC Anton",Impact,sans-serif', "/fonts/anton.woff2", "400"],
      baloo: ["Redonda", '"CC Baloo",system-ui,sans-serif', "/fonts/baloo.woff2", "400 800"],
      marker: ["A mano", '"CC Marker",cursive', "/fonts/marker.woff2", "400"],
      orbitron: ["Tecnol\xF3gica", '"CC Orbitron",sans-serif', "/fonts/orbitron.woff2", "400 900"]
    };
    LOOKS = { liso: "Liso", degradado: "Degradado", sombra: "Sombra", neon: "Ne\xF3n", contorno: "Contorno", marcador: "Subrayado" };
    WINDOW_ENTER = { aparecer: "Aparecer", zoom: "Zoom", rebote: "Rebote", subir: "Desde abajo", bajar: "Desde arriba", izquierda: "Desde la izquierda", derecha: "Desde la derecha", giro: "Voltear", capas: "Se imprime capa a capa", enfoque: "Enfocar", nada: "Sin efecto" };
    WINDOW_LOOP = { nada: "Ninguno", latido: "Latido", flotar: "Flotar", temblor: "Temblor cada poco", resplandor: "Resplandor", borde: "Luz por el borde" };
    ITEM_ENTER = { nada: "Sin efecto", aparecer: "Aparecer", subir: "Desde abajo", bajar: "Desde arriba", izquierda: "Desde la izquierda", derecha: "Desde la derecha", zoom: "Zoom", rebote: "Rebote", giro: "Girar", capas: "Capa a capa", maquina: "M\xE1quina de escribir", palabras: "Palabra a palabra" };
    ITEM_LOOP = { nada: "Ninguno", latido: "Latido", flotar: "Flotar", balanceo: "Balanceo", temblor: "Temblor", girar: "Girar", brillo: "Brillo que pasa", parpadeo: "Parpadeo" };
    PARTICLES = { nada: "Ninguna", confeti: "Confeti", nieve: "Nieve", chispas: "Chispas", filamento: "Trocitos de filamento" };
    SCENES = { impresora: "Impresora", soportes: "Quitar soportes", bobina: "Bobina", espaguetis: "Espaguetis", regalo: "Regalo", flecha: "Flecha" };
    SHAPES = { rect: "Rect\xE1ngulo", circulo: "C\xEDrculo", estrella: "Estallido", linea: "L\xEDnea" };
    ACTIONS = { guia: "Pedir la gu\xEDa (nombre y email)", url: "Ir a una p\xE1gina", cerrar: "Cerrar la campa\xF1a" };
    WHEN = { entrar: "Al entrar", bajar: "Al bajar por la p\xE1gina", salir: "Al ir a salir" };
    FREQ = { siempre: "En cada visita", dia: "Una vez al d\xEDa", una: "Una sola vez" };
    PAGES = { portada: "Solo en la portada", todas: "Portada y p\xE1ginas de los v\xEDdeos" };
    DEVICES = { todos: "Ordenador y m\xF3vil", d: "Solo ordenador", m: "Solo m\xF3vil" };
    MAX_ITEMS = 40;
    num = /* @__PURE__ */ __name((v, min, max, def) => {
      const n = Number(v);
      return v === null || v === "" || !Number.isFinite(n) ? def : Math.round(Math.min(max, Math.max(min, n)) * 100) / 100;
    }, "num");
    pick = /* @__PURE__ */ __name((v, list, def) => Object.hasOwn(list, String(v)) ? String(v) : def, "pick");
    text = /* @__PURE__ */ __name((v, max) => String(v ?? "").replace(/\r\n?/g, "\n").replace(/[\u0000-\u0009\u000b-\u001f]/g, "").slice(0, max), "text");
    color = /* @__PURE__ */ __name((v, def = "") => /^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(String(v)) ? String(v).toLowerCase() : v === "" ? "" : def, "color");
    link = /* @__PURE__ */ __name((v) => {
      const s = String(v || "").trim();
      return s.length <= 500 && (/^\/(?![/\\])[^\s"'<>\\]*$/.test(s) || /^https:\/\/[^\s"'<>\\]+$/.test(s)) ? s : "";
    }, "link");
    media = /* @__PURE__ */ __name((v) => {
      const s = String(v || "");
      return /^\/(avisos\/m|email|guia)\/[\w.-]{1,160}\.(jpe?g|png|webp|gif|mp4|webm)$/i.test(s) || /^\/[\w-]{1,60}\.(png|webp|jpg)$/.test(s) ? s : "";
    }, "media");
    isVideo = /* @__PURE__ */ __name((src) => /\.(mp4|webm)$/i.test(src), "isVideo");
    box = /* @__PURE__ */ __name((b, d, fontable) => ({
      x: num(b?.x, -600, 1600, d.x),
      y: num(b?.y, -600, 1600, d.y),
      w: num(b?.w, 8, 1600, d.w),
      h: num(b?.h, 2, 1600, d.h),
      ...fontable ? { s: num(b?.s, 8, 220, d.s) } : {},
      ...b?.hide === true ? { hide: true } : {}
    }), "box");
    action = /* @__PURE__ */ __name((a, def) => {
      const type = pick(a?.type, ACTIONS, def);
      return type === "url" ? { type, url: link(a?.url) } : { type };
    }, "action");
    BASE = { x: 40, y: 40, w: 200, h: 60, s: 24 };
    __name(item, "item");
    __name(cleanDesign, "cleanDesign");
    day = /* @__PURE__ */ __name((v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || "")) && !Number.isNaN(Date.parse(v)) ? String(v) : null, "day");
    __name(cleanRules, "cleanRules");
    cleanDates = /* @__PURE__ */ __name((from, to) => {
      const a = day(from), b = day(to);
      return a && b && b < a ? { from: b, to: a } : { from: a, to: b };
    }, "cleanDates");
    __name(problems, "problems");
  }
});

// api/_lib/messages/join.js
function isPerson(req) {
  const purpose = `${req.headers["sec-purpose"] || ""} ${req.headers.purpose || ""}`;
  return req.method === "GET" && !isBot(req.headers["user-agent"]) && !/prefetch|preview/i.test(purpose);
}
async function joinRedirect(req, res, net, getPool2) {
  if (req.method !== "GET" && req.method !== "HEAD") return res.status(405).end();
  if (isPerson(req)) {
    const network = Object.hasOwn(SOURCES, net) ? net : "otro";
    let timer;
    const count2 = (async () => getPool2().query(
      `INSERT INTO join_clicks (day, network, clicks) VALUES ((now() AT TIME ZONE 'Europe/Madrid')::date, $1, 1)
       ON CONFLICT (day, network) DO UPDATE SET clicks = join_clicks.clicks + 1`,
      [network]
    ))().catch((err) => console.error("unirme:", err.message));
    await Promise.race([count2, new Promise((r) => {
      timer = setTimeout(r, 2e3);
    })]);
    clearTimeout(timer);
  }
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Robots-Tag", "noindex, nofollow");
  res.setHeader("Location", JOIN_URL);
  return res.status(302).end();
}
var SHORT_LINK, GUIDE_PAGE, NETWORKS, SOURCES, BOTS, isBot;
var init_join = __esm({
  "api/_lib/messages/join.js"() {
    init_core();
    SHORT_LINK = "https://www.capacero3d.com/unirme";
    GUIDE_PAGE = "https://www.capacero3d.com/guia";
    NETWORKS = { ig: "Instagram", fb: "Facebook", tiktok: "TikTok", yt: "YouTube" };
    SOURCES = { ...NETWORKS, web: "Botones de la web" };
    BOTS = /bot\b|bot\/|crawl|spider|preview|facebookexternalhit|facebookcatalog|meta-external|whatsapp\/|slack|embedly|headless|lighthouse|curl|wget|python|okhttp|go-http|node-fetch|axios|java\/|scrap|googleother|google-/i;
    isBot = /* @__PURE__ */ __name((ua) => String(ua || "").length <= 20 || BOTS.test(ua), "isBot");
    __name(isPerson, "isPerson");
    __name(joinRedirect, "joinRedirect");
  }
});

// api/_lib/newsletter/guideVisits.js
function deviceOf(ua) {
  const s = String(ua || "");
  const tablet = /ipad|tablet|playbook|silk/i.test(s) || /android/i.test(s) && !/mobi/i.test(s);
  return {
    device: tablet ? "Tablet" : /mobi|iphone|ipod|android/i.test(s) ? "M\xF3vil" : "Ordenador",
    os: /iphone|ipad|ipod/i.test(s) ? "iPhone o iPad" : /android/i.test(s) ? "Android" : /windows/i.test(s) ? "Windows" : /mac os/i.test(s) ? "Mac" : /linux|cros/i.test(s) ? "Linux" : "",
    browser: /instagram/i.test(s) ? "Instagram" : /tiktok|musical_ly|bytedance/i.test(s) ? "TikTok" : /fban|fbav/i.test(s) ? "Facebook" : /edg/i.test(s) ? "Edge" : /opr\/|opera/i.test(s) ? "Opera" : /samsungbrowser/i.test(s) ? "Samsung" : /firefox|fxios/i.test(s) ? "Firefox" : /; wv\)/i.test(s) || /iphone|ipad/i.test(s) && !/safari/i.test(s) ? "Dentro de una app" : /chrome|crios/i.test(s) ? "Chrome" : /safari/i.test(s) ? "Safari" : ""
  };
}
function originOf(ref) {
  let host = "";
  try {
    host = new URL(String(ref)).hostname.replace(/^(www|m|l|lm|out)\./, "");
  } catch {
    return "";
  }
  const known = { "youtube.com": "YouTube", "youtu.be": "YouTube", "com.google.android.youtube": "YouTube", "instagram.com": "Instagram", "tiktok.com": "TikTok", "facebook.com": "Facebook", "capacero3d.com": "La propia web" };
  return known[host] || (/(^|\.)google\.[a-z.]+$/.test(host) ? "Google" : host.slice(0, 60));
}
function placeOfVisit(headers) {
  const c = String(headers["x-geo-country"] || headers["cf-ipcountry"] || "").toUpperCase();
  return { country: /^[A-Z]{2}$/.test(c) && c !== "XX" ? c : "", region: place(headers["x-geo-region"]), city: place(headers["x-geo-city"]) };
}
async function markVisit(pool2, req, { id, video, net, ref }, step) {
  const key = visitId(id), h = req.headers, ua = h["user-agent"];
  if (!key || !STEPS.includes(step) || isBot(ua)) return;
  const { device, os, browser } = deviceOf(ua), { country, region, city } = placeOfVisit(h);
  const lang = /^[a-z]{2,3}(-[a-z]{2})?(?=[,;\s]|$)/i.exec(String(h["accept-language"] || ""))?.[0].toLowerCase() || "";
  await pool2.query(
    `INSERT INTO guide_visits (id, video, country, region, city, lang, device, os, browser, origin, net, filled_at, sent_at)
     SELECT $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, CASE WHEN $12 THEN now() END, CASE WHEN $13 THEN now() END
     WHERE EXISTS (SELECT 1 FROM guide_visits WHERE id = $1) OR (SELECT count(*) FROM guide_visits WHERE at > now() - interval '1 minute') < ${PER_MINUTE}
     ON CONFLICT (id) DO UPDATE SET filled_at = coalesce(guide_visits.filled_at, EXCLUDED.filled_at), sent_at = coalesce(guide_visits.sent_at, EXCLUDED.sent_at)`,
    [key, /^[\w-]{11}$/.test(String(video || "")) ? String(video) : "", country, region, city, lang, device, os, browser, originOf(ref), Object.hasOwn(NETWORKS, String(net)) ? net : "", step !== "view", step === "sent"]
  );
}
function makeGuideVisitsView({ esc: esc4, num: num4, rate, top, listBar, row }) {
  const URL_BASE2 = "/admin/emails/guide";
  const table = /* @__PURE__ */ __name((title, first, rows, label, note = "", key = null) => `<div class="card scroll"><h2>${title}</h2>${note && `<p class="mut">${note}</p>`}<table><tr><th>${first}</th>${COLS.map(([, l]) => `<th>${l}</th>`).join("")}</tr>
  ${rows.map((r) => `<tr><td${key ? ` data-s="${esc4(key(r))}"` : ""}>${label(r)}</td>${COLS.map(([k], i) => `<td>${num4(r[k])}${i ? ` <span class="mut">${rate(r[k], r.n)}</span>` : ""}</td>`).join("")}</tr>`).join("") || `<tr><td colspan="${COLS.length + 1}" class="mut">Todav\xEDa no hay datos.</td></tr>`}</table></div>`, "table");
  return /* @__PURE__ */ __name(async function pageGuide(pool2, ctx) {
    const days = PERIODS.some(([d]) => String(d) === String(ctx.query.dias)) ? Number(ctx.query.dias) : 30;
    const where = `($1 = 0 OR ${LOCAL}::date > (now() AT TIME ZONE 'Europe/Madrid')::date - $1::int)`;
    const by = /* @__PURE__ */ __name((expr, order = "n DESC, k") => pool2.query(`SELECT ${expr} k, ${COUNTS} FROM guide_visits v WHERE ${where} GROUP BY 1 ORDER BY ${order}`, [days]), "by");
    const [{ rows: [t] }, { rows: zones }, { rows: countries }, { rows: cities }, { rows: videos }, { rows: nets }, { rows: byDay }, { rows: byHour }, { rows: byWeek }, { rows: devices }, { rows: browsers }, { rows: langs }, { rows: origins }, { rows: last }, people] = await Promise.all([
      pool2.query(`SELECT ${COUNTS} FROM guide_visits v WHERE ${where}`, [days]),
      by(`CASE WHEN v.country = 'ES' THEN 'Espa\xF1a' WHEN v.country IN (${LATAM.map((c) => `'${c}'`).join(",")}) THEN 'Latinoam\xE9rica' WHEN v.country = '' THEN 'Sin dato' ELSE 'Resto del mundo' END`),
      by("v.country"),
      pool2.query(`SELECT v.city k, v.city, v.region, v.country, ${COUNTS} FROM guide_visits v WHERE ${where} GROUP BY 1, 2, 3, 4 ORDER BY n DESC, k LIMIT 300`, [days]),
      pool2.query(`SELECT v.video k, max(y.title) title, ${COUNTS} FROM guide_visits v LEFT JOIN videos y ON y.youtube_id = v.video WHERE ${where} GROUP BY 1 ORDER BY n DESC, k LIMIT 300`, [days]),
      pool2.query(`SELECT v.net k, ${COUNTS} FROM guide_visits v WHERE ${where} AND v.net <> '' GROUP BY 1 ORDER BY n DESC, k`, [days]),
      by(`to_char(${LOCAL}, 'YYYY-MM-DD')`, "k DESC"),
      by(`extract(hour FROM ${LOCAL})::int`, "k"),
      by(`extract(isodow FROM ${LOCAL})::int`, "k"),
      by(`v.device || CASE WHEN v.os = '' THEN '' ELSE ' \xB7 ' || v.os END`),
      by("v.browser"),
      by("v.lang"),
      by("v.origin"),
      pool2.query(`SELECT to_char(${LOCAL}, 'DD/MM/YYYY') d, to_char(${LOCAL}, 'HH24:MI') h, v.*, y.title FROM guide_visits v LEFT JOIN videos y ON y.youtube_id = v.video WHERE ${where} ORDER BY v.at DESC LIMIT 500`, [days]),
      guidePeople(pool2)
    ]);
    const videoName = /* @__PURE__ */ __name((id, title) => id ? `<a href="https://www.youtube.com/watch?v=${esc4(id)}" data-view="https://www.youtube-nocookie.com/embed/${esc4(id)}?rel=0" target="_blank" rel="noopener">${esc4(title || id)}</a>` : "Sin v\xEDdeo indicado", "videoName");
    const cameFrom = /* @__PURE__ */ __name((v) => v.net ? `Mensaje de ${esc4(NETWORKS[v.net] || v.net)}` : v.video ? videoName(v.video, v.title) : "", "cameFrom");
    const reached = /* @__PURE__ */ __name((v) => v.levels_at ? "Fue a \xABHazte miembro\xBB" : v.downloaded_at ? "Descarg\xF3 la gu\xEDa" : v.confirmed_at ? "Confirm\xF3" : v.sent_at ? "Envi\xF3 sus datos" : v.filled_at ? "Empez\xF3 a escribir" : "Solo la abri\xF3", "reached");
    return `${top(URL_BASE2, "Qui\xE9n pulsa capacero3d.com/guia, desde d\xF3nde y hasta d\xF3nde llega.")}
  <p>${PERIODS.map(([d, l]) => d === days ? `<b>${l}</b>` : `<a href="${URL_BASE2}?dias=${d}">${l}</a>`).join(" \xB7 ")}</p>
  <div class="grid">${COLS.map(([k, l], i) => `<div class="card"><div class="mut">${l}</div><div class="big">${num4(t[k])}${i ? ` \xB7 ${rate(t[k], t.n)}` : ""}</div></div>`).join("")}</div>
  <p class="mut">Cuenta cada vez que alguien abre capacero3d.com/guia. Solo se sabe qui\xE9n es si deja sus datos. Si la misma persona la abre dos veces, son dos. Los porcentajes son sobre las veces que se pulsa. Las horas son de Madrid.</p>
  <p><a style="color:var(--acc)" href="/admin/emails/guide-export">Descargar todas las visitas (CSV)</a></p>
  <div class="card scroll"><h2>Qu\xE9 hace cada persona</h2><p class="mut">Quien dej\xF3 sus datos para pedir la gu\xEDa, desde el enlace, la ventana de la web o una campa\xF1a, sea cual sea el periodo. El v\xEDdeo y el lugar se ven si vino del enlace y sigue suscrito. Pulsa en el email para ver su ficha.</p>
  ${listBar("personas", "Buscar por email o nombre", [["Origen", "Todos los or\xEDgenes", { enlace: "Desde el enlace", ventana: "Desde la ventana", campana: "Desde una campa\xF1a" }], ["Qu\xE9 hizo", "Todos", { pendiente: "No ha confirmado", guia: "Descarg\xF3 la gu\xEDa", noguia: "Confirm\xF3 y no la descarg\xF3", niveles: "Fue a \xABHazte miembro\xBB", baja: "Se dio de baja" }]])}
  <table id="personas"><tr><th>Persona</th><th>Se apunt\xF3</th><th>Desde</th><th>V\xEDdeo o mensaje</th><th>Lugar</th><th>Confirm\xF3</th><th>Emails abiertos</th><th>Clics</th><th>Descarg\xF3 la gu\xEDa</th><th>Fue a \xABHazte miembro\xBB</th></tr>
  ${people.map((p) => {
      const link2 = p.source === GUIDE_LINK_SOURCE, ad = p.source === CAMPAIGN_SOURCE, out = p.status === "unsubscribed";
      return `<tr${row(link2 ? "enlace" : ad ? "campana" : "ventana", !p.confirmed && "pendiente", p.got && "guia", p.confirmed && !p.got && "noguia", p.levels && "niveles", out && "baja")}><td>${p.id ? `<a href="/admin/emails/stats?persona=${p.id}">${esc4(p.email)}</a>` : esc4(p.email)}${p.first_name ? `<br><span class="mut">${esc4(p.first_name)}</span>` : ""}</td><td>${p.d}</td><td>${link2 ? "Enlace" : ad ? "Campa\xF1a" : "Ventana"}</td><td>${cameFrom(p) || "\u2014"}</td><td>${p.country || p.city ? `${flag(p.country)}${esc4([p.city, countryName(p.country)].filter(Boolean).join(", "))}` : "\u2014"}</td><td>${p.confirmed ? out ? "S\xED, y se dio de baja" : "S\xED" : "No"}</td><td>${p.confirmed ? `${num4(p.opened)} de ${num4(p.sent)}` : "\u2014"}</td><td>${p.confirmed ? num4(p.clicks) : "\u2014"}</td><td>${p.got ? "S\xED" : "No"}</td><td>${p.levels ? "S\xED" : "No"}</td></tr>`;
    }).join("") || '<tr><td colspan="10" class="mut">Todav\xEDa no hay nadie.</td></tr>'}</table></div>
  ${table("Espa\xF1a, Latinoam\xE9rica y el resto", "Zona", zones, (r) => esc4(r.k))}
  ${table("Por pa\xEDs", "Pa\xEDs", countries, (r) => `${flag(r.k)}${esc4(countryName(r.k))}`)}
  ${table("Por localidad", "Localidad", cities, (r) => `${flag(r.country)}${esc4(cityName(r))}`, "Es aproximada: la calcula Cloudflare por la conexi\xF3n, y con datos m\xF3viles puede ser otra ciudad.")}
  ${table("Por v\xEDdeo", "V\xEDdeo", videos, (r) => videoName(r.k, r.title), "El v\xEDdeo se sabe por el c\xF3digo del enlace: capacero3d.com/guia?v=C\xD3DIGO.")}
  ${table("Por mensaje privado", "Red", nets, (r) => esc4(NETWORKS[r.k] || r.k), "Los enlaces que mandas desde Mensajes privados.")}
  ${table("Por d\xEDa", "D\xEDa", byDay, (r) => esc4(r.k.split("-").reverse().join("/")))}
  ${table("Por hora", "Hora", byHour, (r) => `${String(r.k).padStart(2, "0")}:00`)}
  ${table("Por d\xEDa de la semana", "D\xEDa", byWeek, (r) => WEEK2[r.k - 1], "", (r) => r.k)}
  ${table("Por dispositivo", "Dispositivo", devices, (r) => esc4(r.k))}
  ${table("Por navegador o app", "Navegador", browsers, (r) => esc4(r.k || "Sin dato"))}
  ${table("Por idioma", "Idioma del dispositivo", langs, (r) => esc4(langName(r.k)))}
  ${table("De d\xF3nde vienen", "Origen", origins, (r) => esc4(r.k || "No lo dice"), "Las apps, incluida la de YouTube, muchas veces no lo dicen.")}
  <div class="card scroll"><h2>Una a una</h2>${listBar("visitas", "Buscar v\xEDdeo, pa\xEDs, localidad o d\xEDa", [["Paso", "Todas", { abrio: "Solo la abrieron", datos: "Dejaron sus datos", descarga: "Descargaron la gu\xEDa", niveles: "Fueron a \xABHazte miembro\xBB" }]])}
  <table id="visitas"><tr><th>D\xEDa</th><th>Hora</th><th>Pa\xEDs</th><th>Localidad</th><th>V\xEDdeo o mensaje</th><th>Dispositivo</th><th>Hasta d\xF3nde lleg\xF3</th></tr>
  ${last.map((v) => `<tr${row(!v.filled_at && "abrio", v.sent_at && "datos", v.downloaded_at && "descarga", v.levels_at && "niveles")}><td>${v.d}</td><td>${v.h}</td><td>${flag(v.country)}${esc4(countryName(v.country))}</td><td>${esc4([v.city, v.region !== v.city && v.region].filter(Boolean).join(", ") || "\u2014")}</td><td>${cameFrom(v) || "Sin v\xEDdeo indicado"}</td><td>${esc4([v.device, v.os, v.browser].filter(Boolean).join(" \xB7 "))}</td><td>${reached(v)}</td></tr>`).join("") || '<tr><td colspan="7" class="mut">Todav\xEDa no hay datos.</td></tr>'}</table>
  ${last.length === 500 ? '<p class="mut">Se muestran las 500 \xFAltimas. Las tablas de arriba las cuentan todas.</p>' : ""}</div>`;
  }, "pageGuide");
}
async function guideCsv(pool2) {
  const when2 = /* @__PURE__ */ __name((c) => `to_char(v.${c} AT TIME ZONE 'Europe/Madrid', 'YYYY-MM-DD HH24:MI:SS')`, "when");
  const { rows } = await pool2.query(
    `SELECT ${when2("at")} pulsa, v.country, v.region, v.city, v.lang, v.device, v.os, v.browser, v.origin, v.video, v.net, y.title,
       ${when2("filled_at")} escribe, ${when2("sent_at")} envia, ${when2("confirmed_at")} confirma, ${when2("opened_at")} abre, ${when2("downloaded_at")} descarga, ${when2("levels_at")} niveles
     FROM guide_visits v LEFT JOIN videos y ON y.youtube_id = v.video ORDER BY v.at`
  );
  const cell = /* @__PURE__ */ __name((v) => {
    let t = String(v ?? "");
    if (/^[=+\-@\t\r]/.test(t)) t = `'${t}`;
    return `"${t.replace(/"/g, '""')}"`;
  }, "cell");
  const cols = {
    "Pulsa el enlace": "pulsa",
    "Pa\xEDs": /* @__PURE__ */ __name((r) => r.country && countryName(r.country), "Pa\xEDs"),
    "Regi\xF3n": "region",
    Localidad: "city",
    Idioma: "lang",
    Dispositivo: "device",
    Sistema: "os",
    Navegador: "browser",
    Origen: "origin",
    "C\xF3digo del v\xEDdeo": "video",
    "V\xEDdeo": "title",
    "Mensaje privado": /* @__PURE__ */ __name((r) => r.net && (NETWORKS[r.net] || r.net), "Mensaje privado"),
    "Empieza a escribir": "escribe",
    "Env\xEDa sus datos": "envia",
    Confirma: "confirma",
    "Abre un email": "abre",
    "Descarga la gu\xEDa": "descarga",
    "Va a Hazte miembro": "niveles"
  };
  return { n: rows.length, csv: "\uFEFF" + [Object.keys(cols).map(cell).join(";"), ...rows.map((r) => Object.values(cols).map((c) => cell(typeof c === "function" ? c(r) : r[c])).join(";"))].join("\n") };
}
var STEPS, PER_MINUTE, visitId, place, confirmVisit, laterVisit, LATAM, NAMES2, countryName, LANGS, langName, cityName, flag, PERIODS, LOCAL, COUNTS, COLS, WEEK2, guidePeople;
var init_guideVisits = __esm({
  "api/_lib/newsletter/guideVisits.js"() {
    init_newsletterCopy();
    init_model();
    init_core();
    init_join();
    init_core2();
    STEPS = ["view", "fill", "sent"];
    PER_MINUTE = 300;
    visitId = /* @__PURE__ */ __name((v) => /^[a-f0-9]{32}$/.test(String(v || "")) ? String(v) : null, "visitId");
    __name(deviceOf, "deviceOf");
    __name(originOf, "originOf");
    place = /* @__PURE__ */ __name((v) => {
      try {
        return decodeURIComponent(String(v || "")).replace(/[\r\n\t<>]/g, " ").trim().slice(0, 80);
      } catch {
        return "";
      }
    }, "place");
    __name(placeOfVisit, "placeOfVisit");
    __name(markVisit, "markVisit");
    confirmVisit = /* @__PURE__ */ __name((pool2, id) => pool2.query("UPDATE guide_visits SET confirmed_at = coalesce(confirmed_at, now()) WHERE id = $1", [id]), "confirmVisit");
    laterVisit = /* @__PURE__ */ __name((pool2, delivery, { got = false, levels = false } = {}) => pool2.query(
      `UPDATE guide_visits g SET opened_at = coalesce(g.opened_at, now()), downloaded_at = coalesce(g.downloaded_at, CASE WHEN $2 THEN now() END), levels_at = coalesce(g.levels_at, CASE WHEN $3 THEN now() END)
   FROM email_deliveries d JOIN subscribers s ON s.id = d.subscriber_id AND s.tracking_ok
   WHERE d.id = $1 AND g.id = s.visit AND (g.opened_at IS NULL OR ($2 AND g.downloaded_at IS NULL) OR ($3 AND g.levels_at IS NULL))`,
      [delivery, got, levels]
    ), "laterVisit");
    LATAM = ["AR", "BO", "BR", "CL", "CO", "CR", "CU", "DO", "EC", "GT", "HN", "MX", "NI", "PA", "PE", "PR", "PY", "SV", "UY", "VE"];
    NAMES2 = new Intl.DisplayNames(["es"], { type: "region" });
    countryName = /* @__PURE__ */ __name((c) => {
      try {
        return c ? NAMES2.of(c) || c : "Sin dato";
      } catch {
        return "Sin dato";
      }
    }, "countryName");
    LANGS = new Intl.DisplayNames(["es"], { type: "language" });
    langName = /* @__PURE__ */ __name((l) => {
      try {
        return l ? LANGS.of(l) : "Sin dato";
      } catch {
        return l;
      }
    }, "langName");
    cityName = /* @__PURE__ */ __name((v) => [v.city, v.region !== v.city && v.region].filter(Boolean).join(", ") || (v.country ? `${countryName(v.country)}, sin localidad` : "Sin dato"), "cityName");
    flag = /* @__PURE__ */ __name((c) => /^[A-Z]{2}$/.test(c) ? String.fromCodePoint(...[...c].map((l) => 127397 + l.charCodeAt(0))) + " " : "", "flag");
    PERIODS = [[1, "Hoy"], [7, "7 d\xEDas"], [30, "30 d\xEDas"], [90, "90 d\xEDas"], [0, "Todo"]];
    LOCAL = `(v.at AT TIME ZONE 'Europe/Madrid')`;
    COUNTS = ["count(*)::int n", ...Object.entries({ fill: "filled_at", sent: "sent_at", confirm: "confirmed_at", got: "downloaded_at", levels: "levels_at" }).map(([k, c]) => `count(v.${c})::int ${k}`)].join(", ");
    COLS = [["n", "Pulsan"], ["fill", "Empiezan a escribir"], ["sent", "Env\xEDan sus datos"], ["confirm", "Confirman"], ["got", "Descargan"], ["levels", "Van a \xABHazte miembro\xBB"]];
    WEEK2 = ["lunes", "martes", "mi\xE9rcoles", "jueves", "viernes", "s\xE1bado", "domingo"];
    guidePeople = /* @__PURE__ */ __name(async (pool2) => (await pool2.query(
      `WITH people AS (
     SELECT s.id, s.email, s.first_name, s.source, s.consent_at at, true confirmed, s.status, s.visit FROM subscribers s WHERE s.source = ANY($1)
     UNION ALL
     SELECT DISTINCT ON (lower(r.email)) NULL, r.email, r.first_name, r.source, r.created_at, false, NULL, r.visit FROM newsletter_requests r
     WHERE r.source = ANY($1) AND r.confirmed_at IS NULL AND NOT EXISTS (SELECT 1 FROM subscribers s WHERE lower(s.email) = lower(r.email))
     ORDER BY 1, 5 DESC)
   SELECT p.*, to_char(p.at AT TIME ZONE 'Europe/Madrid', 'DD/MM/YYYY HH24:MI') d, coalesce(m.sent, 0)::int sent, coalesce(m.opened, 0)::int opened, coalesce(e.clicks, 0)::int clicks, e.got, e.levels, g.country, g.city, g.region, g.video, g.net, y.title
   FROM people p
   LEFT JOIN guide_visits g ON g.id = p.visit
   LEFT JOIN videos y ON y.youtube_id = g.video
   LEFT JOIN LATERAL (SELECT count(*) FILTER (WHERE d.status = 'sent') sent, count(*) FILTER (WHERE EXISTS (SELECT 1 FROM email_events x WHERE x.delivery_id = d.id AND x.type IN ('open', 'click'))) opened FROM email_deliveries d WHERE d.subscriber_id = p.id) m ON true
   LEFT JOIN LATERAL (SELECT count(*) clicks, bool_or(starts_with(x.url, $2)) got, bool_or(x.url = $3) levels FROM email_deliveries d JOIN email_events x ON x.delivery_id = d.id AND x.type = 'click' WHERE d.subscriber_id = p.id) e ON true
   ORDER BY p.at DESC LIMIT 1000`,
      [[GUIDE_LINK_SOURCE, GUIDE_SOURCE, CAMPAIGN_SOURCE], `${GUIDE_URL}?`, JOIN_URL]
    )).rows, "guidePeople");
    __name(makeGuideVisitsView, "makeGuideVisitsView");
    __name(guideCsv, "guideCsv");
  }
});

// api/_lib/newsletter/webTrail.js
async function openTrail(pool2, req, id, requestId) {
  if (!visitId(id)) return;
  const { device, os } = deviceOf(req.headers["user-agent"]);
  await pool2.query("INSERT INTO web_trails (id, request_id, device, os) VALUES ($1, $2, $3, $4) ON CONFLICT (id) DO NOTHING", [id, requestId, device, os]);
}
function duration(sec) {
  const s = Math.round(sec || 0), m = Math.round(s / 60);
  return s < 60 ? `${s} s` : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
}
function toVisits(steps) {
  const visits = [];
  steps.forEach((s, i) => {
    if (!i || s.gap > GAP) visits.push({ day: s.day, seconds: 0, steps: [] });
    const v = visits.at(-1), next = steps[i + 1];
    if (v.steps.length && s.prev !== "leave") v.seconds += Number(s.gap);
    if (s.kind === "leave" && next && next.gap < 10) return;
    v.steps.push(s);
  });
  return visits;
}
function makeWebTrailView({ esc: esc4, num: num4, top, sheet, listBar, row }) {
  const URL_BASE2 = "/admin/emails/web";
  const pageName = /* @__PURE__ */ __name((s) => s.path === "/" ? "Portada" : s.path.startsWith("/guia") ? "P\xE1gina de la gu\xEDa" : s.path.startsWith("/politica") ? "Pol\xEDtica de privacidad" : s.label.replace(/\s*[|·-]\s*Capa ?Cero.*$/i, "") || s.path, "pageName");
  const what = /* @__PURE__ */ __name((s) => s.kind === "leave" ? `<span class="mut">${KINDS.leave}</span>` : s.kind === "search" ? KINDS.search : s.kind === "page" ? `${KINDS.page} <b>${esc4(pageName(s))}</b>` : `${KINDS[s.kind]} <b>${esc4(s.label)}</b>`, "what");
  const key = /* @__PURE__ */ __name((r) => r.subscriber_id ? `persona=${r.subscriber_id}` : `alta=${r.request_id}`, "key");
  async function person(pool2, p) {
    const { rows: [who] } = await pool2.query(`SELECT * FROM (${PEOPLE}) x WHERE p = $1`, [p]);
    if (!who) return `${sheet("Qu\xE9 ha hecho en la web", [URL_BASE2, "Qu\xE9 hacen en la web"])}<div class="card"><p>De esta persona no hay datos de la web. O se apunt\xF3 antes de empezar a guardarlos, o se ha dado de baja.</p></div>`;
    const { rows } = await pool2.query(`SELECT *, ${when("at", "DD/MM/YYYY")} "day", ${when("at", "HH24:MI:SS")} "time" FROM (SELECT * FROM (${STEPS2}) x WHERE p = $1 ORDER BY at DESC, id DESC LIMIT 2000) y ORDER BY at, id`, [p]);
    const visits = toVisits(rows).reverse();
    return `${sheet(esc4(who.email), [URL_BASE2, "Qu\xE9 hacen en la web"])}
  <p>${who.first_name ? `${esc4(who.first_name)} \xB7 ` : ""}${who.subscriber_id ? `<a href="/admin/emails/stats?persona=${who.subscriber_id}">Ver su ficha y sus emails</a>` : "Todav\xEDa no ha confirmado el email"}${who.device ? ` \xB7 ${esc4([who.device, who.os].filter(Boolean).join(", "))}` : ""}</p>
  ${visits.map((v, i) => `<div class="card scroll" data-loose><h2>Visita ${visits.length - i} \xB7 ${v.day} <span class="mut">${duration(v.seconds)}</span></h2><table data-nosort><tr><th>Hora</th><th>Qu\xE9 hizo</th></tr>${v.steps.map((s) => `<tr><td>${s.time}</td><td>${what(s)}</td></tr>`).join("")}</table></div>`).join("") || '<div class="card"><p>Se apunt\xF3, pero no acept\xF3 las cookies: no se guarda lo que hace.</p></div>'}`;
  }
  __name(person, "person");
  return /* @__PURE__ */ __name(async function pageWeb(pool2, ctx) {
    const id = parseInt(ctx.query.persona || ctx.query.alta, 10);
    if (id) return person(pool2, `${ctx.query.persona ? "s" : "r"}${id}`);
    const topOf = /* @__PURE__ */ __name((kind) => pool2.query(`SELECT label, count(*)::int n, count(DISTINCT p)::int people FROM (${STEPS2}) x WHERE kind = $1 GROUP BY 1 ORDER BY people DESC, n DESC, 1 LIMIT 30`, [kind]), "topOf");
    const [{ rows: people }, videos, clicks] = await Promise.all([
      pool2.query(`WITH s AS (${STEPS2}), k AS (SELECT p, count(*) FILTER (WHERE gap IS NULL OR gap > ${GAP})::int visits, coalesce(sum(gap) FILTER (WHERE gap <= ${GAP} AND prev <> 'leave'), 0)::float8 seconds, count(DISTINCT label) FILTER (WHERE kind IN ('video', 'play'))::int videos,
          count(*) FILTER (WHERE kind = 'click')::int clicks, coalesce(bool_or(kind = 'click' AND label LIKE '${JOIN}'), false) joined, max(at) last FROM s GROUP BY p)
        SELECT x.*, k.*, x.p, ${when("x.at")} d, ${when("k.last")} seen FROM (${PEOPLE}) x LEFT JOIN k ON k.p = x.p ORDER BY coalesce(k.last, x.at) DESC LIMIT 1000`),
      topOf("video"),
      topOf("click")
    ]);
    const list = /* @__PURE__ */ __name((title, first, rows) => `<div class="card scroll"><h2>${title}</h2><table><tr><th>${first}</th><th>Personas</th><th>Veces</th></tr>${rows.map((r) => `<tr><td>${esc4(r.label)}</td><td>${num4(r.people)}</td><td>${num4(r.n)}</td></tr>`).join("") || '<tr><td colspan="3" class="mut">Todav\xEDa no hay datos.</td></tr>'}</table></div>`, "list");
    const seen = people.filter((p) => p.visits);
    return `${top(URL_BASE2, "Qu\xE9 ven y qu\xE9 tocan en la web los que se apuntan, desde que dejan su nombre y su email.")}
  ${kpis([["Se han apuntado", num4(people.length)], ["Se ve lo que hacen", num4(seen.length), "Aceptaron las cookies"], ["Abrieron alg\xFAn v\xEDdeo", num4(seen.filter((p) => p.videos).length)], ["Pulsaron \xABHacerme miembro\xBB", num4(seen.filter((p) => p.joined).length)]])}
  <div class="card scroll"><h2>Persona a persona</h2><p class="mut">Solo en el navegador donde se apunt\xF3. Lo que hace dentro de YouTube no se puede saber.</p>
  ${listBar("recorridos", "Buscar por email o nombre", [["Qu\xE9 hizo", "Todos", { video: "Abrieron un v\xEDdeo", miembro: "Pulsaron \xABHacerme miembro\xBB", vuelve: "Volvieron otro d\xEDa o m\xE1s tarde", sin: "Sin datos de la web" }]])}
  <table class="rows" id="recorridos"><tr><th>Persona</th><th>Se apunt\xF3</th><th>\xDAltima vez</th><th>Visitas</th><th>Tiempo</th><th>V\xEDdeos</th><th>Botones</th><th>\xABHacerme miembro\xBB</th></tr>
  ${people.map((p) => `<tr${row(p.videos && "video", p.joined && "miembro", p.visits > 1 && "vuelve", !p.visits && "sin")}><td>${esc4(p.email)}<div class="mut">${esc4([p.first_name, !p.subscriber_id && "sin confirmar"].filter(Boolean).join(" \xB7 "))}</div>${p.visits ? `<a class="btn sec" style="margin-top:6px" href="${URL_BASE2}?${key(p)}">Ver lo que hizo</a>` : ""}</td><td data-l="Se apunt\xF3">${p.d}</td>${p.visits ? `<td data-l="\xDAltima vez">${p.seen}</td><td data-l="Visitas">${num4(p.visits)}</td><td data-l="Tiempo" data-s="${Math.round(p.seconds)}">${duration(p.seconds)}</td><td data-l="V\xEDdeos">${num4(p.videos)}</td><td data-l="Botones">${num4(p.clicks)}</td><td data-l="\xABHacerme miembro\xBB">${p.joined ? "S\xED" : "No"}</td>` : `<td class="mut">No acept\xF3 las cookies</td>${"<td></td>".repeat(5)}`}</tr>`).join("") || '<tr><td colspan="8" class="mut">Todav\xEDa no se ha apuntado nadie desde que se guarda.</td></tr>'}</table></div>
  ${list("V\xEDdeos que m\xE1s abren", "V\xEDdeo", videos.rows)}${list("Botones que m\xE1s tocan", "Bot\xF3n", clicks.rows)}`;
  }, "pageWeb");
}
var KINDS, GAP, JOIN, confirmTrail, STEPS2, PEOPLE, when;
var init_webTrail = __esm({
  "api/_lib/newsletter/webTrail.js"() {
    init_layout();
    init_guideVisits();
    KINDS = { page: "Entr\xF3 en", video: "Abri\xF3 el v\xEDdeo", play: "Empez\xF3 a ver", progress: "Va por el", done: "Termin\xF3 de ver", search: "Us\xF3 el buscador", click: "Puls\xF3", leave: "Sali\xF3 o cambi\xF3 de pesta\xF1a" };
    GAP = 30 * 60;
    JOIN = "Hacerme miembro%";
    __name(openTrail, "openTrail");
    confirmTrail = /* @__PURE__ */ __name((pool2, requestId, subscriberId) => pool2.query("UPDATE web_trails SET subscriber_id = $2, request_id = NULL WHERE request_id = $1", [requestId, subscriberId]), "confirmTrail");
    STEPS2 = `SELECT s.*, coalesce('s' || t.subscriber_id, 'r' || t.request_id) p, extract(epoch FROM s.at - lag(s.at) OVER w) gap, lag(s.kind) OVER w prev
  FROM web_steps s JOIN web_trails t ON t.id = s.trail WINDOW w AS (PARTITION BY coalesce('s' || t.subscriber_id, 'r' || t.request_id) ORDER BY s.at, s.id)`;
    PEOPLE = `SELECT DISTINCT ON (1) coalesce('s' || t.subscriber_id, 'r' || t.request_id) p, t.subscriber_id, t.request_id, coalesce(u.email, r.email) email, coalesce(u.first_name, r.first_name) first_name, t.device, t.os, t.at
  FROM web_trails t LEFT JOIN subscribers u ON u.id = t.subscriber_id LEFT JOIN newsletter_requests r ON r.id = t.request_id ORDER BY 1, t.at`;
    when = /* @__PURE__ */ __name((c, f = "DD/MM/YYYY HH24:MI") => `to_char(${c} AT TIME ZONE 'Europe/Madrid', '${f}')`, "when");
    __name(duration, "duration");
    __name(toVisits, "toVisits");
    __name(makeWebTrailView, "makeWebTrailView");
  }
});

// api/_lib/origins.js
var ORIGINS;
var init_origins = __esm({
  "api/_lib/origins.js"() {
    ORIGINS = /^https:\/\/(www\.)?capacero3d\.com$/;
  }
});

// api/_lib/campaigns/store.js
var store_exports = {};
__export(store_exports, {
  GUIDE_KEY: () => GUIDE_KEY,
  LIVE: () => LIVE,
  MIME: () => MIME,
  campaignId: () => campaignId,
  campaignsHandler: () => campaignsHandler,
  countStep: () => countStep,
  guideSwitch: () => guideSwitch
});
async function guideSwitch(pool2) {
  const { rows: [r] } = await pool2.query("SELECT value FROM settings WHERE key = $1", [GUIDE_KEY]);
  return { d: r?.value?.d !== false, m: r?.value?.m !== false };
}
async function live(pool2, res) {
  const [{ rows }, guide2] = await Promise.all([
    pool2.query(`SELECT c.id, c.design, c.rules FROM web_campaigns c WHERE ${LIVE} ORDER BY c.activated_at DESC NULLS LAST, c.id DESC LIMIT 20`),
    guideSwitch(pool2)
  ]);
  res.setHeader("Cache-Control", "public, max-age=0, s-maxage=60");
  return res.status(200).json({ list: rows.map(readRow), guide: guide2 });
}
async function file(pool2, req, res, name) {
  const [, id, ext] = /^([a-f0-9]{24})\.(\w{3,4})$/.exec(name) || [];
  const { rows: [f] } = id && Object.hasOwn(MIME, ext) ? await pool2.query("SELECT bytes, ext FROM web_campaign_media WHERE id = $1 AND ext = $2", [id, ext]) : { rows: [] };
  if (!f) return res.status(404).setHeader("Content-Type", "text/plain; charset=utf-8").send("No existe");
  res.setHeader("Content-Type", MIME[f.ext]);
  res.setHeader("Cache-Control", "public, max-age=31536000, s-maxage=31536000, immutable");
  res.setHeader("Content-Security-Policy", "default-src 'none'; sandbox");
  res.setHeader("Accept-Ranges", "bytes");
  const size = f.bytes.length, m = /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range || ""));
  if (m && (m[1] || m[2])) {
    const from = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2])), to = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
    if (from > to) return res.status(416).setHeader("Content-Range", `bytes */${size}`).end();
    res.setHeader("Content-Range", `bytes ${from}-${to}/${size}`);
    res.setHeader("Content-Length", to - from + 1);
    return res.status(206).send(f.bytes.subarray(from, to + 1));
  }
  res.setHeader("Content-Length", size);
  return res.status(200).send(f.bytes);
}
async function count(pool2, req, res) {
  if (req.method !== "POST") return res.status(405).end();
  if (!ORIGINS.test(String(req.headers.origin || ""))) return res.status(403).end();
  const { id, step, device } = req.body && typeof req.body === "object" && req.body || {};
  if (!campaignId(id) || !["view", "click", "close"].includes(step)) return res.status(400).end();
  if (!isBot(req.headers["user-agent"])) await countStep(pool2, campaignId(id), step, device);
  return res.status(204).end();
}
async function campaignsHandler(req, res, route, { pool: pool2 }) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Robots-Tag", "noindex");
  res.setHeader("X-Content-Type-Options", "nosniff");
  const sub = route.replace(/^avisos\/?/, "");
  try {
    if (sub === "cuenta") return await count(pool2, req, res);
    if (req.method !== "GET" && req.method !== "HEAD") return res.status(405).end();
    if (sub === "activos") return await live(pool2, res);
    if (sub.startsWith("m/")) return await file(pool2, req, res, sub.slice(2));
    return res.status(404).json({ ok: false });
  } catch (err) {
    console.error("campaigns error:", err);
    res.setHeader("Cache-Control", "no-store");
    return res.status(500).json({ ok: false });
  }
}
var MIME, campaignId, TODAY, LIVE, countStep, GUIDE_KEY, readRow;
var init_store = __esm({
  "api/_lib/campaigns/store.js"() {
    init_model();
    init_join();
    init_origins();
    MIME = { jpg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif", mp4: "video/mp4", webm: "video/webm" };
    campaignId = /* @__PURE__ */ __name((v) => /^[1-9]\d{0,14}$/.test(String(v ?? "")) ? String(v) : null, "campaignId");
    TODAY = `(now() AT TIME ZONE 'Europe/Madrid')::date`;
    LIVE = `c.active AND c.deleted_at IS NULL AND (c.starts_on IS NULL OR c.starts_on <= ${TODAY}) AND (c.ends_on IS NULL OR c.ends_on >= ${TODAY})`;
    countStep = /* @__PURE__ */ __name((pool2, id, step, device = "") => pool2.query(
      `INSERT INTO web_campaign_stats (campaign_id, day, step, device, n) SELECT id, ${TODAY}, $2, $3, 1 FROM web_campaigns WHERE id = $1
   ON CONFLICT (campaign_id, day, step, device) DO UPDATE SET n = web_campaign_stats.n + 1`,
      [id, step, device === "d" || device === "m" ? device : ""]
    ), "countStep");
    GUIDE_KEY = "guide_popup";
    __name(guideSwitch, "guideSwitch");
    readRow = /* @__PURE__ */ __name((r) => ({ id: String(r.id), design: cleanDesign(r.design), rules: cleanRules(r.rules) }), "readRow");
    __name(live, "live");
    __name(file, "file");
    __name(count, "count");
    __name(campaignsHandler, "campaignsHandler");
  }
});

// api/_lib/dieta/nutrition.js
function knownValue(food, key) {
  const e = food?.nutrients?.[key];
  if (!e || e.q === "unknown" || e.v == null) return null;
  const v = Number(e.v);
  return Number.isFinite(v) && v >= 0 ? v : null;
}
function itemGrams(item2, food) {
  if (food?.basis === "100ml") {
    if (item2.ml != null) return Number(item2.ml);
    if (item2.g != null && food.density_g_ml) return Number(item2.g) / Number(food.density_g_ml);
    return null;
  }
  if (item2.g != null && Number.isFinite(Number(item2.g))) return Number(item2.g);
  if (item2.units != null && food?.unit_g) return Number(item2.units) * Number(food.unit_g);
  if (item2.ml != null && food?.density_g_ml) return Number(item2.ml) * Number(food.density_g_ml);
  return null;
}
function computeItems(items, foods) {
  const out = {};
  for (const n of NUTRIENTS) out[n.key] = { value: 0, complete: true, missing: [] };
  for (const it of items) {
    const food = foods[it.food];
    const grams = itemGrams(it, food);
    const name = food?.name || it.food;
    for (const n of NUTRIENTS) {
      const per100 = food && grams != null ? knownValue(food, n.key) : null;
      if (per100 == null) {
        out[n.key].complete = false;
        out[n.key].missing.push(grams == null ? `${name} (sin peso comestible)` : name);
      } else {
        out[n.key].value += per100 * grams / 100;
      }
    }
  }
  out.salt = { value: saltFromSodiumMg(out.sodium.value), complete: out.sodium.complete, missing: out.sodium.missing };
  return out;
}
function checkRestrictions(items, foods, profile = {}) {
  const violations = [];
  const pending = [];
  const excluded = /* @__PURE__ */ new Set(["kiwi", ...(profile.excluded || []).map((s) => String(s).toLowerCase())]);
  const milk = profile.milk_status || "unknown";
  for (const it of items) {
    const f = foods[it.food];
    if (!f) {
      pending.push(`${it.food}: alimento no encontrado`);
      continue;
    }
    const tags = [f.slug, f.name, ...f.allergens || []].map((s) => String(s).toLowerCase());
    for (const ex of excluded) {
      if (tags.some((t) => t === ex || t.includes(ex))) violations.push(`${f.name}: contiene \xAB${ex}\xBB, excluido`);
    }
    if (f.dairy && f.dairy !== "none") {
      if (milk === "milk_protein_allergy") violations.push(`${f.name}: l\xE1cteo y consta alergia a prote\xEDnas de leche`);
      else if (milk === "unknown") pending.push(`${f.name}: l\xE1cteo pendiente de aclarar si es lactosa o alergia a prote\xEDnas de leche`);
      else if (milk === "lactose_intolerance" && f.dairy === "with_lactose") violations.push(`${f.name}: contiene lactosa`);
      else if (milk === "lactose_intolerance" && f.dairy === "unknown") pending.push(`${f.name}: no consta si es sin lactosa`);
    }
    if (f.allergen_status !== "known") pending.push(`${f.name}: al\xE9rgenos sin comprobar en etiqueta`);
  }
  const warnings = [];
  for (const it of items) {
    const f = foods[it.food];
    if (!f) continue;
    const na = knownValue(f, "sodium");
    const sat = knownValue(f, "satfat");
    if (na != null && na >= 600) warnings.push(`${f.name}: alto en sal`);
    if (sat != null && sat >= 5 && !["grasas", "frutos secos"].includes(f.category)) warnings.push(`${f.name}: alto en grasa saturada`);
  }
  return { violations, pending, warnings };
}
function madridDate(d = /* @__PURE__ */ new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}
function addDays2(ymd, n) {
  const [y, m, d] = ymd.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return t.toISOString().slice(0, 10);
}
function weekStart(ymd) {
  const [y, m, d] = ymd.split("-").map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return addDays2(ymd, -((dow + 6) % 7));
}
var NUTRIENTS, QUALITIES, saltFromSodiumMg, DEFAULT_TOLERANCES, isYmd;
var init_nutrition = __esm({
  "api/_lib/dieta/nutrition.js"() {
    NUTRIENTS = [
      { key: "kcal", label: "Energ\xEDa", unit: "kcal", core: true, group: "macro" },
      { key: "protein", label: "Prote\xEDna", unit: "g", core: true, group: "macro" },
      { key: "carbs", label: "Hidratos de carbono", unit: "g", core: true, group: "macro" },
      { key: "fat", label: "Grasa total", unit: "g", core: true, group: "macro" },
      { key: "satfat", label: "Grasa saturada", unit: "g", core: true, group: "macro" },
      { key: "fiber", label: "Fibra", unit: "g", core: true, group: "macro", ref: 25 },
      { key: "sugars", label: "Az\xFAcares totales", unit: "g", core: false, group: "macro" },
      { key: "sodium", label: "Sodio", unit: "mg", core: true, group: "macro" },
      { key: "epadha", label: "Omega 3 (EPA+DHA)", unit: "g", core: false, group: "macro", d: 2, ref: 0.25 },
      { key: "calcium", label: "Calcio", unit: "mg", group: "mineral", ref: 800 },
      { key: "iron", label: "Hierro", unit: "mg", group: "mineral", ref: 14 },
      { key: "magnesium", label: "Magnesio", unit: "mg", group: "mineral", ref: 375 },
      { key: "phosphorus", label: "F\xF3sforo", unit: "mg", group: "mineral", ref: 700 },
      { key: "potassium", label: "Potasio", unit: "mg", group: "mineral", ref: 2e3 },
      { key: "zinc", label: "Zinc", unit: "mg", group: "mineral", ref: 10 },
      { key: "selenium", label: "Selenio", unit: "\xB5g", group: "mineral", ref: 55 },
      { key: "iodine", label: "Yodo", unit: "\xB5g", group: "mineral", ref: 150 },
      { key: "vitA", label: "Vitamina A (RAE)", unit: "\xB5g", group: "vitamina", ref: 800 },
      { key: "vitC", label: "Vitamina C", unit: "mg", group: "vitamina", ref: 80 },
      { key: "vitD", label: "Vitamina D", unit: "\xB5g", group: "vitamina", ref: 5 },
      { key: "vitE", label: "Vitamina E", unit: "mg", group: "vitamina", ref: 12 },
      { key: "vitK", label: "Vitamina K", unit: "\xB5g", group: "vitamina", ref: 75 },
      { key: "vitB1", label: "Tiamina (B1)", unit: "mg", group: "vitamina", ref: 1.1, d: 2 },
      { key: "vitB2", label: "Riboflavina (B2)", unit: "mg", group: "vitamina", ref: 1.4, d: 2 },
      { key: "vitB3", label: "Niacina (B3)", unit: "mg", group: "vitamina", ref: 16 },
      { key: "vitB6", label: "Vitamina B6", unit: "mg", group: "vitamina", ref: 1.4, d: 2 },
      { key: "folate", label: "Folato", unit: "\xB5g", group: "vitamina", ref: 200 },
      { key: "vitB12", label: "Vitamina B12", unit: "\xB5g", group: "vitamina", ref: 2.5, d: 2 }
    ];
    QUALITIES = ["available", "estimated", "zero", "trace", "unknown"];
    saltFromSodiumMg = /* @__PURE__ */ __name((mg) => mg == null ? null : mg * 2.5 / 1e3, "saltFromSodiumMg");
    __name(knownValue, "knownValue");
    __name(itemGrams, "itemGrams");
    __name(computeItems, "computeItems");
    __name(checkRestrictions, "checkRestrictions");
    DEFAULT_TOLERANCES = {
      kcalPct: 5,
      proteinAbsG: 5,
      carbsPct: 10,
      carbsAbsG: 5,
      fatPct: 10,
      fatAbsG: 3
    };
    __name(madridDate, "madridDate");
    __name(addDays2, "addDays");
    __name(weekStart, "weekStart");
    isYmd = /* @__PURE__ */ __name((s) => {
      if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
      const d = /* @__PURE__ */ new Date(s + "T00:00:00Z");
      return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
    }, "isYmd");
  }
});

// api/_lib/dieta/menu.js
function buildWeek(weekStartYmd, recipes, addDays3) {
  const days = {};
  WEEK_TEMPLATE.forEach(([d, c, ce], i) => {
    const date = addDays3(weekStartYmd, i);
    const slugs = { desayuno: d, mediamanana: "mediamanana", comida: c, merienda: "merienda", cena: ce };
    days[date] = {
      meals: SLOT_ORDER.map((slot) => {
        const r = recipes[slugs[slot]];
        return { id: `${date}-${slot}`, slot, recipe: r.slug, name: r.name, items: r.ingredients, locked: false };
      })
    };
  });
  return { days };
}
var I, U, ML, R, SEED_RECIPES, WEEK_TEMPLATE, SLOT_ORDER;
var init_menu = __esm({
  "api/_lib/dieta/menu.js"() {
    I = /* @__PURE__ */ __name((food, g) => ({ food, g }), "I");
    U = /* @__PURE__ */ __name((food, units) => ({ food, units }), "U");
    ML = /* @__PURE__ */ __name((food, ml) => ({ food, ml }), "ML");
    R = /* @__PURE__ */ __name((slug, name, slot, ingredients, prep, active_minutes, tags = []) => ({ slug, name, slot, ingredients, prep, active_minutes, tags, servings: 1 }), "R");
    SEED_RECIPES = [
      R("desayuno-a", "Avena con leche y pl\xE1tano", "desayuno", [ML("leche-desnatada-sin-lactosa", 250), I("avena-copos", 45), I("platano", 100)], "Calienta la leche con la avena 3-4 min (o microondas 2 min) y a\xF1ade el pl\xE1tano en rodajas. Canela opcional.", 5, ["r\xE1pido", "microondas", "sin-cocinar"]),
      R("desayuno-b", "Tostada de pan integral con tomate y leche", "desayuno", [ML("leche-desnatada-sin-lactosa", 250), I("pan-integral", 70), I("tomate", 80), I("aceite-oliva", 5)], "Tuesta el pan, ralla el tomate encima y a\xF1ade el aceite medido. Leche aparte.", 5, ["r\xE1pido", "sin-cocinar"]),
      R("desayuno-soja-a", "Avena con bebida de soja y pl\xE1tano", "desayuno", [ML("bebida-soja-enriquecida", 250), I("avena-copos", 45), I("platano", 100)], "Igual que el desayuno A con bebida de soja sin az\xFAcar enriquecida (comprueba en la etiqueta calcio, B12, D y yodo).", 5, ["r\xE1pido", "microondas", "sin-l\xE1cteos"]),
      R("mediamanana", "Fruta y yogur natural", "mediamanana", [I("manzana", 150), I("yogur-natural-sin-lactosa", 125)], "Fruta entera troceada con el yogur natural sin az\xFAcar. Puedes tomarlo entre las 11:00 y las 13:00 (no se duplica).", 2, ["r\xE1pido", "t\xE1per", "sin-cocinar"]),
      R("mediamanana-sin-lacteos", "Fruta", "mediamanana", [I("manzana", 150)], "Fruta entera.", 1, ["r\xE1pido", "t\xE1per", "sin-cocinar", "sin-l\xE1cteos"]),
      R("merienda", "Fruta y frutos secos", "merienda", [I("naranja", 150), I("nueces", 15)], "Fruta entera y frutos secos sin sal.", 1, ["r\xE1pido", "t\xE1per", "sin-cocinar"]),
      // Comidas
      R("comida-pollo-arroz", "Pollo con arroz y verduras", "comida", [I("pollo-pechuga", 150), I("arroz", 60), I("calabacin", 150), I("zanahoria", 100), I("aceite-oliva", 10)], "Dora el pollo en dados con 5 g de aceite, saltea la verdura troceada y a\xF1ade el arroz cocido aparte. Aceite restante en crudo.", 20, ["t\xE1per"]),
      R("comida-lentejas", "Lentejas con arroz y verduras", "comida", [I("lentejas-cocidas", 180), I("arroz", 40), I("zanahoria", 100), I("judias-verdes", 150), I("aceite-oliva", 10)], "Calienta las lentejas ya cocidas con la verdura cocida y el arroz cocido; aceite al final.", 15, ["t\xE1per", "legumbre"]),
      R("comida-garbanzos", "Garbanzos con arroz y verduras", "comida", [I("garbanzos-cocidos", 180), I("arroz", 40), I("calabacin", 150), I("zanahoria", 100), I("aceite-oliva", 10)], "Rehoga la verdura con el aceite, a\xF1ade garbanzos escurridos y arroz cocido.", 15, ["t\xE1per", "legumbre"]),
      R("comida-pollo-pasta", "Pollo con pasta integral y tomate", "comida", [I("pollo-pechuga", 150), I("pasta-integral", 70), I("tomate-triturado", 150), I("zanahoria", 100), I("aceite-oliva", 10)], "Cuece la pasta, dora el pollo con la zanahoria rallada y el aceite, a\xF1ade el tomate y mezcla.", 20, ["t\xE1per"]),
      R("comida-alubias", "Alubias con arroz y verduras", "comida", [I("alubias-cocidas", 180), I("arroz", 40), I("judias-verdes", 150), I("zanahoria", 100), I("aceite-oliva", 10)], "Calienta alubias escurridas con verdura cocida y arroz cocido.", 15, ["t\xE1per", "legumbre"]),
      R("comida-lomo-patata", "Lomo de cerdo con patata y verduras", "comida", [I("lomo-cerdo-magro", 150), I("patata", 250), I("judias-verdes", 150), I("calabacin", 100), I("aceite-oliva", 10)], "Lomo a la plancha o al horno con patata en gajos y verdura; aceite medido.", 25, ["horno"]),
      // Cenas
      R("cena-tortilla-patata", "Tortilla de 2 huevos con patata y calabac\xEDn", "cena", [U("huevo-m", 2), I("patata", 180), I("calabacin", 250), I("aceite-oliva", 5)], "Cuece (o microondas) la patata y el calabac\xEDn, bate los huevos y cuaja en sart\xE9n con el aceite.", 20, []),
      R("cena-pescado-patata", "Pescado blanco con patata y verduras", "cena", [I("pescado-blanco", 180), I("patata", 200), I("calabacin", 150), I("zanahoria", 100), I("aceite-oliva", 10)], "Pescado al horno o al vapor; patata y verdura cocidas; aceite en crudo.", 15, ["horno"]),
      R("cena-sardinas-pan", "Sardinas con pan integral y ensalada", "cena", [I("sardinas-escurridas", 100), I("pan-integral", 60), I("tomate", 150), I("hojas-verdes", 100), I("aceite-oliva", 5)], "Escurre las sardinas y prepara ensalada de tomate y hojas con el aceite. Revisa sal y aceite de la conserva real.", 5, ["r\xE1pido", "sin-cocinar"]),
      R("cena-crema-hummus", "Crema de calabaza con hummus y pan", "cena", [I("calabaza", 250), I("patata", 150), I("hummus", 100), I("pan-integral", 50), I("aceite-oliva", 5)], "Cuece calabaza y patata y tritura con el aceite. Hummus sobre el pan. La grasa del hummus va en su propia ficha.", 20, ["t\xE1per"]),
      R("cena-sardinas-patata", "Sardinas con patata y verduras", "cena", [I("sardinas-escurridas", 100), I("patata", 200), I("judias-verdes", 150), I("zanahoria", 100), I("aceite-oliva", 5)], "Patata y verdura cocidas, sardinas escurridas por encima.", 15, []),
      R("cena-tortilla-judias", "Tortilla de 2 huevos con jud\xEDas verdes y patata", "cena", [U("huevo-m", 2), I("judias-verdes", 250), I("patata", 180), I("aceite-oliva", 5)], "Cuece jud\xEDas y patata y cuaja la tortilla con el aceite.", 20, []),
      R("cena-arroz-guisantes", "Arroz con guisantes, verduras y queso fresco", "cena", [I("arroz", 50), I("guisantes-cocidos", 100), I("zanahoria", 100), I("calabacin", 150), I("queso-fresco-sin-lactosa", 100), I("aceite-oliva", 5)], "Saltea la verdura, mezcla con arroz cocido y guisantes; queso fresco al final.", 20, [])
    ];
    WEEK_TEMPLATE = [
      ["desayuno-a", "comida-pollo-arroz", "cena-tortilla-patata"],
      ["desayuno-b", "comida-lentejas", "cena-pescado-patata"],
      ["desayuno-a", "comida-garbanzos", "cena-sardinas-pan"],
      ["desayuno-b", "comida-pollo-pasta", "cena-crema-hummus"],
      ["desayuno-a", "comida-alubias", "cena-sardinas-patata"],
      ["desayuno-b", "comida-lentejas", "cena-tortilla-judias"],
      ["desayuno-a", "comida-lomo-patata", "cena-arroz-guisantes"]
    ];
    SLOT_ORDER = ["desayuno", "mediamanana", "comida", "merienda", "cena"];
    __name(buildWeek, "buildWeek");
  }
});

// api/_lib/dieta/data/foods.js
var foods_default;
var init_foods = __esm({
  "api/_lib/dieta/data/foods.js"() {
    foods_default = [{ "slug": "leche-desnatada-sin-lactosa", "name": "Leche desnatada sin lactosa", "state": "l\xEDquido", "category": "l\xE1cteos", "basis": "100g", "allergens": [], "allergen_status": "unknown", "dairy": "lactose_free", "q": "estimated", "n": { "kcal": 34, "protein": 3.37, "fat": 0.08, "satfat": 0.051, "fiber": 0, "sugars": 5.09, "sodium": 42, "potassium": 156, "calcium": 122, "iron": 0.03, "magnesium": 11, "phosphorus": 101, "zinc": 0.42, "selenium": 3.1, "vitA": 2, "vitC": 0, "vitD": 0, "vitE": 0.01, "vitK": 0, "vitB1": 0.045, "vitB2": 0.182, "vitB3": 0.094, "vitB6": 0.037, "folate": 5, "vitB12": 0.5, "carbs": 4.96, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26 \xB7 estimado por alimento similar: leche desnatada normal (la versi\xF3n sin lactosa solo cambia el az\xFAcar)", "source_id": "NDB 1151", "source_version": "SR26 (2013)", "usda_name": "Milk, nonfat, fluid, without added vitamin A and vitamin D (fat free or skim)", "density_g_ml": 1.036 }, { "slug": "leche-semidesnatada-sin-lactosa", "name": "Leche semidesnatada sin lactosa", "state": "l\xEDquido", "category": "l\xE1cteos", "basis": "100g", "allergens": [], "allergen_status": "unknown", "dairy": "lactose_free", "q": "estimated", "n": { "kcal": 50, "protein": 3.3, "fat": 1.98, "satfat": 1.257, "fiber": 0, "sugars": 5.06, "sodium": 47, "potassium": 140, "calcium": 120, "iron": 0.02, "magnesium": 11, "phosphorus": 92, "zinc": 0.48, "selenium": 2.5, "vitA": 28, "vitC": 0.2, "vitD": 0, "vitE": 0.03, "vitK": 0.2, "vitB1": 0.039, "vitB2": 0.185, "vitB3": 0.092, "vitB6": 0.038, "folate": 5, "vitB12": 0.53, "carbs": 4.8, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26 \xB7 estimado por alimento similar: leche semidesnatada normal", "source_id": "NDB 1174", "source_version": "SR26 (2013)", "usda_name": "Milk, reduced fat, fluid, 2% milkfat, without added vitamin A and vitamin D", "density_g_ml": 1.04 }, { "slug": "bebida-soja-enriquecida", "name": "Bebida de soja sin az\xFAcar con calcio", "state": "l\xEDquido", "category": "l\xE1cteos", "basis": "100g", "allergens": ["soja"], "allergen_status": "unknown", "dairy": "none", "q": "available", "n": { "kcal": 33, "protein": 2.86, "fat": 1.61, "satfat": 0.206, "fiber": 0.5, "sugars": 0.41, "sodium": 37, "potassium": 120, "calcium": 124, "iron": 0.46, "magnesium": 16, "phosphorus": 32, "vitC": 0, "vitD": 1.2, "vitB1": 0.154, "vitB2": 0.207, "vitB3": 0.165, "vitB6": 0.049, "vitB12": 1.11, "carbs": 1.24 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 16222", "source_version": "SR26 (2013)", "usda_name": "Soymilk (all flavors), unsweetened, with added calcium, vitamins A and D", "density_g_ml": 1.027 }, { "slug": "yogur-natural-sin-lactosa", "name": "Yogur natural desnatado sin lactosa", "state": "yogur", "category": "l\xE1cteos", "basis": "100g", "allergens": [], "allergen_status": "unknown", "dairy": "lactose_free", "q": "estimated", "n": { "kcal": 56, "protein": 5.73, "fat": 0.18, "satfat": 0.116, "fiber": 0, "sugars": 7.68, "sodium": 77, "potassium": 255, "calcium": 199, "iron": 0.09, "magnesium": 19, "phosphorus": 157, "zinc": 0.97, "selenium": 3.6, "vitA": 2, "vitC": 0.9, "vitD": 0, "vitE": 0, "vitK": 0.2, "vitB1": 0.048, "vitB2": 0.234, "vitB3": 0.124, "vitB6": 0.053, "folate": 12, "vitB12": 0.61, "carbs": 7.68, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26 \xB7 estimado por alimento similar: yogur natural desnatado normal", "source_id": "NDB 1118", "source_version": "SR26 (2013)", "usda_name": "Yogurt, plain, skim milk, 13 grams protein per 8 ounce" }, { "slug": "yogur-griego-desnatado", "name": "Yogur griego natural desnatado", "state": "yogur", "category": "l\xE1cteos", "basis": "100g", "allergens": [], "allergen_status": "unknown", "dairy": "with_lactose", "q": "available", "n": { "kcal": 59, "protein": 10.19, "fat": 0.39, "satfat": 0.117, "fiber": 0, "sugars": 3.24, "sodium": 36, "potassium": 141, "calcium": 110, "iron": 0.07, "magnesium": 11, "phosphorus": 135, "zinc": 0.52, "selenium": 9.7, "vitA": 1, "vitC": 0, "vitD": 0, "vitE": 0.01, "vitK": 0, "vitB1": 0.023, "vitB2": 0.278, "vitB3": 0.208, "vitB6": 0.063, "folate": 7, "vitB12": 0.75, "carbs": 3.6, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 1256", "source_version": "SR26 (2013)", "usda_name": "Yogurt, Greek, plain, nonfat" }, { "slug": "queso-fresco-sin-lactosa", "name": "Queso fresco sin lactosa", "state": "queso", "category": "l\xE1cteos", "basis": "100g", "allergens": [], "allergen_status": "unknown", "dairy": "lactose_free", "q": "estimated", "n": { "kcal": 299, "protein": 18.09, "fat": 23.82, "satfat": 12.94, "fiber": 0, "sugars": 2.32, "sodium": 751, "potassium": 129, "calcium": 566, "iron": 0.2, "magnesium": 24, "phosphorus": 385, "zinc": 2.58, "selenium": 19.3, "vitA": 224, "vitC": 0, "vitD": 2.7, "vitE": 0.37, "vitK": 1, "vitB1": 0.042, "vitB2": 0.173, "vitB3": 0.027, "vitB6": 0.076, "folate": 7, "vitB12": 1.68, "carbs": 2.98, "epadha": 0.011 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26 \xB7 estimado por alimento similar: queso fresco normal", "source_id": "NDB 1228", "source_version": "SR26 (2013)", "usda_name": "Cheese, fresh, queso fresco" }, { "slug": "requeson", "name": "Reques\xF3n", "state": "queso", "category": "l\xE1cteos", "basis": "100g", "allergens": [], "allergen_status": "unknown", "dairy": "with_lactose", "q": "available", "n": { "kcal": 138, "protein": 11.39, "fat": 7.91, "satfat": 4.927, "fiber": 0, "sugars": 0.31, "sodium": 99, "potassium": 125, "calcium": 272, "iron": 0.44, "magnesium": 15, "phosphorus": 183, "zinc": 1.34, "selenium": 16.7, "vitA": 107, "vitC": 0, "vitD": 0.1, "vitE": 0.07, "vitK": 0.7, "vitB1": 0.021, "vitB2": 0.185, "vitB3": 0.078, "vitB6": 0.02, "folate": 13, "vitB12": 0.29, "carbs": 5.14, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 1037", "source_version": "SR26 (2013)", "usda_name": "Cheese, ricotta, part skim milk" }, { "slug": "queso-batido", "name": "Queso fresco batido 0 % (tipo cottage desnatado)", "state": "queso", "category": "l\xE1cteos", "basis": "100g", "allergens": [], "allergen_status": "unknown", "dairy": "with_lactose", "q": "available", "n": { "kcal": 72, "protein": 10.34, "fat": 0.29, "satfat": 0.169, "fiber": 0, "sugars": 1.85, "sodium": 372, "potassium": 137, "calcium": 86, "iron": 0.15, "magnesium": 11, "phosphorus": 190, "zinc": 0.47, "selenium": 9.4, "vitA": 2, "vitC": 0, "vitD": 0, "vitE": 0.01, "vitK": 0, "vitB1": 0.023, "vitB2": 0.226, "vitB3": 0.144, "vitB6": 0.016, "folate": 9, "vitB12": 0.46, "carbs": 6.66, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 1014", "source_version": "SR26 (2013)", "usda_name": "Cheese, cottage, nonfat, uncreamed, dry, large or small curd" }, { "slug": "mozzarella", "name": "Mozzarella semidesnatada", "state": "queso", "category": "l\xE1cteos", "basis": "100g", "allergens": [], "allergen_status": "unknown", "dairy": "with_lactose", "q": "available", "n": { "kcal": 254, "protein": 24.26, "fat": 15.92, "satfat": 10.114, "fiber": 0, "sugars": 1.13, "sodium": 619, "potassium": 84, "calcium": 782, "iron": 0.22, "magnesium": 23, "phosphorus": 463, "zinc": 2.76, "selenium": 14.4, "vitA": 127, "vitC": 0, "vitD": 0.3, "vitE": 0.14, "vitK": 1.6, "vitB1": 0.018, "vitB2": 0.303, "vitB3": 0.105, "vitB6": 0.07, "folate": 9, "vitB12": 0.82, "carbs": 2.77, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 1028", "source_version": "SR26 (2013)", "usda_name": "Cheese, mozzarella, part skim milk" }, { "slug": "avena-copos", "name": "Copos de avena", "state": "seco", "category": "cereales", "basis": "100g", "allergens": ["gluten"], "allergen_status": "unknown", "dairy": "none", "q": "available", "n": { "kcal": 379, "protein": 13.15, "fat": 6.52, "satfat": 1.11, "fiber": 10.1, "sugars": 0.99, "sodium": 6, "potassium": 362, "calcium": 52, "iron": 4.25, "magnesium": 138, "phosphorus": 410, "zinc": 3.64, "selenium": 28.9, "vitA": 0, "vitC": 0, "vitD": 0, "vitE": 0.42, "vitK": 2, "vitB1": 0.46, "vitB2": 0.155, "vitB3": 1.125, "vitB6": 0.1, "folate": 32, "vitB12": 0, "carbs": 57.6, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 8120", "source_version": "SR26 (2013)", "usda_name": "Cereals, oats, regular and quick, not fortified, dry" }, { "slug": "pan-integral", "name": "Pan integral", "state": "pan", "category": "cereales", "basis": "100g", "allergens": ["gluten"], "allergen_status": "unknown", "dairy": "none", "q": "available", "n": { "kcal": 252, "protein": 12.45, "fat": 3.5, "satfat": 0.722, "fiber": 6, "sugars": 4.34, "sodium": 455, "potassium": 254, "calcium": 161, "iron": 2.47, "magnesium": 75, "phosphorus": 212, "zinc": 1.77, "selenium": 25.7, "vitA": 0, "vitC": 0, "vitD": 0, "vitE": 2.66, "vitK": 7.8, "vitB1": 0.394, "vitB2": 0.167, "vitB3": 4.438, "vitB6": 0.215, "folate": 42, "vitB12": 0, "carbs": 36.71, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 18075", "source_version": "SR26 (2013)", "usda_name": "Bread, whole-wheat, commercially prepared" }, { "slug": "pan-centeno", "name": "Pan de centeno", "state": "pan", "category": "cereales", "basis": "100g", "allergens": ["gluten"], "allergen_status": "unknown", "dairy": "none", "q": "available", "n": { "kcal": 259, "protein": 8.5, "fat": 3.3, "satfat": 0.626, "fiber": 5.8, "sugars": 3.85, "sodium": 603, "potassium": 166, "calcium": 73, "iron": 2.83, "magnesium": 40, "phosphorus": 125, "zinc": 1.14, "selenium": 30.9, "vitA": 0, "vitC": 0.4, "vitD": 0, "vitE": 0.33, "vitK": 1.2, "vitB1": 0.434, "vitB2": 0.335, "vitB3": 3.805, "vitB6": 0.075, "folate": 110, "vitB12": 0, "carbs": 42.5, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 18060", "source_version": "SR26 (2013)", "usda_name": "Bread, rye" }, { "slug": "pan-pita-integral", "name": "Pan de pita integral", "state": "pan", "category": "cereales", "basis": "100g", "allergens": ["gluten"], "allergen_status": "unknown", "dairy": "none", "q": "available", "n": { "kcal": 266, "protein": 9.8, "fat": 2.6, "satfat": 0.41, "fiber": 7.4, "sugars": 0.82, "sodium": 444, "potassium": 170, "calcium": 15, "iron": 3.06, "magnesium": 69, "phosphorus": 180, "zinc": 1.52, "selenium": 44, "vitA": 0, "vitC": 0, "vitD": 0, "vitE": 0.61, "vitK": 1.4, "vitB1": 0.339, "vitB2": 0.08, "vitB3": 2.84, "vitB6": 0.265, "folate": 35, "vitB12": 0, "carbs": 47.6, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 18042", "source_version": "SR26 (2013)", "usda_name": "Bread, pita, whole-wheat" }, { "slug": "arroz", "name": "Arroz blanco", "state": "seco", "category": "cereales", "basis": "100g", "allergens": [], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 365, "protein": 7.13, "fat": 0.66, "satfat": 0.18, "fiber": 1.3, "sugars": 0.12, "sodium": 5, "potassium": 115, "calcium": 28, "iron": 0.8, "magnesium": 25, "phosphorus": 115, "zinc": 1.09, "selenium": 15.1, "vitA": 0, "vitC": 0, "vitD": 0, "vitE": 0.11, "vitK": 0.1, "vitB1": 0.07, "vitB2": 0.049, "vitB3": 1.6, "vitB6": 0.164, "folate": 8, "vitB12": 0, "carbs": 78.65, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 20444", "source_version": "SR26 (2013)", "usda_name": "Rice, white, long-grain, regular, raw, unenriched" }, { "slug": "arroz-integral", "name": "Arroz integral", "state": "seco", "category": "cereales", "basis": "100g", "allergens": [], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 370, "protein": 7.94, "fat": 2.92, "satfat": 0.584, "fiber": 3.5, "sugars": 0.85, "sodium": 7, "potassium": 223, "calcium": 23, "iron": 1.47, "magnesium": 143, "phosphorus": 333, "zinc": 2.02, "selenium": 23.4, "vitA": 0, "vitC": 0, "vitD": 0, "vitE": 1.2, "vitK": 1.9, "vitB1": 0.401, "vitB2": 0.093, "vitB3": 5.091, "vitB6": 0.509, "folate": 20, "vitB12": 0, "carbs": 73.74, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 20036", "source_version": "SR26 (2013)", "usda_name": "Rice, brown, long-grain, raw" }, { "slug": "pasta-integral", "name": "Pasta integral", "state": "seca", "category": "cereales", "basis": "100g", "allergens": ["gluten"], "allergen_status": "unknown", "dairy": "none", "q": "available", "n": { "kcal": 348, "protein": 14.63, "fat": 1.4, "satfat": 0.258, "fiber": 8.3, "sodium": 8, "potassium": 215, "calcium": 40, "iron": 3.63, "magnesium": 143, "phosphorus": 258, "zinc": 2.37, "vitA": 0, "vitC": 0, "vitD": 0, "vitB1": 0.488, "vitB2": 0.143, "vitB3": 5.13, "vitB6": 0.223, "folate": 57, "vitB12": 0, "carbs": 66.73 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 20107", "source_version": "SR26 (2013)", "usda_name": "Macaroni, whole-wheat, dry" }, { "slug": "cuscus", "name": "Cusc\xFAs", "state": "seco", "category": "cereales", "basis": "100g", "allergens": ["gluten"], "allergen_status": "unknown", "dairy": "none", "q": "available", "n": { "kcal": 376, "protein": 12.76, "fat": 0.64, "satfat": 0.117, "fiber": 5, "sodium": 10, "potassium": 166, "calcium": 24, "iron": 1.08, "magnesium": 44, "phosphorus": 170, "zinc": 0.83, "vitA": 0, "vitC": 0, "vitD": 0, "vitB1": 0.163, "vitB2": 0.078, "vitB3": 3.49, "vitB6": 0.11, "folate": 20, "vitB12": 0, "carbs": 72.43 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 20028", "source_version": "SR26 (2013)", "usda_name": "Couscous, dry" }, { "slug": "quinoa", "name": "Quinoa", "state": "seca", "category": "cereales", "basis": "100g", "allergens": [], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 368, "protein": 14.12, "fat": 6.07, "satfat": 0.706, "fiber": 7, "sodium": 5, "potassium": 563, "calcium": 47, "iron": 4.57, "magnesium": 197, "phosphorus": 457, "zinc": 3.1, "selenium": 8.5, "vitA": 1, "vitD": 0, "vitE": 2.44, "vitK": 0, "vitB1": 0.36, "vitB2": 0.318, "vitB3": 1.52, "vitB6": 0.487, "folate": 184, "vitB12": 0, "carbs": 57.16, "epadha": 0.047 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 20035", "source_version": "SR26 (2013)", "usda_name": "Quinoa, uncooked" }, { "slug": "bulgur", "name": "Bulgur", "state": "seco", "category": "cereales", "basis": "100g", "allergens": ["gluten"], "allergen_status": "unknown", "dairy": "none", "q": "available", "n": { "kcal": 342, "protein": 12.29, "fat": 1.33, "satfat": 0.232, "fiber": 18.3, "sugars": 0.41, "sodium": 17, "potassium": 410, "calcium": 35, "iron": 2.46, "magnesium": 164, "phosphorus": 300, "zinc": 1.93, "selenium": 2.3, "vitA": 0, "vitC": 0, "vitD": 0, "vitE": 0.06, "vitK": 1.9, "vitB1": 0.232, "vitB2": 0.115, "vitB3": 5.114, "vitB6": 0.342, "folate": 27, "vitB12": 0, "carbs": 57.57, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 20012", "source_version": "SR26 (2013)", "usda_name": "Bulgur, dry" }, { "slug": "patata", "name": "Patata", "state": "crudo, con piel", "category": "verdura", "basis": "100g", "allergens": [], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 77, "protein": 2.02, "fat": 0.09, "satfat": 0.026, "fiber": 2.2, "sugars": 0.78, "sodium": 6, "potassium": 421, "calcium": 12, "iron": 0.78, "magnesium": 23, "phosphorus": 57, "zinc": 0.29, "selenium": 0.3, "vitA": 0, "vitC": 19.7, "vitD": 0, "vitE": 0.01, "vitK": 1.9, "vitB1": 0.08, "vitB2": 0.032, "vitB3": 1.054, "vitB6": 0.295, "folate": 16, "vitB12": 0, "carbs": 15.27, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 11352", "source_version": "SR26 (2013)", "usda_name": "Potato, flesh and skin, raw" }, { "slug": "boniato", "name": "Boniato", "state": "crudo", "category": "verdura", "basis": "100g", "allergens": [], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 86, "protein": 1.57, "fat": 0.05, "satfat": 0.018, "fiber": 3, "sugars": 4.18, "sodium": 55, "potassium": 337, "calcium": 30, "iron": 0.61, "magnesium": 25, "phosphorus": 47, "zinc": 0.3, "selenium": 0.6, "vitA": 709, "vitC": 2.4, "vitD": 0, "vitE": 0.26, "vitK": 1.8, "vitB1": 0.078, "vitB2": 0.061, "vitB3": 0.557, "vitB6": 0.209, "folate": 11, "vitB12": 0, "carbs": 17.12, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 11507", "source_version": "SR26 (2013)", "usda_name": "Sweet potato, raw, unprepared" }, { "slug": "maiz-dulce", "name": "Ma\xEDz dulce en conserva (escurrido)", "state": "escurrido", "category": "verdura", "basis": "100g", "allergens": [], "allergen_status": "unknown", "dairy": "none", "q": "available", "n": { "kcal": 79, "protein": 2.46, "fat": 1.11, "satfat": 0.161, "fiber": 1.9, "sugars": 3.04, "sodium": 186, "potassium": 138, "calcium": 4, "iron": 0.55, "magnesium": 13, "phosphorus": 47, "zinc": 0.34, "selenium": 0.7, "vitA": 2, "vitC": 1.6, "vitD": 0, "vitE": 0.07, "vitK": 0, "vitB1": 0.016, "vitB2": 0.027, "vitB3": 0.712, "vitB6": 0.065, "folate": 35, "vitB12": 0, "carbs": 15.87, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 11172", "source_version": "SR26 (2013)", "usda_name": "Corn, sweet, yellow, canned, whole kernel, drained solids" }, { "slug": "pollo-pechuga", "name": "Pechuga de pollo sin piel", "state": "crudo, sin hueso ni piel", "category": "carne", "basis": "100g", "allergens": [], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 120, "protein": 22.5, "fat": 2.62, "satfat": 0.563, "fiber": 0, "sugars": 0, "sodium": 45, "potassium": 334, "calcium": 5, "iron": 0.37, "magnesium": 28, "phosphorus": 213, "zinc": 0.68, "selenium": 22.8, "vitA": 7, "vitC": 0, "vitD": 0, "vitE": 0.56, "vitK": 0.2, "vitB1": 0.094, "vitB2": 0.177, "vitB3": 9.6, "vitB6": 0.811, "folate": 9, "vitB12": 0.21, "carbs": 0, "epadha": 7e-3 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 5062", "source_version": "SR26 (2013)", "usda_name": "Chicken, broiler or fryers, breast, skinless, boneless, meat only, raw" }, { "slug": "pollo-muslo", "name": "Muslo de pollo sin piel", "state": "crudo, sin hueso ni piel", "category": "carne", "basis": "100g", "allergens": [], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 121, "protein": 19.66, "fat": 4.12, "satfat": 1.097, "fiber": 0, "sugars": 0, "sodium": 95, "potassium": 242, "calcium": 7, "iron": 0.81, "magnesium": 23, "phosphorus": 185, "zinc": 1.58, "selenium": 22.9, "vitA": 7, "vitC": 0, "vitD": 0, "vitE": 0.18, "vitK": 2.9, "vitB1": 0.088, "vitB2": 0.196, "vitB3": 5.557, "vitB6": 0.451, "folate": 4, "vitB12": 0.61, "carbs": 0, "epadha": 9e-3 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 5096", "source_version": "SR26 (2013)", "usda_name": "Chicken, broilers or fryers, dark meat, thigh, meat only, raw" }, { "slug": "pavo-pechuga", "name": "Pechuga de pavo", "state": "crudo, sin hueso ni piel", "category": "carne", "basis": "100g", "allergens": [], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 114, "protein": 23.34, "fat": 2.33, "satfat": 0.344, "fiber": 0, "sugars": 0, "sodium": 74, "potassium": 267, "calcium": 9, "iron": 0.76, "magnesium": 27, "phosphorus": 185, "zinc": 1.16, "selenium": 22.1, "vitA": 5, "vitC": 0, "vitD": 0.2, "vitE": 0.09, "vitK": 0, "vitB1": 0.052, "vitB2": 0.165, "vitB3": 10.295, "vitB6": 0.814, "folate": 7, "vitB12": 1.35, "carbs": 0, "epadha": 3e-3 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 5710", "source_version": "SR26 (2013)", "usda_name": "Turkey, retail parts, breast, meat only, raw" }, { "slug": "lomo-cerdo-magro", "name": "Lomo de cerdo magro", "state": "crudo, sin hueso", "category": "carne", "basis": "100g", "allergens": [], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 127, "protein": 22.41, "fat": 3.42, "satfat": 1.208, "fiber": 0, "sugars": 0, "sodium": 49, "potassium": 387, "calcium": 5, "iron": 0.51, "magnesium": 27, "phosphorus": 234, "zinc": 1.59, "selenium": 34.5, "vitA": 0, "vitC": 0, "vitD": 0.3, "vitE": 0.13, "vitK": 0, "vitB1": 0.693, "vitB2": 0.19, "vitB3": 8.265, "vitB6": 0.756, "folate": 0, "vitB12": 0.51, "carbs": 0, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 10066", "source_version": "SR26 (2013)", "usda_name": "Pork, fresh, loin, top loin (chops), boneless, separable lean only, raw" }, { "slug": "solomillo-cerdo", "name": "Solomillo de cerdo", "state": "crudo", "category": "carne", "basis": "100g", "allergens": [], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 109, "protein": 20.95, "fat": 2.17, "satfat": 0.698, "fiber": 0, "sugars": 0, "sodium": 53, "potassium": 399, "calcium": 5, "iron": 0.98, "magnesium": 27, "phosphorus": 247, "zinc": 1.89, "selenium": 30.8, "vitA": 0, "vitC": 0, "vitD": 0.2, "vitE": 0.22, "vitK": 0, "vitB1": 0.998, "vitB2": 0.342, "vitB3": 6.684, "vitB6": 0.777, "folate": 0, "vitB12": 0.51, "carbs": 0, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 10060", "source_version": "SR26 (2013)", "usda_name": "Pork, fresh, loin, tenderloin, separable lean only, raw" }, { "slug": "ternera-magra", "name": "Ternera magra (filete)", "state": "crudo", "category": "carne", "basis": "100g", "allergens": [], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 121, "protein": 23.59, "fat": 2.94, "satfat": 1.12, "fiber": 0, "sugars": 0, "sodium": 54, "potassium": 313, "calcium": 13, "iron": 2.34, "magnesium": 12, "phosphorus": 220, "zinc": 3.7, "selenium": 22.2, "vitA": 2, "vitC": 0, "vitD": 0, "vitE": 0.23, "vitK": 1.5, "vitB1": 0.064, "vitB2": 0.236, "vitB3": 6.462, "vitB6": 0.635, "folate": 4, "vitB12": 1.64, "carbs": 0, "epadha": 3e-3 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 23354", "source_version": "SR26 (2013)", "usda_name": 'Beef, round, top round steak, boneless, separable lean only, trimmed to 0" fat, all grades, raw' }, { "slug": "ternera-picada-magra", "name": "Carne picada de ternera 5 % grasa", "state": "crudo", "category": "carne", "basis": "100g", "allergens": [], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 137, "protein": 21.41, "fat": 5, "satfat": 2.25, "fiber": 0, "sugars": 0, "sodium": 66, "potassium": 346, "calcium": 9, "iron": 2.38, "magnesium": 22, "phosphorus": 198, "zinc": 5.09, "selenium": 17.4, "vitA": 0, "vitC": 0, "vitD": 0.1, "vitE": 0.28, "vitK": 0.3, "vitB1": 0.041, "vitB2": 0.161, "vitB3": 5.494, "vitB6": 0.392, "folate": 5, "vitB12": 2.24, "carbs": 0, "epadha": 3e-3 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 23557", "source_version": "SR26 (2013)", "usda_name": "Beef, ground, 95% lean meat / 5% fat, raw" }, { "slug": "conejo", "name": "Conejo", "state": "crudo, sin hueso", "category": "carne", "basis": "100g", "allergens": [], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 136, "protein": 20.05, "fat": 5.55, "satfat": 1.66, "fiber": 0, "sodium": 41, "potassium": 330, "calcium": 13, "iron": 1.57, "magnesium": 19, "phosphorus": 213, "zinc": 1.57, "selenium": 23.7, "vitA": 0, "vitC": 0, "vitB1": 0.1, "vitB2": 0.15, "vitB3": 7.27, "vitB6": 0.5, "folate": 8, "vitB12": 7.16, "carbs": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 17177", "source_version": "SR26 (2013)", "usda_name": "Game meat, rabbit, domesticated, composite of cuts, raw" }, { "slug": "pescado-blanco", "name": "Merluza o pescadilla", "state": "crudo, sin espinas", "category": "pescado", "basis": "100g", "allergens": ["pescado"], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 90, "protein": 18.31, "fat": 1.31, "satfat": 0.247, "fiber": 0, "sugars": 0, "sodium": 72, "potassium": 249, "calcium": 48, "iron": 0.34, "magnesium": 21, "phosphorus": 222, "zinc": 0.88, "selenium": 32.1, "vitA": 30, "vitC": 0, "vitD": 1.4, "vitE": 0.3, "vitK": 0.1, "vitB1": 0.056, "vitB2": 0.046, "vitB3": 1.3, "vitB6": 0.156, "folate": 13, "vitB12": 2.3, "carbs": 0, "epadha": 0.224 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 15132", "source_version": "SR26 (2013)", "usda_name": "Fish, whiting, mixed species, raw" }, { "slug": "bacalao-fresco", "name": "Bacalao fresco", "state": "crudo, sin espinas", "category": "pescado", "basis": "100g", "allergens": ["pescado"], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 82, "protein": 17.81, "fat": 0.67, "satfat": 0.131, "fiber": 0, "sugars": 0, "sodium": 54, "potassium": 413, "calcium": 16, "iron": 0.38, "magnesium": 32, "phosphorus": 203, "zinc": 0.45, "selenium": 33.1, "vitA": 12, "vitC": 1, "vitD": 0.9, "vitE": 0.64, "vitK": 0.1, "vitB1": 0.076, "vitB2": 0.065, "vitB3": 2.063, "vitB6": 0.245, "folate": 7, "vitB12": 0.91, "carbs": 0, "epadha": 0.184 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 15015", "source_version": "SR26 (2013)", "usda_name": "Fish, cod, Atlantic, raw" }, { "slug": "lubina", "name": "Lubina", "state": "crudo, sin espinas", "category": "pescado", "basis": "100g", "allergens": ["pescado"], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 97, "protein": 18.43, "fat": 2, "satfat": 0.511, "fiber": 0, "sugars": 0, "sodium": 68, "potassium": 256, "calcium": 10, "iron": 0.29, "magnesium": 41, "phosphorus": 194, "zinc": 0.4, "selenium": 36.5, "vitA": 46, "vitC": 0, "vitD": 5.6, "vitE": 0.84, "vitK": 0.1, "vitB1": 0.11, "vitB2": 0.12, "vitB3": 1.6, "vitB6": 0.4, "folate": 5, "vitB12": 0.3, "carbs": 0, "epadha": 0.595 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 15091", "source_version": "SR26 (2013)", "usda_name": "Fish, sea bass, mixed species, raw" }, { "slug": "lenguado", "name": "Lenguado o gallo", "state": "crudo, sin espinas", "category": "pescado", "basis": "100g", "allergens": ["pescado"], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 70, "protein": 12.41, "fat": 1.93, "satfat": 0.441, "fiber": 0, "sugars": 0, "sodium": 296, "potassium": 160, "calcium": 21, "iron": 0.18, "magnesium": 18, "phosphorus": 252, "zinc": 0.32, "selenium": 26.6, "vitA": 10, "vitC": 0, "vitD": 2.8, "vitE": 0.63, "vitK": 0.1, "vitB1": 0.022, "vitB2": 0.02, "vitB3": 1.04, "vitB6": 0.098, "folate": 5, "vitB12": 1.13, "carbs": 0, "epadha": 0.245 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 15028", "source_version": "SR26 (2013)", "usda_name": "Fish, flatfish (flounder and sole species), raw" }, { "slug": "rape", "name": "Rape", "state": "crudo, sin espinas", "category": "pescado", "basis": "100g", "allergens": ["pescado"], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 76, "protein": 14.48, "fat": 1.52, "satfat": 0.34, "fiber": 0, "sodium": 18, "potassium": 400, "calcium": 8, "iron": 0.32, "magnesium": 21, "phosphorus": 200, "zinc": 0.41, "selenium": 36.5, "vitA": 12, "vitC": 1, "vitB1": 0.025, "vitB2": 0.06, "vitB3": 2.1, "vitB6": 0.24, "folate": 7, "vitB12": 0.9, "carbs": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 15054", "source_version": "SR26 (2013)", "usda_name": "Fish, monkfish, raw" }, { "slug": "salmon", "name": "Salm\xF3n", "state": "crudo, sin espinas", "category": "pescado", "basis": "100g", "allergens": ["pescado"], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 208, "protein": 20.42, "fat": 13.42, "satfat": 3.05, "fiber": 0, "sodium": 59, "potassium": 363, "calcium": 9, "iron": 0.34, "magnesium": 27, "phosphorus": 240, "zinc": 0.36, "selenium": 24, "vitC": 3.9, "vitE": 3.55, "vitK": 0.5, "vitB1": 0.207, "vitB2": 0.155, "vitB3": 8.672, "vitB6": 0.636, "folate": 26, "vitB12": 3.23, "carbs": 0, "epadha": 1.966 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 15236", "source_version": "SR26 (2013)", "usda_name": "Fish, salmon, Atlantic, farmed, raw" }, { "slug": "caballa", "name": "Caballa", "state": "crudo, sin espinas", "category": "pescado", "basis": "100g", "allergens": ["pescado"], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 205, "protein": 18.6, "fat": 13.89, "satfat": 3.257, "fiber": 0, "sugars": 0, "sodium": 90, "potassium": 314, "calcium": 12, "iron": 1.63, "magnesium": 76, "phosphorus": 217, "zinc": 0.63, "selenium": 44.1, "vitA": 50, "vitC": 0.4, "vitD": 16.1, "vitE": 1.52, "vitK": 5, "vitB1": 0.176, "vitB2": 0.312, "vitB3": 9.08, "vitB6": 0.399, "folate": 1, "vitB12": 8.71, "carbs": 0, "epadha": 2.299 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 15046", "source_version": "SR26 (2013)", "usda_name": "Fish, mackerel, Atlantic, raw" }, { "slug": "trucha", "name": "Trucha", "state": "crudo, sin espinas", "category": "pescado", "basis": "100g", "allergens": ["pescado"], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 141, "protein": 19.94, "fat": 6.18, "satfat": 1.383, "fiber": 0, "sugars": 0, "sodium": 51, "potassium": 377, "calcium": 25, "iron": 0.31, "magnesium": 25, "phosphorus": 226, "zinc": 0.45, "selenium": 23.6, "vitA": 84, "vitC": 2.9, "vitD": 15.9, "vitE": 2.34, "vitK": 0.1, "vitB1": 0.12, "vitB2": 0.09, "vitB3": 5.567, "vitB6": 0.34, "folate": 11, "vitB12": 4.3, "carbs": 0, "epadha": 0.733 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 15240", "source_version": "SR26 (2013)", "usda_name": "Fish, trout, rainbow, farmed, raw" }, { "slug": "sardinas-escurridas", "name": "Sardinas en aceite (escurridas)", "state": "escurrido", "category": "pescado", "basis": "100g", "allergens": ["pescado"], "allergen_status": "unknown", "dairy": "none", "q": "available", "n": { "kcal": 208, "protein": 24.62, "fat": 11.45, "satfat": 1.528, "fiber": 0, "sugars": 0, "sodium": 307, "potassium": 397, "calcium": 382, "iron": 2.92, "magnesium": 39, "phosphorus": 490, "zinc": 1.31, "selenium": 52.7, "vitA": 32, "vitC": 0, "vitD": 4.8, "vitE": 2.04, "vitK": 2.6, "vitB1": 0.08, "vitB2": 0.227, "vitB3": 5.245, "vitB6": 0.167, "folate": 10, "vitB12": 8.94, "carbs": 0, "epadha": 0.982 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 15088", "source_version": "SR26 (2013)", "usda_name": "Fish, sardine, Atlantic, canned in oil, drained solids with bone" }, { "slug": "atun-natural", "name": "At\xFAn al natural (escurrido)", "state": "escurrido", "category": "pescado", "basis": "100g", "allergens": ["pescado"], "allergen_status": "unknown", "dairy": "none", "q": "available", "n": { "kcal": 86, "protein": 19.44, "fat": 0.96, "satfat": 0.211, "fiber": 0, "sugars": 0, "sodium": 247, "potassium": 179, "calcium": 17, "iron": 1.63, "magnesium": 23, "phosphorus": 139, "zinc": 0.69, "selenium": 70.6, "vitA": 17, "vitC": 0, "vitD": 1.2, "vitE": 0.33, "vitK": 0.2, "vitB1": 0.03, "vitB2": 0.084, "vitB3": 10.136, "vitB6": 0.319, "folate": 4, "vitB12": 2.55, "carbs": 0, "epadha": 0.224 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 15121", "source_version": "SR26 (2013)", "usda_name": "Fish, tuna, light, canned in water, drained solids" }, { "slug": "gambas", "name": "Gambas o langostinos pelados", "state": "crudo, pelado", "category": "pescado", "basis": "100g", "allergens": ["crust\xE1ceos"], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 71, "protein": 13.61, "fat": 1.01, "satfat": 0.261, "fiber": 0, "sugars": 0, "sodium": 566, "potassium": 113, "calcium": 54, "iron": 0.21, "magnesium": 22, "phosphorus": 244, "zinc": 0.97, "selenium": 29.6, "vitA": 54, "vitC": 0, "vitD": 0.1, "vitE": 1.32, "vitK": 0.3, "vitB1": 0.02, "vitB2": 0.015, "vitB3": 1.778, "vitB6": 0.161, "folate": 19, "vitB12": 1.11, "carbs": 0.91, "epadha": 0.138 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 15149", "source_version": "SR26 (2013)", "usda_name": "Crustaceans, shrimp, mixed species, raw" }, { "slug": "mejillones", "name": "Mejillones (carne)", "state": "crudo, sin concha", "category": "pescado", "basis": "100g", "allergens": ["moluscos"], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 86, "protein": 11.9, "fat": 2.24, "satfat": 0.425, "fiber": 0, "sugars": 0, "sodium": 286, "potassium": 320, "calcium": 26, "iron": 3.95, "magnesium": 34, "phosphorus": 197, "zinc": 1.6, "selenium": 44.8, "vitA": 48, "vitC": 8, "vitD": 0, "vitE": 0.55, "vitK": 0.1, "vitB1": 0.16, "vitB2": 0.21, "vitB3": 1.6, "vitB6": 0.05, "folate": 42, "vitB12": 12, "carbs": 3.69, "epadha": 0.441 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 15164", "source_version": "SR26 (2013)", "usda_name": "Mollusks, mussel, blue, raw" }, { "slug": "calamar", "name": "Calamar o sepia", "state": "crudo, limpio", "category": "pescado", "basis": "100g", "allergens": ["moluscos"], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 92, "protein": 15.58, "fat": 1.38, "satfat": 0.358, "fiber": 0, "sugars": 0, "sodium": 44, "potassium": 246, "calcium": 32, "iron": 0.68, "magnesium": 33, "phosphorus": 221, "zinc": 1.53, "selenium": 44.8, "vitA": 10, "vitC": 4.7, "vitD": 0, "vitE": 1.2, "vitK": 0, "vitB1": 0.02, "vitB2": 0.412, "vitB3": 2.175, "vitB6": 0.056, "folate": 5, "vitB12": 1.3, "carbs": 3.08, "epadha": 0.488 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 15175", "source_version": "SR26 (2013)", "usda_name": "Mollusks, squid, mixed species, raw" }, { "slug": "huevo-m", "name": "Huevo talla M", "state": "parte comestible", "category": "huevos", "basis": "100g", "allergens": ["huevo"], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 143, "protein": 12.56, "fat": 9.51, "satfat": 3.126, "fiber": 0, "sugars": 0.37, "sodium": 142, "potassium": 138, "calcium": 56, "iron": 1.75, "magnesium": 12, "phosphorus": 198, "zinc": 1.29, "selenium": 30.7, "vitA": 160, "vitC": 0, "vitD": 2, "vitE": 1.05, "vitK": 0.3, "vitB1": 0.04, "vitB2": 0.457, "vitB3": 0.075, "vitB6": 0.17, "folate": 47, "vitB12": 0.89, "carbs": 0.72, "epadha": 0.058 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 1123", "source_version": "SR26 (2013)", "usda_name": "Egg, whole, raw, fresh", "unit_g": 44 }, { "slug": "clara-huevo", "name": "Clara de huevo", "state": "cruda", "category": "huevos", "basis": "100g", "allergens": ["huevo"], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 52, "protein": 10.9, "fat": 0.17, "satfat": 0, "fiber": 0, "sugars": 0.71, "sodium": 166, "potassium": 163, "calcium": 7, "iron": 0.08, "magnesium": 11, "phosphorus": 15, "zinc": 0.03, "selenium": 20, "vitA": 0, "vitC": 0, "vitD": 0, "vitE": 0, "vitK": 0, "vitB1": 4e-3, "vitB2": 0.439, "vitB3": 0.105, "vitB6": 5e-3, "folate": 4, "vitB12": 0.09, "carbs": 0.73, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 1124", "source_version": "SR26 (2013)", "usda_name": "Egg, white, raw, fresh" }, { "slug": "tofu", "name": "Tofu firme", "state": "escurrido", "category": "legumbres", "basis": "100g", "allergens": ["soja"], "allergen_status": "unknown", "dairy": "none", "q": "available", "n": { "kcal": 145, "protein": 15.78, "fat": 8.72, "satfat": 1.261, "fiber": 2.3, "sodium": 14, "potassium": 237, "calcium": 683, "iron": 2.66, "magnesium": 58, "phosphorus": 190, "zinc": 1.57, "selenium": 17.4, "vitC": 0.2, "vitD": 0, "vitB1": 0.158, "vitB2": 0.102, "vitB3": 0.381, "vitB6": 0.092, "folate": 29, "vitB12": 0, "carbs": 1.97 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 16426", "source_version": "SR26 (2013)", "usda_name": "Tofu, raw, firm, prepared with calcium sulfate" }, { "slug": "lentejas-cocidas", "name": "Lentejas cocidas", "state": "cocido y escurrido", "category": "legumbres", "basis": "100g", "allergens": [], "allergen_status": "unknown", "dairy": "none", "q": "available", "n": { "kcal": 116, "protein": 9.02, "fat": 0.38, "satfat": 0.053, "fiber": 7.9, "sugars": 1.8, "sodium": 2, "potassium": 369, "calcium": 19, "iron": 3.33, "magnesium": 36, "phosphorus": 180, "zinc": 1.27, "selenium": 2.8, "vitA": 0, "vitC": 1.5, "vitD": 0, "vitE": 0.11, "vitK": 1.7, "vitB1": 0.169, "vitB2": 0.073, "vitB3": 1.06, "vitB6": 0.178, "folate": 181, "vitB12": 0, "carbs": 12.23, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 16070", "source_version": "SR26 (2013)", "usda_name": "Lentils, mature seeds, cooked, boiled, without salt" }, { "slug": "garbanzos-cocidos", "name": "Garbanzos cocidos", "state": "cocido y escurrido", "category": "legumbres", "basis": "100g", "allergens": [], "allergen_status": "unknown", "dairy": "none", "q": "available", "n": { "kcal": 164, "protein": 8.86, "fat": 2.59, "satfat": 0.269, "fiber": 7.6, "sugars": 4.8, "sodium": 7, "potassium": 291, "calcium": 49, "iron": 2.89, "magnesium": 48, "phosphorus": 168, "zinc": 1.53, "selenium": 3.7, "vitA": 1, "vitC": 1.3, "vitD": 0, "vitE": 0.35, "vitK": 4, "vitB1": 0.116, "vitB2": 0.063, "vitB3": 0.526, "vitB6": 0.139, "folate": 172, "vitB12": 0, "carbs": 19.82, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 16057", "source_version": "SR26 (2013)", "usda_name": "Chickpeas (garbanzo beans, bengal gram), mature seeds, cooked, boiled, without salt" }, { "slug": "alubias-cocidas", "name": "Alubias blancas cocidas", "state": "cocido y escurrido", "category": "legumbres", "basis": "100g", "allergens": [], "allergen_status": "unknown", "dairy": "none", "q": "available", "n": { "kcal": 139, "protein": 9.73, "fat": 0.35, "satfat": 0.091, "fiber": 6.3, "sugars": 0.34, "sodium": 6, "potassium": 561, "calcium": 90, "iron": 3.7, "magnesium": 63, "phosphorus": 113, "zinc": 1.38, "selenium": 1.3, "vitA": 0, "vitC": 0, "vitD": 0, "vitE": 0.94, "vitK": 3.5, "vitB1": 0.118, "vitB2": 0.046, "vitB3": 0.14, "vitB6": 0.093, "folate": 81, "vitB12": 0, "carbs": 18.79, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 16050", "source_version": "SR26 (2013)", "usda_name": "Beans, white, mature seeds, cooked, boiled, without salt" }, { "slug": "alubias-rojas-cocidas", "name": "Alubias rojas cocidas", "state": "cocido y escurrido", "category": "legumbres", "basis": "100g", "allergens": [], "allergen_status": "unknown", "dairy": "none", "q": "available", "n": { "kcal": 127, "protein": 8.67, "fat": 0.5, "satfat": 0.073, "fiber": 6.4, "sugars": 0.32, "sodium": 1, "potassium": 405, "calcium": 35, "iron": 2.22, "magnesium": 42, "phosphorus": 138, "zinc": 1, "selenium": 1.1, "vitA": 0, "vitC": 1.2, "vitD": 0, "vitE": 0.03, "vitK": 8.4, "vitB1": 0.16, "vitB2": 0.058, "vitB3": 0.578, "vitB6": 0.12, "folate": 130, "vitB12": 0, "carbs": 16.4, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 16028", "source_version": "SR26 (2013)", "usda_name": "Beans, kidney, all types, mature seeds, cooked, boiled, without salt" }, { "slug": "alubias-negras-cocidas", "name": "Alubias negras cocidas", "state": "cocido y escurrido", "category": "legumbres", "basis": "100g", "allergens": [], "allergen_status": "unknown", "dairy": "none", "q": "available", "n": { "kcal": 132, "protein": 8.86, "fat": 0.54, "satfat": 0.139, "fiber": 8.7, "sodium": 1, "potassium": 355, "calcium": 27, "iron": 2.1, "magnesium": 70, "phosphorus": 140, "zinc": 1.12, "selenium": 1.2, "vitA": 0, "vitC": 0, "vitD": 0, "vitB1": 0.244, "vitB2": 0.059, "vitB3": 0.505, "vitB6": 0.069, "folate": 149, "vitB12": 0, "carbs": 15.01 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 16015", "source_version": "SR26 (2013)", "usda_name": "Beans, black, mature seeds, cooked, boiled, without salt" }, { "slug": "guisantes-cocidos", "name": "Guisantes cocidos", "state": "cocido", "category": "verdura", "basis": "100g", "allergens": [], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 78, "protein": 5.15, "fat": 0.27, "satfat": 0.049, "fiber": 5.5, "sugars": 4.65, "sodium": 72, "potassium": 110, "calcium": 24, "iron": 1.52, "magnesium": 22, "phosphorus": 77, "zinc": 0.67, "selenium": 1, "vitA": 105, "vitC": 9.9, "vitD": 0, "vitE": 0.03, "vitK": 24, "vitB1": 0.283, "vitB2": 0.1, "vitB3": 1.48, "vitB6": 0.113, "folate": 59, "vitB12": 0, "carbs": 8.76, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 11313", "source_version": "SR26 (2013)", "usda_name": "Peas, green, frozen, cooked, boiled, drained, without salt" }, { "slug": "edamame", "name": "Edamame (sin vaina)", "state": "congelado", "category": "legumbres", "basis": "100g", "allergens": ["soja"], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 110, "protein": 10.25, "fat": 4.73, "fiber": 4.8, "sugars": 2.48, "sodium": 6, "potassium": 482, "calcium": 60, "iron": 2.11, "magnesium": 61, "phosphorus": 161, "zinc": 1.32, "vitC": 9.7, "vitE": 0.72, "vitK": 31.4, "vitB1": 0.15, "vitB2": 0.265, "vitB3": 0.925, "vitB6": 0.135, "folate": 303, "carbs": 3.78 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 11211", "source_version": "SR26 (2013)", "usda_name": "Edamame, frozen, unprepared" }, { "slug": "hummus", "name": "Hummus", "state": "preparado", "category": "legumbres", "basis": "100g", "allergens": ["s\xE9samo"], "allergen_status": "unknown", "dairy": "none", "q": "available", "n": { "kcal": 166, "protein": 7.9, "fat": 9.6, "satfat": 1.437, "fiber": 6, "sodium": 379, "potassium": 228, "calcium": 38, "iron": 2.44, "magnesium": 71, "phosphorus": 176, "zinc": 1.83, "selenium": 2.6, "vitC": 0, "vitD": 0, "vitB1": 0.18, "vitB2": 0.064, "vitB3": 0.582, "vitB6": 0.2, "folate": 83, "vitB12": 0, "carbs": 8.29 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 16158", "source_version": "SR26 (2013)", "usda_name": "Hummus, commercial" }, { "slug": "calabacin", "name": "Calabac\xEDn", "state": "crudo", "category": "verdura", "basis": "100g", "allergens": [], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 17, "protein": 1.21, "fat": 0.32, "satfat": 0.084, "fiber": 1, "sugars": 2.5, "sodium": 8, "potassium": 261, "calcium": 16, "iron": 0.37, "magnesium": 18, "phosphorus": 38, "zinc": 0.32, "selenium": 0.2, "vitA": 10, "vitC": 17.9, "vitD": 0, "vitE": 0.12, "vitK": 4.3, "vitB1": 0.045, "vitB2": 0.094, "vitB3": 0.451, "vitB6": 0.163, "folate": 24, "vitB12": 0, "carbs": 2.11, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 11477", "source_version": "SR26 (2013)", "usda_name": "Squash, summer, zucchini, includes skin, raw" }, { "slug": "zanahoria", "name": "Zanahoria", "state": "crudo", "category": "verdura", "basis": "100g", "allergens": [], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 41, "protein": 0.93, "fat": 0.24, "satfat": 0.037, "fiber": 2.8, "sugars": 4.74, "sodium": 69, "potassium": 320, "calcium": 33, "iron": 0.3, "magnesium": 12, "phosphorus": 35, "zinc": 0.24, "selenium": 0.1, "vitA": 835, "vitC": 5.9, "vitD": 0, "vitE": 0.66, "vitK": 13.2, "vitB1": 0.066, "vitB2": 0.058, "vitB3": 0.983, "vitB6": 0.138, "folate": 19, "vitB12": 0, "carbs": 6.78, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 11124", "source_version": "SR26 (2013)", "usda_name": "Carrots, raw" }, { "slug": "judias-verdes", "name": "Jud\xEDas verdes", "state": "crudo", "category": "verdura", "basis": "100g", "allergens": [], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 31, "protein": 1.83, "fat": 0.22, "satfat": 0.05, "fiber": 2.7, "sugars": 3.26, "sodium": 6, "potassium": 211, "calcium": 37, "iron": 1.03, "magnesium": 25, "phosphorus": 38, "zinc": 0.24, "selenium": 0.6, "vitA": 35, "vitC": 12.2, "vitD": 0, "vitE": 0.41, "vitK": 14.4, "vitB1": 0.082, "vitB2": 0.104, "vitB3": 0.734, "vitB6": 0.141, "folate": 33, "vitB12": 0, "carbs": 4.27, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 11052", "source_version": "SR26 (2013)", "usda_name": "Beans, snap, green, raw" }, { "slug": "calabaza", "name": "Calabaza", "state": "crudo", "category": "verdura", "basis": "100g", "allergens": [], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 26, "protein": 1, "fat": 0.1, "satfat": 0.052, "fiber": 0.5, "sugars": 2.76, "sodium": 1, "potassium": 340, "calcium": 21, "iron": 0.8, "magnesium": 12, "phosphorus": 44, "zinc": 0.32, "selenium": 0.3, "vitA": 426, "vitC": 9, "vitD": 0, "vitE": 1.06, "vitK": 1.1, "vitB1": 0.05, "vitB2": 0.11, "vitB3": 0.6, "vitB6": 0.061, "folate": 16, "vitB12": 0, "carbs": 6, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 11422", "source_version": "SR26 (2013)", "usda_name": "Pumpkin, raw" }, { "slug": "hojas-verdes", "name": "Lechuga romana", "state": "crudo", "category": "verdura", "basis": "100g", "allergens": [], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 17, "protein": 1.23, "fat": 0.3, "satfat": 0.039, "fiber": 2.1, "sugars": 1.19, "sodium": 8, "potassium": 247, "calcium": 33, "iron": 0.97, "magnesium": 14, "phosphorus": 30, "zinc": 0.23, "selenium": 0.4, "vitA": 436, "vitC": 4, "vitD": 0, "vitE": 0.13, "vitK": 102.5, "vitB1": 0.072, "vitB2": 0.067, "vitB3": 0.313, "vitB6": 0.074, "folate": 136, "vitB12": 0, "carbs": 1.19, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 11251", "source_version": "SR26 (2013)", "usda_name": "Lettuce, cos or romaine, raw" }, { "slug": "espinacas", "name": "Espinacas", "state": "crudo", "category": "verdura", "basis": "100g", "allergens": [], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 23, "protein": 2.86, "fat": 0.39, "satfat": 0.063, "fiber": 2.2, "sugars": 0.42, "sodium": 79, "potassium": 558, "calcium": 99, "iron": 2.71, "magnesium": 79, "phosphorus": 49, "zinc": 0.53, "selenium": 1, "vitA": 469, "vitC": 28.1, "vitD": 0, "vitE": 2.03, "vitK": 482.9, "vitB1": 0.078, "vitB2": 0.189, "vitB3": 0.724, "vitB6": 0.195, "folate": 194, "vitB12": 0, "carbs": 1.43, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 11457", "source_version": "SR26 (2013)", "usda_name": "Spinach, raw" }, { "slug": "brocoli", "name": "Br\xF3coli", "state": "crudo", "category": "verdura", "basis": "100g", "allergens": [], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 34, "protein": 2.82, "fat": 0.37, "satfat": 0.039, "fiber": 2.6, "sugars": 1.7, "sodium": 33, "potassium": 316, "calcium": 47, "iron": 0.73, "magnesium": 21, "phosphorus": 66, "zinc": 0.41, "selenium": 2.5, "vitA": 31, "vitC": 89.2, "vitD": 0, "vitE": 0.78, "vitK": 101.6, "vitB1": 0.071, "vitB2": 0.117, "vitB3": 0.639, "vitB6": 0.175, "folate": 63, "vitB12": 0, "carbs": 4.04, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 11090", "source_version": "SR26 (2013)", "usda_name": "Broccoli, raw" }, { "slug": "coliflor", "name": "Coliflor", "state": "crudo", "category": "verdura", "basis": "100g", "allergens": [], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 25, "protein": 1.92, "fat": 0.28, "satfat": 0.064, "fiber": 2, "sugars": 1.91, "sodium": 30, "potassium": 299, "calcium": 22, "iron": 0.42, "magnesium": 15, "phosphorus": 44, "zinc": 0.27, "selenium": 0.6, "vitA": 0, "vitC": 48.2, "vitD": 0, "vitE": 0.08, "vitK": 15.5, "vitB1": 0.05, "vitB2": 0.06, "vitB3": 0.507, "vitB6": 0.184, "folate": 57, "vitB12": 0, "carbs": 2.97, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 11135", "source_version": "SR26 (2013)", "usda_name": "Cauliflower, raw" }, { "slug": "pimiento-rojo", "name": "Pimiento rojo", "state": "crudo", "category": "verdura", "basis": "100g", "allergens": [], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 31, "protein": 0.99, "fat": 0.3, "satfat": 0.027, "fiber": 2.1, "sugars": 4.2, "sodium": 4, "potassium": 211, "calcium": 7, "iron": 0.43, "magnesium": 12, "phosphorus": 26, "zinc": 0.25, "selenium": 0.1, "vitA": 157, "vitC": 127.7, "vitD": 0, "vitE": 1.58, "vitK": 4.9, "vitB1": 0.054, "vitB2": 0.085, "vitB3": 0.979, "vitB6": 0.291, "folate": 46, "vitB12": 0, "carbs": 3.93, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 11821", "source_version": "SR26 (2013)", "usda_name": "Peppers, sweet, red, raw" }, { "slug": "pimiento-verde", "name": "Pimiento verde", "state": "crudo", "category": "verdura", "basis": "100g", "allergens": [], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 20, "protein": 0.86, "fat": 0.17, "satfat": 0.058, "fiber": 1.7, "sugars": 2.4, "sodium": 3, "potassium": 175, "calcium": 10, "iron": 0.34, "magnesium": 10, "phosphorus": 20, "zinc": 0.13, "selenium": 0, "vitA": 18, "vitC": 80.4, "vitD": 0, "vitE": 0.37, "vitK": 7.4, "vitB1": 0.057, "vitB2": 0.028, "vitB3": 0.48, "vitB6": 0.224, "folate": 10, "vitB12": 0, "carbs": 2.94, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 11333", "source_version": "SR26 (2013)", "usda_name": "Peppers, sweet, green, raw" }, { "slug": "cebolla", "name": "Cebolla", "state": "crudo", "category": "verdura", "basis": "100g", "allergens": [], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 40, "protein": 1.1, "fat": 0.1, "satfat": 0.042, "fiber": 1.7, "sugars": 4.24, "sodium": 4, "potassium": 146, "calcium": 23, "iron": 0.21, "magnesium": 10, "phosphorus": 29, "zinc": 0.17, "selenium": 0.5, "vitA": 0, "vitC": 7.4, "vitD": 0, "vitE": 0.02, "vitK": 0.4, "vitB1": 0.046, "vitB2": 0.027, "vitB3": 0.116, "vitB6": 0.12, "folate": 19, "vitB12": 0, "carbs": 7.64, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 11282", "source_version": "SR26 (2013)", "usda_name": "Onions, raw" }, { "slug": "tomate", "name": "Tomate", "state": "crudo", "category": "verdura", "basis": "100g", "allergens": [], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 18, "protein": 0.88, "fat": 0.2, "satfat": 0.028, "fiber": 1.2, "sugars": 2.63, "sodium": 5, "potassium": 237, "calcium": 10, "iron": 0.27, "magnesium": 11, "phosphorus": 24, "zinc": 0.17, "selenium": 0, "vitA": 42, "vitC": 13.7, "vitD": 0, "vitE": 0.54, "vitK": 7.9, "vitB1": 0.037, "vitB2": 0.019, "vitB3": 0.594, "vitB6": 0.08, "folate": 15, "vitB12": 0, "carbs": 2.69, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 11529", "source_version": "SR26 (2013)", "usda_name": "Tomatoes, red, ripe, raw, year round average" }, { "slug": "tomate-triturado", "name": "Tomate triturado sin sal a\xF1adida", "state": "conserva", "category": "verdura", "basis": "100g", "allergens": [], "allergen_status": "unknown", "dairy": "none", "q": "available", "n": { "kcal": 38, "protein": 1.65, "fat": 0.21, "satfat": 0.029, "fiber": 1.9, "sugars": 4.83, "sodium": 28, "potassium": 439, "calcium": 18, "iron": 1.78, "magnesium": 23, "phosphorus": 40, "zinc": 0.36, "selenium": 0.7, "vitA": 26, "vitC": 10.6, "vitD": 0, "vitE": 1.97, "vitK": 3.4, "vitB1": 0.025, "vitB2": 0.08, "vitB3": 1.466, "vitB6": 0.126, "folate": 11, "vitB12": 0, "carbs": 7.08, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 11547", "source_version": "SR26 (2013)", "usda_name": "Tomato products, canned, puree, without salt added" }, { "slug": "berenjena", "name": "Berenjena", "state": "crudo", "category": "verdura", "basis": "100g", "allergens": [], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 25, "protein": 0.98, "fat": 0.18, "satfat": 0.034, "fiber": 3, "sugars": 3.53, "sodium": 2, "potassium": 229, "calcium": 9, "iron": 0.23, "magnesium": 14, "phosphorus": 24, "zinc": 0.16, "selenium": 0.3, "vitA": 1, "vitC": 2.2, "vitD": 0, "vitE": 0.3, "vitK": 3.5, "vitB1": 0.039, "vitB2": 0.037, "vitB3": 0.649, "vitB6": 0.084, "folate": 22, "vitB12": 0, "carbs": 2.88, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 11209", "source_version": "SR26 (2013)", "usda_name": "Eggplant, raw" }, { "slug": "champinones", "name": "Champi\xF1ones", "state": "crudo", "category": "verdura", "basis": "100g", "allergens": [], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 22, "protein": 3.09, "fat": 0.34, "satfat": 0.05, "fiber": 1, "sugars": 1.98, "sodium": 5, "potassium": 318, "calcium": 3, "iron": 0.5, "magnesium": 9, "phosphorus": 86, "zinc": 0.52, "selenium": 9.3, "vitA": 0, "vitC": 2.1, "vitD": 0.2, "vitE": 0.01, "vitK": 0, "vitB1": 0.081, "vitB2": 0.402, "vitB3": 3.607, "vitB6": 0.104, "folate": 17, "vitB12": 0.04, "carbs": 2.26, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 11260", "source_version": "SR26 (2013)", "usda_name": "Mushrooms, white, raw" }, { "slug": "pepino", "name": "Pepino", "state": "crudo", "category": "verdura", "basis": "100g", "allergens": [], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 15, "protein": 0.65, "fat": 0.11, "satfat": 0.037, "fiber": 0.5, "sugars": 1.67, "sodium": 2, "potassium": 147, "calcium": 16, "iron": 0.28, "magnesium": 13, "phosphorus": 24, "zinc": 0.2, "selenium": 0.3, "vitA": 5, "vitC": 2.8, "vitD": 0, "vitE": 0.03, "vitK": 16.4, "vitB1": 0.027, "vitB2": 0.033, "vitB3": 0.098, "vitB6": 0.04, "folate": 7, "vitB12": 0, "carbs": 3.13, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 11205", "source_version": "SR26 (2013)", "usda_name": "Cucumber, with peel, raw" }, { "slug": "puerro", "name": "Puerro", "state": "crudo", "category": "verdura", "basis": "100g", "allergens": [], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 61, "protein": 1.5, "fat": 0.3, "satfat": 0.04, "fiber": 1.8, "sugars": 3.9, "sodium": 20, "potassium": 180, "calcium": 59, "iron": 2.1, "magnesium": 28, "phosphorus": 35, "zinc": 0.12, "selenium": 1, "vitA": 83, "vitC": 12, "vitD": 0, "vitE": 0.92, "vitK": 47, "vitB1": 0.06, "vitB2": 0.03, "vitB3": 0.4, "vitB6": 0.233, "folate": 64, "vitB12": 0, "carbs": 12.35, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 11246", "source_version": "SR26 (2013)", "usda_name": "Leeks, (bulb and lower leaf-portion), raw" }, { "slug": "esparragos", "name": "Esp\xE1rragos verdes", "state": "crudo", "category": "verdura", "basis": "100g", "allergens": [], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 20, "protein": 2.2, "fat": 0.12, "satfat": 0.04, "fiber": 2.1, "sugars": 1.88, "sodium": 2, "potassium": 202, "calcium": 24, "iron": 2.14, "magnesium": 14, "phosphorus": 52, "zinc": 0.54, "selenium": 2.3, "vitA": 38, "vitC": 5.6, "vitD": 0, "vitE": 1.13, "vitK": 41.6, "vitB1": 0.143, "vitB2": 0.141, "vitB3": 0.978, "vitB6": 0.091, "folate": 52, "vitB12": 0, "carbs": 1.78, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 11011", "source_version": "SR26 (2013)", "usda_name": "Asparagus, raw" }, { "slug": "alcachofa", "name": "Alcachofa", "state": "crudo", "category": "verdura", "basis": "100g", "allergens": [], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 47, "protein": 3.27, "fat": 0.15, "satfat": 0.036, "fiber": 5.4, "sugars": 0.99, "sodium": 94, "potassium": 370, "calcium": 44, "iron": 1.28, "magnesium": 60, "phosphorus": 90, "zinc": 0.49, "selenium": 0.2, "vitA": 1, "vitC": 11.7, "vitD": 0, "vitE": 0.19, "vitK": 14.8, "vitB1": 0.072, "vitB2": 0.066, "vitB3": 1.046, "vitB6": 0.116, "folate": 68, "vitB12": 0, "carbs": 5.11, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 11007", "source_version": "SR26 (2013)", "usda_name": "Artichokes, (globe or french), raw" }, { "slug": "repollo", "name": "Repollo", "state": "crudo", "category": "verdura", "basis": "100g", "allergens": [], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 25, "protein": 1.28, "fat": 0.1, "satfat": 0.034, "fiber": 2.5, "sugars": 3.2, "sodium": 18, "potassium": 170, "calcium": 40, "iron": 0.47, "magnesium": 12, "phosphorus": 26, "zinc": 0.18, "selenium": 0.3, "vitA": 5, "vitC": 36.6, "vitD": 0, "vitE": 0.15, "vitK": 76, "vitB1": 0.061, "vitB2": 0.04, "vitB3": 0.234, "vitB6": 0.124, "folate": 43, "vitB12": 0, "carbs": 3.3, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 11109", "source_version": "SR26 (2013)", "usda_name": "Cabbage, raw" }, { "slug": "acelgas", "name": "Acelgas", "state": "crudo", "category": "verdura", "basis": "100g", "allergens": [], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 19, "protein": 1.8, "fat": 0.2, "satfat": 0.03, "fiber": 1.6, "sugars": 1.1, "sodium": 213, "potassium": 379, "calcium": 51, "iron": 1.8, "magnesium": 81, "phosphorus": 46, "zinc": 0.36, "selenium": 0.9, "vitA": 306, "vitC": 30, "vitD": 0, "vitE": 1.89, "vitK": 830, "vitB1": 0.04, "vitB2": 0.09, "vitB3": 0.4, "vitB6": 0.099, "folate": 14, "vitB12": 0, "carbs": 2.14, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 11147", "source_version": "SR26 (2013)", "usda_name": "Chard, swiss, raw" }, { "slug": "remolacha", "name": "Remolacha", "state": "crudo", "category": "verdura", "basis": "100g", "allergens": [], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 43, "protein": 1.61, "fat": 0.17, "satfat": 0.027, "fiber": 2.8, "sugars": 6.76, "sodium": 78, "potassium": 325, "calcium": 16, "iron": 0.8, "magnesium": 23, "phosphorus": 40, "zinc": 0.35, "selenium": 0.7, "vitA": 2, "vitC": 4.9, "vitD": 0, "vitE": 0.04, "vitK": 0.2, "vitB1": 0.031, "vitB2": 0.04, "vitB3": 0.334, "vitB6": 0.067, "folate": 109, "vitB12": 0, "carbs": 6.76, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 11080", "source_version": "SR26 (2013)", "usda_name": "Beets, raw" }, { "slug": "rucula", "name": "R\xFAcula", "state": "crudo", "category": "verdura", "basis": "100g", "allergens": [], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 25, "protein": 2.58, "fat": 0.66, "satfat": 0.086, "fiber": 1.6, "sugars": 2.05, "sodium": 27, "potassium": 369, "calcium": 160, "iron": 1.46, "magnesium": 47, "phosphorus": 52, "zinc": 0.47, "selenium": 0.3, "vitA": 119, "vitC": 15, "vitD": 0, "vitE": 0.43, "vitK": 108.6, "vitB1": 0.044, "vitB2": 0.086, "vitB3": 0.305, "vitB6": 0.073, "folate": 97, "vitB12": 0, "carbs": 2.05, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 11959", "source_version": "SR26 (2013)", "usda_name": "Arugula, raw" }, { "slug": "platano", "name": "Pl\xE1tano", "state": "parte comestible", "category": "fruta", "basis": "100g", "allergens": [], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 89, "protein": 1.09, "fat": 0.33, "satfat": 0.112, "fiber": 2.6, "sugars": 12.23, "sodium": 1, "potassium": 358, "calcium": 5, "iron": 0.26, "magnesium": 27, "phosphorus": 22, "zinc": 0.15, "selenium": 1, "vitA": 3, "vitC": 8.7, "vitD": 0, "vitE": 0.1, "vitK": 0.5, "vitB1": 0.031, "vitB2": 0.073, "vitB3": 0.665, "vitB6": 0.367, "folate": 20, "vitB12": 0, "carbs": 20.24, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 9040", "source_version": "SR26 (2013)", "usda_name": "Bananas, raw" }, { "slug": "manzana", "name": "Manzana", "state": "con piel", "category": "fruta", "basis": "100g", "allergens": [], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 52, "protein": 0.26, "fat": 0.17, "satfat": 0.028, "fiber": 2.4, "sugars": 10.39, "sodium": 1, "potassium": 107, "calcium": 6, "iron": 0.12, "magnesium": 5, "phosphorus": 11, "zinc": 0.04, "selenium": 0, "vitA": 3, "vitC": 4.6, "vitD": 0, "vitE": 0.18, "vitK": 2.2, "vitB1": 0.017, "vitB2": 0.026, "vitB3": 0.091, "vitB6": 0.041, "folate": 3, "vitB12": 0, "carbs": 11.41, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 9003", "source_version": "SR26 (2013)", "usda_name": "Apples, raw, with skin" }, { "slug": "naranja", "name": "Naranja", "state": "parte comestible", "category": "fruta", "basis": "100g", "allergens": [], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 47, "protein": 0.94, "fat": 0.12, "satfat": 0.015, "fiber": 2.4, "sugars": 9.35, "sodium": 0, "potassium": 181, "calcium": 40, "iron": 0.1, "magnesium": 10, "phosphorus": 14, "zinc": 0.07, "selenium": 0.5, "vitA": 11, "vitC": 53.2, "vitD": 0, "vitE": 0.18, "vitK": 0, "vitB1": 0.087, "vitB2": 0.04, "vitB3": 0.282, "vitB6": 0.06, "folate": 30, "vitB12": 0, "carbs": 9.35, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 9200", "source_version": "SR26 (2013)", "usda_name": "Oranges, raw, all commercial varieties" }, { "slug": "mandarina", "name": "Mandarina", "state": "parte comestible", "category": "fruta", "basis": "100g", "allergens": [], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 53, "protein": 0.81, "fat": 0.31, "satfat": 0.039, "fiber": 1.8, "sugars": 10.58, "sodium": 2, "potassium": 166, "calcium": 37, "iron": 0.15, "magnesium": 12, "phosphorus": 20, "zinc": 0.07, "selenium": 0.1, "vitA": 34, "vitC": 26.7, "vitD": 0, "vitE": 0.2, "vitK": 0, "vitB1": 0.058, "vitB2": 0.036, "vitB3": 0.376, "vitB6": 0.078, "folate": 16, "vitB12": 0, "carbs": 11.54, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 9218", "source_version": "SR26 (2013)", "usda_name": "Tangerines, (mandarin oranges), raw" }, { "slug": "pera", "name": "Pera", "state": "parte comestible", "category": "fruta", "basis": "100g", "allergens": [], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 57, "protein": 0.36, "fat": 0.14, "satfat": 0.022, "fiber": 3.1, "sugars": 9.75, "sodium": 1, "potassium": 116, "calcium": 9, "iron": 0.18, "magnesium": 7, "phosphorus": 12, "zinc": 0.1, "selenium": 0.1, "vitA": 1, "vitC": 4.3, "vitD": 0, "vitE": 0.12, "vitK": 4.4, "vitB1": 0.012, "vitB2": 0.026, "vitB3": 0.161, "vitB6": 0.029, "folate": 7, "vitB12": 0, "carbs": 12.13, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 9252", "source_version": "SR26 (2013)", "usda_name": "Pears, raw" }, { "slug": "fresas", "name": "Fresas", "state": "parte comestible", "category": "fruta", "basis": "100g", "allergens": [], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 32, "protein": 0.67, "fat": 0.3, "satfat": 0.015, "fiber": 2, "sugars": 4.89, "sodium": 1, "potassium": 153, "calcium": 16, "iron": 0.41, "magnesium": 13, "phosphorus": 24, "zinc": 0.14, "selenium": 0.4, "vitA": 1, "vitC": 58.8, "vitD": 0, "vitE": 0.29, "vitK": 2.2, "vitB1": 0.024, "vitB2": 0.022, "vitB3": 0.386, "vitB6": 0.047, "folate": 24, "vitB12": 0, "carbs": 5.68, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 9316", "source_version": "SR26 (2013)", "usda_name": "Strawberries, raw" }, { "slug": "uvas", "name": "Uvas", "state": "parte comestible", "category": "fruta", "basis": "100g", "allergens": [], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 69, "protein": 0.72, "fat": 0.16, "satfat": 0.054, "fiber": 0.9, "sugars": 15.48, "sodium": 2, "potassium": 191, "calcium": 10, "iron": 0.36, "magnesium": 7, "phosphorus": 20, "zinc": 0.07, "selenium": 0.1, "vitA": 3, "vitC": 3.2, "vitD": 0, "vitE": 0.19, "vitK": 14.6, "vitB1": 0.069, "vitB2": 0.07, "vitB3": 0.188, "vitB6": 0.086, "folate": 2, "vitB12": 0, "carbs": 17.2, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 9132", "source_version": "SR26 (2013)", "usda_name": "Grapes, red or green (European type, such as Thompson seedless), raw" }, { "slug": "melocoton", "name": "Melocot\xF3n", "state": "parte comestible", "category": "fruta", "basis": "100g", "allergens": [], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 39, "protein": 0.91, "fat": 0.25, "satfat": 0.019, "fiber": 1.5, "sugars": 8.39, "sodium": 0, "potassium": 190, "calcium": 6, "iron": 0.25, "magnesium": 9, "phosphorus": 20, "zinc": 0.17, "selenium": 0.1, "vitA": 16, "vitC": 6.6, "vitD": 0, "vitE": 0.73, "vitK": 2.6, "vitB1": 0.024, "vitB2": 0.031, "vitB3": 0.806, "vitB6": 0.025, "folate": 4, "vitB12": 0, "carbs": 8.04, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 9236", "source_version": "SR26 (2013)", "usda_name": "Peaches, raw" }, { "slug": "melon", "name": "Mel\xF3n", "state": "parte comestible", "category": "fruta", "basis": "100g", "allergens": [], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 34, "protein": 0.84, "fat": 0.19, "satfat": 0.051, "fiber": 0.9, "sugars": 7.86, "sodium": 16, "potassium": 267, "calcium": 9, "iron": 0.21, "magnesium": 12, "phosphorus": 15, "zinc": 0.18, "selenium": 0.4, "vitA": 169, "vitC": 36.7, "vitD": 0, "vitE": 0.05, "vitK": 2.5, "vitB1": 0.041, "vitB2": 0.019, "vitB3": 0.734, "vitB6": 0.072, "folate": 21, "vitB12": 0, "carbs": 7.26, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 9181", "source_version": "SR26 (2013)", "usda_name": "Melons, cantaloupe, raw" }, { "slug": "sandia", "name": "Sand\xEDa", "state": "parte comestible", "category": "fruta", "basis": "100g", "allergens": [], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 30, "protein": 0.61, "fat": 0.15, "satfat": 0.016, "fiber": 0.4, "sugars": 6.2, "sodium": 1, "potassium": 112, "calcium": 7, "iron": 0.24, "magnesium": 10, "phosphorus": 11, "zinc": 0.1, "selenium": 0.4, "vitA": 28, "vitC": 8.1, "vitD": 0, "vitE": 0.05, "vitK": 0.1, "vitB1": 0.033, "vitB2": 0.021, "vitB3": 0.178, "vitB6": 0.045, "folate": 3, "vitB12": 0, "carbs": 7.15, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 9326", "source_version": "SR26 (2013)", "usda_name": "Watermelon, raw" }, { "slug": "pina", "name": "Pi\xF1a", "state": "parte comestible", "category": "fruta", "basis": "100g", "allergens": [], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 50, "protein": 0.54, "fat": 0.12, "satfat": 9e-3, "fiber": 1.4, "sugars": 9.85, "sodium": 1, "potassium": 109, "calcium": 13, "iron": 0.29, "magnesium": 12, "phosphorus": 8, "zinc": 0.12, "selenium": 0.1, "vitA": 3, "vitC": 47.8, "vitD": 0, "vitE": 0.02, "vitK": 0.7, "vitB1": 0.079, "vitB2": 0.032, "vitB3": 0.5, "vitB6": 0.112, "folate": 18, "vitB12": 0, "carbs": 11.72, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 9266", "source_version": "SR26 (2013)", "usda_name": "Pineapple, raw, all varieties" }, { "slug": "arandanos", "name": "Ar\xE1ndanos", "state": "parte comestible", "category": "fruta", "basis": "100g", "allergens": [], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 57, "protein": 0.74, "fat": 0.33, "satfat": 0.028, "fiber": 2.4, "sugars": 9.96, "sodium": 1, "potassium": 77, "calcium": 6, "iron": 0.28, "magnesium": 6, "phosphorus": 12, "zinc": 0.16, "selenium": 0.1, "vitA": 3, "vitC": 9.7, "vitD": 0, "vitE": 0.57, "vitK": 19.3, "vitB1": 0.037, "vitB2": 0.041, "vitB3": 0.418, "vitB6": 0.052, "folate": 6, "vitB12": 0, "carbs": 12.09, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 9050", "source_version": "SR26 (2013)", "usda_name": "Blueberries, raw" }, { "slug": "ciruelas", "name": "Ciruelas", "state": "parte comestible", "category": "fruta", "basis": "100g", "allergens": [], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 46, "protein": 0.7, "fat": 0.28, "satfat": 0.017, "fiber": 1.4, "sugars": 9.92, "sodium": 0, "potassium": 157, "calcium": 6, "iron": 0.17, "magnesium": 7, "phosphorus": 16, "zinc": 0.1, "selenium": 0, "vitA": 17, "vitC": 9.5, "vitD": 0, "vitE": 0.26, "vitK": 6.4, "vitB1": 0.028, "vitB2": 0.026, "vitB3": 0.417, "vitB6": 0.029, "folate": 5, "vitB12": 0, "carbs": 10.02, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 9279", "source_version": "SR26 (2013)", "usda_name": "Plums, raw" }, { "slug": "albaricoques", "name": "Albaricoques", "state": "parte comestible", "category": "fruta", "basis": "100g", "allergens": [], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 48, "protein": 1.4, "fat": 0.39, "satfat": 0.027, "fiber": 2, "sugars": 9.24, "sodium": 1, "potassium": 259, "calcium": 13, "iron": 0.39, "magnesium": 10, "phosphorus": 23, "zinc": 0.2, "selenium": 0.1, "vitA": 96, "vitC": 10, "vitD": 0, "vitE": 0.89, "vitK": 3.3, "vitB1": 0.03, "vitB2": 0.04, "vitB3": 0.6, "vitB6": 0.054, "folate": 9, "vitB12": 0, "carbs": 9.12, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 9021", "source_version": "SR26 (2013)", "usda_name": "Apricots, raw" }, { "slug": "cerezas", "name": "Cerezas", "state": "parte comestible", "category": "fruta", "basis": "100g", "allergens": [], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 63, "protein": 1.06, "fat": 0.2, "satfat": 0.038, "fiber": 2.1, "sugars": 12.82, "sodium": 0, "potassium": 222, "calcium": 13, "iron": 0.36, "magnesium": 11, "phosphorus": 21, "zinc": 0.07, "selenium": 0, "vitA": 3, "vitC": 7, "vitD": 0, "vitE": 0.07, "vitK": 2.1, "vitB1": 0.027, "vitB2": 0.033, "vitB3": 0.154, "vitB6": 0.049, "folate": 4, "vitB12": 0, "carbs": 13.91, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 9070", "source_version": "SR26 (2013)", "usda_name": "Cherries, sweet, raw" }, { "slug": "caqui", "name": "Caqui", "state": "parte comestible", "category": "fruta", "basis": "100g", "allergens": [], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 70, "protein": 0.58, "fat": 0.19, "satfat": 0.02, "fiber": 3.6, "sugars": 12.53, "sodium": 1, "potassium": 161, "calcium": 8, "iron": 0.15, "magnesium": 9, "phosphorus": 17, "zinc": 0.11, "selenium": 0.6, "vitA": 81, "vitC": 7.5, "vitD": 0, "vitE": 0.73, "vitK": 2.6, "vitB1": 0.03, "vitB2": 0.02, "vitB3": 0.1, "vitB6": 0.1, "folate": 8, "vitB12": 0, "carbs": 14.99, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 9263", "source_version": "SR26 (2013)", "usda_name": "Persimmons, japanese, raw" }, { "slug": "aguacate", "name": "Aguacate", "state": "parte comestible", "category": "fruta", "basis": "100g", "allergens": [], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 160, "protein": 2, "fat": 14.66, "satfat": 2.126, "fiber": 6.7, "sugars": 0.66, "sodium": 7, "potassium": 485, "calcium": 12, "iron": 0.55, "magnesium": 29, "phosphorus": 52, "zinc": 0.64, "selenium": 0.4, "vitA": 7, "vitC": 10, "vitD": 0, "vitE": 2.07, "vitK": 21, "vitB1": 0.067, "vitB2": 0.13, "vitB3": 1.738, "vitB6": 0.257, "folate": 81, "vitB12": 0, "carbs": 1.83, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 9037", "source_version": "SR26 (2013)", "usda_name": "Avocados, raw, all commercial varieties" }, { "slug": "nueces", "name": "Nueces", "state": "sin c\xE1scara", "category": "frutos secos", "basis": "100g", "allergens": ["frutos de c\xE1scara"], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 654, "protein": 15.23, "fat": 65.21, "satfat": 6.126, "fiber": 6.7, "sugars": 2.61, "sodium": 2, "potassium": 441, "calcium": 98, "iron": 2.91, "magnesium": 158, "phosphorus": 346, "zinc": 3.09, "selenium": 4.9, "vitA": 1, "vitC": 1.3, "vitD": 0, "vitE": 0.7, "vitK": 2.7, "vitB1": 0.341, "vitB2": 0.15, "vitB3": 1.125, "vitB6": 0.537, "folate": 98, "vitB12": 0, "carbs": 7.01, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 12155", "source_version": "SR26 (2013)", "usda_name": "Nuts, walnuts, english" }, { "slug": "almendras", "name": "Almendras", "state": "sin c\xE1scara", "category": "frutos secos", "basis": "100g", "allergens": ["frutos de c\xE1scara"], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 579, "protein": 21.15, "fat": 49.93, "satfat": 3.802, "fiber": 12.5, "sugars": 4.2, "sodium": 1, "potassium": 733, "calcium": 269, "iron": 3.71, "magnesium": 270, "phosphorus": 481, "zinc": 3.12, "selenium": 4.1, "vitA": 0, "vitC": 0, "vitD": 0, "vitE": 25.63, "vitK": 0, "vitB1": 0.205, "vitB2": 1.138, "vitB3": 3.618, "vitB6": 0.137, "folate": 44, "vitB12": 0, "carbs": 9.05, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 12061", "source_version": "SR26 (2013)", "usda_name": "Nuts, almonds" }, { "slug": "avellanas", "name": "Avellanas", "state": "sin c\xE1scara", "category": "frutos secos", "basis": "100g", "allergens": ["frutos de c\xE1scara"], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 628, "protein": 14.95, "fat": 60.75, "satfat": 4.464, "fiber": 9.7, "sugars": 4.34, "sodium": 0, "potassium": 680, "calcium": 114, "iron": 4.7, "magnesium": 163, "phosphorus": 290, "zinc": 2.45, "selenium": 2.4, "vitA": 1, "vitC": 6.3, "vitD": 0, "vitE": 15.03, "vitK": 14.2, "vitB1": 0.643, "vitB2": 0.113, "vitB3": 1.8, "vitB6": 0.563, "folate": 113, "vitB12": 0, "carbs": 7, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 12120", "source_version": "SR26 (2013)", "usda_name": "Nuts, hazelnuts or filberts" }, { "slug": "pistachos", "name": "Pistachos", "state": "sin c\xE1scara", "category": "frutos secos", "basis": "100g", "allergens": ["frutos de c\xE1scara"], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 562, "protein": 20.27, "fat": 45.39, "satfat": 5.556, "fiber": 10.3, "sugars": 7.66, "sodium": 1, "potassium": 1025, "calcium": 105, "iron": 3.92, "magnesium": 121, "phosphorus": 490, "zinc": 2.2, "selenium": 7, "vitA": 21, "vitC": 5.6, "vitD": 0, "vitE": 2.3, "vitB1": 0.87, "vitB2": 0.16, "vitB3": 1.3, "vitB6": 1.7, "folate": 51, "vitB12": 0, "carbs": 17.21, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 12151", "source_version": "SR26 (2013)", "usda_name": "Nuts, pistachio nuts, raw" }, { "slug": "anacardos", "name": "Anacardos", "state": "sin c\xE1scara", "category": "frutos secos", "basis": "100g", "allergens": ["frutos de c\xE1scara"], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 553, "protein": 18.22, "fat": 43.85, "fiber": 3.3, "sugars": 5.91, "sodium": 12, "potassium": 660, "calcium": 37, "iron": 6.68, "magnesium": 292, "phosphorus": 593, "zinc": 5.78, "selenium": 19.9, "vitA": 0, "vitC": 0.5, "vitD": 0, "vitE": 0.9, "vitK": 34.1, "vitB1": 0.423, "vitB2": 0.058, "vitB3": 1.062, "vitB6": 0.417, "folate": 25, "vitB12": 0, "carbs": 26.89, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 12087", "source_version": "SR26 (2013)", "usda_name": "Nuts, cashew nuts, raw" }, { "slug": "cacahuetes", "name": "Cacahuetes sin sal", "state": "sin c\xE1scara", "category": "frutos secos", "basis": "100g", "allergens": ["cacahuetes"], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 567, "protein": 25.8, "fat": 49.24, "satfat": 6.834, "fiber": 8.5, "sugars": 3.97, "sodium": 18, "potassium": 705, "calcium": 92, "iron": 4.58, "magnesium": 168, "phosphorus": 376, "zinc": 3.27, "selenium": 7.2, "vitA": 0, "vitC": 0, "vitD": 0, "vitE": 8.33, "vitK": 0, "vitB1": 0.64, "vitB2": 0.135, "vitB3": 12.066, "vitB6": 0.348, "folate": 240, "vitB12": 0, "carbs": 7.63, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 16087", "source_version": "SR26 (2013)", "usda_name": "Peanuts, all types, raw" }, { "slug": "pipas-calabaza", "name": "Pipas de calabaza", "state": "sin c\xE1scara", "category": "frutos secos", "basis": "100g", "allergens": [], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 559, "protein": 30.23, "fat": 49.05, "satfat": 8.659, "fiber": 6, "sugars": 1.4, "sodium": 7, "potassium": 809, "calcium": 46, "iron": 8.82, "magnesium": 592, "phosphorus": 1233, "zinc": 7.81, "selenium": 9.4, "vitA": 1, "vitC": 1.9, "vitD": 0, "vitE": 2.18, "vitK": 7.3, "vitB1": 0.273, "vitB2": 0.153, "vitB3": 4.987, "vitB6": 0.143, "folate": 58, "vitB12": 0, "carbs": 4.71, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 12014", "source_version": "SR26 (2013)", "usda_name": "Seeds, pumpkin and squash seed kernels, dried" }, { "slug": "pipas-girasol", "name": "Pipas de girasol sin sal", "state": "sin c\xE1scara", "category": "frutos secos", "basis": "100g", "allergens": [], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 584, "protein": 20.78, "fat": 51.46, "satfat": 4.455, "fiber": 8.6, "sugars": 2.62, "sodium": 9, "potassium": 645, "calcium": 78, "iron": 5.25, "magnesium": 325, "phosphorus": 660, "zinc": 5, "selenium": 53, "vitA": 3, "vitC": 1.4, "vitD": 0, "vitE": 35.17, "vitK": 0, "vitB1": 1.48, "vitB2": 0.355, "vitB3": 8.335, "vitB6": 1.345, "folate": 227, "vitB12": 0, "carbs": 11.4, "epadha": 0.014 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 12036", "source_version": "SR26 (2013)", "usda_name": "Seeds, sunflower seed kernels, dried" }, { "slug": "crema-cacahuete", "name": "Crema de cacahuete sin sal", "state": "untable", "category": "frutos secos", "basis": "100g", "allergens": ["cacahuetes"], "allergen_status": "unknown", "dairy": "none", "q": "available", "n": { "kcal": 588, "protein": 25.09, "fat": 50.39, "satfat": 10.292, "fiber": 6, "sugars": 9.22, "sodium": 17, "potassium": 649, "calcium": 43, "iron": 1.87, "magnesium": 154, "phosphorus": 358, "zinc": 2.91, "selenium": 5.6, "vitA": 0, "vitC": 0, "vitD": 0, "vitE": 8.99, "vitK": 0.6, "vitB1": 0.073, "vitB2": 0.105, "vitB3": 13.403, "vitB6": 0.543, "folate": 74, "vitB12": 0, "carbs": 13.56, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 16398", "source_version": "SR26 (2013)", "usda_name": "Peanut butter, smooth style, without salt" }, { "slug": "aceite-oliva", "name": "Aceite de oliva", "state": "aceite", "category": "grasas", "basis": "100g", "allergens": [], "allergen_status": "known", "dairy": "none", "q": "available", "n": { "kcal": 884, "protein": 0, "fat": 100, "satfat": 13.808, "fiber": 0, "sugars": 0, "sodium": 2, "potassium": 1, "calcium": 1, "iron": 0.56, "magnesium": 0, "phosphorus": 0, "zinc": 0, "selenium": 0, "vitA": 0, "vitC": 0, "vitD": 0, "vitE": 14.35, "vitK": 60.2, "vitB1": 0, "vitB2": 0, "vitB3": 0, "vitB6": 0, "folate": 0, "vitB12": 0, "carbs": 0, "epadha": 0 }, "source": "USDA National Nutrient Database for Standard Reference, Release 26", "source_id": "NDB 4053", "source_version": "SR26 (2013)", "usda_name": "Oil, olive, salad or cooking" }];
  }
});

// api/_lib/dieta/catalog.js
var CATALOG_FOODS;
var init_catalog = __esm({
  "api/_lib/dieta/catalog.js"() {
    init_foods();
    CATALOG_FOODS = Object.fromEntries(foods_default.map((f) => {
      const { n, q, ...rest } = f;
      const src = `USDA SR26 ${f.source_id}`;
      return [f.slug, { unit_g: null, density_g_ml: null, ...rest, version: 0, nutrients: Object.fromEntries(Object.entries(n).map(([k, v]) => [k, { v, q, src }])) }];
    }));
  }
});

// api/_lib/dieta/handler.js
var handler_exports = {};
__export(handler_exports, {
  dietaHandler: () => dietaHandler,
  startOwnerSession: () => startOwnerSession
});
function sameOrigin3(req) {
  const src = req.headers.origin || req.headers.referer;
  if (!src) return false;
  try {
    return new URL(src).host === req.headers.host;
  } catch {
    return false;
  }
}
function setCookie(res, token, maxAgeSec) {
  res.setHeader("Set-Cookie", `${COOKIE2}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAgeSec}`);
}
async function getSession2(pool2, req, res) {
  const token = parseCookies(req.headers.cookie)[COOKIE2];
  if (!token || token.length < 30) return null;
  const { rows } = await pool2.query(
    `SELECT s.id, s.owner_id, s.expires_at, s.rotated_at, u.email
       FROM diet_sessions s JOIN admin_users u ON u.id = s.owner_id
      WHERE s.token_hash = $1 AND s.revoked_at IS NULL AND s.expires_at > now()`,
    [sha256(token)]
  );
  const s = rows[0];
  if (!s) return null;
  let current = token;
  if (Date.now() - new Date(s.rotated_at).getTime() > ROTATE_AFTER_HOURS * 36e5) {
    current = randomToken(32);
    await pool2.query("UPDATE diet_sessions SET token_hash = $1, rotated_at = now() WHERE id = $2", [sha256(current), s.id]);
    setCookie(res, current, Math.max(60, Math.floor((new Date(s.expires_at).getTime() - Date.now()) / 1e3)));
  }
  return { id: s.id, ownerId: Number(s.owner_id), email: s.email };
}
async function tooManyAttempts(pool2, ip, email) {
  const { rows } = await pool2.query(
    `SELECT count(*) FILTER (WHERE ip = $1) AS by_ip, count(*) FILTER (WHERE email = $2) AS by_email
       FROM login_attempts WHERE NOT success AND ts > now() - interval '15 minutes'`,
    [ip, email]
  );
  return Number(rows[0].by_ip) >= 5 || Number(rows[0].by_email) >= 8;
}
async function login(pool2, req, res) {
  const ip = clientIp2(req);
  const email = String(req.body?.email || "").trim().toLowerCase().slice(0, 200);
  if (await tooManyAttempts(pool2, ip, email)) throw new HttpError(429, "Demasiados intentos. Espera 15 minutos.");
  const { rows } = await pool2.query("SELECT id, email, password_hash, totp_secret_enc FROM admin_users WHERE email = $1", [email]);
  const user = rows[0];
  const pwOk = verifyPassword(String(req.body?.password || ""), user?.password_hash);
  let step = null;
  if (user && pwOk) {
    step = verifyTotp(decrypt(user.totp_secret_enc), req.body?.code);
    if (step !== null) {
      const last = await pool2.query(`SELECT value FROM settings WHERE key = 'admin_totp_last'`);
      if (step <= Number(last.rows[0]?.value ?? 0)) step = null;
    }
  }
  const ok = Boolean(user && pwOk && step !== null);
  await pool2.query("INSERT INTO login_attempts (ip, email, success) VALUES ($1,$2,$3)", [ip, email, ok]);
  if (!ok) throw new HttpError(401, "Datos incorrectos.");
  await pool2.query(
    `INSERT INTO settings (key, value, updated_at) VALUES ('admin_totp_last', $1, now())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
    [JSON.stringify(step)]
  );
  const remember = req.body?.remember === false ? 0 : Number(req.body?.remember_days || 30);
  const days = remember === 0 ? 0 : REMEMBER_OPTIONS.includes(remember) ? remember : 30;
  const maxAge = days ? days * 86400 : SHORT_HOURS * 3600;
  const token = randomToken(32);
  await pool2.query(
    `INSERT INTO diet_sessions (owner_id, token_hash, ip, user_agent, remember_days, expires_at)
     VALUES ($1,$2,$3,$4,$5, now() + ($6 || ' seconds')::interval)`,
    [user.id, sha256(token), ip, String(req.headers["user-agent"] || "").slice(0, 300), days, String(maxAge)]
  );
  setCookie(res, token, maxAge);
  return { ok: true, email: user.email, remember_days: days };
}
async function startOwnerSession(pool2, req, res, ownerId) {
  const maxAge = 30 * 86400;
  const token = randomToken(32);
  await pool2.query(
    `INSERT INTO diet_sessions (owner_id, token_hash, ip, user_agent, remember_days, expires_at)
     VALUES ($1,$2,$3,$4,30, now() + ($5 || ' seconds')::interval)`,
    [ownerId, sha256(token), clientIp2(req), String(req.headers["user-agent"] || "").slice(0, 300), String(maxAge)]
  );
  setCookie(res, token, maxAge);
}
async function loadFoods(pool2, ownerId) {
  const { rows } = await pool2.query("SELECT * FROM diet_foods WHERE owner_id = $1", [ownerId]);
  const out = { ...CATALOG_FOODS };
  for (const r of rows) out[r.slug] = { ...CATALOG_FOODS[r.slug] || {}, ...r, own: true };
  return out;
}
async function loadPrices(pool2, ownerId) {
  const { rows } = await pool2.query(
    `SELECT DISTINCT ON (food_slug) food_slug, pack_net_g, pack_drained_g, price_eur, store, price_date, origin, offer, conditions
       FROM diet_food_prices WHERE owner_id = $1 ORDER BY food_slug, price_date DESC, id DESC`,
    [ownerId]
  );
  const out = {};
  for (const r of rows) out[r.food_slug] = r;
  return out;
}
async function loadProfile(pool2, ownerId) {
  const { rows } = await pool2.query("SELECT data, version FROM diet_profiles WHERE owner_id = $1", [ownerId]);
  return rows[0] ? { data: rows[0].data, version: rows[0].version } : { data: {}, version: 0 };
}
async function getPlan(pool2, ownerId, ws, recipes) {
  let { rows } = await pool2.query("SELECT id, week_start, data, version FROM diet_plans WHERE owner_id = $1 AND week_start = $2", [ownerId, ws]);
  if (!rows[0]) {
    await pool2.query(
      "INSERT INTO diet_plans (owner_id, week_start, data) VALUES ($1,$2,$3) ON CONFLICT (owner_id, week_start) DO NOTHING",
      [ownerId, ws, JSON.stringify(buildWeek(ws, recipes, addDays2))]
    );
    rows = (await pool2.query("SELECT id, week_start, data, version FROM diet_plans WHERE owner_id = $1 AND week_start = $2", [ownerId, ws])).rows;
  }
  return { id: Number(rows[0].id), week_start: ws, data: rows[0].data, version: rows[0].version };
}
async function bootstrap(pool2, s, q) {
  const ws = weekParam(q);
  const [foods, recipes, prices, profile] = await Promise.all([loadFoods(pool2, s.ownerId), loadRecipes(pool2, s.ownerId), loadPrices(pool2, s.ownerId), loadProfile(pool2, s.ownerId)]);
  const plan = await getPlan(pool2, s.ownerId, ws, recipes);
  const we = addDays2(ws, 6);
  const [cons, meas, symp, pantry, checks, hist, goals] = await Promise.all([
    pool2.query("SELECT id, day::text AS day, slot, meal_name, items, snapshot FROM diet_consumption_entries WHERE owner_id=$1 AND day BETWEEN $2 AND $3 ORDER BY created_at", [s.ownerId, ws, we]),
    pool2.query(`SELECT id, day::text AS day, kind, weight_kg, systolic, diastolic, context FROM diet_measurements WHERE owner_id=$1 AND day >= current_date - 365 ORDER BY day, id`, [s.ownerId]),
    pool2.query(`SELECT id, day::text AS day, bloating, pain, bowel, notes FROM diet_symptom_entries WHERE owner_id=$1 AND day >= current_date - 365 ORDER BY day, id`, [s.ownerId]),
    pool2.query("SELECT food_slug, grams FROM diet_pantry_items WHERE owner_id=$1", [s.ownerId]),
    pool2.query("SELECT food_slug, bought FROM diet_shopping_checks WHERE owner_id=$1 AND week_start=$2", [s.ownerId, ws]),
    pool2.query("SELECT id, day::text AS day, meal_id, summary, undone_at, created_at FROM diet_change_history WHERE owner_id=$1 AND plan_id=$2 ORDER BY id DESC LIMIT 20", [s.ownerId, plan.id]),
    pool2.query("SELECT id, nutrient, kind, value, unit, period, source, status FROM diet_goals WHERE owner_id=$1 ORDER BY id", [s.ownerId])
  ]);
  return {
    ok: true,
    today: madridDate(),
    email: s.email,
    week_start: ws,
    profile: profile.data,
    profile_version: profile.version,
    foods: Object.values(foods).map(publicFood),
    recipes: Object.values(recipes).map(publicRecipe),
    prices: Object.fromEntries(Object.entries(prices).map(([k, p]) => [k, { ...p, price_eur: Number(p.price_eur), pack_net_g: Number(p.pack_net_g), pack_drained_g: p.pack_drained_g == null ? null : Number(p.pack_drained_g), price_date: String(p.price_date).slice(0, 10) }])),
    plan: { id: plan.id, version: plan.version, data: plan.data },
    consumption: cons.rows,
    measurements: meas.rows.map((r) => ({ ...r, weight_kg: r.weight_kg == null ? null : Number(r.weight_kg) })),
    symptoms: symp.rows,
    pantry: pantry.rows.map((r) => ({ food_slug: r.food_slug, grams: Number(r.grams) })),
    checks: checks.rows,
    history: hist.rows,
    goals: goals.rows.map((g) => ({ ...g, value: g.value == null ? null : Number(g.value) })),
    tolerances: { ...DEFAULT_TOLERANCES, ...profile.data.tolerances || {} }
  };
}
function cleanItems(items, foods) {
  if (!Array.isArray(items) || items.length === 0 || items.length > 30) throw bad("Lista de alimentos no v\xE1lida");
  return items.map((it) => {
    if (!slugOk(it.food) || !foods[it.food]) throw bad("Alimento desconocido");
    const out = { food: it.food };
    if (it.g != null) out.g = num2(it.g, 0, 5e3, "Gramos");
    else if (it.units != null) out.units = num2(it.units, 0, 50, "Unidades");
    else if (it.ml != null) out.ml = num2(it.ml, 0, 5e3, "Mililitros");
    else throw bad("Falta la cantidad");
    return out;
  });
}
function findMeal(plan, day2, mealId) {
  const d = plan.data.days?.[day2];
  const m = d?.meals?.find((x) => x.id === mealId);
  if (!m) throw bad("Comida no encontrada");
  return m;
}
async function swapApply(pool2, s, body2) {
  const ws = weekParam({ week: body2.week });
  if (!keyOk(body2.client_key)) throw bad("Clave de operaci\xF3n no v\xE1lida");
  const [foods0, recipes, profile] = await Promise.all([loadFoods(pool2, s.ownerId), loadRecipes(pool2, s.ownerId), loadProfile(pool2, s.ownerId)]);
  const foods = engineFoods(foods0);
  const plan = await getPlan(pool2, s.ownerId, ws, recipes);
  const dup = await pool2.query("SELECT 1 FROM diet_change_history WHERE owner_id=$1 AND summary LIKE $2", [s.ownerId, `%[${body2.client_key}]`]);
  if (dup.rows[0]) return { ok: true, duplicate: true };
  if (Number(body2.version) !== plan.version) throw new HttpError(409, "El plan cambi\xF3 en otro dispositivo. Recarga y vuelve a intentarlo.");
  if (!isYmd(body2.day)) throw bad("Fecha no v\xE1lida");
  const meal = findMeal(plan, body2.day, String(body2.meal_id));
  if (meal.locked) throw bad("La comida est\xE1 bloqueada");
  const items = cleanItems(body2.items, foods);
  if (new Set(items.map((i) => i.food)).size !== items.length) throw bad("Alimento repetido");
  const restr = checkRestrictions(items, foods, profile.data);
  if (restr.violations.length) throw bad(`No compatible con tus restricciones: ${restr.violations[0]}`);
  if (restr.pending.some((p) => /lácteo pendiente/.test(p)) && body2.accept_pending !== true) throw bad("Hay un l\xE1cteo pendiente de aclarar; ac\xE9ptalo expl\xEDcitamente o ind\xEDcalo en Ajustes");
  const name = String(body2.name || "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 120) || meal.name;
  const before = { ...meal };
  const after = {
    ...meal,
    recipe: String(body2.recipe || "personalizado").slice(0, 160),
    name,
    items,
    prep: String(body2.prep || "").replace(/[\u0000-\u001f<>]/g, "").slice(0, 600) || null,
    minutes: body2.minutes == null ? null : Math.round(num2(body2.minutes, 0, 600, "Minutos"))
  };
  const data = JSON.parse(JSON.stringify(plan.data));
  const idx = data.days[body2.day].meals.findIndex((m) => m.id === meal.id);
  data.days[body2.day].meals[idx] = after;
  const client = await pool2.connect();
  try {
    await client.query("BEGIN");
    const upd = await client.query("UPDATE diet_plans SET data=$1, version=version+1, updated_at=now() WHERE id=$2 AND version=$3", [JSON.stringify(data), plan.id, plan.version]);
    if (!upd.rowCount) throw new HttpError(409, "El plan cambi\xF3 en otro dispositivo. Recarga y vuelve a intentarlo.");
    await client.query(
      "INSERT INTO diet_change_history (owner_id, plan_id, day, meal_id, summary, before, after) VALUES ($1,$2,$3,$4,$5,$6,$7)",
      [s.ownerId, plan.id, body2.day, meal.id, `${meal.name} \u2192 ${name} [${body2.client_key}]`, JSON.stringify(before), JSON.stringify(after)]
    );
    await client.query("COMMIT");
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {
    });
    throw e;
  } finally {
    client.release();
  }
  return { ok: true };
}
async function swapUndo(pool2, s, body2) {
  const id = num2(body2.history_id, 1, 1e12, "Historial");
  const client = await pool2.connect();
  try {
    await client.query("BEGIN");
    const { rows } = await client.query("SELECT id, plan_id, day::text AS day, meal_id, before FROM diet_change_history WHERE id=$1 AND owner_id=$2 AND undone_at IS NULL FOR UPDATE", [id, s.ownerId]);
    const h = rows[0];
    if (!h) throw bad("Cambio no encontrado o ya deshecho");
    const { rows: pr } = await client.query("SELECT id, data FROM diet_plans WHERE id=$1 AND owner_id=$2 FOR UPDATE", [h.plan_id, s.ownerId]);
    const data = pr[0].data;
    const idx = data.days[h.day]?.meals.findIndex((m) => m.id === h.meal_id);
    if (idx == null || idx < 0) throw bad("Comida no encontrada");
    data.days[h.day].meals[idx] = h.before;
    await client.query("UPDATE diet_plans SET data=$1, version=version+1, updated_at=now() WHERE id=$2", [JSON.stringify(data), h.plan_id]);
    await client.query("UPDATE diet_change_history SET undone_at=now() WHERE id=$1", [id]);
    await client.query("COMMIT");
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {
    });
    throw e;
  } finally {
    client.release();
  }
  return { ok: true };
}
async function toggleLock(pool2, s, body2) {
  const ws = weekParam({ week: body2.week });
  const recipes = await loadRecipes(pool2, s.ownerId);
  const plan = await getPlan(pool2, s.ownerId, ws, recipes);
  if (Number(body2.version) !== plan.version) throw new HttpError(409, "El plan cambi\xF3 en otro dispositivo. Recarga.");
  const meal = findMeal(plan, body2.day, String(body2.meal_id));
  const data = JSON.parse(JSON.stringify(plan.data));
  const m = data.days[body2.day].meals.find((x) => x.id === meal.id);
  m.locked = !m.locked;
  const upd = await pool2.query("UPDATE diet_plans SET data=$1, version=version+1, updated_at=now() WHERE id=$2 AND version=$3", [JSON.stringify(data), plan.id, plan.version]);
  if (!upd.rowCount) throw new HttpError(409, "El plan cambi\xF3 en otro dispositivo. Recarga.");
  return { ok: true };
}
async function consume(pool2, s, body2) {
  if (!isYmd(body2.day)) throw bad("Fecha no v\xE1lida");
  if (!keyOk(body2.client_key)) throw bad("Clave de operaci\xF3n no v\xE1lida");
  const slot = String(body2.slot || "");
  if (!["desayuno", "mediamanana", "comida", "merienda", "cena", "otro"].includes(slot)) throw bad("Toma no v\xE1lida");
  const foods = engineFoods(await loadFoods(pool2, s.ownerId));
  const items = cleanItems(body2.items, foods);
  const res = computeItems(items, foods);
  const snapshot = {
    computed: Object.fromEntries(Object.entries(res).map(([k, v]) => [k, { value: v.value, complete: v.complete, missing: v.missing }])),
    foods: Object.fromEntries(items.map((i) => [i.food, { name: foods[i.food].name, version: foods[i.food].version, nutrients: foods[i.food].nutrients, source: foods[i.food].source }])),
    taken_at: (/* @__PURE__ */ new Date()).toISOString()
  };
  const r = await pool2.query(
    `INSERT INTO diet_consumption_entries (owner_id, day, slot, meal_name, items, snapshot, client_key)
     VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (owner_id, client_key) DO NOTHING RETURNING id`,
    [s.ownerId, body2.day, slot, String(body2.meal_name || "").slice(0, 120), JSON.stringify(items), JSON.stringify(snapshot), body2.client_key]
  );
  return { ok: true, duplicate: !r.rows[0] };
}
async function saveFood(pool2, s, body2) {
  const foods = await loadFoods(pool2, s.ownerId);
  const base = foods[String(body2.slug)];
  if (!base) throw bad("Alimento no encontrado");
  const nutrients = {};
  for (const [k, e] of Object.entries(body2.nutrients || {})) {
    if (!NUTRIENT_KEYS.has(k)) throw bad(`Nutriente desconocido: ${k}`);
    if (e == null || e.v == null || e.v === "") continue;
    const q = QUALITIES.includes(e.q) ? e.q : "available";
    const v = num2(e.v, 0, 1e5, `Valor de ${k}`);
    if (q === "unknown") continue;
    nutrients[k] = { v, q, src: String(e.src || body2.source || "").slice(0, 200) };
  }
  const unit_g = body2.unit_g === "" || body2.unit_g == null ? null : num2(body2.unit_g, 0.1, 5e3, "Peso por unidad");
  const density = body2.density_g_ml === "" || body2.density_g_ml == null ? null : num2(body2.density_g_ml, 0.1, 5, "Densidad");
  const dairy = ["none", "lactose_free", "with_lactose", "unknown"].includes(body2.dairy) ? body2.dairy : base.dairy;
  const allergenStatus = body2.allergen_status === "known" ? "known" : "unknown";
  const allergens = Array.isArray(body2.allergens) ? body2.allergens.map((a) => String(a).toLowerCase().slice(0, 40)).slice(0, 20) : base.allergens;
  await pool2.query(
    `INSERT INTO diet_foods (owner_id, slug, name, state, basis, density_g_ml, unit_g, allergens, allergen_status, dairy, category, nutrients, source, source_id, source_version, consulted_on, version)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,1)
     ON CONFLICT ((COALESCE(owner_id, 0)), slug) DO UPDATE SET density_g_ml=EXCLUDED.density_g_ml, unit_g=EXCLUDED.unit_g, allergens=EXCLUDED.allergens,
       allergen_status=EXCLUDED.allergen_status, dairy=EXCLUDED.dairy, nutrients=EXCLUDED.nutrients, source=EXCLUDED.source, source_id=EXCLUDED.source_id,
       source_version=EXCLUDED.source_version, consulted_on=EXCLUDED.consulted_on, version=diet_foods.version+1, updated_at=now()`,
    [
      s.ownerId,
      base.slug,
      base.name,
      base.state,
      base.basis,
      density,
      unit_g,
      allergens,
      allergenStatus,
      dairy,
      base.category,
      JSON.stringify(nutrients),
      String(body2.source || "").slice(0, 300) || null,
      String(body2.source_id || "").slice(0, 120) || null,
      String(body2.source_version || "").slice(0, 80) || null,
      isYmd(body2.consulted_on) ? body2.consulted_on : null
    ]
  );
  return { ok: true };
}
async function savePrice(pool2, s, body2) {
  const foods = await loadFoods(pool2, s.ownerId);
  if (!foods[String(body2.food_slug)]) throw bad("Alimento desconocido");
  await pool2.query(
    `INSERT INTO diet_food_prices (owner_id, food_slug, pack_net_g, pack_drained_g, price_eur, store, price_date, origin, offer, conditions)
     VALUES ($1,$2,$3,$4,$5,$6,$7,'manual',$8,$9)`,
    [
      s.ownerId,
      body2.food_slug,
      num2(body2.pack_net_g, 1, 1e5, "Contenido neto"),
      body2.pack_drained_g ? num2(body2.pack_drained_g, 1, 1e5, "Peso escurrido") : null,
      num2(body2.price_eur, 0, 1e4, "Precio"),
      String(body2.store || "").slice(0, 80) || null,
      isYmd(body2.price_date) ? body2.price_date : madridDate(),
      body2.offer === true,
      String(body2.conditions || "").slice(0, 200) || null
    ]
  );
  return { ok: true };
}
async function savePantry(pool2, s, body2) {
  const foods = await loadFoods(pool2, s.ownerId);
  if (!foods[String(body2.food_slug)]) throw bad("Alimento desconocido");
  await pool2.query(
    `INSERT INTO diet_pantry_items (owner_id, food_slug, grams) VALUES ($1,$2,$3)
     ON CONFLICT (owner_id, food_slug) DO UPDATE SET grams=EXCLUDED.grams, updated_at=now()`,
    [s.ownerId, body2.food_slug, num2(body2.grams, 0, 1e5, "Gramos")]
  );
  return { ok: true };
}
async function saveCheck(pool2, s, body2) {
  const ws = weekParam({ week: body2.week });
  const foods = await loadFoods(pool2, s.ownerId);
  if (!foods[String(body2.food_slug)]) throw bad("Alimento desconocido");
  await pool2.query(
    `INSERT INTO diet_shopping_checks (owner_id, week_start, food_slug, bought) VALUES ($1,$2,$3,$4)
     ON CONFLICT (owner_id, week_start, food_slug) DO UPDATE SET bought=EXCLUDED.bought`,
    [s.ownerId, ws, body2.food_slug, body2.bought !== false]
  );
  return { ok: true };
}
async function saveProfile(pool2, s, body2) {
  const input = body2.data && typeof body2.data === "object" ? body2.data : {};
  const data = {};
  for (const k of PROFILE_FIELDS) if (k in input) data[k] = input[k];
  if (data.milk_status && !["unknown", "lactose_intolerance", "milk_protein_allergy", "none"].includes(data.milk_status)) throw bad("Estado de leche no v\xE1lido");
  if (data.birth_date && !isYmd(data.birth_date)) throw bad("Fecha de nacimiento no v\xE1lida");
  if (data.weight_date && !isYmd(data.weight_date)) throw bad("Fecha de peso no v\xE1lida");
  for (const [k, lo, hi] of [["height_cm", 100, 250], ["weight_kg", 30, 400], ["weekly_budget_eur", 0, 5e3], ["diners", 1, 20], ["cook_minutes", 0, 600]]) {
    if (data[k] === "" || data[k] == null) delete data[k];
    else data[k] = num2(data[k], lo, hi, k);
  }
  if (data.excluded != null) data.excluded = (Array.isArray(data.excluded) ? data.excluded : String(data.excluded).split(",")).map((x) => String(x).trim().toLowerCase()).filter(Boolean).slice(0, 50);
  for (const k of ["conditions_note", "digestive_note", "weight_goal_note", "stores", "disliked", "equipment"]) if (data[k] != null) data[k] = String(data[k]).slice(0, 500);
  if (data.tolerances) {
    const t = {};
    for (const k of Object.keys(DEFAULT_TOLERANCES)) if (data.tolerances[k] != null && data.tolerances[k] !== "") t[k] = num2(data.tolerances[k], 0, 100, k);
    data.tolerances = t;
  }
  const cur = await loadProfile(pool2, s.ownerId);
  if (cur.version && Number(body2.version) !== cur.version) throw new HttpError(409, "El perfil cambi\xF3 en otro dispositivo. Recarga.");
  const merged = { ...cur.data, ...data };
  if (cur.version) {
    const u = await pool2.query("UPDATE diet_profiles SET data=$1, version=version+1, updated_at=now() WHERE owner_id=$2 AND version=$3", [JSON.stringify(merged), s.ownerId, cur.version]);
    if (!u.rowCount) throw new HttpError(409, "El perfil cambi\xF3 en otro dispositivo. Recarga.");
  } else {
    await pool2.query("INSERT INTO diet_profiles (owner_id, data) VALUES ($1,$2) ON CONFLICT (owner_id) DO NOTHING", [s.ownerId, JSON.stringify(merged)]);
  }
  return { ok: true };
}
async function saveGoal(pool2, s, body2) {
  const nutrient = String(body2.nutrient || "");
  if (!NUTRIENT_KEYS.has(nutrient) && nutrient !== "salt") throw bad("Nutriente no v\xE1lido");
  const kind = ["objetivo", "minimo", "maximo", "referencia"].includes(body2.kind) ? body2.kind : null;
  if (!kind) throw bad("Tipo no v\xE1lido");
  const unit = String(body2.unit || "").slice(0, 10);
  await pool2.query(
    `INSERT INTO diet_goals (owner_id, nutrient, kind, value, unit, period, source, status) VALUES ($1,$2,$3,$4,$5,'dia',$6,'introducido')`,
    [s.ownerId, nutrient, kind, num2(body2.value, 0, 1e5, "Valor"), unit, String(body2.source || "").slice(0, 200) || null]
  );
  return { ok: true };
}
async function deleteGoal(pool2, s, body2) {
  await pool2.query("DELETE FROM diet_goals WHERE id=$1 AND owner_id=$2", [num2(body2.id, 1, 1e12, "Objetivo"), s.ownerId]);
  return { ok: true };
}
async function saveMeasure(pool2, s, body2) {
  if (!isYmd(body2.day)) throw bad("Fecha no v\xE1lida");
  if (!keyOk(body2.client_key)) throw bad("Clave de operaci\xF3n no v\xE1lida");
  if (body2.kind === "peso") {
    await pool2.query(
      "INSERT INTO diet_measurements (owner_id, day, kind, weight_kg, context, client_key) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (owner_id, client_key) DO NOTHING",
      [s.ownerId, body2.day, "peso", num2(body2.weight_kg, 20, 500, "Peso"), String(body2.context || "").slice(0, 200) || null, body2.client_key]
    );
  } else if (body2.kind === "tension") {
    await pool2.query(
      "INSERT INTO diet_measurements (owner_id, day, kind, systolic, diastolic, context, client_key) VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (owner_id, client_key) DO NOTHING",
      [s.ownerId, body2.day, "tension", Math.round(num2(body2.systolic, 50, 300, "Sist\xF3lica")), Math.round(num2(body2.diastolic, 30, 200, "Diast\xF3lica")), String(body2.context || "").slice(0, 200) || null, body2.client_key]
    );
  } else throw bad("Tipo no v\xE1lido");
  return { ok: true };
}
async function saveSymptom(pool2, s, body2) {
  if (!isYmd(body2.day)) throw bad("Fecha no v\xE1lida");
  if (!keyOk(body2.client_key)) throw bad("Clave de operaci\xF3n no v\xE1lida");
  const opt = /* @__PURE__ */ __name((v) => v === "" || v == null ? null : Math.round(num2(v, 0, 10, "Escala")), "opt");
  await pool2.query(
    "INSERT INTO diet_symptom_entries (owner_id, day, bloating, pain, bowel, notes, client_key) VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (owner_id, client_key) DO NOTHING",
    [s.ownerId, body2.day, opt(body2.bloating), opt(body2.pain), String(body2.bowel || "").slice(0, 80) || null, String(body2.notes || "").slice(0, 300) || null, body2.client_key]
  );
  return { ok: true };
}
async function deleteRow(pool2, s, body2) {
  const table = { consumption: "diet_consumption_entries", measurement: "diet_measurements", symptom: "diet_symptom_entries" }[body2.table];
  if (!table) throw bad("Tabla no v\xE1lida");
  await pool2.query(`DELETE FROM ${table} WHERE id=$1 AND owner_id=$2`, [num2(body2.id, 1, 1e12, "Registro"), s.ownerId]);
  return { ok: true };
}
async function exportAll(pool2, s) {
  const out = { exported_at: (/* @__PURE__ */ new Date()).toISOString() };
  for (const t of OWNED) out[t] = (await pool2.query(`SELECT * FROM ${t} WHERE owner_id=$1`, [s.ownerId])).rows;
  out.diet_foods = (await pool2.query("SELECT * FROM diet_foods WHERE owner_id=$1", [s.ownerId])).rows;
  out.diet_recipes = (await pool2.query("SELECT * FROM diet_recipes WHERE owner_id=$1", [s.ownerId])).rows;
  return out;
}
async function deleteAll(pool2, s, body2) {
  if (body2.confirm !== CONFIRM) throw bad(`Escribe exactamente \xAB${CONFIRM}\xBB para confirmar`);
  const client = await pool2.connect();
  try {
    await client.query("BEGIN");
    for (const t of [...OWNED.filter((t2) => t2 !== "diet_change_history" && t2 !== "diet_plans"), "diet_change_history", "diet_plans", "diet_foods", "diet_recipes"]) {
      await client.query(`DELETE FROM ${t} WHERE owner_id=$1`, [s.ownerId]);
    }
    await client.query("COMMIT");
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {
    });
    throw e;
  } finally {
    client.release();
  }
  return { ok: true };
}
async function listSessions(pool2, s) {
  const { rows } = await pool2.query(
    `SELECT id, ip, user_agent, remember_days, created_at, expires_at FROM diet_sessions WHERE owner_id=$1 AND revoked_at IS NULL AND expires_at > now() ORDER BY id DESC`,
    [s.ownerId]
  );
  return { ok: true, sessions: rows.map((r) => ({ ...r, current: Number(r.id) === s.id })) };
}
async function dietaHandler(req, res, route) {
  res.setHeader("Cache-Control", "no-store, private");
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  const send = /* @__PURE__ */ __name((status, body2) => res.status(status).send(JSON.stringify(body2)), "send");
  try {
    const pool2 = getPool();
    const sub = route.replace(/^dieta\/?/, "");
    if (req.method === "POST" && (!sameOrigin3(req) || req.headers["x-requested-with"] !== "dieta")) throw new HttpError(403, "Origen no permitido");
    if (sub === "login") {
      if (req.method !== "POST") throw new HttpError(405, "M\xE9todo no permitido");
      return send(200, await login(pool2, req, res));
    }
    const session = await getSession2(pool2, req, res);
    if (!session) return send(401, { ok: false, error: "No autenticado" });
    if (sub === "logout" && req.method === "POST") {
      await pool2.query("UPDATE diet_sessions SET revoked_at=now() WHERE id=$1", [session.id]);
      setCookie(res, "", 0);
      return send(200, { ok: true });
    }
    if (sub === "logout-all" && req.method === "POST") {
      await pool2.query("UPDATE diet_sessions SET revoked_at=now() WHERE owner_id=$1 AND revoked_at IS NULL", [session.ownerId]);
      setCookie(res, "", 0);
      return send(200, { ok: true });
    }
    if (req.method === "GET") {
      if (sub === "bootstrap") return send(200, await bootstrap(pool2, session, req.query));
      if (sub === "export") {
        res.setHeader("Content-Disposition", 'attachment; filename="dieta-export.json"');
        return send(200, await exportAll(pool2, session));
      }
      if (sub === "sessions") return send(200, await listSessions(pool2, session));
      throw new HttpError(404, "No encontrado");
    }
    if (req.method === "POST") {
      const fn = POST_ROUTES[sub];
      if (!fn) throw new HttpError(404, "No encontrado");
      return send(200, await fn(pool2, session, req.body || {}));
    }
    throw new HttpError(405, "M\xE9todo no permitido");
  } catch (e) {
    if (e instanceof HttpError) return send(e.status, { ok: false, error: e.message });
    console.error("dieta:", e.message);
    return send(500, { ok: false, error: "Error interno" });
  }
}
var COOKIE2, SHORT_HOURS, REMEMBER_OPTIONS, ROTATE_AFTER_HOURS, NUTRIENT_KEYS, clientIp2, HttpError, bad, RECIPES, loadRecipes, publicFood, publicRecipe, engineFoods, weekParam, num2, slugOk, keyOk, PROFILE_FIELDS, OWNED, CONFIRM, POST_ROUTES;
var init_handler = __esm({
  "api/_lib/dieta/handler.js"() {
    init_db();
    init_adminSecurity();
    init_nutrition();
    init_menu();
    init_catalog();
    COOKIE2 = "__Host-cc_diet";
    SHORT_HOURS = 12;
    REMEMBER_OPTIONS = [7, 30, 60];
    ROTATE_AFTER_HOURS = 24;
    NUTRIENT_KEYS = new Set(NUTRIENTS.map((n) => n.key));
    clientIp2 = /* @__PURE__ */ __name((req) => String(req.headers["x-real-ip"] || req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "desconocida", "clientIp");
    __name(sameOrigin3, "sameOrigin");
    HttpError = class extends Error {
      static {
        __name(this, "HttpError");
      }
      constructor(status, msg) {
        super(msg);
        this.status = status;
      }
    };
    bad = /* @__PURE__ */ __name((msg) => new HttpError(400, msg), "bad");
    __name(setCookie, "setCookie");
    __name(getSession2, "getSession");
    __name(tooManyAttempts, "tooManyAttempts");
    __name(login, "login");
    __name(startOwnerSession, "startOwnerSession");
    RECIPES = Object.fromEntries(SEED_RECIPES.map((r) => [r.slug, r]));
    __name(loadFoods, "loadFoods");
    loadRecipes = /* @__PURE__ */ __name(async () => RECIPES, "loadRecipes");
    __name(loadPrices, "loadPrices");
    __name(loadProfile, "loadProfile");
    publicFood = /* @__PURE__ */ __name((f) => ({
      slug: f.slug,
      name: f.name,
      state: f.state,
      basis: f.basis,
      density_g_ml: f.density_g_ml == null ? null : Number(f.density_g_ml),
      unit_g: f.unit_g == null ? null : Number(f.unit_g),
      allergens: f.allergens,
      allergen_status: f.allergen_status,
      dairy: f.dairy,
      category: f.category,
      nutrients: f.nutrients,
      source: f.source,
      source_id: f.source_id,
      source_version: f.source_version,
      consulted_on: f.consulted_on,
      version: f.version || 0,
      own: Boolean(f.own)
    }), "publicFood");
    publicRecipe = /* @__PURE__ */ __name((r) => ({ slug: r.slug, name: r.name, slot: r.slot, ingredients: r.ingredients, prep: r.prep, active_minutes: r.active_minutes, tags: r.tags }), "publicRecipe");
    engineFoods = /* @__PURE__ */ __name((foods) => Object.fromEntries(Object.entries(foods).map(([k, f]) => [k, {
      ...f,
      density_g_ml: f.density_g_ml == null ? null : Number(f.density_g_ml),
      unit_g: f.unit_g == null ? null : Number(f.unit_g)
    }])), "engineFoods");
    __name(getPlan, "getPlan");
    weekParam = /* @__PURE__ */ __name((q) => {
      const raw = q.week || madridDate();
      if (!isYmd(raw)) throw bad("Fecha no v\xE1lida");
      const ws = weekStart(raw);
      const today = weekStart(madridDate());
      const diff = Math.abs((Date.parse(ws) - Date.parse(today)) / 6048e5);
      if (diff > 52) throw bad("Semana fuera de rango");
      return ws;
    }, "weekParam");
    __name(bootstrap, "bootstrap");
    num2 = /* @__PURE__ */ __name((v, min, max, name) => {
      const n = Number(v);
      if (!Number.isFinite(n) || n < min || n > max) throw bad(`${name} no v\xE1lido`);
      return n;
    }, "num");
    slugOk = /* @__PURE__ */ __name((s) => typeof s === "string" && /^[a-z0-9-]{1,80}$/.test(s), "slugOk");
    keyOk = /* @__PURE__ */ __name((s) => typeof s === "string" && /^[A-Za-z0-9:_-]{8,80}$/.test(s), "keyOk");
    __name(cleanItems, "cleanItems");
    __name(findMeal, "findMeal");
    __name(swapApply, "swapApply");
    __name(swapUndo, "swapUndo");
    __name(toggleLock, "toggleLock");
    __name(consume, "consume");
    __name(saveFood, "saveFood");
    __name(savePrice, "savePrice");
    __name(savePantry, "savePantry");
    __name(saveCheck, "saveCheck");
    PROFILE_FIELDS = [
      "birth_date",
      "height_cm",
      "weight_kg",
      "weight_date",
      "goal",
      "activity",
      "milk_status",
      "excluded",
      "conditions_note",
      "digestive_note",
      "weekly_budget_eur",
      "diners",
      "stores",
      "disliked",
      "cook_minutes",
      "equipment",
      "meal_times",
      "tolerances",
      "weight_goal_note"
    ];
    __name(saveProfile, "saveProfile");
    __name(saveGoal, "saveGoal");
    __name(deleteGoal, "deleteGoal");
    __name(saveMeasure, "saveMeasure");
    __name(saveSymptom, "saveSymptom");
    __name(deleteRow, "deleteRow");
    OWNED = ["diet_profiles", "diet_goals", "diet_food_prices", "diet_plans", "diet_consumption_entries", "diet_measurements", "diet_symptom_entries", "diet_pantry_items", "diet_shopping_checks", "diet_change_history"];
    __name(exportAll, "exportAll");
    CONFIRM = "BORRAR MIS DATOS DE DIETA";
    __name(deleteAll, "deleteAll");
    __name(listSessions, "listSessions");
    POST_ROUTES = {
      "swap/apply": swapApply,
      "swap/undo": swapUndo,
      "meal/lock": toggleLock,
      consume,
      "food/save": saveFood,
      "price/save": savePrice,
      "pantry/save": savePantry,
      "shopping/check": saveCheck,
      "profile/save": saveProfile,
      "goal/save": saveGoal,
      "goal/delete": deleteGoal,
      "measure/save": saveMeasure,
      "symptom/save": saveSymptom,
      "row/delete": deleteRow,
      "data/delete": deleteAll
    };
    __name(dietaHandler, "dietaHandler");
  }
});

// api/_lib/qpush/core.js
import crypto4 from "crypto";
function normalizeBase(input) {
  if (input == null) return null;
  let s = String(input).trim();
  if (s === "" || s === "/") return "";
  if (!s.startsWith("/")) s = "/" + s;
  s = s.replace(/\/+$/, "");
  return /^(\/[A-Za-z0-9._~-]+)+$/.test(s) ? s : null;
}
function resolveBase(env, fromRewrite) {
  if (env.BASE_PATH != null && String(env.BASE_PATH).trim() !== "") return normalizeBase(env.BASE_PATH);
  if (env.CALL_SLUG) return normalizeBase(env.CALL_SLUG);
  const r = normalizeBase(fromRewrite);
  return r != null ? r : DEFAULT_BASE;
}
function normalizePhone(input, defaultCountry = "34") {
  if (input == null) return null;
  let s = String(input).trim();
  s = s.replace(/^tel:/i, "").replace(/[;,?#].*$/, "");
  s = decodeURIComponent_(s);
  if (!/^[\d\s()+.\- ]+$/.test(s)) return null;
  let plus = false;
  if (s.startsWith("+")) plus = true;
  let d = s.replace(/\D/g, "");
  if (!d) return null;
  if (!plus && d.startsWith("00")) {
    plus = true;
    d = d.slice(2);
  }
  if (!plus) {
    if (d.length === 9 && /^[6789]/.test(d)) d = defaultCountry + d;
    else if (d.startsWith(defaultCountry) && d.length === 9 + defaultCountry.length) {
    } else return null;
  }
  if (d.length < 8 || d.length > 15 || d[0] === "0") return null;
  return "+" + d;
}
function findPhone(text2) {
  const found = [];
  for (const m of String(text2 || "").matchAll(CANDIDATE)) {
    const n = normalizePhone(m[0].trim());
    if (n) found.push({ n, plus: /^(\+|00)/.test(m[0].trim()) });
  }
  const hit = found.find((f) => f.plus) || found[0];
  return hit ? hit.n : null;
}
function prettyPhone(n) {
  const m = /^\+34(\d{3})(\d{2})(\d{2})(\d{2})$/.exec(n);
  return m ? `+34 ${m[1]} ${m[2]} ${m[3]} ${m[4]}` : n;
}
function cleanSourceUrl(v) {
  if (!v) return null;
  try {
    const u = new URL(String(v));
    return /^https?:$/.test(u.protocol) ? u.toString().slice(0, 500) : null;
  } catch {
    return null;
  }
}
function safeEq(a, b) {
  const ha = crypto4.createHash("sha256").update(String(a)).digest();
  const hb = crypto4.createHash("sha256").update(String(b)).digest();
  return crypto4.timingSafeEqual(ha, hb);
}
function pairingCode() {
  const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const b = crypto4.randomBytes(8);
  let out = "";
  for (let i = 0; i < 8; i++) out += A[b[i] % A.length];
  return out;
}
function crc32(buf) {
  let c = 4294967295;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 255] ^ c >>> 8;
  return (c ^ 4294967295) >>> 0;
}
function buildZip(files) {
  const locals = [], centrals = [];
  let offset = 0;
  const DATE = 46 << 9 | 11 << 5 | 17, TIME = 0;
  for (const [name, data] of Object.entries(files)) {
    const nameBuf = Buffer.from(name, "utf8"), crc = crc32(data);
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(67324752, 0);
    lh.writeUInt16LE(20, 4);
    lh.writeUInt16LE(2048, 6);
    lh.writeUInt16LE(0, 8);
    lh.writeUInt16LE(TIME, 10);
    lh.writeUInt16LE(DATE, 12);
    lh.writeUInt32LE(crc, 14);
    lh.writeUInt32LE(data.length, 18);
    lh.writeUInt32LE(data.length, 22);
    lh.writeUInt16LE(nameBuf.length, 26);
    lh.writeUInt16LE(0, 28);
    locals.push(lh, nameBuf, data);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(33639248, 0);
    ch.writeUInt16LE(20, 4);
    ch.writeUInt16LE(20, 6);
    ch.writeUInt16LE(2048, 8);
    ch.writeUInt16LE(0, 10);
    ch.writeUInt16LE(TIME, 12);
    ch.writeUInt16LE(DATE, 14);
    ch.writeUInt32LE(crc, 16);
    ch.writeUInt32LE(data.length, 20);
    ch.writeUInt32LE(data.length, 24);
    ch.writeUInt16LE(nameBuf.length, 28);
    ch.writeUInt32LE(0, 38);
    ch.writeUInt32LE(offset, 42);
    centrals.push(ch, nameBuf);
    offset += 30 + nameBuf.length + data.length;
  }
  const cd = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(101010256, 0);
  end.writeUInt16LE(Object.keys(files).length, 8);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(cd.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, end]);
}
function buildExtensionZip(filesB64, baseUrl) {
  const files = {};
  for (const [name, b64] of Object.entries(filesB64)) files[`llamar-con-iphone/${name}`] = Buffer.from(b64, "base64");
  files["llamar-con-iphone/config.json"] = Buffer.from(JSON.stringify({ baseUrl }, null, 2) + "\n");
  return buildZip(files);
}
function allowedOrigin(origin, env) {
  const m = /^chrome-extension:\/\/([a-p]{32})$/.exec(String(origin || ""));
  if (!m) return null;
  if (env.CALL_EXTENSION_ID && env.CALL_EXTENSION_ID !== m[1]) return null;
  return origin;
}
function buildManifest(base) {
  return {
    id: `${base}/`,
    name: SW_NAME,
    short_name: "Llamar",
    description: "Recibe tel\xE9fonos desde Chrome y llama con un toque.",
    start_url: `${base}/`,
    scope: `${base}/`,
    display: "standalone",
    orientation: "portrait",
    background_color: "#0a0b10",
    theme_color: "#0a0b10",
    lang: "es-ES",
    icons: [
      { src: `${base}/icons/icon-192.png`, sizes: "192x192", type: "image/png", purpose: "any" },
      { src: `${base}/icons/icon-512.png`, sizes: "512x512", type: "image/png", purpose: "any" },
      { src: `${base}/icons/icon-maskable-512.png`, sizes: "512x512", type: "image/png", purpose: "maskable" }
    ]
  };
}
function buildHtml(base) {
  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<title>${SW_NAME}</title>
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow, noarchive">
<meta name="theme-color" content="#0a0b10">
<link rel="manifest" href="${base}/manifest.webmanifest">
<link rel="apple-touch-icon" href="${base}/icons/apple-touch-icon.png">
<link rel="icon" type="image/png" href="${base}/icons/icon-192.png">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Llamar">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<link rel="stylesheet" href="${base}/app.css">
</head>
<body>
<main id="app"><p class="mut">Cargando\u2026</p></main>
<script src="${base}/app.js" defer></script>
</body>
</html>
`;
}
function buildAppJs(base, vapidPublicKey) {
  const cfg = JSON.stringify({ base, vapid: vapidPublicKey || "" });
  return `(() => {
'use strict';
const CFG = ${cfg};
const API = CFG.base + '/api/call';
const KEY = 'qpush.deviceKey';
const app = document.getElementById('app');
const $ = (t, a = {}, ...kids) => { const e = document.createElement(t); for (const [k, v] of Object.entries(a)) { if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v); } for (const c of kids) e.append(c); return e; };
const store = { get: () => { try { return localStorage.getItem(KEY); } catch { return null; } }, set: (v) => { try { localStorage.setItem(KEY, v); } catch {} }, del: () => { try { localStorage.removeItem(KEY); } catch {} } };
const isStandalone = () => window.navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
const pretty = (n) => { const m = /^\\+34(\\d{3})(\\d{2})(\\d{2})(\\d{2})$/.exec(n); return m ? '+34 ' + m[1] + ' ' + m[2] + ' ' + m[3] + ' ' + m[4] : n; };
const validNum = (n) => /^\\+[1-9]\\d{7,14}$/.test(n || '');
const when = (iso) => new Date(iso).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' });
const host = (u) => { try { return new URL(u).host; } catch { return ''; } };
const b64ToBytes = (s) => { const p = '='.repeat((4 - s.length % 4) % 4); const r = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(r, c => c.charCodeAt(0)); };
const codeFrom = (text) => { const t = String(text || '').trim(); try { const c = new URL(t).searchParams.get('link'); if (c) return c.toUpperCase(); } catch {} return /^[A-Za-z2-9]{8}$/.test(t) ? t.toUpperCase() : null; };

const qs = new URLSearchParams(location.search);
let current = { n: validNum(qs.get('n')) ? qs.get('n') : null, i: /^\\d{1,18}$/.test(qs.get('i') || '') ? qs.get('i') : null };
let pendingCode = codeFrom(qs.get('link'));
let items = [], status = '', busy = false, scanning = false, stream = null;

async function api(path, opts = {}) {
  const headers = { 'Content-Type': 'application/json' };
  const key = store.get();
  if (key) headers['X-Device-Key'] = key;
  const r = await fetch(API + path, Object.assign({ headers, cache: 'no-store' }, opts));
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(data.message || 'Error ' + r.status), { status: r.status, code: data.error });
  return data;
}
async function loadItems() {
  if (!store.get()) return;
  try { items = (await api('/history')).items; }
  catch (e) { if (e.status === 401) { store.del(); status = 'El iPhone ya no est\xE1 vinculado. Vuelve a escanear el QR.'; } else status = e.message; }
}

function stopScan() { scanning = false; if (stream) { stream.getTracks().forEach((t) => t.stop()); stream = null; } }

async function claim(code) {
  busy = true; status = ''; render();
  try {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) throw new Error(isIOS && !isStandalone() ? 'Primero instala la app: Compartir \u2192 A\xF1adir a pantalla de inicio, y \xE1brela desde el icono.' : 'Este navegador no admite notificaciones push.');
    if (!CFG.vapid) throw new Error('El servidor no tiene VAPID_PUBLIC_KEY configurada.');
    const reg = await navigator.serviceWorker.register(CFG.base + '/sw.js', { scope: CFG.base + '/' });
    await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(CFG.vapid) });
    const j = sub.toJSON();
    const r = await fetch(API + '/link/claim', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth }), cache: 'no-store' });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(r.status === 401 ? 'C\xF3digo caducado o ya usado. Genera otro QR en la extensi\xF3n.' : (data.message || 'Error ' + r.status));
    store.set(data.deviceKey);
    pendingCode = null;
    history.replaceState(null, '', CFG.base + '/');
    status = 'iPhone vinculado.';
    await loadItems();
  } catch (e) { status = e.message; }
  busy = false; render();
}

// El permiso de notificaciones se pide en el toque del usuario (iOS lo exige), antes de abrir la c\xE1mara.
async function askPermission() {
  if (!('Notification' in window)) throw new Error(isIOS && !isStandalone() ? 'Primero instala la app: Compartir \u2192 A\xF1adir a pantalla de inicio, y \xE1brela desde el icono.' : 'Este navegador no admite notificaciones.');
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('Permiso de notificaciones denegado. Act\xEDvalo en Ajustes del iPhone \u2192 Notificaciones \u2192 Llamar.');
}

async function startScan() {
  status = '';
  try { await askPermission(); } catch (e) { status = e.message; return render(); }
  try {
    if (!window.jsQR) await new Promise((ok, ko) => { const s = document.createElement('script'); s.src = CFG.base + '/jsqr.js'; s.onload = ok; s.onerror = () => ko(new Error('No se pudo cargar el lector de QR.')); document.head.append(s); });
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
  } catch (e) { status = e.name === 'NotAllowedError' ? 'Permiso de c\xE1mara denegado. Act\xEDvalo en Ajustes del iPhone o escribe el c\xF3digo.' : e.message; return render(); }
  scanning = true; render();
  const video = document.getElementById('cam');
  video.srcObject = stream; video.setAttribute('playsinline', ''); video.muted = true; await video.play().catch(() => {});
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d', { willReadFrequently: true });
  const tick = () => {
    if (!scanning) return;
    if (video.readyState >= 2 && video.videoWidth) {
      const w = 480, h = Math.round(w * video.videoHeight / video.videoWidth);
      canvas.width = w; canvas.height = h; ctx.drawImage(video, 0, 0, w, h);
      const res = window.jsQR(ctx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: 'dontInvert' });
      const code = res && codeFrom(res.data);
      if (code) { stopScan(); claim(code); return; }
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

async function del(id) { try { await api('/delete', { method: 'POST', body: JSON.stringify(id ? { id } : { all: true }) }); await loadItems(); } catch (e) { status = e.message; } render(); }

function itemRow(h, big) {
  const meta = when(h.created_at) + (h.source_url ? ' \xB7 ' + host(h.source_url) : '');
  const label = h.kind === 'phone' ? pretty(h.number) : (h.raw || '');
  const action = h.kind === 'phone' ? $('a', { class: big ? 'btn big' : 'btn call', href: 'tel:' + h.number }, 'Llamar')
    : h.kind === 'url' ? $('a', { class: big ? 'btn big blue' : 'btn open', href: h.raw, target: '_blank', rel: 'noopener noreferrer' }, 'Abrir')
    : null;
  if (big) return $('div', { class: 'card' }, $('div', { class: 'num' }, label), ...(action ? [action] : []), $('p', { class: 'hint' }, meta));
  return $('div', { class: 'row' },
    $('div', { class: 'info' }, $('div', { class: 'n' }, (h.kind === 'url' ? '\u{1F517} ' : h.kind === 'text' ? '\u{1F4DD} ' : '\u{1F4DE} ') + label), $('div', { class: 's' }, meta)),
    ...(action ? [action] : []),
    $('button', { class: 'sec', 'aria-label': 'Borrar', onclick: () => del(h.id) }, '\u2715'));
}

function render() {
  const paired = !!store.get();
  const kids = [$('h1', {}, 'Llamadas r\xE1pidas'), $('p', { class: 'mut' }, 'Lo que env\xEDas desde Chrome llega aqu\xED.')];
  if (status) kids.push($('p', { class: /^iPhone vinculado\\./.test(status) ? 'ok' : 'bad' }, status));
  if (scanning) {
    kids.push($('div', { class: 'card' }, $('h2', {}, 'Apunta al QR de tu ordenador'), $('video', { id: 'cam', class: 'cam', playsinline: '', muted: '' }),
      $('button', { class: 'sec', onclick: () => { stopScan(); render(); } }, 'Cancelar')));
    return app.replaceChildren(...kids);
  }
  if (paired) {
    const cur = items.find((h) => h.id === current.i) || (current.n && items.find((h) => h.number === current.n));
    if (cur) kids.push(itemRow(cur, true));
    else if (current.n) kids.push($('div', { class: 'card' }, $('div', { class: 'num' }, pretty(current.n)), $('a', { class: 'btn big', href: 'tel:' + current.n }, 'Llamar')));
    const list = $('div', { class: 'card' }, $('h2', {}, '\xDAltimos env\xEDos'));
    if (!items.length) list.append($('p', { class: 'mut' }, 'Todav\xEDa no has enviado nada. En Chrome selecciona un tel\xE9fono o un enlace, clic derecho \u2192 \xABLlamar con iPhone\xBB.'));
    for (const h of items) list.append(itemRow(h, false));
    kids.push(list);
    if (items.length) kids.push($('button', { class: 'sec danger', onclick: () => confirm('\xBFBorrar todo?') && del(null) }, 'Borrar todo'));
    kids.push($('p', { class: 'hint ok' }, 'Notificaciones activas en este iPhone.'));
    kids.push($('button', { class: 'sec', onclick: () => { store.del(); items = []; status = ''; render(); } }, 'Desvincular este iPhone'));
  } else {
    const input = $('input', { type: 'text', placeholder: 'C\xF3digo de 8 letras (si no puedes escanear)', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', id: 'code' });
    const card = $('div', { class: 'card' }, $('h2', {}, 'Vincular este iPhone'),
      $('p', { class: 'hint' }, 'En Chrome, abre las opciones de la extensi\xF3n \xABLlamar con iPhone\xBB y pulsa \xABVincular iPhone\xBB: aparecer\xE1 un QR.'),
      pendingCode
        ? $('button', { id: 'link', onclick: async () => { try { await askPermission(); } catch (e) { status = e.message; return render(); } claim(pendingCode); } }, busy ? 'Vinculando\u2026' : 'Vincular con el c\xF3digo recibido')
        : $('button', { id: 'scan', onclick: startScan }, 'Escanear QR'),
      $('p', { class: 'hint' }, 'O escribe el c\xF3digo que aparece bajo el QR:'), input,
      $('button', { class: 'sec', onclick: async () => { const c = codeFrom(input.value); if (!c) { status = 'El c\xF3digo tiene 8 letras o n\xFAmeros.'; return render(); } try { await askPermission(); } catch (e) { status = e.message; return render(); } claim(c); } }, 'Vincular con el c\xF3digo'));
    if (isIOS && !isStandalone()) card.append($('p', { class: 'hint bad' }, 'En iPhone: abre esta p\xE1gina en Safari, pulsa Compartir \u2192 \xABA\xF1adir a pantalla de inicio\xBB y abre la app desde el icono. Si no, iOS no permite las notificaciones.'));
    kids.push(card);
  }
  kids.push($('div', { class: 'card' }, $('h2', {}, 'Extensi\xF3n de Chrome (en el ordenador)'),
    $('a', { class: 'btn', href: CFG.base + '/extension.zip', download: 'llamar-con-iphone.zip' }, 'Descargar extensi\xF3n'),
    $('p', { class: 'hint' }, '1) Descomprime el ZIP.  2) En Chrome abre chrome://extensions y activa \xABModo de desarrollador\xBB.  3) \xABCargar descomprimida\xBB \u2192 carpeta llamar-con-iphone.  4) En sus Opciones pulsa \xABVincular iPhone\xBB y escanea el QR desde aqu\xED.'),
    $('p', { class: 'hint' }, 'Chrome no permite instalar extensiones con un solo clic desde una web; la carga manual es lo \xFAnico posible sin publicarla en la Chrome Web Store.')));
  app.replaceChildren(...kids);
}

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('message', (e) => {
    if (e.data && e.data.type === 'refresh' && !scanning) { loadItems().then(render); return; }
    if (e.data && e.data.type === 'open') { current = { n: validNum(e.data.number) ? e.data.number : null, i: /^\\d{1,18}$/.test(e.data.id || '') ? e.data.id : null }; loadItems().then(render); }
  });
  if (store.get() && 'Notification' in window && Notification.permission === 'granted') navigator.serviceWorker.register(CFG.base + '/sw.js', { scope: CFG.base + '/' }).catch(() => {});
}
const refresh = () => { if (!document.hidden && !scanning && store.get()) loadItems().then(() => { if (!scanning) render(); }); };
document.addEventListener('visibilitychange', refresh);
window.addEventListener('pageshow', refresh);
window.addEventListener('focus', refresh);
window.addEventListener('online', refresh);
setInterval(refresh, 15000); // respaldo: iOS no siempre entrega el aviso del service worker a la app abierta
render();
loadItems().then(() => { if (!scanning) render(); });
})();
`;
}
function buildServiceWorker(base) {
  return `// Service worker de Llamadas r\xE1pidas. Se sirve desde ${base || ""}/sw.js con scope ${base}/.
const SCOPE = self.registration.scope;
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch { d = {}; }
  const title = d.title || 'Llamada r\xE1pida';
  event.waitUntil((async () => {
    // Avisa a la app si est\xE1 abierta para que actualice la lista sin tener que refrescar.
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of wins) w.postMessage({ type: 'refresh' });
    await self.registration.showNotification(title, {
    body: d.body || 'Toca para llamar',
    icon: new URL('icons/icon-192.png', SCOPE).href,
    badge: new URL('icons/icon-192.png', SCOPE).href,
    tag: 'call',
    renotify: true,
    data: { number: d.number || '', url: d.url || SCOPE }
    });
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const target = new URL(data.url || SCOPE, SCOPE);
  if (!target.href.startsWith(SCOPE)) target.href = SCOPE;
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const mine = wins.find((w) => w.url.startsWith(SCOPE));
    if (mine) {
      await mine.focus();
      mine.postMessage({ type: 'open', number: data.number, id: new URL(target).searchParams.get('i') || '' });
      return;
    }
    await self.clients.openWindow(target.href);
  })());
});
`;
}
var DEFAULT_BASE, HISTORY_LIMIT, decodeURIComponent_, CANDIDATE, isHttpUrl, clip, sha2562, randomKey, CRC_TABLE, SW_NAME, CSS;
var init_core3 = __esm({
  "api/_lib/qpush/core.js"() {
    DEFAULT_BASE = "/qpush";
    HISTORY_LIMIT = 20;
    __name(normalizeBase, "normalizeBase");
    __name(resolveBase, "resolveBase");
    __name(normalizePhone, "normalizePhone");
    decodeURIComponent_ = /* @__PURE__ */ __name((s) => {
      try {
        return decodeURIComponent(s);
      } catch {
        return s;
      }
    }, "decodeURIComponent_");
    CANDIDATE = /(?:\+|00)?\d[\d\s().\-\u00a0]{6,}\d/g;
    __name(findPhone, "findPhone");
    isHttpUrl = /* @__PURE__ */ __name((s) => /^https?:\/\/\S+$/i.test(String(s || "").trim()), "isHttpUrl");
    __name(prettyPhone, "prettyPhone");
    clip = /* @__PURE__ */ __name((v, n) => v == null ? null : String(v).slice(0, n), "clip");
    __name(cleanSourceUrl, "cleanSourceUrl");
    __name(safeEq, "safeEq");
    sha2562 = /* @__PURE__ */ __name((s) => crypto4.createHash("sha256").update(String(s)).digest("hex"), "sha256");
    randomKey = /* @__PURE__ */ __name((bytes = 32) => crypto4.randomBytes(bytes).toString("base64url"), "randomKey");
    __name(pairingCode, "pairingCode");
    CRC_TABLE = (() => {
      const t = new Uint32Array(256);
      for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = c & 1 ? 3988292384 ^ c >>> 1 : c >>> 1;
        t[n] = c >>> 0;
      }
      return t;
    })();
    __name(crc32, "crc32");
    __name(buildZip, "buildZip");
    __name(buildExtensionZip, "buildExtensionZip");
    __name(allowedOrigin, "allowedOrigin");
    SW_NAME = "Llamadas r\xE1pidas";
    __name(buildManifest, "buildManifest");
    __name(buildHtml, "buildHtml");
    CSS = `:root{color-scheme:dark;--bg:#0a0b10;--card:#13151e;--line:#23263a;--text:#f3f4f8;--mut:#8d92a8;--acc:#38bdf8;--acc2:#6366f1;--ok:#34d399;--bad:#f87171}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--text);font:16px/1.5 -apple-system,system-ui,"Segoe UI",sans-serif;min-height:100vh;padding:env(safe-area-inset-top) 16px calc(24px + env(safe-area-inset-bottom))}
main{max-width:520px;margin:0 auto;padding-top:20px}
h1{font-size:24px;margin:0 0 4px}h2{font-size:15px;margin:0 0 10px;color:var(--mut);font-weight:600;text-transform:uppercase;letter-spacing:.5px}
.mut{color:var(--mut);font-size:14px}.ok{color:var(--ok)}.bad{color:var(--bad)}
.card{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:18px;margin:16px 0}
input{width:100%;background:#0b0d14;border:1px solid var(--line);border-radius:12px;color:var(--text);padding:14px;font:inherit;margin:10px 0}
button,a.btn{display:block;width:100%;text-align:center;text-decoration:none;background:linear-gradient(135deg,var(--acc),var(--acc2));color:#fff;border:0;border-radius:14px;padding:15px;font:inherit;font-weight:650;cursor:pointer}
button.sec{background:#1d2030;box-shadow:inset 0 0 0 1px var(--line)}
button.danger{background:#7f1d1d}
a.big{font-size:30px;padding:30px 12px;border-radius:22px;background:linear-gradient(135deg,#10b981,#059669);box-shadow:0 10px 30px rgba(16,185,129,.35)}
.num{font-size:28px;font-weight:750;text-align:center;margin:6px 0 16px;letter-spacing:.5px}
.row{display:flex;align-items:center;gap:10px;padding:12px 0;border-top:1px solid var(--line)}
.row:first-of-type{border-top:0}.row .info{flex:1;min-width:0}.row .n{font-weight:650}.row .s{color:var(--mut);font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.row a.btn{width:auto;padding:10px 16px;background:linear-gradient(135deg,#10b981,#059669)}.row button{width:auto;padding:10px 14px}
.hint{font-size:14px;color:var(--mut);margin:8px 0 0}
.cam{width:100%;border-radius:14px;background:#000;margin:10px 0;aspect-ratio:1/1;object-fit:cover}
a.big.blue{background:linear-gradient(135deg,#0ea5e9,#6366f1);box-shadow:0 10px 30px rgba(99,102,241,.35)}
.row a.btn.open{background:linear-gradient(135deg,#0ea5e9,#6366f1)}
`;
    __name(buildAppJs, "buildAppJs");
    __name(buildServiceWorker, "buildServiceWorker");
  }
});

// api/_lib/qpush/icons.js
var ICONS3;
var init_icons = __esm({
  "api/_lib/qpush/icons.js"() {
    ICONS3 = {
      "icon-192.png": "iVBORw0KGgoAAAANSUhEUgAAAMAAAADACAYAAABS3GwHAAAk10lEQVR42u2de5RcxX3nv7+quv2anpme0eiBECAEtowkwA+Wlw0jbLI52XiJ4VhKYhvDxrsJTmzHD3AC9tmZObZjx2Bngaz8jh5GbCJxzK7tZG0fe6UhgHkEExkhm7cAgdBr3tPT3fdW/faP27ene6Z7nj1S3zt1z2kO0+pbffve7+9Xn9+vflVFOFkHM6F7r8T6Y4zNm3X5Py3f2r9aC3cDDC4UzBsAWgUhl7H2MkKKZTCawUTB56miYQJ44nvFv7nKe2Xv06RrPBXt0MJfDwCa5pxJ5/FM26Ea7TCDJEGboyTVAIx3FIxDDLFfCuzTkvbv+1TbwfK2Nm1ieXTdXurt3qhBE79pYQ46acLvucoL3jpt51CHp3UnE64iNpfA6LWkYs0kYwAzYHTxZQDj1X5Ii1H8dRHtQou/rB2hQEKASAJCgkBgrwDW7jARPcMkH5XAHmb0PnFzy/Hg1M6uPepkGMLCGUBXl8D6bsJm0gDQ/v3jLVLEf9d4hc0C/B6KN7WRlGA3D3bzIM9jACa4s8TF+1vL8zPN7mFPIdpqt5imebDzbyeqnn9iO8xgAASG/38ghiCpiFQcQiUA40Hns/1g/IKk3CWH8j99rKdjCAA27WK5++luRk+PCYcBTPD47d8/vkqS/FOG+RDFms4mw+B8FtCuBsAgCGIQUEXo1vOHXPxTtcNcbMGAQUI4UsRSICKYQvYlMO4R2v32Y3/dccjvEVj19kBXdzONYgC7WAYef+mOI+eycG4DcK2IpzOcGwW7eV38QgHyBT/7h0Sz875W/A0o/irXw1wiAOHEpXSaoHMjAyTE/V4h+zdP3rb8+VKPUNRY4xgAM2E3BDaTbt36UkbK1r8SAjeJRDpjsoOApz0iEgDE/B6SxZ5Iin/y7zBgNoKkkslW6PzoABv9TTc78Lf7es4e2LSL5e5NMPWID+ZvAGVev33b8feTEreLRHo1ZwcBz9MgElSGN3O/KRZ7FoX4K9phZmYjhJIq2QqdGz0Io2957K/b7guyRrt3z683mJ8B7GGFq8hrvvvAkljbyq+T43yYPBdcyHkAJALOmfdNsdiz+MRf3g4zM2vhJJWQMbAu7DDu4Kcfv23VCT82IO9kGwChiyV6yGvbeuSdQqntItl8Dg/3af9ukajfTbHYs7jFX/4RNsRgp6ldemMjL2idu+GJzy1/qGgEevKdWwgDYCZ0g9BDpn3r0U9QLPY1AikUsh5IqPqyoMUeK/7J5zAbTzopxcwevPxnHr2t4y50sUAPeLZZIjFn8W8/ertoarkTXkGikDV1Fz/XED9b8S9m8fufF8oUsgZeQcpE652XfLnvdvSQQRcIzLQwBlAm/iU7jm2TLR03c3bAI2MAEqLe4qcZoAfNQCQ0A7HVvx0r/gURf/l7JATYwMsNeE5T282XfKl/G3rIdHXPzghoLuKnprYbePi4SyCn/ikwiz1W/LOIyRggZtdJdziF0YHtj36u7cbZ4NAMeoBgZBe8ZOsb233xn1gY8VvsseKv1Q5P0Q6R446ccJ2mzA2XfenEdvSAO7v2ylL6cF49QDHV2bH1jdsps+xmM3h0wcRvsz1W/HN/PgQwu7HmJU5h+MQdj3y+45aZpEin7gG6fPG3bz38caTbbjZDxxYOe2ZrnVOIDTMQW33bseI/5eIHQESOO9znOsm2my/9wpGP9/aQ19nFam49wK5dEps36/atr15KsZYH4bkg45VqeOqKPbCDXFb8c22HKu8rM0MoI6QCvJF3PfT5FY9s2rRL7t69Wc/cALq6BNCN1jcPtiqt/42UWoN81ixUtsdijxX/vDz/xPvKxkgnJYz2XhSCL3pPrnWwB92oVlJdA4E2CvSQkYXs34tU8xrks17dxW+xx4p/IcRfTJFqN+upRMsaXSj8fU8PmU5sFDPTW7G4rX3bG9eKZMsPMDbsAaj/IJfFHiv+emFPjbYY8JxEi9LZwese6uq4v1opdWW7xXx/+7kn0mT4aaHU6VzIM8jW9ljsCYHnn3RNbKRKkNHua25zZv1jfRhBN7i8jLqyW+jeK9FDBm7hVpHOrOJCTtdV/BZ7rPhPkvj9UXkS2hvTKplZpfqP3YoeMp3de2X1a+higW7w8m1vnKVlfB9g0tAe2ZJmiz1hwp7J7TCTUEwkRkRBX9jbnXk5qGqo7AHW+1PRNdBNqXQLtGfqKX5b22PFP1WPT1P+TfO4r0RsPCPjzS2u8LpBxJvWj39MlNKem0kv3XpkBaRzHY8OMgBpsceKP2zYU+35ECD12ABL4VzX2XVkxe7NpP1Uf2AAG7sFABjCn1OqpRla67pMY7S1PVb8tdqpWdhWX/EHvYBhrVWitVkL9ecA0Alf86XS0fZ7TjQLrfdDxlaRV2DYCexW/CH3/BPOMULESHv5QwXGhse6lwyDAIG9kCBiaXA1pTJnwM2ZeYvfYo8Vf2OJH2AI7eWMk2w7IyFxNYi4swtS4JjflGHzAWLDRIIt9ljxhx97qjwfEgwYhqEPAMCyA8Xc5JlbXm4bS8ZfJqGaWXs8n0WrLPZY8TeY569IiQqpiLUeNrmRsx78yln9AgDGEomrKNXazNrTcxa/xR4r/kYWPwAiIqM9rRItzSLedFUpC8Tgq0nI0ikWe6z4I4M9k38HF9dvuNo3AGYi4FJ28yguVDsn7LGDXFb8NX/7lH+fRPH7nxfs5UBEl4KZqG1735lSuweElE3QHttVmq34I4U9k9phJqHIGD2qmdYJifwFwonPXvwWe6z4w4I9Fe0QsfZYyniTgneBgJEXkooBDGOxx4o/itgzsR0GjJAxEKsLBTGf5+9VYLM9VvxRxZ5q5zCY+DxFzKthtL8t0UywB7ak2Yp/ru2cevEXUYzYaIB5tQKwHEZjfE+uqbGn/h6hNq7Ut53oil8KgE31Ds9iT9V2CKxBzMsFE7XAaIs9Ifb8A1nGSN7/ZykAQRZ7pmuHWQMkWoQQYplvALV3Y7TZnsYTPwEwDCQk4+OXK1x5NkHCoD9rkHX9yRyCFnO2Z4p2iAhGQwi5TMFonkr8Fnsa0/MTAbkC8I6VEp+8qhUAcPB4Ab94Lo9/OVDA02/4Fe3p+LixLHLsmdQOs8dqyh3YLfY0LPYQAE8zzl9BMEzQBljdEcdHOuK48WKDf30+h51P5PDQS7pkCMZPfixa7JncDpGy2Z5wZnsYQFwyLj87AUH+IzPsC1xKgY1rU9i4NomHXxjDdx72DSEZE0goQJtFku2ZQTuiFvbYQa7GFb8A4GpgWRPwluX+Kh+iyPyyOJXJNwbC5eeksPX6Nnz1miSWJA0GxhhSUM2ePOrYM1EvwmJPuMRPAIQAci7jbasctCQduHryhQry44TAEN731jR2/UkG150vMTCqYczkVQ8WB/ZU6QFstic84g8Ow8C6Zb7QHen/mzYoH9SvMARtgI5mB19+XwZf/P0ElGDkvPEeI5LZnhm0I9N/cEt3cPst9oRD/GDAkYSX+wwOHM7DMwbL0wKJmCiJnSoS274hMAMGhA2nx3HJWQIPPp/HiSwh5RSzRBHHnqrtrPjeUbYlzSESfyBoBlwDjLkMAuOsDPB758XwR29PYmVbDCj2CLLKmsieAZQADvUV8Jn7hrD/MKE16b8fZeypunziiu8eZZvtQShre4J4AAAKHpDNM5Y2Md53voMbLm3C8hbHb5oxaZWnwDgGsx5u2jmAfa8DmSRVZIiilO2pURoNOu27R2e2CsSMPUJtXKlvO4tX/AHemLLPBBkNVwMjecZpacbHrkxg80VpAFS1NzDGN6DBrIeP7hzAU4cJzfHxNGmUPX/wX2GzPeETv2eArDue9iT4fK8NoAhYkiIMuwKf/+ccbtrZj8MDBUhRlv8PMEr4RtCaUrjrj1pxRqtBtuBnhxaD+CsMwGZ7wiF+1wAdTcAFyxl516B/lOHq8SI4DhifgPaUQO8LBn/8D4N48NlsTSMIMkRf39SMpDLwTOXCmFEVPxiQzdfc0l2tsShne6Z7Ca7xb2XvixrvT90OVXx+tkYkBTCUY1y7QeKuTW24fLVCe5Lx+qDGsWFACIIji6nQ4qhwKkYYcQk/eiqPFWnG+tNj0KZyAEgUM0fLWhTObAN+/OsCEjHyyyYiLH4CIFuuuaU76p6fiuKRQSqQx/PlXJnqBnOV98ren3jOzNuhUv4++IwUlQgzXQ8iCHA9xg3/IY43r4hjRavC5eck8AcbYljWZPDsUQ/HRoCkEqXewDDgCEBJgZ8ecLGiGVMawZuWOxjKunjsoEGTQ2XjChESf9lftPI7RznK4pcCKGggW/DThc0xQkxS9e85WdhD/mdG8gY5DThCIB0rq9qs0Q6DECcP//u/tWFFq1NKWwbBbd+Ii/+5dxS7nnQh1XjdD7EvcANgNGfwhfemcN07miYFxoFBF1yND32nHy+dICQcwHD0PD8mGkDUsj1U9PZDecYZzcB/XKNw8ekO1i6NozUhKoRW65gwQW7qJMEsD2bG64Mennq9gN4XXDz6ir8mcVN8XLTlhyQgWwDethLYdn0bpBSl6wl6tUDMe347ii/+ZAxvjBBa4oAuznciAsCEsYLGXZtT2PiWplImaGJ69JfPZfHRnVk0JQSMiab4qxtABDy/ID9YZGPwZ2+P4b+8vQlL0w4a92D88sUx/I8HxvCr1xiZBFUEq4GX7xtl3HSZwqevzsCwP5hVaVTjhnB4wMXN9w3hydcYmSTBM+OG5BpCjDzc8yetWLMsDsOVOKQZkMS45Z8G8JMDjExicvAcSuypco6IovgLGnBg8A/XpPHZKzNYmnagi2nCgP8b4WWK18QgXLYmhXuub8P7z5foz/J4jU7wk41f/vyetfFS5eckURbTotoAp2UcfOf6Vly+mtA/xlDFWMMYICYYw3mJ7h8Owys2wlXu/1+8uwnNMVMynlB7/hrI6wfBEcn2EHzOFTDYek0aV5ydKnFyIBpqsJeg8UI2KQlXr43j1b48/v11RlMxExPU/ysJSAAJxVjZKiHFeGA9se7HMBBTAlefF8P+V3N48QQhqcaNL+UAzx8HkkrjotVxPwincUMyBmhLSxzuL+DJVwxSQVYoCthTHiOWZ4GiEPAO5Qx6rkzgP69Ll2peiNDwR1CsBiJceU4MDzyXw5FRQkyUx86Ex1/V+PH+Ah54LgcFg/NWKBDRpKwOlRnBlW+KofeZHI6PEmLFTUINAwlH4Fcvu3j3Won2tKowgoCLz2on/HhfHgwKdban1t8iKuIXBIwWgLcvJ3zobWmfYwVCdYii503EJD52RRKeaybd50ySkIpJHDhCuPVHY/jwtn789nDOR58qpdDaAG1NCl+5Ng1HmGBHrGI8wMgWBL65Nwua8EACg1y9LIZ3nSuRzbM/fyAC2FPelojKIJdfB2PwwQsSkELUTFE2vBEIX3idb07gvGWEMbdy4orWABtGygHaUhJPHAI+vH0YP3hiBJImG0EQE6w7PYG/6IxjKGd8x8C+sbUkgD3PaDz1ar6ETuVBNUB474XxipsdduypCIKjUNvj18cQWmOMy86Ijaf8QngEYwGOlLji3BgKHo//lrJ7YRjwDKM5ATAkbv1hFt/710HfCMxkIzAMfOiyNC46AxjJjxsVESGvBb7/8NikhxOkRy8+J47V7UDOrSKYEGJP+XsizNhT7v3zHmN1RmFlsQQ4rAZQfpy7hMbRpEaPZjQgiNHWpPDVnxew46HBqjU/YH80+KOdSQg2FXn/dFzgoec1Xj5WqOgFguA8EZO44k0Oci5XGkBIsYcwAYHCij3lbXmacVqzQkyJmmUFYTtaEwKCGDzN+kx+ZoeRSQnc8YsCHn1hrOT1y725YeCyN6Vw+RqJkTwgil5CCcbgGOFn+/Nl6FN5XLxGQRGP3/4QY0/5OSKs2FPtvJmM7hoDaMMN8KoutGq3s+rIOU8eBBPwvXzXj0YwmPVKNUYTmX7zRYlS8REFYwwOofcZF2BTkTwIMOiCs+JY3kJwPVSfPhsi7Cn/bhGJkuYZePxACEIAUlADvMbz7VPGBDz5JtWaq20MkHSAl/sJ331g1C8HqcL0l5wTx5oOQt4djzniivDSCcYLR9wKZxIkflpTAmct8WeeiZBjT/l3q5ngynSe/1TP5Kpl8eXiD2KCJ57J4bVjLoQ4dZDEDDgKeNubE1jeVpl/nzZInqYX1BpoSQj84N8L+ONLCljZFiu1X8707zxHYdvDHpJNBM0+BvWPAk++UsA5K+LFMYnxXlMKgQvPTOCXz+dA8QnPMGTYU/63Ci32cKX342nE/0afh0/edQSP7B+Dpxmn+iACMmmJT25ux0fem5lUlDZr8Zf9mxKM/izhh0+O4aZ3x/z6oLJRXgC4cm0c9z7mVcRLggQOvM41HcqZ7Qwq65LCij2oZgBRmclVDXtGxgz+61cO499+O4aOVomGCJGJUPAYt33rKJJxwgd+p3VKI5jNDDVmIC4JDzzn4SOdBqoM6oPPrFkqkEkaZN1icMt+qcVzh/PQWoOELC2oG2SUOtICjgiCcg6156/IAkVh3Z5qgZkxfg79hw8O4/HfjGF5u4I2aIyXZjgSaE4JbLm/H6M5UxoEm/S7ZrlcoWEgoQjPHzN48UihYtEsLv5/a0rhjDYJtzjOwMVeYignYZhKtVNCADHljyWctyqOlpSErpJtCKP4iYMYIIIT2Mv7+33P5+EoKtXFN8qhDRBzCEf7PBw87GL92fHqmaE5xGRSMEbyhBePM9auRGV1KflMv/Y0hV+94paK7hwBDIwxnnk9j5aUwMgYY8yTONxXQN+owRsDLhQB+ZBjT7leVBQnsE+FQw13cOXUyqripwn3a0Yz1AjGAM8ezuPqdTEMZQ3GXIOcRxjKMobyjNf7PMTk+LRHIsDThE/sHIH2CAUNuJqgDRfnDBDSMZpy442weP7qMUCDZ3tohmnCKB00U0834W9tgHSC8JOnNXqf6cdowZ8W6hkBT/vpzJgiJGOVxkcE5F0FIoajfPwhotLzmThRJ8zin5QFCjv2RNEOeGKWaxbLFUoC+kYJmsnfMkkQBDHijj9eYKoshYPibLDyhQBO/pI5C4s95eeoKGAPT2GkUekBat6PaZYrVKIY6DFAKArbAHqK58PzfT4h8PyTB8JCvlxhFL3/tEuUY/q1OnmisCMyk6se4p9UCxRW7KGIev+J92mxLFe40NhT/t0qassVRi4GKAYBFb89gqs0n2zPHxx1mBF26sXPEQ2CGVNUXlrxz1v8dZgR1hieP/IxgMWeBRE/MDENGoVVmiNsBFFfqPZken5MNICobE4RzUDAin8hxD/HGWFW/Cc9DrDYsyDipyALFHbs4ah7/lIS33r+em9mIqKyFWlU4wCy2LNg4geq7REWwj25ohsE80QXZLGnjuKvDILDlu3haGd/qvp/6/nrrhcRZuyZ+DGKajkEW/EvhPiptC9CyLcipSiLf6r3LPbMexsrFcWtSCMXBljPv2B6UVVpM2zij34wMKMZe1b8s29HhBV7ytvhKTtWK36LPbXbUdHAHoqw/K3nXyjxA6WBsHAzf5SrQSeuc2nFXz/xF2uBwi5+ivSMsCkRwmLPvNtRYRc/EO1aIOv5F078AFWfERYm8S+GeQFW/Asj/pozwsImfrLit9gzB/ED85oRZj3/qUAi6/nrJ/5KAwix+KO8MFbp/sxw0pIV/8zFXzEjLPSeP8JZoJpIYbFnXuKfw4wwK/5Tkgmynn9BxA/MYEZYGMS/mIJgK/76iR+YwYwwK/4GMwaLPXUTf0UQHFbxR52ArOevn/irHSLs4p+qnciIn6346+H5qy0BKuY046jBxG9nhFnsmQ32lLejIuH5LfZYzz8L7Kk6IyzM2LNoYgAr/rp5/klZIMv8VvyLBXvK21FREf+iSIdaz18X7ClvR0VF/JH3/lb8dfX8wefFtF1dWMTPiHQxnMWe+ou/IgtkPb/FnqhjT7XPq0h4/ogbxMS9e63463c9Igrip2oiiWIGyGLPAu8RFlLPv2gO6/nrgj3VZ4RZ7GnsnmBe8wIs9tS6HhEZ8Ud4v4C6id9iz6R2VFQ8f2R7Auv564495dejrOdv4MDXMv+CX4+w4g+ZYVjsqev1KCv+CIvfYs+07agoiT/Kk2LYYk/9rwflA2EhFn/kZ4RZ7FkQ8YMDBLLYY7FnEWFP+f1QFntClhmy2FMXzz8pCxRl8dNiEL/FnlmLf/KMsBCLf6oZYdoA1OBWYGZizBZ76oI95eeIqIi/+k3yP7hyqYI2gBAN5tnJF35TQmBFuyq9t1izPTRTJzfLlQKnOkdERvzVFo8qmve1VzSjrVkgmzNwFEEKQAo6hS//+x1FOD7o4fcvb8ayNglTq6ey2FNX7Ck/R0XG81fp+gQBxgCrT3Nw1ydX4ON/9waODXiQgk5pNXVw3QWPcc27mnHbh5fA8CzFb7Fn1thTrS0VGfHX4CAhfMy4+qIm/MvtZ+K+vUN47bgLcQqDAmZAKcI7NyRxzRXNEOS/V+uS/Mk+NttTT89fCoKjIH6iqTM9osjaZ690cMsHljRcADy1+CfPd7PYUx/xAzOaEdbAzD+LIzACNjznlJA2XGJ4AHA99o1vTu353ZYQ012OxZ56Y88sZoQ1fraHZmkEkHMTPzMgi/3l4RMeUnGB1rSY1oPPSNhzPMNiz9w9/yQDCGPAS5WQvGCjwqa4jPb9Dwzjez8ewKGjLhIxwqXrk/jsBzuwskPN0Qhm3lnM2hlY8U8rfgqmRIYx1UnTCKRu4je++L/9f/rxZ7cfxtMv5ZErMPqGNf7xF0P4w65DeP24V+oJFkT8tR42h0f8jYQ95d8tooA9CyV+Zj+LdPCwi6/9Ux+WtEg0JQiCACUJK9oVnn2lgDt394FoYQzADnJN006Vc2iG4gcmzQgLEfZUOYfqzCCmWJ/w4K+zGM4aKEnQpuh82c/jtzQJPPxUFqM5AyEWqBew2FNX7KmIC6OBPQQiguvVV31Ba0OjpmYfKwjIFRi5Qv2Vrw1b7Kkj9lQdLA0t9kz4XTFFePm4i6Gs5w8s1cPjFnuUt6yOgYgmBbmCgIIHrOxQaEvLugXCgc6PDQJaE6qNW1vsmT32VGtHhB17AAIzEJOEY8OMl465YK4PigRI884NKVy0NoFjAx5iyq/nUZJgGBgZM7jh9zKlEee6oE5xYG//yxpSTN4kz2LP/LCnvB0R7mzPeIWMACPvEX66P1+3gDQYf43HCHf+5Qq89U0JHB3w0D+scWLQQzbPuO36JbiusxmGURogm2/gTQCO9hfw+HMuknGCMRZ76ok94+0Q6II7jnNYPX/5jyEAGkCMDP7xpmasbI+X8vd1ESUBeZfxk0dHsO+5PDJpgave0YTz18TrOgbgaUBJ4Bv/PIQd/89DpskPvK3nr6/nL+knMIAwiz84pABGcowrziXcdX0GhkWJ1etlBJMyRXUysnLx73thDJ/+XhaybAKDFX/9xV8WBIcTeyZ+tzFAc4LQ+yzjC/cPQRBDkD8jbL5IFGCVNgyt/VcwSDbvdCv716gk8OyhHP77ziyYRcngLPbUF3vK31NhyvbUEn9F6lADrUnCfU94GHMH8Nn/lEYm7ZQut5yn5xwZlOUNtJmfUYniC8R46EAOX71vDINZgUTMv1br+RfG85dVgxY795BiT7VrMgbIpAT+71MGT706iD+8OI7fOT+B5RkFKRprcrDraRx4xcUPHs5h71MaSgokHCv+kyF+MDO99Wv9zEaf8pLmqduZufjLz5MCyLv+QNXSNGPNUsJ5q+JoTcqqc2ioLAszXWZoqrLsAJdoim6bAbxypIDnXvfw6nGg4AmkE5WZoEbHntkJcBZCnuVzrvXbphY/QCRBF371+BGSchm0x+W1BGH0/NVuSoAYrvaNQWue4TKDU8UhxYB4Rvl5qvnbhADiihBXKMUqNuBdeM/PzCyEIjb6qALMEInYMtYeoib+wKNr9qcBpOOVj3NeN3fa76YZBYZsxq/Riv9kYE/gGCU0e0OKiI6A5LlMYAIo7Ngz1TVNDIAXdhPqebRjsz11z/ZMaIeJJAE4IsB0kIT03wxBtqdhRWvX7WmI2p4ZiB9EYCIJAg4KBn5DRICJDvY0jPhhJ7A3DPZMaIeIQKDfKMlmH7sFULV1QkOOPdbzW+ypMbgqjFcAw+wTxOrX7OZHSSoCmC32WPFHEXvKLogFKdJeftR1E78WT/xV26sgPEsqPn6KxR6LPRHEHj8TApYyAQKe3f3t5KsCRAzGI0Iliv9cx5s7j9qe0Hp+rtGOncl1arFn/B4ZqRSY+BGAgnJJ/BzGA0zlSiMWeyz2RAN7yu4RgYwxgMHPfekDaPJG93jZoWEhlQSXxQEWeyz2RAF7SoOizCQcWcgPDQNDe3wD2MTywVvP6ifwz0SsiUGkLfZY7IkY9gSf1o6TZAL97N5vnNW/aRNL0bkuaJfuJRIENmSxx2JPpLCn9HlDBEGC+V4AWLfOr1skMHBu94nm1hTvJxlfxbrAxBAWe6bBnoYpG7HYM+1zZhipYqS9wiFIb8POu5cMF2MA4s5uyOd7OoYAbJPxNIHZWOyx2BMN7Cm9aRyVJGLetvPujqHOLshSFqgX3QYABJktemxwWJCU5ZMILfZY7Akr9hTfZEFK5vPDw5KcLQCwsaj50mc37WK5ezPpi758dJtq6rjBzZ7wCKQs9ljsCS32FD/Dhr1EMqPGxga23/uNths3bWK5e7ef7Clx/u6nwWAmCafbyw0PCaEEMbPFHos9YcUevx1mIZRwC6NDjkE3M9O6dePfOh7o9pDp7N4rH7217SB7+S0q0SqYWVvssdgTRuwJ2mFmHYunhacLW7Z/q+3gxu69sqeHTHXNMhO6QRe3I21y/U8L4ZzOXo4JJCz2WOwJE/YUxW+UipPR3mtGNq8/tx0jPT2VfXllqpOIN60HPfaXNESm8Amh4gQUrcVij8We0GBP6U4YKeNEWn9i5900dOAAaOIvn5Tr372ZdGfXHvX4rSvu90b773VS7YrZeBZ7LPaEBXt8mDFePNmqCvnBe3d8q+3+zs49Kgh8pzQAPy2616CLRULGP6ZzQy9KlVJgY2xtT/jEv9iwpyh+4zgp5RZGXzQQH+vqYtHbu7fqEmbV1zPu6TGbDuymB2/N9LOb+yDAmoTDCLJCFnss9jQo9gDM0teq1l7ug/d+I9N/4MBuAnpmYQAAdu/erDu7WD32+RWPaDf7KZVoliDyLPZY7GlU7Cm+4zmxtHS9sU/t/GbHI51drHbv3qxr6XzKFe17e8jr7GL1+OeW3+1l++5w0kscMuxa7LHY02jYU/yQm0q1Orn84B07v9F+d1cXq94e8qbS+LRbOvT2QHd27VGPfm7pZ93hvh1OusMBw7XYY7GncbAHAOAmkhlnLDu4Y+eW1s92du1RPT3Q0+l7hivFMqELhB4yl3ypf5vTlLnBGznhEpFjscd6/lPt+RnsJpMZpzA2vH3HlpYbu7pYTMz3z7kHKP2cbnBXF4tHP9d2ozs2sD3WvMRhZg9l5RIWe6z4T6r4mRnMXlOqUvzd3TPfOn3mu1oRcU9gBLe23VgYGbxDJTIKJFCRIrXYY7HnJKU6iQTiiYwayw3fUe75iWa+dfocFssfx6HLvtj3CaFiXyMipQtZjyCUxR7r+U+C+D3HSSkwe54ufOaeLa13zQZ75mkA/nmdXSx7e8i7tOfIO6WT3C5j6XPcbJ/2t9OtrB2ytT1W/PV4zsxsiMDxREZ6hewLrpu74d5vLXmo08/2aMxhe+i5buzJQYr0ka7lDxWGhi4xhdEdTqJFSpUQDOOBmclij8WeOpU0MxtPqYRwYi3Sc3M7DPdfcu+3ljxUluqc0y5w894vqHxywbu+1P9+kLpdxtOrdXYAbDxNRCLYX9Fij/X8s3vOzGzYCOHIWDwN180ehNa37NjSct9E7c31qM+GWcy0aTeEX0j3UkY77X9FJG6SsaaMlxsEs/YESGDCRHuLPVb81a6JmQ0BRpBUsVgzXHdsAKy/Scr72+13tg34woeZLe8vnAEEvUFxWiUAdHYdOdfEUrcBfK2KpTMmPwrt5XXxSwUF2zFZz79o9uSauh1mFJfmlCouHZVEoZAdEET3a134m3u2ZJ6vl9dfMAMIskSdXZDBEHTnV0ZXsWv+FMQfkk7qbDDDuFkY7Wo/pQThbzxatg21Ff8i8PzMMGDyF+QkEo5UKgVBBM8dfQmG7tEC3955d9Mh36Gy6u2BrofXX2ADKB5dLDatBwU9wsVdx1uSidTvsuduJsZ7ZCzVRkKBvRyMlwdrjxkwxS1zaVwJxa7CYk9Ixc8crDnub8YLMENIUiRVHFI6MIahvdF+MP1CSmeXa4Z/uvPujqHA469bBy6fxhgOAyiLDzq798renqtKRUmdXUMd5KCTDa4i8CXMZq0QTrOQMYAZzBow2l+eyHgzfEjW8zei5yehIEiASEKQBIhgvAKMdodJ0DNE8lEG79FK9/6vr7ccH9cIq95uaFB9Pf7JN4AJhrDswEaeyHCdX+5fjRxvIMaFgNkAiFUkxTLWOiOEWMZGc0UmyYo/FJ6fSBKzPiqEGmCjjwJ8iFjuZ/A+R8X2b78zeXBiRvHour3U27Ox7qhT6/j/4a2ifl3aAAoAAAAASUVORK5CYII=",
      "icon-512.png": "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",
      "icon-maskable-512.png": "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",
      "apple-touch-icon.png": "iVBORw0KGgoAAAANSUhEUgAAALQAAAC0CAIAAACyr5FlAAAWiklEQVR42u2de6wcV33Hv79zzsy+7tPX8bWdG5KAY2IccOqE0iBCpdCm0ISEEop4RChEKEJV1YdQKlQJtf/wKqiqRFWlUKWIRwsEVKKQkEKAQBLKw3lC4iQ2cRw7iePH9X3va+b8+sfszr5md2f37u6c3Z3RTXR3vWdndud7f5/f65xDU197BeWDAHDV797BVb97/8ToaEj1ayov4+oh1PkQdDOkzcVT50PCnSXo4psPoc6HhPq8nQ4Rm1UG2g/p9DYj5G3unTLQ0Q3oYki3t7nu6FQZ2IQyAFKbVcbm/5qZBnGW9gaAOrpn1C9lUK9sRv231KEySpajT8oIZwA6Vwa6MjNtbEZ/lRHaAFAPbcYmzAx5/6n+KYP6YTNa3uZuhxhnM1qZyYHYDO9bUjFNYpoEKqPikFITFyamyRjSxH9GxTQZZ5pUDaFGy6rGjSbGKsMcmvgvUxEqI6JMV6yMIGUEDRERRq0RZboG5Wd0QpPo/YygISr2M2KaNPu8KqZJrIxmQ0RMk7GmScvPq2KaRBy1GmkzasQR50BjmjSeRcQ50HHOgbY+i4ppMoYVtZBnUTFNYpo0e1sR0ySmSeA3j5rCW0yTsamohTpLJQkWV9RimjTci1DNPgNQBoZBGZvKdHFENOmiD7lSW0FENMGY0QQR0QQd0yRUs09Mk3HIdDW7F62afeKK2nAro4v5Tg1fkehh1BpX1AzvzwjjZ6C+8BZHrWNWUWtNE6BJs0+cAx3PqDVwiBh8DnTIaDLSOdDWQ1RMk5gmaN3sE9MkpknjEDEwmiCmyZDQxB+i+mUz4ora0NLEP4uKaRLTBKFW9olp0iFNiIacJi0vXrSxGbxZmtAw0KTykDugCQNFFwJQokolBvdnBAzhVmZG9Jgm4zFHzVOGIt6a1Bt5fTbLRRdSQKJfNOmLMtoBSMUVtS78DEHYKGD3PP37n0899Yr+wdO5B444x5dYCZGxAYC5b35GLypqoZt9MKYVte5iE/99Cg7vP9faMmG/ZQJveU1yacP50dO5bz+ef+RFLYWYSEBrsJkVtdBiEj3wM8aJJpUcgMBl5ylmFF24jJm0umH/xH/fNPuFd6cv3YGldV10ocRQ0gTc6HME0WTwUav5nTvEcDS2pPjSc20iKAFJYIarARJXvy7z9ZtmP3VtakuKlzZYCqIBRq09VEZd4S3uzwiVAxWEbJEv2a62ZJSjy3ImSAEArgaReM/+iW9+ePqGfWp5w3U1JJmYAw3f7NODqBXDFbV2UVFjEEAER+PSHaQkKQECXF32QFGRyLYp61PXT3/y2pQtOFssPT8UNPFfJieu/zsTcqCm+xlc826WpJdX9HOnCoJ4x6SwlCDybEYlnGGGZtq7037zhfLnz+VPrSFtkeYhoEllyPb/OLnJugmGIdMVuggSqm4igIKDbJEtwbu20vWX2O+5ND2TUQA016Da0VACJ5YLH7tj5dEXMZMiRw8809W5zfDeVk5ed+t45UB7VFFTEmmbbEmnN+j+w+7/HswVis6eeWUrodl/LwiCqzGVklfvsR89mjuyiIxNmg2mSWUI1YgjpkkYMVHZsWAGA5ZA2qa1PP3kkPuzQ7mFaVwwZxHAXPLwBUFrJG3xx3vsR4/mnz+LlAKzwTQp/68iji4qakNGk17MRCLAZazkmEGWhCRoBjOUwIRNJ9fort8U1nPOGy+wlSRd1gcRNCNpibdeZP34YHZxgxKy6pswhybV+8744ohpEoYmRCi4OHeKbrxMZQv6xLJeLyKhSAlohmbYAgklHjriPvJ87s2vVpNJ6eqSC+J5rBNJuf88ec9v8ppJCENp4p9FTl13q/k0EQRJkAIESIIkEJWeFICg0k/1Q1l+UqDqd++fKkNIEgl/lJ/qaXJhUmCtwFdeSJ94x+wN+5JXXKCg9ZEz7nIOKUtQGTQTSXruDP/s2fxbd1kzGamr+OJqbJtW8xN8z5PFlCW4c2XQQJThnYV2fumkybGJFNCMvIOCw66uzWH3NDbxPImEpIQCMTQHDJECyxv86WtT79qX8VMaz5zIffHB7PcPOgklEgquBgBLYDWHhWl88YNT581Z1SGMqyEF/+N3l7/9iDOTJldT+Nvc3magTRW+5RCqe4eKOMzKdDEEgYGVHKcVv3qG9pxjzU9IzcF7aTUqg5t9m3WPqsj/4pL77Cnn6FnWLCYTJTNQJyat3W/dNHnRfNJTD8PLfvIPntz4zA83TqyK6SRct2xm8njVDP/nh6a3TVu+f+qly1ayzvtuWzq9ISxZdk4jjVqrbUbl9Z44zJrxzJCEnAto/WcXWzfuS12yzbKURP+PbMH99dH8Vw/k7n/OzSSERFXqk7BRxMVb8Y2bZ5Ws5DJ0GXwnloufuGvtgcPubJp8+7Gcxf4F/tKHZi0lqYwtV0MK3PXo+sf/JzubllqzIX5G3RA5ed2tpvkZkrDhYEuCb7t24pY3Tu2YVFIIzXAZ3M8fALYS589Z170+uXMSPz1cYJTdRkAQ1vP8zr3qrRelHBdElUiEysmMa/YmTizlHznGmQSBoRlpG4dOIZd3rtyd9OEiCJpx0bx65Pn8C2fgRy6R+xl1Q+SUF8oas34GAQUXswn9tXdPXb6QcnTpWdH/HyJwyamkvTvs3Vtx78ECEYnyhbmMyxbkRdvkZFJ60alfrvTutxD0RxcnTiwVHjuuMzZpDc3IJMSBo86+c+n8rZbvnGqGFHROhu9+omBbVPFMI4paA4fIqetuNaqiRgTH1bdfN7H/3FRRwxKVgsUADipbgqKLXdvsKVvf96yTssjzP2xFDx9z73wi97uThXMytH1aeRLxTQgYAF312sTBl/JPn2RvoAAY9MSx4vX7bFsJzw32ii/nzalHj+SfX0TSmwVgBk38IXLqnbeaE7VKgaUcv3+vdfPlU46GJRDVIQVcxr4F+xfP5Y4twS47PJakvEuPv6i/95v8KyvF/eeppCWqkxkMCEFv2WXd91RuKUu2hGYkFF5aQsZyL78wqcsv9ixNQvIPfltI2sTaFJo0afaJuj9Da0xafNPvpZgbp3gP/GAA9P79iaKj/bI1MyQwmyLbkl8/4Hzw9qXHj+WkKEWwfjJjOq3+4dq01qWI2NWYSNK3DhTPrDpClPwb7wNe+drEBXOUKzYYyD70ZzTSBKGbfSLuzxCEnINds7Rnm+3luKI9vAu44tXJ7ZPkeaD+pboazLx1go6epY98deXnh9ar9eH9/qbXpN+731rOsiKAkZD00gp958AGoeKsuBqphPzD3Sqb5+qGoH7RhAMyXS2GVK3sw5HRpFIHd/n1220i4TIiPzw1zKbFzikU3IB75jjI2NCk/uqO9YePZL18nT+WGR+5Mj2f4aJbcmbTCXH3E4WNvCNFTXhy1esSScWVsVHTxH9nEVhRi6TbjwhaY2HKQlV2IXKwCEEZC1pDBGUeXQ1bssPy7+9cP71aJFSQoRnbpu0b9ifWciwEMSMp+fkz+OXhggdQAF4g9NodamEWBcd3aSOmif8a0Wgzoq2oBdoMZrguu5pdDVdzH368tw3sGW2YYVD7WbRGxsILZ+mz318lqqjac07ftT85m4ajIQACNNP9zxSqvwdXI5VQbzhP5YosYARNfBspTOvPoCBlEEFKkoKkgBTUhx/vbUFBRqtto4LjYiaNe59yH3o2K6ikb0EAY2GLdfn5Mptnz5akLHrsBXctWyGLd+w9V0GzITQJ2DUhKpoEZ35qlbG6oe/4ycrB5wvUNy9VCPz+ntS7rpwUIsBUtC86MojEV36RffNFKT/s0AxJdNXF9o8O5rzPYiu8tMxHz7h7FxRrUHmS7SULdsrO13SYdtKP0luadLWyz6D6M1BVthCE4yeLN3/65ccO52xFffRFCLffvfS9h1a/8LfbU0mBgJkarYCrGZkEPfyCe+hEYfeOhHflnlm+7AJ7Np0r6lKrQL6IJ48X9y4kuOoPYDbNGUvnXCWJYYDNqIjDrFkFtb9rxsdvO/nE7/I75pTrtviT7oE4pMCdD61duHPxEzdtrZ9sUl3pbXLxgjhboJ8+k9+9I8FVV3rOpNg2yUcXSapS7uTIKcfV0AxRTufs2GLPTcqji2xJaDOUQaVrM7KnS2sQ4fDxwq+eys5NiUKxf94ou5pdl4sOz03Ke3+5tp7VUtQ6HxzC4GlIwuPHHa8rTPvhjCUv3mEXiizK6ZOlrJAClvSmhPBq1j2xWJjNCNad3QiE7unqQhkItbLPwGgShIxlb9KpGlxxJZvjtSxnUqFoUn3xTLCVeGGRBblCevl2FkDRxUySuZwCTln0xLHip+48u7zOawWxmsPiqrtR0FqLpCpNbOl3RS2MMtB+G68B2oxAZ3PweVK/Fh9YlmvxFTFDCixn8c/fX3WZTq04G0WxnsdyFkvreiJBXm5DCSyu0zd/pSURkSuIlCRFCmAygyYIcEhhxPoZxh4ln6PlHDVBKDr05Z+7XkVeEHtuqRIkq2y8IsymCQBzuRutZFkMUgZabeMV4YxnI5XRDoWV9TOm06XfmQGuSKp6iF+IiTYH2tXKPlF4oHV+n3FH6Hmtrjar26/rPmRlCE3IcLhEverjwJRRUyePadKFMgxZP6MfNKl+EwVz5qhRcG3FIJ+jW5sxXDRp8Dmio0mzDMfIKGPoaIL6Zh8DVmMyHS5jQ5OGwptJa/uZKQtjZzz3nCb+EBU5TfzXMBuc5xhRmqBNs48xK9KbrIwubEZoNESc6QrV7BP9SrGmOx1GrNM1GJtR63PAoDWEjbUd4+BntGr2iXBFejY4T+rNOOLRjVoDZS3MWZHe3Aw6gdiUqJX6E7UGGjxl1Ir0hmqDx4sm/mtU5DSpDDE+CzYWNGncxmugUevQNvuMXg605bJYldpK9CvFsvnB7HjQBFXblVOnBqBvawibGqpUfXHjQBN/iOi3MlqkQesW6iMMU3l2VGlSffHKnHXH2eQGQa6Z1DTaNCk/JGGIMurOQoZpIyBdOurKaLeyDwa6x7PJbWA0bDTZvDJQU3gzw2YYHq2Mic1AtThM2HuRmxseQ/KkY6WMUrQSLU1a4d3ksGUI+zMaX4PmyiBAmUMTMrUTjLhds9yQ9GeEtxlBzT6IbCdfDEGzz7jQJKjZJ1plDANSRi8H2kIZqFnBOLo9nlvUfkZNGei9zdhMDrSFMuonUkdlMwLSCbHNiI4maN7sE40ySs9wrIzoaeJfiehaGT2mifFT7DFCFbUwykDHK/v0JGod2ZV9RoQm/qHCN1v0iSZDvbLPSNIEjbsmDCgHOpoz7keKJqjJcwysosbDrAweC5p02ezTd5oYrwweJ2UgYBuvqGkyVCv7DI4mva2ohRjSdmWfwdKERkMZI2Ezwjb7DIYmw1B0Gy9lVKKVvmS6xl4ZA6IJ95gm/jMK/ez261gZZq9Q25GfMTibsbmotcVZlDk0MbrZZ5xo0qbZJwI/g4eDLiOWA219FtFjP6NbmgyH2zFiOdCwK/ug7xW1sCtbsLnK4PGgSUOeIzqaDMHKPmNGE3+IGHAOtBVNhkgZI02TqpV9zKGJsX7HmNGkya4JUdAEw9rsM+i1/QasDGrcYG/wNGnd7MODTaF6G9AHbDccOU0219PV3Vmqmn24jxW1LpThfe7z562ptHD1ILaJlAL5Au+ck7OTInixkIY5ajQMNOnyLAi1sk/QKgncH2VwjTi0xjmz8sPXzJxedl0NIUp7gPflRyCb54LDf/HuLUoSN65QxmPhZ1TfXxVVpivMECGgGX/z3i2u5i/fs7y24YL6sp29902fMyM/84G5P71iQjOECFAGD3l/RnibEeSQRkgT9s9XcwgCMz72vrkbr54+8nIx5Hxabu7EBL+eIQT2nJ+YTAvNDQjjoewd39xZ2jT7DCI2CVO49/gyv0XNb+n7ruVaN9gMjBlNqh4qw5Xh84UZuh1QCGBmIajawLi6FH9wu7FEAcrASOdAW98IZZqf0eweEkFSGDpQ0eHv3L/6f09uJCzxtsvSf/KmiV7mOUYrB4oWncJBzT5R2ozNZMM8R3Vpzb3ln07c/+h6wiJmfOXepQ+9ffrTH50XtKn1P+q6rUabJv4QMRrK8MRBhM/91+KPH17fMaemM2JmUm6bVbffvfSN+5aJPL70xoR0ioZOu/0ioUnjEGEaTairdKgXbqxu6B8dWN8yJYsOuxquy67miZT47gOrzBDdmo5NZrqMpknTRF+VOJpW1HhANqMcEZCzib/v5XW9ntNCVH1rDClpaU1rzURd1X25to1jlHKgHECJupV9qGkOdOA0URLPvpQHuONkeTmLtXVGOg6T8MMcKhT5VfNKStK6M6Pk1Ykdl8+uQ4luAg3zaYL223gZEZuQZiQlHXrF3ci7nf6VE+BqTlh049XTZ1ddMJQkJSlfZK1x0ztmPBPQKaqY8cIp5+WzbCuwHkGadNDs0/ccaNN285LpSigcO0sPPpP38lEdHVKQZtx8zcytH9iad3hxxV1ccRMWff4v56/cl9YM2aE58jzc+x7LredI0hjRpDyE6A2fPx11bFLZlVMQskVcvI2/csssCUHdrj95+HjhwDO5hKIrLkltn1MBGfG2qVKGIJxZKX74X1Y28kKK2g2zRy5qbVRGTYY0KppUfwbNyNj47Uv41x+u/vXbp10d1HISIgW+a8HetWC3yIi3fQcSYNafvWPt7CplUqjxVwyom/SVJv6/q83f5p7YjCrXAVMpuv3BYspaueVtkwC5GvAkEk4lRHA1mBmAIOrAfWFoLiXRtdaf/MbKgwd5Ok2uHjubUVtbiZQmdUM0Yyol/u3+4vGzyx99W2bnrNVp5CIJ3bSPlTP0Tx/L33ZP9teH9DgrAwDt+/zpgdkM1HqgrWs/grCS47kUX32J9Qe7rN077em0RP9aBhmnlp1nXyw88GTxoYNuvigmkuifMmof9rkKj7AeaP1r9n3u9MD8jPDKKAUgBMfFRp6JeDYtJhKC67Zyqn0HDnslXJ2H9Ycsr+u1HBNRxiZB0Dxq/RkdKQPtmn0GSpPGs2iGJEynCRB5h7N53fpzovOmzpp14CVNp4kZWpuljAHTxL8XKgJldDKE4dl2loBUYTOt7c5CzYTiul2mfDAM/RkdKQOdrezTq6i1gyGVz8CoWrWtYaMF4vpmi+qCCFddPNd27nBHBmDI+zM6UgbabuMVCU3Gbbcs02jiP1RGKWPk93geImU0Nvv0PQfaKU02qwwE+BmbtBlG0wQ9Uwbar+wT02T8aNJqG6+YJmNOE/8QMU1imjQbomKaxDRpNkTFNImV0XwbL2NpAiNoMhQznvuhjIDaymAqajFNDLcZAbWVmCaxMqrfVvWSJp1Phe2TMga3Ij2ioMlAlIHqTrAe0ARR0ATR2YzNRa1ktjIq0UoctcY0aRyiOmmDaKKMzidJxznQSPozwiujfiI1BtufEedA0bsZzz23GahzSGOaxDQJ2DUBcUUN41VRC9VdWyq8xRW1MauotaaJ/y2pmCYxTRptBnGdzxHTJFYG2m3jFdOkV8oYSprUOaQxTcY509XCsqq4ohbTpNkQMTiawAiajHN/RkiaNN/GC8b0Z2B8V6SPliZNm31iP2M8o9bAISquqBmSAx1kRS3kENHKz+ggbdrHqJVGOwfaixnPPfQz0HIidUyTcaeJP0TFOdCYJmF2TYgrahFErQbSpHEidUyTmCbBtZXeKQObSY4NYaYL3duMkCvF9tJmdJiM+X8UXd5A44tDIAAAAABJRU5ErkJggg=="
    };
  }
});

// api/_lib/qpush/jsqr-source.js
var JSQR_SOURCE;
var init_jsqr_source = __esm({
  "api/_lib/qpush/jsqr-source.js"() {
    JSQR_SOURCE = `(function(y,g){typeof exports=="object"&&typeof module=="object"?module.exports=g():typeof define=="function"&&define.amd?define([],g):typeof exports=="object"?exports.jsQR=g():y.jsQR=g()})(typeof self<"u"?self:this,function(){return(function(G){var y={};function g(p){if(y[p])return y[p].exports;var m=y[p]={i:p,l:!1,exports:{}};return G[p].call(m.exports,m,m.exports,g),m.l=!0,m.exports}return g.m=G,g.c=y,g.d=function(p,m,l){g.o(p,m)||Object.defineProperty(p,m,{configurable:!1,enumerable:!0,get:l})},g.n=function(p){var m=p&&p.__esModule?function(){return p.default}:function(){return p};return g.d(m,"a",m),m},g.o=function(p,m){return Object.prototype.hasOwnProperty.call(p,m)},g.p="",g(g.s=3)})([(function(G,y,g){"use strict";Object.defineProperty(y,"__esModule",{value:!0});var p=(function(){function m(l,s){this.width=s,this.height=l.length/s,this.data=l}return m.createEmpty=function(l,s){return new m(new Uint8ClampedArray(l*s),l)},m.prototype.get=function(l,s){return l<0||l>=this.width||s<0||s>=this.height?!1:!!this.data[s*this.width+l]},m.prototype.set=function(l,s,c){this.data[s*this.width+l]=c?1:0},m.prototype.setRegion=function(l,s,c,o,E){for(var r=s;r<s+o;r++)for(var a=l;a<l+c;a++)this.set(a,r,!!E)},m})();y.BitMatrix=p}),(function(G,y,g){"use strict";Object.defineProperty(y,"__esModule",{value:!0});var p=g(2);function m(s,c){return s^c}y.addOrSubtractGF=m;var l=(function(){function s(c,o,E){this.primitive=c,this.size=o,this.generatorBase=E,this.expTable=new Array(this.size),this.logTable=new Array(this.size);for(var r=1,a=0;a<this.size;a++)this.expTable[a]=r,r=r*2,r>=this.size&&(r=(r^this.primitive)&this.size-1);for(var a=0;a<this.size-1;a++)this.logTable[this.expTable[a]]=a;this.zero=new p.default(this,Uint8ClampedArray.from([0])),this.one=new p.default(this,Uint8ClampedArray.from([1]))}return s.prototype.multiply=function(c,o){return c===0||o===0?0:this.expTable[(this.logTable[c]+this.logTable[o])%(this.size-1)]},s.prototype.inverse=function(c){if(c===0)throw new Error("Can't invert 0");return this.expTable[this.size-this.logTable[c]-1]},s.prototype.buildMonomial=function(c,o){if(c<0)throw new Error("Invalid monomial degree less than 0");if(o===0)return this.zero;var E=new Uint8ClampedArray(c+1);return E[0]=o,new p.default(this,E)},s.prototype.log=function(c){if(c===0)throw new Error("Can't take log(0)");return this.logTable[c]},s.prototype.exp=function(c){return this.expTable[c]},s})();y.default=l}),(function(G,y,g){"use strict";Object.defineProperty(y,"__esModule",{value:!0});var p=g(1),m=(function(){function l(s,c){if(c.length===0)throw new Error("No coefficients.");this.field=s;var o=c.length;if(o>1&&c[0]===0){for(var E=1;E<o&&c[E]===0;)E++;if(E===o)this.coefficients=s.zero.coefficients;else{this.coefficients=new Uint8ClampedArray(o-E);for(var r=0;r<this.coefficients.length;r++)this.coefficients[r]=c[E+r]}}else this.coefficients=c}return l.prototype.degree=function(){return this.coefficients.length-1},l.prototype.isZero=function(){return this.coefficients[0]===0},l.prototype.getCoefficient=function(s){return this.coefficients[this.coefficients.length-1-s]},l.prototype.addOrSubtract=function(s){var c;if(this.isZero())return s;if(s.isZero())return this;var o=this.coefficients,E=s.coefficients;o.length>E.length&&(c=[E,o],o=c[0],E=c[1]);for(var r=new Uint8ClampedArray(E.length),a=E.length-o.length,F=0;F<a;F++)r[F]=E[F];for(var F=a;F<E.length;F++)r[F]=p.addOrSubtractGF(o[F-a],E[F]);return new l(this.field,r)},l.prototype.multiply=function(s){if(s===0)return this.field.zero;if(s===1)return this;for(var c=this.coefficients.length,o=new Uint8ClampedArray(c),E=0;E<c;E++)o[E]=this.field.multiply(this.coefficients[E],s);return new l(this.field,o)},l.prototype.multiplyPoly=function(s){if(this.isZero()||s.isZero())return this.field.zero;for(var c=this.coefficients,o=c.length,E=s.coefficients,r=E.length,a=new Uint8ClampedArray(o+r-1),F=0;F<o;F++)for(var d=c[F],D=0;D<r;D++)a[F+D]=p.addOrSubtractGF(a[F+D],this.field.multiply(d,E[D]));return new l(this.field,a)},l.prototype.multiplyByMonomial=function(s,c){if(s<0)throw new Error("Invalid degree less than 0");if(c===0)return this.field.zero;for(var o=this.coefficients.length,E=new Uint8ClampedArray(o+s),r=0;r<o;r++)E[r]=this.field.multiply(this.coefficients[r],c);return new l(this.field,E)},l.prototype.evaluateAt=function(s){var c=0;if(s===0)return this.getCoefficient(0);var o=this.coefficients.length;if(s===1)return this.coefficients.forEach(function(r){c=p.addOrSubtractGF(c,r)}),c;c=this.coefficients[0];for(var E=1;E<o;E++)c=p.addOrSubtractGF(this.field.multiply(s,c),this.coefficients[E]);return c},l})();y.default=m}),(function(G,y,g){"use strict";Object.defineProperty(y,"__esModule",{value:!0});var p=g(4),m=g(5),l=g(11),s=g(12);function c(r){var a=s.locate(r);if(!a)return null;for(var F=0,d=a;F<d.length;F++){var D=d[F],i=l.extract(r,D),v=m.decode(i.matrix);if(v)return{binaryData:v.bytes,data:v.text,chunks:v.chunks,version:v.version,location:{topRightCorner:i.mappingFunction(D.dimension,0),topLeftCorner:i.mappingFunction(0,0),bottomRightCorner:i.mappingFunction(D.dimension,D.dimension),bottomLeftCorner:i.mappingFunction(0,D.dimension),topRightFinderPattern:D.topRight,topLeftFinderPattern:D.topLeft,bottomLeftFinderPattern:D.bottomLeft,bottomRightAlignmentPattern:D.alignmentPattern}}}return null}var o={inversionAttempts:"attemptBoth"};function E(r,a,F,d){d===void 0&&(d={});var D=o;Object.keys(D||{}).forEach(function(C){D[C]=d[C]||D[C]});var i=D.inversionAttempts==="attemptBoth"||D.inversionAttempts==="invertFirst",v=D.inversionAttempts==="onlyInvert"||D.inversionAttempts==="invertFirst",A=p.binarize(r,a,F,i),x=A.binarized,B=A.inverted,e=c(v?B:x);return!e&&(D.inversionAttempts==="attemptBoth"||D.inversionAttempts==="invertFirst")&&(e=c(v?x:B)),e}E.default=E,y.default=E}),(function(G,y,g){"use strict";Object.defineProperty(y,"__esModule",{value:!0});var p=g(0),m=8,l=24;function s(E,r,a){return E<r?r:E>a?a:E}var c=(function(){function E(r,a){this.width=r,this.data=new Uint8ClampedArray(r*a)}return E.prototype.get=function(r,a){return this.data[a*this.width+r]},E.prototype.set=function(r,a,F){this.data[a*this.width+r]=F},E})();function o(E,r,a,F){if(E.length!==r*a*4)throw new Error("Malformed data passed to binarizer.");for(var d=new c(r,a),D=0;D<r;D++)for(var i=0;i<a;i++){var v=E[(i*r+D)*4+0],A=E[(i*r+D)*4+1],x=E[(i*r+D)*4+2];d.set(D,i,.2126*v+.7152*A+.0722*x)}for(var B=Math.ceil(r/m),e=Math.ceil(a/m),C=new c(B,e),t=0;t<e;t++)for(var n=0;n<B;n++){for(var k=0,u=1/0,f=0,i=0;i<m;i++)for(var D=0;D<m;D++){var M=d.get(n*m+D,t*m+i);k+=M,u=Math.min(u,M),f=Math.max(f,M)}var b=k/Math.pow(m,2);if(f-u<=l&&(b=u/2,t>0&&n>0)){var w=(C.get(n,t-1)+2*C.get(n-1,t)+C.get(n-1,t-1))/4;u<w&&(b=w)}C.set(n,t,b)}var I=p.BitMatrix.createEmpty(r,a),h=null;F&&(h=p.BitMatrix.createEmpty(r,a));for(var t=0;t<e;t++)for(var n=0;n<B;n++){for(var N=s(n,2,B-3),S=s(t,2,e-3),k=0,O=-2;O<=2;O++)for(var P=-2;P<=2;P++)k+=C.get(N+O,S+P);for(var T=k/25,O=0;O<m;O++)for(var P=0;P<m;P++){var D=n*m+O,i=t*m+P,z=d.get(D,i);I.set(D,i,z<=T),F&&h.set(D,i,!(z<=T))}}return F?{binarized:I,inverted:h}:{binarized:I}}y.binarize=o}),(function(G,y,g){"use strict";Object.defineProperty(y,"__esModule",{value:!0});var p=g(0),m=g(6),l=g(9),s=g(10);function c(x,B){for(var e=x^B,C=0;e;)C++,e&=e-1;return C}function o(x,B){return B<<1|x}var E=[{bits:21522,formatInfo:{errorCorrectionLevel:1,dataMask:0}},{bits:20773,formatInfo:{errorCorrectionLevel:1,dataMask:1}},{bits:24188,formatInfo:{errorCorrectionLevel:1,dataMask:2}},{bits:23371,formatInfo:{errorCorrectionLevel:1,dataMask:3}},{bits:17913,formatInfo:{errorCorrectionLevel:1,dataMask:4}},{bits:16590,formatInfo:{errorCorrectionLevel:1,dataMask:5}},{bits:20375,formatInfo:{errorCorrectionLevel:1,dataMask:6}},{bits:19104,formatInfo:{errorCorrectionLevel:1,dataMask:7}},{bits:30660,formatInfo:{errorCorrectionLevel:0,dataMask:0}},{bits:29427,formatInfo:{errorCorrectionLevel:0,dataMask:1}},{bits:32170,formatInfo:{errorCorrectionLevel:0,dataMask:2}},{bits:30877,formatInfo:{errorCorrectionLevel:0,dataMask:3}},{bits:26159,formatInfo:{errorCorrectionLevel:0,dataMask:4}},{bits:25368,formatInfo:{errorCorrectionLevel:0,dataMask:5}},{bits:27713,formatInfo:{errorCorrectionLevel:0,dataMask:6}},{bits:26998,formatInfo:{errorCorrectionLevel:0,dataMask:7}},{bits:5769,formatInfo:{errorCorrectionLevel:3,dataMask:0}},{bits:5054,formatInfo:{errorCorrectionLevel:3,dataMask:1}},{bits:7399,formatInfo:{errorCorrectionLevel:3,dataMask:2}},{bits:6608,formatInfo:{errorCorrectionLevel:3,dataMask:3}},{bits:1890,formatInfo:{errorCorrectionLevel:3,dataMask:4}},{bits:597,formatInfo:{errorCorrectionLevel:3,dataMask:5}},{bits:3340,formatInfo:{errorCorrectionLevel:3,dataMask:6}},{bits:2107,formatInfo:{errorCorrectionLevel:3,dataMask:7}},{bits:13663,formatInfo:{errorCorrectionLevel:2,dataMask:0}},{bits:12392,formatInfo:{errorCorrectionLevel:2,dataMask:1}},{bits:16177,formatInfo:{errorCorrectionLevel:2,dataMask:2}},{bits:14854,formatInfo:{errorCorrectionLevel:2,dataMask:3}},{bits:9396,formatInfo:{errorCorrectionLevel:2,dataMask:4}},{bits:8579,formatInfo:{errorCorrectionLevel:2,dataMask:5}},{bits:11994,formatInfo:{errorCorrectionLevel:2,dataMask:6}},{bits:11245,formatInfo:{errorCorrectionLevel:2,dataMask:7}}],r=[function(x){return(x.y+x.x)%2===0},function(x){return x.y%2===0},function(x){return x.x%3===0},function(x){return(x.y+x.x)%3===0},function(x){return(Math.floor(x.y/2)+Math.floor(x.x/3))%2===0},function(x){return x.x*x.y%2+x.x*x.y%3===0},function(x){return(x.y*x.x%2+x.y*x.x%3)%2===0},function(x){return((x.y+x.x)%2+x.y*x.x%3)%2===0}];function a(x){var B=17+4*x.versionNumber,e=p.BitMatrix.createEmpty(B,B);e.setRegion(0,0,9,9,!0),e.setRegion(B-8,0,8,9,!0),e.setRegion(0,B-8,9,8,!0);for(var C=0,t=x.alignmentPatternCenters;C<t.length;C++)for(var n=t[C],k=0,u=x.alignmentPatternCenters;k<u.length;k++){var f=u[k];n===6&&f===6||n===6&&f===B-7||n===B-7&&f===6||e.setRegion(n-2,f-2,5,5,!0)}return e.setRegion(6,9,1,B-17,!0),e.setRegion(9,6,B-17,1,!0),x.versionNumber>6&&(e.setRegion(B-11,0,3,6,!0),e.setRegion(0,B-11,6,3,!0)),e}function F(x,B,e){for(var C=r[e.dataMask],t=x.height,n=a(B),k=[],u=0,f=0,M=!0,b=t-1;b>0;b-=2){b===6&&b--;for(var w=0;w<t;w++)for(var I=M?t-1-w:w,h=0;h<2;h++){var N=b-h;if(!n.get(N,I)){f++;var S=x.get(N,I);C({y:I,x:N})&&(S=!S),u=o(S,u),f===8&&(k.push(u),f=0,u=0)}}M=!M}return k}function d(x){var B=x.height,e=Math.floor((B-17)/4);if(e<=6)return s.VERSIONS[e-1];for(var C=0,t=5;t>=0;t--)for(var n=B-9;n>=B-11;n--)C=o(x.get(n,t),C);for(var k=0,n=5;n>=0;n--)for(var t=B-9;t>=B-11;t--)k=o(x.get(n,t),k);for(var u=1/0,f,M=0,b=s.VERSIONS;M<b.length;M++){var w=b[M];if(w.infoBits===C||w.infoBits===k)return w;var I=c(C,w.infoBits);I<u&&(f=w,u=I),I=c(k,w.infoBits),I<u&&(f=w,u=I)}if(u<=3)return f}function D(x){for(var B=0,e=0;e<=8;e++)e!==6&&(B=o(x.get(e,8),B));for(var C=7;C>=0;C--)C!==6&&(B=o(x.get(8,C),B));for(var t=x.height,n=0,C=t-1;C>=t-7;C--)n=o(x.get(8,C),n);for(var e=t-8;e<t;e++)n=o(x.get(e,8),n);for(var k=1/0,u=null,f=0,M=E;f<M.length;f++){var b=M[f],w=b.bits,I=b.formatInfo;if(w===B||w===n)return I;var h=c(B,w);h<k&&(u=I,k=h),B!==n&&(h=c(n,w),h<k&&(u=I,k=h))}return k<=3?u:null}function i(x,B,e){var C=B.errorCorrectionLevels[e],t=[],n=0;if(C.ecBlocks.forEach(function(S){for(var O=0;O<S.numBlocks;O++)t.push({numDataCodewords:S.dataCodewordsPerBlock,codewords:[]}),n+=S.dataCodewordsPerBlock+C.ecCodewordsPerBlock}),x.length<n)return null;x=x.slice(0,n);for(var k=C.ecBlocks[0].dataCodewordsPerBlock,u=0;u<k;u++)for(var f=0,M=t;f<M.length;f++){var b=M[f];b.codewords.push(x.shift())}if(C.ecBlocks.length>1)for(var w=C.ecBlocks[0].numBlocks,I=C.ecBlocks[1].numBlocks,u=0;u<I;u++)t[w+u].codewords.push(x.shift());for(;x.length>0;)for(var h=0,N=t;h<N.length;h++){var b=N[h];b.codewords.push(x.shift())}return t}function v(x){var B=d(x);if(!B)return null;var e=D(x);if(!e)return null;var C=F(x,B,e),t=i(C,B,e.errorCorrectionLevel);if(!t)return null;for(var n=t.reduce(function(h,N){return h+N.numDataCodewords},0),k=new Uint8ClampedArray(n),u=0,f=0,M=t;f<M.length;f++){var b=M[f],w=l.decode(b.codewords,b.codewords.length-b.numDataCodewords);if(!w)return null;for(var I=0;I<b.numDataCodewords;I++)k[u++]=w[I]}try{return m.decode(k,B.versionNumber)}catch{return null}}function A(x){if(x==null)return null;var B=v(x);if(B)return B;for(var e=0;e<x.width;e++)for(var C=e+1;C<x.height;C++)x.get(e,C)!==x.get(C,e)&&(x.set(e,C,!x.get(e,C)),x.set(C,e,!x.get(C,e)));return v(x)}y.decode=A}),(function(G,y,g){"use strict";Object.defineProperty(y,"__esModule",{value:!0});var p=g(7),m=g(8),l;(function(d){d.Numeric="numeric",d.Alphanumeric="alphanumeric",d.Byte="byte",d.Kanji="kanji",d.ECI="eci"})(l=y.Mode||(y.Mode={}));var s;(function(d){d[d.Terminator=0]="Terminator",d[d.Numeric=1]="Numeric",d[d.Alphanumeric=2]="Alphanumeric",d[d.Byte=4]="Byte",d[d.Kanji=8]="Kanji",d[d.ECI=7]="ECI"})(s||(s={}));function c(d,D){for(var i=[],v="",A=[10,12,14][D],x=d.readBits(A);x>=3;){var B=d.readBits(10);if(B>=1e3)throw new Error("Invalid numeric value above 999");var e=Math.floor(B/100),C=Math.floor(B/10)%10,t=B%10;i.push(48+e,48+C,48+t),v+=e.toString()+C.toString()+t.toString(),x-=3}if(x===2){var B=d.readBits(7);if(B>=100)throw new Error("Invalid numeric value above 99");var e=Math.floor(B/10),C=B%10;i.push(48+e,48+C),v+=e.toString()+C.toString()}else if(x===1){var B=d.readBits(4);if(B>=10)throw new Error("Invalid numeric value above 9");i.push(48+B),v+=B.toString()}return{bytes:i,text:v}}var o=["0","1","2","3","4","5","6","7","8","9","A","B","C","D","E","F","G","H","I","J","K","L","M","N","O","P","Q","R","S","T","U","V","W","X","Y","Z"," ","$","%","*","+","-",".","/",":"];function E(d,D){for(var i=[],v="",A=[9,11,13][D],x=d.readBits(A);x>=2;){var B=d.readBits(11),e=Math.floor(B/45),C=B%45;i.push(o[e].charCodeAt(0),o[C].charCodeAt(0)),v+=o[e]+o[C],x-=2}if(x===1){var e=d.readBits(6);i.push(o[e].charCodeAt(0)),v+=o[e]}return{bytes:i,text:v}}function r(d,D){for(var i=[],v="",A=[8,16,16][D],x=d.readBits(A),B=0;B<x;B++){var e=d.readBits(8);i.push(e)}try{v+=decodeURIComponent(i.map(function(C){return"%"+("0"+C.toString(16)).substr(-2)}).join(""))}catch{}return{bytes:i,text:v}}function a(d,D){for(var i=[],v="",A=[8,10,12][D],x=d.readBits(A),B=0;B<x;B++){var e=d.readBits(13),C=Math.floor(e/192)<<8|e%192;C<7936?C+=33088:C+=49472,i.push(C>>8,C&255),v+=String.fromCharCode(m.shiftJISTable[C])}return{bytes:i,text:v}}function F(d,D){for(var i,v,A,x,B=new p.BitStream(d),e=D<=9?0:D<=26?1:2,C={text:"",bytes:[],chunks:[],version:D};B.available()>=4;){var t=B.readBits(4);if(t===s.Terminator)return C;if(t===s.ECI)B.readBits(1)===0?C.chunks.push({type:l.ECI,assignmentNumber:B.readBits(7)}):B.readBits(1)===0?C.chunks.push({type:l.ECI,assignmentNumber:B.readBits(14)}):B.readBits(1)===0?C.chunks.push({type:l.ECI,assignmentNumber:B.readBits(21)}):C.chunks.push({type:l.ECI,assignmentNumber:-1});else if(t===s.Numeric){var n=c(B,e);C.text+=n.text,(i=C.bytes).push.apply(i,n.bytes),C.chunks.push({type:l.Numeric,text:n.text})}else if(t===s.Alphanumeric){var k=E(B,e);C.text+=k.text,(v=C.bytes).push.apply(v,k.bytes),C.chunks.push({type:l.Alphanumeric,text:k.text})}else if(t===s.Byte){var u=r(B,e);C.text+=u.text,(A=C.bytes).push.apply(A,u.bytes),C.chunks.push({type:l.Byte,bytes:u.bytes,text:u.text})}else if(t===s.Kanji){var f=a(B,e);C.text+=f.text,(x=C.bytes).push.apply(x,f.bytes),C.chunks.push({type:l.Kanji,bytes:f.bytes,text:f.text})}}if(B.available()===0||B.readBits(B.available())===0)return C}y.decode=F}),(function(G,y,g){"use strict";Object.defineProperty(y,"__esModule",{value:!0});var p=(function(){function m(l){this.byteOffset=0,this.bitOffset=0,this.bytes=l}return m.prototype.readBits=function(l){if(l<1||l>32||l>this.available())throw new Error("Cannot read "+l.toString()+" bits");var s=0;if(this.bitOffset>0){var c=8-this.bitOffset,o=l<c?l:c,E=c-o,r=255>>8-o<<E;s=(this.bytes[this.byteOffset]&r)>>E,l-=o,this.bitOffset+=o,this.bitOffset===8&&(this.bitOffset=0,this.byteOffset++)}if(l>0){for(;l>=8;)s=s<<8|this.bytes[this.byteOffset]&255,this.byteOffset++,l-=8;if(l>0){var E=8-l,r=255>>E<<E;s=s<<l|(this.bytes[this.byteOffset]&r)>>E,this.bitOffset+=l}}return s},m.prototype.available=function(){return 8*(this.bytes.length-this.byteOffset)-this.bitOffset},m})();y.BitStream=p}),(function(G,y,g){"use strict";Object.defineProperty(y,"__esModule",{value:!0}),y.shiftJISTable={32:32,33:33,34:34,35:35,36:36,37:37,38:38,39:39,40:40,41:41,42:42,43:43,44:44,45:45,46:46,47:47,48:48,49:49,50:50,51:51,52:52,53:53,54:54,55:55,56:56,57:57,58:58,59:59,60:60,61:61,62:62,63:63,64:64,65:65,66:66,67:67,68:68,69:69,70:70,71:71,72:72,73:73,74:74,75:75,76:76,77:77,78:78,79:79,80:80,81:81,82:82,83:83,84:84,85:85,86:86,87:87,88:88,89:89,90:90,91:91,92:165,93:93,94:94,95:95,96:96,97:97,98:98,99:99,100:100,101:101,102:102,103:103,104:104,105:105,106:106,107:107,108:108,109:109,110:110,111:111,112:112,113:113,114:114,115:115,116:116,117:117,118:118,119:119,120:120,121:121,122:122,123:123,124:124,125:125,126:8254,33088:12288,33089:12289,33090:12290,33091:65292,33092:65294,33093:12539,33094:65306,33095:65307,33096:65311,33097:65281,33098:12443,33099:12444,33100:180,33101:65344,33102:168,33103:65342,33104:65507,33105:65343,33106:12541,33107:12542,33108:12445,33109:12446,33110:12291,33111:20189,33112:12293,33113:12294,33114:12295,33115:12540,33116:8213,33117:8208,33118:65295,33119:92,33120:12316,33121:8214,33122:65372,33123:8230,33124:8229,33125:8216,33126:8217,33127:8220,33128:8221,33129:65288,33130:65289,33131:12308,33132:12309,33133:65339,33134:65341,33135:65371,33136:65373,33137:12296,33138:12297,33139:12298,33140:12299,33141:12300,33142:12301,33143:12302,33144:12303,33145:12304,33146:12305,33147:65291,33148:8722,33149:177,33150:215,33152:247,33153:65309,33154:8800,33155:65308,33156:65310,33157:8806,33158:8807,33159:8734,33160:8756,33161:9794,33162:9792,33163:176,33164:8242,33165:8243,33166:8451,33167:65509,33168:65284,33169:162,33170:163,33171:65285,33172:65283,33173:65286,33174:65290,33175:65312,33176:167,33177:9734,33178:9733,33179:9675,33180:9679,33181:9678,33182:9671,33183:9670,33184:9633,33185:9632,33186:9651,33187:9650,33188:9661,33189:9660,33190:8251,33191:12306,33192:8594,33193:8592,33194:8593,33195:8595,33196:12307,33208:8712,33209:8715,33210:8838,33211:8839,33212:8834,33213:8835,33214:8746,33215:8745,33224:8743,33225:8744,33226:172,33227:8658,33228:8660,33229:8704,33230:8707,33242:8736,33243:8869,33244:8978,33245:8706,33246:8711,33247:8801,33248:8786,33249:8810,33250:8811,33251:8730,33252:8765,33253:8733,33254:8757,33255:8747,33256:8748,33264:8491,33265:8240,33266:9839,33267:9837,33268:9834,33269:8224,33270:8225,33271:182,33276:9711,33359:65296,33360:65297,33361:65298,33362:65299,33363:65300,33364:65301,33365:65302,33366:65303,33367:65304,33368:65305,33376:65313,33377:65314,33378:65315,33379:65316,33380:65317,33381:65318,33382:65319,33383:65320,33384:65321,33385:65322,33386:65323,33387:65324,33388:65325,33389:65326,33390:65327,33391:65328,33392:65329,33393:65330,33394:65331,33395:65332,33396:65333,33397:65334,33398:65335,33399:65336,33400:65337,33401:65338,33409:65345,33410:65346,33411:65347,33412:65348,33413:65349,33414:65350,33415:65351,33416:65352,33417:65353,33418:65354,33419:65355,33420:65356,33421:65357,33422:65358,33423:65359,33424:65360,33425:65361,33426:65362,33427:65363,33428:65364,33429:65365,33430:65366,33431:65367,33432:65368,33433:65369,33434:65370,33439:12353,33440:12354,33441:12355,33442:12356,33443:12357,33444:12358,33445:12359,33446:12360,33447:12361,33448:12362,33449:12363,33450:12364,33451:12365,33452:12366,33453:12367,33454:12368,33455:12369,33456:12370,33457:12371,33458:12372,33459:12373,33460:12374,33461:12375,33462:12376,33463:12377,33464:12378,33465:12379,33466:12380,33467:12381,33468:12382,33469:12383,33470:12384,33471:12385,33472:12386,33473:12387,33474:12388,33475:12389,33476:12390,33477:12391,33478:12392,33479:12393,33480:12394,33481:12395,33482:12396,33483:12397,33484:12398,33485:12399,33486:12400,33487:12401,33488:12402,33489:12403,33490:12404,33491:12405,33492:12406,33493:12407,33494:12408,33495:12409,33496:12410,33497:12411,33498:12412,33499:12413,33500:12414,33501:12415,33502:12416,33503:12417,33504:12418,33505:12419,33506:12420,33507:12421,33508:12422,33509:12423,33510:12424,33511:12425,33512:12426,33513:12427,33514:12428,33515:12429,33516:12430,33517:12431,33518:12432,33519:12433,33520:12434,33521:12435,33600:12449,33601:12450,33602:12451,33603:12452,33604:12453,33605:12454,33606:12455,33607:12456,33608:12457,33609:12458,33610:12459,33611:12460,33612:12461,33613:12462,33614:12463,33615:12464,33616:12465,33617:12466,33618:12467,33619:12468,33620:12469,33621:12470,33622:12471,33623:12472,33624:12473,33625:12474,33626:12475,33627:12476,33628:12477,33629:12478,33630:12479,33631:12480,33632:12481,33633:12482,33634:12483,33635:12484,33636:12485,33637:12486,33638:12487,33639:12488,33640:12489,33641:12490,33642:12491,33643:12492,33644:12493,33645:12494,33646:12495,33647:12496,33648:12497,33649:12498,33650:12499,33651:12500,33652:12501,33653:12502,33654:12503,33655:12504,33656:12505,33657:12506,33658:12507,33659:12508,33660:12509,33661:12510,33662:12511,33664:12512,33665:12513,33666:12514,33667:12515,33668:12516,33669:12517,33670:12518,33671:12519,33672:12520,33673:12521,33674:12522,33675:12523,33676:12524,33677:12525,33678:12526,33679:12527,33680:12528,33681:12529,33682:12530,33683:12531,33684:12532,33685:12533,33686:12534,33695:913,33696:914,33697:915,33698:916,33699:917,33700:918,33701:919,33702:920,33703:921,33704:922,33705:923,33706:924,33707:925,33708:926,33709:927,33710:928,33711:929,33712:931,33713:932,33714:933,33715:934,33716:935,33717:936,33718:937,33727:945,33728:946,33729:947,33730:948,33731:949,33732:950,33733:951,33734:952,33735:953,33736:954,33737:955,33738:956,33739:957,33740:958,33741:959,33742:960,33743:961,33744:963,33745:964,33746:965,33747:966,33748:967,33749:968,33750:969,33856:1040,33857:1041,33858:1042,33859:1043,33860:1044,33861:1045,33862:1025,33863:1046,33864:1047,33865:1048,33866:1049,33867:1050,33868:1051,33869:1052,33870:1053,33871:1054,33872:1055,33873:1056,33874:1057,33875:1058,33876:1059,33877:1060,33878:1061,33879:1062,33880:1063,33881:1064,33882:1065,33883:1066,33884:1067,33885:1068,33886:1069,33887:1070,33888:1071,33904:1072,33905:1073,33906:1074,33907:1075,33908:1076,33909:1077,33910:1105,33911:1078,33912:1079,33913:1080,33914:1081,33915:1082,33916:1083,33917:1084,33918:1085,33920:1086,33921:1087,33922:1088,33923:1089,33924:1090,33925:1091,33926:1092,33927:1093,33928:1094,33929:1095,33930:1096,33931:1097,33932:1098,33933:1099,33934:1100,33935:1101,33936:1102,33937:1103,33951:9472,33952:9474,33953:9484,33954:9488,33955:9496,33956:9492,33957:9500,33958:9516,33959:9508,33960:9524,33961:9532,33962:9473,33963:9475,33964:9487,33965:9491,33966:9499,33967:9495,33968:9507,33969:9523,33970:9515,33971:9531,33972:9547,33973:9504,33974:9519,33975:9512,33976:9527,33977:9535,33978:9501,33979:9520,33980:9509,33981:9528,33982:9538,34975:20124,34976:21782,34977:23043,34978:38463,34979:21696,34980:24859,34981:25384,34982:23030,34983:36898,34984:33909,34985:33564,34986:31312,34987:24746,34988:25569,34989:28197,34990:26093,34991:33894,34992:33446,34993:39925,34994:26771,34995:22311,34996:26017,34997:25201,34998:23451,34999:22992,35e3:34427,35001:39156,35002:32098,35003:32190,35004:39822,35005:25110,35006:31903,35007:34999,35008:23433,35009:24245,35010:25353,35011:26263,35012:26696,35013:38343,35014:38797,35015:26447,35016:20197,35017:20234,35018:20301,35019:20381,35020:20553,35021:22258,35022:22839,35023:22996,35024:23041,35025:23561,35026:24799,35027:24847,35028:24944,35029:26131,35030:26885,35031:28858,35032:30031,35033:30064,35034:31227,35035:32173,35036:32239,35037:32963,35038:33806,35039:34915,35040:35586,35041:36949,35042:36986,35043:21307,35044:20117,35045:20133,35046:22495,35047:32946,35048:37057,35049:30959,35050:19968,35051:22769,35052:28322,35053:36920,35054:31282,35055:33576,35056:33419,35057:39983,35058:20801,35059:21360,35060:21693,35061:21729,35062:22240,35063:23035,35064:24341,35065:39154,35066:28139,35067:32996,35068:34093,35136:38498,35137:38512,35138:38560,35139:38907,35140:21515,35141:21491,35142:23431,35143:28879,35144:32701,35145:36802,35146:38632,35147:21359,35148:40284,35149:31418,35150:19985,35151:30867,35152:33276,35153:28198,35154:22040,35155:21764,35156:27421,35157:34074,35158:39995,35159:23013,35160:21417,35161:28006,35162:29916,35163:38287,35164:22082,35165:20113,35166:36939,35167:38642,35168:33615,35169:39180,35170:21473,35171:21942,35172:23344,35173:24433,35174:26144,35175:26355,35176:26628,35177:27704,35178:27891,35179:27945,35180:29787,35181:30408,35182:31310,35183:38964,35184:33521,35185:34907,35186:35424,35187:37613,35188:28082,35189:30123,35190:30410,35191:39365,35192:24742,35193:35585,35194:36234,35195:38322,35196:27022,35197:21421,35198:20870,35200:22290,35201:22576,35202:22852,35203:23476,35204:24310,35205:24616,35206:25513,35207:25588,35208:27839,35209:28436,35210:28814,35211:28948,35212:29017,35213:29141,35214:29503,35215:32257,35216:33398,35217:33489,35218:34199,35219:36960,35220:37467,35221:40219,35222:22633,35223:26044,35224:27738,35225:29989,35226:20985,35227:22830,35228:22885,35229:24448,35230:24540,35231:25276,35232:26106,35233:27178,35234:27431,35235:27572,35236:29579,35237:32705,35238:35158,35239:40236,35240:40206,35241:40644,35242:23713,35243:27798,35244:33659,35245:20740,35246:23627,35247:25014,35248:33222,35249:26742,35250:29281,35251:20057,35252:20474,35253:21368,35254:24681,35255:28201,35256:31311,35257:38899,35258:19979,35259:21270,35260:20206,35261:20309,35262:20285,35263:20385,35264:20339,35265:21152,35266:21487,35267:22025,35268:22799,35269:23233,35270:23478,35271:23521,35272:31185,35273:26247,35274:26524,35275:26550,35276:27468,35277:27827,35278:28779,35279:29634,35280:31117,35281:31166,35282:31292,35283:31623,35284:33457,35285:33499,35286:33540,35287:33655,35288:33775,35289:33747,35290:34662,35291:35506,35292:22057,35293:36008,35294:36838,35295:36942,35296:38686,35297:34442,35298:20420,35299:23784,35300:25105,35301:29273,35302:30011,35303:33253,35304:33469,35305:34558,35306:36032,35307:38597,35308:39187,35309:39381,35310:20171,35311:20250,35312:35299,35313:22238,35314:22602,35315:22730,35316:24315,35317:24555,35318:24618,35319:24724,35320:24674,35321:25040,35322:25106,35323:25296,35324:25913,35392:39745,35393:26214,35394:26800,35395:28023,35396:28784,35397:30028,35398:30342,35399:32117,35400:33445,35401:34809,35402:38283,35403:38542,35404:35997,35405:20977,35406:21182,35407:22806,35408:21683,35409:23475,35410:23830,35411:24936,35412:27010,35413:28079,35414:30861,35415:33995,35416:34903,35417:35442,35418:37799,35419:39608,35420:28012,35421:39336,35422:34521,35423:22435,35424:26623,35425:34510,35426:37390,35427:21123,35428:22151,35429:21508,35430:24275,35431:25313,35432:25785,35433:26684,35434:26680,35435:27579,35436:29554,35437:30906,35438:31339,35439:35226,35440:35282,35441:36203,35442:36611,35443:37101,35444:38307,35445:38548,35446:38761,35447:23398,35448:23731,35449:27005,35450:38989,35451:38990,35452:25499,35453:31520,35454:27179,35456:27263,35457:26806,35458:39949,35459:28511,35460:21106,35461:21917,35462:24688,35463:25324,35464:27963,35465:28167,35466:28369,35467:33883,35468:35088,35469:36676,35470:19988,35471:39993,35472:21494,35473:26907,35474:27194,35475:38788,35476:26666,35477:20828,35478:31427,35479:33970,35480:37340,35481:37772,35482:22107,35483:40232,35484:26658,35485:33541,35486:33841,35487:31909,35488:21e3,35489:33477,35490:29926,35491:20094,35492:20355,35493:20896,35494:23506,35495:21002,35496:21208,35497:21223,35498:24059,35499:21914,35500:22570,35501:23014,35502:23436,35503:23448,35504:23515,35505:24178,35506:24185,35507:24739,35508:24863,35509:24931,35510:25022,35511:25563,35512:25954,35513:26577,35514:26707,35515:26874,35516:27454,35517:27475,35518:27735,35519:28450,35520:28567,35521:28485,35522:29872,35523:29976,35524:30435,35525:30475,35526:31487,35527:31649,35528:31777,35529:32233,35530:32566,35531:32752,35532:32925,35533:33382,35534:33694,35535:35251,35536:35532,35537:36011,35538:36996,35539:37969,35540:38291,35541:38289,35542:38306,35543:38501,35544:38867,35545:39208,35546:33304,35547:20024,35548:21547,35549:23736,35550:24012,35551:29609,35552:30284,35553:30524,35554:23721,35555:32747,35556:36107,35557:38593,35558:38929,35559:38996,35560:39e3,35561:20225,35562:20238,35563:21361,35564:21916,35565:22120,35566:22522,35567:22855,35568:23305,35569:23492,35570:23696,35571:24076,35572:24190,35573:24524,35574:25582,35575:26426,35576:26071,35577:26082,35578:26399,35579:26827,35580:26820,35648:27231,35649:24112,35650:27589,35651:27671,35652:27773,35653:30079,35654:31048,35655:23395,35656:31232,35657:32e3,35658:24509,35659:35215,35660:35352,35661:36020,35662:36215,35663:36556,35664:36637,35665:39138,35666:39438,35667:39740,35668:20096,35669:20605,35670:20736,35671:22931,35672:23452,35673:25135,35674:25216,35675:25836,35676:27450,35677:29344,35678:30097,35679:31047,35680:32681,35681:34811,35682:35516,35683:35696,35684:25516,35685:33738,35686:38816,35687:21513,35688:21507,35689:21931,35690:26708,35691:27224,35692:35440,35693:30759,35694:26485,35695:40653,35696:21364,35697:23458,35698:33050,35699:34384,35700:36870,35701:19992,35702:20037,35703:20167,35704:20241,35705:21450,35706:21560,35707:23470,35708:24339,35709:24613,35710:25937,35712:26429,35713:27714,35714:27762,35715:27875,35716:28792,35717:29699,35718:31350,35719:31406,35720:31496,35721:32026,35722:31998,35723:32102,35724:26087,35725:29275,35726:21435,35727:23621,35728:24040,35729:25298,35730:25312,35731:25369,35732:28192,35733:34394,35734:35377,35735:36317,35736:37624,35737:28417,35738:31142,35739:39770,35740:20136,35741:20139,35742:20140,35743:20379,35744:20384,35745:20689,35746:20807,35747:31478,35748:20849,35749:20982,35750:21332,35751:21281,35752:21375,35753:21483,35754:21932,35755:22659,35756:23777,35757:24375,35758:24394,35759:24623,35760:24656,35761:24685,35762:25375,35763:25945,35764:27211,35765:27841,35766:29378,35767:29421,35768:30703,35769:33016,35770:33029,35771:33288,35772:34126,35773:37111,35774:37857,35775:38911,35776:39255,35777:39514,35778:20208,35779:20957,35780:23597,35781:26241,35782:26989,35783:23616,35784:26354,35785:26997,35786:29577,35787:26704,35788:31873,35789:20677,35790:21220,35791:22343,35792:24062,35793:37670,35794:26020,35795:27427,35796:27453,35797:29748,35798:31105,35799:31165,35800:31563,35801:32202,35802:33465,35803:33740,35804:34943,35805:35167,35806:35641,35807:36817,35808:37329,35809:21535,35810:37504,35811:20061,35812:20534,35813:21477,35814:21306,35815:29399,35816:29590,35817:30697,35818:33510,35819:36527,35820:39366,35821:39368,35822:39378,35823:20855,35824:24858,35825:34398,35826:21936,35827:31354,35828:20598,35829:23507,35830:36935,35831:38533,35832:20018,35833:27355,35834:37351,35835:23633,35836:23624,35904:25496,35905:31391,35906:27795,35907:38772,35908:36705,35909:31402,35910:29066,35911:38536,35912:31874,35913:26647,35914:32368,35915:26705,35916:37740,35917:21234,35918:21531,35919:34219,35920:35347,35921:32676,35922:36557,35923:37089,35924:21350,35925:34952,35926:31041,35927:20418,35928:20670,35929:21009,35930:20804,35931:21843,35932:22317,35933:29674,35934:22411,35935:22865,35936:24418,35937:24452,35938:24693,35939:24950,35940:24935,35941:25001,35942:25522,35943:25658,35944:25964,35945:26223,35946:26690,35947:28179,35948:30054,35949:31293,35950:31995,35951:32076,35952:32153,35953:32331,35954:32619,35955:33550,35956:33610,35957:34509,35958:35336,35959:35427,35960:35686,35961:36605,35962:38938,35963:40335,35964:33464,35965:36814,35966:39912,35968:21127,35969:25119,35970:25731,35971:28608,35972:38553,35973:26689,35974:20625,35975:27424,35976:27770,35977:28500,35978:31348,35979:32080,35980:34880,35981:35363,35982:26376,35983:20214,35984:20537,35985:20518,35986:20581,35987:20860,35988:21048,35989:21091,35990:21927,35991:22287,35992:22533,35993:23244,35994:24314,35995:25010,35996:25080,35997:25331,35998:25458,35999:26908,36e3:27177,36001:29309,36002:29356,36003:29486,36004:30740,36005:30831,36006:32121,36007:30476,36008:32937,36009:35211,36010:35609,36011:36066,36012:36562,36013:36963,36014:37749,36015:38522,36016:38997,36017:39443,36018:40568,36019:20803,36020:21407,36021:21427,36022:24187,36023:24358,36024:28187,36025:28304,36026:29572,36027:29694,36028:32067,36029:33335,36030:35328,36031:35578,36032:38480,36033:20046,36034:20491,36035:21476,36036:21628,36037:22266,36038:22993,36039:23396,36040:24049,36041:24235,36042:24359,36043:25144,36044:25925,36045:26543,36046:28246,36047:29392,36048:31946,36049:34996,36050:32929,36051:32993,36052:33776,36053:34382,36054:35463,36055:36328,36056:37431,36057:38599,36058:39015,36059:40723,36060:20116,36061:20114,36062:20237,36063:21320,36064:21577,36065:21566,36066:23087,36067:24460,36068:24481,36069:24735,36070:26791,36071:27278,36072:29786,36073:30849,36074:35486,36075:35492,36076:35703,36077:37264,36078:20062,36079:39881,36080:20132,36081:20348,36082:20399,36083:20505,36084:20502,36085:20809,36086:20844,36087:21151,36088:21177,36089:21246,36090:21402,36091:21475,36092:21521,36160:21518,36161:21897,36162:22353,36163:22434,36164:22909,36165:23380,36166:23389,36167:23439,36168:24037,36169:24039,36170:24055,36171:24184,36172:24195,36173:24218,36174:24247,36175:24344,36176:24658,36177:24908,36178:25239,36179:25304,36180:25511,36181:25915,36182:26114,36183:26179,36184:26356,36185:26477,36186:26657,36187:26775,36188:27083,36189:27743,36190:27946,36191:28009,36192:28207,36193:28317,36194:30002,36195:30343,36196:30828,36197:31295,36198:31968,36199:32005,36200:32024,36201:32094,36202:32177,36203:32789,36204:32771,36205:32943,36206:32945,36207:33108,36208:33167,36209:33322,36210:33618,36211:34892,36212:34913,36213:35611,36214:36002,36215:36092,36216:37066,36217:37237,36218:37489,36219:30783,36220:37628,36221:38308,36222:38477,36224:38917,36225:39321,36226:39640,36227:40251,36228:21083,36229:21163,36230:21495,36231:21512,36232:22741,36233:25335,36234:28640,36235:35946,36236:36703,36237:40633,36238:20811,36239:21051,36240:21578,36241:22269,36242:31296,36243:37239,36244:40288,36245:40658,36246:29508,36247:28425,36248:33136,36249:29969,36250:24573,36251:24794,36252:39592,36253:29403,36254:36796,36255:27492,36256:38915,36257:20170,36258:22256,36259:22372,36260:22718,36261:23130,36262:24680,36263:25031,36264:26127,36265:26118,36266:26681,36267:26801,36268:28151,36269:30165,36270:32058,36271:33390,36272:39746,36273:20123,36274:20304,36275:21449,36276:21766,36277:23919,36278:24038,36279:24046,36280:26619,36281:27801,36282:29811,36283:30722,36284:35408,36285:37782,36286:35039,36287:22352,36288:24231,36289:25387,36290:20661,36291:20652,36292:20877,36293:26368,36294:21705,36295:22622,36296:22971,36297:23472,36298:24425,36299:25165,36300:25505,36301:26685,36302:27507,36303:28168,36304:28797,36305:37319,36306:29312,36307:30741,36308:30758,36309:31085,36310:25998,36311:32048,36312:33756,36313:35009,36314:36617,36315:38555,36316:21092,36317:22312,36318:26448,36319:32618,36320:36001,36321:20916,36322:22338,36323:38442,36324:22586,36325:27018,36326:32948,36327:21682,36328:23822,36329:22524,36330:30869,36331:40442,36332:20316,36333:21066,36334:21643,36335:25662,36336:26152,36337:26388,36338:26613,36339:31364,36340:31574,36341:32034,36342:37679,36343:26716,36344:39853,36345:31545,36346:21273,36347:20874,36348:21047,36416:23519,36417:25334,36418:25774,36419:25830,36420:26413,36421:27578,36422:34217,36423:38609,36424:30352,36425:39894,36426:25420,36427:37638,36428:39851,36429:30399,36430:26194,36431:19977,36432:20632,36433:21442,36434:23665,36435:24808,36436:25746,36437:25955,36438:26719,36439:29158,36440:29642,36441:29987,36442:31639,36443:32386,36444:34453,36445:35715,36446:36059,36447:37240,36448:39184,36449:26028,36450:26283,36451:27531,36452:20181,36453:20180,36454:20282,36455:20351,36456:21050,36457:21496,36458:21490,36459:21987,36460:22235,36461:22763,36462:22987,36463:22985,36464:23039,36465:23376,36466:23629,36467:24066,36468:24107,36469:24535,36470:24605,36471:25351,36472:25903,36473:23388,36474:26031,36475:26045,36476:26088,36477:26525,36478:27490,36480:27515,36481:27663,36482:29509,36483:31049,36484:31169,36485:31992,36486:32025,36487:32043,36488:32930,36489:33026,36490:33267,36491:35222,36492:35422,36493:35433,36494:35430,36495:35468,36496:35566,36497:36039,36498:36060,36499:38604,36500:39164,36501:27503,36502:20107,36503:20284,36504:20365,36505:20816,36506:23383,36507:23546,36508:24904,36509:25345,36510:26178,36511:27425,36512:28363,36513:27835,36514:29246,36515:29885,36516:30164,36517:30913,36518:31034,36519:32780,36520:32819,36521:33258,36522:33940,36523:36766,36524:27728,36525:40575,36526:24335,36527:35672,36528:40235,36529:31482,36530:36600,36531:23437,36532:38635,36533:19971,36534:21489,36535:22519,36536:22833,36537:23241,36538:23460,36539:24713,36540:28287,36541:28422,36542:30142,36543:36074,36544:23455,36545:34048,36546:31712,36547:20594,36548:26612,36549:33437,36550:23649,36551:34122,36552:32286,36553:33294,36554:20889,36555:23556,36556:25448,36557:36198,36558:26012,36559:29038,36560:31038,36561:32023,36562:32773,36563:35613,36564:36554,36565:36974,36566:34503,36567:37034,36568:20511,36569:21242,36570:23610,36571:26451,36572:28796,36573:29237,36574:37196,36575:37320,36576:37675,36577:33509,36578:23490,36579:24369,36580:24825,36581:20027,36582:21462,36583:23432,36584:25163,36585:26417,36586:27530,36587:29417,36588:29664,36589:31278,36590:33131,36591:36259,36592:37202,36593:39318,36594:20754,36595:21463,36596:21610,36597:23551,36598:25480,36599:27193,36600:32172,36601:38656,36602:22234,36603:21454,36604:21608,36672:23447,36673:23601,36674:24030,36675:20462,36676:24833,36677:25342,36678:27954,36679:31168,36680:31179,36681:32066,36682:32333,36683:32722,36684:33261,36685:33311,36686:33936,36687:34886,36688:35186,36689:35728,36690:36468,36691:36655,36692:36913,36693:37195,36694:37228,36695:38598,36696:37276,36697:20160,36698:20303,36699:20805,36700:21313,36701:24467,36702:25102,36703:26580,36704:27713,36705:28171,36706:29539,36707:32294,36708:37325,36709:37507,36710:21460,36711:22809,36712:23487,36713:28113,36714:31069,36715:32302,36716:31899,36717:22654,36718:29087,36719:20986,36720:34899,36721:36848,36722:20426,36723:23803,36724:26149,36725:30636,36726:31459,36727:33308,36728:39423,36729:20934,36730:24490,36731:26092,36732:26991,36733:27529,36734:28147,36736:28310,36737:28516,36738:30462,36739:32020,36740:24033,36741:36981,36742:37255,36743:38918,36744:20966,36745:21021,36746:25152,36747:26257,36748:26329,36749:28186,36750:24246,36751:32210,36752:32626,36753:26360,36754:34223,36755:34295,36756:35576,36757:21161,36758:21465,36759:22899,36760:24207,36761:24464,36762:24661,36763:37604,36764:38500,36765:20663,36766:20767,36767:21213,36768:21280,36769:21319,36770:21484,36771:21736,36772:21830,36773:21809,36774:22039,36775:22888,36776:22974,36777:23100,36778:23477,36779:23558,36780:23567,36781:23569,36782:23578,36783:24196,36784:24202,36785:24288,36786:24432,36787:25215,36788:25220,36789:25307,36790:25484,36791:25463,36792:26119,36793:26124,36794:26157,36795:26230,36796:26494,36797:26786,36798:27167,36799:27189,36800:27836,36801:28040,36802:28169,36803:28248,36804:28988,36805:28966,36806:29031,36807:30151,36808:30465,36809:30813,36810:30977,36811:31077,36812:31216,36813:31456,36814:31505,36815:31911,36816:32057,36817:32918,36818:33750,36819:33931,36820:34121,36821:34909,36822:35059,36823:35359,36824:35388,36825:35412,36826:35443,36827:35937,36828:36062,36829:37284,36830:37478,36831:37758,36832:37912,36833:38556,36834:38808,36835:19978,36836:19976,36837:19998,36838:20055,36839:20887,36840:21104,36841:22478,36842:22580,36843:22732,36844:23330,36845:24120,36846:24773,36847:25854,36848:26465,36849:26454,36850:27972,36851:29366,36852:30067,36853:31331,36854:33976,36855:35698,36856:37304,36857:37664,36858:22065,36859:22516,36860:39166,36928:25325,36929:26893,36930:27542,36931:29165,36932:32340,36933:32887,36934:33394,36935:35302,36936:39135,36937:34645,36938:36785,36939:23611,36940:20280,36941:20449,36942:20405,36943:21767,36944:23072,36945:23517,36946:23529,36947:24515,36948:24910,36949:25391,36950:26032,36951:26187,36952:26862,36953:27035,36954:28024,36955:28145,36956:30003,36957:30137,36958:30495,36959:31070,36960:31206,36961:32051,36962:33251,36963:33455,36964:34218,36965:35242,36966:35386,36967:36523,36968:36763,36969:36914,36970:37341,36971:38663,36972:20154,36973:20161,36974:20995,36975:22645,36976:22764,36977:23563,36978:29978,36979:23613,36980:33102,36981:35338,36982:36805,36983:38499,36984:38765,36985:31525,36986:35535,36987:38920,36988:37218,36989:22259,36990:21416,36992:36887,36993:21561,36994:22402,36995:24101,36996:25512,36997:27700,36998:28810,36999:30561,37e3:31883,37001:32736,37002:34928,37003:36930,37004:37204,37005:37648,37006:37656,37007:38543,37008:29790,37009:39620,37010:23815,37011:23913,37012:25968,37013:26530,37014:36264,37015:38619,37016:25454,37017:26441,37018:26905,37019:33733,37020:38935,37021:38592,37022:35070,37023:28548,37024:25722,37025:23544,37026:19990,37027:28716,37028:30045,37029:26159,37030:20932,37031:21046,37032:21218,37033:22995,37034:24449,37035:24615,37036:25104,37037:25919,37038:25972,37039:26143,37040:26228,37041:26866,37042:26646,37043:27491,37044:28165,37045:29298,37046:29983,37047:30427,37048:31934,37049:32854,37050:22768,37051:35069,37052:35199,37053:35488,37054:35475,37055:35531,37056:36893,37057:37266,37058:38738,37059:38745,37060:25993,37061:31246,37062:33030,37063:38587,37064:24109,37065:24796,37066:25114,37067:26021,37068:26132,37069:26512,37070:30707,37071:31309,37072:31821,37073:32318,37074:33034,37075:36012,37076:36196,37077:36321,37078:36447,37079:30889,37080:20999,37081:25305,37082:25509,37083:25666,37084:25240,37085:35373,37086:31363,37087:31680,37088:35500,37089:38634,37090:32118,37091:33292,37092:34633,37093:20185,37094:20808,37095:21315,37096:21344,37097:23459,37098:23554,37099:23574,37100:24029,37101:25126,37102:25159,37103:25776,37104:26643,37105:26676,37106:27849,37107:27973,37108:27927,37109:26579,37110:28508,37111:29006,37112:29053,37113:26059,37114:31359,37115:31661,37116:32218,37184:32330,37185:32680,37186:33146,37187:33307,37188:33337,37189:34214,37190:35438,37191:36046,37192:36341,37193:36984,37194:36983,37195:37549,37196:37521,37197:38275,37198:39854,37199:21069,37200:21892,37201:28472,37202:28982,37203:20840,37204:31109,37205:32341,37206:33203,37207:31950,37208:22092,37209:22609,37210:23720,37211:25514,37212:26366,37213:26365,37214:26970,37215:29401,37216:30095,37217:30094,37218:30990,37219:31062,37220:31199,37221:31895,37222:32032,37223:32068,37224:34311,37225:35380,37226:38459,37227:36961,37228:40736,37229:20711,37230:21109,37231:21452,37232:21474,37233:20489,37234:21930,37235:22766,37236:22863,37237:29245,37238:23435,37239:23652,37240:21277,37241:24803,37242:24819,37243:25436,37244:25475,37245:25407,37246:25531,37248:25805,37249:26089,37250:26361,37251:24035,37252:27085,37253:27133,37254:28437,37255:29157,37256:20105,37257:30185,37258:30456,37259:31379,37260:31967,37261:32207,37262:32156,37263:32865,37264:33609,37265:33624,37266:33900,37267:33980,37268:34299,37269:35013,37270:36208,37271:36865,37272:36973,37273:37783,37274:38684,37275:39442,37276:20687,37277:22679,37278:24974,37279:33235,37280:34101,37281:36104,37282:36896,37283:20419,37284:20596,37285:21063,37286:21363,37287:24687,37288:25417,37289:26463,37290:28204,37291:36275,37292:36895,37293:20439,37294:23646,37295:36042,37296:26063,37297:32154,37298:21330,37299:34966,37300:20854,37301:25539,37302:23384,37303:23403,37304:23562,37305:25613,37306:26449,37307:36956,37308:20182,37309:22810,37310:22826,37311:27760,37312:35409,37313:21822,37314:22549,37315:22949,37316:24816,37317:25171,37318:26561,37319:33333,37320:26965,37321:38464,37322:39364,37323:39464,37324:20307,37325:22534,37326:23550,37327:32784,37328:23729,37329:24111,37330:24453,37331:24608,37332:24907,37333:25140,37334:26367,37335:27888,37336:28382,37337:32974,37338:33151,37339:33492,37340:34955,37341:36024,37342:36864,37343:36910,37344:38538,37345:40667,37346:39899,37347:20195,37348:21488,37349:22823,37350:31532,37351:37261,37352:38988,37353:40441,37354:28381,37355:28711,37356:21331,37357:21828,37358:23429,37359:25176,37360:25246,37361:25299,37362:27810,37363:28655,37364:29730,37365:35351,37366:37944,37367:28609,37368:35582,37369:33592,37370:20967,37371:34552,37372:21482,37440:21481,37441:20294,37442:36948,37443:36784,37444:22890,37445:33073,37446:24061,37447:31466,37448:36799,37449:26842,37450:35895,37451:29432,37452:40008,37453:27197,37454:35504,37455:20025,37456:21336,37457:22022,37458:22374,37459:25285,37460:25506,37461:26086,37462:27470,37463:28129,37464:28251,37465:28845,37466:30701,37467:31471,37468:31658,37469:32187,37470:32829,37471:32966,37472:34507,37473:35477,37474:37723,37475:22243,37476:22727,37477:24382,37478:26029,37479:26262,37480:27264,37481:27573,37482:30007,37483:35527,37484:20516,37485:30693,37486:22320,37487:24347,37488:24677,37489:26234,37490:27744,37491:30196,37492:31258,37493:32622,37494:33268,37495:34584,37496:36933,37497:39347,37498:31689,37499:30044,37500:31481,37501:31569,37502:33988,37504:36880,37505:31209,37506:31378,37507:33590,37508:23265,37509:30528,37510:20013,37511:20210,37512:23449,37513:24544,37514:25277,37515:26172,37516:26609,37517:27880,37518:34411,37519:34935,37520:35387,37521:37198,37522:37619,37523:39376,37524:27159,37525:28710,37526:29482,37527:33511,37528:33879,37529:36015,37530:19969,37531:20806,37532:20939,37533:21899,37534:23541,37535:24086,37536:24115,37537:24193,37538:24340,37539:24373,37540:24427,37541:24500,37542:25074,37543:25361,37544:26274,37545:26397,37546:28526,37547:29266,37548:30010,37549:30522,37550:32884,37551:33081,37552:33144,37553:34678,37554:35519,37555:35548,37556:36229,37557:36339,37558:37530,37559:38263,37560:38914,37561:40165,37562:21189,37563:25431,37564:30452,37565:26389,37566:27784,37567:29645,37568:36035,37569:37806,37570:38515,37571:27941,37572:22684,37573:26894,37574:27084,37575:36861,37576:37786,37577:30171,37578:36890,37579:22618,37580:26626,37581:25524,37582:27131,37583:20291,37584:28460,37585:26584,37586:36795,37587:34086,37588:32180,37589:37716,37590:26943,37591:28528,37592:22378,37593:22775,37594:23340,37595:32044,37596:29226,37597:21514,37598:37347,37599:40372,37600:20141,37601:20302,37602:20572,37603:20597,37604:21059,37605:35998,37606:21576,37607:22564,37608:23450,37609:24093,37610:24213,37611:24237,37612:24311,37613:24351,37614:24716,37615:25269,37616:25402,37617:25552,37618:26799,37619:27712,37620:30855,37621:31118,37622:31243,37623:32224,37624:33351,37625:35330,37626:35558,37627:36420,37628:36883,37696:37048,37697:37165,37698:37336,37699:40718,37700:27877,37701:25688,37702:25826,37703:25973,37704:28404,37705:30340,37706:31515,37707:36969,37708:37841,37709:28346,37710:21746,37711:24505,37712:25764,37713:36685,37714:36845,37715:37444,37716:20856,37717:22635,37718:22825,37719:23637,37720:24215,37721:28155,37722:32399,37723:29980,37724:36028,37725:36578,37726:39003,37727:28857,37728:20253,37729:27583,37730:28593,37731:3e4,37732:38651,37733:20814,37734:21520,37735:22581,37736:22615,37737:22956,37738:23648,37739:24466,37740:26007,37741:26460,37742:28193,37743:30331,37744:33759,37745:36077,37746:36884,37747:37117,37748:37709,37749:30757,37750:30778,37751:21162,37752:24230,37753:22303,37754:22900,37755:24594,37756:20498,37757:20826,37758:20908,37760:20941,37761:20992,37762:21776,37763:22612,37764:22616,37765:22871,37766:23445,37767:23798,37768:23947,37769:24764,37770:25237,37771:25645,37772:26481,37773:26691,37774:26812,37775:26847,37776:30423,37777:28120,37778:28271,37779:28059,37780:28783,37781:29128,37782:24403,37783:30168,37784:31095,37785:31561,37786:31572,37787:31570,37788:31958,37789:32113,37790:21040,37791:33891,37792:34153,37793:34276,37794:35342,37795:35588,37796:35910,37797:36367,37798:36867,37799:36879,37800:37913,37801:38518,37802:38957,37803:39472,37804:38360,37805:20685,37806:21205,37807:21516,37808:22530,37809:23566,37810:24999,37811:25758,37812:27934,37813:30643,37814:31461,37815:33012,37816:33796,37817:36947,37818:37509,37819:23776,37820:40199,37821:21311,37822:24471,37823:24499,37824:28060,37825:29305,37826:30563,37827:31167,37828:31716,37829:27602,37830:29420,37831:35501,37832:26627,37833:27233,37834:20984,37835:31361,37836:26932,37837:23626,37838:40182,37839:33515,37840:23493,37841:37193,37842:28702,37843:22136,37844:23663,37845:24775,37846:25958,37847:27788,37848:35930,37849:36929,37850:38931,37851:21585,37852:26311,37853:37389,37854:22856,37855:37027,37856:20869,37857:20045,37858:20970,37859:34201,37860:35598,37861:28760,37862:25466,37863:37707,37864:26978,37865:39348,37866:32260,37867:30071,37868:21335,37869:26976,37870:36575,37871:38627,37872:27741,37873:20108,37874:23612,37875:24336,37876:36841,37877:21250,37878:36049,37879:32905,37880:34425,37881:24319,37882:26085,37883:20083,37884:20837,37952:22914,37953:23615,37954:38894,37955:20219,37956:22922,37957:24525,37958:35469,37959:28641,37960:31152,37961:31074,37962:23527,37963:33905,37964:29483,37965:29105,37966:24180,37967:24565,37968:25467,37969:25754,37970:29123,37971:31896,37972:20035,37973:24316,37974:20043,37975:22492,37976:22178,37977:24745,37978:28611,37979:32013,37980:33021,37981:33075,37982:33215,37983:36786,37984:35223,37985:34468,37986:24052,37987:25226,37988:25773,37989:35207,37990:26487,37991:27874,37992:27966,37993:29750,37994:30772,37995:23110,37996:32629,37997:33453,37998:39340,37999:20467,38e3:24259,38001:25309,38002:25490,38003:25943,38004:26479,38005:30403,38006:29260,38007:32972,38008:32954,38009:36649,38010:37197,38011:20493,38012:22521,38013:23186,38014:26757,38016:26995,38017:29028,38018:29437,38019:36023,38020:22770,38021:36064,38022:38506,38023:36889,38024:34687,38025:31204,38026:30695,38027:33833,38028:20271,38029:21093,38030:21338,38031:25293,38032:26575,38033:27850,38034:30333,38035:31636,38036:31893,38037:33334,38038:34180,38039:36843,38040:26333,38041:28448,38042:29190,38043:32283,38044:33707,38045:39361,38046:40614,38047:20989,38048:31665,38049:30834,38050:31672,38051:32903,38052:31560,38053:27368,38054:24161,38055:32908,38056:30033,38057:30048,38058:20843,38059:37474,38060:28300,38061:30330,38062:37271,38063:39658,38064:20240,38065:32624,38066:25244,38067:31567,38068:38309,38069:40169,38070:22138,38071:22617,38072:34532,38073:38588,38074:20276,38075:21028,38076:21322,38077:21453,38078:21467,38079:24070,38080:25644,38081:26001,38082:26495,38083:27710,38084:27726,38085:29256,38086:29359,38087:29677,38088:30036,38089:32321,38090:33324,38091:34281,38092:36009,38093:31684,38094:37318,38095:29033,38096:38930,38097:39151,38098:25405,38099:26217,38100:30058,38101:30436,38102:30928,38103:34115,38104:34542,38105:21290,38106:21329,38107:21542,38108:22915,38109:24199,38110:24444,38111:24754,38112:25161,38113:25209,38114:25259,38115:26e3,38116:27604,38117:27852,38118:30130,38119:30382,38120:30865,38121:31192,38122:32203,38123:32631,38124:32933,38125:34987,38126:35513,38127:36027,38128:36991,38129:38750,38130:39131,38131:27147,38132:31800,38133:20633,38134:23614,38135:24494,38136:26503,38137:27608,38138:29749,38139:30473,38140:32654,38208:40763,38209:26570,38210:31255,38211:21305,38212:30091,38213:39661,38214:24422,38215:33181,38216:33777,38217:32920,38218:24380,38219:24517,38220:30050,38221:31558,38222:36924,38223:26727,38224:23019,38225:23195,38226:32016,38227:30334,38228:35628,38229:20469,38230:24426,38231:27161,38232:27703,38233:28418,38234:29922,38235:31080,38236:34920,38237:35413,38238:35961,38239:24287,38240:25551,38241:30149,38242:31186,38243:33495,38244:37672,38245:37618,38246:33948,38247:34541,38248:39981,38249:21697,38250:24428,38251:25996,38252:27996,38253:28693,38254:36007,38255:36051,38256:38971,38257:25935,38258:29942,38259:19981,38260:20184,38261:22496,38262:22827,38263:23142,38264:23500,38265:20904,38266:24067,38267:24220,38268:24598,38269:25206,38270:25975,38272:26023,38273:26222,38274:28014,38275:29238,38276:31526,38277:33104,38278:33178,38279:33433,38280:35676,38281:36e3,38282:36070,38283:36212,38284:38428,38285:38468,38286:20398,38287:25771,38288:27494,38289:33310,38290:33889,38291:34154,38292:37096,38293:23553,38294:26963,38295:39080,38296:33914,38297:34135,38298:20239,38299:21103,38300:24489,38301:24133,38302:26381,38303:31119,38304:33145,38305:35079,38306:35206,38307:28149,38308:24343,38309:25173,38310:27832,38311:20175,38312:29289,38313:39826,38314:20998,38315:21563,38316:22132,38317:22707,38318:24996,38319:25198,38320:28954,38321:22894,38322:31881,38323:31966,38324:32027,38325:38640,38326:25991,38327:32862,38328:19993,38329:20341,38330:20853,38331:22592,38332:24163,38333:24179,38334:24330,38335:26564,38336:20006,38337:34109,38338:38281,38339:38491,38340:31859,38341:38913,38342:20731,38343:22721,38344:30294,38345:30887,38346:21029,38347:30629,38348:34065,38349:31622,38350:20559,38351:22793,38352:29255,38353:31687,38354:32232,38355:36794,38356:36820,38357:36941,38358:20415,38359:21193,38360:23081,38361:24321,38362:38829,38363:20445,38364:33303,38365:37610,38366:22275,38367:25429,38368:27497,38369:29995,38370:35036,38371:36628,38372:31298,38373:21215,38374:22675,38375:24917,38376:25098,38377:26286,38378:27597,38379:31807,38380:33769,38381:20515,38382:20472,38383:21253,38384:21574,38385:22577,38386:22857,38387:23453,38388:23792,38389:23791,38390:23849,38391:24214,38392:25265,38393:25447,38394:25918,38395:26041,38396:26379,38464:27861,38465:27873,38466:28921,38467:30770,38468:32299,38469:32990,38470:33459,38471:33804,38472:34028,38473:34562,38474:35090,38475:35370,38476:35914,38477:37030,38478:37586,38479:39165,38480:40179,38481:40300,38482:20047,38483:20129,38484:20621,38485:21078,38486:22346,38487:22952,38488:24125,38489:24536,38490:24537,38491:25151,38492:26292,38493:26395,38494:26576,38495:26834,38496:20882,38497:32033,38498:32938,38499:33192,38500:35584,38501:35980,38502:36031,38503:37502,38504:38450,38505:21536,38506:38956,38507:21271,38508:20693,38509:21340,38510:22696,38511:25778,38512:26420,38513:29287,38514:30566,38515:31302,38516:37350,38517:21187,38518:27809,38519:27526,38520:22528,38521:24140,38522:22868,38523:26412,38524:32763,38525:20961,38526:30406,38528:25705,38529:30952,38530:39764,38531:40635,38532:22475,38533:22969,38534:26151,38535:26522,38536:27598,38537:21737,38538:27097,38539:24149,38540:33180,38541:26517,38542:39850,38543:26622,38544:40018,38545:26717,38546:20134,38547:20451,38548:21448,38549:25273,38550:26411,38551:27819,38552:36804,38553:20397,38554:32365,38555:40639,38556:19975,38557:24930,38558:28288,38559:28459,38560:34067,38561:21619,38562:26410,38563:39749,38564:24051,38565:31637,38566:23724,38567:23494,38568:34588,38569:28234,38570:34001,38571:31252,38572:33032,38573:22937,38574:31885,38575:27665,38576:30496,38577:21209,38578:22818,38579:28961,38580:29279,38581:30683,38582:38695,38583:40289,38584:26891,38585:23167,38586:23064,38587:20901,38588:21517,38589:21629,38590:26126,38591:30431,38592:36855,38593:37528,38594:40180,38595:23018,38596:29277,38597:28357,38598:20813,38599:26825,38600:32191,38601:32236,38602:38754,38603:40634,38604:25720,38605:27169,38606:33538,38607:22916,38608:23391,38609:27611,38610:29467,38611:30450,38612:32178,38613:32791,38614:33945,38615:20786,38616:26408,38617:40665,38618:30446,38619:26466,38620:21247,38621:39173,38622:23588,38623:25147,38624:31870,38625:36016,38626:21839,38627:24758,38628:32011,38629:38272,38630:21249,38631:20063,38632:20918,38633:22812,38634:29242,38635:32822,38636:37326,38637:24357,38638:30690,38639:21380,38640:24441,38641:32004,38642:34220,38643:35379,38644:36493,38645:38742,38646:26611,38647:34222,38648:37971,38649:24841,38650:24840,38651:27833,38652:30290,38720:35565,38721:36664,38722:21807,38723:20305,38724:20778,38725:21191,38726:21451,38727:23461,38728:24189,38729:24736,38730:24962,38731:25558,38732:26377,38733:26586,38734:28263,38735:28044,38736:29494,38737:29495,38738:30001,38739:31056,38740:35029,38741:35480,38742:36938,38743:37009,38744:37109,38745:38596,38746:34701,38747:22805,38748:20104,38749:20313,38750:19982,38751:35465,38752:36671,38753:38928,38754:20653,38755:24188,38756:22934,38757:23481,38758:24248,38759:25562,38760:25594,38761:25793,38762:26332,38763:26954,38764:27096,38765:27915,38766:28342,38767:29076,38768:29992,38769:31407,38770:32650,38771:32768,38772:33865,38773:33993,38774:35201,38775:35617,38776:36362,38777:36965,38778:38525,38779:39178,38780:24958,38781:25233,38782:27442,38784:27779,38785:28020,38786:32716,38787:32764,38788:28096,38789:32645,38790:34746,38791:35064,38792:26469,38793:33713,38794:38972,38795:38647,38796:27931,38797:32097,38798:33853,38799:37226,38800:20081,38801:21365,38802:23888,38803:27396,38804:28651,38805:34253,38806:34349,38807:35239,38808:21033,38809:21519,38810:23653,38811:26446,38812:26792,38813:29702,38814:29827,38815:30178,38816:35023,38817:35041,38818:37324,38819:38626,38820:38520,38821:24459,38822:29575,38823:31435,38824:33870,38825:25504,38826:30053,38827:21129,38828:27969,38829:28316,38830:29705,38831:30041,38832:30827,38833:31890,38834:38534,38835:31452,38836:40845,38837:20406,38838:24942,38839:26053,38840:34396,38841:20102,38842:20142,38843:20698,38844:20001,38845:20940,38846:23534,38847:26009,38848:26753,38849:28092,38850:29471,38851:30274,38852:30637,38853:31260,38854:31975,38855:33391,38856:35538,38857:36988,38858:37327,38859:38517,38860:38936,38861:21147,38862:32209,38863:20523,38864:21400,38865:26519,38866:28107,38867:29136,38868:29747,38869:33256,38870:36650,38871:38563,38872:40023,38873:40607,38874:29792,38875:22593,38876:28057,38877:32047,38878:39006,38879:20196,38880:20278,38881:20363,38882:20919,38883:21169,38884:23994,38885:24604,38886:29618,38887:31036,38888:33491,38889:37428,38890:38583,38891:38646,38892:38666,38893:40599,38894:40802,38895:26278,38896:27508,38897:21015,38898:21155,38899:28872,38900:35010,38901:24265,38902:24651,38903:24976,38904:28451,38905:29001,38906:31806,38907:32244,38908:32879,38976:34030,38977:36899,38978:37676,38979:21570,38980:39791,38981:27347,38982:28809,38983:36034,38984:36335,38985:38706,38986:21172,38987:23105,38988:24266,38989:24324,38990:26391,38991:27004,38992:27028,38993:28010,38994:28431,38995:29282,38996:29436,38997:31725,38998:32769,38999:32894,39e3:34635,39001:37070,39002:20845,39003:40595,39004:31108,39005:32907,39006:37682,39007:35542,39008:20525,39009:21644,39010:35441,39011:27498,39012:36036,39013:33031,39014:24785,39015:26528,39016:40434,39017:20121,39018:20120,39019:39952,39020:35435,39021:34241,39022:34152,39023:26880,39024:28286,39025:30871,39026:33109,39071:24332,39072:19984,39073:19989,39074:20010,39075:20017,39076:20022,39077:20028,39078:20031,39079:20034,39080:20054,39081:20056,39082:20098,39083:20101,39084:35947,39085:20106,39086:33298,39087:24333,39088:20110,39089:20126,39090:20127,39091:20128,39092:20130,39093:20144,39094:20147,39095:20150,39096:20174,39097:20173,39098:20164,39099:20166,39100:20162,39101:20183,39102:20190,39103:20205,39104:20191,39105:20215,39106:20233,39107:20314,39108:20272,39109:20315,39110:20317,39111:20311,39112:20295,39113:20342,39114:20360,39115:20367,39116:20376,39117:20347,39118:20329,39119:20336,39120:20369,39121:20335,39122:20358,39123:20374,39124:20760,39125:20436,39126:20447,39127:20430,39128:20440,39129:20443,39130:20433,39131:20442,39132:20432,39133:20452,39134:20453,39135:20506,39136:20520,39137:20500,39138:20522,39139:20517,39140:20485,39141:20252,39142:20470,39143:20513,39144:20521,39145:20524,39146:20478,39147:20463,39148:20497,39149:20486,39150:20547,39151:20551,39152:26371,39153:20565,39154:20560,39155:20552,39156:20570,39157:20566,39158:20588,39159:20600,39160:20608,39161:20634,39162:20613,39163:20660,39164:20658,39232:20681,39233:20682,39234:20659,39235:20674,39236:20694,39237:20702,39238:20709,39239:20717,39240:20707,39241:20718,39242:20729,39243:20725,39244:20745,39245:20737,39246:20738,39247:20758,39248:20757,39249:20756,39250:20762,39251:20769,39252:20794,39253:20791,39254:20796,39255:20795,39256:20799,39257:20800,39258:20818,39259:20812,39260:20820,39261:20834,39262:31480,39263:20841,39264:20842,39265:20846,39266:20864,39267:20866,39268:22232,39269:20876,39270:20873,39271:20879,39272:20881,39273:20883,39274:20885,39275:20886,39276:20900,39277:20902,39278:20898,39279:20905,39280:20906,39281:20907,39282:20915,39283:20913,39284:20914,39285:20912,39286:20917,39287:20925,39288:20933,39289:20937,39290:20955,39291:20960,39292:34389,39293:20969,39294:20973,39296:20976,39297:20981,39298:20990,39299:20996,39300:21003,39301:21012,39302:21006,39303:21031,39304:21034,39305:21038,39306:21043,39307:21049,39308:21071,39309:21060,39310:21067,39311:21068,39312:21086,39313:21076,39314:21098,39315:21108,39316:21097,39317:21107,39318:21119,39319:21117,39320:21133,39321:21140,39322:21138,39323:21105,39324:21128,39325:21137,39326:36776,39327:36775,39328:21164,39329:21165,39330:21180,39331:21173,39332:21185,39333:21197,39334:21207,39335:21214,39336:21219,39337:21222,39338:39149,39339:21216,39340:21235,39341:21237,39342:21240,39343:21241,39344:21254,39345:21256,39346:30008,39347:21261,39348:21264,39349:21263,39350:21269,39351:21274,39352:21283,39353:21295,39354:21297,39355:21299,39356:21304,39357:21312,39358:21318,39359:21317,39360:19991,39361:21321,39362:21325,39363:20950,39364:21342,39365:21353,39366:21358,39367:22808,39368:21371,39369:21367,39370:21378,39371:21398,39372:21408,39373:21414,39374:21413,39375:21422,39376:21424,39377:21430,39378:21443,39379:31762,39380:38617,39381:21471,39382:26364,39383:29166,39384:21486,39385:21480,39386:21485,39387:21498,39388:21505,39389:21565,39390:21568,39391:21548,39392:21549,39393:21564,39394:21550,39395:21558,39396:21545,39397:21533,39398:21582,39399:21647,39400:21621,39401:21646,39402:21599,39403:21617,39404:21623,39405:21616,39406:21650,39407:21627,39408:21632,39409:21622,39410:21636,39411:21648,39412:21638,39413:21703,39414:21666,39415:21688,39416:21669,39417:21676,39418:21700,39419:21704,39420:21672,39488:21675,39489:21698,39490:21668,39491:21694,39492:21692,39493:21720,39494:21733,39495:21734,39496:21775,39497:21780,39498:21757,39499:21742,39500:21741,39501:21754,39502:21730,39503:21817,39504:21824,39505:21859,39506:21836,39507:21806,39508:21852,39509:21829,39510:21846,39511:21847,39512:21816,39513:21811,39514:21853,39515:21913,39516:21888,39517:21679,39518:21898,39519:21919,39520:21883,39521:21886,39522:21912,39523:21918,39524:21934,39525:21884,39526:21891,39527:21929,39528:21895,39529:21928,39530:21978,39531:21957,39532:21983,39533:21956,39534:21980,39535:21988,39536:21972,39537:22036,39538:22007,39539:22038,39540:22014,39541:22013,39542:22043,39543:22009,39544:22094,39545:22096,39546:29151,39547:22068,39548:22070,39549:22066,39550:22072,39552:22123,39553:22116,39554:22063,39555:22124,39556:22122,39557:22150,39558:22144,39559:22154,39560:22176,39561:22164,39562:22159,39563:22181,39564:22190,39565:22198,39566:22196,39567:22210,39568:22204,39569:22209,39570:22211,39571:22208,39572:22216,39573:22222,39574:22225,39575:22227,39576:22231,39577:22254,39578:22265,39579:22272,39580:22271,39581:22276,39582:22281,39583:22280,39584:22283,39585:22285,39586:22291,39587:22296,39588:22294,39589:21959,39590:22300,39591:22310,39592:22327,39593:22328,39594:22350,39595:22331,39596:22336,39597:22351,39598:22377,39599:22464,39600:22408,39601:22369,39602:22399,39603:22409,39604:22419,39605:22432,39606:22451,39607:22436,39608:22442,39609:22448,39610:22467,39611:22470,39612:22484,39613:22482,39614:22483,39615:22538,39616:22486,39617:22499,39618:22539,39619:22553,39620:22557,39621:22642,39622:22561,39623:22626,39624:22603,39625:22640,39626:27584,39627:22610,39628:22589,39629:22649,39630:22661,39631:22713,39632:22687,39633:22699,39634:22714,39635:22750,39636:22715,39637:22712,39638:22702,39639:22725,39640:22739,39641:22737,39642:22743,39643:22745,39644:22744,39645:22757,39646:22748,39647:22756,39648:22751,39649:22767,39650:22778,39651:22777,39652:22779,39653:22780,39654:22781,39655:22786,39656:22794,39657:22800,39658:22811,39659:26790,39660:22821,39661:22828,39662:22829,39663:22834,39664:22840,39665:22846,39666:31442,39667:22869,39668:22864,39669:22862,39670:22874,39671:22872,39672:22882,39673:22880,39674:22887,39675:22892,39676:22889,39744:22904,39745:22913,39746:22941,39747:20318,39748:20395,39749:22947,39750:22962,39751:22982,39752:23016,39753:23004,39754:22925,39755:23001,39756:23002,39757:23077,39758:23071,39759:23057,39760:23068,39761:23049,39762:23066,39763:23104,39764:23148,39765:23113,39766:23093,39767:23094,39768:23138,39769:23146,39770:23194,39771:23228,39772:23230,39773:23243,39774:23234,39775:23229,39776:23267,39777:23255,39778:23270,39779:23273,39780:23254,39781:23290,39782:23291,39783:23308,39784:23307,39785:23318,39786:23346,39787:23248,39788:23338,39789:23350,39790:23358,39791:23363,39792:23365,39793:23360,39794:23377,39795:23381,39796:23386,39797:23387,39798:23397,39799:23401,39800:23408,39801:23411,39802:23413,39803:23416,39804:25992,39805:23418,39806:23424,39808:23427,39809:23462,39810:23480,39811:23491,39812:23495,39813:23497,39814:23508,39815:23504,39816:23524,39817:23526,39818:23522,39819:23518,39820:23525,39821:23531,39822:23536,39823:23542,39824:23539,39825:23557,39826:23559,39827:23560,39828:23565,39829:23571,39830:23584,39831:23586,39832:23592,39833:23608,39834:23609,39835:23617,39836:23622,39837:23630,39838:23635,39839:23632,39840:23631,39841:23409,39842:23660,39843:23662,39844:20066,39845:23670,39846:23673,39847:23692,39848:23697,39849:23700,39850:22939,39851:23723,39852:23739,39853:23734,39854:23740,39855:23735,39856:23749,39857:23742,39858:23751,39859:23769,39860:23785,39861:23805,39862:23802,39863:23789,39864:23948,39865:23786,39866:23819,39867:23829,39868:23831,39869:23900,39870:23839,39871:23835,39872:23825,39873:23828,39874:23842,39875:23834,39876:23833,39877:23832,39878:23884,39879:23890,39880:23886,39881:23883,39882:23916,39883:23923,39884:23926,39885:23943,39886:23940,39887:23938,39888:23970,39889:23965,39890:23980,39891:23982,39892:23997,39893:23952,39894:23991,39895:23996,39896:24009,39897:24013,39898:24019,39899:24018,39900:24022,39901:24027,39902:24043,39903:24050,39904:24053,39905:24075,39906:24090,39907:24089,39908:24081,39909:24091,39910:24118,39911:24119,39912:24132,39913:24131,39914:24128,39915:24142,39916:24151,39917:24148,39918:24159,39919:24162,39920:24164,39921:24135,39922:24181,39923:24182,39924:24186,39925:40636,39926:24191,39927:24224,39928:24257,39929:24258,39930:24264,39931:24272,39932:24271,4e4:24278,40001:24291,40002:24285,40003:24282,40004:24283,40005:24290,40006:24289,40007:24296,40008:24297,40009:24300,40010:24305,40011:24307,40012:24304,40013:24308,40014:24312,40015:24318,40016:24323,40017:24329,40018:24413,40019:24412,40020:24331,40021:24337,40022:24342,40023:24361,40024:24365,40025:24376,40026:24385,40027:24392,40028:24396,40029:24398,40030:24367,40031:24401,40032:24406,40033:24407,40034:24409,40035:24417,40036:24429,40037:24435,40038:24439,40039:24451,40040:24450,40041:24447,40042:24458,40043:24456,40044:24465,40045:24455,40046:24478,40047:24473,40048:24472,40049:24480,40050:24488,40051:24493,40052:24508,40053:24534,40054:24571,40055:24548,40056:24568,40057:24561,40058:24541,40059:24755,40060:24575,40061:24609,40062:24672,40064:24601,40065:24592,40066:24617,40067:24590,40068:24625,40069:24603,40070:24597,40071:24619,40072:24614,40073:24591,40074:24634,40075:24666,40076:24641,40077:24682,40078:24695,40079:24671,40080:24650,40081:24646,40082:24653,40083:24675,40084:24643,40085:24676,40086:24642,40087:24684,40088:24683,40089:24665,40090:24705,40091:24717,40092:24807,40093:24707,40094:24730,40095:24708,40096:24731,40097:24726,40098:24727,40099:24722,40100:24743,40101:24715,40102:24801,40103:24760,40104:24800,40105:24787,40106:24756,40107:24560,40108:24765,40109:24774,40110:24757,40111:24792,40112:24909,40113:24853,40114:24838,40115:24822,40116:24823,40117:24832,40118:24820,40119:24826,40120:24835,40121:24865,40122:24827,40123:24817,40124:24845,40125:24846,40126:24903,40127:24894,40128:24872,40129:24871,40130:24906,40131:24895,40132:24892,40133:24876,40134:24884,40135:24893,40136:24898,40137:24900,40138:24947,40139:24951,40140:24920,40141:24921,40142:24922,40143:24939,40144:24948,40145:24943,40146:24933,40147:24945,40148:24927,40149:24925,40150:24915,40151:24949,40152:24985,40153:24982,40154:24967,40155:25004,40156:24980,40157:24986,40158:24970,40159:24977,40160:25003,40161:25006,40162:25036,40163:25034,40164:25033,40165:25079,40166:25032,40167:25027,40168:25030,40169:25018,40170:25035,40171:32633,40172:25037,40173:25062,40174:25059,40175:25078,40176:25082,40177:25076,40178:25087,40179:25085,40180:25084,40181:25086,40182:25088,40183:25096,40184:25097,40185:25101,40186:25100,40187:25108,40188:25115,40256:25118,40257:25121,40258:25130,40259:25134,40260:25136,40261:25138,40262:25139,40263:25153,40264:25166,40265:25182,40266:25187,40267:25179,40268:25184,40269:25192,40270:25212,40271:25218,40272:25225,40273:25214,40274:25234,40275:25235,40276:25238,40277:25300,40278:25219,40279:25236,40280:25303,40281:25297,40282:25275,40283:25295,40284:25343,40285:25286,40286:25812,40287:25288,40288:25308,40289:25292,40290:25290,40291:25282,40292:25287,40293:25243,40294:25289,40295:25356,40296:25326,40297:25329,40298:25383,40299:25346,40300:25352,40301:25327,40302:25333,40303:25424,40304:25406,40305:25421,40306:25628,40307:25423,40308:25494,40309:25486,40310:25472,40311:25515,40312:25462,40313:25507,40314:25487,40315:25481,40316:25503,40317:25525,40318:25451,40320:25449,40321:25534,40322:25577,40323:25536,40324:25542,40325:25571,40326:25545,40327:25554,40328:25590,40329:25540,40330:25622,40331:25652,40332:25606,40333:25619,40334:25638,40335:25654,40336:25885,40337:25623,40338:25640,40339:25615,40340:25703,40341:25711,40342:25718,40343:25678,40344:25898,40345:25749,40346:25747,40347:25765,40348:25769,40349:25736,40350:25788,40351:25818,40352:25810,40353:25797,40354:25799,40355:25787,40356:25816,40357:25794,40358:25841,40359:25831,40360:33289,40361:25824,40362:25825,40363:25260,40364:25827,40365:25839,40366:25900,40367:25846,40368:25844,40369:25842,40370:25850,40371:25856,40372:25853,40373:25880,40374:25884,40375:25861,40376:25892,40377:25891,40378:25899,40379:25908,40380:25909,40381:25911,40382:25910,40383:25912,40384:30027,40385:25928,40386:25942,40387:25941,40388:25933,40389:25944,40390:25950,40391:25949,40392:25970,40393:25976,40394:25986,40395:25987,40396:35722,40397:26011,40398:26015,40399:26027,40400:26039,40401:26051,40402:26054,40403:26049,40404:26052,40405:26060,40406:26066,40407:26075,40408:26073,40409:26080,40410:26081,40411:26097,40412:26482,40413:26122,40414:26115,40415:26107,40416:26483,40417:26165,40418:26166,40419:26164,40420:26140,40421:26191,40422:26180,40423:26185,40424:26177,40425:26206,40426:26205,40427:26212,40428:26215,40429:26216,40430:26207,40431:26210,40432:26224,40433:26243,40434:26248,40435:26254,40436:26249,40437:26244,40438:26264,40439:26269,40440:26305,40441:26297,40442:26313,40443:26302,40444:26300,40512:26308,40513:26296,40514:26326,40515:26330,40516:26336,40517:26175,40518:26342,40519:26345,40520:26352,40521:26357,40522:26359,40523:26383,40524:26390,40525:26398,40526:26406,40527:26407,40528:38712,40529:26414,40530:26431,40531:26422,40532:26433,40533:26424,40534:26423,40535:26438,40536:26462,40537:26464,40538:26457,40539:26467,40540:26468,40541:26505,40542:26480,40543:26537,40544:26492,40545:26474,40546:26508,40547:26507,40548:26534,40549:26529,40550:26501,40551:26551,40552:26607,40553:26548,40554:26604,40555:26547,40556:26601,40557:26552,40558:26596,40559:26590,40560:26589,40561:26594,40562:26606,40563:26553,40564:26574,40565:26566,40566:26599,40567:27292,40568:26654,40569:26694,40570:26665,40571:26688,40572:26701,40573:26674,40574:26702,40576:26803,40577:26667,40578:26713,40579:26723,40580:26743,40581:26751,40582:26783,40583:26767,40584:26797,40585:26772,40586:26781,40587:26779,40588:26755,40589:27310,40590:26809,40591:26740,40592:26805,40593:26784,40594:26810,40595:26895,40596:26765,40597:26750,40598:26881,40599:26826,40600:26888,40601:26840,40602:26914,40603:26918,40604:26849,40605:26892,40606:26829,40607:26836,40608:26855,40609:26837,40610:26934,40611:26898,40612:26884,40613:26839,40614:26851,40615:26917,40616:26873,40617:26848,40618:26863,40619:26920,40620:26922,40621:26906,40622:26915,40623:26913,40624:26822,40625:27001,40626:26999,40627:26972,40628:27e3,40629:26987,40630:26964,40631:27006,40632:26990,40633:26937,40634:26996,40635:26941,40636:26969,40637:26928,40638:26977,40639:26974,40640:26973,40641:27009,40642:26986,40643:27058,40644:27054,40645:27088,40646:27071,40647:27073,40648:27091,40649:27070,40650:27086,40651:23528,40652:27082,40653:27101,40654:27067,40655:27075,40656:27047,40657:27182,40658:27025,40659:27040,40660:27036,40661:27029,40662:27060,40663:27102,40664:27112,40665:27138,40666:27163,40667:27135,40668:27402,40669:27129,40670:27122,40671:27111,40672:27141,40673:27057,40674:27166,40675:27117,40676:27156,40677:27115,40678:27146,40679:27154,40680:27329,40681:27171,40682:27155,40683:27204,40684:27148,40685:27250,40686:27190,40687:27256,40688:27207,40689:27234,40690:27225,40691:27238,40692:27208,40693:27192,40694:27170,40695:27280,40696:27277,40697:27296,40698:27268,40699:27298,40700:27299,40768:27287,40769:34327,40770:27323,40771:27331,40772:27330,40773:27320,40774:27315,40775:27308,40776:27358,40777:27345,40778:27359,40779:27306,40780:27354,40781:27370,40782:27387,40783:27397,40784:34326,40785:27386,40786:27410,40787:27414,40788:39729,40789:27423,40790:27448,40791:27447,40792:30428,40793:27449,40794:39150,40795:27463,40796:27459,40797:27465,40798:27472,40799:27481,40800:27476,40801:27483,40802:27487,40803:27489,40804:27512,40805:27513,40806:27519,40807:27520,40808:27524,40809:27523,40810:27533,40811:27544,40812:27541,40813:27550,40814:27556,40815:27562,40816:27563,40817:27567,40818:27570,40819:27569,40820:27571,40821:27575,40822:27580,40823:27590,40824:27595,40825:27603,40826:27615,40827:27628,40828:27627,40829:27635,40830:27631,40832:40638,40833:27656,40834:27667,40835:27668,40836:27675,40837:27684,40838:27683,40839:27742,40840:27733,40841:27746,40842:27754,40843:27778,40844:27789,40845:27802,40846:27777,40847:27803,40848:27774,40849:27752,40850:27763,40851:27794,40852:27792,40853:27844,40854:27889,40855:27859,40856:27837,40857:27863,40858:27845,40859:27869,40860:27822,40861:27825,40862:27838,40863:27834,40864:27867,40865:27887,40866:27865,40867:27882,40868:27935,40869:34893,40870:27958,40871:27947,40872:27965,40873:27960,40874:27929,40875:27957,40876:27955,40877:27922,40878:27916,40879:28003,40880:28051,40881:28004,40882:27994,40883:28025,40884:27993,40885:28046,40886:28053,40887:28644,40888:28037,40889:28153,40890:28181,40891:28170,40892:28085,40893:28103,40894:28134,40895:28088,40896:28102,40897:28140,40898:28126,40899:28108,40900:28136,40901:28114,40902:28101,40903:28154,40904:28121,40905:28132,40906:28117,40907:28138,40908:28142,40909:28205,40910:28270,40911:28206,40912:28185,40913:28274,40914:28255,40915:28222,40916:28195,40917:28267,40918:28203,40919:28278,40920:28237,40921:28191,40922:28227,40923:28218,40924:28238,40925:28196,40926:28415,40927:28189,40928:28216,40929:28290,40930:28330,40931:28312,40932:28361,40933:28343,40934:28371,40935:28349,40936:28335,40937:28356,40938:28338,40939:28372,40940:28373,40941:28303,40942:28325,40943:28354,40944:28319,40945:28481,40946:28433,40947:28748,40948:28396,40949:28408,40950:28414,40951:28479,40952:28402,40953:28465,40954:28399,40955:28466,40956:28364,161:65377,162:65378,163:65379,164:65380,165:65381,166:65382,167:65383,168:65384,169:65385,170:65386,171:65387,172:65388,173:65389,174:65390,175:65391,176:65392,177:65393,178:65394,179:65395,180:65396,181:65397,182:65398,183:65399,184:65400,185:65401,186:65402,187:65403,188:65404,189:65405,190:65406,191:65407,192:65408,193:65409,194:65410,195:65411,196:65412,197:65413,198:65414,199:65415,200:65416,201:65417,202:65418,203:65419,204:65420,205:65421,206:65422,207:65423,208:65424,209:65425,210:65426,211:65427,212:65428,213:65429,214:65430,215:65431,216:65432,217:65433,218:65434,219:65435,220:65436,221:65437,222:65438,223:65439,57408:28478,57409:28435,57410:28407,57411:28550,57412:28538,57413:28536,57414:28545,57415:28544,57416:28527,57417:28507,57418:28659,57419:28525,57420:28546,57421:28540,57422:28504,57423:28558,57424:28561,57425:28610,57426:28518,57427:28595,57428:28579,57429:28577,57430:28580,57431:28601,57432:28614,57433:28586,57434:28639,57435:28629,57436:28652,57437:28628,57438:28632,57439:28657,57440:28654,57441:28635,57442:28681,57443:28683,57444:28666,57445:28689,57446:28673,57447:28687,57448:28670,57449:28699,57450:28698,57451:28532,57452:28701,57453:28696,57454:28703,57455:28720,57456:28734,57457:28722,57458:28753,57459:28771,57460:28825,57461:28818,57462:28847,57463:28913,57464:28844,57465:28856,57466:28851,57467:28846,57468:28895,57469:28875,57470:28893,57472:28889,57473:28937,57474:28925,57475:28956,57476:28953,57477:29029,57478:29013,57479:29064,57480:29030,57481:29026,57482:29004,57483:29014,57484:29036,57485:29071,57486:29179,57487:29060,57488:29077,57489:29096,57490:29100,57491:29143,57492:29113,57493:29118,57494:29138,57495:29129,57496:29140,57497:29134,57498:29152,57499:29164,57500:29159,57501:29173,57502:29180,57503:29177,57504:29183,57505:29197,57506:29200,57507:29211,57508:29224,57509:29229,57510:29228,57511:29232,57512:29234,57513:29243,57514:29244,57515:29247,57516:29248,57517:29254,57518:29259,57519:29272,57520:29300,57521:29310,57522:29314,57523:29313,57524:29319,57525:29330,57526:29334,57527:29346,57528:29351,57529:29369,57530:29362,57531:29379,57532:29382,57533:29380,57534:29390,57535:29394,57536:29410,57537:29408,57538:29409,57539:29433,57540:29431,57541:20495,57542:29463,57543:29450,57544:29468,57545:29462,57546:29469,57547:29492,57548:29487,57549:29481,57550:29477,57551:29502,57552:29518,57553:29519,57554:40664,57555:29527,57556:29546,57557:29544,57558:29552,57559:29560,57560:29557,57561:29563,57562:29562,57563:29640,57564:29619,57565:29646,57566:29627,57567:29632,57568:29669,57569:29678,57570:29662,57571:29858,57572:29701,57573:29807,57574:29733,57575:29688,57576:29746,57577:29754,57578:29781,57579:29759,57580:29791,57581:29785,57582:29761,57583:29788,57584:29801,57585:29808,57586:29795,57587:29802,57588:29814,57589:29822,57590:29835,57591:29854,57592:29863,57593:29898,57594:29903,57595:29908,57596:29681,57664:29920,57665:29923,57666:29927,57667:29929,57668:29934,57669:29938,57670:29936,57671:29937,57672:29944,57673:29943,57674:29956,57675:29955,57676:29957,57677:29964,57678:29966,57679:29965,57680:29973,57681:29971,57682:29982,57683:29990,57684:29996,57685:30012,57686:30020,57687:30029,57688:30026,57689:30025,57690:30043,57691:30022,57692:30042,57693:30057,57694:30052,57695:30055,57696:30059,57697:30061,57698:30072,57699:30070,57700:30086,57701:30087,57702:30068,57703:30090,57704:30089,57705:30082,57706:30100,57707:30106,57708:30109,57709:30117,57710:30115,57711:30146,57712:30131,57713:30147,57714:30133,57715:30141,57716:30136,57717:30140,57718:30129,57719:30157,57720:30154,57721:30162,57722:30169,57723:30179,57724:30174,57725:30206,57726:30207,57728:30204,57729:30209,57730:30192,57731:30202,57732:30194,57733:30195,57734:30219,57735:30221,57736:30217,57737:30239,57738:30247,57739:30240,57740:30241,57741:30242,57742:30244,57743:30260,57744:30256,57745:30267,57746:30279,57747:30280,57748:30278,57749:30300,57750:30296,57751:30305,57752:30306,57753:30312,57754:30313,57755:30314,57756:30311,57757:30316,57758:30320,57759:30322,57760:30326,57761:30328,57762:30332,57763:30336,57764:30339,57765:30344,57766:30347,57767:30350,57768:30358,57769:30355,57770:30361,57771:30362,57772:30384,57773:30388,57774:30392,57775:30393,57776:30394,57777:30402,57778:30413,57779:30422,57780:30418,57781:30430,57782:30433,57783:30437,57784:30439,57785:30442,57786:34351,57787:30459,57788:30472,57789:30471,57790:30468,57791:30505,57792:30500,57793:30494,57794:30501,57795:30502,57796:30491,57797:30519,57798:30520,57799:30535,57800:30554,57801:30568,57802:30571,57803:30555,57804:30565,57805:30591,57806:30590,57807:30585,57808:30606,57809:30603,57810:30609,57811:30624,57812:30622,57813:30640,57814:30646,57815:30649,57816:30655,57817:30652,57818:30653,57819:30651,57820:30663,57821:30669,57822:30679,57823:30682,57824:30684,57825:30691,57826:30702,57827:30716,57828:30732,57829:30738,57830:31014,57831:30752,57832:31018,57833:30789,57834:30862,57835:30836,57836:30854,57837:30844,57838:30874,57839:30860,57840:30883,57841:30901,57842:30890,57843:30895,57844:30929,57845:30918,57846:30923,57847:30932,57848:30910,57849:30908,57850:30917,57851:30922,57852:30956,57920:30951,57921:30938,57922:30973,57923:30964,57924:30983,57925:30994,57926:30993,57927:31001,57928:31020,57929:31019,57930:31040,57931:31072,57932:31063,57933:31071,57934:31066,57935:31061,57936:31059,57937:31098,57938:31103,57939:31114,57940:31133,57941:31143,57942:40779,57943:31146,57944:31150,57945:31155,57946:31161,57947:31162,57948:31177,57949:31189,57950:31207,57951:31212,57952:31201,57953:31203,57954:31240,57955:31245,57956:31256,57957:31257,57958:31264,57959:31263,57960:31104,57961:31281,57962:31291,57963:31294,57964:31287,57965:31299,57966:31319,57967:31305,57968:31329,57969:31330,57970:31337,57971:40861,57972:31344,57973:31353,57974:31357,57975:31368,57976:31383,57977:31381,57978:31384,57979:31382,57980:31401,57981:31432,57982:31408,57984:31414,57985:31429,57986:31428,57987:31423,57988:36995,57989:31431,57990:31434,57991:31437,57992:31439,57993:31445,57994:31443,57995:31449,57996:31450,57997:31453,57998:31457,57999:31458,58e3:31462,58001:31469,58002:31472,58003:31490,58004:31503,58005:31498,58006:31494,58007:31539,58008:31512,58009:31513,58010:31518,58011:31541,58012:31528,58013:31542,58014:31568,58015:31610,58016:31492,58017:31565,58018:31499,58019:31564,58020:31557,58021:31605,58022:31589,58023:31604,58024:31591,58025:31600,58026:31601,58027:31596,58028:31598,58029:31645,58030:31640,58031:31647,58032:31629,58033:31644,58034:31642,58035:31627,58036:31634,58037:31631,58038:31581,58039:31641,58040:31691,58041:31681,58042:31692,58043:31695,58044:31668,58045:31686,58046:31709,58047:31721,58048:31761,58049:31764,58050:31718,58051:31717,58052:31840,58053:31744,58054:31751,58055:31763,58056:31731,58057:31735,58058:31767,58059:31757,58060:31734,58061:31779,58062:31783,58063:31786,58064:31775,58065:31799,58066:31787,58067:31805,58068:31820,58069:31811,58070:31828,58071:31823,58072:31808,58073:31824,58074:31832,58075:31839,58076:31844,58077:31830,58078:31845,58079:31852,58080:31861,58081:31875,58082:31888,58083:31908,58084:31917,58085:31906,58086:31915,58087:31905,58088:31912,58089:31923,58090:31922,58091:31921,58092:31918,58093:31929,58094:31933,58095:31936,58096:31941,58097:31938,58098:31960,58099:31954,58100:31964,58101:31970,58102:39739,58103:31983,58104:31986,58105:31988,58106:31990,58107:31994,58108:32006,58176:32002,58177:32028,58178:32021,58179:32010,58180:32069,58181:32075,58182:32046,58183:32050,58184:32063,58185:32053,58186:32070,58187:32115,58188:32086,58189:32078,58190:32114,58191:32104,58192:32110,58193:32079,58194:32099,58195:32147,58196:32137,58197:32091,58198:32143,58199:32125,58200:32155,58201:32186,58202:32174,58203:32163,58204:32181,58205:32199,58206:32189,58207:32171,58208:32317,58209:32162,58210:32175,58211:32220,58212:32184,58213:32159,58214:32176,58215:32216,58216:32221,58217:32228,58218:32222,58219:32251,58220:32242,58221:32225,58222:32261,58223:32266,58224:32291,58225:32289,58226:32274,58227:32305,58228:32287,58229:32265,58230:32267,58231:32290,58232:32326,58233:32358,58234:32315,58235:32309,58236:32313,58237:32323,58238:32311,58240:32306,58241:32314,58242:32359,58243:32349,58244:32342,58245:32350,58246:32345,58247:32346,58248:32377,58249:32362,58250:32361,58251:32380,58252:32379,58253:32387,58254:32213,58255:32381,58256:36782,58257:32383,58258:32392,58259:32393,58260:32396,58261:32402,58262:32400,58263:32403,58264:32404,58265:32406,58266:32398,58267:32411,58268:32412,58269:32568,58270:32570,58271:32581,58272:32588,58273:32589,58274:32590,58275:32592,58276:32593,58277:32597,58278:32596,58279:32600,58280:32607,58281:32608,58282:32616,58283:32617,58284:32615,58285:32632,58286:32642,58287:32646,58288:32643,58289:32648,58290:32647,58291:32652,58292:32660,58293:32670,58294:32669,58295:32666,58296:32675,58297:32687,58298:32690,58299:32697,58300:32686,58301:32694,58302:32696,58303:35697,58304:32709,58305:32710,58306:32714,58307:32725,58308:32724,58309:32737,58310:32742,58311:32745,58312:32755,58313:32761,58314:39132,58315:32774,58316:32772,58317:32779,58318:32786,58319:32792,58320:32793,58321:32796,58322:32801,58323:32808,58324:32831,58325:32827,58326:32842,58327:32838,58328:32850,58329:32856,58330:32858,58331:32863,58332:32866,58333:32872,58334:32883,58335:32882,58336:32880,58337:32886,58338:32889,58339:32893,58340:32895,58341:32900,58342:32902,58343:32901,58344:32923,58345:32915,58346:32922,58347:32941,58348:20880,58349:32940,58350:32987,58351:32997,58352:32985,58353:32989,58354:32964,58355:32986,58356:32982,58357:33033,58358:33007,58359:33009,58360:33051,58361:33065,58362:33059,58363:33071,58364:33099,58432:38539,58433:33094,58434:33086,58435:33107,58436:33105,58437:33020,58438:33137,58439:33134,58440:33125,58441:33126,58442:33140,58443:33155,58444:33160,58445:33162,58446:33152,58447:33154,58448:33184,58449:33173,58450:33188,58451:33187,58452:33119,58453:33171,58454:33193,58455:33200,58456:33205,58457:33214,58458:33208,58459:33213,58460:33216,58461:33218,58462:33210,58463:33225,58464:33229,58465:33233,58466:33241,58467:33240,58468:33224,58469:33242,58470:33247,58471:33248,58472:33255,58473:33274,58474:33275,58475:33278,58476:33281,58477:33282,58478:33285,58479:33287,58480:33290,58481:33293,58482:33296,58483:33302,58484:33321,58485:33323,58486:33336,58487:33331,58488:33344,58489:33369,58490:33368,58491:33373,58492:33370,58493:33375,58494:33380,58496:33378,58497:33384,58498:33386,58499:33387,58500:33326,58501:33393,58502:33399,58503:33400,58504:33406,58505:33421,58506:33426,58507:33451,58508:33439,58509:33467,58510:33452,58511:33505,58512:33507,58513:33503,58514:33490,58515:33524,58516:33523,58517:33530,58518:33683,58519:33539,58520:33531,58521:33529,58522:33502,58523:33542,58524:33500,58525:33545,58526:33497,58527:33589,58528:33588,58529:33558,58530:33586,58531:33585,58532:33600,58533:33593,58534:33616,58535:33605,58536:33583,58537:33579,58538:33559,58539:33560,58540:33669,58541:33690,58542:33706,58543:33695,58544:33698,58545:33686,58546:33571,58547:33678,58548:33671,58549:33674,58550:33660,58551:33717,58552:33651,58553:33653,58554:33696,58555:33673,58556:33704,58557:33780,58558:33811,58559:33771,58560:33742,58561:33789,58562:33795,58563:33752,58564:33803,58565:33729,58566:33783,58567:33799,58568:33760,58569:33778,58570:33805,58571:33826,58572:33824,58573:33725,58574:33848,58575:34054,58576:33787,58577:33901,58578:33834,58579:33852,58580:34138,58581:33924,58582:33911,58583:33899,58584:33965,58585:33902,58586:33922,58587:33897,58588:33862,58589:33836,58590:33903,58591:33913,58592:33845,58593:33994,58594:33890,58595:33977,58596:33983,58597:33951,58598:34009,58599:33997,58600:33979,58601:34010,58602:34e3,58603:33985,58604:33990,58605:34006,58606:33953,58607:34081,58608:34047,58609:34036,58610:34071,58611:34072,58612:34092,58613:34079,58614:34069,58615:34068,58616:34044,58617:34112,58618:34147,58619:34136,58620:34120,58688:34113,58689:34306,58690:34123,58691:34133,58692:34176,58693:34212,58694:34184,58695:34193,58696:34186,58697:34216,58698:34157,58699:34196,58700:34203,58701:34282,58702:34183,58703:34204,58704:34167,58705:34174,58706:34192,58707:34249,58708:34234,58709:34255,58710:34233,58711:34256,58712:34261,58713:34269,58714:34277,58715:34268,58716:34297,58717:34314,58718:34323,58719:34315,58720:34302,58721:34298,58722:34310,58723:34338,58724:34330,58725:34352,58726:34367,58727:34381,58728:20053,58729:34388,58730:34399,58731:34407,58732:34417,58733:34451,58734:34467,58735:34473,58736:34474,58737:34443,58738:34444,58739:34486,58740:34479,58741:34500,58742:34502,58743:34480,58744:34505,58745:34851,58746:34475,58747:34516,58748:34526,58749:34537,58750:34540,58752:34527,58753:34523,58754:34543,58755:34578,58756:34566,58757:34568,58758:34560,58759:34563,58760:34555,58761:34577,58762:34569,58763:34573,58764:34553,58765:34570,58766:34612,58767:34623,58768:34615,58769:34619,58770:34597,58771:34601,58772:34586,58773:34656,58774:34655,58775:34680,58776:34636,58777:34638,58778:34676,58779:34647,58780:34664,58781:34670,58782:34649,58783:34643,58784:34659,58785:34666,58786:34821,58787:34722,58788:34719,58789:34690,58790:34735,58791:34763,58792:34749,58793:34752,58794:34768,58795:38614,58796:34731,58797:34756,58798:34739,58799:34759,58800:34758,58801:34747,58802:34799,58803:34802,58804:34784,58805:34831,58806:34829,58807:34814,58808:34806,58809:34807,58810:34830,58811:34770,58812:34833,58813:34838,58814:34837,58815:34850,58816:34849,58817:34865,58818:34870,58819:34873,58820:34855,58821:34875,58822:34884,58823:34882,58824:34898,58825:34905,58826:34910,58827:34914,58828:34923,58829:34945,58830:34942,58831:34974,58832:34933,58833:34941,58834:34997,58835:34930,58836:34946,58837:34967,58838:34962,58839:34990,58840:34969,58841:34978,58842:34957,58843:34980,58844:34992,58845:35007,58846:34993,58847:35011,58848:35012,58849:35028,58850:35032,58851:35033,58852:35037,58853:35065,58854:35074,58855:35068,58856:35060,58857:35048,58858:35058,58859:35076,58860:35084,58861:35082,58862:35091,58863:35139,58864:35102,58865:35109,58866:35114,58867:35115,58868:35137,58869:35140,58870:35131,58871:35126,58872:35128,58873:35148,58874:35101,58875:35168,58876:35166,58944:35174,58945:35172,58946:35181,58947:35178,58948:35183,58949:35188,58950:35191,58951:35198,58952:35203,58953:35208,58954:35210,58955:35219,58956:35224,58957:35233,58958:35241,58959:35238,58960:35244,58961:35247,58962:35250,58963:35258,58964:35261,58965:35263,58966:35264,58967:35290,58968:35292,58969:35293,58970:35303,58971:35316,58972:35320,58973:35331,58974:35350,58975:35344,58976:35340,58977:35355,58978:35357,58979:35365,58980:35382,58981:35393,58982:35419,58983:35410,58984:35398,58985:35400,58986:35452,58987:35437,58988:35436,58989:35426,58990:35461,58991:35458,58992:35460,58993:35496,58994:35489,58995:35473,58996:35493,58997:35494,58998:35482,58999:35491,59e3:35524,59001:35533,59002:35522,59003:35546,59004:35563,59005:35571,59006:35559,59008:35556,59009:35569,59010:35604,59011:35552,59012:35554,59013:35575,59014:35550,59015:35547,59016:35596,59017:35591,59018:35610,59019:35553,59020:35606,59021:35600,59022:35607,59023:35616,59024:35635,59025:38827,59026:35622,59027:35627,59028:35646,59029:35624,59030:35649,59031:35660,59032:35663,59033:35662,59034:35657,59035:35670,59036:35675,59037:35674,59038:35691,59039:35679,59040:35692,59041:35695,59042:35700,59043:35709,59044:35712,59045:35724,59046:35726,59047:35730,59048:35731,59049:35734,59050:35737,59051:35738,59052:35898,59053:35905,59054:35903,59055:35912,59056:35916,59057:35918,59058:35920,59059:35925,59060:35938,59061:35948,59062:35960,59063:35962,59064:35970,59065:35977,59066:35973,59067:35978,59068:35981,59069:35982,59070:35988,59071:35964,59072:35992,59073:25117,59074:36013,59075:36010,59076:36029,59077:36018,59078:36019,59079:36014,59080:36022,59081:36040,59082:36033,59083:36068,59084:36067,59085:36058,59086:36093,59087:36090,59088:36091,59089:36100,59090:36101,59091:36106,59092:36103,59093:36111,59094:36109,59095:36112,59096:40782,59097:36115,59098:36045,59099:36116,59100:36118,59101:36199,59102:36205,59103:36209,59104:36211,59105:36225,59106:36249,59107:36290,59108:36286,59109:36282,59110:36303,59111:36314,59112:36310,59113:36300,59114:36315,59115:36299,59116:36330,59117:36331,59118:36319,59119:36323,59120:36348,59121:36360,59122:36361,59123:36351,59124:36381,59125:36382,59126:36368,59127:36383,59128:36418,59129:36405,59130:36400,59131:36404,59132:36426,59200:36423,59201:36425,59202:36428,59203:36432,59204:36424,59205:36441,59206:36452,59207:36448,59208:36394,59209:36451,59210:36437,59211:36470,59212:36466,59213:36476,59214:36481,59215:36487,59216:36485,59217:36484,59218:36491,59219:36490,59220:36499,59221:36497,59222:36500,59223:36505,59224:36522,59225:36513,59226:36524,59227:36528,59228:36550,59229:36529,59230:36542,59231:36549,59232:36552,59233:36555,59234:36571,59235:36579,59236:36604,59237:36603,59238:36587,59239:36606,59240:36618,59241:36613,59242:36629,59243:36626,59244:36633,59245:36627,59246:36636,59247:36639,59248:36635,59249:36620,59250:36646,59251:36659,59252:36667,59253:36665,59254:36677,59255:36674,59256:36670,59257:36684,59258:36681,59259:36678,59260:36686,59261:36695,59262:36700,59264:36706,59265:36707,59266:36708,59267:36764,59268:36767,59269:36771,59270:36781,59271:36783,59272:36791,59273:36826,59274:36837,59275:36834,59276:36842,59277:36847,59278:36999,59279:36852,59280:36869,59281:36857,59282:36858,59283:36881,59284:36885,59285:36897,59286:36877,59287:36894,59288:36886,59289:36875,59290:36903,59291:36918,59292:36917,59293:36921,59294:36856,59295:36943,59296:36944,59297:36945,59298:36946,59299:36878,59300:36937,59301:36926,59302:36950,59303:36952,59304:36958,59305:36968,59306:36975,59307:36982,59308:38568,59309:36978,59310:36994,59311:36989,59312:36993,59313:36992,59314:37002,59315:37001,59316:37007,59317:37032,59318:37039,59319:37041,59320:37045,59321:37090,59322:37092,59323:25160,59324:37083,59325:37122,59326:37138,59327:37145,59328:37170,59329:37168,59330:37194,59331:37206,59332:37208,59333:37219,59334:37221,59335:37225,59336:37235,59337:37234,59338:37259,59339:37257,59340:37250,59341:37282,59342:37291,59343:37295,59344:37290,59345:37301,59346:37300,59347:37306,59348:37312,59349:37313,59350:37321,59351:37323,59352:37328,59353:37334,59354:37343,59355:37345,59356:37339,59357:37372,59358:37365,59359:37366,59360:37406,59361:37375,59362:37396,59363:37420,59364:37397,59365:37393,59366:37470,59367:37463,59368:37445,59369:37449,59370:37476,59371:37448,59372:37525,59373:37439,59374:37451,59375:37456,59376:37532,59377:37526,59378:37523,59379:37531,59380:37466,59381:37583,59382:37561,59383:37559,59384:37609,59385:37647,59386:37626,59387:37700,59388:37678,59456:37657,59457:37666,59458:37658,59459:37667,59460:37690,59461:37685,59462:37691,59463:37724,59464:37728,59465:37756,59466:37742,59467:37718,59468:37808,59469:37804,59470:37805,59471:37780,59472:37817,59473:37846,59474:37847,59475:37864,59476:37861,59477:37848,59478:37827,59479:37853,59480:37840,59481:37832,59482:37860,59483:37914,59484:37908,59485:37907,59486:37891,59487:37895,59488:37904,59489:37942,59490:37931,59491:37941,59492:37921,59493:37946,59494:37953,59495:37970,59496:37956,59497:37979,59498:37984,59499:37986,59500:37982,59501:37994,59502:37417,59503:38e3,59504:38005,59505:38007,59506:38013,59507:37978,59508:38012,59509:38014,59510:38017,59511:38015,59512:38274,59513:38279,59514:38282,59515:38292,59516:38294,59517:38296,59518:38297,59520:38304,59521:38312,59522:38311,59523:38317,59524:38332,59525:38331,59526:38329,59527:38334,59528:38346,59529:28662,59530:38339,59531:38349,59532:38348,59533:38357,59534:38356,59535:38358,59536:38364,59537:38369,59538:38373,59539:38370,59540:38433,59541:38440,59542:38446,59543:38447,59544:38466,59545:38476,59546:38479,59547:38475,59548:38519,59549:38492,59550:38494,59551:38493,59552:38495,59553:38502,59554:38514,59555:38508,59556:38541,59557:38552,59558:38549,59559:38551,59560:38570,59561:38567,59562:38577,59563:38578,59564:38576,59565:38580,59566:38582,59567:38584,59568:38585,59569:38606,59570:38603,59571:38601,59572:38605,59573:35149,59574:38620,59575:38669,59576:38613,59577:38649,59578:38660,59579:38662,59580:38664,59581:38675,59582:38670,59583:38673,59584:38671,59585:38678,59586:38681,59587:38692,59588:38698,59589:38704,59590:38713,59591:38717,59592:38718,59593:38724,59594:38726,59595:38728,59596:38722,59597:38729,59598:38748,59599:38752,59600:38756,59601:38758,59602:38760,59603:21202,59604:38763,59605:38769,59606:38777,59607:38789,59608:38780,59609:38785,59610:38778,59611:38790,59612:38795,59613:38799,59614:38800,59615:38812,59616:38824,59617:38822,59618:38819,59619:38835,59620:38836,59621:38851,59622:38854,59623:38856,59624:38859,59625:38876,59626:38893,59627:40783,59628:38898,59629:31455,59630:38902,59631:38901,59632:38927,59633:38924,59634:38968,59635:38948,59636:38945,59637:38967,59638:38973,59639:38982,59640:38991,59641:38987,59642:39019,59643:39023,59644:39024,59712:39025,59713:39028,59714:39027,59715:39082,59716:39087,59717:39089,59718:39094,59719:39108,59720:39107,59721:39110,59722:39145,59723:39147,59724:39171,59725:39177,59726:39186,59727:39188,59728:39192,59729:39201,59730:39197,59731:39198,59732:39204,59733:39200,59734:39212,59735:39214,59736:39229,59737:39230,59738:39234,59739:39241,59740:39237,59741:39248,59742:39243,59743:39249,59744:39250,59745:39244,59746:39253,59747:39319,59748:39320,59749:39333,59750:39341,59751:39342,59752:39356,59753:39391,59754:39387,59755:39389,59756:39384,59757:39377,59758:39405,59759:39406,59760:39409,59761:39410,59762:39419,59763:39416,59764:39425,59765:39439,59766:39429,59767:39394,59768:39449,59769:39467,59770:39479,59771:39493,59772:39490,59773:39488,59774:39491,59776:39486,59777:39509,59778:39501,59779:39515,59780:39511,59781:39519,59782:39522,59783:39525,59784:39524,59785:39529,59786:39531,59787:39530,59788:39597,59789:39600,59790:39612,59791:39616,59792:39631,59793:39633,59794:39635,59795:39636,59796:39646,59797:39647,59798:39650,59799:39651,59800:39654,59801:39663,59802:39659,59803:39662,59804:39668,59805:39665,59806:39671,59807:39675,59808:39686,59809:39704,59810:39706,59811:39711,59812:39714,59813:39715,59814:39717,59815:39719,59816:39720,59817:39721,59818:39722,59819:39726,59820:39727,59821:39730,59822:39748,59823:39747,59824:39759,59825:39757,59826:39758,59827:39761,59828:39768,59829:39796,59830:39827,59831:39811,59832:39825,59833:39830,59834:39831,59835:39839,59836:39840,59837:39848,59838:39860,59839:39872,59840:39882,59841:39865,59842:39878,59843:39887,59844:39889,59845:39890,59846:39907,59847:39906,59848:39908,59849:39892,59850:39905,59851:39994,59852:39922,59853:39921,59854:39920,59855:39957,59856:39956,59857:39945,59858:39955,59859:39948,59860:39942,59861:39944,59862:39954,59863:39946,59864:39940,59865:39982,59866:39963,59867:39973,59868:39972,59869:39969,59870:39984,59871:40007,59872:39986,59873:40006,59874:39998,59875:40026,59876:40032,59877:40039,59878:40054,59879:40056,59880:40167,59881:40172,59882:40176,59883:40201,59884:40200,59885:40171,59886:40195,59887:40198,59888:40234,59889:40230,59890:40367,59891:40227,59892:40223,59893:40260,59894:40213,59895:40210,59896:40257,59897:40255,59898:40254,59899:40262,59900:40264,59968:40285,59969:40286,59970:40292,59971:40273,59972:40272,59973:40281,59974:40306,59975:40329,59976:40327,59977:40363,59978:40303,59979:40314,59980:40346,59981:40356,59982:40361,59983:40370,59984:40388,59985:40385,59986:40379,59987:40376,59988:40378,59989:40390,59990:40399,59991:40386,59992:40409,59993:40403,59994:40440,59995:40422,59996:40429,59997:40431,59998:40445,59999:40474,6e4:40475,60001:40478,60002:40565,60003:40569,60004:40573,60005:40577,60006:40584,60007:40587,60008:40588,60009:40594,60010:40597,60011:40593,60012:40605,60013:40613,60014:40617,60015:40632,60016:40618,60017:40621,60018:38753,60019:40652,60020:40654,60021:40655,60022:40656,60023:40660,60024:40668,60025:40670,60026:40669,60027:40672,60028:40677,60029:40680,60030:40687,60032:40692,60033:40694,60034:40695,60035:40697,60036:40699,60037:40700,60038:40701,60039:40711,60040:40712,60041:30391,60042:40725,60043:40737,60044:40748,60045:40766,60046:40778,60047:40786,60048:40788,60049:40803,60050:40799,60051:40800,60052:40801,60053:40806,60054:40807,60055:40812,60056:40810,60057:40823,60058:40818,60059:40822,60060:40853,60061:40860,60062:40864,60063:22575,60064:27079,60065:36953,60066:29796,60067:20956,60068:29081}}),(function(G,y,g){"use strict";Object.defineProperty(y,"__esModule",{value:!0});var p=g(1),m=g(2);function l(E,r,a,F){var d;r.degree()<a.degree()&&(d=[a,r],r=d[0],a=d[1]);for(var D=r,i=a,v=E.zero,A=E.one;i.degree()>=F/2;){var x=D,B=v;if(D=i,v=A,D.isZero())return null;i=x;for(var e=E.zero,C=D.getCoefficient(D.degree()),t=E.inverse(C);i.degree()>=D.degree()&&!i.isZero();){var n=i.degree()-D.degree(),k=E.multiply(i.getCoefficient(i.degree()),t);e=e.addOrSubtract(E.buildMonomial(n,k)),i=i.addOrSubtract(D.multiplyByMonomial(n,k))}if(A=e.multiplyPoly(v).addOrSubtract(B),i.degree()>=D.degree())return null}var u=A.getCoefficient(0);if(u===0)return null;var f=E.inverse(u);return[A.multiply(f),i.multiply(f)]}function s(E,r){var a=r.degree();if(a===1)return[r.getCoefficient(1)];for(var F=new Array(a),d=0,D=1;D<E.size&&d<a;D++)r.evaluateAt(D)===0&&(F[d]=E.inverse(D),d++);return d!==a?null:F}function c(E,r,a){for(var F=a.length,d=new Array(F),D=0;D<F;D++){for(var i=E.inverse(a[D]),v=1,A=0;A<F;A++)D!==A&&(v=E.multiply(v,p.addOrSubtractGF(1,E.multiply(a[A],i))));d[D]=E.multiply(r.evaluateAt(i),E.inverse(v)),E.generatorBase!==0&&(d[D]=E.multiply(d[D],i))}return d}function o(E,r){var a=new Uint8ClampedArray(E.length);a.set(E);for(var F=new p.default(285,256,0),d=new m.default(F,a),D=new Uint8ClampedArray(r),i=!1,v=0;v<r;v++){var A=d.evaluateAt(F.exp(v+F.generatorBase));D[D.length-1-v]=A,A!==0&&(i=!0)}if(!i)return a;var x=new m.default(F,D),B=l(F,F.buildMonomial(r,1),x,r);if(B===null)return null;var e=s(F,B[0]);if(e==null)return null;for(var C=c(F,B[1],e),t=0;t<e.length;t++){var n=a.length-1-F.log(e[t]);if(n<0)return null;a[n]=p.addOrSubtractGF(a[n],C[t])}return a}y.decode=o}),(function(G,y,g){"use strict";Object.defineProperty(y,"__esModule",{value:!0}),y.VERSIONS=[{infoBits:null,versionNumber:1,alignmentPatternCenters:[],errorCorrectionLevels:[{ecCodewordsPerBlock:7,ecBlocks:[{numBlocks:1,dataCodewordsPerBlock:19}]},{ecCodewordsPerBlock:10,ecBlocks:[{numBlocks:1,dataCodewordsPerBlock:16}]},{ecCodewordsPerBlock:13,ecBlocks:[{numBlocks:1,dataCodewordsPerBlock:13}]},{ecCodewordsPerBlock:17,ecBlocks:[{numBlocks:1,dataCodewordsPerBlock:9}]}]},{infoBits:null,versionNumber:2,alignmentPatternCenters:[6,18],errorCorrectionLevels:[{ecCodewordsPerBlock:10,ecBlocks:[{numBlocks:1,dataCodewordsPerBlock:34}]},{ecCodewordsPerBlock:16,ecBlocks:[{numBlocks:1,dataCodewordsPerBlock:28}]},{ecCodewordsPerBlock:22,ecBlocks:[{numBlocks:1,dataCodewordsPerBlock:22}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:1,dataCodewordsPerBlock:16}]}]},{infoBits:null,versionNumber:3,alignmentPatternCenters:[6,22],errorCorrectionLevels:[{ecCodewordsPerBlock:15,ecBlocks:[{numBlocks:1,dataCodewordsPerBlock:55}]},{ecCodewordsPerBlock:26,ecBlocks:[{numBlocks:1,dataCodewordsPerBlock:44}]},{ecCodewordsPerBlock:18,ecBlocks:[{numBlocks:2,dataCodewordsPerBlock:17}]},{ecCodewordsPerBlock:22,ecBlocks:[{numBlocks:2,dataCodewordsPerBlock:13}]}]},{infoBits:null,versionNumber:4,alignmentPatternCenters:[6,26],errorCorrectionLevels:[{ecCodewordsPerBlock:20,ecBlocks:[{numBlocks:1,dataCodewordsPerBlock:80}]},{ecCodewordsPerBlock:18,ecBlocks:[{numBlocks:2,dataCodewordsPerBlock:32}]},{ecCodewordsPerBlock:26,ecBlocks:[{numBlocks:2,dataCodewordsPerBlock:24}]},{ecCodewordsPerBlock:16,ecBlocks:[{numBlocks:4,dataCodewordsPerBlock:9}]}]},{infoBits:null,versionNumber:5,alignmentPatternCenters:[6,30],errorCorrectionLevels:[{ecCodewordsPerBlock:26,ecBlocks:[{numBlocks:1,dataCodewordsPerBlock:108}]},{ecCodewordsPerBlock:24,ecBlocks:[{numBlocks:2,dataCodewordsPerBlock:43}]},{ecCodewordsPerBlock:18,ecBlocks:[{numBlocks:2,dataCodewordsPerBlock:15},{numBlocks:2,dataCodewordsPerBlock:16}]},{ecCodewordsPerBlock:22,ecBlocks:[{numBlocks:2,dataCodewordsPerBlock:11},{numBlocks:2,dataCodewordsPerBlock:12}]}]},{infoBits:null,versionNumber:6,alignmentPatternCenters:[6,34],errorCorrectionLevels:[{ecCodewordsPerBlock:18,ecBlocks:[{numBlocks:2,dataCodewordsPerBlock:68}]},{ecCodewordsPerBlock:16,ecBlocks:[{numBlocks:4,dataCodewordsPerBlock:27}]},{ecCodewordsPerBlock:24,ecBlocks:[{numBlocks:4,dataCodewordsPerBlock:19}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:4,dataCodewordsPerBlock:15}]}]},{infoBits:31892,versionNumber:7,alignmentPatternCenters:[6,22,38],errorCorrectionLevels:[{ecCodewordsPerBlock:20,ecBlocks:[{numBlocks:2,dataCodewordsPerBlock:78}]},{ecCodewordsPerBlock:18,ecBlocks:[{numBlocks:4,dataCodewordsPerBlock:31}]},{ecCodewordsPerBlock:18,ecBlocks:[{numBlocks:2,dataCodewordsPerBlock:14},{numBlocks:4,dataCodewordsPerBlock:15}]},{ecCodewordsPerBlock:26,ecBlocks:[{numBlocks:4,dataCodewordsPerBlock:13},{numBlocks:1,dataCodewordsPerBlock:14}]}]},{infoBits:34236,versionNumber:8,alignmentPatternCenters:[6,24,42],errorCorrectionLevels:[{ecCodewordsPerBlock:24,ecBlocks:[{numBlocks:2,dataCodewordsPerBlock:97}]},{ecCodewordsPerBlock:22,ecBlocks:[{numBlocks:2,dataCodewordsPerBlock:38},{numBlocks:2,dataCodewordsPerBlock:39}]},{ecCodewordsPerBlock:22,ecBlocks:[{numBlocks:4,dataCodewordsPerBlock:18},{numBlocks:2,dataCodewordsPerBlock:19}]},{ecCodewordsPerBlock:26,ecBlocks:[{numBlocks:4,dataCodewordsPerBlock:14},{numBlocks:2,dataCodewordsPerBlock:15}]}]},{infoBits:39577,versionNumber:9,alignmentPatternCenters:[6,26,46],errorCorrectionLevels:[{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:2,dataCodewordsPerBlock:116}]},{ecCodewordsPerBlock:22,ecBlocks:[{numBlocks:3,dataCodewordsPerBlock:36},{numBlocks:2,dataCodewordsPerBlock:37}]},{ecCodewordsPerBlock:20,ecBlocks:[{numBlocks:4,dataCodewordsPerBlock:16},{numBlocks:4,dataCodewordsPerBlock:17}]},{ecCodewordsPerBlock:24,ecBlocks:[{numBlocks:4,dataCodewordsPerBlock:12},{numBlocks:4,dataCodewordsPerBlock:13}]}]},{infoBits:42195,versionNumber:10,alignmentPatternCenters:[6,28,50],errorCorrectionLevels:[{ecCodewordsPerBlock:18,ecBlocks:[{numBlocks:2,dataCodewordsPerBlock:68},{numBlocks:2,dataCodewordsPerBlock:69}]},{ecCodewordsPerBlock:26,ecBlocks:[{numBlocks:4,dataCodewordsPerBlock:43},{numBlocks:1,dataCodewordsPerBlock:44}]},{ecCodewordsPerBlock:24,ecBlocks:[{numBlocks:6,dataCodewordsPerBlock:19},{numBlocks:2,dataCodewordsPerBlock:20}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:6,dataCodewordsPerBlock:15},{numBlocks:2,dataCodewordsPerBlock:16}]}]},{infoBits:48118,versionNumber:11,alignmentPatternCenters:[6,30,54],errorCorrectionLevels:[{ecCodewordsPerBlock:20,ecBlocks:[{numBlocks:4,dataCodewordsPerBlock:81}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:1,dataCodewordsPerBlock:50},{numBlocks:4,dataCodewordsPerBlock:51}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:4,dataCodewordsPerBlock:22},{numBlocks:4,dataCodewordsPerBlock:23}]},{ecCodewordsPerBlock:24,ecBlocks:[{numBlocks:3,dataCodewordsPerBlock:12},{numBlocks:8,dataCodewordsPerBlock:13}]}]},{infoBits:51042,versionNumber:12,alignmentPatternCenters:[6,32,58],errorCorrectionLevels:[{ecCodewordsPerBlock:24,ecBlocks:[{numBlocks:2,dataCodewordsPerBlock:92},{numBlocks:2,dataCodewordsPerBlock:93}]},{ecCodewordsPerBlock:22,ecBlocks:[{numBlocks:6,dataCodewordsPerBlock:36},{numBlocks:2,dataCodewordsPerBlock:37}]},{ecCodewordsPerBlock:26,ecBlocks:[{numBlocks:4,dataCodewordsPerBlock:20},{numBlocks:6,dataCodewordsPerBlock:21}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:7,dataCodewordsPerBlock:14},{numBlocks:4,dataCodewordsPerBlock:15}]}]},{infoBits:55367,versionNumber:13,alignmentPatternCenters:[6,34,62],errorCorrectionLevels:[{ecCodewordsPerBlock:26,ecBlocks:[{numBlocks:4,dataCodewordsPerBlock:107}]},{ecCodewordsPerBlock:22,ecBlocks:[{numBlocks:8,dataCodewordsPerBlock:37},{numBlocks:1,dataCodewordsPerBlock:38}]},{ecCodewordsPerBlock:24,ecBlocks:[{numBlocks:8,dataCodewordsPerBlock:20},{numBlocks:4,dataCodewordsPerBlock:21}]},{ecCodewordsPerBlock:22,ecBlocks:[{numBlocks:12,dataCodewordsPerBlock:11},{numBlocks:4,dataCodewordsPerBlock:12}]}]},{infoBits:58893,versionNumber:14,alignmentPatternCenters:[6,26,46,66],errorCorrectionLevels:[{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:3,dataCodewordsPerBlock:115},{numBlocks:1,dataCodewordsPerBlock:116}]},{ecCodewordsPerBlock:24,ecBlocks:[{numBlocks:4,dataCodewordsPerBlock:40},{numBlocks:5,dataCodewordsPerBlock:41}]},{ecCodewordsPerBlock:20,ecBlocks:[{numBlocks:11,dataCodewordsPerBlock:16},{numBlocks:5,dataCodewordsPerBlock:17}]},{ecCodewordsPerBlock:24,ecBlocks:[{numBlocks:11,dataCodewordsPerBlock:12},{numBlocks:5,dataCodewordsPerBlock:13}]}]},{infoBits:63784,versionNumber:15,alignmentPatternCenters:[6,26,48,70],errorCorrectionLevels:[{ecCodewordsPerBlock:22,ecBlocks:[{numBlocks:5,dataCodewordsPerBlock:87},{numBlocks:1,dataCodewordsPerBlock:88}]},{ecCodewordsPerBlock:24,ecBlocks:[{numBlocks:5,dataCodewordsPerBlock:41},{numBlocks:5,dataCodewordsPerBlock:42}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:5,dataCodewordsPerBlock:24},{numBlocks:7,dataCodewordsPerBlock:25}]},{ecCodewordsPerBlock:24,ecBlocks:[{numBlocks:11,dataCodewordsPerBlock:12},{numBlocks:7,dataCodewordsPerBlock:13}]}]},{infoBits:68472,versionNumber:16,alignmentPatternCenters:[6,26,50,74],errorCorrectionLevels:[{ecCodewordsPerBlock:24,ecBlocks:[{numBlocks:5,dataCodewordsPerBlock:98},{numBlocks:1,dataCodewordsPerBlock:99}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:7,dataCodewordsPerBlock:45},{numBlocks:3,dataCodewordsPerBlock:46}]},{ecCodewordsPerBlock:24,ecBlocks:[{numBlocks:15,dataCodewordsPerBlock:19},{numBlocks:2,dataCodewordsPerBlock:20}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:3,dataCodewordsPerBlock:15},{numBlocks:13,dataCodewordsPerBlock:16}]}]},{infoBits:70749,versionNumber:17,alignmentPatternCenters:[6,30,54,78],errorCorrectionLevels:[{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:1,dataCodewordsPerBlock:107},{numBlocks:5,dataCodewordsPerBlock:108}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:10,dataCodewordsPerBlock:46},{numBlocks:1,dataCodewordsPerBlock:47}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:1,dataCodewordsPerBlock:22},{numBlocks:15,dataCodewordsPerBlock:23}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:2,dataCodewordsPerBlock:14},{numBlocks:17,dataCodewordsPerBlock:15}]}]},{infoBits:76311,versionNumber:18,alignmentPatternCenters:[6,30,56,82],errorCorrectionLevels:[{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:5,dataCodewordsPerBlock:120},{numBlocks:1,dataCodewordsPerBlock:121}]},{ecCodewordsPerBlock:26,ecBlocks:[{numBlocks:9,dataCodewordsPerBlock:43},{numBlocks:4,dataCodewordsPerBlock:44}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:17,dataCodewordsPerBlock:22},{numBlocks:1,dataCodewordsPerBlock:23}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:2,dataCodewordsPerBlock:14},{numBlocks:19,dataCodewordsPerBlock:15}]}]},{infoBits:79154,versionNumber:19,alignmentPatternCenters:[6,30,58,86],errorCorrectionLevels:[{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:3,dataCodewordsPerBlock:113},{numBlocks:4,dataCodewordsPerBlock:114}]},{ecCodewordsPerBlock:26,ecBlocks:[{numBlocks:3,dataCodewordsPerBlock:44},{numBlocks:11,dataCodewordsPerBlock:45}]},{ecCodewordsPerBlock:26,ecBlocks:[{numBlocks:17,dataCodewordsPerBlock:21},{numBlocks:4,dataCodewordsPerBlock:22}]},{ecCodewordsPerBlock:26,ecBlocks:[{numBlocks:9,dataCodewordsPerBlock:13},{numBlocks:16,dataCodewordsPerBlock:14}]}]},{infoBits:84390,versionNumber:20,alignmentPatternCenters:[6,34,62,90],errorCorrectionLevels:[{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:3,dataCodewordsPerBlock:107},{numBlocks:5,dataCodewordsPerBlock:108}]},{ecCodewordsPerBlock:26,ecBlocks:[{numBlocks:3,dataCodewordsPerBlock:41},{numBlocks:13,dataCodewordsPerBlock:42}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:15,dataCodewordsPerBlock:24},{numBlocks:5,dataCodewordsPerBlock:25}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:15,dataCodewordsPerBlock:15},{numBlocks:10,dataCodewordsPerBlock:16}]}]},{infoBits:87683,versionNumber:21,alignmentPatternCenters:[6,28,50,72,94],errorCorrectionLevels:[{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:4,dataCodewordsPerBlock:116},{numBlocks:4,dataCodewordsPerBlock:117}]},{ecCodewordsPerBlock:26,ecBlocks:[{numBlocks:17,dataCodewordsPerBlock:42}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:17,dataCodewordsPerBlock:22},{numBlocks:6,dataCodewordsPerBlock:23}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:19,dataCodewordsPerBlock:16},{numBlocks:6,dataCodewordsPerBlock:17}]}]},{infoBits:92361,versionNumber:22,alignmentPatternCenters:[6,26,50,74,98],errorCorrectionLevels:[{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:2,dataCodewordsPerBlock:111},{numBlocks:7,dataCodewordsPerBlock:112}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:17,dataCodewordsPerBlock:46}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:7,dataCodewordsPerBlock:24},{numBlocks:16,dataCodewordsPerBlock:25}]},{ecCodewordsPerBlock:24,ecBlocks:[{numBlocks:34,dataCodewordsPerBlock:13}]}]},{infoBits:96236,versionNumber:23,alignmentPatternCenters:[6,30,54,74,102],errorCorrectionLevels:[{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:4,dataCodewordsPerBlock:121},{numBlocks:5,dataCodewordsPerBlock:122}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:4,dataCodewordsPerBlock:47},{numBlocks:14,dataCodewordsPerBlock:48}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:11,dataCodewordsPerBlock:24},{numBlocks:14,dataCodewordsPerBlock:25}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:16,dataCodewordsPerBlock:15},{numBlocks:14,dataCodewordsPerBlock:16}]}]},{infoBits:102084,versionNumber:24,alignmentPatternCenters:[6,28,54,80,106],errorCorrectionLevels:[{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:6,dataCodewordsPerBlock:117},{numBlocks:4,dataCodewordsPerBlock:118}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:6,dataCodewordsPerBlock:45},{numBlocks:14,dataCodewordsPerBlock:46}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:11,dataCodewordsPerBlock:24},{numBlocks:16,dataCodewordsPerBlock:25}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:30,dataCodewordsPerBlock:16},{numBlocks:2,dataCodewordsPerBlock:17}]}]},{infoBits:102881,versionNumber:25,alignmentPatternCenters:[6,32,58,84,110],errorCorrectionLevels:[{ecCodewordsPerBlock:26,ecBlocks:[{numBlocks:8,dataCodewordsPerBlock:106},{numBlocks:4,dataCodewordsPerBlock:107}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:8,dataCodewordsPerBlock:47},{numBlocks:13,dataCodewordsPerBlock:48}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:7,dataCodewordsPerBlock:24},{numBlocks:22,dataCodewordsPerBlock:25}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:22,dataCodewordsPerBlock:15},{numBlocks:13,dataCodewordsPerBlock:16}]}]},{infoBits:110507,versionNumber:26,alignmentPatternCenters:[6,30,58,86,114],errorCorrectionLevels:[{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:10,dataCodewordsPerBlock:114},{numBlocks:2,dataCodewordsPerBlock:115}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:19,dataCodewordsPerBlock:46},{numBlocks:4,dataCodewordsPerBlock:47}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:28,dataCodewordsPerBlock:22},{numBlocks:6,dataCodewordsPerBlock:23}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:33,dataCodewordsPerBlock:16},{numBlocks:4,dataCodewordsPerBlock:17}]}]},{infoBits:110734,versionNumber:27,alignmentPatternCenters:[6,34,62,90,118],errorCorrectionLevels:[{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:8,dataCodewordsPerBlock:122},{numBlocks:4,dataCodewordsPerBlock:123}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:22,dataCodewordsPerBlock:45},{numBlocks:3,dataCodewordsPerBlock:46}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:8,dataCodewordsPerBlock:23},{numBlocks:26,dataCodewordsPerBlock:24}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:12,dataCodewordsPerBlock:15},{numBlocks:28,dataCodewordsPerBlock:16}]}]},{infoBits:117786,versionNumber:28,alignmentPatternCenters:[6,26,50,74,98,122],errorCorrectionLevels:[{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:3,dataCodewordsPerBlock:117},{numBlocks:10,dataCodewordsPerBlock:118}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:3,dataCodewordsPerBlock:45},{numBlocks:23,dataCodewordsPerBlock:46}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:4,dataCodewordsPerBlock:24},{numBlocks:31,dataCodewordsPerBlock:25}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:11,dataCodewordsPerBlock:15},{numBlocks:31,dataCodewordsPerBlock:16}]}]},{infoBits:119615,versionNumber:29,alignmentPatternCenters:[6,30,54,78,102,126],errorCorrectionLevels:[{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:7,dataCodewordsPerBlock:116},{numBlocks:7,dataCodewordsPerBlock:117}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:21,dataCodewordsPerBlock:45},{numBlocks:7,dataCodewordsPerBlock:46}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:1,dataCodewordsPerBlock:23},{numBlocks:37,dataCodewordsPerBlock:24}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:19,dataCodewordsPerBlock:15},{numBlocks:26,dataCodewordsPerBlock:16}]}]},{infoBits:126325,versionNumber:30,alignmentPatternCenters:[6,26,52,78,104,130],errorCorrectionLevels:[{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:5,dataCodewordsPerBlock:115},{numBlocks:10,dataCodewordsPerBlock:116}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:19,dataCodewordsPerBlock:47},{numBlocks:10,dataCodewordsPerBlock:48}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:15,dataCodewordsPerBlock:24},{numBlocks:25,dataCodewordsPerBlock:25}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:23,dataCodewordsPerBlock:15},{numBlocks:25,dataCodewordsPerBlock:16}]}]},{infoBits:127568,versionNumber:31,alignmentPatternCenters:[6,30,56,82,108,134],errorCorrectionLevels:[{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:13,dataCodewordsPerBlock:115},{numBlocks:3,dataCodewordsPerBlock:116}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:2,dataCodewordsPerBlock:46},{numBlocks:29,dataCodewordsPerBlock:47}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:42,dataCodewordsPerBlock:24},{numBlocks:1,dataCodewordsPerBlock:25}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:23,dataCodewordsPerBlock:15},{numBlocks:28,dataCodewordsPerBlock:16}]}]},{infoBits:133589,versionNumber:32,alignmentPatternCenters:[6,34,60,86,112,138],errorCorrectionLevels:[{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:17,dataCodewordsPerBlock:115}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:10,dataCodewordsPerBlock:46},{numBlocks:23,dataCodewordsPerBlock:47}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:10,dataCodewordsPerBlock:24},{numBlocks:35,dataCodewordsPerBlock:25}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:19,dataCodewordsPerBlock:15},{numBlocks:35,dataCodewordsPerBlock:16}]}]},{infoBits:136944,versionNumber:33,alignmentPatternCenters:[6,30,58,86,114,142],errorCorrectionLevels:[{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:17,dataCodewordsPerBlock:115},{numBlocks:1,dataCodewordsPerBlock:116}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:14,dataCodewordsPerBlock:46},{numBlocks:21,dataCodewordsPerBlock:47}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:29,dataCodewordsPerBlock:24},{numBlocks:19,dataCodewordsPerBlock:25}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:11,dataCodewordsPerBlock:15},{numBlocks:46,dataCodewordsPerBlock:16}]}]},{infoBits:141498,versionNumber:34,alignmentPatternCenters:[6,34,62,90,118,146],errorCorrectionLevels:[{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:13,dataCodewordsPerBlock:115},{numBlocks:6,dataCodewordsPerBlock:116}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:14,dataCodewordsPerBlock:46},{numBlocks:23,dataCodewordsPerBlock:47}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:44,dataCodewordsPerBlock:24},{numBlocks:7,dataCodewordsPerBlock:25}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:59,dataCodewordsPerBlock:16},{numBlocks:1,dataCodewordsPerBlock:17}]}]},{infoBits:145311,versionNumber:35,alignmentPatternCenters:[6,30,54,78,102,126,150],errorCorrectionLevels:[{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:12,dataCodewordsPerBlock:121},{numBlocks:7,dataCodewordsPerBlock:122}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:12,dataCodewordsPerBlock:47},{numBlocks:26,dataCodewordsPerBlock:48}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:39,dataCodewordsPerBlock:24},{numBlocks:14,dataCodewordsPerBlock:25}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:22,dataCodewordsPerBlock:15},{numBlocks:41,dataCodewordsPerBlock:16}]}]},{infoBits:150283,versionNumber:36,alignmentPatternCenters:[6,24,50,76,102,128,154],errorCorrectionLevels:[{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:6,dataCodewordsPerBlock:121},{numBlocks:14,dataCodewordsPerBlock:122}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:6,dataCodewordsPerBlock:47},{numBlocks:34,dataCodewordsPerBlock:48}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:46,dataCodewordsPerBlock:24},{numBlocks:10,dataCodewordsPerBlock:25}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:2,dataCodewordsPerBlock:15},{numBlocks:64,dataCodewordsPerBlock:16}]}]},{infoBits:152622,versionNumber:37,alignmentPatternCenters:[6,28,54,80,106,132,158],errorCorrectionLevels:[{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:17,dataCodewordsPerBlock:122},{numBlocks:4,dataCodewordsPerBlock:123}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:29,dataCodewordsPerBlock:46},{numBlocks:14,dataCodewordsPerBlock:47}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:49,dataCodewordsPerBlock:24},{numBlocks:10,dataCodewordsPerBlock:25}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:24,dataCodewordsPerBlock:15},{numBlocks:46,dataCodewordsPerBlock:16}]}]},{infoBits:158308,versionNumber:38,alignmentPatternCenters:[6,32,58,84,110,136,162],errorCorrectionLevels:[{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:4,dataCodewordsPerBlock:122},{numBlocks:18,dataCodewordsPerBlock:123}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:13,dataCodewordsPerBlock:46},{numBlocks:32,dataCodewordsPerBlock:47}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:48,dataCodewordsPerBlock:24},{numBlocks:14,dataCodewordsPerBlock:25}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:42,dataCodewordsPerBlock:15},{numBlocks:32,dataCodewordsPerBlock:16}]}]},{infoBits:161089,versionNumber:39,alignmentPatternCenters:[6,26,54,82,110,138,166],errorCorrectionLevels:[{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:20,dataCodewordsPerBlock:117},{numBlocks:4,dataCodewordsPerBlock:118}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:40,dataCodewordsPerBlock:47},{numBlocks:7,dataCodewordsPerBlock:48}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:43,dataCodewordsPerBlock:24},{numBlocks:22,dataCodewordsPerBlock:25}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:10,dataCodewordsPerBlock:15},{numBlocks:67,dataCodewordsPerBlock:16}]}]},{infoBits:167017,versionNumber:40,alignmentPatternCenters:[6,30,58,86,114,142,170],errorCorrectionLevels:[{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:19,dataCodewordsPerBlock:118},{numBlocks:6,dataCodewordsPerBlock:119}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:18,dataCodewordsPerBlock:47},{numBlocks:31,dataCodewordsPerBlock:48}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:34,dataCodewordsPerBlock:24},{numBlocks:34,dataCodewordsPerBlock:25}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:20,dataCodewordsPerBlock:15},{numBlocks:61,dataCodewordsPerBlock:16}]}]}]}),(function(G,y,g){"use strict";Object.defineProperty(y,"__esModule",{value:!0});var p=g(0);function m(o,E,r,a){var F=o.x-E.x+r.x-a.x,d=o.y-E.y+r.y-a.y;if(F===0&&d===0)return{a11:E.x-o.x,a12:E.y-o.y,a13:0,a21:r.x-E.x,a22:r.y-E.y,a23:0,a31:o.x,a32:o.y,a33:1};var D=E.x-r.x,i=a.x-r.x,v=E.y-r.y,A=a.y-r.y,x=D*A-i*v,B=(F*A-i*d)/x,e=(D*d-F*v)/x;return{a11:E.x-o.x+B*E.x,a12:E.y-o.y+B*E.y,a13:B,a21:a.x-o.x+e*a.x,a22:a.y-o.y+e*a.y,a23:e,a31:o.x,a32:o.y,a33:1}}function l(o,E,r,a){var F=m(o,E,r,a);return{a11:F.a22*F.a33-F.a23*F.a32,a12:F.a13*F.a32-F.a12*F.a33,a13:F.a12*F.a23-F.a13*F.a22,a21:F.a23*F.a31-F.a21*F.a33,a22:F.a11*F.a33-F.a13*F.a31,a23:F.a13*F.a21-F.a11*F.a23,a31:F.a21*F.a32-F.a22*F.a31,a32:F.a12*F.a31-F.a11*F.a32,a33:F.a11*F.a22-F.a12*F.a21}}function s(o,E){return{a11:o.a11*E.a11+o.a21*E.a12+o.a31*E.a13,a12:o.a12*E.a11+o.a22*E.a12+o.a32*E.a13,a13:o.a13*E.a11+o.a23*E.a12+o.a33*E.a13,a21:o.a11*E.a21+o.a21*E.a22+o.a31*E.a23,a22:o.a12*E.a21+o.a22*E.a22+o.a32*E.a23,a23:o.a13*E.a21+o.a23*E.a22+o.a33*E.a23,a31:o.a11*E.a31+o.a21*E.a32+o.a31*E.a33,a32:o.a12*E.a31+o.a22*E.a32+o.a32*E.a33,a33:o.a13*E.a31+o.a23*E.a32+o.a33*E.a33}}function c(o,E){for(var r=l({x:3.5,y:3.5},{x:E.dimension-3.5,y:3.5},{x:E.dimension-6.5,y:E.dimension-6.5},{x:3.5,y:E.dimension-3.5}),a=m(E.topLeft,E.topRight,E.alignmentPattern,E.bottomLeft),F=s(a,r),d=p.BitMatrix.createEmpty(E.dimension,E.dimension),D=function(e,C){var t=F.a13*e+F.a23*C+F.a33;return{x:(F.a11*e+F.a21*C+F.a31)/t,y:(F.a12*e+F.a22*C+F.a32)/t}},i=0;i<E.dimension;i++)for(var v=0;v<E.dimension;v++){var A=v+.5,x=i+.5,B=D(A,x);d.set(v,i,o.get(Math.floor(B.x),Math.floor(B.y)))}return{matrix:d,mappingFunction:D}}y.extract=c}),(function(G,y,g){"use strict";Object.defineProperty(y,"__esModule",{value:!0});var p=4,m=.5,l=1.5,s=function(A,x){return Math.sqrt(Math.pow(x.x-A.x,2)+Math.pow(x.y-A.y,2))};function c(A){return A.reduce(function(x,B){return x+B})}function o(A,x,B){var e,C,t,n,k=s(A,x),u=s(x,B),f=s(A,B),M,b,w;return u>=k&&u>=f?(e=[x,A,B],M=e[0],b=e[1],w=e[2]):f>=u&&f>=k?(C=[A,x,B],M=C[0],b=C[1],w=C[2]):(t=[A,B,x],M=t[0],b=t[1],w=t[2]),(w.x-b.x)*(M.y-b.y)-(w.y-b.y)*(M.x-b.x)<0&&(n=[w,M],M=n[0],w=n[1]),{bottomLeft:M,topLeft:b,topRight:w}}function E(A,x,B,e){var C=(c(a(A,B,e,5))/7+c(a(A,x,e,5))/7+c(a(B,A,e,5))/7+c(a(x,A,e,5))/7)/4;if(C<1)throw new Error("Invalid module size");var t=Math.round(s(A,x)/C),n=Math.round(s(A,B)/C),k=Math.floor((t+n)/2)+7;switch(k%4){case 0:k++;break;case 2:k--;break}return{dimension:k,moduleSize:C}}function r(A,x,B,e){var C=[{x:Math.floor(A.x),y:Math.floor(A.y)}],t=Math.abs(x.y-A.y)>Math.abs(x.x-A.x),n,k,u,f;t?(n=Math.floor(A.y),k=Math.floor(A.x),u=Math.floor(x.y),f=Math.floor(x.x)):(n=Math.floor(A.x),k=Math.floor(A.y),u=Math.floor(x.x),f=Math.floor(x.y));for(var M=Math.abs(u-n),b=Math.abs(f-k),w=Math.floor(-M/2),I=n<u?1:-1,h=k<f?1:-1,N=!0,S=n,O=k;S!==u+I;S+=I){var P=t?O:S,T=t?S:O;if(B.get(P,T)!==N&&(N=!N,C.push({x:P,y:T}),C.length===e+1))break;if(w+=b,w>0){if(O===f)break;O+=h,w-=M}}for(var z=[],L=0;L<e;L++)C[L]&&C[L+1]?z.push(s(C[L],C[L+1])):z.push(0);return z}function a(A,x,B,e){var C,t=x.y-A.y,n=x.x-A.x,k=r(A,x,B,Math.ceil(e/2)),u=r(A,{x:A.x-n,y:A.y-t},B,Math.ceil(e/2)),f=k.shift()+u.shift()-1;return(C=u.concat(f)).concat.apply(C,k)}function F(A,x){var B=c(A)/c(x),e=0;return x.forEach(function(C,t){e+=Math.pow(A[t]-C*B,2)}),{averageSize:B,error:e}}function d(A,x,B){try{var e=a(A,{x:-1,y:A.y},B,x.length),C=a(A,{x:A.x,y:-1},B,x.length),t={x:Math.max(0,A.x-A.y)-1,y:Math.max(0,A.y-A.x)-1},n=a(A,t,B,x.length),k={x:Math.min(B.width,A.x+A.y)+1,y:Math.min(B.height,A.y+A.x)+1},u=a(A,k,B,x.length),f=F(e,x),M=F(C,x),b=F(n,x),w=F(u,x),I=Math.sqrt(f.error*f.error+M.error*M.error+b.error*b.error+w.error*w.error),h=(f.averageSize+M.averageSize+b.averageSize+w.averageSize)/4,N=(Math.pow(f.averageSize-h,2)+Math.pow(M.averageSize-h,2)+Math.pow(b.averageSize-h,2)+Math.pow(w.averageSize-h,2))/h;return I+N}catch{return 1/0}}function D(A,x){for(var B=Math.round(x.x);A.get(B,Math.round(x.y));)B--;for(var e=Math.round(x.x);A.get(e,Math.round(x.y));)e++;for(var C=(B+e)/2,t=Math.round(x.y);A.get(Math.round(C),t);)t--;for(var n=Math.round(x.y);A.get(Math.round(C),n);)n++;var k=(t+n)/2;return{x:C,y:k}}function i(A){for(var x=[],B=[],e=[],C=[],t=function(P){for(var T=0,z=!1,L=[0,0,0,0,0],K=function(X){var W=A.get(X,P);if(W===z)T++;else{L=[L[1],L[2],L[3],L[4],T],T=1,z=W;var _=c(L)/7,q=Math.abs(L[0]-_)<_&&Math.abs(L[1]-_)<_&&Math.abs(L[2]-3*_)<3*_&&Math.abs(L[3]-_)<_&&Math.abs(L[4]-_)<_&&!W,V=c(L.slice(-3))/3,x0=Math.abs(L[2]-V)<V&&Math.abs(L[3]-V)<V&&Math.abs(L[4]-V)<V&&W;if(q){var H=X-L[3]-L[4],Y=H-L[2],Q={startX:Y,endX:H,y:P},Z=B.filter(function(U){return Y>=U.bottom.startX&&Y<=U.bottom.endX||H>=U.bottom.startX&&Y<=U.bottom.endX||Y<=U.bottom.startX&&H>=U.bottom.endX&&L[2]/(U.bottom.endX-U.bottom.startX)<l&&L[2]/(U.bottom.endX-U.bottom.startX)>m});Z.length>0?Z[0].bottom=Q:B.push({top:Q,bottom:Q})}if(x0){var $=X-L[4],J=$-L[3],Q={startX:J,y:P,endX:$},Z=C.filter(function(R){return J>=R.bottom.startX&&J<=R.bottom.endX||$>=R.bottom.startX&&J<=R.bottom.endX||J<=R.bottom.startX&&$>=R.bottom.endX&&L[2]/(R.bottom.endX-R.bottom.startX)<l&&L[2]/(R.bottom.endX-R.bottom.startX)>m});Z.length>0?Z[0].bottom=Q:C.push({top:Q,bottom:Q})}}},j=-1;j<=A.width;j++)K(j);x.push.apply(x,B.filter(function(X){return X.bottom.y!==P&&X.bottom.y-X.top.y>=2})),B=B.filter(function(X){return X.bottom.y===P}),e.push.apply(e,C.filter(function(X){return X.bottom.y!==P})),C=C.filter(function(X){return X.bottom.y===P})},n=0;n<=A.height;n++)t(n);x.push.apply(x,B.filter(function(P){return P.bottom.y-P.top.y>=2})),e.push.apply(e,C);var k=x.filter(function(P){return P.bottom.y-P.top.y>=2}).map(function(P){var T=(P.top.startX+P.top.endX+P.bottom.startX+P.bottom.endX)/4,z=(P.top.y+P.bottom.y+1)/2;if(A.get(Math.round(T),Math.round(z))){var L=[P.top.endX-P.top.startX,P.bottom.endX-P.bottom.startX,P.bottom.y-P.top.y+1],K=c(L)/L.length,j=d({x:Math.round(T),y:Math.round(z)},[1,1,3,1,1],A);return{score:j,x:T,y:z,size:K}}}).filter(function(P){return!!P}).sort(function(P,T){return P.score-T.score}).map(function(P,T,z){if(T>p)return null;var L=z.filter(function(j,X){return T!==X}).map(function(j){return{x:j.x,y:j.y,score:j.score+Math.pow(j.size-P.size,2)/P.size,size:j.size}}).sort(function(j,X){return j.score-X.score});if(L.length<2)return null;var K=P.score+L[0].score+L[1].score;return{points:[P].concat(L.slice(0,2)),score:K}}).filter(function(P){return!!P}).sort(function(P,T){return P.score-T.score});if(k.length===0)return null;var u=o(k[0].points[0],k[0].points[1],k[0].points[2]),f=u.topRight,M=u.topLeft,b=u.bottomLeft,w=v(A,e,f,M,b),I=[];w&&I.push({alignmentPattern:{x:w.alignmentPattern.x,y:w.alignmentPattern.y},bottomLeft:{x:b.x,y:b.y},dimension:w.dimension,topLeft:{x:M.x,y:M.y},topRight:{x:f.x,y:f.y}});var h=D(A,f),N=D(A,M),S=D(A,b),O=v(A,e,h,N,S);return O&&I.push({alignmentPattern:{x:O.alignmentPattern.x,y:O.alignmentPattern.y},bottomLeft:{x:S.x,y:S.y},topLeft:{x:N.x,y:N.y},topRight:{x:h.x,y:h.y},dimension:O.dimension}),I.length===0?null:I}y.locate=i;function v(A,x,B,e,C){var t,n,k;try{t=E(e,B,C,A),n=t.dimension,k=t.moduleSize}catch{return null}var u={x:B.x-e.x+C.x,y:B.y-e.y+C.y},f=(s(e,C)+s(e,B))/2/k,M=1-3/f,b={x:e.x+M*(u.x-e.x),y:e.y+M*(u.y-e.y)},w=x.map(function(h){var N=(h.top.startX+h.top.endX+h.bottom.startX+h.bottom.endX)/4,S=(h.top.y+h.bottom.y+1)/2;if(A.get(Math.floor(N),Math.floor(S))){var O=[h.top.endX-h.top.startX,h.bottom.endX-h.bottom.startX,h.bottom.y-h.top.y+1],P=c(O)/O.length,T=d({x:Math.floor(N),y:Math.floor(S)},[1,1,1],A),z=T+s({x:N,y:S},b);return{x:N,y:S,score:z}}}).filter(function(h){return!!h}).sort(function(h,N){return h.score-N.score}),I=f>=15&&w.length?w[0]:b;return{alignmentPattern:I,dimension:n}}})]).default});
`;
  }
});

// api/_lib/qpush/extension-files.js
var extension_files_exports = {};
__export(extension_files_exports, {
  EXTENSION_FILES: () => EXTENSION_FILES
});
var EXTENSION_FILES;
var init_extension_files = __esm({
  "api/_lib/qpush/extension-files.js"() {
    EXTENSION_FILES = {
      "README.md": "IyBMbGFtYXIgY29uIGlQaG9uZSAoZXh0ZW5zacOzbiBkZSBDaHJvbWUsIE1hbmlmZXN0IFYzKQoKU2VsZWNjaW9uYSB1biB0ZWzDqWZvbm8sIHVuIGVubGFjZSBvIHVuIHRleHRvIGVuIENocm9tZSwgY2xpYyBkZXJlY2hvIOKGkiAqKkxsYW1hciBjb24gaVBob25lKiogeSBsbGVnYSBhIGxhIGFwcCBkZWwgaVBob25lLiBTaSBlcyB1biB0ZWzDqWZvbm8sIGFsIHRvY2FyIGxhIG5vdGlmaWNhY2nDs24gYXBhcmVjZSBlbCBib3TDs24gZ3JhbmRlIMKrTGxhbWFywrsuCgojIyBJbnN0YWxhY2nDs24gKG1vZG8gZGVzYXJyb2xsYWRvcikKMS4gRGVzY2FyZ2EgZWwgWklQIGRlc2RlIGxhIHDDoWdpbmEgYC9xcHVzaC9gIGRlIGxhIHdlYiAoYm90w7NuIMKrRGVzY2FyZ2FyIGV4dGVuc2nDs27CuykgeSBkZXNjb21wcsOtbWVsby4gVGFtYmnDqW4gc2lydmUgZXN0YSBjYXJwZXRhIGBjaHJvbWUtZXh0ZW5zaW9uL2AuCjIuIEFicmUgYGNocm9tZTovL2V4dGVuc2lvbnNgIHkgYWN0aXZhICoqTW9kbyBkZSBkZXNhcnJvbGxhZG9yKiouCjMuICoqQ2FyZ2FyIGRlc2NvbXByaW1pZGEqKiB5IGVsaWdlIGxhIGNhcnBldGEgYGxsYW1hci1jb24taXBob25lYCAobyBgY2hyb21lLWV4dGVuc2lvbi9gKS4KNC4gQWJyZSBsYXMgKipPcGNpb25lcyoqIGRlIGxhIGV4dGVuc2nDs24gKGNsaWMgZW4gc3UgaWNvbm8pIHkgcHVsc2EgKipWaW5jdWxhciBpUGhvbmUqKjogYXBhcmVjZSB1biBRUi4KNS4gRW4gZWwgaVBob25lLCBhYnJlIGxhIGFwcCAqKkxsYW1hZGFzIHLDoXBpZGFzKiogKGluc3RhbGFkYSBkZXNkZSBTYWZhcmkgY29uIMKrQcOxYWRpciBhIHBhbnRhbGxhIGRlIGluaWNpb8K7KSwgcHVsc2EgKipFc2NhbmVhciBRUioqIHkgYXB1bnRhIGFsIGPDs2RpZ28uIFF1ZWRhIHZpbmN1bGFkbzsgbm8gaGF5IHF1ZSBlc2NyaWJpciBuaW5nw7puIHRva2VuLgoKKENocm9tZSBubyBwZXJtaXRlIGluc3RhbGFyIGV4dGVuc2lvbmVzIGNvbiB1biBjbGljIGZ1ZXJhIGRlIGxhIENocm9tZSBXZWIgU3RvcmUuKQoKIyMgVXNvCi0gU2VsZWNjaW9uYSB1biB0ZWzDqWZvbm8gKGNvbiBlc3BhY2lvcywgZ3Vpb25lcywgcHVudG9zIG8gcGFyw6ludGVzaXMpIOKGkiBjbGljIGRlcmVjaG8g4oaSICoqTGxhbWFyIGNvbiBpUGhvbmUqKi4KLSBDbGljIGRlcmVjaG8gc29icmUgdW4gZW5sYWNlIGB0ZWw6YCDihpIgaWd1YWwuCi0gU2VsZWNjaW9uYSB1biBlbmxhY2UgbyB1biB0ZXh0byBjdWFscXVpZXJhIOKGkiBpZ3VhbDogbGEgYXBwIGxvIGd1YXJkYSBlbiBsYSBsaXN0YSB5LCBzaSBlcyB1biBlbmxhY2UsIG11ZXN0cmEgwqtBYnJpcsK7LgotIENsaWMgZGVyZWNobyBzb2JyZSB1biBlbmxhY2Ugbm9ybWFsIOKGkiBzZSBsZWUgZXNhIHDDoWdpbmEgeSwgc2kgdGllbmUgdW4gdGVsw6lmb25vLCBzZSBlbnbDrWE7IHNpIG5vLCBzZSBlbnbDrWEgZWwgZW5sYWNlLiBMYSBwcmltZXJhIHZleiBlbiBjYWRhIHNpdGlvIENocm9tZSBwaWRlIHBlcm1pc28gcGFyYSBsZWVybG8uCi0gQXRham8gb3BjaW9uYWw6IGBBbHQrU2hpZnQrTGAgZW52w61hIGxhIHNlbGVjY2nDs24gKHNlIGNhbWJpYSBlbiBgY2hyb21lOi8vZXh0ZW5zaW9ucy9zaG9ydGN1dHNgKS4KLSBFbCByZXN1bHRhZG8gYXBhcmVjZSBjb21vIG5vdGlmaWNhY2nDs24geSBiYWRnZSAoYE9LYCwgYD9gIG5vIHbDoWxpZG8sIGBFUlJgIGVycm9yKS4KCiMjIFBlcm1pc29zCmBjb250ZXh0TWVudXNgLCBgc3RvcmFnZWAsIGBhY3RpdmVUYWJgLCBgc2NyaXB0aW5nYCwgYG5vdGlmaWNhdGlvbnNgIHkgYWNjZXNvIGEgYGNhcGFjZXJvM2QuY29tYCAvIGB3d3cuY2FwYWNlcm8zZC5jb21gLiBPdHJvcyBzaXRpb3Mgc29uIHBlcm1pc29zIG9wY2lvbmFsZXMgcXVlIHNvbG8gc2UgcGlkZW4gYWwgbGVlciB1bmEgcMOhZ2luYSBkZSBvdHJvIGRvbWluaW8gbyBjYW1iaWFyIGxhIFVSTCBiYXNlLgoKTGEgdmluY3VsYWNpw7NuIGNyZWEgdW5hIGNsYXZlIHByb3BpYSBkZSBlc3RhIGluc3RhbGFjacOzbiAoc2UgZ3VhcmRhIGVuIGBjaHJvbWUuc3RvcmFnZWAsIG51bmNhIGVuIGVsIGPDs2RpZ28pLiBMb3MgaWNvbm9zIHNlIHJlZ2VuZXJhbiBjb24gYHB5dGhvbjMgc2NyaXB0cy9xcHVzaC1pY29ucy5weWAuCg==",
      "background.js": "aW1wb3J0IHsgZmluZFBob25lLCBmaW5kUGhvbmVJbkh0bWwsIG5vcm1hbGl6ZVBob25lLCBub3JtYWxpemVCYXNlVXJsIH0gZnJvbSAnLi9waG9uZS5qcyc7Cgpjb25zdCBNRU5VX0lEID0gJ2NhbGwtaXBob25lJzsKCmNocm9tZS5ydW50aW1lLm9uSW5zdGFsbGVkLmFkZExpc3RlbmVyKCgpID0+IHsKICBjaHJvbWUuY29udGV4dE1lbnVzLmNyZWF0ZSh7IGlkOiBNRU5VX0lELCB0aXRsZTogJ0xsYW1hciBjb24gaVBob25lJywgY29udGV4dHM6IFsnc2VsZWN0aW9uJywgJ2xpbmsnXSB9KTsKfSk7CmNocm9tZS5hY3Rpb24ub25DbGlja2VkLmFkZExpc3RlbmVyKCgpID0+IGNocm9tZS5ydW50aW1lLm9wZW5PcHRpb25zUGFnZSgpKTsKCi8vIC0tLS0tLS0tLS0gQXZpc28gZGVsIHJlc3VsdGFkbyAobm90aWZpY2FjacOzbiArIGJhZGdlKSAtLS0tLS0tLS0tCmZ1bmN0aW9uIHJlcG9ydChraW5kLCBtZXNzYWdlKSB7CiAgY29uc3Qgb2sgPSBraW5kID09PSAnb2snOwogIGNocm9tZS5hY3Rpb24uc2V0QmFkZ2VCYWNrZ3JvdW5kQ29sb3IoeyBjb2xvcjogb2sgPyAnIzE2YTM0YScgOiBraW5kID09PSAnaW52YWxpZCcgPyAnI2Q5NzcwNicgOiAnI2RjMjYyNicgfSk7CiAgY2hyb21lLmFjdGlvbi5zZXRCYWRnZVRleHQoeyB0ZXh0OiBvayA/ICdPSycgOiBraW5kID09PSAnaW52YWxpZCcgPyAnPycgOiAnRVJSJyB9KTsKICBzZXRUaW1lb3V0KCgpID0+IGNocm9tZS5hY3Rpb24uc2V0QmFkZ2VUZXh0KHsgdGV4dDogJycgfSksIDUwMDApOwogIGNocm9tZS5ub3RpZmljYXRpb25zLmNyZWF0ZSh7CiAgICB0eXBlOiAnYmFzaWMnLCBpY29uVXJsOiAnaWNvbnMvaWNvbjEyOC5wbmcnLAogICAgdGl0bGU6IG9rID8gJ0VudmlhZG8gYWwgaVBob25lJyA6IGtpbmQgPT09ICdpbnZhbGlkJyA/ICdOw7ptZXJvIG5vIHbDoWxpZG8nIDogJ0Vycm9yIGFsIGVudmlhcicsCiAgICBtZXNzYWdlCiAgfSk7Cn0KCmFzeW5jIGZ1bmN0aW9uIGdldENvbmZpZygpIHsKICBjb25zdCB7IGJhc2VVcmwsIGtleSB9ID0gYXdhaXQgY2hyb21lLnN0b3JhZ2UubG9jYWwuZ2V0KFsnYmFzZVVybCcsICdrZXknXSk7CiAgY29uc3QgYmFzZSA9IG5vcm1hbGl6ZUJhc2VVcmwoYmFzZVVybCk7CiAgaWYgKCFiYXNlIHx8ICFrZXkpIHJldHVybiBudWxsOwogIHJldHVybiB7IGJhc2UsIGtleSB9Owp9Cgphc3luYyBmdW5jdGlvbiBzZW5kKHsgbnVtYmVyLCB0ZXh0LCByYXcsIHNvdXJjZVVybCB9KSB7CiAgY29uc3QgY2ZnID0gYXdhaXQgZ2V0Q29uZmlnKCk7CiAgaWYgKCFjZmcpIHsgcmVwb3J0KCdlcnJvcicsICdQcmltZXJvIHZpbmN1bGEgZWwgaVBob25lOiBhYnJlIGxhcyBvcGNpb25lcyBkZSBsYSBleHRlbnNpw7NuIHkgcHVsc2EgwqtWaW5jdWxhciBpUGhvbmXCuy4nKTsgY2hyb21lLnJ1bnRpbWUub3Blbk9wdGlvbnNQYWdlKCk7IHJldHVybjsgfQogIHRyeSB7CiAgICBjb25zdCByID0gYXdhaXQgZmV0Y2goYCR7Y2ZnLmJhc2V9L2FwaS9jYWxsL3NlbmRgLCB7CiAgICAgIG1ldGhvZDogJ1BPU1QnLAogICAgICBoZWFkZXJzOiB7ICdDb250ZW50LVR5cGUnOiAnYXBwbGljYXRpb24vanNvbicsIEF1dGhvcml6YXRpb246IGBCZWFyZXIgJHtjZmcua2V5fWAgfSwKICAgICAgYm9keTogSlNPTi5zdHJpbmdpZnkoeyBudW1iZXIsIHRleHQsIHJhdywgc291cmNlX3VybDogc291cmNlVXJsIHx8ICcnIH0pCiAgICB9KTsKICAgIGNvbnN0IGRhdGEgPSBhd2FpdCByLmpzb24oKS5jYXRjaCgoKSA9PiAoe30pKTsKICAgIGlmIChyLm9rICYmIGRhdGEub2spIHsKICAgICAgY29uc3Qgd2hhdCA9IGRhdGEua2luZCA9PT0gJ3Bob25lJyA/IGBUZWzDqWZvbm8gJHtkYXRhLm51bWJlcn1gIDogZGF0YS5raW5kID09PSAndXJsJyA/ICdFbmxhY2UnIDogJ1RleHRvJzsKICAgICAgcmV0dXJuIHJlcG9ydCgnb2snLCBgJHt3aGF0fSBlbnZpYWRvLiBNaXJhIGxhIG5vdGlmaWNhY2nDs24gZGVsIGlQaG9uZS5gKTsKICAgIH0KICAgIGlmIChkYXRhLmVycm9yID09PSAnaW52YWxpZF9udW1iZXInKSByZXR1cm4gcmVwb3J0KCdpbnZhbGlkJywgYMKrJHtyYXcgfHwgbnVtYmVyfcK7IG5vIGVzIHVuIHRlbMOpZm9ubyB2w6FsaWRvLmApOwogICAgaWYgKGRhdGEuZXJyb3IgPT09ICd1bmF1dGhvcml6ZWQnKSByZXR1cm4gcmVwb3J0KCdlcnJvcicsICdFc3RhIGV4dGVuc2nDs24geWEgbm8gZXN0w6EgdmluY3VsYWRhLiBWdWVsdmUgYSB2aW5jdWxhciBlbCBpUGhvbmUgZW4gbGFzIG9wY2lvbmVzLicpOwogICAgcmVwb3J0KCdlcnJvcicsIGRhdGEubWVzc2FnZSB8fCBgRWwgc2Vydmlkb3IgcmVzcG9uZGnDsyAke3Iuc3RhdHVzfS5gKTsKICB9IGNhdGNoIHsKICAgIHJlcG9ydCgnZXJyb3InLCAnTm8gc2UgcHVkbyBjb25lY3RhciBjb24gZWwgc2Vydmlkb3IuIFJldmlzYSBsYSBVUkwgZW4gbGFzIG9wY2lvbmVzLicpOwogIH0KfQoKLy8gLS0tLS0tLS0tLSBPYnRlbmNpw7NuIGRlbCB0ZWzDqWZvbm8gLS0tLS0tLS0tLQphc3luYyBmdW5jdGlvbiBwaG9uZUZyb21QYWdlKHVybCwgdGFiKSB7CiAgLy8gRW5sYWNlIGEgbGEgcHJvcGlhIHBlc3Rhw7FhOiBzZSBsZWUgY29uIGFjdGl2ZVRhYiwgc2luIHBlcm1pc29zIGV4dHJhLgogIGlmICh0YWIgJiYgdGFiLmlkICE9IG51bGwgJiYgdGFiLnVybCAmJiB0YWIudXJsLnNwbGl0KCcjJylbMF0gPT09IHVybC5zcGxpdCgnIycpWzBdKSB7CiAgICB0cnkgewogICAgICBjb25zdCBbeyByZXN1bHQgfV0gPSBhd2FpdCBjaHJvbWUuc2NyaXB0aW5nLmV4ZWN1dGVTY3JpcHQoewogICAgICAgIHRhcmdldDogeyB0YWJJZDogdGFiLmlkIH0sCiAgICAgICAgZnVuYzogKCkgPT4gKHsgdGVsczogWy4uLmRvY3VtZW50LnF1ZXJ5U2VsZWN0b3JBbGwoJ2FbaHJlZl49InRlbDoiIGldJyldLm1hcCgoYSkgPT4gYS5nZXRBdHRyaWJ1dGUoJ2hyZWYnKSksIHRleHQ6IGRvY3VtZW50LmJvZHkgPyBkb2N1bWVudC5ib2R5LmlubmVyVGV4dCA6ICcnIH0pCiAgICAgIH0pOwogICAgICBmb3IgKGNvbnN0IHQgb2YgcmVzdWx0LnRlbHMpIHsgY29uc3QgbiA9IG5vcm1hbGl6ZVBob25lKHQpOyBpZiAobikgcmV0dXJuIHsgbiwgcmF3OiB0IH07IH0KICAgICAgcmV0dXJuIGZpbmRQaG9uZShyZXN1bHQudGV4dCk7CiAgICB9IGNhdGNoIHsgLyogc2UgaW50ZW50YSBwb3IgZGVzY2FyZ2EgKi8gfQogIH0KICBjb25zdCBvcmlnaW4gPSBuZXcgVVJMKHVybCkub3JpZ2luICsgJy8qJzsKICAvLyBPdHJhIHDDoWdpbmE6IGhhY2UgZmFsdGEgcGVybWlzbyBkZSBlc2Ugc2l0aW8gKHNlIHBpZGUgdW5hIHZleiwgY29uIGVsIGNsaWMgZGVsIG1lbsO6KS4KICBpZiAoIShhd2FpdCBjaHJvbWUucGVybWlzc2lvbnMuY29udGFpbnMoeyBvcmlnaW5zOiBbb3JpZ2luXSB9KSkpIHsKICAgIGNvbnN0IGdyYW50ZWQgPSBhd2FpdCBjaHJvbWUucGVybWlzc2lvbnMucmVxdWVzdCh7IG9yaWdpbnM6IFtvcmlnaW5dIH0pLmNhdGNoKCgpID0+IGZhbHNlKTsKICAgIGlmICghZ3JhbnRlZCkgdGhyb3cgbmV3IEVycm9yKCdTaW4gcGVybWlzbyBwYXJhIGxlZXIgZXNhIHDDoWdpbmEuJyk7CiAgfQogIGNvbnN0IHIgPSBhd2FpdCBmZXRjaCh1cmwsIHsgY3JlZGVudGlhbHM6ICdvbWl0JywgcmVkaXJlY3Q6ICdmb2xsb3cnIH0pOwogIGlmICghci5vaykgdGhyb3cgbmV3IEVycm9yKGBMYSBww6FnaW5hIHJlc3BvbmRpw7MgJHtyLnN0YXR1c30uYCk7CiAgY29uc3QgaHRtbCA9IChhd2FpdCByLnRleHQoKSkuc2xpY2UoMCwgNDAwMDAwKTsKICByZXR1cm4gZmluZFBob25lSW5IdG1sKGh0bWwpOwp9Cgphc3luYyBmdW5jdGlvbiBoYW5kbGUoeyBsaW5rVXJsLCBzZWxlY3Rpb24sIHBhZ2VVcmwgfSwgdGFiKSB7CiAgdHJ5IHsKICAgIGlmIChsaW5rVXJsICYmIC9edGVsOi9pLnRlc3QobGlua1VybCkpIHsKICAgICAgY29uc3QgbiA9IG5vcm1hbGl6ZVBob25lKGxpbmtVcmwpOwogICAgICBpZiAoIW4pIHJldHVybiByZXBvcnQoJ2ludmFsaWQnLCBgwqske2xpbmtVcmx9wrsgbm8gZXMgdW4gdGVsw6lmb25vIHbDoWxpZG8uYCk7CiAgICAgIHJldHVybiBzZW5kKHsgbnVtYmVyOiBuLCByYXc6IGxpbmtVcmwsIHNvdXJjZVVybDogcGFnZVVybCB9KTsKICAgIH0KICAgIGlmIChsaW5rVXJsICYmIC9eaHR0cHM/Oi9pLnRlc3QobGlua1VybCkpIHsKICAgICAgLy8gRW5sYWNlIG5vcm1hbDogc2kgbGEgcMOhZ2luYSB0aWVuZSB1biB0ZWzDqWZvbm8gc2UgZW52w61hOyBzaSBubywgc2UgZW52w61hIGVsIHByb3BpbyBlbmxhY2UuCiAgICAgIGxldCBoaXQgPSBudWxsOwogICAgICB0cnkgeyBoaXQgPSBhd2FpdCBwaG9uZUZyb21QYWdlKGxpbmtVcmwsIHRhYik7IH0gY2F0Y2ggeyAvKiBzaW4gcGVybWlzbyBvIHNpbiBhY2Nlc286IHNlIGVudsOtYSBlbCBlbmxhY2UgKi8gfQogICAgICByZXR1cm4gaGl0ID8gc2VuZCh7IG51bWJlcjogaGl0Lm4sIHJhdzogaGl0LnJhdywgc291cmNlVXJsOiBsaW5rVXJsIH0pIDogc2VuZCh7IHRleHQ6IGxpbmtVcmwsIHNvdXJjZVVybDogcGFnZVVybCB9KTsKICAgIH0KICAgIGlmIChzZWxlY3Rpb24pIHsKICAgICAgY29uc3QgaGl0ID0gZmluZFBob25lKHNlbGVjdGlvbik7CiAgICAgIGlmIChoaXQpIHJldHVybiBzZW5kKHsgbnVtYmVyOiBoaXQubiwgcmF3OiBoaXQucmF3LCBzb3VyY2VVcmw6IHBhZ2VVcmwgfSk7CiAgICAgIC8vIFNpbiB0ZWzDqWZvbm86IHNlIGVudsOtYSBjb21vIGVubGFjZSBvIGNvbW8gdGV4dG8gKGVsIGlQaG9uZSBsbyBkaXN0aW5ndWUpLgogICAgICByZXR1cm4gc2VuZCh7IHRleHQ6IHNlbGVjdGlvbi50cmltKCkuc2xpY2UoMCwgNTAwKSwgc291cmNlVXJsOiBwYWdlVXJsIH0pOwogICAgfQogICAgcmVwb3J0KCdpbnZhbGlkJywgJ05vIGhheSBuYWRhIHNlbGVjY2lvbmFkby4nKTsKICB9IGNhdGNoIChlKSB7CiAgICByZXBvcnQoJ2Vycm9yJywgZSAmJiBlLm1lc3NhZ2UgPyBlLm1lc3NhZ2UgOiAnTm8gc2UgcHVkbyBlbnZpYXIuJyk7CiAgfQp9CgpjaHJvbWUuY29udGV4dE1lbnVzLm9uQ2xpY2tlZC5hZGRMaXN0ZW5lcigoaW5mbywgdGFiKSA9PiB7CiAgaWYgKGluZm8ubWVudUl0ZW1JZCAhPT0gTUVOVV9JRCkgcmV0dXJuOwogIGhhbmRsZSh7IGxpbmtVcmw6IGluZm8ubGlua1VybCwgc2VsZWN0aW9uOiBpbmZvLnNlbGVjdGlvblRleHQsIHBhZ2VVcmw6IGluZm8ucGFnZVVybCB9LCB0YWIpOwp9KTsKCmNocm9tZS5jb21tYW5kcy5vbkNvbW1hbmQuYWRkTGlzdGVuZXIoYXN5bmMgKGNvbW1hbmQsIHRhYikgPT4gewogIGlmIChjb21tYW5kICE9PSAnc2VuZC1zZWxlY3Rpb24nKSByZXR1cm47CiAgdHJ5IHsKICAgIGNvbnN0IFt0XSA9IHRhYiAmJiB0YWIuaWQgIT0gbnVsbCA/IFt0YWJdIDogYXdhaXQgY2hyb21lLnRhYnMucXVlcnkoeyBhY3RpdmU6IHRydWUsIGN1cnJlbnRXaW5kb3c6IHRydWUgfSk7CiAgICBjb25zdCBbeyByZXN1bHQgfV0gPSBhd2FpdCBjaHJvbWUuc2NyaXB0aW5nLmV4ZWN1dGVTY3JpcHQoeyB0YXJnZXQ6IHsgdGFiSWQ6IHQuaWQgfSwgZnVuYzogKCkgPT4gU3RyaW5nKGdldFNlbGVjdGlvbigpIHx8ICcnKSB9KTsKICAgIGlmICghcmVzdWx0LnRyaW0oKSkgcmV0dXJuIHJlcG9ydCgnaW52YWxpZCcsICdTZWxlY2Npb25hIHByaW1lcm8gdW4gdGVsw6lmb25vLCB1biBlbmxhY2UgbyB1biB0ZXh0by4nKTsKICAgIGhhbmRsZSh7IHNlbGVjdGlvbjogcmVzdWx0LnRyaW0oKSwgcGFnZVVybDogdC51cmwgfSwgdCk7CiAgfSBjYXRjaCB7CiAgICByZXBvcnQoJ2Vycm9yJywgJ05vIHNlIHB1ZG8gbGVlciBsYSBzZWxlY2Npw7NuIGVuIGVzdGEgcMOhZ2luYS4nKTsKICB9Cn0pOwo=",
      "icons/icon128.png": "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",
      "icons/icon16.png": "iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAACQUlEQVR42m2SvY+MURTGf+ec+86M2dldWZZkE0SCVWhkC/wJCn+Br0qlpyARnUqrQ3x0eiqVSGw2ITrEymI3I0RI5uud9733KN4ZMz6Kk3tO8Tzn3Od5BGDh7tY5y1rXLB/uszKpOmIJLAmawEalCTe3lEltQ/rd66tXd9+THXfbZyxr3rcyoXmOukwBqj7zqpcImpxM65gbDHpnZfFOezNoY0nzPKqLhQSZTzZrgjwHjTAbBCJo9JjpNpMi3wqWdEmLnDG4LKAzSFiC4BXZqcN1fnSctfWC7TUFF5NigCVZChZBXQgJYgEH5gMnjmSoAwlefig4uGAsHw6UfefNVqRlgoz0CeqMtgl56Vw8uo1DNegViZm6stxSXmyU7J03ju/PePsxYsqEYCwYEWYzZf3TkEu3v9ApYL4hXDi9i+fvSjbbiW7faQVBSn5rFKatEgGAuRkllDBbE1SgBrS/JwJQ84k7liBM+yyAOqQ0Kq9mTdCYOnsqF5MvqFdi4pNLRAAHiyDOP2BLUhGMB6UC9AYOJvRyrwiSYFMEOpXSMB4yh14/sXKwzpObe3iy2uXksRnef4VHz7o0G4JMgSsiRysmR0cJfPx6yKeO0pir8/mn8vRVQU2qJP4NtqTIyo1vm8FqS+TDmCE26Dtx6DSDUgycpkllXfwDHDNpGOVwSyX6ZXMjs7pJdOYyYWfTaJmw2NT/gcmkYcENiemyrl1ZfJAG/fOWdN3cokScEiTC+B0LpgkPbtFc19Owe/7hrYUHvwBF6zjyoGq/0wAAAABJRU5ErkJggg==",
      "icons/icon48.png": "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",
      "manifest.json": "ewogICJtYW5pZmVzdF92ZXJzaW9uIjogMywKICAibmFtZSI6ICJMbGFtYXIgY29uIGlQaG9uZSIsCiAgInZlcnNpb24iOiAiMS4wLjAiLAogICJkZXNjcmlwdGlvbiI6ICJTZWxlY2Npb25hIHVuIHRlbMOpZm9ubywgdW4gdGV4dG8gY29uIG7Dum1lcm8gbyB1biBlbmxhY2UgeSB0dSBpUGhvbmUgcmVjaWJlIHVuYSBub3RpZmljYWNpw7NuIHBhcmEgbGxhbWFyIGNvbiB1biB0b3F1ZS4iLAogICJtaW5pbXVtX2Nocm9tZV92ZXJzaW9uIjogIjExMCIsCiAgImljb25zIjogeyAiMTYiOiAiaWNvbnMvaWNvbjE2LnBuZyIsICI0OCI6ICJpY29ucy9pY29uNDgucG5nIiwgIjEyOCI6ICJpY29ucy9pY29uMTI4LnBuZyIgfSwKICAiYWN0aW9uIjogeyAiZGVmYXVsdF90aXRsZSI6ICJMbGFtYXIgY29uIGlQaG9uZSAob3BjaW9uZXMpIiwgImRlZmF1bHRfaWNvbiI6IHsgIjE2IjogImljb25zL2ljb24xNi5wbmciLCAiNDgiOiAiaWNvbnMvaWNvbjQ4LnBuZyIgfSB9LAogICJiYWNrZ3JvdW5kIjogeyAic2VydmljZV93b3JrZXIiOiAiYmFja2dyb3VuZC5qcyIsICJ0eXBlIjogIm1vZHVsZSIgfSwKICAib3B0aW9uc191aSI6IHsgInBhZ2UiOiAib3B0aW9ucy5odG1sIiwgIm9wZW5faW5fdGFiIjogdHJ1ZSB9LAogICJwZXJtaXNzaW9ucyI6IFsiY29udGV4dE1lbnVzIiwgInN0b3JhZ2UiLCAiYWN0aXZlVGFiIiwgInNjcmlwdGluZyIsICJub3RpZmljYXRpb25zIl0sCiAgImhvc3RfcGVybWlzc2lvbnMiOiBbImh0dHBzOi8vY2FwYWNlcm8zZC5jb20vKiIsICJodHRwczovL3d3dy5jYXBhY2VybzNkLmNvbS8qIl0sCiAgIm9wdGlvbmFsX2hvc3RfcGVybWlzc2lvbnMiOiBbImh0dHBzOi8vKi8qIiwgImh0dHA6Ly8qLyoiXSwKICAiY29tbWFuZHMiOiB7CiAgICAic2VuZC1zZWxlY3Rpb24iOiB7CiAgICAgICJzdWdnZXN0ZWRfa2V5IjogeyAiZGVmYXVsdCI6ICJBbHQrU2hpZnQrTCIsICJtYWMiOiAiQWx0K1NoaWZ0K0wiIH0sCiAgICAgICJkZXNjcmlwdGlvbiI6ICJFbnZpYXIgbGEgc2VsZWNjacOzbiBhbCBpUGhvbmUiCiAgICB9CiAgfQp9Cg==",
      "options.html": "PCFkb2N0eXBlIGh0bWw+CjxodG1sIGxhbmc9ImVzIj4KPGhlYWQ+CjxtZXRhIGNoYXJzZXQ9InV0Zi04Ij4KPHRpdGxlPkxsYW1hciBjb24gaVBob25lIMK3IE9wY2lvbmVzPC90aXRsZT4KPHN0eWxlPgogIGJvZHl7Zm9udDoxNXB4LzEuNSBzeXN0ZW0tdWksc2Fucy1zZXJpZjttYXgtd2lkdGg6NTYwcHg7bWFyZ2luOjMycHggYXV0bztwYWRkaW5nOjAgMTZweDtjb2xvcjojMTcxYTI2fQogIGgxe21hcmdpbi1ib3R0b206NHB4fQogIGJ1dHRvbnttYXJnaW46MTBweCA4cHggMCAwO3BhZGRpbmc6MTBweCAxOHB4O2JvcmRlcjowO2JvcmRlci1yYWRpdXM6OHB4O2JhY2tncm91bmQ6IzRmNDZlNTtjb2xvcjojZmZmO2ZvbnQ6aW5oZXJpdDtmb250LXdlaWdodDo2MDA7Y3Vyc29yOnBvaW50ZXJ9CiAgYnV0dG9uLnNlY3tiYWNrZ3JvdW5kOiNlNWU3ZjA7Y29sb3I6IzE3MWEyNn0KICBpbnB1dHt3aWR0aDoxMDAlO3BhZGRpbmc6OXB4IDEwcHg7Ym9yZGVyOjFweCBzb2xpZCAjYzljZWRhO2JvcmRlci1yYWRpdXM6OHB4O2ZvbnQ6aW5oZXJpdDtib3gtc2l6aW5nOmJvcmRlci1ib3h9CiAgbGFiZWx7ZGlzcGxheTpibG9jazttYXJnaW46MTRweCAwIDRweDtmb250LXdlaWdodDo2MDB9CiAgc21hbGwsLm11dHtjb2xvcjojNjM2YTgwfQogICNtc2d7bWFyZ2luLXRvcDoxNHB4O2ZvbnQtd2VpZ2h0OjYwMH0ub2t7Y29sb3I6IzBmOWQ2YX0uYmFke2NvbG9yOiNkOTNhM2F9CiAgI3FyYm94e2Rpc3BsYXk6bm9uZTttYXJnaW4tdG9wOjE2cHg7dGV4dC1hbGlnbjpjZW50ZXJ9CiAgI3FyYm94IGltZ3t3aWR0aDoyNDBweDtoZWlnaHQ6MjQwcHg7Ym9yZGVyOjFweCBzb2xpZCAjYzljZWRhO2JvcmRlci1yYWRpdXM6MTJweDtwYWRkaW5nOjhweDtiYWNrZ3JvdW5kOiNmZmZ9CiAgY29kZXtiYWNrZ3JvdW5kOiNlZWYwZjc7cGFkZGluZzozcHggOHB4O2JvcmRlci1yYWRpdXM6NnB4O2ZvbnQtc2l6ZToyMnB4O2xldHRlci1zcGFjaW5nOjNweH0KICBkZXRhaWxze21hcmdpbi10b3A6MjRweH0KPC9zdHlsZT4KPC9oZWFkPgo8Ym9keT4KPGgxPkxsYW1hciBjb24gaVBob25lPC9oMT4KPHAgY2xhc3M9Im11dCI+U2VsZWNjaW9uYSB1biB0ZWzDqWZvbm8sIHVuIGVubGFjZSBvIHVuIHRleHRvIGVuIENocm9tZSwgY2xpYyBkZXJlY2hvIHkgbGxlZ2EgYSBsYSBhcHAgZGVsIGlQaG9uZS48L3A+Cgo8aDI+MS4gVmluY3VsYXIgZWwgaVBob25lPC9oMj4KPHA+QWJyZSBsYSBhcHAgPGI+TGxhbWFkYXMgcsOhcGlkYXM8L2I+IGVuIGVsIGlQaG9uZSwgcHVsc2EgwqtFc2NhbmVhciBRUsK7IHkgYXB1bnRhIGEgZXN0ZSBjw7NkaWdvLjwvcD4KPGJ1dHRvbiBpZD0ibGluayI+VmluY3VsYXIgaVBob25lPC9idXR0b24+CjxidXR0b24gaWQ9InRlc3QiIGNsYXNzPSJzZWMiPkVudmlhciBwcnVlYmE8L2J1dHRvbj4KPGRpdiBpZD0icXJib3giPgogIDxpbWcgaWQ9InFyIiBhbHQ9IlFSIGRlIHZpbmN1bGFjacOzbiI+CiAgPHAgY2xhc3M9Im11dCI+wr9ObyBwdWVkZXMgZXNjYW5lYXI/IEVzY3JpYmUgZW4gbGEgYXBwIGVzdGUgY8OzZGlnbyAodsOhbGlkbyAxMCBtaW51dG9zKTogPGJyPjxjb2RlIGlkPSJjb2RlIj48L2NvZGU+PC9wPgo8L2Rpdj4KPGRpdiBpZD0ibXNnIiByb2xlPSJzdGF0dXMiPjwvZGl2PgoKPGRldGFpbHM+CjxzdW1tYXJ5PkF2YW56YWRvPC9zdW1tYXJ5Pgo8bGFiZWwgZm9yPSJiYXNlIj5VUkwgYmFzZSBkZSBsYSB3ZWI8L2xhYmVsPgo8aW5wdXQgaWQ9ImJhc2UiIHR5cGU9InVybCIgcGxhY2Vob2xkZXI9Imh0dHBzOi8vY2FwYWNlcm8zZC5jb20vcXB1c2giIGF1dG9jb21wbGV0ZT0ib2ZmIj4KPHNtYWxsPlJhw616IG8gc3ViY2FycGV0YSwgc2luIGJhcnJhIGZpbmFsLiBDw6FtYmlhbGEgc29sbyBzaSBtdWV2ZXMgbGEgYXBwIGRlIHJ1dGEuPC9zbWFsbD4KPGRpdj48YnV0dG9uIGlkPSJzYXZlIiBjbGFzcz0ic2VjIj5HdWFyZGFyIFVSTDwvYnV0dG9uPjxidXR0b24gaWQ9InJlc2V0IiBjbGFzcz0ic2VjIj5PbHZpZGFyIHZpbmN1bGFjacOzbjwvYnV0dG9uPjwvZGl2Pgo8L2RldGFpbHM+CjxzY3JpcHQgc3JjPSJvcHRpb25zLmpzIiB0eXBlPSJtb2R1bGUiPjwvc2NyaXB0Pgo8L2JvZHk+CjwvaHRtbD4K",
      "options.js": "aW1wb3J0IHsgbm9ybWFsaXplQmFzZVVybCB9IGZyb20gJy4vcGhvbmUuanMnOwoKY29uc3QgJCA9IChpZCkgPT4gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoaWQpOwpjb25zdCBtc2cgPSAodCwgb2spID0+IHsgJCgnbXNnJykudGV4dENvbnRlbnQgPSB0OyAkKCdtc2cnKS5jbGFzc05hbWUgPSBvayA/ICdvaycgOiAnYmFkJzsgfTsKbGV0IHBvbGwgPSBudWxsOwoKYXN5bmMgZnVuY3Rpb24gYnVuZGxlZEJhc2UoKSB7CiAgLy8gRWwgWklQIGRlc2NhcmdhZG8gZGVzZGUgbGEgd2ViIHRyYWUgY29uZmlnLmpzb24gY29uIGxhIFVSTCBiYXNlLgogIHRyeSB7IGNvbnN0IHIgPSBhd2FpdCBmZXRjaChjaHJvbWUucnVudGltZS5nZXRVUkwoJ2NvbmZpZy5qc29uJykpOyByZXR1cm4gKGF3YWl0IHIuanNvbigpKS5iYXNlVXJsIHx8ICcnOyB9IGNhdGNoIHsgcmV0dXJuICcnOyB9Cn0KCmFzeW5jIGZ1bmN0aW9uIGxvYWQoKSB7CiAgY29uc3QgeyBiYXNlVXJsLCBrZXkgfSA9IGF3YWl0IGNocm9tZS5zdG9yYWdlLmxvY2FsLmdldChbJ2Jhc2VVcmwnLCAna2V5J10pOwogICQoJ2Jhc2UnKS52YWx1ZSA9IGJhc2VVcmwgfHwgYXdhaXQgYnVuZGxlZEJhc2UoKTsKICBpZiAoa2V5KSBhd2FpdCByZWZyZXNoU3RhdHVzKCk7Cn0KCmFzeW5jIGZ1bmN0aW9uIGVuc3VyZUhvc3RQZXJtaXNzaW9uKGJhc2UpIHsKICBjb25zdCBvcmlnaW5zID0gW25ldyBVUkwoYmFzZSkub3JpZ2luICsgJy8qJ107CiAgaWYgKGF3YWl0IGNocm9tZS5wZXJtaXNzaW9ucy5jb250YWlucyh7IG9yaWdpbnMgfSkpIHJldHVybiB0cnVlOwogIHJldHVybiBjaHJvbWUucGVybWlzc2lvbnMucmVxdWVzdCh7IG9yaWdpbnMgfSkuY2F0Y2goKCkgPT4gZmFsc2UpOwp9Cgphc3luYyBmdW5jdGlvbiBiYXNlKCkgewogIGNvbnN0IGIgPSBub3JtYWxpemVCYXNlVXJsKCQoJ2Jhc2UnKS52YWx1ZSk7CiAgaWYgKCFiKSB7IG1zZygnTGEgVVJMIG5vIGVzIHbDoWxpZGEgKHVzYSBodHRwczovLy4uLikuJywgZmFsc2UpOyByZXR1cm4gbnVsbDsgfQogIGlmICghKGF3YWl0IGVuc3VyZUhvc3RQZXJtaXNzaW9uKGIpKSkgeyBtc2coJ0hhY2UgZmFsdGEgcGVybWlzbyBwYXJhIGVzZSBkb21pbmlvLicsIGZhbHNlKTsgcmV0dXJuIG51bGw7IH0KICBhd2FpdCBjaHJvbWUuc3RvcmFnZS5sb2NhbC5zZXQoeyBiYXNlVXJsOiBiIH0pOwogICQoJ2Jhc2UnKS52YWx1ZSA9IGI7CiAgcmV0dXJuIGI7Cn0KCmFzeW5jIGZ1bmN0aW9uIGNhbGwoYiwgcGF0aCwgbWV0aG9kLCBrZXkpIHsKICBjb25zdCByID0gYXdhaXQgZmV0Y2goYCR7Yn0vYXBpL2NhbGwvJHtwYXRofWAsIHsgbWV0aG9kLCBoZWFkZXJzOiBrZXkgPyB7IEF1dGhvcml6YXRpb246IGBCZWFyZXIgJHtrZXl9YCB9IDoge30gfSk7CiAgY29uc3QgZGF0YSA9IGF3YWl0IHIuanNvbigpLmNhdGNoKCgpID0+ICh7fSkpOwogIHJldHVybiB7IG9rOiByLm9rICYmIGRhdGEub2ssIGRhdGEsIHN0YXR1czogci5zdGF0dXMgfTsKfQoKYXN5bmMgZnVuY3Rpb24gcmVmcmVzaFN0YXR1cygpIHsKICBjb25zdCB7IGJhc2VVcmwsIGtleSB9ID0gYXdhaXQgY2hyb21lLnN0b3JhZ2UubG9jYWwuZ2V0KFsnYmFzZVVybCcsICdrZXknXSk7CiAgaWYgKCFiYXNlVXJsIHx8ICFrZXkpIHJldHVybjsKICB0cnkgewogICAgY29uc3QgciA9IGF3YWl0IGNhbGwoYmFzZVVybCwgJ2xpbmsvc3RhdHVzJywgJ0dFVCcsIGtleSk7CiAgICBpZiAoci5zdGF0dXMgPT09IDQwMSkgeyBhd2FpdCBjaHJvbWUuc3RvcmFnZS5sb2NhbC5yZW1vdmUoJ2tleScpOyBtc2coJ0xhIHZpbmN1bGFjacOzbiB5YSBubyBlcyB2w6FsaWRhLiBQdWxzYSDCq1ZpbmN1bGFyIGlQaG9uZcK7LicsIGZhbHNlKTsgcmV0dXJuOyB9CiAgICBpZiAoci5vaykgbXNnKHIuZGF0YS5waG9uZXMgPiAwID8gYFZpbmN1bGFkbyBjb24gJHtyLmRhdGEucGhvbmVzfSBpUGhvbmUke3IuZGF0YS5waG9uZXMgPiAxID8gJ3MnIDogJyd9LmAgOiAnVG9kYXbDrWEgbm8gaGF5IG5pbmfDum4gaVBob25lIHZpbmN1bGFkby4nLCByLmRhdGEucGhvbmVzID4gMCk7CiAgICByZXR1cm4gci5vayA/IHIuZGF0YS5waG9uZXMgOiAwOwogIH0gY2F0Y2ggeyAvKiBzaW4gY29uZXhpw7NuICovIH0KfQoKJCgnbGluaycpLm9uY2xpY2sgPSBhc3luYyAoKSA9PiB7CiAgY29uc3QgYiA9IGF3YWl0IGJhc2UoKTsgaWYgKCFiKSByZXR1cm47CiAgdHJ5IHsKICAgIGNvbnN0IHsga2V5IH0gPSBhd2FpdCBjaHJvbWUuc3RvcmFnZS5sb2NhbC5nZXQoJ2tleScpOwogICAgbGV0IHIgPSBrZXkgPyBhd2FpdCBjYWxsKGIsICdsaW5rL2NvZGUnLCAnUE9TVCcsIGtleSkgOiBudWxsOwogICAgaWYgKCFyIHx8IHIuc3RhdHVzID09PSA0MDEpIHsKICAgICAgciA9IGF3YWl0IGNhbGwoYiwgJ2xpbmsvc3RhcnQnLCAnUE9TVCcpOwogICAgICBpZiAoci5vaykgYXdhaXQgY2hyb21lLnN0b3JhZ2UubG9jYWwuc2V0KHsga2V5OiByLmRhdGEua2V5IH0pOwogICAgfQogICAgaWYgKCFyLm9rKSByZXR1cm4gbXNnKHIuZGF0YS5tZXNzYWdlIHx8IGBFcnJvciAke3Iuc3RhdHVzfWAsIGZhbHNlKTsKICAgICQoJ3FyJykuc3JjID0gJ2RhdGE6aW1hZ2Uvc3ZnK3htbDtjaGFyc2V0PXV0Zi04LCcgKyBlbmNvZGVVUklDb21wb25lbnQoci5kYXRhLnFyKTsKICAgICQoJ2NvZGUnKS50ZXh0Q29udGVudCA9IHIuZGF0YS5jb2RlOwogICAgJCgncXJib3gnKS5zdHlsZS5kaXNwbGF5ID0gJ2Jsb2NrJzsKICAgIG1zZygnRXNjYW5lYSBlbCBRUiBjb24gbGEgYXBwIGRlbCBpUGhvbmXigKYnLCB0cnVlKTsKICAgIGNsZWFySW50ZXJ2YWwocG9sbCk7CiAgICBjb25zdCBzdGFydGVkID0gRGF0ZS5ub3coKTsKICAgIHBvbGwgPSBzZXRJbnRlcnZhbChhc3luYyAoKSA9PiB7CiAgICAgIGNvbnN0IHBob25lcyA9IGF3YWl0IHJlZnJlc2hTdGF0dXMoKTsKICAgICAgaWYgKHBob25lcyA+IDApIHsgY2xlYXJJbnRlcnZhbChwb2xsKTsgJCgncXJib3gnKS5zdHlsZS5kaXNwbGF5ID0gJ25vbmUnOyBtc2coJ+KckyBpUGhvbmUgdmluY3VsYWRvLiBZYSBwdWVkZXMgdXNhciBlbCBjbGljIGRlcmVjaG8gZW4gQ2hyb21lLicsIHRydWUpOyB9CiAgICAgIGVsc2UgaWYgKERhdGUubm93KCkgLSBzdGFydGVkID4gMTAgKiA2MCAqIDEwMDApIHsgY2xlYXJJbnRlcnZhbChwb2xsKTsgbXNnKCdFbCBRUiBjYWR1Y8OzLiBQdWxzYSDCq1ZpbmN1bGFyIGlQaG9uZcK7IG90cmEgdmV6LicsIGZhbHNlKTsgfQogICAgfSwgMjAwMCk7CiAgfSBjYXRjaCB7IG1zZygnTm8gc2UgcHVkbyBjb25lY3Rhci4gUmV2aXNhIGxhIFVSTCBlbiBBdmFuemFkby4nLCBmYWxzZSk7IH0KfTsKCiQoJ3Rlc3QnKS5vbmNsaWNrID0gYXN5bmMgKCkgPT4gewogIGNvbnN0IHsgYmFzZVVybCwga2V5IH0gPSBhd2FpdCBjaHJvbWUuc3RvcmFnZS5sb2NhbC5nZXQoWydiYXNlVXJsJywgJ2tleSddKTsKICBpZiAoIWJhc2VVcmwgfHwgIWtleSkgcmV0dXJuIG1zZygnUHJpbWVybyB2aW5jdWxhIGVsIGlQaG9uZS4nLCBmYWxzZSk7CiAgdHJ5IHsKICAgIGNvbnN0IHIgPSBhd2FpdCBmZXRjaChgJHtiYXNlVXJsfS9hcGkvY2FsbC9zZW5kYCwgeyBtZXRob2Q6ICdQT1NUJywgaGVhZGVyczogeyAnQ29udGVudC1UeXBlJzogJ2FwcGxpY2F0aW9uL2pzb24nLCBBdXRob3JpemF0aW9uOiBgQmVhcmVyICR7a2V5fWAgfSwgYm9keTogSlNPTi5zdHJpbmdpZnkoeyB0ZXh0OiAnUHJ1ZWJhIGRlIExsYW1hciBjb24gaVBob25lJyB9KSB9KTsKICAgIGNvbnN0IGRhdGEgPSBhd2FpdCByLmpzb24oKS5jYXRjaCgoKSA9PiAoe30pKTsKICAgIG1zZyhyLm9rID8gJ1BydWViYSBlbnZpYWRhLiBNaXJhIGVsIGlQaG9uZS4nIDogKGRhdGEubWVzc2FnZSB8fCBgRXJyb3IgJHtyLnN0YXR1c31gKSwgci5vayk7CiAgfSBjYXRjaCB7IG1zZygnTm8gc2UgcHVkbyBjb25lY3Rhci4nLCBmYWxzZSk7IH0KfTsKCiQoJ3NhdmUnKS5vbmNsaWNrID0gYXN5bmMgKCkgPT4geyBpZiAoYXdhaXQgYmFzZSgpKSBtc2coJ1VSTCBndWFyZGFkYS4nLCB0cnVlKTsgfTsKJCgncmVzZXQnKS5vbmNsaWNrID0gYXN5bmMgKCkgPT4geyBhd2FpdCBjaHJvbWUuc3RvcmFnZS5sb2NhbC5yZW1vdmUoJ2tleScpOyBjbGVhckludGVydmFsKHBvbGwpOyAkKCdxcmJveCcpLnN0eWxlLmRpc3BsYXkgPSAnbm9uZSc7IG1zZygnVmluY3VsYWNpw7NuIG9sdmlkYWRhLicsIHRydWUpOyB9OwoKbG9hZCgpOwo=",
      "phone.js": "Ly8gRXh0cmFjY2nDs24geSBub3JtYWxpemFjacOzbiBkZSB0ZWzDqWZvbm9zIChtaXNtYSBsw7NnaWNhIHF1ZSBlbCBzZXJ2aWRvciwgcXVlIHZ1ZWx2ZSBhIHZhbGlkYXIpLgpleHBvcnQgZnVuY3Rpb24gbm9ybWFsaXplUGhvbmUoaW5wdXQsIGNjID0gJzM0JykgewogIGlmIChpbnB1dCA9PSBudWxsKSByZXR1cm4gbnVsbDsKICBsZXQgcyA9IFN0cmluZyhpbnB1dCkudHJpbSgpLnJlcGxhY2UoL150ZWw6L2ksICcnKS5yZXBsYWNlKC9bOyw/I10uKiQvLCAnJyk7CiAgdHJ5IHsgcyA9IGRlY29kZVVSSUNvbXBvbmVudChzKTsgfSBjYXRjaCB7IC8qIHNlIHVzYSB0YWwgY3VhbCAqLyB9CiAgaWYgKCEvXltcZFxzKCkrLlwtwqBdKyQvLnRlc3QocykpIHJldHVybiBudWxsOwogIGxldCBwbHVzID0gcy5zdGFydHNXaXRoKCcrJyk7CiAgbGV0IGQgPSBzLnJlcGxhY2UoL1xEL2csICcnKTsKICBpZiAoIWQpIHJldHVybiBudWxsOwogIGlmICghcGx1cyAmJiBkLnN0YXJ0c1dpdGgoJzAwJykpIHsgcGx1cyA9IHRydWU7IGQgPSBkLnNsaWNlKDIpOyB9CiAgaWYgKCFwbHVzKSB7CiAgICBpZiAoZC5sZW5ndGggPT09IDkgJiYgL15bNjc4OV0vLnRlc3QoZCkpIGQgPSBjYyArIGQ7CiAgICBlbHNlIGlmIChkLnN0YXJ0c1dpdGgoY2MpICYmIGQubGVuZ3RoID09PSA5ICsgY2MubGVuZ3RoKSB7IC8qIHlhIHRyYWUgcHJlZmlqbyAqLyB9CiAgICBlbHNlIHJldHVybiBudWxsOwogIH0KICBpZiAoZC5sZW5ndGggPCA4IHx8IGQubGVuZ3RoID4gMTUgfHwgZFswXSA9PT0gJzAnKSByZXR1cm4gbnVsbDsKICByZXR1cm4gJysnICsgZDsKfQoKY29uc3QgQ0FORElEQVRFID0gLyg/OlwrfDAwKT9cZFtcZFxzKCkuXC3CoF17Nix9XGQvZzsKCi8qKiBQcmltZXIgdGVsw6lmb25vIHbDoWxpZG8gZGVudHJvIGRlIHVuIHRleHRvICh0b2xlcmEgZXNwYWNpb3MsIGd1aW9uZXMsIHB1bnRvcyB5IHBhcsOpbnRlc2lzKS4gUHJpb3JpemEgbG9zIHF1ZSB0cmFlbiBwcmVmaWpvLiAqLwpleHBvcnQgZnVuY3Rpb24gZmluZFBob25lKHRleHQpIHsKICBpZiAoIXRleHQpIHJldHVybiBudWxsOwogIGNvbnN0IGZvdW5kID0gW107CiAgZm9yIChjb25zdCBtIG9mIFN0cmluZyh0ZXh0KS5tYXRjaEFsbChDQU5ESURBVEUpKSB7CiAgICBjb25zdCBuID0gbm9ybWFsaXplUGhvbmUobVswXS50cmltKCkpOwogICAgaWYgKG4pIGZvdW5kLnB1c2goeyBuLCByYXc6IG1bMF0udHJpbSgpLCBwbHVzOiAvXihcK3wwMCkvLnRlc3QobVswXS50cmltKCkpIH0pOwogIH0KICByZXR1cm4gZm91bmQuZmluZCgoZikgPT4gZi5wbHVzKSB8fCBmb3VuZFswXSB8fCBudWxsOwp9CgpleHBvcnQgY29uc3QgbG9va3NMaWtlVXJsID0gKHMpID0+IC9eaHR0cHM/OlwvXC9cUyskL2kudGVzdChTdHJpbmcocyB8fCAnJykudHJpbSgpKTsKCi8qKiBEZSB1biBIVE1MIHNpbiBET006IHByZWZpZXJlIGVubGFjZXMgdGVsOiB5LCBzaSBubyBoYXksIGVsIHRleHRvIHZpc2libGUuICovCmV4cG9ydCBmdW5jdGlvbiBmaW5kUGhvbmVJbkh0bWwoaHRtbCkgewogIGNvbnN0IHRlbHMgPSBbLi4uU3RyaW5nKGh0bWwpLm1hdGNoQWxsKC9ocmVmXHMqPVxzKlsiJ110ZWw6KFteIiddKylbIiddL2dpKV07CiAgZm9yIChjb25zdCBtIG9mIHRlbHMpIHsgY29uc3QgbiA9IG5vcm1hbGl6ZVBob25lKG1bMV0pOyBpZiAobikgcmV0dXJuIHsgbiwgcmF3OiBtWzFdIH07IH0KICBjb25zdCB0ZXh0ID0gU3RyaW5nKGh0bWwpLnJlcGxhY2UoLzwoc2NyaXB0fHN0eWxlKVtcc1xTXSo/PFwvXDE+L2dpLCAnICcpLnJlcGxhY2UoLzxbXj5dKz4vZywgJyAnKS5yZXBsYWNlKC8mbmJzcDsvZywgJyAnKTsKICByZXR1cm4gZmluZFBob25lKHRleHQpOwp9CgovKiogVVJMIGJhc2UgZGUgbGEgY29uZmlndXJhY2nDs246IHNpbiBiYXJyYXMgZmluYWxlcyBuaSBlc3BhY2lvczsgc29sbyBodHRwKHMpLiBEZXZ1ZWx2ZSBudWxsIHNpIG5vIGVzIHbDoWxpZGEuICovCmV4cG9ydCBmdW5jdGlvbiBub3JtYWxpemVCYXNlVXJsKHYpIHsKICB0cnkgewogICAgY29uc3QgdSA9IG5ldyBVUkwoU3RyaW5nKHYpLnRyaW0oKSk7CiAgICBpZiAoIS9eaHR0cHM/OiQvLnRlc3QodS5wcm90b2NvbCkpIHJldHVybiBudWxsOwogICAgcmV0dXJuICh1Lm9yaWdpbiArIHUucGF0aG5hbWUpLnJlcGxhY2UoL1wvKyQvLCAnJyk7CiAgfSBjYXRjaCB7IHJldHVybiBudWxsOyB9Cn0K"
    };
  }
});

// api/_lib/qpush/handler.js
var handler_exports2 = {};
__export(handler_exports2, {
  qpushHandler: () => qpushHandler
});
import webpush2 from "web-push";
import QRCode from "qrcode";
function pageHeaders(res, type, cache) {
  res.setHeader("Content-Type", type);
  res.setHeader("Cache-Control", cache);
  res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("X-Frame-Options", "DENY");
}
async function qpushHandler(req, res, route, deps) {
  const env = deps.env || process.env;
  const base = resolveBase(env, req.query && req.query.b);
  res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
  if (base == null) return res.status(500).json({ ok: false, error: "config", message: "BASE_PATH no es v\xE1lida." });
  if (env.BASE_PATH && req.query && req.query.b != null && resolveBase({}, req.query.b) !== base) {
    return res.status(500).json({ ok: false, error: "config", message: "BASE_PATH no coincide con vercel.json (ejecuta npm run qpush:base)." });
  }
  const path = String(route || "").replace(/^\/+|\/+$/g, "");
  try {
    if (path.startsWith("api/call/")) return await api(req, res, path.slice(9), base, env, deps);
    if (req.method !== "GET" && req.method !== "HEAD") return res.status(405).end();
    if (path === "") {
      pageHeaders(res, "text/html; charset=utf-8", "no-store");
      res.setHeader("Content-Security-Policy", PAGE_CSP);
      if (deps.access) {
        const acc = await deps.access.check(req);
        if (!acc.ok) return res.status(acc.status === 401 ? 401 : 403).send(gatePage(base, acc.status === 401));
      }
      return res.status(200).send(buildHtml(base));
    }
    if (path === "manifest.webmanifest") {
      pageHeaders(res, "application/manifest+json; charset=utf-8", "no-cache");
      return res.status(200).send(JSON.stringify(buildManifest(base)));
    }
    if (path === "sw.js") {
      pageHeaders(res, "text/javascript; charset=utf-8", "no-cache, no-store, must-revalidate");
      res.setHeader("Service-Worker-Allowed", `${base}/`);
      return res.status(200).send(buildServiceWorker(base));
    }
    if (path === "app.js") {
      pageHeaders(res, "text/javascript; charset=utf-8", "no-store");
      return res.status(200).send(buildAppJs(base, env.VAPID_PUBLIC_KEY));
    }
    if (path === "jsqr.js") {
      pageHeaders(res, "text/javascript; charset=utf-8", "public, max-age=86400");
      return res.status(200).send(JSQR_SOURCE);
    }
    if (path === "app.css") {
      pageHeaders(res, "text/css; charset=utf-8", "no-cache");
      return res.status(200).send(CSS);
    }
    if (path === "extension.zip") {
      if (deps.access) {
        const acc = await deps.access.check(req);
        if (!acc.ok) return res.status(acc.status === 401 ? 401 : 403).send("Necesitas entrar con Google en capacero3d.com/qpush/ con una cuenta con acceso.");
      }
      const host = String(req.headers["x-forwarded-host"] || req.headers.host || "").split(",")[0].trim();
      if (!/^[a-z0-9.-]+(:\d+)?$/i.test(host)) return res.status(400).send("Host no v\xE1lido");
      const { EXTENSION_FILES: EXTENSION_FILES2 } = await Promise.resolve().then(() => (init_extension_files(), extension_files_exports));
      const zip = buildExtensionZip(EXTENSION_FILES2, `https://${host}${base}`);
      pageHeaders(res, "application/zip", "no-store");
      res.setHeader("Content-Disposition", 'attachment; filename="llamar-con-iphone.zip"');
      return res.status(200).send(zip);
    }
    const icon2 = /^icons\/([a-z0-9-]+\.png)$/.exec(path);
    if (icon2 && ICONS3[icon2[1]]) {
      pageHeaders(res, "image/png", "public, max-age=86400");
      return res.status(200).send(Buffer.from(ICONS3[icon2[1]], "base64"));
    }
    pageHeaders(res, "text/plain; charset=utf-8", "no-store");
    return res.status(404).send("No encontrado");
  } catch (err) {
    console.error("qpush error:", err && err.message);
    return res.status(500).json({ ok: false, error: "server", message: "Error interno." });
  }
}
function gatePage(base, needLogin) {
  const next = encodeURIComponent(`${base}/`);
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Llamadas r\xE1pidas</title><link rel="stylesheet" href="${base}/app.css"></head><body><main style="padding:24px;max-width:420px;margin:0 auto;text-align:center">
<h1>Llamadas r\xE1pidas</h1>${needLogin ? `<p>Herramienta para miembros del canal. Entra con tu cuenta de Google.</p><p><a href="/api/auth/login?next=${next}">Entrar con Google</a></p>` : '<p>Tu cuenta no tiene acceso a esta herramienta.</p><p><a href="https://www.youtube.com/channel/UCWKLBuYTfVEDwsCFc5GyEOQ/join">Hazte miembro del canal</a></p>'}
</main></body></html>`;
}
function cors(req, res, env) {
  const o = allowedOrigin(req.headers.origin, env);
  if (o) {
    res.setHeader("Access-Control-Allow-Origin", o);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader("Access-Control-Max-Age", "600");
  }
  return o;
}
function body(req) {
  let b = req.body;
  if (typeof b === "string") {
    try {
      b = JSON.parse(b);
    } catch {
      b = null;
    }
  }
  return b && typeof b === "object" ? b : {};
}
function hostOf(req) {
  const host = String(req.headers["x-forwarded-host"] || req.headers.host || "").split(",")[0].trim();
  return /^[a-z0-9.-]+(:\d+)?$/i.test(host) ? host : null;
}
function validSubscription(b) {
  let host;
  try {
    const u = new URL(String(b.endpoint));
    if (u.protocol !== "https:") throw 0;
    host = u.hostname;
  } catch {
    return null;
  }
  const p256dh = String(b.p256dh || ""), auth = String(b.auth || "");
  if (!PUSH_HOSTS.test(host) || String(b.endpoint).length > 600 || !/^[A-Za-z0-9_-]{80,100}$/.test(p256dh) || !/^[A-Za-z0-9_-]{16,32}$/.test(auth)) return null;
  return { endpoint: String(b.endpoint), p256dh, auth };
}
async function api(req, res, action2, base, env, { store, push, access }) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  const origin = cors(req, res, env);
  if (req.method === "OPTIONS") return res.status(origin ? 204 : 403).end();
  const fail = /* @__PURE__ */ __name((e) => res.status(e.status).json({ ok: false, error: e.code, message: e.message }), "fail");
  try {
    const ip = clientIp3(req);
    const adminToken = env.CALL_API_TOKEN;
    const bearer = /* @__PURE__ */ __name(() => {
      const m = /^Bearer\s+(.+)$/i.exec(String(req.headers.authorization || ""));
      return m ? m[1].trim() : "";
    }, "bearer");
    const failAuth = /* @__PURE__ */ __name(async () => {
      await store.addHit("authfail", ip);
      throw new HttpError2(401, "unauthorized", "Clave o c\xF3digo no v\xE1lido.");
    }, "failAuth");
    const checkBlocked = /* @__PURE__ */ __name(async () => {
      if (await store.countHits("authfail", ip, 900) >= 10) throw new HttpError2(429, "rate_limited", "Demasiados intentos. Espera unos minutos.");
    }, "checkBlocked");
    const requireSender = /* @__PURE__ */ __name(async () => {
      await checkBlocked();
      const t = bearer();
      if (!t) await failAuth();
      if (adminToken && safeEq(t, adminToken)) return { linkId: null, admin: true };
      const link2 = await store.linkByKey(sha2562(t));
      if (!link2) await failAuth();
      return { linkId: link2.id, admin: false };
    }, "requireSender");
    const requireDevice = /* @__PURE__ */ __name(async () => {
      await checkBlocked();
      const k = String(req.headers["x-device-key"] || "");
      const dev = k.length >= 20 ? await store.deviceByKey(sha2562(k)) : null;
      if (!dev) await failAuth();
      return dev;
    }, "requireDevice");
    const newCode = /* @__PURE__ */ __name(async (linkId) => {
      const host = hostOf(req);
      if (!host) throw new HttpError2(400, "invalid_host", "Host no v\xE1lido.");
      const code = pairingCode();
      await store.createLinkCode(linkId, sha2562(code), CODE_MINUTES);
      const url = `https://${host}${base}/?link=${code}`;
      const qr2 = await QRCode.toString(url, { type: "svg", margin: 1, errorCorrectionLevel: "M" });
      return { code, url, qr: qr2, expires_in: CODE_MINUTES * 60 };
    }, "newCode");
    if (action2 === "link/start" && req.method === "POST") {
      if (await store.countHits("linkstart", ip, 3600) >= 10) throw new HttpError2(429, "rate_limited", "Demasiadas vinculaciones. Prueba m\xE1s tarde.");
      await store.addHit("linkstart", ip);
      const key = randomKey(32);
      const linkId = await store.createLink(sha2562(key));
      return res.status(200).json({ ok: true, key, ...await newCode(linkId) });
    }
    if (action2 === "link/code" && req.method === "POST") {
      const { linkId, admin } = await requireSender();
      if (admin) throw new HttpError2(400, "invalid_request", "Usa la clave de una extensi\xF3n vinculada.");
      return res.status(200).json({ ok: true, ...await newCode(linkId) });
    }
    if (action2 === "link/status" && req.method === "GET") {
      const { linkId, admin } = await requireSender();
      return res.status(200).json({ ok: true, phones: admin ? null : await store.countPhones(linkId) });
    }
    if (action2 === "link/claim" && req.method === "POST") {
      const b = body(req);
      await checkBlocked();
      const sub = validSubscription(b);
      if (!sub) throw new HttpError2(400, "invalid_subscription", "Suscripci\xF3n no v\xE1lida.");
      const acc = access ? await access.check(req) : null;
      if (acc && !acc.ok) throw new HttpError2(acc.status === 401 ? 401 : 403, acc.status === 401 ? "login_required" : "forbidden", acc.status === 401 ? "Entra con Google en esta app para vincular el iPhone." : "Tu cuenta no tiene acceso a Llamadas r\xE1pidas.");
      const code = String(b.code || "").trim().toUpperCase();
      const linkId = /^[A-Z2-9]{8}$/.test(code) ? await store.consumeLinkCode(sha2562(code)) : null;
      if (!linkId) await failAuth();
      if (access && acc?.userId) await access.bindLink(linkId, acc.userId);
      const deviceKey = randomKey(32);
      await store.upsertSubscription({ ...sub, deviceKeyHash: sha2562(deviceKey), userAgent: clip(req.headers["user-agent"], 300), linkId });
      return res.status(200).json({ ok: true, deviceKey });
    }
    if (action2 === "ping" && req.method === "GET") {
      await requireSender();
      return res.status(200).json({ ok: true });
    }
    if (action2 === "send" && req.method === "POST") {
      const { linkId } = await requireSender();
      if (await store.countHits("send", ip, 60) >= 30) throw new HttpError2(429, "rate_limited", "Demasiados env\xEDos por minuto.");
      await store.addHit("send", ip);
      const b = body(req);
      let kind, number = null, text2 = null;
      if (b.number != null && String(b.number).trim() !== "") {
        number = normalizePhone(b.number);
        if (!number) throw new HttpError2(400, "invalid_number", "El n\xFAmero no es v\xE1lido.");
        kind = "phone";
      } else {
        const t = String(b.text ?? b.raw ?? "").trim().slice(0, 500);
        if (!t) throw new HttpError2(400, "invalid_request", "Falta number o text.");
        number = findPhone(t);
        if (number) kind = "phone";
        else if (isHttpUrl(t)) {
          kind = "url";
          text2 = t;
        } else {
          kind = "text";
          text2 = t;
        }
      }
      const sourceUrl = cleanSourceUrl(b.source_url);
      const itemId = await store.addHistory({ kind, number, raw: kind === "phone" ? clip(b.raw ?? b.text, 200) : text2, sourceUrl, linkId });
      const subs = await store.listSubscriptions(linkId);
      if (!subs.length) throw new HttpError2(409, "no_subscription", "Ning\xFAn iPhone vinculado. Vinc\xFAlalo escaneando el QR desde la app.");
      const fromHost = sourceUrl ? new URL(sourceUrl).host : "";
      const payload = JSON.stringify(kind === "phone" ? { title: `Llamar a ${prettyPhone(number)}`, body: fromHost ? `Desde ${fromHost}. Toca para llamar.` : "Toca para llamar.", number, url: `${base}/?n=${encodeURIComponent(number)}&i=${itemId}` } : { title: kind === "url" ? "Enlace recibido" : "Texto recibido", body: text2.slice(0, 100), url: `${base}/?i=${itemId}` });
      const sender = push || defaultPush(env);
      let sent = 0;
      const dead = [];
      await Promise.all(subs.map(async (s) => {
        try {
          await sender({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload);
          sent++;
        } catch (err) {
          if (err && (err.statusCode === 404 || err.statusCode === 410)) dead.push(s.id);
        }
      }));
      await store.removeSubscriptions(dead);
      if (!sent) throw new HttpError2(502, "push_failed", "El servicio de notificaciones rechaz\xF3 el env\xEDo. Vuelve a vincular el iPhone.");
      return res.status(200).json({ ok: true, kind, number, sent });
    }
    if (action2 === "subscribe" && req.method === "POST") {
      await checkBlocked();
      const t = bearer();
      if (!(t && adminToken && safeEq(t, adminToken))) await failAuth();
      const sub = validSubscription(body(req));
      if (!sub) throw new HttpError2(400, "invalid_subscription", "Suscripci\xF3n no v\xE1lida.");
      const deviceKey = randomKey(32);
      await store.upsertSubscription({ ...sub, deviceKeyHash: sha2562(deviceKey), userAgent: clip(req.headers["user-agent"], 300) });
      return res.status(200).json({ ok: true, deviceKey });
    }
    if (action2 === "history" && req.method === "GET") {
      const dev = await requireDevice();
      return res.status(200).json({ ok: true, items: await store.listHistory(dev.linkId) });
    }
    if (action2 === "delete" && req.method === "POST") {
      const dev = await requireDevice();
      const b = body(req);
      if (b.all === true) await store.deleteHistory(dev.linkId, null);
      else if (/^\d{1,18}$/.test(String(b.id))) await store.deleteHistory(dev.linkId, String(b.id));
      else throw new HttpError2(400, "invalid_request", "Indica id o all.");
      return res.status(200).json({ ok: true });
    }
    throw new HttpError2(/^(ping|send|subscribe|history|delete|link\/(start|code|status|claim))$/.test(action2) ? 405 : 404, "not_found", "Ruta no encontrada.");
  } catch (err) {
    if (err instanceof HttpError2) return fail(err);
    console.error("qpush api error:", err && err.message);
    return res.status(500).json({ ok: false, error: "server", message: "Error interno." });
  }
}
function defaultPush(env) {
  const pub = env.VAPID_PUBLIC_KEY, priv = env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) throw new HttpError2(503, "not_configured", "Faltan VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY.");
  webpush2.setVapidDetails(env.VAPID_SUBJECT || "https://www.capacero3d.com", pub, priv);
  return (sub, payload) => webpush2.sendNotification(sub, payload, { TTL: 600, urgency: "high" });
}
var CODE_MINUTES, PUSH_HOSTS, clientIp3, HttpError2, PAGE_CSP;
var init_handler2 = __esm({
  "api/_lib/qpush/handler.js"() {
    init_core3();
    init_icons();
    init_jsqr_source();
    CODE_MINUTES = 10;
    PUSH_HOSTS = /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com|[a-z0-9.-]+\.push\.apple\.com)$/;
    clientIp3 = /* @__PURE__ */ __name((req) => String(req.headers["x-real-ip"] || req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "desconocida", "clientIp");
    HttpError2 = class extends Error {
      static {
        __name(this, "HttpError");
      }
      constructor(status, code, message) {
        super(message);
        this.status = status;
        this.code = code;
      }
    };
    __name(pageHeaders, "pageHeaders");
    PAGE_CSP = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; media-src 'self' blob:; manifest-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
    __name(qpushHandler, "qpushHandler");
    __name(gatePage, "gatePage");
    __name(cors, "cors");
    __name(body, "body");
    __name(hostOf, "hostOf");
    __name(validSubscription, "validSubscription");
    __name(api, "api");
    __name(defaultPush, "defaultPush");
  }
});

// api/_lib/qpush/store.js
var store_exports2 = {};
__export(store_exports2, {
  pgStore: () => pgStore
});
function pgStore(pool2 = getPool()) {
  return {
    async countHits(kind, ip, seconds) {
      const { rows } = await pool2.query(`SELECT count(*)::int AS n FROM call_hits WHERE kind = $1 AND ($2::text = '' OR ip = $2) AND ts > now() - make_interval(secs => $3)`, [kind, ip, seconds]);
      return rows[0].n;
    },
    async addHit(kind, ip) {
      await pool2.query(`INSERT INTO call_hits (kind, ip) VALUES ($1, $2)`, [kind, ip]);
      await pool2.query(`DELETE FROM call_hits WHERE ts < now() - interval '1 day'`);
    },
    async createPairCode(hash, minutes) {
      await pool2.query(`DELETE FROM call_pair_codes WHERE expires_at < now() - interval '1 hour'`);
      await pool2.query(`INSERT INTO call_pair_codes (code_hash, expires_at) VALUES ($1, now() + make_interval(mins => $2))`, [hash, minutes]);
    },
    /** Consume el código si existe, no ha caducado y no se usó (atómico). */
    async consumePairCode(hash) {
      const { rowCount } = await pool2.query(`UPDATE call_pair_codes SET used_at = now() WHERE code_hash = $1 AND used_at IS NULL AND expires_at > now()`, [hash]);
      return rowCount === 1;
    },
    async upsertSubscription({ endpoint, p256dh, auth, deviceKeyHash, userAgent, linkId = null }) {
      await pool2.query(
        `INSERT INTO call_subscriptions (endpoint, p256dh, auth, device_key_hash, user_agent, link_id) VALUES ($1,$2,$3,$4,$5,$6)
         ON CONFLICT (endpoint) DO UPDATE SET p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth, device_key_hash = EXCLUDED.device_key_hash,
           user_agent = EXCLUDED.user_agent, link_id = COALESCE(EXCLUDED.link_id, call_subscriptions.link_id), last_seen_at = now()`,
        [endpoint, p256dh, auth, deviceKeyHash, userAgent, linkId]
      );
    },
    /** Suscripciones de un link (o todas si linkId es null). */
    async listSubscriptions(linkId = null) {
      const { rows } = linkId == null ? await pool2.query(`SELECT id, endpoint, p256dh, auth FROM call_subscriptions`) : await pool2.query(`SELECT id, endpoint, p256dh, auth FROM call_subscriptions WHERE link_id = $1`, [linkId]);
      return rows;
    },
    async removeSubscriptions(ids) {
      if (ids.length) await pool2.query(`DELETE FROM call_subscriptions WHERE id = ANY($1::bigint[])`, [ids]);
    },
    /** Dispositivo por su clave: devuelve { linkId } (linkId puede ser null en suscripciones antiguas) o null. */
    async deviceByKey(keyHash) {
      const { rows } = await pool2.query(`SELECT link_id FROM call_subscriptions WHERE device_key_hash = $1 LIMIT 1`, [keyHash]);
      return rows[0] ? { linkId: rows[0].link_id == null ? null : String(rows[0].link_id) } : null;
    },
    // ---- Links (extensión) y códigos QR ----
    async createLink(keyHash) {
      const { rows } = await pool2.query(`INSERT INTO call_links (key_hash) VALUES ($1) RETURNING id`, [keyHash]);
      return String(rows[0].id);
    },
    async linkByKey(keyHash) {
      const { rows } = await pool2.query(`UPDATE call_links SET last_used_at = now() WHERE key_hash = $1 RETURNING id`, [keyHash]);
      return rows[0] ? { id: String(rows[0].id) } : null;
    },
    async countPhones(linkId) {
      const { rows } = await pool2.query(`SELECT count(*)::int AS n FROM call_subscriptions WHERE link_id = $1`, [linkId]);
      return rows[0].n;
    },
    async createLinkCode(linkId, codeHash, minutes) {
      await pool2.query(`DELETE FROM call_link_codes WHERE expires_at < now() - interval '1 hour'`);
      await pool2.query(`DELETE FROM call_links WHERE last_used_at IS NULL AND created_at < now() - interval '1 day' AND NOT EXISTS (SELECT 1 FROM call_subscriptions s WHERE s.link_id = call_links.id)`);
      await pool2.query(`INSERT INTO call_link_codes (code_hash, link_id, expires_at) VALUES ($1,$2,now() + make_interval(mins => $3))`, [codeHash, linkId, minutes]);
    },
    /** Consume el código (un solo uso, no caducado) y devuelve el id del link, o null. */
    async consumeLinkCode(codeHash) {
      const { rows } = await pool2.query(`UPDATE call_link_codes SET used_at = now() WHERE code_hash = $1 AND used_at IS NULL AND expires_at > now() RETURNING link_id`, [codeHash]);
      return rows[0] ? String(rows[0].link_id) : null;
    },
    // ---- Historial ----
    async addHistory({ kind, number, raw, sourceUrl, linkId = null }) {
      const { rows } = await pool2.query(`INSERT INTO call_history (kind, number, raw, source_url, link_id) VALUES ($1,$2,$3,$4,$5) RETURNING id`, [kind, number, raw, sourceUrl, linkId]);
      await pool2.query(`DELETE FROM call_history WHERE id NOT IN (SELECT id FROM call_history ORDER BY id DESC LIMIT $1)`, [HISTORY_LIMIT * 5]);
      if (linkId != null) await pool2.query(`DELETE FROM call_history WHERE link_id = $1 AND id NOT IN (SELECT id FROM call_history WHERE link_id = $1 ORDER BY id DESC LIMIT $2)`, [linkId, HISTORY_LIMIT]);
      return String(rows[0].id);
    },
    async listHistory(linkId = null) {
      const { rows } = await pool2.query(
        `SELECT id::text AS id, kind, number, raw, source_url, created_at FROM call_history WHERE link_id IS NOT DISTINCT FROM $1::bigint ORDER BY id DESC LIMIT $2`,
        [linkId, HISTORY_LIMIT]
      );
      return rows;
    },
    async deleteHistory(linkId, id) {
      if (id == null) await pool2.query(`DELETE FROM call_history WHERE link_id IS NOT DISTINCT FROM $1::bigint`, [linkId]);
      else await pool2.query(`DELETE FROM call_history WHERE id = $2::bigint AND link_id IS NOT DISTINCT FROM $1::bigint`, [linkId, id]);
    }
  };
}
var init_store2 = __esm({
  "api/_lib/qpush/store.js"() {
    init_db();
    init_core3();
    __name(pgStore, "pgStore");
  }
});

// api/_lib/newsletter/signupStats.js
var PLACES, FROM_WEB, placeOf, addCounts;
var init_signupStats = __esm({
  "api/_lib/newsletter/signupStats.js"() {
    init_newsletterCopy();
    PLACES = Object.values(SIGNUP_PLACES);
    FROM_WEB = [...SIGNUP_STEPS, "close"];
    placeOf = /* @__PURE__ */ __name((source) => SIGNUP_PLACES[source] || "otro", "placeOf");
    addCounts = /* @__PURE__ */ __name((pool2, items) => pool2.query(
      `INSERT INTO newsletter_stats (day, place, step, hook, n)
   SELECT (now() AT TIME ZONE 'Europe/Madrid')::date, x.place, x.step, x.hook, 1 FROM jsonb_to_recordset($1::jsonb) x(place text, step text, hook text)
   ON CONFLICT (day, place, step, hook) DO UPDATE SET n = newsletter_stats.n + 1`,
      [JSON.stringify(items)]
    ), "addCounts");
  }
});

// api/_lib/emailDomain.js
async function domainReceives(email, fetcher = fetch) {
  try {
    const domain = email.slice(email.lastIndexOf("@") + 1);
    const r = await fetcher(`${DNS}?name=${encodeURIComponent(domain)}&type=MX`, { headers: { Accept: "application/dns-json" }, signal: AbortSignal.timeout(2500) });
    if (!r.ok) return true;
    const { Status, Answer = [] } = await r.json();
    if (Status === 3) return false;
    const mx = Answer.filter((a) => a.type === 15).map((a) => String(a.data).trim());
    return !(mx.length === 1 && /^\d+\s+\.$/.test(mx[0]));
  } catch {
    return true;
  }
}
var DNS, badEmail;
var init_emailDomain = __esm({
  "api/_lib/emailDomain.js"() {
    init_emailCheck();
    DNS = "https://cloudflare-dns.com/dns-query";
    __name(domainReceives, "domainReceives");
    badEmail = /* @__PURE__ */ __name(async (email, fetcher) => Boolean(checkEmail(email)?.sure) || !await domainReceives(email, fetcher), "badEmail");
  }
});

// api/_lib/newsletter/handler.js
var handler_exports3 = {};
__export(handler_exports3, {
  newsletterHandler: () => newsletterHandler,
  purgeRequests: () => purgeRequests
});
import crypto5 from "node:crypto";
function html2(res, title, body2, status = 200, script = "") {
  const scriptSrc = script ? ` script-src 'sha256-${crypto5.createHash("sha256").update(script).digest("base64")}';` : "";
  res.setHeader("Content-Security-Policy", `default-src 'none'; style-src 'unsafe-inline';${scriptSrc} base-uri 'none'; form-action 'self'; frame-ancestors 'none'`);
  res.status(status).setHeader("Content-Type", "text/html; charset=utf-8").send(
    `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>${esc3(title)} \xB7 Capa Cero 3D</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#09090b;color:#f4f4f5;font:16px/1.5 system-ui,sans-serif;padding:20px;box-sizing:border-box}main{max-width:440px;background:#18181b;border:1px solid #27272a;border-radius:16px;padding:28px}h1{font-size:20px;margin:0 0 10px}p{color:#a1a1aa}a{color:#38bdf8}label{display:flex;gap:10px;align-items:center;padding:9px 0;color:#e4e4e7;cursor:pointer}input[type=radio]{width:18px;height:18px;margin:0;accent-color:#0ea5e9}textarea{width:100%;box-sizing:border-box;margin:8px 0 16px;padding:10px 12px;background:#09090b;color:#f4f4f5;border:1px solid #3f3f46;border-radius:10px;font:inherit}button{background:#0ea5e9;color:#04121c;font:inherit;font-weight:600;border:0;padding:11px 18px;border-radius:10px;cursor:pointer}</style></head><body><main><h1>${esc3(title)}</h1>${body2}<p><a href="/">Ir a la web</a></p></main>${script ? `<script>${script}</script>` : ""}</body></html>`
  );
}
async function subscribe(pool2, req, res) {
  if (req.method !== "POST") return res.status(405).json({ ok: false });
  const origin = String(req.headers.origin || "");
  if (!ORIGINS.test(origin)) return res.status(403).json({ ok: false });
  let b = req.body;
  if (typeof b === "string") {
    try {
      b = JSON.parse(b);
    } catch {
      b = null;
    }
  }
  if (!b || typeof b !== "object") return res.status(400).json({ ok: false });
  if (b.website) return res.status(200).json({ ok: true });
  const email = cleanEmail(b.email), name = oneLine(b.name, 80);
  if (!email || !name || b.consent !== true) return res.status(400).json({ ok: false, error: "datos" });
  if (!(Number(b.elapsed) >= 2e3)) return res.status(400).json({ ok: false, error: "robot" });
  if (!mailConfigured()) return res.status(503).json({ ok: false, error: "correo" });
  const ipHash = hmac(clientIp4(req), "newsletter-ip");
  const { rows: recent } = await pool2.query(
    `SELECT count(*) FILTER (WHERE ip_hash = $1 AND created_at > now() - interval '1 hour')::int by_ip,
            count(*) FILTER (WHERE lower(email) = $2 AND created_at > now() - interval '1 day')::int by_email,
            (SELECT count(*) FROM newsletter_requests WHERE created_at > now() - interval '1 hour')::int by_all
     FROM newsletter_requests WHERE created_at > now() - interval '1 day' AND (ip_hash = $1 OR lower(email) = $2)`,
    [ipHash, email]
  );
  if (recent[0].by_ip >= 5 || recent[0].by_all >= 100) return res.status(429).json({ ok: false, error: "limite" });
  if (recent[0].by_email >= 3) return res.status(200).json({ ok: true });
  if (await badEmail(email)) return res.status(400).json({ ok: false, error: "email" });
  const interests = INTERESTS.filter((i) => Array.isArray(b.interests) && b.interests.includes(i));
  const token = randomToken(32), campaign = b.source === CAMPAIGN_SOURCE ? campaignId(b.campaign?.id) : null;
  const { rows } = await pool2.query(
    `INSERT INTO newsletter_requests (email, first_name, interests, source, token_hash, ip_hash, tracking, hook, counted, visit, campaign_id) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
    [email, name, interests, oneLine(b.source, 60) || "web", sha256(token), ipHash, b.tracking === true, LINE_HOOKS.includes(b.hook) ? b.hook : null, b.counted === true, visitId(b.visit?.id), campaign]
  );
  try {
    await sendMail({ to: email, ...confirmEmail(`${MAIL_BASE}/newsletter/confirmar?t=${token}`, { course: interests.includes("curso"), guide: [GUIDE_SOURCE, GUIDE_LINK_SOURCE, CAMPAIGN_SOURCE].includes(b.source) }) });
  } catch (err) {
    console.error("newsletter confirm mail error:", err.message);
    await pool2.query("DELETE FROM newsletter_requests WHERE id = $1", [rows[0].id]);
    return res.status(502).json({ ok: false, error: "correo" });
  }
  await openTrail(pool2, req, b.trail, rows[0].id).catch((err) => console.error("web trail error:", err.message));
  if (campaign && b.counted === true) await countStep(pool2, campaign, "sent", b.campaign.device).catch((err) => console.error("campaign stats error:", err.message));
  if (b.visit) await markVisit(pool2, req, b.visit, "sent").catch((err) => console.error("guide visit error:", err.message));
  return res.status(200).json({ ok: true });
}
async function confirm(pool2, req, res) {
  const token = tokenOf(req);
  const { rows } = await pool2.query(`SELECT * FROM newsletter_requests WHERE token_hash = $1 AND created_at > now() - interval '7 days'`, [sha256(token)]);
  const r = rows[0];
  if (!r) return html2(res, "Enlace caducado", "<p>Este enlace ya no vale. Vuelve a apuntarte desde la web y te enviaremos otro.</p>", 404);
  if (r.confirmed_at) return html2(res, "Suscripci\xF3n confirmada", "<p>Ya hab\xEDas confirmado este correo. No tienes que hacer nada m\xE1s.</p>");
  if (req.method !== "POST") return html2(res, "Confirmando tu suscripci\xF3n\u2026", `<p>Vas a recibir las novedades de Capa Cero 3D en <b>${esc3(r.email)}</b>.</p><p>Si esta p\xE1gina no cambia sola, pulsa el bot\xF3n.</p>${tokenForm("confirmar", token, "Confirmar")}`, 200, AUTO_SUBMIT);
  const { rows: [s] } = await pool2.query(
    `WITH req AS (UPDATE newsletter_requests SET confirmed_at = now() WHERE id = $1 AND confirmed_at IS NULL RETURNING *)
     INSERT INTO subscribers (email, first_name, interests, source, status, consent_marketing, consent_note, consent_at, guide_at, tracking_ok, tracking_note, tracking_at, visit)
     SELECT email, first_name, interests, source, 'active', true, $2, now(), now(), tracking, CASE WHEN tracking THEN $3 END, CASE WHEN tracking THEN now() END, visit FROM req
     ON CONFLICT (lower(email)) DO UPDATE SET status = 'active', receives = true, consent_marketing = true, consent_note = EXCLUDED.consent_note, consent_at = now(), unsubscribed_at = NULL, guide_at = coalesce(subscribers.guide_at, now()),
       tracking_ok = EXCLUDED.tracking_ok, tracking_note = EXCLUDED.tracking_note, tracking_at = EXCLUDED.tracking_at,
       visit = coalesce(EXCLUDED.visit, subscribers.visit),
       first_name = coalesce(subscribers.first_name, EXCLUDED.first_name),
       interests = ARRAY(SELECT DISTINCT unnest(subscribers.interests || EXCLUDED.interests))
     RETURNING id`,
    [r.id, `Formulario web con confirmaci\xF3n por email: \xAB${CONSENT_COPY}\xBB`, `Formulario web: \xAB${CONSENT_COPY}\xBB`]
  );
  const place2 = placeOf(r.source), hook = r.hook || "";
  await addCounts(pool2, ["total", ...r.counted ? ["confirm"] : []].map((step) => ({ place: place2, step, hook }))).catch((err) => console.error("newsletter stats error:", err.message));
  if (s && r.campaign_id) await Promise.all(["total", ...r.counted ? ["confirm"] : []].map((step) => countStep(pool2, r.campaign_id, step))).catch((err) => console.error("campaign stats error:", err.message));
  if (r.visit) await Promise.all([confirmVisit(pool2, r.visit), pool2.query("UPDATE newsletter_requests SET visit = NULL WHERE lower(email) = lower($1)", [r.email])]).catch((err) => console.error("guide visit error:", err.message));
  if (s) await confirmTrail(pool2, r.id, s.id).catch((err) => console.error("web trail error:", err.message));
  const guide2 = s && await enqueue(pool2, "guia1", [s.id]).catch((err) => {
    console.error("newsletter guide error:", err);
    return 0;
  });
  if (guide2) {
    await wake().catch((err) => console.error("newsletter wake error:", err));
    return html2(res, "\xA1Listo! La gu\xEDa va de camino", "<p>Te llega por email en un par de minutos. \xBFNo la ves? Mira en la carpeta de spam.</p>");
  }
  return html2(res, "\xA1Listo, ya est\xE1s dentro!", "<p>Te escribiremos cuando haya novedades. Puedes darte de baja desde cualquier email.</p>");
}
async function rehearseUnsubscribe(pool2, reason, comment) {
  const db = await pool2.connect();
  try {
    await db.query("BEGIN");
    const { rows: [s] } = await db.query(`INSERT INTO subscribers (email, status, consent_marketing) VALUES ('prueba-' || gen_random_uuid() || '@example.invalid', 'active', true) RETURNING id`);
    await unsubscribeById(db, s.id, reason, comment);
    const { rows } = await db.query(`SELECT 1 FROM subscribers s JOIN newsletter_bajas b ON b.subscriber_id = s.id WHERE s.id = $1 AND s.status = 'unsubscribed' AND NOT s.consent_marketing
      AND b.reason IS NOT DISTINCT FROM $2 AND b.comment IS NOT DISTINCT FROM $3`, [s.id, reason, comment]);
    return rows.length === 1;
  } finally {
    await db.query("ROLLBACK").catch(() => {
    });
    db.release();
  }
}
async function unsubscribe(pool2, req, res) {
  const token = tokenOf(req);
  const id = readUnsubToken(token);
  if (!id) return html2(res, "Enlace no v\xE1lido", "<p>Usa el enlace \xABDarme de baja\xBB que aparece al final de cualquiera de nuestros emails.</p>", 404);
  if (req.method !== "POST") return html2(res, "\xBFTe vas?", unsubForm(token));
  const reason = Object.hasOwn(UNSUB_REASONS, String(req.body?.motivo)) ? req.body.motivo : null, comment = oneLine(req.body?.comentario, 500) || null;
  if (id === TEST_ID) {
    if (!await rehearseUnsubscribe(pool2, reason, comment)) throw new Error("la baja de prueba no ha funcionado");
    return html2(res, "La baja funciona", "<p>Este enlace ven\xEDa en un email de prueba, as\xED que no se ha dado de baja a nadie ni se ha guardado el motivo. En los emails de verdad, aqu\xED termina la suscripci\xF3n.</p>");
  }
  await unsubscribeById(pool2, id, reason, comment);
  return html2(res, "Baja hecha", `<p>No recibir\xE1s m\xE1s emails.${reason || comment ? " Gracias por contarme el motivo." : ""} Puedes volver a apuntarte cuando quieras.</p>`);
}
async function opened(pool2, req, res) {
  const id = readTrack(req.query.d);
  if (id && req.method === "GET") await Promise.all([addEvent(pool2, id, "open"), id !== TEST_ID && laterVisit(pool2, id)]).catch((err) => console.error("newsletter open error:", err.message));
  return res.status(200).setHeader("Content-Type", "image/gif").send(PIXEL);
}
async function clicked(pool2, req, res) {
  const url = String(req.query.u || "");
  const id = readTrack(req.query.d, url);
  if (!id || !url.startsWith("https://")) return html2(res, "Enlace no v\xE1lido", "", 404);
  if (req.method === "GET") await addEvent(pool2, id, "click", url.slice(0, 500)).catch((err) => console.error("newsletter click error:", err.message));
  if (req.method === "GET" && id !== TEST_ID) await laterVisit(pool2, id, { got: url === guideLink(), levels: url === JOIN_URL }).catch((err) => console.error("guide visit error:", err.message));
  return res.status(302).setHeader("Location", id === TEST_ID && url === guideLink() ? `${url}&prueba=1` : url).end();
}
async function guide(pool2, req, res) {
  if (!guideKeyOk(req.query.k)) return res.status(302).setHeader("Location", "/guia").end();
  if (req.method === "GET" && !req.query.prueba) await addCounts(pool2, [{ place: "guia", step: "download", hook: "" }]).catch((err) => console.error("newsletter guide error:", err.message));
  return res.status(302).setHeader("Location", `${GUIDE_FILE}?k=${req.query.k}`).end();
}
async function visited(pool2, req, res) {
  if (req.method !== "POST") return res.status(405).end();
  if (!ORIGINS.test(String(req.headers.origin || ""))) return res.status(403).end();
  const b = req.body;
  if (!b || typeof b !== "object" || !visitId(b.id)) return res.status(400).end();
  await markVisit(pool2, req, b, b.step === "fill" ? "fill" : "view");
  return res.status(204).end();
}
async function newsletterHandler(req, res, route, { pool: pool2 }) {
  res.setHeader("Cache-Control", "no-store, private");
  res.setHeader("X-Robots-Tag", "noindex, nofollow");
  res.setHeader("Referrer-Policy", "no-referrer");
  const sub = route.replace(/^newsletter\/?/, "");
  try {
    if (sub === "alta") return await subscribe(pool2, req, res);
    if (sub === "a") return await opened(pool2, req, res);
    if (sub === "c") return await clicked(pool2, req, res);
    if (sub === "visita") return await visited(pool2, req, res);
    if (sub === "guia") return await guide(pool2, req, res);
    if (req.method !== "GET" && req.method !== "POST") return res.status(405).end();
    if (sub === "confirmar") return await confirm(pool2, req, res);
    if (sub === "baja") return await unsubscribe(pool2, req, res);
    return html2(res, "P\xE1gina no encontrada", "", 404);
  } catch (err) {
    console.error("newsletter error:", err);
    return sub === "alta" ? res.status(500).json({ ok: false }) : html2(res, "Algo ha fallado", "<p>Int\xE9ntalo de nuevo en unos minutos.</p>", 500);
  }
}
var clientIp4, AUTO_SUBMIT, tokenOf, tokenForm, unsubscribeById, unsubForm, PIXEL, addEvent, purgeRequests;
var init_handler3 = __esm({
  "api/_lib/newsletter/handler.js"() {
    init_adminSecurity();
    init_mail();
    init_core2();
    init_signupStats();
    init_campaigns();
    init_guide();
    init_guideVisits();
    init_webTrail();
    init_emailDomain();
    init_model();
    init_store();
    init_newsletterCopy();
    init_core();
    init_origins();
    clientIp4 = /* @__PURE__ */ __name((req) => String(req.headers["x-real-ip"] || req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "desconocida", "clientIp");
    AUTO_SUBMIT = "(function(){function go(){if(document.visibilityState!=='visible')return;document.removeEventListener('visibilitychange',go);document.forms[0].submit()}document.addEventListener('visibilitychange',go);go()})()";
    __name(html2, "html");
    __name(subscribe, "subscribe");
    tokenOf = /* @__PURE__ */ __name((req) => String(req.query.t || req.body?.t || ""), "tokenOf");
    tokenForm = /* @__PURE__ */ __name((action2, token, label) => `<form method="post" action="/newsletter/${action2}"><input type="hidden" name="t" value="${esc3(token)}"><button>${label}</button></form>`, "tokenForm");
    __name(confirm, "confirm");
    unsubscribeById = /* @__PURE__ */ __name((db, id, reason = null, comment = null) => db.query(
      `WITH u AS (UPDATE subscribers SET status = 'unsubscribed', consent_marketing = false, tracking_ok = false, visit = NULL, unsubscribed_at = now() WHERE id = $1 AND status <> 'unsubscribed' RETURNING id),
   trail AS (DELETE FROM web_trails t USING u WHERE t.subscriber_id = u.id),
   why AS (INSERT INTO newsletter_bajas (subscriber_id, reason, comment) SELECT id, $2, $3 FROM u)
   INSERT INTO email_events (delivery_id, type) SELECT d.id, 'unsub' FROM u JOIN email_deliveries d ON d.subscriber_id = u.id AND d.status = 'sent' ORDER BY d.attempted_at DESC LIMIT 1`,
      [id, reason, comment]
    ), "unsubscribeById");
    __name(rehearseUnsubscribe, "rehearseUnsubscribe");
    unsubForm = /* @__PURE__ */ __name((token) => `<p>Si te das de baja, dejar\xE1s de recibir los trucos y los avisos de v\xEDdeos nuevos. Antes de irte, \xBFme cuentas por qu\xE9? Me ayuda a mejorar. Es opcional.</p>
<form method="post" action="/newsletter/baja"><input type="hidden" name="t" value="${esc3(token)}">${Object.entries(UNSUB_REASONS).map(([k, v]) => `<label><input type="radio" name="motivo" value="${k}">${v}</label>`).join("")}
<textarea name="comentario" rows="2" maxlength="500" aria-label="Cu\xE9ntame m\xE1s" placeholder="Cu\xE9ntame m\xE1s, si quieres"></textarea><button>Darme de baja</button></form>`, "unsubForm");
    __name(unsubscribe, "unsubscribe");
    PIXEL = Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64");
    addEvent = /* @__PURE__ */ __name((pool2, id, type, url = null) => pool2.query(
      `INSERT INTO email_events (delivery_id, type, url) SELECT d.id, $2, $3 FROM email_deliveries d JOIN subscribers s ON s.id = d.subscriber_id AND s.tracking_ok WHERE d.id = $1
     AND NOT EXISTS (SELECT 1 FROM email_events WHERE delivery_id = $1 AND type = $2 AND url IS NOT DISTINCT FROM $3 AND at > now() - interval '1 minute')`,
      [id, type, url]
    ), "addEvent");
    __name(opened, "opened");
    __name(clicked, "clicked");
    __name(guide, "guide");
    __name(visited, "visited");
    __name(newsletterHandler, "newsletterHandler");
    purgeRequests = /* @__PURE__ */ __name((pool2) => pool2.query(`DELETE FROM newsletter_requests WHERE created_at < now() - interval '30 days'`), "purgeRequests");
  }
});

// api/admin.js
init_db();
init_adminSecurity();
import crypto6 from "crypto";
import QRCode2 from "qrcode";

// api/_lib/adminSession.js
init_adminSecurity();
var COOKIE = "__Host-cc_admin";
async function getSession(pool2, req) {
  const token = parseCookies(req.headers.cookie)[COOKIE];
  if (!token || token.length < 30) return null;
  const { rows } = await pool2.query(
    `SELECT s.id, s.admin_id, u.email FROM admin_sessions s JOIN admin_users u ON u.id = s.admin_id
     WHERE s.token_hash = $1 AND s.revoked_at IS NULL AND s.expires_at > now()`,
    [sha256(token)]
  );
  if (!rows[0]) return null;
  return { id: rows[0].id, adminId: rows[0].admin_id, email: rows[0].email, token, csrf: csrfFor(token) };
}
__name(getSession, "getSession");
function sameOrigin(req) {
  const host = req.headers.host;
  const src = req.headers.origin || req.headers.referer;
  if (!src) return false;
  try {
    return new URL(src).host === host;
  } catch {
    return false;
  }
}
__name(sameOrigin, "sameOrigin");

// src/utils/videoFilter.js
function normalizeSearchString(str) {
  if (!str) return "";
  return String(str).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/#\d+/g, " ").replace(/[^\w\s]/g, " ").replace(/\s+/g, " ").trim();
}
__name(normalizeSearchString, "normalizeSearchString");
var SYNONYMS = [
  ["stringing", "hilo", "hilos", "retraccion", "retracciones"],
  ["boquilla", "boquillas", "nozzle", "nozzles"],
  ["atasco", "atascos", "atascado", "atascada"],
  ["soporte", "soportes", "support", "supports"],
  ["laminador", "laminar", "laminado", "slicer"],
  ["relleno", "rellenos", "infill"],
  ["planchado", "alisado", "ironing"],
  ["calibrar", "calibracion", "calibrado", "calibration"],
  ["tolerancia", "tolerancias", "holgura", "holguras"],
  ["rosca", "roscas", "tornillo", "tornillos"],
  ["humedad", "secar", "secado", "secador"],
  ["litofania", "litofanias", "lithophane"],
  ["regalo", "regalos", "regalar", "navidad"],
  ["purga", "desperdicio", "poop"]
];
function getEquivalentTerms(token) {
  const norm3 = normalizeSearchString(token);
  if (!norm3) return [];
  const equivalents = /* @__PURE__ */ new Set([norm3]);
  if (norm3 === "bambustudio" || norm3 === "bambu" || norm3 === "studio" || norm3 === "bambulab") {
    equivalents.add("bambu");
    equivalents.add("studio");
    equivalents.add("bambustudio");
    equivalents.add("bambulab");
  }
  if (norm3 === "fusion" || norm3 === "fusion360" || norm3 === "360") {
    equivalents.add("fusion");
    equivalents.add("360");
    equivalents.add("fusion 360");
    equivalents.add("fusion360");
  }
  if (norm3 === "ams" || norm3 === "multicolor" || norm3 === "multi") {
    equivalents.add("ams");
    equivalents.add("multicolor");
  }
  if (norm3 === "scarf" || norm3 === "costura" || norm3 === "costuras") {
    equivalents.add("scarf");
    equivalents.add("costura");
    equivalents.add("costuras");
  }
  if (norm3 === "pei" || norm3 === "placa" || norm3 === "adherencia" || norm3 === "warping") {
    equivalents.add("pei");
    equivalents.add("placa");
    equivalents.add("adherencia");
    equivalents.add("warping");
  }
  SYNONYMS.filter((group) => group.includes(norm3)).forEach((group) => group.forEach((term) => equivalents.add(term)));
  return Array.from(equivalents);
}
__name(getEquivalentTerms, "getEquivalentTerms");
function filterVideos(videos = [], {
  searchQuery = "",
  activeCategory = "Todos",
  activeSortFilter = "newest"
} = {}) {
  if (!Array.isArray(videos)) return [];
  const rawQuery = (searchQuery || "").trim();
  const normQuery = normalizeSearchString(rawQuery);
  const queryTokens = normQuery ? normQuery.replace(/\ba1 mini\b/, "a1").split(" ").filter(Boolean) : [];
  let result = videos.filter((video) => {
    if (!normQuery || queryTokens.length === 0) return true;
    const corpus = normalizeSearchString(
      `${video.title || ""} ${video.description || ""} ${video.category || ""} ${video.consejoClave || ""} ${video.slug || ""}`
    );
    if (corpus.includes(normQuery)) return true;
    const allTokensMatch = queryTokens.every((token) => {
      const equivalents = getEquivalentTerms(token);
      return equivalents.some((eq) => corpus.includes(eq));
    });
    return allTokensMatch;
  });
  if (activeCategory && activeCategory !== "Todos") {
    const normCategory = normalizeSearchString(activeCategory);
    result = result.filter((v) => normalizeSearchString(v.category) === normCategory);
  }
  const published = result.filter((v) => !v.isScheduled);
  const scheduled = result.filter((v) => v.isScheduled);
  if (activeSortFilter === "popular") {
    published.sort((a, b) => (b.views || 0) - (a.views || 0) || (b.likes || 0) - (a.likes || 0));
    scheduled.sort((a, b) => (b.views || 0) - (a.views || 0) || (b.likes || 0) - (a.likes || 0));
  } else {
    published.sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime());
    scheduled.sort((a, b) => new Date(a.publishedAt).getTime() - new Date(b.publishedAt).getTime());
  }
  return [...published, ...scheduled];
}
__name(filterVideos, "filterVideos");

// api/_lib/searchGaps.js
function searchesWithoutResults(searches, videos, limit = 5) {
  const list = videos.map((v) => ({
    title: v.title,
    description: v.description,
    slug: v.slug,
    consejoClave: v.key_tip,
    category: v.category || "Bambu Studio"
  }));
  const totals = /* @__PURE__ */ new Map();
  for (const { term, sessions } of searches) {
    const key = normalizeSearchString(term);
    if (key.length < 3) continue;
    totals.set(key, (totals.get(key) || 0) + Number(sessions || 0));
  }
  return [...totals].map(([term, sessions]) => ({ term, sessions })).filter(({ term }) => filterVideos(list, { searchQuery: term }).length === 0).sort((a, b) => b.sessions - a.sessions || a.term.localeCompare(b.term)).slice(0, limit);
}
__name(searchesWithoutResults, "searchesWithoutResults");

// api/_lib/youtube.js
var CHANNEL_ID = "UCWKLBuYTfVEDwsCFc5GyEOQ";
var UPLOADS_PLAYLIST_ID = "UU" + CHANNEL_ID.slice(2);
var MEMBERS_PLAYLIST_ID = "UUMO" + CHANNEL_ID.slice(2);
var COURSE_PLAYLISTS = [{ playlistId: "PLx_NFEfuEgOs2zMG5wlSo-qLIj_SSrlJV", category: "Curso BambuStudio" }];
var SHORT_MAX_SECONDS = 180;
var TOPICS = [
  ["Grabado L\xE1ser", /\b(laser|algolaser)\b/],
  ["Multicolor y AMS", /\b(ams|multicolor|purga|p3c|h3c)\b/],
  ["Perfiles y Calibraci\xF3n", /\b(soportes|costuras?|calibra\w*|perfil(es)?|primera capa|warping)\b/],
  ["Modelado 3D", /\b(model(ar|ado|ando|os?)|mallas?|logos?|logotipos?|textos?|bocetos?|llaveros?|disen(o|a|ar|ando)|cad|solidcraft|hi3d|tolerancias?)\b/]
];
function categoryFromTitle(title) {
  const t = String(title || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  if (/\bfusion ?360\b/.test(t)) return "Fusion 360";
  const found = TOPICS.filter(([, re]) => re.test(t));
  if (found.length) return found.length === 1 ? found[0][0] : null;
  return /\btrucos?\b/.test(t) ? "Trucos R\xE1pidos" : null;
}
__name(categoryFromTitle, "categoryFromTitle");
async function isShortVideo(id, seconds) {
  if (!(seconds > 0 && seconds <= SHORT_MAX_SECONDS)) return false;
  try {
    const res = await fetch(`https://www.youtube.com/shorts/${id}`, { method: "HEAD", redirect: "manual", signal: AbortSignal.timeout(5e3) });
    if (res.status === 200) return true;
    if (res.status >= 300 && res.status < 400) return false;
  } catch {
  }
  return seconds <= 60;
}
__name(isShortVideo, "isShortVideo");
function cleanVideoTitle(t) {
  return String(t || "").replace(/\s*copiar t[ií]tulo\s*$/i, "").replace(/\s{2,}/g, " ").trim();
}
__name(cleanVideoTitle, "cleanVideoTitle");
function fixChannelHandle(text2) {
  return String(text2 || "").replace(/(?<![\w./])@capacero3d(?![\w-])/gi, "@capacero0");
}
__name(fixChannelHandle, "fixChannelHandle");
function generateSlug(title) {
  let s = String(title || "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/#\d+/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  if (s.length > 70) s = s.slice(0, 70).replace(/-[^-]*$/, "");
  return s || "video";
}
__name(generateSlug, "generateSlug");
function parseIsoDuration(iso) {
  const m = String(iso || "").match(/P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!m) return { seconds: 0, label: null };
  const h = parseInt(m[2] || 0, 10) + parseInt(m[1] || 0, 10) * 24;
  const min = parseInt(m[3] || 0, 10);
  const sec = parseInt(m[4] || 0, 10);
  const label = h > 0 ? `${h}:${String(min).padStart(2, "0")}:${String(sec).padStart(2, "0")}` : `${min}:${String(sec).padStart(2, "0")}`;
  return { seconds: h * 3600 + min * 60 + sec, label };
}
__name(parseIsoDuration, "parseIsoDuration");
async function fetchMembersOnlyIds(apiKey) {
  try {
    const res = await fetch(`https://www.googleapis.com/youtube/v3/playlistItems?part=contentDetails&playlistId=${MEMBERS_PLAYLIST_ID}&maxResults=50&key=${apiKey}`, { signal: AbortSignal.timeout(8e3) });
    if (res.status === 404) return /* @__PURE__ */ new Set();
    if (!res.ok) return null;
    return new Set(((await res.json()).items || []).map((i) => i.contentDetails?.videoId).filter(Boolean));
  } catch {
    return null;
  }
}
__name(fetchMembersOnlyIds, "fetchMembersOnlyIds");
async function fetchPlaylistIds(playlistId, apiKey) {
  const ids = /* @__PURE__ */ new Set();
  let page2 = "";
  do {
    const res = await fetch(`https://www.googleapis.com/youtube/v3/playlistItems?part=contentDetails&playlistId=${playlistId}&maxResults=50${page2 && `&pageToken=${page2}`}&key=${apiKey}`, { signal: AbortSignal.timeout(8e3) });
    if (!res.ok) throw new Error(`YouTube playlistItems HTTP ${res.status}`);
    const data = await res.json();
    for (const i of data.items || []) if (i.contentDetails?.videoId) ids.add(i.contentDetails.videoId);
    page2 = data.nextPageToken || "";
  } while (page2);
  return ids;
}
__name(fetchPlaylistIds, "fetchPlaylistIds");
async function fetchCandidatesApi(apiKey, extraIds = []) {
  const listUrl = `https://www.googleapis.com/youtube/v3/playlistItems?part=contentDetails&playlistId=${UPLOADS_PLAYLIST_ID}&maxResults=25&key=${apiKey}`;
  const listRes = await fetch(listUrl, { signal: AbortSignal.timeout(8e3) });
  if (!listRes.ok) throw new Error(`YouTube playlistItems HTTP ${listRes.status}`);
  const ids = [.../* @__PURE__ */ new Set([...((await listRes.json()).items || []).map((i) => i.contentDetails?.videoId).filter(Boolean), ...extraIds.slice(0, 25)])];
  if (ids.length === 0) return [];
  const vidUrl = `https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails,statistics,liveStreamingDetails,status&id=${ids.join(",")}&key=${apiKey}`;
  const vidRes = await fetch(vidUrl, { signal: AbortSignal.timeout(8e3) });
  if (!vidRes.ok) throw new Error(`YouTube videos HTTP ${vidRes.status}`);
  const items = (await vidRes.json()).items || [];
  return Promise.all(items.filter(isPublicItem).map(async (item2) => {
    const dur = parseIsoDuration(item2.contentDetails?.duration);
    const live2 = item2.liveStreamingDetails || {};
    const upcoming2 = item2.snippet?.liveBroadcastContent === "upcoming";
    return {
      id: item2.id,
      title: cleanVideoTitle(item2.snippet?.title),
      description: fixChannelHandle(item2.snippet?.description),
      publishedAt: live2.scheduledStartTime && upcoming2 ? live2.scheduledStartTime : item2.snippet?.publishedAt,
      duration: dur.label,
      durationSeconds: dur.seconds,
      views: parseInt(item2.statistics?.viewCount || 0, 10),
      likes: parseInt(item2.statistics?.likeCount || 0, 10),
      comments: parseInt(item2.statistics?.commentCount || 0, 10),
      isScheduled: upcoming2,
      isShort: await isShortVideo(item2.id, dur.seconds)
    };
  }));
}
__name(fetchCandidatesApi, "fetchCandidatesApi");
var isPublicItem = /* @__PURE__ */ __name((item2) => item2.status?.privacyStatus === "public", "isPublicItem");
async function fetchPublicVideos(ids, apiKey) {
  const out = /* @__PURE__ */ new Map();
  for (let i = 0; i < ids.length; i += 50) {
    const url = `https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics,status&id=${ids.slice(i, i + 50).join(",")}&key=${apiKey}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(8e3) });
    if (!res.ok) throw new Error(`YouTube videos HTTP ${res.status}`);
    const { items } = await res.json();
    if (!Array.isArray(items)) throw new Error("YouTube videos: respuesta sin lista");
    for (const item2 of items.filter(isPublicItem)) {
      out.set(item2.id, {
        description: fixChannelHandle(item2.snippet?.description),
        views: parseInt(item2.statistics?.viewCount || 0, 10),
        likes: parseInt(item2.statistics?.likeCount || 0, 10),
        comments: parseInt(item2.statistics?.commentCount || 0, 10),
        isScheduled: item2.snippet?.liveBroadcastContent === "upcoming"
      });
    }
  }
  return out;
}
__name(fetchPublicVideos, "fetchPublicVideos");
async function fetchCandidatesRss() {
  const res = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${CHANNEL_ID}`, { signal: AbortSignal.timeout(8e3) });
  if (!res.ok) throw new Error(`RSS HTTP ${res.status}`);
  const xml = await res.text();
  return [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map(([, entry]) => {
    const id = (entry.match(/<yt:videoId>([^<]+)<\/yt:videoId>/) || [])[1];
    const title = (entry.match(/<title>([^<]*)<\/title>/) || [])[1] || "";
    const published = (entry.match(/<published>([^<]+)<\/published>/) || [])[1] || null;
    const href = (entry.match(/<link[^>]+href="([^"]+)"/) || [])[1] || "";
    const decoded = title.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
    return { id, title: cleanVideoTitle(decoded), description: "", publishedAt: published, duration: null, durationSeconds: 0, views: 0, likes: 0, comments: 0, isScheduled: false, isShort: href.includes("/shorts/") };
  }).filter((v) => v.id);
}
__name(fetchCandidatesRss, "fetchCandidatesRss");
function extractYoutubeId(input) {
  const s = String(input || "").trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;
  let u;
  try {
    u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^www\.|^m\./, "");
  let id = null;
  if (host === "youtu.be") id = u.pathname.split("/")[1];
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    if (u.pathname === "/watch") id = u.searchParams.get("v");
    else {
      const m = u.pathname.match(/^\/(?:shorts|embed|live|v)\/([^/?]+)/);
      id = m && m[1];
    }
  }
  return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
}
__name(extractYoutubeId, "extractYoutubeId");
function decodeEntities(t) {
  return String(t || "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
}
__name(decodeEntities, "decodeEntities");
async function fetchVideoById(id) {
  const apiKey = process.env.YOUTUBE_API_KEY;
  if (apiKey) {
    const res2 = await fetch(`https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails,statistics,liveStreamingDetails,status&id=${id}&key=${apiKey}`, { signal: AbortSignal.timeout(8e3) });
    if (!res2.ok) throw new Error(`YouTube videos HTTP ${res2.status}`);
    const item2 = ((await res2.json()).items || [])[0];
    if (!item2 || !isPublicItem(item2)) return null;
    const dur = parseIsoDuration(item2.contentDetails?.duration);
    const live2 = item2.liveStreamingDetails || {};
    const upcoming2 = item2.snippet?.liveBroadcastContent === "upcoming";
    return {
      id,
      title: cleanVideoTitle(item2.snippet?.title),
      description: fixChannelHandle(item2.snippet?.description),
      publishedAt: live2.scheduledStartTime && upcoming2 ? live2.scheduledStartTime : item2.snippet?.publishedAt,
      duration: dur.label,
      durationSeconds: dur.seconds,
      views: parseInt(item2.statistics?.viewCount || 0, 10),
      likes: parseInt(item2.statistics?.likeCount || 0, 10),
      comments: parseInt(item2.statistics?.commentCount || 0, 10),
      isScheduled: upcoming2,
      isShort: await isShortVideo(id, dur.seconds)
    };
  }
  const res = await fetch(`https://www.youtube.com/watch?v=${id}&hl=es`, { signal: AbortSignal.timeout(1e4), headers: { "Accept-Language": "es-ES,es;q=0.9" } });
  if (!res.ok) throw new Error(`P\xE1gina de YouTube HTTP ${res.status}`);
  const html3 = await res.text();
  const meta = /* @__PURE__ */ __name((name) => decodeEntities((html3.match(new RegExp(`<meta (?:itemprop|property|name)="${name}" content="([^"]*)"`)) || [])[1]), "meta");
  const title = meta("og:title");
  if (!title || /"isUnlisted":true/.test(html3)) return null;
  const durMatch = html3.match(/"lengthSeconds":"(\d+)"/);
  const seconds = durMatch ? parseInt(durMatch[1], 10) : 0;
  const label = seconds ? seconds >= 3600 ? `${Math.floor(seconds / 3600)}:${String(Math.floor(seconds % 3600 / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}` : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}` : null;
  const descMatch = html3.match(/"shortDescription":"((?:[^"\\]|\\.)*)"/);
  let description = meta("og:description");
  if (descMatch) {
    try {
      description = JSON.parse(`"${descMatch[1]}"`);
    } catch {
    }
  }
  const published = meta("datePublished") || (html3.match(/"publishDate":"([^"]+)"/) || [])[1] || (html3.match(/"uploadDate":"([^"]+)"/) || [])[1] || null;
  return {
    id,
    title,
    description,
    publishedAt: published ? new Date(published).toISOString() : (/* @__PURE__ */ new Date()).toISOString(),
    duration: label,
    durationSeconds: seconds,
    views: parseInt(meta("interactionCount") || 0, 10) || 0,
    likes: 0,
    comments: 0,
    isScheduled: /"isUpcoming":true/.test(html3),
    isShort: await isShortVideo(id, seconds)
  };
}
__name(fetchVideoById, "fetchVideoById");
async function insertVideo(pool2, v, { source = "youtube", category = null, keyTip = null, downloads = [] } = {}) {
  const { rows } = await pool2.query("SELECT slug FROM videos");
  const used = new Set(rows.map((r2) => r2.slug));
  const base = generateSlug(v.title);
  let slug = base;
  for (let n = 2; used.has(slug); n++) slug = `${base}-${n}`;
  const extra = category ? { category } : {};
  const r = await pool2.query(
    `INSERT INTO videos (youtube_id, slug, title, description, published_at, duration, views, likes, comments, is_scheduled, scheduled_date, key_tip, downloads, extra, source)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) ON CONFLICT (youtube_id) DO NOTHING`,
    [
      v.id,
      slug,
      v.title,
      v.description,
      v.publishedAt,
      v.duration,
      v.views,
      v.likes,
      v.comments,
      v.isScheduled,
      v.isScheduled ? v.publishedAt : null,
      keyTip,
      JSON.stringify(downloads),
      JSON.stringify(extra),
      source
    ]
  );
  return r.rowCount ? slug : null;
}
__name(insertVideo, "insertVideo");
async function triggerDeploy() {
  const hook = process.env.DEPLOY_HOOK_URL;
  if (!hook) return false;
  try {
    const res = await fetch(hook, { method: "POST", signal: AbortSignal.timeout(8e3) });
    return res.ok;
  } catch {
    return false;
  }
}
__name(triggerDeploy, "triggerDeploy");

// api/_lib/delay.js
var DEFAULT_DELAY_DAYS = 10;
var MAX_DELAY_DAYS = 365;
async function getDelayDays(pool2) {
  const { rows } = await pool2.query(`SELECT value FROM settings WHERE key = 'new_video_delay_days'`);
  if (!rows[0]) return DEFAULT_DELAY_DAYS;
  const n = Number(rows[0].value);
  return Number.isInteger(n) && n >= 0 && n <= MAX_DELAY_DAYS ? n : DEFAULT_DELAY_DAYS;
}
__name(getDelayDays, "getDelayDays");
async function queueNewVideoNotifications(pool2, videos) {
  if (!videos.length) return 0;
  const { rows: s } = await pool2.query(`SELECT key, value FROM settings WHERE key IN ('notifications_enabled','auto_notify_new_video')`);
  const flag2 = Object.fromEntries(s.map((r) => [r.key, r.value === true || r.value === "true"]));
  if (!flag2.notifications_enabled || !flag2.auto_notify_new_video) return 0;
  for (const v of videos) {
    await pool2.query(
      `INSERT INTO notifications (kind, title, body, url, status, scheduled_for, youtube_id)
       VALUES ('new_video', $1, $2, $3, 'scheduled', now() + interval '5 minutes', $4)`,
      ["Nuevo v\xEDdeo en Capa Cero 3D", v.title, `/video/${v.slug}`, v.youtube_id]
    );
  }
  return videos.length;
}
__name(queueNewVideoNotifications, "queueNewVideoNotifications");
async function releaseDueVideos(pool2) {
  const days = await getDelayDays(pool2);
  const { rows } = await pool2.query(
    `UPDATE videos SET delay_hold = false, updated_at = now()
     WHERE delay_hold AND published_at IS NOT NULL AND published_at <= now() - make_interval(days => $1::int)
     RETURNING youtube_id, slug, title, is_scheduled, hidden, yt_public`,
    [days]
  );
  if (!rows.length) return { released: 0, deployTriggered: false, notificationsQueued: 0 };
  const visible = rows.filter((v) => !v.is_scheduled && !v.hidden && v.yt_public);
  const notificationsQueued = await queueNewVideoNotifications(pool2, visible);
  const deployTriggered = await triggerDeploy();
  return { released: rows.length, deployTriggered, notificationsQueued };
}
__name(releaseDueVideos, "releaseDueVideos");
async function releaseVideo(pool2, youtubeId) {
  const { rows } = await pool2.query(
    `UPDATE videos SET delay_hold = false, updated_at = now()
     WHERE youtube_id = $1 AND delay_hold AND NOT hidden AND yt_public AND NOT is_scheduled
     RETURNING youtube_id, slug, title`,
    [youtubeId]
  );
  if (!rows.length) return null;
  const notificationsQueued = await queueNewVideoNotifications(pool2, rows);
  const deployTriggered = await triggerDeploy();
  return { ...rows[0], deployTriggered, notificationsQueued };
}
__name(releaseVideo, "releaseVideo");

// api/_lib/sync.js
async function refreshKnownVideos(pool2, ids, apiKey, membersOnly = /* @__PURE__ */ new Set()) {
  const result = { updated: 0, unpublished: [], republished: [], needsDeploy: false };
  if (!ids.length) return result;
  const live2 = await fetchPublicVideos(ids, apiKey);
  if (!live2.size) throw new Error("YouTube no devuelve ning\xFAn v\xEDdeo p\xFAblico");
  for (const id of membersOnly) live2.delete(id);
  const { rows } = await pool2.query("SELECT youtube_id, description, yt_public, hidden, delay_hold FROM videos");
  for (const row of rows) {
    const id = row.youtube_id;
    const v = live2.get(id);
    const visible = !row.hidden && !row.delay_hold;
    if (!v) {
      if (!ids.includes(id) || !row.yt_public) continue;
      await pool2.query("UPDATE videos SET yt_public = false, updated_at = now() WHERE youtube_id = $1", [id]);
      result.unpublished.push(id);
      if (visible) result.needsDeploy = true;
      continue;
    }
    const description = v.description || row.description;
    const r = await pool2.query(
      `UPDATE videos SET views = GREATEST(views, $2), likes = GREATEST(likes, $3), comments = GREATEST(comments, $4),
         is_scheduled = $5, description = $6, yt_public = true, updated_at = now() WHERE youtube_id = $1`,
      [id, v.views, v.likes, v.comments, v.isScheduled, description]
    );
    result.updated += r.rowCount;
    if (!row.yt_public) result.republished.push(id);
    if (visible && (!row.yt_public || description !== row.description)) result.needsDeploy = true;
  }
  return result;
}
__name(refreshKnownVideos, "refreshKnownVideos");
async function assignCategories(pool2, apiKey) {
  const { rows } = await pool2.query(`SELECT youtube_id, title, extra->>'category' AS category FROM videos WHERE coalesce(extra->>'category', '') = '' OR extra ? 'categoryAuto'`);
  if (!rows.length) return 0;
  const courseOf = /* @__PURE__ */ new Map();
  for (const { playlistId, category } of COURSE_PLAYLISTS) for (const id of await fetchPlaylistIds(playlistId, apiKey)) courseOf.set(id, category);
  let changed = 0;
  for (const { youtube_id: id, title, category: current } of rows) {
    const course = courseOf.get(id);
    const category = course || (current ? null : categoryFromTitle(title));
    if (!category) continue;
    const r = await pool2.query(
      `UPDATE videos SET extra = (coalesce(extra, '{}'::jsonb) - 'categoryAuto') || $2::jsonb, updated_at = now()
       WHERE youtube_id = $1 RETURNING hidden, delay_hold, yt_public`,
      [id, JSON.stringify(course ? { category } : { category, categoryAuto: true })]
    );
    changed += r.rows.filter((v) => !v.hidden && !v.delay_hold && v.yt_public).length;
  }
  return changed;
}
__name(assignCategories, "assignCategories");
async function runSync(pool2, source = "cron") {
  const { rows: runRows } = await pool2.query(`INSERT INTO sync_runs (source) VALUES ($1) RETURNING id`, [source]);
  const runId = runRows[0].id;
  try {
    const apiKey = process.env.YOUTUBE_API_KEY;
    const { rows: known } = await pool2.query("SELECT youtube_id, slug FROM videos");
    const knownIds = new Set(known.map((r) => r.youtube_id));
    const usedSlugs = new Set(known.map((r) => r.slug));
    const { rows: memRows } = await pool2.query(`SELECT value FROM settings WHERE key = 'members_only_ids'`);
    const remembered = new Set(Array.isArray(memRows[0]?.value) ? memRows[0].value : []);
    const membersNow = apiKey ? await fetchMembersOnlyIds(apiKey) : /* @__PURE__ */ new Set();
    const membersOnly = membersNow || remembered;
    const opened2 = membersNow ? [...remembered].filter((id) => !membersNow.has(id) && !knownIds.has(id)) : [];
    const found = apiKey ? await fetchCandidatesApi(apiKey, opened2) : await fetchCandidatesRss();
    const candidates = membersNow ? found.filter((v) => !membersOnly.has(v.id)) : [];
    const toRemember = [.../* @__PURE__ */ new Set([...membersNow || [], ...remembered])].filter((id) => !knownIds.has(id)).slice(0, 100);
    if (membersNow && (toRemember.length !== remembered.size || toRemember.some((id) => !remembered.has(id)))) {
      await pool2.query(`INSERT INTO settings (key, value, updated_at) VALUES ('members_only_ids', $1, now()) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`, [JSON.stringify(toRemember)]);
    }
    const { rows: lastRows } = await pool2.query("SELECT max(published_at) AS last FROM videos");
    const cutoff = lastRows[0].last ? new Date(new Date(lastRows[0].last).getTime() - 864e5) : /* @__PURE__ */ new Date(0);
    const delayDays = await getDelayDays(pool2);
    let added = 0;
    const newVideos = [];
    for (const v of candidates) {
      if (knownIds.has(v.id) || v.isShort) continue;
      if (remembered.has(v.id)) v.publishedAt = (/* @__PURE__ */ new Date()).toISOString();
      else if (v.publishedAt && new Date(v.publishedAt) < cutoff) continue;
      let slug = generateSlug(v.title);
      const base = slug;
      for (let n = 2; usedSlugs.has(slug); n++) slug = `${base}-${n}`;
      usedSlugs.add(slug);
      const r = await pool2.query(
        `INSERT INTO videos (youtube_id, slug, title, description, published_at, duration, views, likes, comments, is_scheduled, scheduled_date, source, delay_hold)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'youtube',$12) ON CONFLICT (youtube_id) DO NOTHING`,
        [v.id, slug, v.title, v.description, v.publishedAt, v.duration, v.views, v.likes, v.comments, v.isScheduled, v.isScheduled ? v.publishedAt : null, delayDays > 0]
      );
      if (r.rowCount) {
        added++;
        newVideos.push({ id: v.id, slug, title: v.title, isScheduled: v.isScheduled, held: delayDays > 0 });
      }
    }
    let refresh = { updated: 0, unpublished: [], republished: [], needsDeploy: false };
    if (apiKey) {
      try {
        refresh = await refreshKnownVideos(pool2, [...knownIds], apiKey, membersOnly);
      } catch (err) {
        console.error("refresh error:", err);
        refresh.error = "fallo";
      }
    }
    const updated = refresh.updated;
    if (apiKey) {
      try {
        if (await assignCategories(pool2, apiKey)) refresh.needsDeploy = true;
      } catch (err) {
        console.error("category error:", err);
      }
    }
    const immediate = newVideos.filter((v) => !v.held);
    let deployTriggered = immediate.length > 0 || refresh.needsDeploy ? await triggerDeploy() : false;
    const notified = await queueNewVideoNotifications(pool2, immediate.filter((v) => !v.isScheduled).map((v) => ({ youtube_id: v.id, slug: v.slug, title: v.title })));
    const rel = await releaseDueVideos(pool2);
    deployTriggered = deployTriggered || rel.deployTriggered;
    await pool2.query(`UPDATE sync_runs SET status='ok', finished_at=now(), new_videos=$2, updated_videos=$3 WHERE id=$1`, [runId, added, updated]);
    return { new: added, newIds: newVideos.map((v) => v.id), updated, unpublished: refresh.unpublished, republished: refresh.republished, refreshError: refresh.error, method: apiKey ? "youtube_api" : "rss", deployTriggered, notificationsQueued: notified + rel.notificationsQueued, held: newVideos.length - immediate.length, released: rel.released };
  } catch (err) {
    await pool2.query(`UPDATE sync_runs SET status='error', finished_at=now(), error=$2 WHERE id=$1`, [runId, String(err.message).slice(0, 500)]).catch(() => {
    });
    throw err;
  }
}
__name(runSync, "runSync");

// api/_lib/push.js
import webpush from "web-push";
var SITE = "https://www.capacero3d.com";
function configure() {
  const pub = process.env.VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) throw new Error("Faltan VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY");
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || SITE, pub, priv);
}
__name(configure, "configure");
async function sendNotification(pool2, id) {
  configure();
  const claim = await pool2.query(
    `UPDATE notifications SET status = 'sending' WHERE id = $1 AND status IN ('scheduled','draft') RETURNING title, body, url`,
    [id]
  );
  if (claim.rowCount === 0) return { skipped: true };
  const n = claim.rows[0];
  const url = String(n.url || "/").startsWith("/") ? SITE + n.url : n.url;
  const payload = JSON.stringify({ title: n.title, body: n.body, url, icon: "/favicon-192x192.png", badge: "/favicon-96x96.png" });
  try {
    const { rows: subs } = await pool2.query(`SELECT id, endpoint, p256dh, auth FROM push_subscriptions WHERE status = 'active'`);
    let sent = 0, failed = 0;
    const dead = [];
    for (let i = 0; i < subs.length; i += 20) {
      await Promise.all(subs.slice(i, i + 20).map(async (s) => {
        try {
          await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 86400, urgency: "normal" });
          sent++;
        } catch (err) {
          failed++;
          if (err.statusCode === 404 || err.statusCode === 410) dead.push(s.id);
        }
      }));
    }
    if (dead.length) await pool2.query(`UPDATE push_subscriptions SET status = 'expired' WHERE id = ANY($1::bigint[])`, [dead]);
    await pool2.query(`UPDATE notifications SET status = 'sent', sent_at = now(), sent_count = $2, failed_count = $3 WHERE id = $1`, [id, sent, failed]);
    return { sent, failed, expired: dead.length };
  } catch (err) {
    await pool2.query(`UPDATE notifications SET status = 'failed' WHERE id = $1`, [id]);
    throw err;
  }
}
__name(sendNotification, "sendNotification");
async function processDueNotifications(pool2) {
  if (!process.env.VAPID_PRIVATE_KEY) return { skipped: "sin VAPID" };
  const { rows: en } = await pool2.query(`SELECT value FROM settings WHERE key = 'notifications_enabled'`);
  if (en[0] && !(en[0].value === true || en[0].value === "true")) return { skipped: "desactivadas" };
  const { rows } = await pool2.query(`SELECT id FROM notifications WHERE status = 'scheduled' AND scheduled_for <= now() ORDER BY scheduled_for LIMIT 10`);
  const results = [];
  for (const r of rows) results.push(await sendNotification(pool2, r.id).catch((e) => ({ error: e.message })));
  return { processed: rows.length, results };
}
__name(processDueNotifications, "processDueNotifications");

// api/_lib/access/handler.js
init_adminSecurity();
init_google();
init_core();

// api/_lib/access/members.js
init_adminSecurity();
init_google();
init_core();
var API = "https://www.googleapis.com/youtube/v3";
function normalizeMember(item2) {
  const s = item2?.snippet || {};
  const d = s.memberDetails || {};
  const m = s.membershipsDetails || {};
  const levelIds = [...new Set([...m.accessibleLevels || [], m.highestAccessibleLevel].filter(Boolean))];
  return {
    channel_id: d.channelId || null,
    display_name: d.displayName || null,
    level_ids: levelIds,
    highest_level_id: m.highestAccessibleLevel || null,
    highest_level_name: m.highestAccessibleLevelDisplayName || null,
    member_since: m.membershipsDuration?.memberSince || null
  };
}
__name(normalizeMember, "normalizeMember");
async function ytGet(path, params, token, f = fetch) {
  const res = await f(`${API}/${path}?${new URLSearchParams(params)}`, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(15e3) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const reason = json.error?.errors?.[0]?.reason || json.error?.status || "";
    const e = new Error(`${json.error?.message || `HTTP ${res.status}`} [${path}${reason ? `: ${reason}` : ""}, HTTP ${res.status}]`);
    e.status = res.status;
    throw e;
  }
  return json;
}
__name(ytGet, "ytGet");
async function fetchMembersApi(token, { f = fetch, channelIds } = {}) {
  const out = [];
  let pageToken;
  for (let i = 0; i < 50; i++) {
    const params = { part: "snippet", mode: "all_current", maxResults: "1000" };
    if (pageToken) params.pageToken = pageToken;
    if (channelIds) params.filterByMemberChannelId = channelIds.join(",");
    const json = await ytGet("members", params, token, f);
    for (const it of json.items || []) {
      const m = normalizeMember(it);
      if (m.channel_id) out.push(m);
    }
    pageToken = json.nextPageToken;
    if (!pageToken) break;
  }
  return out;
}
__name(fetchMembersApi, "fetchMembersApi");
async function fetchLevelsApi(token, f = fetch) {
  const json = await ytGet("membershipsLevels", { part: "snippet" }, token, f);
  return (json.items || []).map((it, i) => ({ level_id: it.id, name: it.snippet?.levelDetails?.displayName || it.id, sort_order: i })).filter((l) => l.level_id);
}
__name(fetchLevelsApi, "fetchLevelsApi");
async function getOwnerAccessToken(pool2, env = process.env, f = fetch) {
  const { rows } = await pool2.query("SELECT refresh_token_enc FROM access_oauth WHERE id = 1");
  if (!rows[0]?.refresh_token_enc) return null;
  const j = await refreshAccessToken(decrypt(rows[0].refresh_token_enc), env, f);
  return j.access_token;
}
__name(getOwnerAccessToken, "getOwnerAccessToken");
async function saveOwnerConnection(pool2, { refreshToken, scope, accountEmail }) {
  await pool2.query(
    `INSERT INTO access_oauth (id, refresh_token_enc, account_email, scope, connected_at, last_error) VALUES (1,$1,$2,$3,now(),NULL)
     ON CONFLICT (id) DO UPDATE SET refresh_token_enc = EXCLUDED.refresh_token_enc, account_email = EXCLUDED.account_email, scope = EXCLUDED.scope, connected_at = now(), last_error = NULL`,
    [encrypt(refreshToken), accountEmail, scope]
  );
}
__name(saveOwnerConnection, "saveOwnerConnection");
async function recordResult(pool2, ok, error, counts) {
  await pool2.query(
    `UPDATE access_oauth SET last_sync_at = now(), last_ok_at = CASE WHEN $1 THEN now() ELSE last_ok_at END, last_error = $2, last_counts = COALESCE($3::jsonb, last_counts) WHERE id = 1`,
    [ok, error, counts ? JSON.stringify(counts) : null]
  );
}
__name(recordResult, "recordResult");
async function applyLevels(pool2, levels) {
  for (const l of levels) {
    await pool2.query(
      `INSERT INTO access_levels (level_id, name, sort_order, active, synced_at) VALUES ($1,$2,$3,true,now())
       ON CONFLICT (level_id) DO UPDATE SET name = EXCLUDED.name, sort_order = EXCLUDED.sort_order, active = true, synced_at = now()`,
      [l.level_id, l.name, l.sort_order]
    );
  }
  if (levels.length) await pool2.query(`UPDATE access_levels SET active = false WHERE level_id <> '*' AND level_id <> ALL($1::text[])`, [levels.map((l) => l.level_id)]);
}
__name(applyLevels, "applyLevels");
async function applyMembers(pool2, members, levels = []) {
  const client = await pool2.connect();
  try {
    await client.query("BEGIN");
    if (members.length) {
      await client.query(
        `INSERT INTO yt_members (channel_id, display_name, level_ids, highest_level_id, highest_level_name, member_since, status, last_seen_at, gone_at)
         SELECT channel_id, display_name, COALESCE(level_ids, '{}'), highest_level_id, highest_level_name, member_since, 'active', now(), NULL
           FROM jsonb_to_recordset($1::jsonb) AS x(channel_id text, display_name text, level_ids text[], highest_level_id text, highest_level_name text, member_since timestamptz)
         ON CONFLICT (channel_id) DO UPDATE SET display_name = EXCLUDED.display_name, level_ids = EXCLUDED.level_ids,
           highest_level_id = EXCLUDED.highest_level_id, highest_level_name = EXCLUDED.highest_level_name,
           member_since = COALESCE(EXCLUDED.member_since, yt_members.member_since), status = 'active', last_seen_at = now(), gone_at = NULL`,
        [JSON.stringify(members)]
      );
    }
    const gone = await client.query(
      `UPDATE yt_members SET status = 'gone', gone_at = now() WHERE status = 'active' AND channel_id <> ALL($1::text[])`,
      [members.map((m) => m.channel_id)]
    );
    for (const l of levels) {
      await client.query(
        `INSERT INTO access_levels (level_id, name, sort_order, active, synced_at) VALUES ($1,$2,$3,true,now())
         ON CONFLICT (level_id) DO UPDATE SET name = EXCLUDED.name, sort_order = EXCLUDED.sort_order, active = true, synced_at = now()`,
        [l.level_id, l.name, l.sort_order]
      );
    }
    if (levels.length) await client.query(`UPDATE access_levels SET active = false WHERE level_id <> '*' AND level_id <> ALL($1::text[])`, [levels.map((l) => l.level_id)]);
    await client.query("COMMIT");
    return { gone: gone.rowCount };
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {
    });
    throw err;
  } finally {
    client.release();
  }
}
__name(applyMembers, "applyMembers");
async function syncMembers(pool2, { env = process.env, f = fetch } = {}) {
  const { rows } = await pool2.query("SELECT refresh_token_enc FROM access_oauth WHERE id = 1");
  if (!rows[0]?.refresh_token_enc) return { skipped: "canal sin conectar" };
  try {
    const token = await getOwnerAccessToken(pool2, env, f);
    let levelsNote = "";
    const levels = await fetchLevelsApi(token, f).then((l) => {
      levelsNote = `niveles: ${l.length}`;
      return l;
    }, (e) => {
      levelsNote = `niveles: error (${String(e.message).slice(0, 120)})`;
      return [];
    });
    let members;
    try {
      members = await fetchMembersApi(token, { f });
    } catch (e) {
      if (e.status === 403 && levels.length) {
        await applyLevels(pool2, levels);
        await pool2.query(`UPDATE access_oauth SET members_api = 'forbidden' WHERE id = 1`);
        await recordResult(pool2, true, null, null);
        return { ok: true, csvOnly: true, levels: levels.length };
      }
      e.message += ` \xB7 ${levelsNote}`;
      throw e;
    }
    await pool2.query(`UPDATE access_oauth SET members_api = 'ok' WHERE id = 1`);
    const { rows: prev } = await pool2.query(`SELECT count(*)::int n FROM yt_members WHERE status = 'active'`);
    if (members.length === 0 && prev[0].n >= 3) throw new Error("YouTube devolvi\xF3 0 miembros pero hab\xEDa " + prev[0].n + ": se ignora por seguridad");
    const { gone } = await applyMembers(pool2, members, levels);
    const revoked = await revokeLostAccess(pool2);
    const counts = { members: members.length, levels: levels.length, gone, revoked };
    await recordResult(pool2, true, null, counts);
    return { ok: true, ...counts };
  } catch (err) {
    const msg = err.code === "invalid_grant" ? "Google rechaz\xF3 el token del canal (caducado o revocado). Vuelve a conectar el canal." : String(err.message || err).slice(0, 300);
    await recordResult(pool2, false, msg, null).catch(() => {
    });
    return { error: msg };
  }
}
__name(syncMembers, "syncMembers");
async function checkMemberLive(pool2, channelId, { env = process.env, f = fetch } = {}) {
  try {
    const token = await getOwnerAccessToken(pool2, env, f);
    if (!token) return void 0;
    const [m] = await fetchMembersApi(token, { f, channelIds: [channelId] });
    if (m) {
      await applyMembers1(pool2, m);
      return m;
    }
    await pool2.query(`UPDATE yt_members SET status = 'gone', gone_at = now() WHERE channel_id = $1 AND status = 'active'`, [channelId]);
    return null;
  } catch {
    return void 0;
  }
}
__name(checkMemberLive, "checkMemberLive");
async function applyMembers1(pool2, m) {
  await pool2.query(
    `INSERT INTO yt_members (channel_id, display_name, level_ids, highest_level_id, highest_level_name, member_since, status, last_seen_at)
     VALUES ($1,$2,$3,$4,$5,$6,'active',now())
     ON CONFLICT (channel_id) DO UPDATE SET display_name = EXCLUDED.display_name, level_ids = EXCLUDED.level_ids, highest_level_id = EXCLUDED.highest_level_id,
       highest_level_name = EXCLUDED.highest_level_name, member_since = COALESCE(EXCLUDED.member_since, yt_members.member_since), status = 'active', last_seen_at = now(), gone_at = NULL`,
    [m.channel_id, m.display_name, m.level_ids, m.highest_level_id, m.highest_level_name, m.member_since]
  );
}
__name(applyMembers1, "applyMembers1");
async function fetchOwnChannelId(accessToken, f = fetch) {
  const json = await ytGet("channels", { part: "id", mine: "true" }, accessToken, f);
  return json.items?.[0]?.id || null;
}
__name(fetchOwnChannelId, "fetchOwnChannelId");
function parseCsv(text2) {
  const src = String(text2 || "").replace(/^\uFEFF/, "");
  const firstLine = src.split(/\r?\n/, 1)[0] || "";
  const sep = (firstLine.match(/;/g) || []).length > (firstLine.match(/,/g) || []).length ? ";" : firstLine.includes("	") && !firstLine.includes(",") ? "	" : ",";
  const rows = [];
  let row = [];
  let cell = "";
  let q = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (q) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i++;
        } else q = false;
      } else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === sep) {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.map((r) => r.map((c) => c.trim())).filter((r) => r.some(Boolean));
}
__name(parseCsv, "parseCsv");
var CHANNEL_RE = /UC[A-Za-z0-9_-]{22}/;
var norm = /* @__PURE__ */ __name((s) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim(), "norm");
function membersFromCsv(text2, levels = []) {
  const rows = parseCsv(text2);
  if (!rows.length) return { members: [], unknownLevels: [], skipped: 0 };
  const header = rows[0].map(norm);
  const hasHeader = !rows[0].some((c) => CHANNEL_RE.test(c));
  const levelCol = header.findIndex((h) => /nivel actual|current level|^nivel$|^level$|^tier$/.test(h));
  const lvlCol = levelCol >= 0 ? levelCol : header.findIndex((h) => /nivel|level|tier/.test(h) && !/tiempo|time|mes|month|dia|day/.test(h));
  const byName = new Map(levels.filter((l) => l.level_id !== "*").map((l) => [norm(l.name), l]));
  const out = /* @__PURE__ */ new Map();
  const unknown = /* @__PURE__ */ new Set();
  let skipped = 0;
  for (const r of rows.slice(hasHeader ? 1 : 0)) {
    const id = r.map((c) => (c.match(CHANNEL_RE) || [])[0]).find(Boolean);
    if (!id) {
      skipped++;
      continue;
    }
    const lvlName = lvlCol >= 0 ? r[lvlCol] || "" : "";
    const lvl = byName.get(norm(lvlName));
    if (lvlName && !lvl) unknown.add(lvlName);
    out.set(id, {
      channel_id: id,
      display_name: r[0] && !CHANNEL_RE.test(r[0]) ? r[0] : null,
      level_ids: lvl ? [lvl.level_id] : [],
      highest_level_id: lvl?.level_id || null,
      highest_level_name: lvl?.name || lvlName || null,
      member_since: null
    });
  }
  return { members: [...out.values()], unknownLevels: [...unknown], skipped };
}
__name(membersFromCsv, "membersFromCsv");
async function importMembersCsv(pool2, text2) {
  const { rows: levels } = await pool2.query("SELECT level_id, name FROM access_levels WHERE active");
  const parsed = membersFromCsv(text2, levels);
  if (!parsed.members.length) return { error: "No he encontrado ning\xFAn miembro en el archivo. Sube el CSV que descarga Studio en \xABMiembros de tu canal\xBB." };
  const { rows: prev } = await pool2.query(`SELECT count(*)::int n FROM yt_members WHERE status = 'active'`);
  const { gone } = await applyMembers(pool2, parsed.members, []);
  const revoked = await revokeLostAccess(pool2);
  const counts = { members: parsed.members.length, gone, revoked, source: "csv" };
  await pool2.query(`UPDATE access_oauth SET last_import_at = now(), last_counts = $1::jsonb WHERE id = 1`, [JSON.stringify(counts)]).catch(() => {
  });
  return { ok: true, ...counts, before: prev[0].n, unknownLevels: parsed.unknownLevels, skipped: parsed.skipped };
}
__name(importMembersCsv, "importMembersCsv");

// api/_lib/access/handler.js
var OAUTH_COOKIE = "__Host-cc_oauth";
var esc = /* @__PURE__ */ __name((s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]), "esc");
var clientIp = /* @__PURE__ */ __name((req) => String(req.headers["x-real-ip"] || req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "desconocida", "clientIp");
function sameOrigin2(req) {
  const src = req.headers.origin || req.headers.referer;
  if (!src) return false;
  try {
    return new URL(src).host === req.headers.host;
  } catch {
    return false;
  }
}
__name(sameOrigin2, "sameOrigin");
var oauthCookie = /* @__PURE__ */ __name((value, maxAge) => `${OAUTH_COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`, "oauthCookie");
function html(res, title, body2, status = 200, extraHead = "") {
  res.setHeader("Cache-Control", "no-store, private");
  res.setHeader("X-Robots-Tag", "noindex, nofollow");
  res.setHeader("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
  res.status(status).setHeader("Content-Type", "text/html; charset=utf-8").send(
    `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow">${extraHead}<title>${esc(title)}</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#09090b;color:#f4f4f5;font:16px/1.5 system-ui,sans-serif;padding:20px}main{max-width:440px;background:#18181b;border:1px solid #27272a;border-radius:16px;padding:28px}h1{font-size:20px;margin:0 0 10px}p{color:#a1a1aa}a.b{display:inline-block;margin-top:10px;background:#0ea5e9;color:#04121c;font-weight:600;text-decoration:none;padding:10px 16px;border-radius:10px}a{color:#38bdf8}</style></head><body><main>${body2}</main></body></html>`
  );
}
__name(html, "html");
var errorPage = /* @__PURE__ */ __name((res, msg, status = 400) => html(res, "No se pudo entrar", `<h1>No se pudo entrar</h1><p>${esc(msg)}</p><a class="b" href="/">Volver a la web</a>`, status), "errorPage");
function goTo(res, to) {
  const url = safeNext(to, "/");
  html(res, "Entrando\u2026", `<h1>Entrando\u2026</h1><p><a href="${esc(url)}">Continuar</a></p>`, 200, `<meta http-equiv="refresh" content="0;url=${esc(url)}">`);
}
__name(goTo, "goTo");
function startOauth(req, res, { phase, next, scope, offline = false, loginHint, extra = {} }) {
  const { verifier, challenge } = pkcePair();
  const state = randomToken(16), nonce = randomToken(16);
  const cookie = signState({ s: state, v: verifier, n: nonce, ph: phase, next: safeNext(next, "/"), ...extra }, 10 * 6e4);
  addCookie(res, oauthCookie(cookie, 600));
  const url = buildAuthUrl({ clientId: process.env.GOOGLE_CLIENT_ID, redirectUri: redirectUri(req), scope, state, nonce, challenge, loginHint, offline });
  res.setHeader("Cache-Control", "no-store");
  res.status(302).setHeader("Location", url).end();
}
__name(startOauth, "startOauth");
async function getSetting(pool2, key) {
  const { rows } = await pool2.query("SELECT value FROM settings WHERE key = $1", [key]);
  return rows[0] ? rows[0].value : null;
}
__name(getSetting, "getSetting");
async function isOwnerAccount(pool2, claims) {
  const env = String(process.env.ADMIN_EMAIL || "").toLowerCase();
  const { rows } = await pool2.query("SELECT id FROM admin_users WHERE lower(email) = $1", [claims.email]);
  if (!rows[0] && claims.email !== env) return { owner: false };
  const bound = await getSetting(pool2, "owner_google_sub");
  if (!bound) {
    await pool2.query(`INSERT INTO settings (key, value, updated_at) VALUES ('owner_google_sub', $1, now()) ON CONFLICT (key) DO NOTHING`, [JSON.stringify(claims.sub)]);
    return { owner: true, adminId: rows[0]?.id || null };
  }
  return bound === claims.sub ? { owner: true, adminId: rows[0]?.id || null } : { owner: false, mismatch: true };
}
__name(isOwnerAccount, "isOwnerAccount");
async function upsertUser(pool2, claims, owner) {
  const { rows } = await pool2.query(
    `INSERT INTO site_users (google_sub, email, name, picture, is_owner, last_login_at) VALUES ($1,$2,$3,$4,$5,now())
     ON CONFLICT (google_sub) DO UPDATE SET email = EXCLUDED.email, name = EXCLUDED.name, picture = EXCLUDED.picture, is_owner = EXCLUDED.is_owner, last_login_at = now()
     RETURNING *`,
    [claims.sub, claims.email, claims.name, claims.picture, owner]
  );
  return rows[0];
}
__name(upsertUser, "upsertUser");
async function finishLogin(pool2, req, res, user, st, deps, ownerInfo) {
  const ip = clientIp(req);
  if (user.is_owner && ownerInfo?.adminId && st.next.startsWith("/admin") && deps.startAdminSession) {
    await deps.startAdminSession(pool2, req, res, ownerInfo.adminId);
    await deps.audit?.(pool2, { adminId: ownerInfo.adminId }, "login_google", {}, ip);
  } else if (user.is_owner && ownerInfo?.adminId && st.next.startsWith("/dieta") && deps.startDietSession) {
    await deps.startDietSession(pool2, req, res, ownerInfo.adminId);
  }
  const token = await createSiteSession(pool2, req, user.id, ip);
  addCookie(res, siteCookie(token));
  addCookie(res, oauthCookie("", 0));
  return goTo(res, st.next);
}
__name(finishLogin, "finishLogin");
async function callback(req, res, deps) {
  const pool2 = deps.pool;
  const st = readState(parseCookies(req.headers.cookie)[OAUTH_COOKIE]);
  addCookie(res, oauthCookie("", 0));
  const q = req.query || {};
  if (!st || !q.state || String(q.state) !== st.s) return errorPage(res, "El intento de acceso caduc\xF3 o no es v\xE1lido. Vuelve a empezar.");
  if (q.error) return errorPage(res, q.error === "access_denied" ? "Has cancelado el acceso con Google." : `Google respondi\xF3: ${String(q.error).slice(0, 80)}`);
  if (!q.code) return errorPage(res, "Falta el c\xF3digo de Google.");
  let tokens, claims;
  try {
    tokens = await exchangeCode({ code: String(q.code), verifier: st.v, redirectUri: redirectUri(req) });
    claims = parseIdToken(tokens.id_token, { clientId: process.env.GOOGLE_CLIENT_ID, nonce: st.n });
  } catch (err) {
    console.error("auth callback:", err.message);
    return errorPage(res, "Google no confirm\xF3 la cuenta. Int\xE9ntalo de nuevo.");
  }
  if (st.ph === "connect") {
    const { rows } = await pool2.query("SELECT id FROM admin_users WHERE id = $1", [st.admin || 0]);
    if (!rows[0]) return errorPage(res, "Esta conexi\xF3n solo puede iniciarla el administrador desde el panel.", 403);
    if (!tokens.refresh_token) return errorPage(res, "Google no entreg\xF3 el permiso permanente. Quita el acceso de esta app en myaccount.google.com/permissions y vuelve a conectar.");
    if (!String(tokens.scope || "").includes(SCOPE_MEMBERS)) return errorPage(res, "Falta marcar el permiso de miembros del canal. Vuelve a conectar y acepta todos los permisos.");
    await saveOwnerConnection(pool2, { refreshToken: tokens.refresh_token, scope: tokens.scope, accountEmail: claims.email });
    const r = await syncMembers(pool2);
    await deps.audit?.(pool2, { adminId: rows[0].id }, "youtube_connected", { account: claims.email, ...r }, clientIp(req));
    const msg = r.error ? `Canal conectado, pero la primera sincronizaci\xF3n fall\xF3: ${r.error}` : `Canal conectado. ${r.members ?? 0} miembros sincronizados.`;
    return goTo(res, `/admin/members?${r.error ? "e" : "m"}=${encodeURIComponent(msg)}`);
  }
  const ownerInfo = await isOwnerAccount(pool2, claims);
  let user = await upsertUser(pool2, claims, ownerInfo.owner);
  if (st.ph === "channel") {
    let channelId = null;
    try {
      channelId = await fetchOwnChannelId(tokens.access_token);
    } catch (err) {
      console.error("channels.list:", err.message);
    }
    if (!channelId) return errorPage(res, "No encuentro un canal de YouTube en esa cuenta. Entra con la cuenta con la que eres miembro del canal.");
    await pool2.query("UPDATE site_users SET channel_id = $2 WHERE id = $1", [user.id, channelId]);
    user = { ...user, channel_id: channelId };
  }
  if (!user.is_owner) {
    const { rows: g } = await pool2.query("SELECT 1 FROM access_guests WHERE lower(email) = $1 AND revoked_at IS NULL", [user.email.toLowerCase()]);
    if (!g[0] && !user.channel_id) {
      return startOauth(req, res, { phase: "channel", next: st.next, scope: `${SCOPE_LOGIN} ${SCOPE_CHANNEL}`, loginHint: user.email });
    }
    if (user.channel_id) await checkMemberLive(pool2, user.channel_id);
  }
  return finishLogin(pool2, req, res, user, st, deps, ownerInfo);
}
__name(callback, "callback");
async function accessHandler(req, res, route, deps) {
  const sub = route.replace(/^auth\/?/, "");
  res.setHeader("Cache-Control", "no-store");
  try {
    if (sub === "me" && req.method === "GET") {
      if (!googleConfigured()) return res.status(200).json({ ok: true, configured: false, enforced: false, loggedIn: false, tools: [], joinUrl: JOIN_URL });
      const ctx = await loadAccessContext(deps.pool, req);
      const pub = ctx ? [] : (await deps.pool.query(`SELECT slug, name, path, access FROM access_tools WHERE enabled AND access = 'public' ORDER BY sort_order, slug`)).rows;
      return res.status(200).json({
        ok: true,
        configured: true,
        enforced: true,
        loggedIn: Boolean(ctx),
        isOwner: Boolean(ctx?.isOwner),
        via: ctx?.via || null,
        joinUrl: JOIN_URL,
        user: ctx ? { name: ctx.user.name, email: ctx.user.email, picture: ctx.user.picture } : null,
        tools: ctx ? ctx.tools.filter((t) => t.enabled).map((t) => ({ slug: t.slug, name: t.name, path: t.path, access: t.access, allowed: ctx.allowed.has(t.slug) })) : pub.map((t) => ({ ...t, allowed: true }))
      });
    }
    if (sub === "logout" && req.method === "POST") {
      if (!sameOrigin2(req)) return res.status(403).json({ ok: false });
      await revokeSession(deps.pool, req);
      addCookie(res, siteCookie("", 0));
      return res.status(200).json({ ok: true });
    }
    if (sub === "login" && req.method === "GET") {
      if (!googleConfigured()) return errorPage(res, "El inicio de sesi\xF3n con Google a\xFAn no est\xE1 configurado en el servidor.", 503);
      return startOauth(req, res, { phase: "login", next: req.query?.next, scope: SCOPE_LOGIN });
    }
    if (sub === "connect" && req.method === "GET") {
      if (!googleConfigured()) return errorPage(res, "Faltan GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET en Cloudflare.", 503);
      const admin = await deps.getAdminSession();
      if (!admin) {
        res.status(303).setHeader("Location", "/admin/login").end();
        return;
      }
      return startOauth(req, res, { phase: "connect", next: "/admin/members", scope: `${SCOPE_LOGIN} ${SCOPE_MEMBERS}`, offline: true, extra: { admin: admin.adminId } });
    }
    if (sub === "callback" && req.method === "GET") {
      if (!googleConfigured()) return errorPage(res, "El inicio de sesi\xF3n con Google a\xFAn no est\xE1 configurado.", 503);
      return await callback(req, res, deps);
    }
    return res.status(404).json({ ok: false, error: "not_found" });
  } catch (err) {
    console.error("auth error:", err);
    return errorPage(res, "Error interno. Int\xE9ntalo de nuevo en un momento.", 500);
  }
}
__name(accessHandler, "accessHandler");

// api/_lib/access/adminUi.js
init_emailCheck();
init_core();
init_google();
init_layout();
var SLUG_RE = /^[a-z0-9-]{2,40}$/;
var MODES = { admin: "Solo yo (administrador)", members: "Miembros e invitados, seg\xFAn nivel", public: "P\xFAblica (cualquiera)" };
function makeAccessAdmin(h) {
  const { esc: esc4, fmtDate: fmtDate2, num: num4, flashBox: flashBox2, audit: audit2 } = h;
  const csrfInput = /* @__PURE__ */ __name((ctx) => `<input type="hidden" name="csrf" value="${esc4(ctx.session.csrf)}">`, "csrfInput");
  async function pageMembers(pool2, ctx) {
    const q = String(ctx.query.q || "").trim().slice(0, 80);
    const [oauth, counts, members, guests, users, tools] = await Promise.all([
      pool2.query("SELECT account_email, connected_at, last_sync_at, last_ok_at, last_error, last_counts, last_import_at, members_api, refresh_token_enc IS NOT NULL AS connected FROM access_oauth WHERE id = 1"),
      pool2.query(`SELECT (SELECT count(*) FROM yt_members WHERE status = 'active')::int active, (SELECT count(*) FROM yt_members WHERE status = 'gone')::int gone,
                         (SELECT count(*) FROM site_users WHERE NOT is_owner)::int accounts,
                         (SELECT count(DISTINCT user_id) FROM site_sessions WHERE revoked_at IS NULL AND expires_at > now())::int sessions`),
      pool2.query(`SELECT m.*, u.email AS web_email, u.last_login_at FROM yt_members m LEFT JOIN site_users u ON u.channel_id = m.channel_id
                   WHERE ($1 = '' OR m.display_name ILIKE '%' || $1 || '%' OR u.email ILIKE '%' || $1 || '%')
                   ORDER BY (m.status = 'active') DESC, m.member_since NULLS LAST, m.display_name LIMIT 500`, [q]),
      pool2.query("SELECT * FROM access_guests WHERE revoked_at IS NULL ORDER BY created_at DESC"),
      pool2.query(`SELECT u.id, u.email, u.name, u.channel_id, u.last_login_at, u.is_owner,
                         (SELECT count(*) FROM site_sessions s WHERE s.user_id = u.id AND s.revoked_at IS NULL AND s.expires_at > now())::int sessions
                    FROM site_users u ORDER BY u.last_login_at DESC NULLS LAST LIMIT 100`),
      pool2.query("SELECT slug, name, access, enabled FROM access_tools ORDER BY sort_order, slug")
    ]);
    const o = oauth.rows[0] || {};
    const c = counts.rows[0];
    const openTools = tools.rows.filter((t) => t.access === "members" && t.enabled);
    const nameOf = Object.fromEntries(tools.rows.map((t) => [t.slug, t.name]));
    const configured = googleConfigured();
    const csv35 = o.last_import_at && Date.now() - new Date(o.last_import_at) > 35 * 864e5;
    const connection = `<div class="card" id="conexion"><h2>Conexi\xF3n con el canal de YouTube</h2>
    ${o.connected ? `<p>Conectado con <b>${esc4(o.account_email || "cuenta de Google")}</b> desde ${fmtDate2(o.connected_at)}.</p>
         <p class="mut">\xDAltima sincronizaci\xF3n: ${fmtDate2(o.last_sync_at)} \xB7 ${o.last_error ? `<span class="bad">${esc4(o.last_error)}</span>` : '<span class="ok">correcta</span>'}${o.members_api === "forbidden" ? " (niveles de membres\xEDa)" : o.last_counts && o.last_counts.source !== "csv" ? ` \xB7 ${num4(o.last_counts.members)} miembros, ${num4(o.last_counts.gone)} bajas, ${num4(o.last_counts.revoked?.sessions)} sesiones retiradas` : ""}</p>
         ${o.members_api === "forbidden" ? '<p class="mut">YouTube no permite a este canal leer la lista de miembros de forma autom\xE1tica (Google solo da ese acceso a mano). Los niveles s\xED se sincronizan solos; la lista de miembros se actualiza subiendo el archivo de Studio aqu\xED abajo.</p>' : ""}` : '<p class="mut">A\xFAn no est\xE1 conectado: sin esto no se puede saber qui\xE9n es miembro.</p>'}
    <div class="acts left" style="margin-top:12px"><a href="/api/auth/connect"${o.connected ? "" : ' class="main"'}>${o.connected ? "Volver a conectar el canal" : "Conectar canal de YouTube"}</a>
    ${o.connected ? `<form method="post" action="/admin/members/sync">${csrfInput(ctx)}<button>Sincronizar ahora</button></form>` : ""}</div>
    <p class="mut" style="margin:12px 0 0">La sincronizaci\xF3n se hace sola cada d\xEDa y retira el acceso a quien ya no sea miembro.</p></div>`;
    return `${head("Miembros", { sub: "Qui\xE9n es miembro del canal, a qui\xE9n has invitado y qu\xE9 cuentas han entrado en la web.", actions: btn("Invitar a alguien", { open: "invitar", ic: "plus" }) })}${flashBox2(ctx.query)}
  ${configured ? "" : '<div class="flash err">Faltan <code>GOOGLE_CLIENT_ID</code> y <code>GOOGLE_CLIENT_SECRET</code> en Cloudflare. Mientras no est\xE9n, el inicio de sesi\xF3n con Google no funciona y las herramientas siguen abiertas.</div>'}
  <div class="grid"><div class="card"><div class="mut">Miembros activos</div><div class="big">${num4(c.active)}</div></div><div class="card"><div class="mut">Bajas</div><div class="big">${num4(c.gone)}</div></div>
    <div class="card"><div class="mut">Cuentas que han entrado</div><div class="big">${num4(c.accounts)}</div></div><div class="card"><div class="mut">Con sesi\xF3n abierta</div><div class="big">${num4(c.sessions)}</div></div></div>
  ${o.connected ? "" : connection}
  <details class="card pop" id="invitar"><summary>Invitar a alguien (acceso manual)</summary><p class="mut">Entra con su cuenta de Google aunque no sea miembro. Solo las herramientas que marques.</p>
    <form class="form" method="post" action="/admin/guests/add">${csrfInput(ctx)}
      <div class="row"><div><label>Email de Google</label><input name="email" type="email" required maxlength="200"></div><div><label>Nota (opcional)</label><input name="note" maxlength="120"></div>
      <div><label>Caduca el (opcional)</label><input name="expires" type="date"></div></div>
      <div class="chk" style="margin-bottom:0"><input type="checkbox" name="all_tools" id="gall"><label for="gall" style="margin:0;color:inherit">Todas las herramientas en modo \xABMiembros e invitados\xBB</label></div>
      <div class="row" style="margin:6px 0 12px">${openTools.map((t) => `<label style="display:flex;align-items:center;margin:4px 0;color:var(--text)"><input type="checkbox" name="tool" value="${esc4(t.slug)}">${esc4(t.name)}</label>`).join("")}</div>
      <button>Dar acceso</button></form></details>
  <div class="card scroll"><h2>Miembros del canal</h2><form method="get" action="/admin/members" class="filters" style="margin-top:0"><input type="search" name="q" placeholder="Buscar por nombre o email" aria-label="Buscar" value="${esc4(q)}"><button class="sec">Buscar</button>${q ? '<a href="/admin/members">Quitar filtro</a>' : ""}</form>
    <table class="rows"><tr><th>Miembro</th><th>Nivel</th><th>Desde</th><th>Estado</th><th>Cuenta en la web</th></tr>
    ${members.rows.map((m) => `<tr><td><b>${esc4(m.display_name || m.channel_id)}</b></td><td data-l="Nivel">${esc4(m.highest_level_name || "\u2014")}</td><td data-l="Desde">${m.member_since ? fmtDate2(m.member_since).split(",")[0] : "\u2014"}</td>
      <td>${m.status === "active" ? '<span class="tag ok">Activo</span>' : `<span class="tag bad">Baja</span><div class="mut">${fmtDate2(m.gone_at)}</div>`}</td>
      <td class="mut">${m.web_email ? `${esc4(m.web_email)}<div>\xFAltimo acceso ${fmtDate2(m.last_login_at)}</div>` : "a\xFAn no ha entrado"}</td></tr>`).join("") || `<tr><td colspan="5" class="mut">${o.connected ? "Sin resultados." : "Conecta el canal para ver los miembros."}</td></tr>`}</table></div>
  <div class="card scroll"><h2>Invitados</h2>${guests.rows.length ? `<table class="rows"><tr><th>Invitado</th><th>Herramientas</th><th>Caduca</th><th></th></tr>${guests.rows.map((g) => `<tr><td><b>${esc4(g.email)}</b><div class="mut">${esc4(g.note || "")}</div></td>
      <td data-l="Herramientas">${g.all_tools ? "Todas" : esc4((g.tool_slugs || []).map((s) => nameOf[s] || s).join(", ") || "\u2014")}</td><td data-l="Caduca">${g.expires_at ? fmtDate2(g.expires_at) : "nunca"}${g.expires_at && new Date(g.expires_at) < /* @__PURE__ */ new Date() ? ' <span class="bad">(caducado)</span>' : ""}</td>
      <td><div class="acts"><form method="post" action="/admin/guests/revoke">${csrfInput(ctx)}<input type="hidden" name="id" value="${g.id}"><button class="del">Quitar acceso</button></form></div></td></tr>`).join("")}</table>` : '<p class="mut" style="margin:0">No has invitado a nadie. Un invitado entra con su cuenta de Google aunque no sea miembro.</p>'}</div>
  <div class="card scroll"><h2>Cuentas que han entrado en la web</h2>
    <table class="rows"><tr><th>Cuenta</th><th>\xDAltimo acceso</th><th>Sesiones</th><th></th></tr>
    ${users.rows.map((u) => `<tr><td>${esc4(u.email)}${u.is_owner ? ' <span class="mut">(t\xFA)</span>' : ""}<div class="mut">${esc4(u.name || "")}</div></td><td data-l="\xDAltimo acceso">${fmtDate2(u.last_login_at)}</td><td data-l="Sesiones">${u.sessions}</td>
      <td>${u.sessions && !u.is_owner ? `<div class="acts"><form method="post" action="/admin/users/revoke">${csrfInput(ctx)}<input type="hidden" name="id" value="${u.id}"><button>Cerrar sesiones</button></form></div>` : ""}</td></tr>`).join("") || '<tr><td colspan="4" class="mut">Nadie ha entrado todav\xEDa.</td></tr>'}</table></div>
  ${o.connected ? connection : ""}
  <details class="card" id="lista"><summary>Subir lista de miembros <small>${o.last_import_at ? `\xFAltima: ${fmtDate2(o.last_import_at)}${csv35 ? ", hace m\xE1s de un mes" : ""}` : "a\xFAn no has subido ninguna"}</small></summary>
    <p class="mut">En YouTube Studio: <b>Ingresos \u2192 Miembros del canal \u2192 Ver los miembros de tu canal</b> y pulsa el icono de descarga (\u2193). Sube aqu\xED ese archivo CSV. La lista sustituye a la anterior: quien ya no aparezca pierde el acceso. Hazlo cada semana o cada mes, o cuando haya altas.</p>
    ${csv35 ? '<p class="bad">La \xFAltima subida es de hace m\xE1s de un mes: conviene subirla de nuevo.</p>' : ""}
    <form class="form" method="post" action="/admin/members/import">${csrfInput(ctx)}
      <label>Archivo CSV de Studio</label><input type="file" accept=".csv,text/csv,text/plain" data-csv-file>
      <label>\u2026o pega aqu\xED su contenido</label><textarea name="csv" rows="3" required data-csv-text placeholder="Se rellena solo al elegir el archivo"></textarea>
      <p style="margin-top:12px"><button>Subir lista</button></p></form></details>`;
  }
  __name(pageMembers, "pageMembers");
  async function pageTools(pool2, ctx) {
    const [tools, levels, lt, edit] = await Promise.all([
      pool2.query("SELECT * FROM access_tools ORDER BY sort_order, slug"),
      pool2.query("SELECT * FROM access_levels WHERE active ORDER BY sort_order, name"),
      pool2.query("SELECT level_id, tool_slug FROM access_level_tools"),
      ctx.query.edit ? pool2.query("SELECT * FROM access_tools WHERE slug = $1", [String(ctx.query.edit)]) : { rows: [] }
    ]);
    const open = tools.rows.filter((t2) => t2.access === "members");
    const on = new Set(lt.rows.map((r) => `${r.level_id}|${r.tool_slug}`));
    const t = edit.rows[0] || { slug: "", name: "", description: "", path: "/", enabled: true, access: "admin", sort_order: tools.rows.length ? Math.max(...tools.rows.map((x) => x.sort_order)) + 10 : 10 };
    const modes = /* @__PURE__ */ __name((sel) => Object.entries(MODES).map(([k, l]) => `<option value="${k}"${sel === k ? " selected" : ""}>${l}</option>`).join(""), "modes");
    return `${head("Herramientas", { sub: "Qui\xE9n puede usar cada herramienta de la web: solo t\xFA, los miembros seg\xFAn su nivel o cualquiera.", actions: btn("A\xF1adir herramienta", { open: "nueva", ic: "plus" }) })}${flashBox2(ctx.query)}
  <details class="card pop" id="nueva"${edit.rows[0] ? " open" : ""}><summary>${edit.rows[0] ? `Editar \xAB${esc4(t.name)}\xBB` : "A\xF1adir una herramienta"}</summary>
    <form class="form" method="post" action="/admin/tools/save">${csrfInput(ctx)}<input type="hidden" name="editing" value="${edit.rows[0] ? "1" : ""}">
      <div class="row"><div><label>Identificador (a-z, 0-9, guiones)</label><input name="slug" required pattern="[a-z0-9\\-]{2,40}" value="${esc4(t.slug)}" ${edit.rows[0] ? "readonly" : ""}></div><div><label>Nombre</label><input name="name" required maxlength="80" value="${esc4(t.name)}"></div>
      <div><label>Ruta en la web</label><input name="path" required maxlength="120" value="${esc4(t.path)}"></div><div><label>Orden</label><input name="sort_order" type="number" value="${esc4(t.sort_order)}"></div></div>
      <label>Descripci\xF3n</label><input name="description" maxlength="200" value="${esc4(t.description)}">
      <div class="chk"><input type="checkbox" name="enabled" id="te" ${t.enabled ? "checked" : ""}><label for="te" style="margin:0;color:inherit">Activa</label></div>
      <label>Qui\xE9n puede usarla</label><select name="access">${modes(t.access)}</select>
      <p><button>Guardar</button> ${edit.rows[0] ? '<a href="/admin/tools" style="color:var(--mut);margin-left:10px">cancelar</a>' : ""}</p></form>
    <p class="mut">Para que una herramienta <b>nueva</b> quede protegida, su p\xE1gina debe envolverse con <code>ToolGate</code> con este mismo identificador (ver docs/acceso-miembros.md). Aqu\xED solo se decide qui\xE9n la puede usar.</p></details>
  <div class="card scroll"><h2>Qui\xE9n puede usar cada una</h2><table class="rows"><tr><th>Herramienta</th><th>Ruta</th><th>Qui\xE9n puede usarla</th><th></th></tr>
    ${tools.rows.map((x) => `<tr><td><b>${esc4(x.name)}</b> ${x.enabled ? "" : '<span class="tag bad">Desactivada</span>'}<div class="mut">${esc4(x.description)}</div></td><td data-l="Ruta"><code style="white-space:nowrap">${esc4(x.path)}</code></td>
      <td><form method="post" action="/admin/tools/mode" class="acts left" style="flex-wrap:nowrap">${csrfInput(ctx)}<input type="hidden" name="slug" value="${esc4(x.slug)}"><select name="access" aria-label="Qui\xE9n puede usar ${esc4(x.name)}" style="height:34px;padding:0 8px;font-size:13px;min-width:150px">${modes(x.access)}</select><button>Cambiar</button></form></td>
      <td><div class="acts"><a href="/admin/tools?edit=${esc4(x.slug)}#nueva">Editar</a>
        <form method="post" action="/admin/tools/delete">${csrfInput(ctx)}<input type="hidden" name="slug" value="${esc4(x.slug)}"><button class="del">Quitar</button></form></div></td></tr>`).join("")}</table></div>
  <div class="card scroll"><h2>Qu\xE9 herramienta incluye cada nivel</h2><p class="mut">Marca lo que puede usar cada nivel de membres\xEDa. \xABCualquier miembro\xBB se suma a lo del nivel. Los niveles aparecen al sincronizar con YouTube. Solo aparecen las herramientas puestas en modo \xABMiembros e invitados\xBB (se elige en la lista de arriba).</p>${open.length ? "" : '<p class="mut" style="margin-bottom:0"><b>Ninguna herramienta est\xE1 en modo \xABMiembros e invitados\xBB.</b> C\xE1mbialo en la lista de arriba para poder asignarlas por nivel.</p>'}
    ${open.length ? `<form method="post" action="/admin/tools/matrix">${csrfInput(ctx)}
    <table data-nosort><tr><th>Nivel</th>${open.map((x) => `<th>${esc4(x.name)}${x.enabled ? "" : '<div class="bad">desactivada</div>'}</th>`).join("")}</tr>
    ${levels.rows.map((l) => `<tr><td><b>${esc4(l.name)}</b></td>${open.map((x) => `<td><input type="checkbox" name="lt" value="${esc4(l.level_id)}|${esc4(x.slug)}" ${on.has(`${l.level_id}|${x.slug}`) ? "checked" : ""}></td>`).join("")}</tr>`).join("")}</table>
    <p style="margin-top:14px"><button>Guardar permisos</button></p></form>` : ""}</div>`;
  }
  __name(pageTools, "pageTools");
  const actions = {
    async "members/sync"(pool2, ctx) {
      const r = await syncMembers(pool2);
      await audit2(pool2, ctx.session, "members_sync", r, ctx.ip);
      if (r.error) return ["/admin/members", "e", `No se pudo sincronizar: ${r.error}`];
      if (r.skipped) return ["/admin/members", "e", "Primero conecta el canal de YouTube."];
      if (r.csvOnly) return ["/admin/members", "m", `Niveles actualizados (${r.levels}). La lista de miembros no se puede leer autom\xE1ticamente: s\xFAbela con el archivo de Studio.`];
      return ["/admin/members", "m", `Sincronizado: ${r.members} miembros, ${r.gone} bajas, ${r.revoked.sessions} sesiones retiradas.`];
    },
    async "members/import"(pool2, ctx) {
      const text2 = String(ctx.body.csv || "");
      if (!text2.trim()) return ["/admin/members", "e", "Elige el archivo CSV de Studio."];
      if (text2.length > 2e6) return ["/admin/members", "e", "El archivo es demasiado grande."];
      const r = await importMembersCsv(pool2, text2);
      await audit2(pool2, ctx.session, "members_import", r.error ? { error: r.error } : { members: r.members, gone: r.gone, sessions: r.revoked.sessions, unknownLevels: r.unknownLevels }, ctx.ip);
      if (r.error) return ["/admin/members", "e", r.error];
      return ["/admin/members", "m", `Lista subida: ${r.members} miembros activos, ${r.gone} bajas, ${r.revoked.sessions} sesiones retiradas.${r.unknownLevels.length ? ` Niveles que no reconozco (pulsa \xABSincronizar ahora\xBB para traer los niveles y vuelve a subirla): ${r.unknownLevels.join(", ")}.` : ""}`];
    },
    async "guests/add"(pool2, ctx) {
      const email = String(ctx.body.email || "").trim().toLowerCase().slice(0, 200);
      if (!/^[a-z0-9][a-z0-9._%+'-]*@[a-z0-9.-]+\.[a-z]{2,}$/.test(email) || checkEmail(email)?.sure) return ["/admin/members", "e", "Email no v\xE1lido o mal escrito."];
      const { rows: valid } = await pool2.query("SELECT slug FROM access_tools WHERE access = 'members'");
      const ok = new Set(valid.map((r2) => r2.slug));
      const picked = [].concat(ctx.body.tool || []).map(String).filter((s) => ok.has(s));
      const all = ctx.body.all_tools === "on";
      if (!all && !picked.length) return ["/admin/members", "e", "Marca al menos una herramienta (o \xABtodas\xBB)."];
      const exp = /^\d{4}-\d{2}-\d{2}$/.test(String(ctx.body.expires || "")) ? /* @__PURE__ */ new Date(`${ctx.body.expires}T23:59:59+01:00`) : null;
      const r = await pool2.query(
        `INSERT INTO access_guests (email, note, tool_slugs, all_tools, expires_at) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (lower(email)) WHERE revoked_at IS NULL DO UPDATE
           SET note = EXCLUDED.note, tool_slugs = EXCLUDED.tool_slugs, all_tools = EXCLUDED.all_tools, expires_at = EXCLUDED.expires_at`,
        [email, String(ctx.body.note || "").slice(0, 120) || null, picked, all, exp]
      );
      await audit2(pool2, ctx.session, "guest_saved", { email, all, tools: picked, rows: r.rowCount }, ctx.ip);
      await revokeLostAccess(pool2);
      return ["/admin/members", "m", `Acceso guardado para ${email}. Debe entrar con esa cuenta de Google.`];
    },
    async "guests/revoke"(pool2, ctx) {
      const r = await pool2.query("UPDATE access_guests SET revoked_at = now() WHERE id = $1 AND revoked_at IS NULL RETURNING email", [parseInt(ctx.body.id, 10) || 0]);
      await audit2(pool2, ctx.session, "guest_revoked", { email: r.rows[0]?.email }, ctx.ip);
      const rev = await revokeLostAccess(pool2);
      return ["/admin/members", "m", `Acceso retirado${rev.sessions ? ` y ${rev.sessions} sesi\xF3n(es) cerrada(s)` : ""}.`];
    },
    async "users/revoke"(pool2, ctx) {
      const id = parseInt(ctx.body.id, 10) || 0;
      const r = await pool2.query(`UPDATE site_sessions SET revoked_at = now(), revoked_reason = 'admin' WHERE user_id = $1 AND revoked_at IS NULL AND user_id IN (SELECT id FROM site_users WHERE NOT is_owner)`, [id]);
      await audit2(pool2, ctx.session, "user_sessions_revoked", { id, sessions: r.rowCount }, ctx.ip);
      return ["/admin/members", "m", `${r.rowCount} sesi\xF3n(es) cerrada(s). Podr\xE1 volver a entrar si todav\xEDa tiene acceso.`];
    },
    async "tools/matrix"(pool2, ctx) {
      const [{ rows: lv }, { rows: tl }] = await Promise.all([pool2.query("SELECT level_id FROM access_levels WHERE active"), pool2.query(`SELECT slug FROM access_tools WHERE access = 'members'`)]);
      const levels = new Set(lv.map((r) => r.level_id)), slugs = new Set(tl.map((r) => r.slug));
      const pairs = [].concat(ctx.body.lt || []).map((v) => {
        const i = String(v).lastIndexOf("|");
        return [String(v).slice(0, i), String(v).slice(i + 1)];
      }).filter(([l, s]) => levels.has(l) && slugs.has(s));
      const client = await pool2.connect();
      try {
        await client.query("BEGIN");
        await client.query("DELETE FROM access_level_tools WHERE level_id = ANY($1::text[])", [[...levels]]);
        for (const [l, s] of pairs) await client.query("INSERT INTO access_level_tools (level_id, tool_slug) VALUES ($1,$2) ON CONFLICT DO NOTHING", [l, s]);
        await client.query("COMMIT");
      } catch (err) {
        await client.query("ROLLBACK").catch(() => {
        });
        throw err;
      } finally {
        client.release();
      }
      await audit2(pool2, ctx.session, "tool_matrix_saved", { pairs: pairs.length }, ctx.ip);
      const rev = await revokeLostAccess(pool2);
      return ["/admin/tools", "m", `Permisos guardados.${rev.sessions ? ` ${rev.sessions} sesi\xF3n(es) sin acceso cerradas.` : ""}`];
    },
    async "tools/save"(pool2, ctx) {
      const b = ctx.body;
      const slug = String(b.slug || "").trim();
      const name = String(b.name || "").trim().slice(0, 80);
      const path = String(b.path || "").trim().slice(0, 120);
      if (!SLUG_RE.test(slug) || !name || !/^\/[A-Za-z0-9\-._~/]*$/.test(path)) return ["/admin/tools", "e", "Revisa el identificador, el nombre y la ruta (debe empezar por /)."];
      const vals = [slug, name, String(b.description || "").slice(0, 200), path, b.enabled === "on", MODES[b.access] ? b.access : "admin", parseInt(b.sort_order, 10) || 0];
      if (b.editing) await pool2.query("UPDATE access_tools SET name=$2, description=$3, path=$4, enabled=$5, access=$6, sort_order=$7, updated_at=now() WHERE slug=$1", vals);
      else {
        const r = await pool2.query("INSERT INTO access_tools (slug, name, description, path, enabled, access, sort_order) VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (slug) DO NOTHING", vals);
        if (!r.rowCount) return ["/admin/tools", "e", "Ya existe una herramienta con ese identificador."];
      }
      if (vals[5] !== "members") await pool2.query("DELETE FROM access_level_tools WHERE tool_slug = $1", [slug]);
      await audit2(pool2, ctx.session, "tool_saved", { slug, enabled: vals[4], access: vals[5] }, ctx.ip);
      const rev = await revokeLostAccess(pool2);
      return ["/admin/tools", "m", `Herramienta guardada.${rev.sessions ? ` ${rev.sessions} sesi\xF3n(es) sin acceso cerradas.` : ""}`];
    },
    async "tools/mode"(pool2, ctx) {
      const slug = String(ctx.body.slug || ""), access = String(ctx.body.access || "");
      if (!MODES[access]) return ["/admin/tools", "e", "Modo no v\xE1lido."];
      const r = await pool2.query("UPDATE access_tools SET access = $2, updated_at = now() WHERE slug = $1", [slug, access]);
      if (!r.rowCount) return ["/admin/tools", "e", "Herramienta no encontrada."];
      if (access !== "members") await pool2.query("DELETE FROM access_level_tools WHERE tool_slug = $1", [slug]);
      await audit2(pool2, ctx.session, "tool_mode", { slug, access }, ctx.ip);
      const rev = await revokeLostAccess(pool2);
      return ["/admin/tools", "m", `\xAB${slug}\xBB: ${MODES[access]}.${access === "members" ? " Ahora as\xEDgnala a un nivel en la tabla de arriba." : ""}${rev.sessions ? ` ${rev.sessions} sesi\xF3n(es) sin acceso cerradas.` : ""}`];
    },
    async "tools/delete"(pool2, ctx) {
      const slug = String(ctx.body.slug || "");
      await pool2.query("DELETE FROM access_tools WHERE slug = $1", [slug]);
      await audit2(pool2, ctx.session, "tool_deleted", { slug }, ctx.ip);
      await revokeLostAccess(pool2);
      return ["/admin/tools", "m", "Herramienta quitada del registro."];
    }
  };
  return { views: { members: pageMembers, tools: pageTools }, actions };
}
__name(makeAccessAdmin, "makeAccessAdmin");
var MEMBERS_JS = `document.querySelectorAll('[data-csv-file]').forEach(function(i){i.onchange=function(){var f=i.files&&i.files[0];if(!f)return;var r=new FileReader();r.onload=function(){var t=i.form.querySelector('[data-csv-text]');t.value=r.result;};r.readAsText(f);};});`;

// api/admin.js
init_google();
init_core();
init_mail();

// api/_lib/newsletter/subscribersUi.js
init_core2();
init_layout();
var PAGE = 50;
var URL_BASE = "/admin/subscribers";
var STATES = { "": "Todos", si: "Reciben emails", no: "No reciben", baja: "Bajas y direcciones que fallan", falla: "Solo direcciones que fallan" };
var OUT = { unsubscribed: "Baja", bounced: "No le llegan", invalid: "Direcci\xF3n mal escrita" };
var CAN_ENABLE = `s.status = 'active' AND (s.consent_marketing OR (s.source LIKE 'lista-espera-curso%' AND s.unsubscribed_at IS NULL AND NOT EXISTS (SELECT 1 FROM newsletter_bajas b WHERE b.subscriber_id = s.id)))`;
var SORTS = { persona: "lower(s.email)", origen: "lower(s.source)", alta: "s.created_at", estado: `(CASE WHEN s.status <> 'active' THEN 2 WHEN ${CAN_RECEIVE} THEN 0 ELSE 1 END)` };
var USUAL = "-alta";
var SORT_COLS = [["persona", "Persona"], ["origen", "Origen"], ["alta", "Se apunt\xF3"], ["estado", "Estado"]];
function makeSubscribersAdmin({ esc: esc4, fmtDate: fmtDate2, num: num4, flashBox: flashBox2, audit: audit2 }) {
  function readFilter(src = {}) {
    const sort = readSort(src.orden, Object.keys(SORTS), USUAL);
    const f = { q: oneLine(src.q, 80), st: src.st in STATES ? src.st : "", o: oneLine(src.o, 60), orden: sort.value, sort };
    const params = [], where = ["true"];
    if (f.q) {
      params.push(`%${f.q.replace(/[\\%_]/g, "\\$&")}%`);
      where.push(`(s.email ILIKE $1 OR concat_ws(' ', s.first_name, s.last_name) ILIKE $1)`);
    }
    if (f.o) {
      params.push(f.o);
      where.push(`s.source = $${params.length}`);
    }
    if (f.st === "si") where.push(CAN_RECEIVE);
    if (f.st === "no") where.push(`s.status = 'active' AND NOT (${CAN_RECEIVE})`);
    if (f.st === "baja") where.push(`s.status <> 'active'`);
    if (f.st === "falla") where.push(`s.status = 'bounced'`);
    return { ...f, params, where: where.join(" AND ") };
  }
  __name(readFilter, "readFilter");
  const listUrl = /* @__PURE__ */ __name((f, pg2, orden = f.orden) => {
    const u = new URLSearchParams(Object.entries({ q: f.q, st: f.st, o: f.o, orden: orden === USUAL ? "" : orden, pg: pg2 > 1 ? pg2 : "" }).filter(([, v]) => v));
    return `${URL_BASE}${u.size ? `?${u}` : ""}`;
  }, "listUrl");
  async function page2(pool2, ctx) {
    const f = readFilter(ctx.query);
    const [{ rows: [t] }, { rows: [{ n: found }] }, { rows: sources }] = await Promise.all([
      pool2.query(`SELECT count(*)::int total, count(*) FILTER (WHERE ${CAN_RECEIVE})::int yes, count(*) FILTER (WHERE s.status = 'active' AND NOT (${CAN_RECEIVE}))::int no, count(*) FILTER (WHERE s.status <> 'active')::int out, count(*) FILTER (WHERE s.status = 'bounced')::int dead FROM subscribers s`),
      pool2.query(`SELECT count(*)::int n FROM subscribers s WHERE ${f.where}`, f.params),
      pool2.query("SELECT source, count(*)::int n FROM subscribers GROUP BY 1 ORDER BY n DESC")
    ]);
    const pages = Math.max(1, Math.ceil(found / PAGE)), pg2 = Math.min(pages, Math.max(1, parseInt(ctx.query.pg, 10) || 1));
    const { rows } = await pool2.query(`SELECT s.*, (${CAN_RECEIVE}) gets, (${CAN_ENABLE}) can FROM subscribers s WHERE ${f.where} ORDER BY ${SORTS[f.sort.key]} ${f.sort.dir < 0 ? "DESC" : "ASC"}, s.created_at DESC, s.id DESC LIMIT ${PAGE} OFFSET ${(pg2 - 1) * PAGE}`, f.params);
    const csrf = `<input type="hidden" name="csrf" value="${esc4(ctx.session.csrf)}">`;
    const keep = csrf + Object.entries({ q: f.q, st: f.st, o: f.o, orden: f.orden, pg: pg2 }).map(([k, v]) => `<input type="hidden" name="${k}" value="${esc4(v)}">`).join("");
    const opt = /* @__PURE__ */ __name((v, l, on) => `<option value="${esc4(v)}"${on ? " selected" : ""}>${esc4(l)}</option>`, "opt");
    const state = /* @__PURE__ */ __name((r) => r.status !== "active" ? `<span class="tag">${OUT[r.status] || esc4(r.status)}</span>` : r.gets ? '<span class="tag ok">Recibe emails</span>' : `<span class="tag">No recibe</span>${r.can ? "" : '<div class="mut">sin permiso</div>'}`, "state");
    const one = /* @__PURE__ */ __name((r, act, label, cls = "") => `<form method="post" action="${URL_BASE}/receive">${keep}<input type="hidden" name="scope" value="sel"><input type="hidden" name="ids" value="${r.id}"><button name="act" value="${act}"${cls}>${label}</button></form>`, "one");
    return `${head("Suscriptores", { sub: "Qui\xE9n est\xE1 apuntado a tus emails. Desactivar no es dar de baja: puedes volver a activar a esa persona cuando quieras. Para darla de baja o de alta, entra en su ficha.", actions: `${btn("A\xF1adir suscriptor", { open: "nuevo", ic: "plus" })}${btn("Descargar CSV", { href: `${URL_BASE}/export`, sec: true })}` })}${flashBox2(ctx.query)}
  <details class="card pop" id="nuevo"><summary>A\xF1adir un suscriptor</summary><form class="form" method="post" action="${URL_BASE}/add">${csrf}
    <div class="row"><div><label>Email</label><input name="email" type="email" required></div><div><label>Nombre</label><input name="first_name" maxlength="80"></div><div><label>Origen</label><input name="source" value="manual" maxlength="60"></div></div>
    <div class="chk"><input type="checkbox" name="consent" id="c"><label for="c" style="margin:0;color:inherit">Ha dado su consentimiento para recibir emails</label></div><button>A\xF1adir</button></form></details>
  <div class="grid">${[["Total", t.total], ["Reciben emails", t.yes], ["No reciben", t.no], ["Bajas y fallidos", t.out]].map(([l, v]) => `<div class="card"><div class="mut">${l}</div><div class="big">${num4(v)}</div></div>`).join("")}</div>
  ${t.dead ? `<details class="card"><summary style="cursor:pointer;font-weight:650">Eliminar ${t.dead === 1 ? "la direcci\xF3n que falla" : `las ${num4(t.dead)} direcciones que fallan`}\u2026</summary>
    <p class="mut">Rechazaron un email y ya no se les env\xEDa. Se borran con su historial y no se puede deshacer. Tampoco volver\xE1n a entrar si importas la lista. <a style="color:var(--acc)" href="${URL_BASE}?st=falla">Ver cu\xE1les son</a></p>
    <form method="post" action="${URL_BASE}/purge">${csrf}<input type="hidden" name="expect" value="${t.dead}"><button class="danger">Eliminar</button></form></details>` : ""}
  <form method="get" action="${URL_BASE}" class="filters"><input type="search" name="q" value="${esc4(f.q)}" placeholder="Buscar por email o nombre" aria-label="Buscar">
    <select name="st" aria-label="Estado">${Object.entries(STATES).map(([k, l]) => opt(k, l, k === f.st)).join("")}</select>
    <select name="o" aria-label="Origen">${opt("", "Todos los or\xEDgenes", !f.o)}${sources.map((s) => opt(s.source, `${s.source} (${s.n})`, s.source === f.o)).join("")}</select>
    ${sortPick(f.sort, SORT_COLS)}<button class="sec">Buscar</button>${f.q || f.st || f.o || f.orden ? `<a class="btn sec" href="${URL_BASE}">Quitar filtros</a>` : ""}</form>
  <form method="post" action="${URL_BASE}/receive" id="bulk" class="acts bulk">${keep}<input type="hidden" name="expect" value="${found}">
    <select name="scope" aria-label="A cu\xE1les"><option value="sel">Marcadas</option><option value="all">Las ${num4(found)} de esta b\xFAsqueda</option></select>
    <button name="act" value="on" class="go">Activar</button><button name="act" value="off">Desactivar</button></form>
  <div class="card scroll"><table class="rows" data-server><tr><th class="pick"><input type="checkbox" id="all" aria-label="Marcar todas las de esta p\xE1gina"></th>${SORT_COLS.map(([key, label]) => sortHead(label, key, f.sort, (o) => listUrl(f, 1, o), { desc: key === "alta", pick: { origen: "o", estado: "st" }[key] })).join("")}<th></th></tr>
  ${rows.map((r) => `<tr><td class="pick"><input type="checkbox" name="ids" value="${r.id}" form="bulk" aria-label="Marcar ${esc4(r.email)}"></td>
    <td><a href="/admin/emails/stats?persona=${r.id}">${esc4(r.email)}</a><div class="mut">${esc4([[r.first_name, r.last_name].filter(Boolean).join(" "), r.country].filter(Boolean).join(" \xB7 "))}</div></td>
    <td class="mut" data-l="Origen">${esc4(r.source)}</td><td class="mut" data-l="Se apunt\xF3" style="white-space:nowrap">${fmtDate2(r.created_at)}</td><td>${state(r)}</td>
    <td><div class="acts"><a href="/admin/emails/stats?persona=${r.id}#editar">Editar</a>${r.gets ? one(r, "off", "Desactivar") : r.can ? one(r, "on", "Activar", ' class="go"') : ""}</div></td></tr>`).join("") || '<tr><td colspan="6" class="mut">Sin resultados.</td></tr>'}
  </table>${pages > 1 ? `<div class="acts pager">${pg2 > 1 ? `<a href="${esc4(listUrl(f, pg2 - 1))}">Anterior</a>` : ""}<span class="mut">P\xE1gina ${pg2} de ${pages}</span>${pg2 < pages ? `<a href="${esc4(listUrl(f, pg2 + 1))}">Siguiente</a>` : ""}</div>` : ""}</div>
  <p class="mut">\xABDescargar CSV\xBB incluye solo a quienes reciben emails.</p>`;
  }
  __name(page2, "page");
  const back = /* @__PURE__ */ __name((b) => listUrl(readFilter(b), parseInt(b.pg, 10) || 1), "back");
  const actions = {
    /** Activa o desactiva a las marcadas o a todas las de la búsqueda. */
    async "subscribers/receive"(pool2, ctx) {
      const b = ctx.body, f = readFilter(b), to = back(b), all = b.scope === "all", on = b.act === "on";
      const ids = [].concat(b.ids || []).map((v) => parseInt(v, 10)).filter((v) => v > 0);
      if (!on && b.act !== "off") return [to, "e", "Elige qu\xE9 hacer."];
      if (!all && !ids.length) return [to, "e", "Marca al menos una persona."];
      const scope = all ? f.where : "s.id = ANY($1::bigint[])", params = all ? f.params : [ids];
      const { rows: [{ n }] } = await pool2.query(`SELECT count(*)::int n FROM subscribers s WHERE ${scope}`, params);
      if (all && n !== Number(b.expect)) return [to, "e", "La lista ha cambiado desde que la abriste. Rev\xEDsala y vuelve a pulsar."];
      const course = `s.source LIKE 'lista-espera-curso%'`;
      const { rowCount } = on ? await pool2.query(`UPDATE subscribers s SET receives = true, consent_marketing = true,
            consent_note = CASE WHEN s.consent_marketing THEN s.consent_note ELSE '${COURSE_TRACKING}. Activado en el panel.' || coalesce(' ' || s.consent_note, '') END,
            interests = CASE WHEN ${course} AND NOT 'curso' = ANY(s.interests) THEN s.interests || '{curso}'::text[] ELSE s.interests END
            WHERE ${scope} AND ${CAN_ENABLE}`, params) : await pool2.query(`UPDATE subscribers s SET receives = false WHERE ${scope} AND s.status = 'active'`, params);
      await audit2(pool2, ctx.session, on ? "subscribers_on" : "subscribers_off", { n: rowCount, ...all ? { q: f.q, st: f.st, o: f.o } : { ids: ids.slice(0, 100) } }, ctx.ip);
      const skipped = n - rowCount, s = rowCount === 1 ? "" : "s";
      return [to, "m", `${rowCount} persona${s} ${on ? "activada" : "desactivada"}${s}.${skipped ? ` ${skipped} sin cambiar: ${on ? "se dieron de baja, su direcci\xF3n falla o no han dado permiso" : "ya estaban de baja o su direcci\xF3n falla"}.` : ""}`];
    },
    /** Elimina de una vez a quienes rechazaron un email. Solo queda la huella de la dirección, para no volver a importarla. */
    async "subscribers/purge"(pool2, ctx) {
      const { rows: [r] } = await pool2.query(
        `WITH dead AS (SELECT id, email FROM subscribers WHERE status = 'bounced' AND (SELECT count(*) FROM subscribers WHERE status = 'bounced') = $1),
         keep AS (INSERT INTO newsletter_rechazadas (email_hash) SELECT encode(sha256(convert_to(lower(email), 'UTF8')), 'hex') FROM dead ON CONFLICT DO NOTHING),
         gone AS (DELETE FROM subscribers s USING dead WHERE s.id = dead.id RETURNING s.id)
         SELECT count(*)::int n FROM gone`,
        [parseInt(ctx.body.expect, 10) || 0]
      );
      if (!r.n) return [URL_BASE, "e", "La lista ha cambiado desde que la abriste. Rev\xEDsala y vuelve a pulsar."];
      await audit2(pool2, ctx.session, "subscribers_purged", { n: r.n }, ctx.ip);
      return [URL_BASE, "m", r.n === 1 ? "1 direcci\xF3n eliminada." : `${r.n} direcciones eliminadas.`];
    },
    /** Corrige los datos de una persona, también si está de baja. No toca su permiso, su baja ni su historial. */
    async "subscribers/edit"(pool2, ctx) {
      const id = parseInt(ctx.body.id, 10) || 0, to = `/admin/emails/stats?persona=${id}`;
      const { rows: [s] } = await pool2.query("SELECT email, status FROM subscribers WHERE id = $1", [id]);
      if (!s) return [URL_BASE, "e", "Esa persona no existe."];
      const email = cleanEmail(ctx.body.email), changed = email !== s.email.toLowerCase();
      if (!email || changed && looksMistyped(email)) return [to, "e", "Ese email no est\xE1 bien escrito. No se ha guardado nada."];
      const text2 = /* @__PURE__ */ __name((v, max) => oneLine(v, max) || null, "text");
      try {
        await pool2.query(`UPDATE subscribers SET email = CASE WHEN $6 THEN $2 ELSE email END, first_name = $3, last_name = $4, country = $5,
            receives = CASE WHEN $6 AND status IN ('invalid','bounced') THEN false ELSE receives END, status = CASE WHEN $6 AND status IN ('invalid','bounced') THEN 'active' ELSE status END
          WHERE id = $1`, [id, email, text2(ctx.body.first_name, 80), text2(ctx.body.last_name, 120), text2(ctx.body.country, 60), changed]);
      } catch (err) {
        if (err.code === "23505") return [to, "e", "Ese email ya es de otra persona de la lista. No se ha guardado nada."];
        throw err;
      }
      await audit2(pool2, ctx.session, "subscriber_edited", { id, email: changed }, ctx.ip);
      return [to, "m", changed && ["invalid", "bounced"].includes(s.status) ? "Guardado. Sigue sin recibir emails: act\xEDvala en Suscriptores cuando quieras." : "Guardado."];
    },
    async "subscribers/status"(pool2, ctx) {
      const id = parseInt(ctx.body.id, 10) || 0, to = `/admin/emails/stats?persona=${id}`;
      if (ctx.body.status === "active") {
        const { rowCount } = await pool2.query(
          `WITH old AS (SELECT id, unsubscribed_at FROM subscribers WHERE id = $1 AND status = 'unsubscribed' FOR UPDATE),
           s AS (UPDATE subscribers s SET status = 'active', receives = true, consent_marketing = true, unsubscribed_at = NULL,
             consent_note = 'Reactivado por el administrador el ' || to_char(now() AT TIME ZONE 'Europe/Madrid', 'DD/MM/YYYY') || '.' || coalesce(' ' || s.consent_note, ''),
             tracking_ok = coalesce(s.tracking_note, '') NOT LIKE 'Retirado%', tracking_note = coalesce(s.tracking_note, $2) FROM old WHERE s.id = old.id RETURNING s.id),
           last AS (UPDATE newsletter_bajas SET reactivated_at = now() WHERE id = (SELECT b.id FROM newsletter_bajas b JOIN old ON old.id = b.subscriber_id WHERE b.reactivated_at IS NULL ORDER BY b.at DESC, b.id DESC LIMIT 1) RETURNING id),
           -- Las bajas hechas desde el panel no ten\xEDan fila propia
           add AS (INSERT INTO newsletter_bajas (subscriber_id, at, reactivated_at) SELECT id, coalesce(unsubscribed_at, now()), now() FROM old WHERE NOT EXISTS (SELECT 1 FROM last))
           SELECT id FROM s`,
          [id, ADMIN_TRACKING]
        );
        if (!rowCount) return [to, "e", "Esa persona no est\xE1 de baja."];
        await audit2(pool2, ctx.session, "subscriber_status", { id, status: "active" }, ctx.ip);
        return [to, "m", "Hecho. Vuelve a recibir emails."];
      }
      if (ctx.body.status !== "unsubscribed") return [to, "e", "Elige qu\xE9 hacer."];
      await pool2.query(`WITH u AS (UPDATE subscribers SET status = 'unsubscribed', consent_marketing = false, tracking_ok = false, visit = NULL, unsubscribed_at = now() WHERE id = $1 AND status = 'active' RETURNING id)
        DELETE FROM web_trails t USING u WHERE t.subscriber_id = u.id`, [id]);
      await audit2(pool2, ctx.session, "subscriber_status", { id, status: "unsubscribed" }, ctx.ip);
      return [to, "m", "Dado de baja."];
    }
  };
  return { views: { subscribers: page2 }, actions };
}
__name(makeSubscribersAdmin, "makeSubscribersAdmin");

// api/_lib/newsletter/calendarUi.js
init_mail();
init_auto();
init_config();
init_core2();
init_schedule();
var CAL = "/admin/emails/calendar";
var TPL = "/admin/emails/templates";
var PICKS = 20;
var MAX_AHEAD = 3660;
var WEEK = ["Lunes", "Martes", "Mi\xE9rcoles", "Jueves", "Viernes", "S\xE1bado", "Domingo"];
var MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
var ORIGIN = { manual: "escrito a mano", cola: "autom\xE1tico", video1: "v\xEDdeo nuevo", video2: "v\xEDdeo, 2.\xBA aviso" };
var BLOCKS = { "tope semanal": "Se ha llegado al m\xE1ximo de emails de esa semana.", "quitado a mano": "Has quitado el email de este d\xEDa.", "d\xEDa de la semana": "Este d\xEDa de la semana est\xE1 desmarcado en los ajustes.", ritmo: "Todav\xEDa no han pasado los d\xEDas que has puesto entre emails.", "hay uno fijado cerca": "Hay un email fijado en los d\xEDas siguientes." };
var isDay = /* @__PURE__ */ __name((d) => /^\d{4}-\d\d-\d\d$/.test(String(d)) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d, "isDay");
var es = /* @__PURE__ */ __name((d) => d.split("-").reverse().join("/"), "es");
var longDay = /* @__PURE__ */ __name((d) => `${WEEK[weekday(d) - 1]} ${Number(d.slice(8))} de ${MONTHS[Number(d.slice(5, 7)) - 1]}`, "longDay");
var calUrl = /* @__PURE__ */ __name((o = {}) => {
  const u = new URLSearchParams(Object.entries(o).filter(([, v]) => v));
  return `${CAL}${u.size ? `?${u}` : ""}`;
}, "calUrl");
var CALENDAR_JS = `(function(){var f=document.getElementById('mover');if(!f)return;var id='';
document.addEventListener('dragstart',function(e){var a=e.target.closest&&e.target.closest('[data-t]');if(!a)return;id=a.dataset.t;f.elements.from.value=a.closest('[data-day]').dataset.day;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',id)});
[].forEach.call(document.querySelectorAll('[data-day][data-drop]'),function(d){d.addEventListener('dragover',function(e){if(id){e.preventDefault();d.classList.add('over')}});d.addEventListener('dragleave',function(){d.classList.remove('over')});
d.addEventListener('drop',function(e){e.preventDefault();d.classList.remove('over');if(!id||d.dataset.day===f.elements.from.value)return;f.elements.template.value=id;f.elements.day.value=d.dataset.day;f.submit()})});document.addEventListener('dragend',function(){id=''})})();`;
async function firstDay(pool2, cfg) {
  const { day: day2, time } = madrid();
  const { rowCount } = await pool2.query("SELECT 1 FROM email_campaigns WHERE auto_day = $1", [day2]);
  return rowCount || time >= DAY_END ? addDays(day2, 1) : day2;
}
__name(firstDay, "firstDay");
async function upcoming(pool2, cfg) {
  const { day: day2 } = madrid(), [plan, queue, from] = await Promise.all([loadPlan(pool2, cfg, day2), queueList(pool2, { day: day2 }), firstDay(pool2, cfg)]);
  return { next: project(cfg, plan, queue, from, addDays(from, 400))[0], queue: queue.length, week: sentInWeek(plan, day2) };
}
__name(upcoming, "upcoming");
function makeCalendarAdmin({ esc: esc4, num: num4, flashBox: flashBox2, audit: audit2, top, field }) {
  const opt = /* @__PURE__ */ __name((v, l, on) => `<option value="${esc4(v)}"${on ? " selected" : ""}>${esc4(l)}</option>`, "opt");
  const check = /* @__PURE__ */ __name((name, id, on, label, value = "on") => `<div class="chk"><input type="checkbox" name="${name}" id="${id}" value="${value}"${on ? " checked" : ""}><label for="${id}" style="margin:0;color:inherit">${label}</label></div>`, "check");
  function settingsCard(ctx, cfg) {
    return `<div class="card" id="ajustes"><h2>Cu\xE1ndo se env\xEDan</h2><form method="post" action="/admin/emails/auto">${field(ctx)}
      <div class="row"><div><label for="ae">Un email cada (d\xEDas)</label><input id="ae" name="every" type="number" min="1" max="60" value="${cfg.every}"></div>
      <div><label for="ah">Hora de Madrid</label><input id="ah" name="time" type="time" min="09:00" max="21:30" value="${cfg.time}"></div>
      <div><label for="am">M\xE1ximo de emails en 7 d\xEDas</label><input id="am" name="max" type="number" min="1" max="7" value="${cfg.max}"></div></div>
      <label>D\xEDas en los que puede salir</label><div class="days">${WEEK.map((d, i) => check("days", `d${i + 1}`, cfg.days.includes(i + 1), d, i + 1)).join("")}</div>
      <h3>Avisos de v\xEDdeo nuevo</h3>
      ${check("v1", "av1", cfg.v1, "Avisar el d\xEDa que se publica")}
      ${check("v2", "av2", cfg.v2, "Mandar un segundo aviso")}
      <div class="row"><div><label for="avd">D\xEDas entre el primer aviso y el segundo</label><input id="avd" name="v2days" type="number" min="1" max="14" value="${cfg.v2days}"></div><div></div></div>
      ${check("videoAny", "ava", cfg.videoAny, "Avisar del v\xEDdeo aunque ese d\xEDa de la semana est\xE9 desmarcado")}
      ${check("replace", "ar", cfg.replace, "El aviso de un v\xEDdeo cuenta como el email de esos d\xEDas")}
      <h3>En todos</h3>
      ${check("track", "at", cfg.track, "Medir qui\xE9n abre y qui\xE9n pulsa")}
      ${check("members", "ab", cfg.members, "A\xF1adir al final un recuadro \xABHazte miembro\xBB")}
      <p><button>Guardar ajustes</button></p></form></div>
    <div class="card"><h2>Pausas</h2><p class="mut">Entre esas fechas no sale ning\xFAn email autom\xE1tico, tampoco de v\xEDdeos. Las felicitaciones de cada a\xF1o s\xED salen.</p>
      ${cfg.pauses.map((p) => `<form method="post" action="/admin/emails/pause-del" class="acts" style="justify-content:flex-start;margin:8px 0">${field(ctx)}<input type="hidden" name="from" value="${p.from}"><input type="hidden" name="to" value="${p.to}"><span>Del ${es(p.from)} al ${es(p.to)}</span><button>Quitar pausa</button></form>`).join("")}
      <form method="post" action="/admin/emails/pause-add">${field(ctx)}<div class="row"><div><label for="pf">Desde</label><input id="pf" type="date" name="from" min="${madrid().day}" required></div><div><label for="pt">Hasta</label><input id="pt" type="date" name="to" min="${madrid().day}" required></div></div><p><button class="sec">A\xF1adir pausa</button></p></form></div>`;
  }
  __name(settingsCard, "settingsCard");
  async function dayCard(pool2, ctx, { cfg, plan, day: day2, first, entry, sent, keep }) {
    const past = day2 < first, hidden = `${field(ctx)}<input type="hidden" name="todas" value="${esc4(keep.todas || "")}">`, back = esc4(calUrl(keep));
    const head2 = `<div class="card" id="dia"><h2>${longDay(day2)}</h2>`;
    const sentList = sent.map((c) => `<p><b>${esc4(c.subject)}</b> <span class="mut">${ORIGIN[c.kind]}</span></p><div class="acts" style="justify-content:flex-start"><a href="/admin/emails/stats?id=${c.id}">Estad\xEDsticas</a><a href="/admin/emails/preview?id=${c.id}" target="_blank" rel="noopener">Leer</a></div>`).join("");
    if (past) return `${head2}${sentList || '<p class="mut">Ese d\xEDa no sali\xF3 ning\xFAn email.</p>'}<p><a href="${back}">Cerrar</a></p></div>`;
    if (isPaused(cfg, day2) && !entry && !plan.skips.has(day2)) return `${head2}${sentList}<p>Este d\xEDa est\xE1 en pausa: no sale nada. Quita la pausa en los ajustes de abajo.</p><p><a href="${back}">Cerrar</a></p></div>`;
    const act = /* @__PURE__ */ __name((action2, label, extra = "", cls = "") => `<form method="post" action="/admin/emails/${action2}">${hidden}<input type="hidden" name="day" value="${day2}">${extra}<button${cls ? ` class="${cls}"` : ""}>${label}</button></form>`, "act");
    const t = entry?.t;
    const now = entry?.greeting ? `<p><b>${esc4(t.subject)}</b> <span class="tag ok">Felicitaci\xF3n</span></p><p class="mut">Sale sola todos los a\xF1os este d\xEDa, aunque haya una pausa.</p>
        <div class="acts" style="justify-content:flex-start"><a href="/admin/emails/preview?t=${t.id}" target="_blank" rel="noopener">Leer</a><a href="${TPL}?edit=${t.id}">Editar</a>${act("plan-skip", "No enviar nada este d\xEDa", "", "del")}</div>` : t ? `<p><b>${esc4(t.subject)}</b> <span class="mut">${esc4(t.topic || "")}</span>${entry.pinned ? ' <span class="tag ok">Fijado</span>' : ""}${t.approved ? "" : ' <span class="tag">Sin aprobar: no saldr\xE1</span>'}</p>
        <div class="acts" style="justify-content:flex-start"><a href="/admin/emails/preview?t=${t.id}" target="_blank" rel="noopener">Leer</a><a href="${TPL}?edit=${t.id}">Editar</a>
          ${entry.pinned ? act("plan-clear", "Soltar") : act("plan-pin", "Fijar este d\xEDa", `<input type="hidden" name="template" value="${t.id}">`, "go")}
          ${act("plan-skip", "No enviar nada este d\xEDa", "", "del")}
          ${t.approved ? act("plan-out", "Sacar de la cola", `<input type="hidden" name="template" value="${t.id}">`, "del") : ""}</div>
        <form method="post" action="/admin/emails/plan-pin" class="filters">${hidden}<input type="hidden" name="template" value="${t.id}"><input type="hidden" name="from" value="${day2}"><label for="mv" style="margin:0">Mover al</label><input id="mv" type="date" name="day" min="${first}" required style="flex:0 1 180px"><button class="sec">Mover</button></form>` : `<p class="mut">No sale ning\xFAn email. ${BLOCKS[queueBlock(cfg, plan, day2)] || "No quedan plantillas en la cola."}</p>${plan.skips.has(day2) ? `<div class="acts" style="justify-content:flex-start">${act("plan-clear", "Volver a permitir este d\xEDa", "", "go")}</div>` : ""}`;
    if (entry?.greeting) return `${head2}${sentList}${now}<p><a href="${back}">Cerrar</a></p></div>`;
    const q = oneLine(ctx.query.q, 80), topic = oneLine(ctx.query.topic, 40), params = [q ? `%${q.replace(/[\\%_]/g, "\\$&")}%` : null, topic || null];
    const [{ rows: found }, { rows: topics }] = await Promise.all([
      pool2.query(`SELECT t.id, t.subject, t.topic, t.approved, count(*) OVER ()::int total, (SELECT to_char(max(p.day), 'YYYY-MM-DD') FROM email_plan p WHERE p.template_id = t.id AND p.day >= current_date) pinned,
          EXISTS (SELECT 1 FROM email_campaigns c WHERE c.template_id = t.id AND c.kind = 'cola') used FROM email_templates t
        WHERE t.kind = 'cola' AND t.yearly IS NULL AND NOT t.discarded AND ($1::text IS NULL OR t.subject ILIKE $1 OR t.preheader ILIKE $1 OR t.body ILIKE $1) AND ($2::text IS NULL OR t.topic = $2) ORDER BY used, t.position LIMIT ${PICKS}`, params),
      pool2.query(`SELECT topic, count(*)::int n FROM email_templates WHERE kind = 'cola' AND yearly IS NULL AND topic <> '' AND NOT discarded GROUP BY 1 ORDER BY 1`)
    ]);
    return `${head2}${sentList}${now}
      <details${q || topic || !t ? " open" : ""}><summary style="cursor:pointer;margin:14px 0"><b>${t ? "Cambiar por otra plantilla" : "Poner un email este d\xEDa"}</b></summary>
      <form method="get" action="${CAL}#dia" class="filters">${Object.entries({ ...keep, dia: day2 }).filter(([, v]) => v).map(([k, v]) => `<input type="hidden" name="${k}" value="${esc4(v)}">`).join("")}<input type="search" name="q" value="${esc4(q)}" placeholder="Buscar en el asunto o el texto" aria-label="Buscar">
        <select name="topic" aria-label="Tema">${opt("", "Todos los temas", !topic)}${topics.map((x) => opt(x.topic, `${x.topic} (${x.n})`, x.topic === topic)).join("")}</select><button class="sec">Buscar</button></form>
      <div class="scroll"><table class="rows"><tr><th>Email</th><th></th></tr>${found.map((x) => `<tr><td><b>${esc4(x.subject)}</b><div class="mut">${[esc4(x.topic), x.approved ? "" : "sin aprobar", x.used ? "ya enviada" : "", x.pinned ? `fijada el ${es(x.pinned)}` : ""].filter(Boolean).join(" \xB7 ")}</div></td>
        <td><div class="acts"><a href="/admin/emails/preview?t=${x.id}" target="_blank" rel="noopener">Leer</a>${act("plan-pin", "Poner este d\xEDa", `<input type="hidden" name="template" value="${x.id}">`, "go")}</div></td></tr>`).join("") || '<tr><td colspan="2" class="mut">Sin resultados.</td></tr>'}</table></div>
      ${found[0]?.total > PICKS ? `<p class="mut">Se ven ${PICKS} de ${num4(found[0].total)}. Usa el buscador para encontrar otra.</p>` : ""}</details><p><a href="${back}">Cerrar</a></p></div>`;
  }
  __name(dayCard, "dayCard");
  async function page2(pool2, ctx) {
    const cfg = await getConfig(pool2), today = madrid().day;
    const dia = isDay(ctx.query.dia) ? ctx.query.dia : null;
    const limit = addDays(today, MAX_AHEAD).slice(0, 7);
    let month = /^\d{4}-(0[1-9]|1[0-2])$/.test(String(ctx.query.mes)) ? ctx.query.mes : (dia || today).slice(0, 7);
    if (month > limit) month = limit;
    const start = `${month}-01`, end = addDays(addDays(start, 32).slice(0, 8) + "01", -1), grid = addDays(start, 1 - weekday(start)), gridEnd = addDays(end, 7 - weekday(end));
    const [plan, approved, pendingAll, first, { rows: sent }] = await Promise.all([
      loadPlan(pool2, cfg, today),
      queueList(pool2, { day: today }),
      queueList(pool2, { day: today, all: true }),
      firstDay(pool2, cfg),
      pool2.query(`SELECT * FROM (SELECT id, subject, kind, to_char(coalesce(auto_day, (started_at AT TIME ZONE 'Europe/Madrid')::date), 'YYYY-MM-DD') AS day FROM email_campaigns WHERE status <> 'draft' AND audience <> 'sel') x WHERE day BETWEEN $1 AND $2 ORDER BY id`, [grid, gridEnd])
    ]);
    const todas = ctx.query.todas === "1" || !approved.length && !plan.pins.size && ctx.query.todas !== "0";
    const queue = todas ? pendingAll : approved, all = project(cfg, plan, queue, first, gridEnd > addDays(first, 1) ? gridEnd : addDays(first, 1));
    const byDay = new Map(all.map((e) => [e.day, e])), keep = { mes: month === today.slice(0, 7) ? "" : month, todas: ctx.query.todas === "1" || ctx.query.todas === "0" ? ctx.query.todas : "" };
    const last = queue.length ? project(cfg, plan, queue, first, addDays(first, MAX_AHEAD)).at(-1)?.day : null;
    const missing = pendingAll.length - approved.length;
    const cells = [];
    for (let day2 = grid; day2 <= gridEnd; day2 = addDays(day2, 1)) {
      const e = byDay.get(day2), done = sent.filter((c) => c.day === day2), off = day2 < first, pause = isPaused(cfg, day2), url = esc4(`${calUrl({ ...keep, dia: day2 })}#dia`);
      const items = done.map((c) => `<a class="ev done" href="${url}">${esc4(c.subject)}</a>`).join("") + (e ? `<a class="ev${e.pinned || e.greeting ? " pin" : ""}${e.t.approved ? "" : " no"}" ${e.greeting ? 'draggable="false"' : `draggable="true" data-t="${e.t.id}"`} href="${url}">${esc4(e.t.subject)}</a>` : "");
      const note = pause && !e ? "En pausa" : plan.skips.has(day2) && day2 >= first ? "Sin env\xEDo" : "";
      cells.push(`<div class="day${day2.slice(0, 7) !== month ? " out" : ""}${day2 === today ? " today" : ""}${pause && !e ? " paused" : ""}${day2 === dia ? " sel" : ""}${items || note ? "" : " empty"}" data-day="${day2}"${off || pause || e?.greeting ? "" : " data-drop"}><a class="n" href="${url}" aria-label="${longDay(day2)}">${Number(day2.slice(8))}<span> ${WEEK[weekday(day2) - 1].toLowerCase()}</span></a>${items}${note ? `<span class="mut">${note}</span>` : ""}</div>`);
    }
    const move = /* @__PURE__ */ __name((n2) => {
      const d = /* @__PURE__ */ new Date(`${month}-15T12:00:00Z`);
      d.setUTCMonth(d.getUTCMonth() + n2);
      return d.toISOString().slice(0, 7);
    }, "move");
    const card = dia ? await dayCard(pool2, ctx, { cfg, plan: { ...plan, last: [plan.last, ...all.filter((e) => e.day < dia).map((e) => e.day)].filter(Boolean).sort().at(-1), sent: [...plan.sent, ...all.filter((e) => e.day < dia).map((e) => e.day)] }, day: dia, first, entry: byDay.get(dia) || project(cfg, plan, queue, first, dia).find((e) => e.day === dia), sent: sent.filter((c) => c.day === dia), keep }) : "";
    return `${top(CAL, "Qu\xE9 email sale cada d\xEDa. Arrastra uno para moverlo, o pulsa un d\xEDa para cambiarlo.")}${flashBox2(ctx.query)}
  ${cfg.on ? "" : '<div class="flash err">El env\xEDo autom\xE1tico est\xE1 apagado: no sale nada hasta que lo actives en <a href="/admin/emails">Env\xEDos</a>. Esto es lo que saldr\xEDa.</div>'}
  <p class="mut">${todas ? `Se ve c\xF3mo quedar\xEDa con todas aprobadas. Ahora hay ${num4(approved.length)} aprobadas y ${num4(missing)} sin aprobar, que no saldr\xE1n.` : `Salen ${num4(approved.length)} plantillas aprobadas.${missing ? ` Faltan ${num4(missing)} por aprobar.` : ""}`}${last ? ` Hay emails hasta el ${es(last)}.` : ""} Los v\xEDdeos nuevos entran el d\xEDa que salen y empujan lo dem\xE1s.</p>
  <div class="acts" style="justify-content:flex-start;margin-bottom:14px"><a href="${esc4(calUrl({ ...keep, mes: move(-1) }))}" aria-label="Mes anterior">\u2039</a><b style="min-width:150px;text-align:center">${MONTHS[Number(month.slice(5)) - 1]} ${month.slice(0, 4)}</b><a href="${esc4(calUrl({ ...keep, mes: move(1) }))}" aria-label="Mes siguiente">\u203A</a>
    <a href="${esc4(calUrl({ todas: keep.todas }))}">Hoy</a>${todas ? approved.length || plan.pins.size ? `<a href="${esc4(calUrl({ ...keep, todas: "0" }))}">Ver solo las aprobadas</a>` : "" : missing ? `<a href="${esc4(calUrl({ ...keep, todas: "1" }))}">Ver tambi\xE9n sin aprobar</a>` : ""}${missing ? `<a href="${TPL}?st=no">Aprobar plantillas</a>` : ""}<a href="#ajustes">Ajustes</a>
    <form method="get" action="${CAL}#dia" style="align-items:center;gap:8px">${keep.todas ? `<input type="hidden" name="todas" value="${esc4(keep.todas)}">` : ""}<input type="date" name="dia" aria-label="D\xEDa" min="${today}" required style="width:auto;height:34px;padding:0 10px;font-size:13px"><button>Abrir d\xEDa</button></form></div>
  ${card}
  <div class="cal"><div class="wd">${WEEK.map((d) => `<span>${d.slice(0, 3)}</span>`).join("")}</div><div class="days7">${cells.join("")}</div></div>
  <p class="mut">Arrastra un email a otro d\xEDa para moverlo, o pulsa un d\xEDa para cambiarlo, quitarlo o poner otro.</p>
  <form method="post" action="/admin/emails/plan-pin" id="mover">${field(ctx)}<input type="hidden" name="todas" value="${esc4(keep.todas)}"><input type="hidden" name="mes" value="${month}"><input type="hidden" name="template"><input type="hidden" name="from"><input type="hidden" name="day"></form>
  ${settingsCard(ctx, cfg)}`;
  }
  __name(page2, "page");
  const n = /* @__PURE__ */ __name((v, min, max, d) => Math.min(max, Math.max(min, parseInt(v, 10) || d)), "n");
  const intId = /* @__PURE__ */ __name((v) => parseInt(v, 10) || 0, "intId");
  const to = /* @__PURE__ */ __name((b, day2) => b.mes ? calUrl({ mes: /^\d{4}-\d\d$/.test(b.mes) ? b.mes : "", todas: b.todas === "1" ? "1" : "" }) : calUrl({ dia: day2, todas: b.todas === "1" ? "1" : "" }), "to");
  const queueTemplate = /* @__PURE__ */ __name(async (pool2, id) => (await pool2.query(`SELECT id, subject, approved, yearly FROM email_templates WHERE id = $1 AND kind = 'cola' AND NOT discarded`, [intId(id)])).rows[0], "queueTemplate");
  async function badDay(pool2, cfg, day2, skip = false) {
    if (!isDay(day2)) return "Elige una fecha.";
    if (day2 < await firstDay(pool2, cfg)) return "Ese d\xEDa ya ha pasado o ya ha salido un email.";
    if (day2 > addDays(madrid().day, MAX_AHEAD)) return "Esa fecha est\xE1 demasiado lejos.";
    if (skip) return null;
    if (greetingOn(await loadPlan(pool2, cfg, day2), day2)) return "Ese d\xEDa sale una felicitaci\xF3n. Qu\xEDtala antes si quieres poner otro email.";
    return isPaused(cfg, day2) ? "Ese d\xEDa est\xE1 en pausa." : null;
  }
  __name(badDay, "badDay");
  const actions = {
    async "emails/auto"(pool2, ctx) {
      const b = ctx.body, days = [...new Set([].concat(b.days || []).map(Number))].filter((d) => d >= 1 && d <= 7).sort();
      if (!days.length) return [`${CAL}`, "e", "Marca al menos un d\xEDa de la semana. No se ha guardado nada."];
      const cfg = await saveConfig(pool2, {
        every: n(b.every, 1, 60, 3),
        time: /^(09|1\d|2[01]):[0-5]\d$/.test(String(b.time)) ? b.time : "18:30",
        max: n(b.max, 1, 7, 3),
        days,
        ...Object.fromEntries(["v1", "v2", "videoAny", "replace", "track", "members"].map((k) => [k, b[k] === "on"])),
        v2days: n(b.v2days, 1, 14, 1)
      });
      await audit2(pool2, ctx.session, "email_auto_settings", cfg, ctx.ip);
      return [CAL, "m", "Ajustes guardados. El calendario ya los tiene en cuenta."];
    },
    async "emails/auto-switch"(pool2, ctx) {
      const on = ctx.body.on === "1", back = "/admin/emails";
      if (on && !mailConfigured()) return [back, "e", "El correo no est\xE1 configurado."];
      await saveConfig(pool2, on ? { on, since: (/* @__PURE__ */ new Date()).toISOString() } : { on });
      await audit2(pool2, ctx.session, on ? "email_auto_on" : "email_auto_off", {}, ctx.ip);
      return [back, "m", on ? "Env\xEDo autom\xE1tico activado." : "Env\xEDo autom\xE1tico apagado."];
    },
    async "emails/pause-add"(pool2, ctx) {
      const { from, to: until } = ctx.body, today = madrid().day;
      if (!isDay(from) || !isDay(until) || from > until || until < today) return [CAL, "e", "Revisa las fechas de la pausa."];
      const cfg = await getConfig(pool2);
      await saveConfig(pool2, { pauses: [...cfg.pauses.filter((p) => p.to >= today && !(p.from === from && p.to === until)), { from, to: until }].sort((a, b) => a.from.localeCompare(b.from)).slice(0, 50) });
      const { rowCount } = await pool2.query("DELETE FROM email_plan WHERE template_id IS NOT NULL AND day BETWEEN $1 AND $2", [from, until]);
      await audit2(pool2, ctx.session, "email_pause_added", { from, to: until }, ctx.ip);
      return [CAL, "m", `Pausa puesta: ${daysBetween(from, until) + 1} d\xEDas sin emails autom\xE1ticos.${rowCount ? " Los que ten\xEDas fijados en esas fechas vuelven a la cola." : ""}`];
    },
    async "emails/pause-del"(pool2, ctx) {
      const cfg = await getConfig(pool2);
      await saveConfig(pool2, { pauses: cfg.pauses.filter((p) => !(p.from === ctx.body.from && p.to === ctx.body.to)) });
      await audit2(pool2, ctx.session, "email_pause_removed", { from: ctx.body.from, to: ctx.body.to }, ctx.ip);
      return [CAL, "m", "Pausa quitada."];
    },
    /** Pone una plantilla en un día. Si viene de otro (`from`) y el nuevo ya tenía una fijada, se intercambian. */
    async "emails/plan-pin"(pool2, ctx) {
      const b = ctx.body, cfg = await getConfig(pool2), t = await queueTemplate(pool2, b.template), back = to(b, isDay(b.from) ? b.from : isDay(b.day) ? b.day : "");
      if (!t) return [back, "e", "Esa plantilla no existe o est\xE1 descartada."];
      if (t.yearly) return [back, "e", "Las felicitaciones salen solas en su d\xEDa. No se pueden mover."];
      const bad2 = await badDay(pool2, cfg, b.day);
      if (bad2) return [back, "e", bad2];
      const swap = isDay(b.from) && b.from !== b.day && !await badDay(pool2, cfg, b.from) ? b.from : null;
      const db = await pool2.connect();
      try {
        await db.query("BEGIN");
        const { rows: [old] } = await db.query("DELETE FROM email_plan WHERE day = $1 RETURNING template_id", [b.day]);
        await db.query("DELETE FROM email_plan WHERE template_id = $1 AND day >= $2", [t.id, madrid().day]);
        await db.query("INSERT INTO email_plan (day, template_id) VALUES ($1, $2)", [b.day, t.id]);
        if (swap && old?.template_id && old.template_id !== t.id) await db.query("INSERT INTO email_plan (day, template_id) VALUES ($1, $2) ON CONFLICT (day) DO UPDATE SET template_id = EXCLUDED.template_id", [swap, old.template_id]);
        await db.query("UPDATE email_templates SET approved = true, updated_at = now() WHERE id = $1 AND NOT approved", [t.id]);
        await db.query("COMMIT");
      } catch (err) {
        await db.query("ROLLBACK").catch(() => {
        });
        throw err;
      } finally {
        db.release();
      }
      await audit2(pool2, ctx.session, "email_plan_pin", { template: t.id, day: b.day }, ctx.ip);
      return [to(b, b.day), "m", `\xAB${t.subject}\xBB saldr\xE1 el ${es(b.day)}.${t.approved ? "" : " Queda aprobada."}`];
    },
    async "emails/plan-skip"(pool2, ctx) {
      const b = ctx.body, bad2 = await badDay(pool2, await getConfig(pool2), b.day, true);
      if (bad2) return [to(b, isDay(b.day) ? b.day : ""), "e", bad2];
      await pool2.query("INSERT INTO email_plan (day) VALUES ($1) ON CONFLICT (day) DO UPDATE SET template_id = NULL", [b.day]);
      await audit2(pool2, ctx.session, "email_plan_skip", { day: b.day }, ctx.ip);
      return [to(b, b.day), "m", "Ese d\xEDa no sale nada. El email pasa al siguiente turno."];
    },
    async "emails/plan-clear"(pool2, ctx) {
      const b = ctx.body, { rows: [r] } = isDay(b.day) ? await pool2.query("DELETE FROM email_plan WHERE day = $1 RETURNING template_id", [b.day]) : { rows: [] };
      if (r) await audit2(pool2, ctx.session, "email_plan_clear", { day: b.day }, ctx.ip);
      return [to(b, isDay(b.day) ? b.day : ""), r ? "m" : "e", !r ? "Ese d\xEDa no ten\xEDa cambios." : r.template_id ? "Suelto: vuelve a su sitio en la cola." : "Ese d\xEDa vuelve a contar."];
    },
    /** La plantilla deja de salir sola: sin aprobar y sin fecha. */
    async "emails/plan-out"(pool2, ctx) {
      const b = ctx.body, t = await queueTemplate(pool2, b.template);
      if (!t) return [to(b, isDay(b.day) ? b.day : ""), "e", "Esa plantilla no existe."];
      await pool2.query(`WITH p AS (DELETE FROM email_plan WHERE template_id = $1) UPDATE email_templates SET approved = false, updated_at = now() WHERE id = $1`, [t.id]);
      await audit2(pool2, ctx.session, "email_template_approved", { id: t.id, on: false }, ctx.ip);
      return [to(b, isDay(b.day) ? b.day : ""), "m", `\xAB${t.subject}\xBB sale de la cola y queda sin aprobar.`];
    }
  };
  return { views: { "emails/calendar": page2 }, actions };
}
__name(makeCalendarAdmin, "makeCalendarAdmin");

// api/admin.js
init_config();

// api/_lib/newsletter/adminUi.js
init_mail();
init_core2();
init_schedule();
init_auto();
init_bounces();
init_config();
init_guide();
init_guideVisits();
init_webTrail();

// api/_lib/newsletter/importContacts.js
init_core2();
var norm2 = /* @__PURE__ */ __name((s) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim(), "norm");
function parseContacts(text2, { cleanEmail: cleanEmail2, firstName: firstName2 }) {
  const lines = String(text2 || "").split(/\r\n?|\n/).filter((l) => l.trim());
  const sep = ["	", ";", ","].find((c) => lines[0]?.includes(c)) || "	";
  const rows = lines.map((l) => l.split(sep).map((c) => c.trim().replace(/^"|"$/g, "")));
  const head2 = (rows[0] || []).map(norm2);
  const col = { email: head2.findIndex((h) => /^(e-?mail|correo)/.test(h)), name: head2.findIndex((h) => /^nombre/.test(h)), country: head2.findIndex((h) => /^pais/.test(h)) };
  const hasHead = col.email >= 0;
  const seen = /* @__PURE__ */ new Map(), bad2 = [];
  for (const r of hasHead ? rows.slice(1) : rows) {
    const raw = hasHead ? r[col.email] : r.find((c) => c.includes("@"));
    if (!raw) continue;
    const email = cleanEmail2(raw);
    if (!email || looksMistyped(email)) {
      bad2.push(raw.slice(0, 60));
      continue;
    }
    const name = firstName2(hasHead ? r[col.name] : r.find((c) => !c.includes("@") && firstName2(c)));
    if (!seen.has(email)) seen.set(email, { email, name: name || null, country: hasHead && r[col.country]?.slice(0, 60) || null });
  }
  return { contacts: [...seen.values()], bad: bad2 };
}
__name(parseContacts, "parseContacts");

// api/_lib/newsletter/adminUi.js
init_videoText();
init_campaigns();
init_layout();

// api/_lib/newsletter/editorUi.js
init_core2();
init_core();
init_config();
init_campaigns();
init_layout();
var EDITOR = "/admin/emails/editor";
var BACK = "/admin/emails";
var LIMIT = 2e4;
var cleanImage = /* @__PURE__ */ __name((v) => {
  const s = String(v || "").trim();
  return /^\/email\/[\w.-]{1,150}\.(?:jpe?g|png|webp|gif)$/i.test(s) || /^https:\/\/[^\s"'<>]{4,490}$/.test(s) ? s : null;
}, "cleanImage");
var cleanVideo = /* @__PURE__ */ __name((v) => /^[\w-]{11}$/.test(String(v || "")) ? String(v) : null, "cleanVideo");
var EDITOR_CSS = String.raw`
main:has(.ed){max-width:1500px}
.ed{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:20px;align-items:start}
.ed-l .card{margin-bottom:14px}.ed-h{display:flex;align-items:center;gap:8px;margin:0 0 12px;font-size:15px;font-weight:700}.ed-h .mut{font-weight:400;font-size:13px}
.ed-r{position:sticky;top:16px;display:flex;flex-direction:column;height:calc(100vh - 32px);min-height:480px;border:1px solid var(--line);border-radius:var(--r);background:var(--card);overflow:hidden}
.ed-bar{display:flex;align-items:center;gap:10px;padding:10px 14px;border-bottom:1px solid var(--line)}.ed-bar b{margin-right:auto}.ed-bar .mut{font-size:13px}
.ed-seg{display:inline-flex;padding:3px;border-radius:9px;background:var(--sec)}.ed-seg button{padding:5px 12px;border-radius:7px;font-size:13px;background:none;color:var(--mut);box-shadow:none}.ed-seg button[aria-pressed=true]{background:var(--card);color:var(--text);box-shadow:0 1px 2px var(--shadow)}
.ed-inbox{display:flex;gap:12px;align-items:center;padding:10px 14px;border-bottom:1px solid var(--line);font-size:13.5px;min-width:0}.ed-inbox img{width:30px;height:30px;border-radius:50%;background:#0a0b10;flex:none}
.ed-inbox div{min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.ed-inbox b{display:block;overflow:hidden;text-overflow:ellipsis}.ed-inbox span{color:var(--mut)}
.ed-frame{position:relative;flex:1;min-height:0;background:#eef1f6;display:flex;justify-content:center}
.ed-frame iframe{position:absolute;top:0;bottom:0;left:50%;transform:translateX(-50%);width:100%;height:100%;border:0;background:#eef1f6;visibility:hidden}.ed-frame iframe.on{visibility:visible}
.ed-frame.m iframe{width:390px;max-width:100%;box-shadow:0 0 0 1px #cfd4e0}
.ed-hero{display:flex;gap:14px;align-items:center;flex-wrap:wrap}.ed-hero .th{width:200px;aspect-ratio:16/9;border-radius:9px;background:var(--input) center/cover no-repeat;border:1px dashed var(--line2);display:flex;align-items:center;justify-content:center;color:var(--mut);font-size:13px;flex:none}
.ed-hero .th.has{border-style:solid}.ed-hero .do{display:flex;gap:8px;flex-wrap:wrap}.ed-hero>div:last-child{flex:1 1 200px;min-width:0}
.ed-b{border:1px solid var(--line);border-radius:11px;background:var(--card2);margin:0 0 10px;transition:border-color .15s,box-shadow .15s}.ed-b.on{border-color:var(--acc);box-shadow:0 0 0 3px color-mix(in srgb,var(--acc) 16%,transparent)}
.ed-b>header{display:flex;align-items:center;gap:8px;padding:7px 8px 7px 12px;color:var(--mut);font-size:12.5px;font-weight:700;text-transform:uppercase;letter-spacing:.04em;cursor:grab}.ed-b>header .ic{width:16px;height:16px}.ed-b>header span{margin-right:auto}
.ed-b>header button{display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;padding:0;border-radius:8px;background:none;color:var(--mut);box-shadow:none}.ed-b>header button:hover{background:var(--hover);color:var(--text);filter:none}.ed-b>header button:disabled{opacity:.3;cursor:default}
.ed-b>div{padding:0 12px 12px}.ed-b label{margin-top:8px}.ed-b label:first-child{margin-top:0}.ed-b.drag{opacity:.45}.ed-b.over{border-color:var(--acc)}
.ed-rich{min-height:46px;background:var(--input);border:1px solid var(--line2);border-radius:9px;padding:10px 12px;line-height:1.55;white-space:pre-wrap;overflow-wrap:anywhere;outline:0}.ed-rich:focus{border-color:var(--acc)}
.ed-rich:empty:before{content:attr(data-ph);color:var(--mut)}.ed-rich a{color:var(--acc)}
.ed-tools{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin:0 0 8px}.ed-tools button{padding:5px 11px;font-size:13px;border-radius:8px}.ed-tools input{flex:1 1 180px;width:auto;padding:6px 10px;font-size:13.5px}
.ed-note{margin:0;color:var(--mut);font-size:13.5px;line-height:1.5}.ed-box{padding:14px 16px;border-radius:10px;background:#0a1730;color:#dbe7ff;font-size:14px}.ed-box b{display:block;color:#fff;margin-bottom:4px}
.ed-pic{display:flex;gap:12px;align-items:center;flex-wrap:wrap}.ed-pic .th{width:150px;aspect-ratio:16/9;border-radius:8px;background:var(--input) center/cover no-repeat;border:1px solid var(--line2);flex:none}
.ed-add{position:sticky;bottom:0;z-index:2;margin:16px -20px -20px;padding:12px 20px 14px;border-top:1px solid var(--line);background:var(--card);border-radius:0 0 var(--r) var(--r);box-shadow:0 -8px 16px -12px var(--shadow)}.ed-add .ed-h{margin-bottom:8px}.ed-car{display:flex;align-items:center;gap:6px}.ed-car>button{flex:none;width:34px;height:64px;padding:0;border-radius:9px}
.ed-strip{display:flex;gap:8px;overflow-x:auto;scroll-snap-type:x proximity;scroll-behavior:smooth;padding:4px 2px;flex:1;scrollbar-width:thin}
.ed-strip button{flex:none;scroll-snap-align:start;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;width:104px;height:72px;padding:6px;border-radius:11px;background:var(--sec);color:var(--text);box-shadow:inset 0 0 0 1px var(--line2);font-size:12.5px;font-weight:600;line-height:1.2;text-align:center}
.ed-strip button:hover{background:var(--sec2);filter:none}.ed-strip button .ic{color:var(--acc)}.ed-strip button:disabled{opacity:.4;cursor:default}
.ed-end{display:flex;gap:10px;flex-wrap:wrap;align-items:center}.ed-count{margin-left:auto;color:var(--mut);font-size:13px}
.ed-dlg{width:min(1040px,96vw);height:min(820px,92vh);max-width:none;max-height:none;padding:0;border:0;border-radius:16px;background:var(--card);color:var(--text);overflow:hidden}.ed-dlg[open]{display:flex;flex-direction:column}.ed-dlg::backdrop{background:rgba(5,7,14,.65)}
.ed-dlg header{display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:14px 16px;border-bottom:1px solid var(--line)}.ed-dlg header b{font-size:16px;margin-right:auto}.ed-dlg header input{flex:1 1 220px;width:auto}.ed-dlg header select{flex:0 1 220px;width:auto}
.ed-grid{flex:1;overflow:auto;display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:12px;padding:16px;align-content:start;grid-auto-rows:max-content}
.ed-grid button{display:block;padding:0;border-radius:11px;overflow:hidden;background:var(--card2);color:var(--text);box-shadow:inset 0 0 0 1px var(--line2);text-align:left;font-weight:500}.ed-grid button:hover{box-shadow:inset 0 0 0 2px var(--acc);filter:none}
.ed-grid img,.ed-grid i{display:block;width:100%;height:auto;aspect-ratio:16/9;object-fit:cover;background:var(--input)}.ed-grid span{display:block;padding:8px 10px;font-size:13px;line-height:1.35}.ed-grid small{display:block;color:var(--mut);font-size:11.5px;margin-top:2px}
.ed-grid p{grid-column:1/-1;color:var(--mut);margin:0}
@media(max-width:1080px){.ed{grid-template-columns:minmax(0,1fr)}.ed-r{position:static;height:76vh}}
@media(max-width:640px){.ed-dlg{width:100vw;height:100dvh;border-radius:0}.ed-grid{grid-template-columns:repeat(auto-fill,minmax(140px,1fr));padding:10px}.ed-strip button{width:92px}.ed-add .ed-h .mut{display:none}}
`;
var EDITOR_JS = String.raw`(function(){
var root=document.getElementById('ed');if(!root)return;
var D=JSON.parse(root.dataset.ed),form=document.getElementById('ed-form'),pv=document.getElementById('ed-pv'),list=document.getElementById('ed-blocks'),strip=document.getElementById('ed-strip');
var F=form.elements,blocks=[],active=-1,dirty=false,timer=0,ICON=D.icons;
var NAMES={p:'Texto',h:'Título',ul:'Lista',btn:'Botón',img:'Imagen',video:'Vídeo',box:'Hazte miembro',hr:'Línea'};
var BTN=/^\[\[([^\]\n]+)\]\]\((https:\/\/[^\s)]+|\/[^\s)]*)\)$/,IMG=/^!\[([^\]\n]*)\]\((https:\/\/[^\s)]+|\/[^\s)]*)\)$/,LINK=/\[([^\]\n]+)\]\((https:\/\/[^\s)]+|\/[^\s)]*)\)/g;
function el(tag,attrs,kids){var n=document.createElement(tag),k;for(k in attrs||{}){if(k==='text')n.textContent=attrs[k];else if(k==='html')n.innerHTML=attrs[k];else if(attrs[k]!==false&&attrs[k]!=null)n.setAttribute(k,attrs[k]===true?'':attrs[k])}(kids||[]).forEach(function(c){if(c)n.appendChild(c)});return n}
function esc(s){return String(s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}

// ----- Del texto guardado a bloques, y vuelta -----
function parse(body){return String(body||'').replace(/\r\n?/g,'\n').split(/\n{2,}/).map(function(b){return b.trim()}).filter(Boolean).map(function(b){
  var m,lines=b.split('\n');
  if(b==='{video}')return {t:'video'};if(b==='{miembros}')return {t:'box'};if(/^-{3,}$/.test(b))return {t:'hr'};
  if((m=BTN.exec(b)))return {t:'btn',label:m[1],url:m[2]};if((m=IMG.exec(b)))return {t:'img',alt:m[1],url:m[2]};
  if(lines.length===1&&/^##\s+/.test(b))return {t:'h',text:b.replace(/^##\s+/,'')};
  if(lines.every(function(l){return /^[-*]\s+/.test(l)}))return {t:'ul',text:lines.map(function(l){return l.replace(/^[-*]\s+/,'')}).join('\n')};
  return {t:'p',text:b}})}
function one(s){return String(s||'').replace(/\s+/g,' ').trim()}
function okUrl(u){return /^(https:\/\/[^\s)]+|\/[^\s)]*)$/.test(u||'')}
function write(b){
  if(b.t==='video')return D.videos.length&&b.id?'{video}':'';if(b.t==='box')return '{miembros}';if(b.t==='hr')return '---';
  if(b.t==='btn')return one(b.label)&&okUrl(b.url)?'[['+one(b.label).replace(/[\[\]]/g,'')+']]('+b.url+')':'';
  if(b.t==='img')return okUrl(b.url)?'!['+one(b.alt).replace(/[\[\]]/g,'')+']('+b.url+')':'';
  if(b.t==='h')return one(b.text)?'## '+one(b.text):'';
  if(b.t==='ul')return b.text.split('\n').map(one).filter(Boolean).map(function(l){return '- '+l}).join('\n');
  return String(b.text||'').replace(/\n{3,}/g,'\n\n').trim()}
function body(){return blocks.map(write).filter(Boolean).join('\n\n')}
function videoId(){var v=blocks.filter(function(b){return b.t==='video'})[0];return v&&v.id||''}

// ----- Texto con negrita y enlaces: se edita viéndolo y se guarda como **negrita** y [texto](enlace) -----
function toRich(text){var out='',last=0,m;LINK.lastIndex=0;function plain(s){return esc(s).replace(/\*\*([^*\n]+)\*\*/g,'<b>$1</b>')}
  while((m=LINK.exec(text))){out+=plain(text.slice(last,m.index))+'<a href="'+esc(m[2])+'">'+plain(m[1])+'</a>';last=m.index+m[0].length}
  return (out+plain(text.slice(last))).replace(/\n/g,'<br>')}
function fromRich(node,bold){var out='';[].forEach.call(node.childNodes,function(n){
  if(n.nodeType===3){var t=n.nodeValue.replace(/\u00a0/g,' ');if(bold&&t.trim()){var m=/^(\s*)([\s\S]*?)(\s*)$/.exec(t);t=m[1]+'**'+m[2].replace(/\*/g,'')+'**'+m[3]}out+=t;return}
  if(n.nodeType!==1)return;var tag=n.tagName,isB=tag==='B'||tag==='STRONG'||(n.style&&(n.style.fontWeight==='bold'||Number(n.style.fontWeight)>=600));
  if(tag==='BR'){out+='\n';return}
  var inner=fromRich(n,bold||isB);
  if(tag==='A'){var u=n.getAttribute('href')||'';out+=okUrl(u)&&inner.trim()?'['+inner.replace(/[\[\]\n]/g,' ').trim()+']('+u+')':inner;return}
  if((tag==='DIV'||tag==='P')&&out&&!/\n$/.test(out))out+='\n';out+=inner});return out}

// ----- Vista previa: la monta el servidor con el mismo código que envía. Dos marcos: el nuevo carga oculto y luego se cambia, sin parpadeo -----
var frames=[].slice.call(document.querySelectorAll('.ed-frame iframe')),front=0,busy=false,again=false;
function sync(){F.body.value=body();F.youtube_id.value=videoId();var n=F.body.value.length,c=document.getElementById('ed-count');c.textContent=n>D.limit*0.8?n+' de '+D.limit+' letras':'';
  var who=function(s){return s.replace(/,?\s*\{nombre\}/g,', Alfonso').replace(/^, /,'')};
  document.getElementById('ed-in-s').textContent=who(F.subject.value)||'(sin asunto)';document.getElementById('ed-in-p').textContent=F.preheader.value?' · '+who(F.preheader.value):''}
function refresh(){if(busy){again=true;return}busy=true;sync();['subject','preheader','body','image','youtube_id'].forEach(function(k){pv.elements[k].value=F[k].value});pv.target=frames[1-front].name;pv.submit();
  setTimeout(function(){if(busy){busy=false;if(again){again=false;refresh()}}},8000)}
frames.forEach(function(f,i){f.addEventListener('load',function(){if(i===front||!busy)return;var doc=null,y=0;
  try{y=frames[front].contentWindow.scrollY||0;doc=f.contentDocument;f.contentWindow.scrollTo(0,y);doc.addEventListener('click',function(e){if(e.target.closest&&e.target.closest('a'))e.preventDefault()})}catch(e){}
  frames[front].classList.remove('on');f.classList.add('on');front=i;busy=false;if(again){again=false;refresh()}})});
function changed(){dirty=true;sync();clearTimeout(timer);timer=setTimeout(refresh,450)}

// ----- Bloques -----
function setActive(i){active=i;[].forEach.call(list.children,function(c,k){c.classList.toggle('on',k===i)})}
function field(label,node){var l=el('label',{text:label});return [l,node]}
function thumb(url){return url&&url.charAt(0)==='/'?'url("'+url.replace(/"/g,'')+'")':''}
function editor(b,i){var kids=[],inp;
  if(b.t==='p'){var rich=el('div',{class:'ed-rich',contenteditable:'true','data-ph':'Escribe aquí…',html:toRich(b.text||'')}),linkIn=el('input',{type:'url',placeholder:'https://… y pulsa Intro',hidden:true,'aria-label':'Dirección del enlace'}),saved=null;
    var keep=function(){b.text=fromRich(rich,false);changed()};
    var tool=function(label,fn,title){var x=el('button',{type:'button',class:'sec',title:title||label,text:label});x.addEventListener('mousedown',function(e){e.preventDefault()});x.addEventListener('click',fn);return x};
    var bold=tool('Negrita',function(){rich.focus();document.execCommand('bold');keep()});bold.style.fontWeight='800';
    var link=tool('Enlace',function(){var s=getSelection();if(!s.rangeCount||s.isCollapsed||!rich.contains(s.anchorNode)){linkIn.hidden=false;linkIn.placeholder='Selecciona antes el texto que llevará el enlace';linkIn.disabled=true;setTimeout(function(){linkIn.hidden=true;linkIn.disabled=false},2200);return}
      saved=s.getRangeAt(0).cloneRange();linkIn.placeholder='https://… y pulsa Intro';linkIn.hidden=false;linkIn.value='';linkIn.focus()});
    var unlink=tool('Quitar enlace',function(){rich.focus();document.execCommand('unlink');keep()});
    var name=tool('Su nombre',function(){rich.focus();document.execCommand('insertText',false,'{nombre}');keep()},'Pone el nombre de cada persona');
    linkIn.addEventListener('keydown',function(e){if(e.key==='Escape'){linkIn.hidden=true;rich.focus()}if(e.key!=='Enter')return;e.preventDefault();var u=linkIn.value.trim();if(u&&!/^https?:\/\//.test(u)&&u.charAt(0)!=='/')u='https://'+u;u=u.replace(/^http:/,'https:');
      if(!okUrl(u)||!saved)return;rich.focus();var s=getSelection();s.removeAllRanges();s.addRange(saved);document.execCommand('createLink',false,u);linkIn.hidden=true;keep()});
    rich.addEventListener('input',keep);rich.addEventListener('keydown',function(e){if(e.key==='Enter'){e.preventDefault();document.execCommand('insertLineBreak')}});
    rich.addEventListener('paste',function(e){e.preventDefault();document.execCommand('insertText',false,(e.clipboardData||window.clipboardData).getData('text/plain'))});
    kids=[el('div',{class:'ed-tools'},[bold,link,unlink,name,linkIn]),rich]}
  else if(b.t==='h'){inp=el('input',{maxlength:'150',placeholder:'Un título dentro del email','aria-label':'Título'});inp.value=b.text||'';inp.addEventListener('input',function(){b.text=inp.value;changed()});kids=[inp]}
  else if(b.t==='ul'){inp=el('textarea',{rows:'4',placeholder:'Un punto en cada línea','aria-label':'Lista'});inp.value=b.text||'';inp.addEventListener('input',function(){b.text=inp.value;changed()});kids=[inp]}
  else if(b.t==='btn'){var lab=el('input',{maxlength:'60',placeholder:'Lo que dice el botón'}),url=el('input',{type:'url',placeholder:'https://…'}),pick=el('select',{'aria-label':'Enlaces frecuentes'});
    lab.value=b.label||'';url.value=b.url||'';pick.appendChild(el('option',{value:'',text:'Elegir un enlace frecuente…'}));
    D.links.forEach(function(l,k){pick.appendChild(el('option',{value:'l'+k,text:l[0]}))});var g=el('optgroup',{label:'Un vídeo'});D.videos.forEach(function(v,k){g.appendChild(el('option',{value:'v'+k,text:v[1]}))});if(D.videos.length)pick.appendChild(g);
    lab.addEventListener('input',function(){b.label=lab.value;changed()});url.addEventListener('input',function(){b.url=url.value.trim();changed()});
    pick.addEventListener('change',function(){var v=pick.value,k=Number(v.slice(1));if(!v)return;if(v.charAt(0)==='l'){b.url=D.links[k][1];if(!one(lab.value))b.label=D.links[k][2]}else{b.url=D.watch+D.videos[k][0];if(!one(lab.value))b.label='Ver el vídeo en YouTube'}lab.value=b.label||'';url.value=b.url;pick.value='';changed()});
    kids=field('Texto del botón',lab).concat(field('A dónde lleva',url),[el('div',{style:'margin-top:8px'},[pick])])}
  else if(b.t==='img'){var th=el('div',{class:'th'}),alt=el('input',{maxlength:'150',placeholder:'Qué se ve, para quien no carga imágenes'}),u2=el('input',{type:'url',placeholder:'o pega la dirección https de una imagen'}),ch=el('button',{type:'button',class:'sec',text:'Elegir imagen'});
    var paint=function(){th.style.backgroundImage=thumb(b.url);u2.value=b.url&&b.url.charAt(0)!=='/'?b.url:''};alt.value=b.alt||'';paint();
    ch.addEventListener('click',function(){gallery('img',function(t){b.url=t.image;if(!one(alt.value)){b.alt=t.subject;alt.value=b.alt}paint();changed()})});
    alt.addEventListener('input',function(){b.alt=alt.value;changed()});u2.addEventListener('change',function(){var v=u2.value.trim();if(v&&!okUrl(v))return;b.url=v;paint();changed()});
    kids=[el('div',{class:'ed-pic'},[th,ch])].concat(field('Descripción de la imagen',alt),[el('div',{style:'margin-top:8px'},[u2])])}
  else if(b.t==='video'){if(!D.videos.length)kids=[el('p',{class:'ed-note',text:'Todavía no hay vídeos públicos para elegir.'})];else{var sel=el('select',{'aria-label':'Vídeo'});D.videos.forEach(function(v){sel.appendChild(el('option',{value:v[0],text:v[1]}))});
    if(!b.id||!D.videos.some(function(v){return v[0]===b.id}))b.id=b.id||D.videos[0][0];if(!D.videos.some(function(v){return v[0]===b.id}))sel.insertBefore(el('option',{value:b.id,text:'El vídeo que ya tenía este email'}),sel.firstChild);sel.value=b.id;
    sel.addEventListener('change',function(){b.id=sel.value;changed()});kids=[sel,el('p',{class:'ed-note',style:'margin-top:8px',text:'Sale la miniatura, el título y el botón «Ver el vídeo en YouTube».'})]}}
  else if(b.t==='box')kids=[el('div',{class:'ed-box'},[el('b',{text:'Recuadro «Hazte miembro»'}),document.createTextNode('El recuadro azul de tus emails, con su botón. El texto lo pone solo, según el asunto.')])];
  else kids=[el('p',{class:'ed-note',text:'Una línea fina que separa dos partes del email.'})];
  var act=function(ic,title,fn,off){var x=el('button',{type:'button',title:title,'aria-label':title,html:ICON[ic],disabled:!!off});x.addEventListener('click',function(e){e.stopPropagation();fn()});return x};
  var hd=el('header',{draggable:'true',title:'Arrastra para mover'},[el('span',{html:ICON[b.t]+' '}),act('up','Subir',function(){move(i,i-1)},i===0),act('down','Bajar',function(){move(i,i+1)},i===blocks.length-1),act('copy','Duplicar',function(){dup(i)},b.t==='video'||b.t==='box'),act('x','Quitar',function(){blocks.splice(i,1);draw(Math.min(i,blocks.length-1));changed()})]);
  hd.firstChild.appendChild(document.createTextNode(NAMES[b.t]));hd.firstChild.style.cssText='display:inline-flex;align-items:center;gap:7px';
  var card=el('section',{class:'ed-b','data-i':i},[hd,el('div',{},kids)]);
  card.addEventListener('focusin',function(){setActive(i)});card.addEventListener('click',function(){setActive(i)});
  hd.addEventListener('dragstart',function(e){e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',String(i));card.classList.add('drag')});hd.addEventListener('dragend',function(){card.classList.remove('drag')});
  card.addEventListener('dragover',function(e){e.preventDefault();card.classList.add('over')});card.addEventListener('dragleave',function(){card.classList.remove('over')});
  card.addEventListener('drop',function(e){e.preventDefault();card.classList.remove('over');var from=Number(e.dataTransfer.getData('text/plain'));if(!isNaN(from)&&from!==i)move(from,i)});
  return card}
function draw(focus){list.replaceChildren.apply(list,blocks.map(editor));if(!blocks.length)list.appendChild(el('p',{class:'ed-note',text:'El email está vacío. Pulsa un bloque de abajo para empezar.'}));
  [].forEach.call(strip.querySelectorAll('[data-once]'),function(x){x.disabled=blocks.some(function(b){return b.t===x.dataset.once})});
  setActive(focus==null?-1:focus);if(focus!=null&&focus>=0&&list.children[focus]){var f=list.children[focus].querySelector('.ed-rich,input,textarea,select');if(f)f.focus({preventScroll:true});list.children[focus].scrollIntoView({block:'nearest'})}}
function move(a,b){if(b<0||b>=blocks.length)return;blocks.splice(b,0,blocks.splice(a,1)[0]);draw(b);changed()}
function dup(i){blocks.splice(i+1,0,JSON.parse(JSON.stringify(blocks[i])));draw(i+1);changed()}
function add(kind){var b=JSON.parse(D.fresh[kind]),at=active>=0&&active<blocks.length?active+1:blocks.length;blocks.splice(at,0,b);draw(at);changed()}
strip.addEventListener('click',function(e){var x=e.target.closest('button[data-add]');if(x&&!x.disabled)add(x.dataset.add)});
[].forEach.call(document.querySelectorAll('[data-slide]'),function(x){x.addEventListener('click',function(){strip.scrollLeft+=Number(x.dataset.slide)*strip.clientWidth*0.8})});

// ----- Imagen de arriba, galería y plantillas -----
var hero=document.getElementById('ed-hero'),heroTh=hero.querySelector('.th'),heroOff=hero.querySelector('[data-off]');
function paintHero(){var v=F.image.value;heroTh.classList.toggle('has',!!v);heroTh.style.backgroundImage=thumb(v);heroTh.textContent=v?(v.charAt(0)==='/'?'':'Imagen de fuera'):'Sin imagen';heroOff.hidden=!v}
hero.querySelector('[data-pick]').addEventListener('click',function(){gallery('img',function(t){F.image.value=t.image;paintHero();changed()})});
heroOff.addEventListener('click',function(){F.image.value='';paintHero();changed()});
var dlg=document.getElementById('ed-gal'),grid=dlg.querySelector('.ed-grid'),find=dlg.querySelector('input'),topic=dlg.querySelector('select'),mode='img',done=null;
function fill(){var q=find.value.trim().toLowerCase(),tp=topic.value,seen={},n=0;grid.replaceChildren();
  D.templates.forEach(function(t){if(mode==='img'&&(!t.image||seen[t.image]))return;if(q&&t.subject.toLowerCase().indexOf(q)<0)return;if(tp&&t.topic!==tp)return;if(t.image)seen[t.image]=1;n++;
    var b=el('button',{type:'button'},[t.image?el('img',{src:t.image,alt:'',loading:'lazy',width:'380',height:'190'}):el('i'),el('span',{text:t.subject},[])]);if(t.topic)b.lastChild.appendChild(el('small',{text:t.topic}));
    b.addEventListener('click',function(){dlg.close();if(mode==='tpl'){dirty=false;location.href=D.self+'?t='+t.id}else done(t)});grid.appendChild(b)});
  if(!n)grid.appendChild(el('p',{text:'No hay ninguna con esa búsqueda.'}))}
function gallery(m,fn){mode=m;done=fn;dlg.querySelector('header b').textContent=m==='tpl'?'Empezar desde una plantilla':'Elige una imagen';find.value='';topic.value='';find.placeholder=m==='tpl'?'Buscar por asunto':'Buscar por el asunto del email';fill();dlg.showModal();find.focus()}
find.addEventListener('input',fill);topic.addEventListener('change',fill);dlg.addEventListener('click',function(e){if(e.target===dlg||e.target.closest('[data-x]'))dlg.close()});
var tplBtn=document.getElementById('ed-tpl');if(tplBtn)tplBtn.addEventListener('click',function(){gallery('tpl')});

// ----- Arranque -----
blocks=parse(D.body);if(D.video){var vb=blocks.filter(function(b){return b.t==='video'})[0];if(vb)vb.id=D.video;else blocks.push({t:'video',id:D.video})}else blocks=blocks.filter(function(b){return b.t!=='video'});
[F.subject,F.preheader].forEach(function(x){x.addEventListener('input',changed)});
[].forEach.call(document.querySelectorAll('.ed-seg button'),function(x){x.addEventListener('click',function(){[].forEach.call(x.parentNode.children,function(y){y.setAttribute('aria-pressed',y===x)});document.querySelector('.ed-frame').classList.toggle('m',x.dataset.w==='m')})});
form.addEventListener('submit',function(e){sync();if(!F.body.value){e.preventDefault();var n=document.getElementById('ed-count');n.textContent='Añade algún bloque con contenido antes de guardar.';return}dirty=false});
window.addEventListener('beforeunload',function(e){if(dirty){e.preventDefault();e.returnValue=''}});
paintHero();draw();root.hidden=false;refresh();if(D.fresh_start)dirty=true;
})();`;
var OLD_WRITE_JS = `if(location.hash==='#escribir')location.replace('${EDITOR}');`;
var ICONS2 = {
  p: '<path d="M5 6h14M5 12h14M5 18h9"/>',
  h: '<path d="M6 5v14M18 5v14M6 12h12"/>',
  ul: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>',
  btn: '<rect x="3" y="8" width="18" height="8" rx="4"/><path d="M9 12h6"/>',
  img: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M21 16l-5-5-8 8"/>',
  video: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M10 9.5v5l4.5-2.5z"/>',
  box: '<path d="M12 3l2.6 5.6 6 .7-4.4 4.2 1.1 6-5.3-3-5.3 3 1.1-6L3.4 9.3l6-.7z"/>',
  hr: '<path d="M4 12h16"/>',
  hi: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20c1-4 4-5.5 7-5.5s6 1.5 7 5.5"/>',
  up: '<path d="M6 14l6-6 6 6"/>',
  down: '<path d="M6 10l6 6 6-6"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 012-2h9"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  prev: '<path d="M14 6l-6 6 6 6"/>',
  next: '<path d="M10 6l6 6-6 6"/>'
};
var svg = /* @__PURE__ */ __name((k) => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS2[k]}</svg>`, "svg");
var STRIP = [
  ["p", "p", "Texto", { t: "p", text: "" }],
  ["hi", "hi", "Saludo con su nombre", { t: "p", text: "Hola, {nombre}:" }],
  ["h", "h", "T\xEDtulo", { t: "h", text: "" }],
  ["ul", "ul", "Lista", { t: "ul", text: "" }],
  ["btn", "btn", "Bot\xF3n", { t: "btn", label: "", url: "" }],
  ["join", "btn", "Bot\xF3n \xABHazte miembro\xBB", { t: "btn", label: "Hazte miembro", url: JOIN_URL }],
  ["guide", "btn", "Bot\xF3n de la gu\xEDa", { t: "btn", label: "Descargar la gu\xEDa", url: GUIDE_URL }],
  ["video", "video", "V\xEDdeo", { t: "video" }, "video"],
  ["img", "img", "Imagen", { t: "img", alt: "", url: "" }],
  ["box", "box", "Recuadro \xABHazte miembro\xBB", { t: "box" }, "box"],
  ["hr", "hr", "L\xEDnea", { t: "hr" }]
];
function makeEditorAdmin({ esc: esc4, num: num4, flashBox: flashBox2, field, getCampaign, getTemplate, fillTemplate, framed, AUDIENCES: AUDIENCES2, CAN_RECEIVE: CAN_RECEIVE2 }) {
  async function view(pool2, ctx) {
    const [aud, videos, tpl, edit, base] = await Promise.all([
      pool2.query(`SELECT count(*)::int "all", count(*) FILTER (WHERE 'curso' = ANY(interests))::int curso FROM subscribers s WHERE ${CAN_RECEIVE2}`),
      pool2.query(`SELECT youtube_id, title FROM videos WHERE NOT hidden AND yt_public AND NOT is_scheduled AND NOT is_short ORDER BY published_at DESC LIMIT 60`),
      pool2.query(`SELECT id, subject, topic, image FROM email_templates WHERE NOT discarded ORDER BY position, id`),
      ctx.query.id ? getCampaign(pool2, ctx.query.id) : null,
      ctx.query.t ? getTemplate(pool2, ctx.query.t) : null
    ]);
    if (edit && edit.status !== "draft") return `${head("Ese email ya se envi\xF3", { back: [BACK, "Env\xEDos"], sub: "Un email enviado no se puede cambiar." })}`;
    const from = !edit && base ? (await fillTemplate(pool2, base)).mail : null;
    const c = edit || from && { ...from, audience: "all" } || { subject: "", preheader: "", body: "", image: null, youtube_id: null, audience: "all" };
    const n = aud.rows[0];
    const topics = [...new Set(tpl.rows.map((t) => t.topic).filter(Boolean))].sort((a, b) => a.localeCompare(b, "es"));
    const data = {
      body: c.body,
      video: c.youtube_id || "",
      limit: LIMIT,
      self: EDITOR,
      watch: youtubeUrl(""),
      fresh_start: Boolean(from),
      videos: videos.rows.map((v) => [v.youtube_id, v.title]),
      links: [["Hazte miembro", JOIN_URL, "Hazte miembro"], ["Descargar la gu\xEDa", GUIDE_URL, "Descargar la gu\xEDa"]],
      templates: tpl.rows.map((t) => ({ id: Number(t.id), subject: t.subject, topic: t.topic || "", image: cleanImage(t.image)?.startsWith("/") ? t.image : "" })),
      fresh: Object.fromEntries(STRIP.map(([k, , , b]) => [k, JSON.stringify(b)])),
      icons: Object.fromEntries(Object.keys(ICONS2).map((k) => [k, svg(k)]))
    };
    const hidden = /* @__PURE__ */ __name((name, value) => `<input type="hidden" name="${name}" value="${esc4(value ?? "")}">`, "hidden");
    return `${head(edit ? "Editar borrador" : "Escribir un email", { back: [BACK, "Env\xEDos"], sub: "Lo montas por bloques y ves al lado el email tal como llegar\xE1.", actions: `<button type="button" class="sec" id="ed-tpl">Empezar desde una plantilla</button>` })}${flashBox2(ctx.query)}
<noscript><div class="flash err">El editor necesita JavaScript.</div></noscript>
<div class="ed" id="ed" hidden data-ed="${esc4(JSON.stringify(data))}">
<form class="ed-l" id="ed-form" method="post" action="/admin/emails/save">${field(ctx, edit?.id)}${hidden("from", "editor")}${hidden("body", c.body)}${hidden("image", c.image)}${hidden("youtube_id", c.youtube_id)}
  <div class="card" data-loose><label for="es">Asunto</label><input id="es" name="subject" required maxlength="150" value="${esc4(c.subject)}">
    <label for="ep">Texto de vista previa (opcional, sale junto al asunto)</label><input id="ep" name="preheader" maxlength="150" value="${esc4(c.preheader)}"></div>
  <div class="card" data-loose><div class="ed-h">Imagen de arriba <span class="mut">opcional</span></div>
    <div class="ed-hero" id="ed-hero"><div class="th"></div><div><div class="do"><button type="button" class="sec" data-pick>Elegir imagen</button><button type="button" class="sec" data-off hidden>Quitar</button></div>
    <p class="ed-note" style="margin-top:8px">Va a todo el ancho, encima del texto. Quien la pulsa va al v\xEDdeo de la membres\xEDa.</p></div></div></div>
  <div class="card" data-loose><div class="ed-h">Contenido</div><div id="ed-blocks"></div>
    <div class="ed-add"><div class="ed-h">A\xF1adir un bloque <span class="mut">se pone debajo del que tengas marcado</span></div>
    <div class="ed-car"><button type="button" class="sec" data-slide="-1" aria-label="Ver bloques anteriores">${svg("prev")}</button>
      <div class="ed-strip" id="ed-strip">${STRIP.map(([k, ic, label, , once]) => `<button type="button" data-add="${k}"${once ? ` data-once="${once}"` : ""}>${svg(ic)}${esc4(label)}</button>`).join("")}</div>
      <button type="button" class="sec" data-slide="1" aria-label="Ver m\xE1s bloques">${svg("next")}</button></div></div></div>
  <div class="card" data-loose><label for="ea">Para qui\xE9n</label><select id="ea" name="audience">${Object.entries(AUDIENCES2).map(([k, l]) => `<option value="${k}"${k === c.audience ? " selected" : ""}>${l} (${num4(n[k])})</option>`).join("")}</select>
    <p class="ed-note" style="margin:10px 0 14px">Guardar no env\xEDa nada. El enlace de baja se a\xF1ade solo. Se env\xEDa desde la lista de Env\xEDos.</p>
    <div class="ed-end"><button name="then" value="">Guardar borrador</button><button class="sec" name="then" value="test">Guardar y enviarme una prueba</button><span class="ed-count" id="ed-count" role="status"></span></div></div>
</form>
<div class="ed-r"><div class="ed-bar"><b>As\xED llegar\xE1</b><div class="ed-seg" role="group" aria-label="Tama\xF1o de la vista previa"><button type="button" data-w="d" aria-pressed="true">Ordenador</button><button type="button" data-w="m" aria-pressed="false">M\xF3vil</button></div></div>
  <div class="ed-inbox"><img src="/logo-emblem.png" alt=""><div><b>Capa Cero 3D</b><span id="ed-in-s"></span><span id="ed-in-p"></span></div></div>
  <div class="ed-frame"><iframe name="edpv0" title="Vista previa del email" class="on"></iframe><iframe name="edpv1" title="Vista previa del email"></iframe></div></div>
</div>
<form id="ed-pv" method="post" action="/admin/emails/render" target="edpv1" hidden>${field(ctx, edit?.id)}${["subject", "preheader", "body", "image", "youtube_id"].map((k) => hidden(k, "")).join("")}</form>
<dialog class="ed-dlg" id="ed-gal"><header><b></b><input type="search" aria-label="Buscar"><select aria-label="Tema"><option value="">Todos los temas</option>${topics.map((t) => `<option>${esc4(t)}</option>`).join("")}</select><button type="button" class="sec" data-x>Cerrar</button></header><div class="ed-grid"></div></dialog>`;
  }
  __name(view, "view");
  async function render(pool2, ctx, res) {
    const b = ctx.body || {};
    const saved = b.id ? await getCampaign(pool2, b.id) : null;
    const c = { subject: oneLine(b.subject, 150), preheader: oneLine(b.preheader, 150), body: String(b.body || "").slice(0, LIMIT), image: cleanImage(b.image), youtube_id: cleanVideo(b.youtube_id) };
    const members = Boolean(saved && (saved.kind !== "manual" || saved.template_id)) && (await getConfig(pool2)).members;
    const mail = campaignEmail(c, await campaignVideo(pool2, c.youtube_id), unsubUrl(TEST_ID), { name: "Alfonso", delivery: TEST_ID, members });
    return framed(res, mail.html);
  }
  __name(render, "render");
  return { view, render };
}
__name(makeEditorAdmin, "makeEditorAdmin");

// api/_lib/newsletter/adminUi.js
var BACK2 = "/admin/emails";
var TPL2 = "/admin/emails/templates";
var CAL2 = "/admin/emails/calendar";
var PAGE2 = 25;
var AUDIENCES = { all: "Todos los suscriptores", curso: "Solo la lista de espera del curso" };
var audienceName = /* @__PURE__ */ __name((a) => a === "sel" ? "Personas elegidas" : a === "sin_guia" ? "Quien no ha pedido la gu\xEDa en la web" : AUDIENCES[a], "audienceName");
var KINDS2 = { cola: "Emails de cada pocos d\xEDas", video1: "V\xEDdeo nuevo: el d\xEDa que se publica", video2: "V\xEDdeo nuevo: al d\xEDa siguiente", guia1: "Gu\xEDa: al confirmar el alta", guia2: "Gu\xEDa: a los dos d\xEDas" };
var ORIGIN2 = { cola: "autom\xE1tico", video1: "v\xEDdeo nuevo", video2: "v\xEDdeo, 2.\xBA aviso", guia1: "gu\xEDa", guia2: "gu\xEDa, invitaci\xF3n" };
var STATUS = { draft: "borrador", sending: "enviando", paused: "parado", sent: "enviado" };
var TEMPLATES_JS = `(function(){var f=document.getElementById('bulk');if(!f)return;var all=document.getElementById('all'),box=[].slice.call(document.querySelectorAll('input[type=checkbox][name=ids]')),sel=f.elements.scope,o=sel.options[0];
function up(){var n=box.filter(function(b){return b.checked}).length;o.textContent='Marcadas ('+n+')';if(all){all.checked=n>0&&n===box.length;all.indeterminate=n>0&&n<box.length}}
if(all)all.addEventListener('change',function(){box.forEach(function(b){b.checked=all.checked});up()});box.forEach(function(b){b.addEventListener('change',function(){sel.value='sel';up()})});
var btn=[].slice.call(f.querySelectorAll('button'));btn.forEach(function(x){x.dataset.t=x.textContent});
function reset(){delete f.dataset.ok;btn.forEach(function(x){x.style.display='';x.textContent=x.dataset.t})}
sel.addEventListener('change',reset);box.forEach(function(b){b.addEventListener('change',reset)});if(all)all.addEventListener('change',function(){sel.value='sel';reset()});
f.addEventListener('submit',function(e){var b=e.submitter;if(sel.value==='all'&&b&&!f.dataset.ok){e.preventDefault();btn.forEach(function(x){if(x!==b)x.style.display='none'});b.textContent='Confirmar: '+b.dataset.t.toLowerCase()+' '+sel.options[1].textContent.toLowerCase();f.dataset.ok='1'}});up()})();`;
var LIST_JS = `(function(){[].forEach.call(document.querySelectorAll('[data-list]'),function(bar){var t=document.getElementById(bar.dataset.list);if(!t)return;
var rows=[].slice.call(t.querySelectorAll('tr[data-row]')),find=bar.querySelector('input[type=search]'),sel=[].slice.call(bar.querySelectorAll('select')),out=bar.querySelector('[data-count]'),go=bar.querySelector('[data-many]');
var txt=rows.map(function(r){return (r.dataset.find||r.textContent).toLowerCase()}),box=function(r){return r.querySelector('input[name=ids]')};
function seen(r){return r.style.display!=='none'&&!r.hasAttribute('data-off')}
function up(){var n=0,hid=0,vis=0;rows.forEach(function(r){var b=box(r),s=seen(r);if(s)vis++;if(b&&b.checked){n++;if(!s)hid++}});
if(out)out.textContent=vis+' de '+rows.length+(go?' \xB7 '+n+(n===1?' marcada':' marcadas')+(hid?' ('+hid+' fuera de este filtro)':''):'');
if(go){go.disabled=!n;delete go.dataset.ok;go.textContent=!n?go.dataset.zero:n===1?go.dataset.one:go.dataset.many.replace('{n}',n)}}
function filter(){var q=find.value.trim().toLowerCase();rows.forEach(function(r,i){r.style.display=(!q||txt[i].indexOf(q)>=0)&&sel.every(function(s){return !s.value||r.dataset.row.indexOf('|'+s.value+'|')>=0})?'':'none'});up()}
find.addEventListener('input',filter);find.addEventListener('keydown',function(e){if(e.key==='Enter')e.preventDefault()});sel.forEach(function(s){s.addEventListener('change',filter)});t.addEventListener('change',up);t.addEventListener('cc:list',up);
[].forEach.call(bar.querySelectorAll('[data-mark]'),function(b){b.addEventListener('click',function(){var on=b.dataset.mark==='all';rows.forEach(function(r){var x=box(r);if(x&&(!on||seen(r)))x.checked=on});up()})});
if(go)go.form.addEventListener('submit',function(e){if(e.submitter!==go)return;if(go.dataset.ask&&!go.dataset.ok){e.preventDefault();go.dataset.ok='1';go.textContent='Confirmar: '+go.textContent.toLowerCase();return}if(go.form.dataset.sent)e.preventDefault();go.form.dataset.sent='1';setTimeout(function(){go.disabled=true},0)});
filter()})})();`;
var LINKS_NOTE = "Los enlaces son de prueba: pulsarlos no cuenta ni le da de baja.";
var KEPT_NOTE = `Es la copia guardada de lo que se le envi\xF3. ${LINKS_NOTE}`;
var REBUILT_NOTE = `De este env\xEDo no se guard\xF3 copia: es el email montado de nuevo con su nombre y con el texto y la imagen que se enviaron. ${LINKS_NOTE}`;
var SENT_NOTES = { g: KEPT_NOTE, r: REBUILT_NOTE, fg: `No le lleg\xF3: su correo lo rechaz\xF3. ${KEPT_NOTE}`, fr: `No le lleg\xF3. Este es el email que se le intent\xF3 enviar, montado de nuevo con su nombre. ${LINKS_NOTE}` };
var READ_JS = `(function(){var NOTES=${JSON.stringify(SENT_NOTES)},SEL='a[href^="/admin/emails/preview"]',d,links,at,frame,title,mark,pos,note;
function box(){return links[at].closest('tr')&&links[at].closest('tr').querySelector('input[name=ids]')}
function show(i){at=i;var a=links[i],r=a.closest('tr'),b=r&&r.querySelector('b'),f=document.createElement('iframe');f.setAttribute('sandbox','allow-popups allow-popups-to-escape-sandbox');f.title='Email';f.src=a.getAttribute('href');frame.replaceChildren(f);
title.textContent=a.dataset.title||(b?b.textContent:'Email');var nt=NOTES[a.dataset.k]||'';note.textContent=nt;note.hidden=!nt;pos.textContent=links.length>1?(i+1)+' de '+links.length:'';d.querySelector('[data-go="-1"]').disabled=i===0;d.querySelector('[data-go="1"]').disabled=i===links.length-1;
[].forEach.call(d.querySelectorAll('[data-go]'),function(x){x.hidden=links.length<2});var c=box();mark.parentNode.hidden=!c;if(c)mark.checked=c.checked}
function build(){d=document.createElement('dialog');d.className='read';d.innerHTML='<header><b></b><span class="mut"></span><button type="button" class="sec" data-x>Cerrar</button></header><p class="hint" hidden></p><div class="mail"></div><footer><button type="button" class="sec" data-go="-1">Anterior</button><label><input type="checkbox">Marcar</label><button type="button" class="sec" data-go="1">Siguiente</button></footer>';document.body.appendChild(d);
frame=d.querySelector('.mail');note=d.querySelector('.hint');title=d.querySelector('b');pos=d.querySelector('span');mark=d.querySelector('input');
d.addEventListener('click',function(e){var g=e.target.closest('[data-go]');if(g)show(at+Number(g.dataset.go));else if(e.target===d||e.target.closest('[data-x]'))history.back()});
d.addEventListener('cancel',function(e){e.preventDefault();history.back()});d.addEventListener('keydown',function(e){var n=e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:0;if(n&&links[at+n])show(at+n)});
mark.addEventListener('change',function(){var c=box();if(c){c.checked=mark.checked;c.dispatchEvent(new Event('change',{bubbles:true}))}})}
document.addEventListener('click',function(e){var a=e.target.closest(SEL);if(!a||e.ctrlKey||e.metaKey||e.shiftKey||e.button)return;e.preventDefault();if(!d)build();links=[].filter.call(document.querySelectorAll(SEL),function(x){return x.closest('table')===a.closest('table')&&x.offsetParent});show(links.indexOf(a));history.pushState({leer:1},'');d.showModal()});
window.addEventListener('popstate',function(){if(d&&d.open){d.close();frame.replaceChildren()}});
if(history.state&&history.state.leer)history.replaceState(null,'')})();`;
var SENDING_JS = `(function(){var box=document.getElementById('sending');if(!box)return;
function tick(){if(!box.querySelector('[data-live]'))return;setTimeout(function(){if(document.hidden)return tick();fetch('/admin/emails?parte=envio',{credentials:'same-origin'}).then(function(r){return r.text()}).then(function(h){var n=new DOMParser().parseFromString(h,'text/html').getElementById('sending');if(n)box.innerHTML=n.innerHTML}).catch(function(){}).then(tick)},5000)}tick()})();`;
function makeNewsletterAdmin({ esc: esc4, fmtDate: fmtDate2, num: num4, flashBox: flashBox2, audit: audit2 }) {
  const field = /* @__PURE__ */ __name((ctx, id) => `<input type="hidden" name="csrf" value="${esc4(ctx.session.csrf)}">${id ? `<input type="hidden" name="id" value="${id}">` : ""}`, "field");
  const getCampaign = /* @__PURE__ */ __name(async (pool2, id) => (await pool2.query("SELECT * FROM email_campaigns WHERE id = $1", [parseInt(id, 10) || 0])).rows[0], "getCampaign");
  const tabs = /* @__PURE__ */ __name((on) => `<div class="tabs">${[[BACK2, "Env\xEDos"], [CAL2, "Calendario"], [TPL2, "Plantillas"], [`${BACK2}/stats`, "Estad\xEDsticas"], [`${BACK2}/guide`, "Enlace de la gu\xEDa"], [`${BACK2}/web`, "Qu\xE9 hacen en la web"]].map(([h, l]) => `<a href="${h}"${h === on ? ' class="on" aria-current="page"' : ""}>${l}</a>`).join("")}</div>`, "tabs");
  const top = /* @__PURE__ */ __name((on, sub = "", actions2 = "") => `${head("Newsletter", { sub, actions: actions2 })}${tabs(on)}`, "top");
  const sheet = /* @__PURE__ */ __name((title, back, sub = "") => head(title, { back, sub }), "sheet");
  const seeSent = /* @__PURE__ */ __name((r, title, label = "Ver el email") => `<a href="/admin/emails/preview?envio=${r.id}" data-title="${esc4(title)}" data-k="${r.status === "failed" ? "f" : ""}${r.kept ? "g" : "r"}">${label}</a>`, "seeSent");
  const rate = /* @__PURE__ */ __name((a, b) => b ? `${(a * 100 / b).toLocaleString("es-ES", { maximumFractionDigits: 1 })} %` : "\u2014", "rate");
  const pct = /* @__PURE__ */ __name((a, b) => b ? `${Math.round(a * 100 / b)} %` : "\u2014", "pct");
  async function autoCard(pool2, ctx, ready) {
    const cfg = await getConfig(pool2);
    const [{ next, queue, week }, { rows: [k] }] = await Promise.all([upcoming(pool2, cfg), pool2.query(
      `SELECT count(*) FILTER (WHERE kind = 'video1' AND approved)::int v1, count(*) FILTER (WHERE kind = 'video2' AND approved)::int v2 FROM email_templates`
    )]);
    const missing = [cfg.v1 && !k.v1 && "la del primer aviso", cfg.v1 && cfg.v2 && !k.v2 && "la del segundo aviso"].filter(Boolean);
    return `<div class="card" id="automatico"><h2>Env\xEDo autom\xE1tico: ${cfg.on ? '<span class="ok">activado</span>' : "apagado"}</h2>
    <p>${next ? `Pr\xF3ximo email: <b>${esc4(next.t.subject)}</b>${cfg.on ? `, el ${next.day.split("-").reverse().join("/")} a partir de las ${cfg.time}.` : ". Saldr\xE1 cuando lo actives."}` : "No quedan plantillas aprobadas por enviar."} <span class="mut">Enviados en los \xFAltimos 7 d\xEDas: ${num4(week)} de ${cfg.max}. En cola: ${num4(queue)}.</span></p>
    ${missing.length ? `<p class="mut">Para avisar de los v\xEDdeos nuevos falta aprobar ${missing.join(" y ")} en <a style="color:var(--acc)" href="${TPL2}">Plantillas</a>.</p>` : ""}
    <p><a style="color:var(--acc)" href="${CAL2}">Ver el calendario y cambiar los d\xEDas, la hora y las pausas</a></p>
    <form method="post" action="/admin/emails/auto-switch">${field(ctx)}<input type="hidden" name="on" value="${cfg.on ? "" : "1"}">${cfg.on ? '<button class="danger">Apagar el env\xEDo autom\xE1tico</button>' : ready ? '<button>Activar el env\xEDo autom\xE1tico</button> <span class="mut">Escribir\xE1 a tus suscriptores sin volver a preguntarte.</span>' : '<span class="mut">Se podr\xE1 activar cuando el buz\xF3n est\xE9 conectado.</span>'}</form></div>`;
  }
  __name(autoCard, "autoCard");
  const listBar = /* @__PURE__ */ __name((id, placeholder, filters, extra = "") => `<div class="filters" data-list="${id}"><input type="search" placeholder="${placeholder}" aria-label="Buscar">${filters.map(([label, any, opts]) => `<select aria-label="${label}"><option value="">${any}</option>${Object.entries(opts).map(([v, l]) => `<option value="${esc4(v)}">${esc4(l)}</option>`).join("")}</select>`).join("")}${extra}<span class="mut" data-count></span></div>`, "listBar");
  const row = /* @__PURE__ */ __name((...tags) => ` data-row="|${esc4(tags.filter(Boolean).join("|"))}|"`, "row");
  function eta(n) {
    const secs = Math.max(n * (PACE.gapMs / 1e3 + 1), Math.floor((n - 1) / PACE.hourly) * 3600), m = Math.ceil(secs / 60);
    return secs < 60 ? "menos de un minuto" : m === 1 ? "1 minuto" : m < 90 ? `unos ${m} minutos` : `unas ${Math.round(m / 60)} horas`;
  }
  __name(eta, "eta");
  async function sendingCard(pool2, ctx) {
    const { rows } = await pool2.query(
      `SELECT c.id, c.subject, c.status, c.last_error, count(d.id)::int total, count(d.id) FILTER (WHERE d.status = 'sent')::int sent, count(d.id) FILTER (WHERE d.status = 'failed')::int failed, count(d.id) FILTER (WHERE d.status IN ('pending','sending'))::int left_n
       FROM email_campaigns c JOIN email_deliveries d ON d.campaign_id = c.id WHERE c.status IN ('sending','paused') OR (c.status = 'sent' AND c.finished_at > now() - interval '10 minutes') GROUP BY c.id ORDER BY c.started_at, c.id`
    );
    const btn2 = /* @__PURE__ */ __name((r, act, label, cls) => `<form method="post" action="/admin/emails/${act}">${field(ctx, r.id)}<button${cls ? ` class="${cls}"` : ""}>${label}</button></form>`, "btn");
    return `<div id="sending" data-loose>${rows.map((r) => `<div class="card"${r.status === "sending" ? " data-live" : ""}><h2>${{ sending: "Enviando", paused: "Parado", sent: "Terminado" }[r.status]}: ${esc4(r.subject)}</h2>
      <progress max="${r.total}" value="${r.total - r.left_n}" style="width:100%"></progress>
      <p><b>${num4(r.sent)} de ${num4(r.total)}</b> enviados${r.failed ? `, ${num4(r.failed)} no llegaron` : ""}.${r.status === "sending" ? ` Queda ${eta(r.left_n)}. <span class="mut">Salen de uno en uno. Puedes cerrar esta p\xE1gina.</span>` : r.status === "paused" ? ` Quedan ${num4(r.left_n)} sin enviar.` : ""}</p>
      ${r.last_error && r.status !== "sent" ? `<p class="bad">El servidor de correo ha dado un error: ${esc4(r.last_error)}. Se reintenta solo.</p>` : ""}
      ${r.status === "sent" ? "" : `<div class="acts" style="justify-content:flex-start">${r.status === "sending" ? btn2(r, "stop", "Parar", "del") : `${btn2(r, "resume", "Seguir enviando", "go")}${btn2(r, "cancel", "No enviar el resto", "del")}`}</div>`}</div>`).join("")}</div>`;
  }
  __name(sendingCard, "sendingCard");
  async function pageEmails(pool2, ctx) {
    if (ctx.query.parte === "envio") return sendingCard(pool2, ctx);
    const [aud, list] = await Promise.all([
      pool2.query(`SELECT count(*)::int "all", count(*) FILTER (WHERE 'curso' = ANY(interests))::int curso FROM subscribers s WHERE ${CAN_RECEIVE}`),
      pool2.query(`SELECT c.*, count(d.id)::int total, count(d.id) FILTER (WHERE d.status = 'sent')::int sent, count(d.id) FILTER (WHERE d.status = 'failed')::int failed, count(d.id) FILTER (WHERE d.status IN ('pending','sending'))::int left_n
                  FROM email_campaigns c LEFT JOIN email_deliveries d ON d.campaign_id = c.id GROUP BY c.id ORDER BY c.id DESC LIMIT 500`)
    ]);
    const n = aud.rows[0], ready = mailConfigured();
    const [auto, sending] = await Promise.all([autoCard(pool2, ctx, ready), sendingCard(pool2, ctx)]);
    return `${top(BACK2, "Lo que est\xE1 saliendo, lo ya enviado y tus borradores.", btn("Escribir un email", { href: EDITOR, ic: "plus" }))}${flashBox2(ctx.query)}
  ${ready ? "" : '<div class="flash err">Falta conectar el buz\xF3n: a\xF1ade <code>SMTP_USER</code> y <code>SMTP_PASS</code> en Cloudflare, como secretos del Worker. Mientras tanto puedes preparar borradores.</div>'}
  ${sending}
  <div class="grid"><a class="card" href="/admin/subscribers"><div class="mut">Pueden recibir emails</div><div class="big">${num4(n.all)}</div></a><div class="card"><div class="mut">Esperan el curso</div><div class="big">${num4(n.curso)}</div></div>
    <div class="card"><div class="mut">Remitente</div><div style="margin-top:8px;word-break:break-all">${ready ? esc4(mailFrom().address) : "\u2014"}</div></div></div>
  ${auto}
  <div class="card scroll" id="enviados"><h2>Enviados y borradores</h2>${listBar(
      "mails",
      "Buscar por asunto",
      [["Estado", "Todos los estados", { draft: "Borradores", sending: "Enviando", paused: "Parados", sent: "Enviados" }], ["Tipo", "Todos los tipos", { manual: "Escritos por m\xED", sel: "A personas elegidas", cola: "Autom\xE1ticos", video: "V\xEDdeo nuevo" }]],
      `<form method="post" action="/admin/emails/delete" id="drafts">${field(ctx)}<button type="button" class="sec" data-mark="all">Marcar borradores</button> <button type="button" class="sec" data-mark="none">Quitar marcas</button> <button class="danger" data-ask="1" data-zero="Borrar borradores" data-one="Borrar 1 borrador" data-many="Borrar {n} borradores">Borrar borradores</button></form>`
    )}
  <table class="rows" id="mails"><tr><th class="pick"></th><th>Email</th><th>Estado</th><th></th></tr>
  ${list.rows.map((r) => `<tr${row(r.status, r.audience === "sel" ? "sel" : r.kind, r.kind.startsWith("video") && "video")}><td class="pick">${r.status === "draft" ? `<input type="checkbox" name="ids" value="${r.id}" form="drafts" aria-label="Marcar ${esc4(r.subject)}">` : ""}</td><td><b>${esc4(r.subject)}</b><div class="mut">${ORIGIN2[r.kind] ? `${ORIGIN2[r.kind]} \xB7 ` : ""}${audienceName(r.audience)} \xB7 ${fmtDate2(r.finished_at || r.started_at || r.updated_at)}</div></td>
    <td>${STATUS[r.status]}${r.status === "draft" ? "" : `<div class="mut">${num4(r.sent)} de ${num4(r.total)} enviados${r.failed ? `, ${num4(r.failed)} fallidos` : ""}</div>`}${r.last_error ? `<div class="bad">${esc4(r.last_error)}</div>` : ""}</td>
    <td><div class="acts"><a href="/admin/emails/preview?id=${r.id}" target="_blank" rel="noopener">Ver</a>${r.status === "draft" ? `<a href="${EDITOR}?id=${r.id}">Editar</a>
      <form method="post" action="/admin/emails/test">${field(ctx, r.id)}<button>Enviarme una prueba</button></form>
      <form method="post" action="/admin/emails/delete">${field(ctx, r.id)}<button class="del">Borrar</button></form>` : `<a href="/admin/emails/stats?id=${r.id}">Estad\xEDsticas</a>`}</div>
    ${r.status === "draft" ? `<details style="margin-top:10px;text-align:right"><summary class="mut" style="cursor:pointer">Enviar a ${num4(n[r.audience])} persona${n[r.audience] === 1 ? "" : "s"}\u2026</summary><p class="mut">Salen de uno en uno, en ${eta(n[r.audience])}. Puedes pararlo.</p><form method="post" action="/admin/emails/send">${field(ctx, r.id)}<button>Enviar ahora</button></form></details>` : ""}</td></tr>`).join("") || '<tr><td colspan="4" class="mut">Todav\xEDa no hay emails.</td></tr>'}
  </table></div>
  <details class="card" id="importar"><summary>Importar contactos</summary><p class="mut">Abre tu Excel, selecciona las filas con la cabecera, copia y pega aqu\xED. Solo se guardan nombre, email y pa\xEDs. Quien ya se dio de baja no vuelve a entrar.</p>
  <form method="post" action="/admin/emails/import">${field(ctx)}<label for="ic">Filas copiadas</label><textarea id="ic" name="rows" rows="5" required></textarea>
    <label for="is">De d\xF3nde salen y qu\xE9 aceptaron</label><input id="is" name="note" required maxlength="200" value="Formulario del curso (2026): aceptaron recibir informaci\xF3n y recursos gratuitos">
    <div class="chk"><input type="checkbox" name="curso" id="iu" checked><label for="iu" style="margin:0;color:inherit">Se apuntaron a la lista del curso</label></div>
    <div class="chk"><input type="checkbox" name="ok" id="io" required><label for="io" style="margin:0;color:inherit">Quiero enviarles la newsletter</label></div><button>Importar</button></form></details>`;
  }
  __name(pageEmails, "pageEmails");
  const STATES2 = { "": "Todas", no: "Sin aprobar", si: "Aprobadas", enviada: "Ya enviadas", fuera: "Descartadas" };
  const TPL_SORTS = { email: "lower(t.subject)", estado: "(CASE WHEN t.discarded THEN 2 WHEN t.approved THEN 0 ELSE 1 END)" };
  const TPL_COLS = [["email", "Email"], ["estado", "Estado"]];
  function readFilter(src = {}) {
    const sort = readSort(src.orden, Object.keys(TPL_SORTS));
    const f = { q: oneLine(src.q, 80), st: src.st in STATES2 ? src.st : "", topic: oneLine(src.topic, 40), orden: sort.value, sort };
    const params = [], where = [f.st === "fuera" ? "t.discarded" : "NOT t.discarded"];
    if (f.q) {
      params.push(`%${f.q.replace(/[\\%_]/g, "\\$&")}%`);
      where.push(`(t.subject ILIKE $${params.length} OR t.preheader ILIKE $${params.length} OR t.body ILIKE $${params.length})`);
    }
    if (f.topic) {
      params.push(f.topic);
      where.push(`t.topic = $${params.length}`);
    }
    if (f.st === "no") where.push("NOT t.approved");
    if (f.st === "si") where.push("t.approved");
    if (f.st === "enviada") where.push("EXISTS (SELECT 1 FROM email_campaigns c WHERE c.template_id = t.id AND c.kind <> 'manual')");
    return { ...f, params, where: where.join(" AND ") };
  }
  __name(readFilter, "readFilter");
  const tplUrl = /* @__PURE__ */ __name((f, extra = {}) => {
    const u = new URLSearchParams(Object.entries({ q: f.q, st: f.st, topic: f.topic, orden: f.orden, ...extra }).filter(([, v]) => v && v !== 1));
    return `${TPL2}${u.size ? `?${u}` : ""}`;
  }, "tplUrl");
  const filterFields = /* @__PURE__ */ __name((f, pg2) => Object.entries({ q: f.q, st: f.st, topic: f.topic, orden: f.orden, pg: pg2 }).map(([k, v]) => `<input type="hidden" name="${k}" value="${esc4(v)}">`).join(""), "filterFields");
  async function pageTemplates(pool2, ctx) {
    if (ctx.query.enviar) return pageSendTo(pool2, ctx);
    const f = readFilter(ctx.query);
    const [{ rows: [tot] }, { rows: [{ n: found }] }, { rows: topics }, edit] = await Promise.all([
      pool2.query("SELECT count(*) FILTER (WHERE NOT discarded)::int n, count(*) FILTER (WHERE approved)::int ok, count(*) FILTER (WHERE discarded)::int out FROM email_templates"),
      pool2.query(`SELECT count(*)::int n FROM email_templates t WHERE ${f.where}`, f.params),
      pool2.query(`SELECT topic, count(*)::int n FROM email_templates WHERE topic <> '' AND NOT discarded GROUP BY 1 ORDER BY 1`),
      ctx.query.edit ? getTemplate(pool2, ctx.query.edit) : null
    ]);
    const pages = Math.max(1, Math.ceil(found / PAGE2)), pg2 = Math.min(pages, Math.max(1, parseInt(ctx.query.pg, 10) || 1));
    const { rows } = await pool2.query(`SELECT t.*, (SELECT to_char(max(auto_day), 'DD/MM/YYYY') FROM email_campaigns c WHERE c.template_id = t.id) used,
      EXISTS (SELECT 1 FROM email_campaigns c WHERE c.template_id = t.id AND c.kind = 'cola' AND (t.requeued_at IS NULL OR c.created_at > t.requeued_at)) spent FROM email_templates t WHERE ${f.where}
      ORDER BY ${f.sort.key ? `${TPL_SORTS[f.sort.key]} ${f.sort.dir < 0 ? "DESC" : "ASC"}, ` : ""}(t.kind = 'cola'), t.kind, t.position LIMIT ${PAGE2} OFFSET ${(pg2 - 1) * PAGE2}`, f.params);
    const out = f.st === "fuera";
    const opt = /* @__PURE__ */ __name((v, l, on) => `<option value="${esc4(v)}"${on ? " selected" : ""}>${esc4(l)}</option>`, "opt");
    return `${top(TPL2, `${num4(tot.n)} plantillas, ${num4(tot.ok)} aprobadas${tot.out ? `, ${num4(tot.out)} descartadas` : ""}. Una plantilla sin aprobar nunca sale sola.`)}${flashBox2(ctx.query)}
  ${edit ? `<div class="card"><h2>Editar plantilla</h2><form method="post" action="/admin/emails/template-save">${field(ctx, edit.id)}${filterFields(f, pg2)}
    <label for="ts">Asunto</label><input id="ts" name="subject" required maxlength="150" value="${esc4(edit.subject)}">
    <label for="tp">Vista previa</label><input id="tp" name="preheader" maxlength="150" value="${esc4(edit.preheader)}">
    <label for="tb">Mensaje</label><textarea id="tb" name="body" rows="18" required maxlength="20000">${esc4(edit.body)}</textarea>
    <p class="mut"><code>{nombre}</code> nombre de la persona \xB7 <code>{video}</code> miniatura y bot\xF3n del v\xEDdeo${edit.yearly ? " \xB7 <code>{a\xF1o}</code> a\xF1o del env\xEDo \xB7 <code>{a\xF1o_nuevo}</code> el siguiente \xB7 <code>{solo 2026}</code>\u2026<code>{/solo}</code> texto que sale solo si se env\xEDa ese a\xF1o" : ""}${!edit.kind.startsWith("video") ? "" : " \xB7 <code>{titulo}</code> <code>{resumen}</code> <code>{puntos}</code> salen de la descripci\xF3n de YouTube"}</p>
    <p><button>Guardar</button> <a href="${esc4(tplUrl(f, { pg: pg2 }))}" style="color:var(--mut)">cancelar</a></p></form></div>` : ""}
  <form method="get" action="${TPL2}" class="filters"><input type="search" name="q" value="${esc4(f.q)}" placeholder="Buscar en el asunto o el texto" aria-label="Buscar">
    <select name="st" aria-label="Estado">${Object.entries(STATES2).map(([k, l]) => opt(k, l, k === f.st)).join("")}</select>
    <select name="topic" aria-label="Tema">${opt("", "Todos los temas", !f.topic)}${topics.map((t) => opt(t.topic, `${t.topic} (${t.n})`, t.topic === f.topic)).join("")}</select>
    ${sortPick(f.sort, TPL_COLS)}<button class="sec">Buscar</button>${f.q || f.st || f.topic || f.orden ? `<a class="btn sec" href="${TPL2}">Quitar filtros</a>` : ""}</form>
  <form method="post" action="/admin/emails/template-bulk" id="bulk" class="acts bulk">${field(ctx)}${filterFields(f, pg2)}<input type="hidden" name="expect" value="${found}">
    <select name="scope" aria-label="A cu\xE1les"><option value="sel" data-label="Marcadas">Marcadas</option><option value="all">Las ${num4(found)} de esta b\xFAsqueda</option></select>
    ${out ? '<button name="act" value="back" class="go">Recuperar</button>' : '<button name="act" value="on" class="go">Aprobar</button><button name="act" value="off">Quitar aprobaci\xF3n</button><button name="act" value="out" class="del">Descartar</button>'}</form>
  <div class="card scroll"><table class="rows" data-server><tr><th class="pick"><input type="checkbox" id="all" aria-label="Marcar todas las de esta p\xE1gina"></th>${TPL_COLS.map(([key, label]) => sortHead(label, key, f.sort, (o) => tplUrl({ ...f, orden: o }), { pick: key === "estado" ? "st" : "" })).join("")}<th></th></tr>
  ${rows.map((t) => `<tr><td class="pick"><input type="checkbox" name="ids" value="${t.id}" form="bulk" aria-label="Marcar ${esc4(t.subject)}"></td><td><b>${esc4(t.subject)}</b><div class="mut">${t.yearly ? `Felicitaci\xF3n: sale sola cada ${t.yearly.split("-").reverse().join("/")}` : t.kind === "cola" ? `n.\xBA ${t.position}${t.topic ? ` \xB7 ${esc4(t.topic)}` : ""}` : KINDS2[t.kind]}${t.audience === "curso" ? " \xB7 solo lista del curso" : t.audience === "sin_guia" ? " \xB7 solo quien no la ha pedido en la web" : ""}</div></td>
    <td>${t.discarded ? '<span class="tag">Descartada</span>' : t.approved ? '<span class="tag ok">Aprobada</span>' : '<span class="tag">Sin aprobar</span>'}${t.used ? `<div class="mut">${t.kind === "cola" ? "enviada" : "\xFAltimo uso"} ${esc4(t.used)}${t.kind === "cola" && !t.spent && !t.yearly ? ", otra vez en la cola" : ""}</div>` : ""}</td>
    <td><div class="acts wrap"><a href="/admin/emails/preview?t=${t.id}" target="_blank" rel="noopener">Leer</a><a href="${esc4(tplUrl(f, { pg: pg2, edit: t.id }))}">Editar</a><a href="${EDITOR}?t=${t.id}" title="Abre el editor con este email ya escrito, como borrador nuevo. La plantilla no cambia.">Usar en un email</a>
      <form method="post" action="/admin/emails/template-test">${field(ctx, t.id)}${filterFields(f, pg2)}<button>Enviarme una prueba</button></form>
      <a href="${TPL2}?enviar=${t.id}">Enviar a quien elija</a>
      ${t.spent && !t.discarded && !t.yearly ? `<form method="post" action="/admin/emails/template-requeue">${field(ctx, t.id)}${filterFields(f, pg2)}<button>Volver a la cola</button></form>` : ""}
      ${t.discarded ? "" : `<form method="post" action="/admin/emails/template-approve">${field(ctx, t.id)}${filterFields(f, pg2)}<input type="hidden" name="on" value="${t.approved ? "" : "1"}"><button${t.approved ? "" : ' class="go"'}>${t.approved ? "Quitar aprobaci\xF3n" : "Aprobar"}</button></form>`}</div></td></tr>`).join("") || '<tr><td colspan="4" class="mut">No hay plantillas con ese filtro.</td></tr>'}
  </table>${pages > 1 ? `<div class="acts pager">${pg2 > 2 ? `<a href="${esc4(tplUrl(f))}">Primera</a>` : ""}${pg2 > 1 ? `<a href="${esc4(tplUrl(f, { pg: pg2 - 1 }))}">Anterior</a>` : ""}<span class="mut">P\xE1gina ${pg2} de ${pages}</span>${pg2 < pages ? `<a href="${esc4(tplUrl(f, { pg: pg2 + 1 }))}">Siguiente</a>` : ""}${pg2 < pages - 1 ? `<a href="${esc4(tplUrl(f, { pg: pages }))}">\xDAltima</a>` : ""}</div>` : ""}</div>`;
  }
  __name(pageTemplates, "pageTemplates");
  async function pageSendTo(pool2, ctx) {
    const t = await getTemplate(pool2, ctx.query.enviar);
    if (!t) return `${top(TPL2)}<p>Esa plantilla no existe.</p>`;
    const { rows } = await pool2.query(
      `SELECT s.id, s.email, s.first_name, s.source, coalesce(x.sent, 0)::int sent, coalesce(x.opened, 0)::int opened, x.got FROM subscribers s LEFT JOIN (
         SELECT d.subscriber_id, count(DISTINCT d.id) sent, count(DISTINCT e.delivery_id) opened, max(d.attempted_at) FILTER (WHERE c.template_id = $1) got
         FROM email_deliveries d JOIN email_campaigns c ON c.id = d.campaign_id LEFT JOIN email_events e ON e.delivery_id = d.id AND e.type IN ('open','click') WHERE d.status = 'sent' GROUP BY 1) x ON x.subscriber_id = s.id
       WHERE ${CAN_RECEIVE} ORDER BY lower(s.email) LIMIT 5000`,
      [t.id]
    );
    const sources = Object.fromEntries([...new Set(rows.map((s) => s.source))].sort().map((v) => [`o:${v}`, v]));
    return `${sheet(esc4(t.subject), [TPL2, "Plantillas"])}${flashBox2(ctx.query)}
  <p class="mut">Marca a qui\xE9n quieres envi\xE1rselo. Sale ahora, de uno en uno y solo a esas personas. No cambia la cola ni los env\xEDos autom\xE1ticos. <a href="/admin/emails/preview?t=${t.id}" target="_blank" rel="noopener">Leer el email</a></p>
  <form method="post" action="/admin/emails/send-to" id="send">${field(ctx, t.id)}
    ${listBar(
      "to",
      "Buscar por email o nombre",
      [["Origen", "Todos los or\xEDgenes", sources], ["Este email", "Lo recibi\xF3 o no", { falta: "A\xFAn no recibi\xF3 este email", ya: "Ya recibi\xF3 este email" }], ["Actividad", "Cualquier actividad", { abre: "Abre los emails", noabre: "Recibe y no abre", nuevo: "Nunca ha recibido ninguno" }]],
      `<button type="button" class="sec" data-mark="all">Marcar los que se ven</button><button type="button" class="sec" data-mark="none">Quitar marcas</button><button id="go" data-zero="Marca a qui\xE9n enviarlo" data-one="Enviar a 1 persona" data-many="Enviar a {n} personas">Enviar</button><a href="${TPL2}">Volver</a>`
    )}
    <div class="card scroll"><table class="rows" id="to"><tr><th class="pick"></th><th>Persona</th><th>Origen</th><th>Emails</th></tr>
    ${rows.map((s) => `<tr${row(`o:${s.source}`, s.got ? "ya" : "falta", s.opened ? "abre" : s.sent ? "noabre" : "nuevo")}><td class="pick"><input type="checkbox" name="ids" value="${s.id}" id="p${s.id}"></td><td><label for="p${s.id}" style="margin:0;color:inherit">${esc4(s.email)} <span class="mut">${esc4(s.first_name || "")}</span></label></td><td class="mut">${esc4(s.source)}</td>
      <td class="mut">${s.sent ? `Recibidos: ${num4(s.sent)} \xB7 Abiertos: ${num4(s.opened)}` : "ninguno todav\xEDa"}${s.got ? `<div>Este ya lo recibi\xF3: ${fmtDate2(s.got)}</div>` : ""}</td></tr>`).join("") || '<tr><td colspan="4" class="mut">Nadie recibe emails todav\xEDa. Act\xEDvalo en Suscriptores.</td></tr>'}</table></div></form>
    <p class="mut">Solo salen las personas que tienes activadas en <a href="/admin/subscribers">Suscriptores</a>.</p>`;
  }
  __name(pageSendTo, "pageSendTo");
  const DELIVERIES = `SELECT d.id, d.campaign_id, d.subscriber_id, d.status, d.attempted_at, d.error, d.bounce, d.tracked, (d.sent_html IS NOT NULL) AS kept,
      count(e.id) FILTER (WHERE e.type = 'open')::int opens, count(e.id) FILTER (WHERE e.type = 'click')::int clicks,
      min(e.at) FILTER (WHERE e.type IN ('open','click')) first_at, coalesce(bool_or(e.type = 'unsub'), false) unsub
    FROM email_deliveries d LEFT JOIN email_events e ON e.delivery_id = d.id WHERE d.status IN ('sent','failed') GROUP BY d.id`;
  const SUMS = `count(*) FILTER (WHERE x.status = 'sent')::int sent, count(*) FILTER (WHERE x.tracked AND x.status = 'sent')::int measured, count(*) FILTER (WHERE x.first_at IS NOT NULL)::int opened, count(*) FILTER (WHERE x.clicks > 0)::int clicked,
      count(*) FILTER (WHERE x.unsub)::int unsub, count(*) FILTER (WHERE x.status = 'failed')::int failed, count(*) FILTER (WHERE x.bounce = 'spam')::int spam`;
  const why = /* @__PURE__ */ __name((r) => r.status !== "failed" ? "" : BOUNCES[r.bounce] || "No se pudo enviar", "why");
  const personUrl = /* @__PURE__ */ __name((id) => `${BACK2}/stats?persona=${id}`, "personUrl");
  const NOTE = '<p class="mut">Aperturas y clics se miden a todos menos a quien pidi\xF3 que no, y los porcentajes se calculan sobre los emails medidos. Las aperturas son aproximadas: algunos correos cargan las im\xE1genes solos y otros las bloquean. Los clics son m\xE1s fiables.</p><p class="mut">Ning\xFAn servicio de correo dice si alguien borr\xF3 un email o lo marc\xF3 como spam. Aqu\xED s\xED ves los que rechaz\xF3 el servidor del destinatario.</p>';
  const signupCounts = /* @__PURE__ */ __name((pool2, days) => pool2.query(
    `SELECT place, hook, ${["view", "open", "fill", "sent", "confirm", "close", "total"].map((k) => `coalesce(sum(n) FILTER (WHERE step = '${k}'), 0)::int "${k}"`).join(", ")}
     FROM newsletter_stats WHERE $1 = 0 OR day > (now() AT TIME ZONE 'Europe/Madrid')::date - $1::int GROUP BY place, hook`,
    [days]
  ), "signupCounts");
  function signupCards(rows, days) {
    const STEPS3 = ["view", "open", "fill", "sent", "confirm", "close", "total"];
    const sum = /* @__PURE__ */ __name((place2) => rows.filter((r) => r.place === place2).reduce((t, r) => {
      for (const k of STEPS3) t[k] += r[k];
      return t;
    }, Object.fromEntries(STEPS3.map((k) => [k, 0]))), "sum");
    const cell = /* @__PURE__ */ __name((r, k) => `<td>${num4(r[k])} <span class="mut">${rate(r[k], r.view)}</span></td>`, "cell");
    const total = rows.reduce((t, r) => t + r.total, 0);
    const hooks = rows.filter((r) => r.hook).sort((a, b) => b.confirm - a.confirm || b.total - a.total || b.open / (b.view || 1) - a.open / (a.view || 1) || b.view - a.view);
    return `<div class="card scroll" id="captacion"><h2>C\xF3mo se apunta la gente en la web</h2>
  <p>${[[0, "Todo"], [7, "7 d\xEDas"], [30, "30 d\xEDas"], [90, "90 d\xEDas"]].map(([d, l]) => d === days ? `<b>${l}</b>` : `<a href="${BACK2}/stats?dias=${d}#captacion">${l}</a>`).join(" \xB7 ")}</p>
  <table><tr><th>D\xF3nde</th><th>La ven</th><th>La abren</th><th>Empiezan a escribir</th><th>Env\xEDan el formulario</th><th>Confirman</th><th>La cierran</th></tr>
  ${[["linea", "L\xEDnea del buscador"], ["ventana", "Ventana"], ["campana", "Campa\xF1as"], ["enlace", "Enlace de la gu\xEDa (YouTube)"]].map(([k, l]) => {
      const r = sum(k);
      return `<tr><td>${l}</td><td>${num4(r.view)}</td>${["open", "fill", "sent", "confirm", "close"].map((s) => cell(r, s)).join("")}</tr>`;
    }).join("")}</table>
  <p>Altas confirmadas en total: <b>${num4(total)}</b></p>
  <p class="mut">La tabla solo cuenta a quien acept\xF3 las cookies, sin guardar qui\xE9n es. El total incluye a todos. Quien pulsa el enlace de la gu\xEDa se ve entero en <a href="${BACK2}/guide">Enlace de la gu\xEDa</a>.</p></div>
  <div class="card scroll"><h2>Por frase</h2><p class="mut">Con pocas visitas, el porcentaje enga\xF1a: compara frases cuando cada una se haya visto al menos 100 veces.</p>
  ${listBar("hooks", "Buscar frase", [["Vistas", "Todas", { muchas: "Vistas 100 veces o m\xE1s", pocas: "Vistas menos de 100" }], ["Altas", "Con y sin altas", { si: "Con altas", no: "Sin altas" }]])}<table id="hooks"><tr><th>Frase</th><th>La ven</th><th>La abren</th><th>Env\xEDan</th><th>Confirman</th><th>Altas en total</th></tr>
  ${hooks.map((r) => `<tr${row(r.view >= 100 ? "muchas" : "pocas", r.total ? "si" : "no")}><td>${esc4(r.hook)}</td><td>${num4(r.view)}</td>${["open", "sent", "confirm"].map((s) => cell(r, s)).join("")}<td>${num4(r.total)}</td></tr>`).join("") || '<tr><td colspan="6" class="mut">Todav\xEDa no hay datos.</td></tr>'}</table></div>`;
  }
  __name(signupCards, "signupCards");
  const guideCard = /* @__PURE__ */ __name((g) => `<div class="card scroll" id="guia"><h2>La gu\xEDa</h2><table data-nosort><tr><th>Paso</th><th>Personas</th></tr>
  ${[["Les lleg\xF3 la gu\xEDa", g.sent, g.sent], ["Abrieron ese email", g.opened, g.sent], ["La descargaron", g.got, g.sent], ["Recibieron la invitaci\xF3n al Taller", g.invited, g.sent], ["Abrieron la invitaci\xF3n", g.invite_opened, g.invited], ["Fueron a ver los niveles", g.levels, g.invited]].map(([l, n, of], i) => `<tr><td>${l}</td><td>${num4(n)}${i ? ` <span class="mut">${pct(n, of)}</span>` : ""}</td></tr>`).join("")}</table>
  <p>Descargas en total: <b>${num4(g.downloads)}</b> <span class="mut">Incluye a quien la descarga varias veces, a quien la abre desde un email reenviado y a los filtros de correo que visitan los enlaces.</span></p></div>`, "guideCard");
  async function pageStats2(pool2, ctx) {
    if (ctx.query.id) return campaignStats(pool2, ctx);
    if (ctx.query.persona) return personStats(pool2, ctx);
    const days = [7, 30, 90].includes(Number(ctx.query.dias)) ? Number(ctx.query.dias) : 0;
    const [{ rows: [t] }, { rows: byMail }, { rows: people }, { rows: links }, { rows: hours }, { rows: reasons }, { rows: comments }, { rows: bounces }, { rows: signup }, box2, g] = await Promise.all([
      pool2.query(`SELECT ${SUMS} FROM (${DELIVERIES}) x`),
      pool2.query(`SELECT c.id, c.subject, c.kind, c.started_at, ${SUMS} FROM (${DELIVERIES}) x JOIN email_campaigns c ON c.id = x.campaign_id GROUP BY c.id ORDER BY c.started_at DESC LIMIT 1000`),
      pool2.query(`SELECT s.id, s.email, s.first_name, s.status, max(x.first_at) last_at, ${SUMS} FROM (${DELIVERIES}) x JOIN subscribers s ON s.id = x.subscriber_id GROUP BY s.id ORDER BY clicked DESC, opened DESC, s.id LIMIT 3000`),
      pool2.query(`SELECT url, count(*)::int n, count(DISTINCT delivery_id)::int people FROM email_events WHERE type = 'click' GROUP BY url ORDER BY n DESC LIMIT 20`),
      pool2.query(`SELECT extract(hour FROM first_at AT TIME ZONE 'Europe/Madrid')::int h, count(*)::int n FROM (${DELIVERIES}) x WHERE first_at IS NOT NULL GROUP BY 1 ORDER BY n DESC, h LIMIT 5`),
      pool2.query("SELECT reason, count(*)::int n FROM newsletter_bajas GROUP BY reason ORDER BY reason IS NULL, n DESC"),
      pool2.query("SELECT b.reason, b.comment, b.at, s.email FROM newsletter_bajas b JOIN subscribers s ON s.id = b.subscriber_id WHERE b.comment IS NOT NULL ORDER BY b.at DESC LIMIT 100"),
      pool2.query(`SELECT x.status, x.bounce, count(*)::int n FROM (${DELIVERIES}) x WHERE x.status = 'failed' GROUP BY 1, 2 ORDER BY n DESC`),
      signupCounts(pool2, days),
      bounceState(pool2),
      guideStats(pool2, guideLink())
    ]);
    return `${top(`${BACK2}/stats`, "Aperturas, clics y bajas de los emails, y c\xF3mo se apunta la gente en la web.")}${flashBox2(ctx.query)}
  <div class="grid">${[["Enviados", num4(t.sent)], ["Medidos", num4(t.measured)], ["Abiertos", `${num4(t.opened)} \xB7 ${pct(t.opened, t.measured)}`], ["Con clic", `${num4(t.clicked)} \xB7 ${pct(t.clicked, t.measured)}`], ["Bajas", num4(t.unsub)], ["No llegaron", num4(t.failed)], ["Por spam", num4(t.spam)]].map(([l, v]) => `<div class="card"><div class="mut">${l}</div><div class="big">${v}</div></div>`).join("")}</div>${NOTE}
  ${signupCards(signup, days)}
  ${guideCard(g)}
  <div class="card scroll"><h2>Por email</h2>${listBar("bymail", "Buscar por asunto", [["Tipo", "Todos los tipos", { manual: "Manuales", cola: "Autom\xE1ticos", video: "V\xEDdeo nuevo", guia: "Gu\xEDa" }], ["Resultado", "Todos", { abierto: "Con aperturas", cero: "Sin aperturas", clic: "Con clics", baja: "Con bajas", fallo: "Con fallos" }]])}<table id="bymail"><tr><th>Email</th><th>Enviados</th><th>Abiertos</th><th>Clic</th><th>Bajas</th><th>No llegaron</th></tr>
  ${byMail.map((r) => `<tr${row(r.kind.replace(/\d$/, ""), r.opened ? "abierto" : "cero", r.clicked && "clic", r.unsub && "baja", r.failed && "fallo")}><td><a href="/admin/emails/stats?id=${r.id}">${esc4(r.subject)}</a><div class="mut">${ORIGIN2[r.kind] || "manual"} \xB7 ${fmtDate2(r.started_at)}</div></td><td>${num4(r.sent)}</td><td>${num4(r.opened)} <span class="mut">${pct(r.opened, r.measured)}</span></td><td>${num4(r.clicked)} <span class="mut">${pct(r.clicked, r.measured)}</span></td><td>${num4(r.unsub)}</td><td>${num4(r.failed)}${r.spam ? `<div class="mut">${num4(r.spam)} por spam</div>` : ""}</td></tr>`).join("") || '<tr><td colspan="6" class="mut">Todav\xEDa no se ha enviado ninguno.</td></tr>'}</table></div>
  <div class="card scroll"><h2>Por persona</h2><p><a style="color:var(--acc)" href="/admin/emails/export">Descargar todos los datos (CSV)</a></p>${listBar("people", "Buscar por email o nombre", [["Resultado", "Todas", { abierto: "Abren", cero: "No abren", clic: "Pulsan enlaces", fallo: "No les llega", baja: "Se dieron de baja" }]])}<table id="people"><tr><th>Persona</th><th>Enviados</th><th>Abiertos</th><th>Con clic</th><th>No llegaron</th><th>\xDAltima vez</th></tr>
  ${people.map((r) => `<tr${row(r.opened ? "abierto" : "cero", r.clicked && "clic", r.failed && "fallo", r.status === "unsubscribed" && "baja")}><td><a href="${personUrl(r.id)}">${esc4(r.email)}</a><div class="mut">${esc4(r.first_name || "")}${r.status === "active" ? "" : ` ${r.status === "unsubscribed" ? "baja" : "no llega"}`}</div></td><td>${num4(r.sent)}</td><td>${r.opened ? num4(r.opened) : `<span class="mut">${r.measured ? "ninguno" : "sin medir"}</span>`}</td><td>${r.measured ? num4(r.clicked) : "\u2014"}</td><td>${num4(r.failed)}</td><td>${r.last_at ? fmtDate2(r.last_at) : "\u2014"}</td></tr>`).join("") || '<tr><td colspan="6" class="mut">Sin datos.</td></tr>'}</table></div>
  <div class="card scroll"><h2>Por qu\xE9 no llegaron</h2><table><tr><th>Motivo</th><th>Emails</th></tr>${bounces.map((r) => `<tr><td>${esc4(why(r))}</td><td>${num4(r.n)}</td></tr>`).join("") || '<tr><td colspan="2" class="mut">Ninguno ha fallado.</td></tr>'}</table>
  <p class="mut">Los avisos de rebote se leen solos en el buz\xF3n durante los 7 d\xEDas siguientes a cada env\xEDo. ${box2.error ? `<span class="bad">La \xFAltima lectura fall\xF3: ${esc4(box2.error)}</span>` : box2.at ? `\xDAltima lectura: ${fmtDate2(box2.at)}.` : "Todav\xEDa no se ha le\xEDdo."}${box2.unknown ? ` Avisos que no se han podido interpretar: ${num4(box2.unknown)}.` : ""}</p>
  <form method="post" action="/admin/emails/bounces">${field(ctx)}<button class="sec">Leer ahora</button></form></div>
  <div class="card scroll"><h2>Motivos de baja</h2><table><tr><th>Motivo</th><th>Personas</th></tr>${reasons.map((r) => `<tr><td>${esc4(UNSUB_REASONS[r.reason] || "Sin motivo")}</td><td>${num4(r.n)}</td></tr>`).join("") || '<tr><td colspan="2" class="mut">Nadie se ha dado de baja.</td></tr>'}</table>
  ${comments.length ? `<table><tr><th>Comentario</th><th>Persona</th></tr>${comments.map((r) => `<tr><td>${esc4(r.comment)}<div class="mut">${esc4(UNSUB_REASONS[r.reason] || "Sin motivo")}</div></td><td>${esc4(r.email)}<div class="mut">${fmtDate2(r.at)}</div></td></tr>`).join("")}</table>` : ""}</div>
  <div class="card scroll"><h2>Enlaces m\xE1s pulsados</h2><table><tr><th>Enlace</th><th>Clics</th><th>Personas</th></tr>${links.map((r) => `<tr><td style="word-break:break-all">${esc4(r.url)}</td><td>${num4(r.n)}</td><td>${num4(r.people)}</td></tr>`).join("") || '<tr><td colspan="3" class="mut">Sin clics.</td></tr>'}</table>
  ${hours.length ? `<p>Horas en las que m\xE1s se abren: ${hours.map((h) => `${h.h}:00 (${num4(h.n)})`).join(", ")}.</p>` : ""}</div>`;
  }
  __name(pageStats2, "pageStats");
  const opened2 = /* @__PURE__ */ __name((r) => r.first_at ? `<span class="ok">s\xED</span> <span class="mut">${fmtDate2(r.first_at)}${r.opens > 1 ? `, ${num4(r.opens)} veces` : ""}</span>` : r.status === "failed" ? "\u2014" : r.tracked ? "no" : '<span class="mut">sin medir</span>', "opened");
  const outcome = /* @__PURE__ */ __name((r) => r.status === "failed" ? `<span class="bad">no lleg\xF3</span><div>${esc4(why(r))}</div><div class="mut">${esc4(r.error || "")}</div>` : r.unsub ? "se dio de baja" : "enviado", "outcome");
  async function personStats(pool2, ctx) {
    const { rows: [s] } = await pool2.query("SELECT * FROM subscribers WHERE id = $1", [parseInt(ctx.query.persona, 10) || 0]);
    if (!s) return `${top(`${BACK2}/stats`)}<p>Esa persona no existe.</p>`;
    const [{ rows }, { rows: links }, { rows: outs }] = await Promise.all([
      pool2.query(`SELECT x.*, c.subject FROM (${DELIVERIES}) x JOIN email_campaigns c ON c.id = x.campaign_id WHERE x.subscriber_id = $1 ORDER BY x.attempted_at DESC LIMIT 500`, [s.id]),
      pool2.query(`SELECT e.delivery_id, e.url, count(*)::int n, min(e.at) first_at FROM email_events e JOIN email_deliveries d ON d.id = e.delivery_id WHERE d.subscriber_id = $1 AND e.type = 'click' GROUP BY 1, 2 ORDER BY first_at`, [s.id]),
      pool2.query("SELECT reason, comment, at, reactivated_at FROM newsletter_bajas WHERE subscriber_id = $1 ORDER BY at DESC", [s.id])
    ]);
    const n = /* @__PURE__ */ __name((f) => rows.filter(f).length, "n"), sent = n((r) => r.status === "sent"), measured = n((r) => r.tracked && r.status === "sent");
    const state = s.status === "unsubscribed" ? "de baja" : s.status === "bounced" ? "no le llegan, ya no se le env\xEDa" : s.status === "invalid" ? "direcci\xF3n mal escrita" : !s.consent_marketing ? "no recibe emails (sin activar)" : s.receives ? "recibe emails" : "no recibe emails (desactivado en el panel)";
    return `${sheet(esc4(s.email), ["/admin/subscribers", "Suscriptores"])}${flashBox2(ctx.query)}
  <p>${s.first_name ? `${esc4(s.first_name)} \xB7 ` : ""}${state}${s.consent_at ? ` \xB7 alta ${fmtDate2(s.consent_at)}` : ""} \xB7 ${s.tracking_ok ? "se mide si abre y pulsa" : "no se mide"}${s.tracking_note && (s.tracking_ok || /^Retirado/.test(s.tracking_note)) ? ` <span class="mut">(${esc4(s.tracking_note)}${s.tracking_at ? `, ${fmtDate2(s.tracking_at)}` : ""})</span>` : ""}</p>
  <p>${num4(sent)} enviados \xB7 ${num4(n((r) => r.first_at))} abiertos (${pct(n((r) => r.first_at), measured)}) \xB7 ${num4(n((r) => r.clicks))} con clic (${pct(n((r) => r.clicks), measured)}) \xB7 ${num4(n((r) => r.status === "failed"))} no llegaron</p><p><a href="${BACK2}/web?persona=${s.id}">Ver lo que ha hecho en la web</a></p>${s.status === "unsubscribed" ? `<form method="post" action="/admin/subscribers/status" style="margin:0 0 16px">${field(ctx, s.id)}<button name="status" value="active">Volver a dar de alta</button></form>` : ""}${NOTE}
  <div class="card scroll"><table><tr><th>Email</th><th>\xBFLo abri\xF3?</th><th>Qu\xE9 puls\xF3</th><th>Resultado</th></tr>${rows.map((r) => `<tr><td><a href="${BACK2}/stats?id=${r.campaign_id}">${esc4(r.subject)}</a><div class="mut">${fmtDate2(r.attempted_at)} \xB7 ${seeSent(r, r.subject, "ver el email")}</div></td>
    <td>${opened2(r)}</td><td style="word-break:break-all">${links.filter((l) => l.delivery_id === r.id).map((l) => `${esc4(l.url)}<div class="mut">${fmtDate2(l.first_at)}${l.n > 1 ? `, ${num4(l.n)} veces` : ""}</div>`).join("") || "\u2014"}</td><td>${outcome(r)}</td></tr>`).join("") || '<tr><td colspan="4" class="mut">Todav\xEDa no se le ha enviado ninguno.</td></tr>'}</table></div>
  ${outs.length ? `<div class="card scroll"><h2>Bajas</h2><table><tr><th>Cu\xE1ndo</th><th>Motivo</th></tr>${outs.map((b) => `<tr><td>${fmtDate2(b.at)}</td><td>${esc4(UNSUB_REASONS[b.reason] || "Sin motivo")}${b.comment ? `<div class="mut">${esc4(b.comment)}</div>` : ""}${b.reactivated_at ? `<div class="mut">Reactivado por el administrador el ${fmtDate2(b.reactivated_at)}</div>` : ""}</td></tr>`).join("")}</table></div>` : ""}
  <div class="card" id="editar"><h2>Editar datos</h2><form method="post" action="/admin/subscribers/edit">${field(ctx, s.id)}
    <div class="row"><div><label for="xe">Email</label><input id="xe" name="email" type="email" required maxlength="200" value="${esc4(s.email)}"></div><div><label for="xn">Nombre</label><input id="xn" name="first_name" maxlength="80" value="${esc4(s.first_name || "")}"></div>
    <div><label for="xl">Apellidos</label><input id="xl" name="last_name" maxlength="120" value="${esc4(s.last_name || "")}"></div><div><label for="xc">Pa\xEDs</label><input id="xc" name="country" maxlength="60" value="${esc4(s.country || "")}"></div></div>
    <p><button>Guardar</button></p></form><p class="mut">Editar no activa a nadie ni cambia su permiso o su historial.</p></div>
  ${s.status === "active" ? `<details><summary class="mut" style="cursor:pointer">Dar de baja a esta persona\u2026</summary><p class="mut">Dejar\xE1 de recibir emails. Podr\xE1s volver a darla de alta aqu\xED mismo. Para una pausa, desact\xEDvala en <a href="/admin/subscribers">Suscriptores</a>.</p><form method="post" action="/admin/subscribers/status">${field(ctx, s.id)}<input type="hidden" name="status" value="unsubscribed"><button class="danger">Dar de baja</button></form></details>` : ""}`;
  }
  __name(personStats, "personStats");
  async function campaignStats(pool2, ctx) {
    const c = await getCampaign(pool2, ctx.query.id);
    if (!c) return `${top(`${BACK2}/stats`)}<p>Ese email no existe.</p>`;
    const { rows } = await pool2.query(`SELECT x.*, s.email, s.first_name FROM (${DELIVERIES}) x JOIN subscribers s ON s.id = x.subscriber_id WHERE x.campaign_id = $1 ORDER BY (x.clicks > 0) DESC, (x.first_at IS NOT NULL) DESC, x.first_at, s.email LIMIT 2000`, [c.id]);
    const n = /* @__PURE__ */ __name((f) => rows.filter(f).length, "n"), sent = n((r) => r.status === "sent"), measured = n((r) => r.tracked && r.status === "sent");
    return `${sheet(esc4(c.subject), [`${BACK2}/stats`, "Estad\xEDsticas de emails"])}
  <p>${num4(sent)} enviados \xB7 ${num4(measured)} medidos \xB7 ${num4(n((r) => r.first_at))} abiertos (${pct(n((r) => r.first_at), measured)}) \xB7 ${num4(n((r) => r.clicks))} con clic (${pct(n((r) => r.clicks), measured)}) \xB7 ${num4(n((r) => r.unsub))} bajas \xB7 ${num4(n((r) => r.status === "failed"))} no llegaron (${num4(n((r) => r.bounce === "spam"))} por spam)</p>${NOTE}
  <div class="card scroll">${listBar("who", "Buscar por email o nombre", [["Resultado", "Todas", { abierto: "Lo abrieron", cero: "No lo abrieron", clic: "Pulsaron un enlace", fallo: "No les lleg\xF3", baja: "Se dieron de baja" }]])}<table class="rows" id="who"><tr><th>Persona</th><th>\xBFLo abri\xF3?</th><th>Clics</th><th>Resultado</th><th></th></tr>${rows.map((r) => `<tr${row(r.status === "failed" ? "fallo" : r.first_at ? "abierto" : "cero", r.clicks && "clic", r.unsub && "baja")} data-find="${esc4(`${r.email} ${r.first_name || ""}`)}"><td><a href="${personUrl(r.subscriber_id)}">${esc4(r.email)}</a><div class="mut">${esc4(r.first_name || "")}</div></td>
    <td data-l="\xBFLo abri\xF3?">${opened2(r)}</td><td data-l="Clics">${r.tracked && r.status === "sent" ? num4(r.clicks) : "\u2014"}</td><td data-l="Resultado">${outcome(r)}</td><td><div class="acts">${seeSent(r, r.email)}</div></td></tr>`).join("") || '<tr><td colspan="5" class="mut">Sin env\xEDos.</td></tr>'}</table></div>`;
  }
  __name(campaignStats, "campaignStats");
  async function exportStats(pool2, ctx, res) {
    const { rows } = await pool2.query(`SELECT c.id email_id, c.subject, c.kind, s.email, s.first_name, x.status, x.bounce, x.error, x.attempted_at, x.tracked, x.first_at, x.opens, x.clicks, x.unsub FROM (${DELIVERIES}) x JOIN email_campaigns c ON c.id = x.campaign_id JOIN subscribers s ON s.id = x.subscriber_id ORDER BY x.id`);
    const cell = /* @__PURE__ */ __name((v) => {
      let t = v instanceof Date ? v.toISOString() : String(v ?? "");
      if (/^[=+\-@\t\r]/.test(t)) t = "'" + t;
      return `"${t.replace(/"/g, '""')}"`;
    }, "cell");
    const cols = ["email_id", "subject", "kind", "email", "first_name", "status", "bounce", "error", "attempted_at", "tracked", "first_at", "opens", "clicks", "unsub"];
    await audit2(pool2, ctx.session, "email_stats_exported", { rows: rows.length }, ctx.ip);
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="emails.csv"');
    return res.status(200).send("\uFEFF" + [cols.join(","), ...rows.map((r) => cols.map((k) => cell(r[k])).join(","))].join("\n"));
  }
  __name(exportStats, "exportStats");
  async function exportGuide(pool2, ctx, res) {
    const { n, csv } = await guideCsv(pool2);
    await audit2(pool2, ctx.session, "guide_visits_exported", { rows: n }, ctx.ip);
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="enlace-guia.csv"');
    return res.status(200).send(csv);
  }
  __name(exportGuide, "exportGuide");
  const getTemplate = /* @__PURE__ */ __name(async (pool2, id) => (await pool2.query("SELECT * FROM email_templates WHERE id = $1", [parseInt(id, 10) || 0])).rows[0], "getTemplate");
  async function fillTemplate(pool2, t) {
    let id = t.youtube_id;
    const isVideo2 = t.kind.startsWith("video");
    if (isVideo2) id = (await pool2.query(`SELECT youtube_id FROM videos WHERE NOT hidden AND yt_public AND NOT is_short AND NOT is_scheduled ORDER BY published_at DESC NULLS LAST LIMIT 1`)).rows[0]?.youtube_id;
    const video = await campaignVideo(pool2, id);
    const fill = /* @__PURE__ */ __name((s) => isVideo2 && video ? fillVideo(s, videoFields(video)) : t.yearly ? fillYear(s, nextYearly(t.yearly, madrid().day)) : s, "fill");
    return { video, mail: { subject: oneLine(fill(t.subject), 150), preheader: fill(t.preheader), body: fill(t.body), image: t.image, youtube_id: id || null, template_id: t.id } };
  }
  __name(fillTemplate, "fillTemplate");
  async function renderTemplate(pool2, t) {
    const { mail, video } = await fillTemplate(pool2, t);
    return campaignEmail(mail, video, unsubUrl(TEST_ID), { name: "Alfonso", delivery: TEST_ID, members: (await getConfig(pool2)).members });
  }
  __name(renderTemplate, "renderTemplate");
  const result = /* @__PURE__ */ __name((r, total) => r.skipped ? ["e", "El correo no est\xE1 configurado."] : r.queued !== void 0 ? ["m", total === 1 ? "Enviando. Sale ahora mismo." : `En marcha: ${num4(total)} personas, de uno en uno. Tardar\xE1 ${eta(total)}.`] : r.stopped === "error" ? ["e", `Enviados ${r.sent}. El servidor de correo ha dado un error; el resto queda en cola y se reintentar\xE1 solo.`] : ["m", `Enviados ${r.sent}${r.failed ? `, ${r.failed} fallidos` : ""}.${r.stopped ? " El resto queda en cola y saldr\xE1 solo." : ""}`], "result");
  const backTo = /* @__PURE__ */ __name((b) => tplUrl(readFilter(b), { pg: Math.max(1, parseInt(b.pg, 10) || 1) }), "backTo");
  const actions = {
    async "emails/bounces"(pool2) {
      const to = `${BACK2}/stats`;
      try {
        const r = await collectBounces(pool2, { force: true });
        return r.skipped ? [to, "e", "El correo no est\xE1 configurado."] : [to, "m", `Buz\xF3n le\xEDdo: ${r.bounced} emails que no llegaron.`];
      } catch (err) {
        console.error("newsletter bounces error:", err);
        return [to, "e", "No se ha podido leer el buz\xF3n."];
      }
    },
    async "emails/template-save"(pool2, ctx) {
      const b = ctx.body, back = backTo(b), subject = oneLine(b.subject, 150), body2 = String(b.body || "").trim().slice(0, 2e4);
      if (!subject || !body2) return [back, "e", "Falta el asunto o el mensaje."];
      await pool2.query("UPDATE email_templates SET subject = $2, preheader = $3, body = $4, updated_at = now() WHERE id = $1", [parseInt(b.id, 10) || 0, subject, oneLine(b.preheader, 150), body2]);
      await audit2(pool2, ctx.session, "email_template_saved", { id: b.id }, ctx.ip);
      return [back, "m", "Plantilla guardada."];
    },
    async "emails/template-approve"(pool2, ctx) {
      const on = ctx.body.on === "1";
      await pool2.query("UPDATE email_templates SET approved = $2, updated_at = now() WHERE id = $1 AND NOT discarded", [parseInt(ctx.body.id, 10) || 0, on]);
      await audit2(pool2, ctx.session, "email_template_approved", { id: ctx.body.id, on }, ctx.ip);
      return [backTo(ctx.body), "m", on ? "Plantilla aprobada." : "Aprobaci\xF3n quitada."];
    },
    async "emails/template-requeue"(pool2, ctx) {
      const { rowCount } = await pool2.query(`UPDATE email_templates t SET requeued_at = now(), updated_at = now() WHERE t.id = $1 AND t.kind = 'cola' AND t.yearly IS NULL AND NOT t.discarded AND EXISTS (SELECT 1 FROM email_campaigns c WHERE c.template_id = t.id AND c.kind = 'cola')`, [parseInt(ctx.body.id, 10) || 0]);
      if (rowCount) await audit2(pool2, ctx.session, "email_template_requeued", { id: ctx.body.id }, ctx.ip);
      return [backTo(ctx.body), rowCount ? "m" : "e", rowCount ? "Vuelve a estar en la cola, al final." : "Esa plantilla todav\xEDa no se ha enviado."];
    },
    /** Envía una plantilla, aprobada o no, solo a las personas marcadas. */
    async "emails/send-to"(pool2, ctx) {
      const t = await getTemplate(pool2, ctx.body.id);
      if (!t) return [TPL2, "e", "Esa plantilla no existe."];
      const to = `${TPL2}?enviar=${t.id}`, ids = [].concat(ctx.body.ids || []).map((v) => parseInt(v, 10)).filter((v) => v > 0);
      if (!mailConfigured()) return [to, "e", "El correo no est\xE1 configurado."];
      if (!ids.length) return [to, "e", "Marca al menos una persona."];
      const { mail, video } = await fillTemplate(pool2, t);
      if (mail.youtube_id && !video) return [to, "e", "El v\xEDdeo de esta plantilla ya no es p\xFAblico."];
      const total = await startSelected(pool2, mail, ids);
      if (!total) return [to, "e", "Ninguna de esas personas puede recibir emails, o ya lo tienen pendiente de salir."];
      await audit2(pool2, ctx.session, "email_sent", { template: t.id, total }, ctx.ip);
      return [BACK2, ...result(await dispatch(pool2, 35e3), total)];
    },
    async "emails/template-test"(pool2, ctx) {
      const t = await getTemplate(pool2, ctx.body.id);
      if (!t) return [TPL2, "e", "Esa plantilla no existe."];
      try {
        const mail = await renderTemplate(pool2, t);
        await sendMail({ to: ctx.session.email, ...mail, subject: `[Prueba] ${mail.subject}` });
      } catch (err) {
        return [backTo(ctx.body), "e", `No se pudo enviar la prueba: ${err.message}`];
      }
      return [backTo(ctx.body), "m", `Prueba enviada a ${ctx.session.email}.`];
    },
    /** Aprobar, desaprobar, descartar o recuperar varias a la vez: las marcadas o todas las del filtro. */
    async "emails/template-bulk"(pool2, ctx) {
      const b = ctx.body, f = readFilter(b), back = backTo(b), all = b.scope === "all";
      const SET = { on: "approved = true", off: "approved = false", out: "approved = false, discarded = true", back: "discarded = false" }[b.act];
      const ids = [].concat(b.ids || []).map((v) => parseInt(v, 10)).filter((v) => v > 0);
      if (!SET) return [back, "e", "Elige qu\xE9 hacer."];
      if (!all && !ids.length) return [back, "e", "Marca al menos una plantilla."];
      if (all) {
        const { rows: [{ n }] } = await pool2.query(`SELECT count(*)::int n FROM email_templates t WHERE ${f.where}`, f.params);
        if (n !== Number(b.expect)) return [back, "e", "La lista ha cambiado desde que la abriste. Rev\xEDsala y vuelve a pulsar."];
      }
      const { rowCount } = await pool2.query(`UPDATE email_templates t SET ${SET}, updated_at = now() WHERE ${all ? f.where : `t.id = ANY($1::bigint[])${b.act === "on" ? " AND NOT t.discarded" : ""}`}`, all ? f.params : [ids]);
      await audit2(pool2, ctx.session, "email_templates_bulk", { act: b.act, n: rowCount, ...all ? { q: f.q, st: f.st, topic: f.topic } : { ids: ids.slice(0, 100) } }, ctx.ip);
      const one = rowCount === 1, word = { on: "aprobada", off: "sin aprobar", out: "descartada", back: "recuperada" }[b.act];
      return [back, "m", `${rowCount} plantilla${one ? "" : "s"} ${word}${one || b.act === "off" ? "" : "s"}.`];
    },
    async "emails/import"(pool2, ctx) {
      if (ctx.body.ok !== "on") return [BACK2, "e", "Marca la casilla para importar."];
      const { contacts, bad: bad2 } = parseContacts(ctx.body.rows, { cleanEmail, firstName });
      if (!contacts.length) return [BACK2, "e", "No he encontrado ning\xFAn email en lo que has pegado."];
      const note = `Importado desde el panel. ${oneLine(ctx.body.note, 200)}`, interests = ctx.body.curso === "on" ? ["curso"] : [];
      let done = 0;
      for (const c of contacts) {
        const r = await pool2.query(
          `INSERT INTO subscribers (email, first_name, country, interests, source, status, consent_marketing, consent_note, consent_at, tracking_ok, tracking_note)
           SELECT $1::text,$2,$3,$4::text[],'importado','active',true,$5,now(),true,$6 WHERE NOT ${REJECTED("$1::text")}
           ON CONFLICT (lower(email)) DO UPDATE SET consent_marketing = true, first_name = coalesce(subscribers.first_name, EXCLUDED.first_name), country = coalesce(subscribers.country, EXCLUDED.country),
             interests = ARRAY(SELECT DISTINCT unnest(subscribers.interests || EXCLUDED.interests)),
             consent_note = CASE WHEN subscribers.consent_marketing THEN subscribers.consent_note ELSE EXCLUDED.consent_note END,
             consent_at = CASE WHEN subscribers.consent_marketing THEN subscribers.consent_at ELSE EXCLUDED.consent_at END,
             tracking_ok = subscribers.tracking_ok OR (subscribers.tracking_at IS NULL AND subscribers.tracking_note IS NULL),
             tracking_note = CASE WHEN subscribers.tracking_at IS NULL THEN coalesce(subscribers.tracking_note, EXCLUDED.tracking_note) ELSE subscribers.tracking_note END
           WHERE subscribers.status = 'active' AND subscribers.unsubscribed_at IS NULL AND (subscribers.consent_marketing OR NOT EXISTS (SELECT 1 FROM newsletter_bajas b WHERE b.subscriber_id = subscribers.id))`,
          [c.email, c.name, c.country, interests, note, interests.length ? COURSE_TRACKING : ADMIN_TRACKING]
        );
        done += r.rowCount;
      }
      await audit2(pool2, ctx.session, "subscribers_imported", { done, skipped: contacts.length - done, bad: bad2.length }, ctx.ip);
      return [BACK2, "m", `${done} contactos listos.${contacts.length > done ? ` ${contacts.length - done} se hab\xEDan dado de baja o su direcci\xF3n falla, y se respetan.` : ""}${bad2.length ? ` Emails mal escritos, sin importar: ${bad2.slice(0, 5).join(", ")}` : ""}`];
    },
    async "emails/save"(pool2, ctx) {
      const b = ctx.body, id = parseInt(b.id, 10) || 0;
      const subject = oneLine(b.subject, 150), body2 = String(b.body || "").trim().slice(0, 2e4);
      if (!subject || !body2) return [BACK2, "e", "Falta el asunto o el mensaje."];
      const vals = [subject, oneLine(b.preheader, 150), body2, cleanVideo(b.youtube_id), b.audience in AUDIENCES ? b.audience : "all", cleanImage(b.image)];
      const { rows: [saved] } = id ? await pool2.query(`UPDATE email_campaigns SET subject=$1, preheader=$2, body=$3, youtube_id=$4, audience=$5, image=$6, updated_at=now() WHERE id=$7 AND status='draft' RETURNING id`, [...vals, id]) : await pool2.query(`INSERT INTO email_campaigns (subject, preheader, body, youtube_id, audience, image) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`, vals);
      if (!saved) return [BACK2, "e", "Ese email ya se envi\xF3 y no se puede cambiar."];
      await audit2(pool2, ctx.session, "email_saved", { id: saved.id, subject }, ctx.ip);
      const here = `${EDITOR}?id=${saved.id}`;
      if (b.then !== "test") return [here, "m", "Borrador guardado. Para enviarlo, vuelve a Env\xEDos."];
      const [, kind, msg] = await actions["emails/test"](pool2, { ...ctx, body: { id: saved.id } });
      return [here, kind, kind === "m" ? `Borrador guardado. ${msg}` : `Borrador guardado, pero ${msg.charAt(0).toLowerCase()}${msg.slice(1)}`];
    },
    async "emails/delete"(pool2, ctx) {
      const ids = [].concat(ctx.body.id || ctx.body.ids || []).map((v) => parseInt(v, 10)).filter((v) => v > 0);
      const { rowCount } = await pool2.query(`DELETE FROM email_campaigns WHERE id = ANY($1::bigint[]) AND status = 'draft'`, [ids]);
      if (rowCount) await audit2(pool2, ctx.session, "email_deleted", { ids: ids.slice(0, 100) }, ctx.ip);
      return [BACK2, rowCount ? "m" : "e", rowCount === 1 ? "Borrador borrado." : rowCount ? `${rowCount} borradores borrados.` : "Solo se pueden borrar los borradores."];
    },
    async "emails/test"(pool2, ctx) {
      const c = await getCampaign(pool2, ctx.body.id);
      if (!c) return [BACK2, "e", "Ese email no existe."];
      try {
        const mail = campaignEmail(c, await campaignVideo(pool2, c.youtube_id), unsubUrl(TEST_ID), { name: "Alfonso", delivery: TEST_ID });
        await sendMail({ to: ctx.session.email, ...mail, subject: `[Prueba] ${mail.subject}` });
      } catch (err) {
        return [BACK2, "e", `No se pudo enviar la prueba: ${err.message}`];
      }
      return [BACK2, "m", `Prueba enviada a ${ctx.session.email}.`];
    },
    async "emails/send"(pool2, ctx) {
      if (!mailConfigured()) return [BACK2, "e", "El correo no est\xE1 configurado."];
      const id = parseInt(ctx.body.id, 10) || 0;
      const total = await startCampaign(pool2, id);
      if (total === null) return [BACK2, "e", "Ese email ya se envi\xF3 o no tiene destinatarios."];
      await audit2(pool2, ctx.session, "email_sent", { id, total }, ctx.ip);
      return [BACK2, ...result(await dispatch(pool2, 35e3), total)];
    },
    async "emails/stop"(pool2, ctx) {
      const { rowCount } = await pool2.query(`UPDATE email_campaigns SET status = 'paused' WHERE id = $1 AND status = 'sending'`, [parseInt(ctx.body.id, 10) || 0]);
      if (rowCount) await audit2(pool2, ctx.session, "email_stopped", { id: ctx.body.id }, ctx.ip);
      return [BACK2, rowCount ? "m" : "e", rowCount ? "Parado. No sale ninguno m\xE1s." : "Ese env\xEDo ya hab\xEDa terminado."];
    },
    async "emails/resume"(pool2, ctx) {
      const { rows: [c] } = await pool2.query(`UPDATE email_campaigns c SET status = 'sending' WHERE id = $1 AND status = 'paused' RETURNING (SELECT count(*)::int FROM email_deliveries WHERE campaign_id = c.id AND status = 'pending') n`, [parseInt(ctx.body.id, 10) || 0]);
      if (!c) return [BACK2, "e", "Ese env\xEDo no est\xE1 parado."];
      await audit2(pool2, ctx.session, "email_resumed", { id: ctx.body.id }, ctx.ip);
      return [BACK2, ...result(await dispatch(pool2, 35e3), c.n)];
    },
    async "emails/cancel"(pool2, ctx) {
      const { rows: [{ n }] } = await pool2.query(
        `WITH c AS (UPDATE email_campaigns SET status = 'sent', finished_at = now(), last_error = NULL WHERE id = $1 AND status = 'paused' RETURNING id),
              d AS (UPDATE email_deliveries d SET status = 'skipped', error = 'Cancelado en el panel' FROM c WHERE d.campaign_id = c.id AND d.status = 'pending' RETURNING 1)
         SELECT count(*)::int n FROM d`,
        [parseInt(ctx.body.id, 10) || 0]
      );
      if (n) await audit2(pool2, ctx.session, "email_cancelled", { id: ctx.body.id, n }, ctx.ip);
      return [BACK2, n ? "m" : "e", n ? `Hecho. ${num4(n)} se quedan sin enviar.` : "Ese env\xEDo no est\xE1 parado."];
    }
  };
  const framed = /* @__PURE__ */ __name((res, html3) => {
    res.setHeader("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; img-src https:; base-uri 'none'; form-action 'none'; frame-ancestors 'self'");
    res.setHeader("X-Frame-Options", "SAMEORIGIN");
    return res.status(200).setHeader("Content-Type", "text/html; charset=utf-8").send(html3.replace("<head>", '<head><base target="_blank">'));
  }, "framed");
  async function sentPreview(pool2, req, res) {
    const { rows: [d] } = await pool2.query(`SELECT d.campaign_id, d.tracked, d.sent_html, s.first_name FROM email_deliveries d JOIN subscribers s ON s.id = d.subscriber_id WHERE d.id = $1 AND d.status IN ('sent','failed')`, [parseInt(req.query.envio, 10) || 0]);
    if (!d) return res.status(404).send("No encontrado");
    if (d.sent_html) return framed(res, viewCopy(d.sent_html));
    const c = await getCampaign(pool2, d.campaign_id);
    return framed(res, campaignEmail(c, await campaignVideo(pool2, c.youtube_id), unsubUrl(TEST_ID), { name: d.first_name, delivery: d.tracked ? TEST_ID : null, members: (c.kind !== "manual" || c.template_id) && (await getConfig(pool2)).members }).html);
  }
  __name(sentPreview, "sentPreview");
  async function preview(pool2, req, res) {
    if (req.query.envio) return sentPreview(pool2, req, res);
    const t = req.query.t ? await getTemplate(pool2, req.query.t) : null;
    const c = t ? null : await getCampaign(pool2, req.query.id);
    if (!t && !c) return res.status(404).send("No encontrado");
    const mail = t ? await renderTemplate(pool2, t) : campaignEmail(c, await campaignVideo(pool2, c.youtube_id), unsubUrl(TEST_ID), { name: "Alfonso", delivery: TEST_ID, members: (c.kind !== "manual" || c.template_id) && (await getConfig(pool2)).members });
    return framed(res, mail.html);
  }
  __name(preview, "preview");
  const calendar = makeCalendarAdmin({ esc: esc4, num: num4, flashBox: flashBox2, audit: audit2, top, field });
  const editor = makeEditorAdmin({ esc: esc4, num: num4, flashBox: flashBox2, field, getCampaign, getTemplate, fillTemplate, framed, AUDIENCES, CAN_RECEIVE });
  return { render: editor.render, views: { emails: pageEmails, "emails/editor": editor.view, "emails/templates": pageTemplates, "emails/stats": pageStats2, "emails/guide": makeGuideVisitsView({ esc: esc4, num: num4, rate, top, listBar, row }), "emails/web": makeWebTrailView({ esc: esc4, num: num4, top, sheet, listBar, row }), ...calendar.views }, actions: { ...actions, ...calendar.actions }, preview, exportStats, exportGuide };
}
__name(makeNewsletterAdmin, "makeNewsletterAdmin");

// api/admin.js
init_join();

// api/_lib/messages/adminUi.js
init_join();
init_layout();
var FILL_JS = `function fill(t,name,line,link,guide){
name=name.trim();line=line.trim();
t=t.replace(/\\r\\n/g,'\\n');
t=name?t.replace(/\\{nombre\\}/g,function(){return name}):t.replace(/,?[ ]?\\{nombre\\}(,(?=[ ]))?/g,function(m,c){return c&&m.charAt(0)===','?',':''});
t=line?t.replace(/\\{frase\\}/g,function(){return line}):t.replace(/\\{frase\\}/g,'');
return t.replace(/\\{enlace\\}/g,function(){return link}).replace(/\\{guia\\}/g,function(){return guide}).replace(/[ ]+\\n/g,'\\n').replace(/\\n{3,}/g,'\\n\\n').trim()}`;
var MESSAGES_JS = `(function(){${FILL_JS}
var n=document.getElementById('dm-name'),l=document.getElementById('dm-line'),cards=[].slice.call(document.querySelectorAll('[data-dm]')),nets=[].slice.call(document.querySelectorAll('input[name=net]')),base=document.getElementById('dm').dataset.link,guide=document.getElementById('dm').dataset.guide;
try{var s=localStorage.getItem('cc_dm_net');nets.forEach(function(r){if(r.value===s)r.checked=true})}catch(e){}
function net(){return nets.filter(function(r){return r.checked})[0]}
function label(b){var v=n.value.trim();b.textContent='Copiar para '+(v?v+' (':'')+net().dataset.label+(v?')':'')}
function up(){cards.forEach(function(c){c.querySelector('pre').textContent=fill(c.dataset.dm,n.value,l.value,base+'/'+net().value,guide+'?r='+net().value);label(c.querySelector('[data-copy]'))})}
function old(t){var a=document.createElement('textarea');a.value=t;a.style.position='fixed';a.style.opacity='0';document.body.appendChild(a);a.select();var ok=false;try{ok=document.execCommand('copy')}catch(e){}a.remove();return ok}
function copy(t){return navigator.clipboard&&navigator.clipboard.writeText?navigator.clipboard.writeText(t).then(function(){return true},function(){return old(t)}):Promise.resolve(old(t))}
cards.forEach(function(c){var b=c.querySelector('[data-copy]');b.addEventListener('click',function(){copy(c.querySelector('pre').textContent).then(function(ok){b.textContent=ok?'\xA1Copiado! Ya puedes pegarlo':'No se pudo: selecciona el texto';clearTimeout(b._t);b._t=setTimeout(function(){label(b)},2500)})})});
nets.forEach(function(r){r.addEventListener('change',function(){try{localStorage.setItem('cc_dm_net',r.value)}catch(e){}up()})});n.addEventListener('input',up);l.addEventListener('input',up);
document.getElementById('dm-clear').addEventListener('click',function(){n.value='';l.value='';up();n.focus()});up()})();`;
var LIMITS = { title: 80, hint: 200, body: 3e3 };
function makeMessagesAdmin(h) {
  const { esc: esc4, num: num4, flashBox: flashBox2, audit: audit2 } = h;
  const PATH2 = "/admin/messages";
  const csrfInput = /* @__PURE__ */ __name((ctx) => `<input type="hidden" name="csrf" value="${esc4(ctx.session.csrf)}">`, "csrfInput");
  const idInput = /* @__PURE__ */ __name((m) => `<input type="hidden" name="id" value="${esc4(m.id)}">`, "idInput");
  const fields = /* @__PURE__ */ __name((m = {}) => `<label>T\xEDtulo</label><input name="title" required maxlength="${LIMITS.title}" value="${esc4(m.title)}">
      <label>Cu\xE1ndo usarlo (opcional)</label><input name="hint" maxlength="${LIMITS.hint}" value="${esc4(m.hint)}">
      <label>Mensaje</label><textarea name="body" rows="12" required maxlength="${LIMITS.body}">
${esc4(m.body)}</textarea>
      <p class="mut">Se rellenan solos: <code>{nombre}</code>, <code>{frase}</code>, <code>{enlace}</code> (hacerse miembro) y <code>{guia}</code> (pedir la gu\xEDa).</p>`, "fields");
  async function pageMessages(pool2, ctx) {
    const [{ rows }, clicks] = await Promise.all([
      pool2.query("SELECT id, title, hint, body, deleted_at FROM dm_messages ORDER BY position, id"),
      pool2.query(`SELECT network, sum(clicks)::int AS total, coalesce(sum(clicks) FILTER (WHERE day > (now() AT TIME ZONE 'Europe/Madrid')::date - 30), 0)::int AS month FROM join_clicks GROUP BY network`)
    ]);
    const by = Object.fromEntries(clicks.rows.map((r) => [r.network, r]));
    const shown = [...Object.entries(SOURCES), ...by.otro ? [["otro", "Sin red"]] : []];
    const live2 = rows.filter((m) => !m.deleted_at), gone = rows.filter((m) => m.deleted_at);
    return `${head("Mensajes privados", { sub: "Respuestas listas para copiar y pegar en las redes. Elige la red, pon el nombre si quieres y copia.", actions: btn("A\xF1adir mensaje", { open: "nuevo", ic: "plus" }) })}${flashBox2(ctx.query)}
  <div class="card" id="dm" data-link="${esc4(SHORT_LINK)}" data-guide="${esc4(GUIDE_PAGE)}"><h2>D\xF3nde lo vas a pegar</h2><div class="nets" role="radiogroup" aria-label="D\xF3nde lo vas a pegar">${Object.entries(NETWORKS).map(([k, l], i) => `<label><input type="radio" name="net" value="${k}" data-label="${l}"${i ? "" : " checked"}>${l}</label>`).join("")}</div>
    <div class="row"><div><label for="dm-name">Nombre (opcional)</label><input id="dm-name" maxlength="60" autocomplete="off"></div>
    <div style="flex:2 1 280px"><label for="dm-line">Frase personal o pista (opcional)</label><input id="dm-line" maxlength="400" autocomplete="off" placeholder="Ej.: Yo empezar\xEDa por bajar la velocidad de la pared exterior."></div></div>
    <p style="margin:14px 0 0"><button type="button" class="sec" id="dm-clear">Otra persona</button> <span class="mut" style="margin-left:8px">Borra el nombre y la frase.</span></p></div>
  <details class="card pop" id="nuevo"><summary>A\xF1adir un mensaje</summary><form method="post" action="${PATH2}/save">${csrfInput(ctx)}${fields()}<p><button>A\xF1adir</button></p></form></details>
  ${live2.map((m) => `<div class="card" data-dm="${esc4(m.body)}"><h2 style="margin-bottom:4px">${esc4(m.title)}</h2>${m.hint ? `<p class="mut" style="margin:0">${esc4(m.hint)}</p>` : ""}
    <pre data-text class="pre">${esc4(m.body)}</pre>
    <button type="button" data-copy>Copiar</button>
    <details style="margin-top:14px"><summary class="mut" style="cursor:pointer">Editar o borrar</summary>
      <form method="post" action="${PATH2}/save">${csrfInput(ctx)}${idInput(m)}${fields(m)}<p><button>Guardar</button></p></form>
      <form method="post" action="${PATH2}/delete">${csrfInput(ctx)}${idInput(m)}<button class="danger">Borrar</button></form></details></div>`).join("") || '<div class="card mut">No hay mensajes. A\xF1ade uno con el bot\xF3n de arriba.</div>'}
  <div class="card scroll" id="pulsaciones"><h2>Pulsaciones en el enlace para hacerse miembro</h2><table><tr><th>Origen</th><th>\xDAltimos 30 d\xEDas</th><th>Total</th></tr>${shown.map(([k, l]) => `<tr><td>${l}</td><td>${num4(by[k]?.month)}</td><td>${num4(by[k]?.total)}</td></tr>`).join("")}</table>
    <p class="mut" style="margin:10px 0 0">Cuenta cu\xE1ntas veces se abre el enlace, no cu\xE1ntos se hacen miembros. Las de la gu\xEDa est\xE1n en <a href="/admin/emails/guide">Enlace de la gu\xEDa</a>.</p></div>
  ${gone.length ? `<details class="card"><summary>Borrados (${gone.length})</summary><table>${gone.map((m) => `<tr><td>${esc4(m.title)}</td><td class="acts"><form method="post" action="${PATH2}/restore">${csrfInput(ctx)}${idInput(m)}<button>Recuperar</button></form></td></tr>`).join("")}</table></details>` : ""}`;
  }
  __name(pageMessages, "pageMessages");
  const idOf = /* @__PURE__ */ __name((ctx) => /^\d{1,15}$/.test(String(ctx.body.id || "")) ? String(ctx.body.id) : null, "idOf");
  const setDeleted = /* @__PURE__ */ __name((value, action2, done) => async (pool2, ctx) => {
    const id = idOf(ctx);
    const r = id ? await pool2.query(`UPDATE dm_messages SET deleted_at = ${value}, updated_at = now() WHERE id = $1`, [id]) : { rowCount: 0 };
    if (!r.rowCount) return [PATH2, "e", "Ese mensaje no existe."];
    await audit2(pool2, ctx.session, action2, { id }, ctx.ip);
    return [PATH2, "m", done];
  }, "setDeleted");
  const actions = {
    async "messages/save"(pool2, ctx) {
      const [title, hint, body2] = ["title", "hint", "body"].map((k) => String(ctx.body[k] || "").replace(/\r\n/g, "\n").trim());
      if (!title || !body2) return [PATH2, "e", "Faltan el t\xEDtulo o el mensaje."];
      if (title.length > LIMITS.title || hint.length > LIMITS.hint || body2.length > LIMITS.body) return [PATH2, "e", "El texto es demasiado largo."];
      const id = idOf(ctx);
      if (ctx.body.id && !id) return [PATH2, "e", "Ese mensaje no existe."];
      const r = id ? await pool2.query("UPDATE dm_messages SET title = $1, hint = $2, body = $3, updated_at = now() WHERE id = $4", [title, hint, body2, id]) : await pool2.query("INSERT INTO dm_messages (position, title, hint, body) SELECT coalesce(max(position), 0) + 10, $1, $2, $3 FROM dm_messages", [title, hint, body2]);
      if (!r.rowCount) return [PATH2, "e", "Ese mensaje no existe."];
      await audit2(pool2, ctx.session, id ? "message_updated" : "message_added", { id, title }, ctx.ip);
      return [PATH2, "m", id ? "Mensaje guardado." : "Mensaje a\xF1adido al final de la lista."];
    },
    "messages/delete": setDeleted("now()", "message_deleted", "Mensaje borrado. Puedes recuperarlo al final de la p\xE1gina."),
    "messages/restore": setDeleted("NULL", "message_restored", "Mensaje recuperado.")
  };
  return { views: { messages: pageMessages }, actions };
}
__name(makeMessagesAdmin, "makeMessagesAdmin");

// api/_lib/campaigns/adminUi.js
init_model();
init_newsletterCopy();
init_layout();
init_store();
import crypto3 from "node:crypto";
var CAMPAIGNS_SCRIPT = "/panel/campanas.js";
var PATH = "/admin/campaigns";
var EDITOR2 = `${PATH}/editor`;
var MAX_FILE = 4.4 * 1024 * 1024;
var LIST_CSS = `
.cp-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(330px,1fr));gap:16px;margin-bottom:16px}
.cp{margin:0;padding:0;overflow:hidden;display:flex;flex-direction:column}
.cp-pic{position:relative;display:block;height:190px;background:radial-gradient(circle at 50% 30%,#3b4256,#1a1e2b);overflow:hidden}.cp-pic>div{pointer-events:none}.cp-pic .tag{position:absolute;left:12px;top:12px;z-index:2;background:var(--card);box-shadow:0 1px 4px #0006}
.cp-in{padding:16px;display:flex;flex-direction:column;gap:12px;flex:1}.cp-in h2{margin:0}.cp-in h2 a{color:inherit;text-decoration:none}
.cp-n{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:0;padding:0;list-style:none}.cp-n b{display:block;font-size:20px;line-height:1.2}.cp-n span{color:var(--mut);font-size:12px}
.cp-in .acts{margin-top:auto}
.cp-sw{display:flex;flex-wrap:wrap;align-items:center;gap:8px 22px}.cp-sw form{margin:0}.cp-sw button{display:inline-flex;align-items:center;gap:9px;padding:4px 0;background:none;box-shadow:none;color:var(--text);font-size:14px;font-weight:600}.cp-sw button::before{content:"";width:42px;height:24px;border-radius:99px;background:radial-gradient(circle at 12px 12px,#fff 8.5px,transparent 9px) var(--mut);transition:background .15s}.cp-sw button[aria-checked=true]::before{background:radial-gradient(circle at 30px 12px,#fff 8.5px,transparent 9px) var(--acc)}
.cp-guide{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px 30px}.cp-guide h2{margin:0 0 4px}.cp-guide p{margin:0}
@media(max-width:700px){.cp-list{grid-template-columns:1fr}}`;
function sniff(b) {
  const s = b.subarray(0, 12).toString("latin1");
  if (s.startsWith("\xFF\xD8\xFF")) return "jpg";
  if (s.startsWith("\x89PNG\r\n\n")) return "png";
  if (/^GIF8[79]a/.test(s)) return "gif";
  if (s.startsWith("RIFF") && s.slice(8, 12) === "WEBP") return "webp";
  if (s.slice(4, 8) === "ftyp") return s.slice(8, 12) === "qt  " ? null : "mp4";
  if (s.startsWith("E\xDF\xA3")) return "webm";
  return null;
}
__name(sniff, "sniff");
function makeCampaignsAdmin({ esc: esc4, num: num4, flashBox: flashBox2, audit: audit2 }) {
  const form = /* @__PURE__ */ __name((ctx, action2, id, label, cls = "") => `<form method="post" action="${PATH}/${action2}"><input type="hidden" name="csrf" value="${esc4(ctx.session.csrf)}"><input type="hidden" name="id" value="${esc4(id)}"><button${cls ? ` class="${cls}"` : ""}>${label}</button></form>`, "form");
  const switches = /* @__PURE__ */ __name((ctx, action2, id, on) => `<div class="cp-sw">${[["m", "M\xF3vil"], ["d", "Ordenador"]].map(([k, l]) => `<form method="post" action="${PATH}/${action2}"><input type="hidden" name="csrf" value="${esc4(ctx.session.csrf)}"><input type="hidden" name="id" value="${esc4(id)}"><input type="hidden" name="device" value="${k}"><button role="switch" aria-checked="${on[k]}">${l}</button></form>`).join("")}</div>`, "switches");
  const shownOn = /* @__PURE__ */ __name((c) => {
    const { devices } = cleanRules(c.rules);
    return { d: c.active && devices !== "m", m: c.active && devices !== "d" };
  }, "shownOn");
  const pct = /* @__PURE__ */ __name((a, b) => b ? `${Math.round(a / b * 100)}\xA0%` : "\u2014", "pct");
  const dm = /* @__PURE__ */ __name((d) => d.split("-").reverse().slice(0, 2).join("/"), "dm");
  const COLS2 = `c.id, c.name, c.design, c.rules, c.active, to_char(c.starts_on, 'YYYY-MM-DD') starts_on, to_char(c.ends_on, 'YYYY-MM-DD') ends_on`;
  const get = /* @__PURE__ */ __name(async (pool2, id) => campaignId(id) ? (await pool2.query(`SELECT ${COLS2} FROM web_campaigns c WHERE c.id = $1 AND c.deleted_at IS NULL`, [id])).rows[0] : null, "get");
  async function list(pool2, ctx) {
    const [{ rows }, { rows: gone }, guide2] = await Promise.all([
      pool2.query(`SELECT ${COLS2}, (${LIVE}) live, s.* FROM web_campaigns c
        LEFT JOIN LATERAL (SELECT ${["view", "click", "close", "sent", "confirm", "total"].map((k) => `coalesce(sum(n) FILTER (WHERE step = '${k}'), 0)::int ${k}`).join(", ")},
          coalesce(sum(n) FILTER (WHERE step = 'view' AND device = 'm'), 0)::int mview, coalesce(sum(n) FILTER (WHERE step = 'click' AND device = 'm'), 0)::int mclick
          FROM web_campaign_stats WHERE campaign_id = c.id) s ON true
        WHERE c.deleted_at IS NULL ORDER BY live DESC, c.active DESC, c.activated_at DESC NULLS LAST, c.id DESC LIMIT 200`),
      pool2.query("SELECT id, name FROM web_campaigns WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC LIMIT 50"),
      guideSwitch(pool2)
    ]);
    const { rows: days } = await pool2.query(`SELECT to_char(day, 'DD/MM/YYYY') d, ${["view", "click", "close", "sent", "confirm"].map((k) => `coalesce(sum(n) FILTER (WHERE step = '${k}'), 0)::int ${k}`).join(", ")}
      FROM web_campaign_stats s JOIN web_campaigns c ON c.id = s.campaign_id WHERE c.deleted_at IS NULL AND day > (now() AT TIME ZONE 'Europe/Madrid')::date - 30 GROUP BY day ORDER BY day DESC`);
    const state = /* @__PURE__ */ __name((c) => c.live ? '<span class="tag ok">En la web</span>' : !c.active ? '<span class="tag">Apagada</span>' : c.starts_on > (/* @__PURE__ */ new Date()).toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" }) ? `<span class="tag warn">Sale el ${dm(c.starts_on)}</span>` : '<span class="tag">Terminada</span>', "state");
    const dates = /* @__PURE__ */ __name((c) => c.starts_on || c.ends_on ? [c.starts_on && `desde el ${dm(c.starts_on)}`, c.ends_on && `hasta el ${dm(c.ends_on)}`].filter(Boolean).join(" ") : "sin fecha de fin", "dates");
    const onAir = rows.filter((c) => c.live).length;
    return `${head("Campa\xF1as", { sub: "Avisos con tu dise\xF1o que salen al entrar en la web. Mientras haya una activa, sustituye a la ventana de abajo.", actions: btn("Nueva campa\xF1a", { href: EDITOR2, ic: "plus" }) })}${flashBox2(ctx.query)}
  ${onAir > 1 ? '<p class="mut">Tienes varias en la web. Cada persona ve una sola: la que activaste m\xE1s tarde de las que le tocan.</p>' : ""}
  <div class="card cp-guide" id="ventana-guia"><div><h2>Ventana \xAB${POPUP_COPY.title}\xBB</h2><p class="mut">Sale sola a los 8 segundos, si no hay campa\xF1a. Ap\xE1gala y no saldr\xE1. Las campa\xF1as siguen pidiendo el nombre y el email al pulsarlas.</p></div>${switches(ctx, "guide", "", guide2)}</div>
  <div class="cp-list" id="cp-list">${rows.map((c) => `<div class="card cp" data-loose><a class="cp-pic" href="${EDITOR2}?id=${c.id}" aria-label="Editar ${esc4(c.name)}" data-thumb="${esc4(JSON.stringify(cleanDesign(c.design)))}">${state(c)}</a>
    <div class="cp-in"><div><h2><a href="${EDITOR2}?id=${c.id}">${esc4(c.name)}</a></h2><span class="mut">${dates(c)}</span></div>
    <ul class="cp-n"><li><b>${num4(c.view)}</b><span>la ven</span></li><li><b>${num4(c.click)}</b><span>la pulsan${c.view ? ` (${pct(c.click, c.view)})` : ""}</span></li><li><b>${num4(c.sent)}</b><span>dejan su email${c.view ? ` (${pct(c.sent, c.view)})` : ""}</span></li><li><b>${num4(c.confirm)}</b><span>confirman</span></li></ul>
    ${c.view || c.total ? `<span class="mut">En el m\xF3vil: ${num4(c.mview)} la ven y ${num4(c.mclick)} la pulsan. La cierran ${num4(c.close)}. Apuntados en total: <b>${num4(c.total)}</b>.</span>` : ""}
    ${switches(ctx, "device", c.id, shownOn(c))}
    <div class="acts left">${form(ctx, "toggle", c.id, c.active ? "Apagar" : "Activar", c.active ? "" : "main")}<a href="${EDITOR2}?id=${c.id}">Editar</a><a href="/?aviso=${c.id}" ${VIEW} data-title="${esc4(c.name)}">Ver en la web</a>${form(ctx, "duplicate", c.id, "Duplicar")}${form(ctx, "delete", c.id, "Borrar", "del")}</div></div></div>`).join("")}</div>
  ${rows.length ? "" : `<div class="card"><h2>A\xFAn no hay campa\xF1as</h2><p>Empieza por una plantilla, cambia los textos y act\xEDvala.</p><p style="margin-bottom:0">${btn("Crear la primera", { href: EDITOR2, ic: "plus" })}</p></div>`}
  ${days.length ? `<div class="card scroll" id="por-dias"><h2>Por d\xEDas, \xFAltimos 30</h2><table><tr><th>D\xEDa</th><th>La ven</th><th>La pulsan</th><th>Dejan su email</th><th>Confirman</th><th>La cierran</th></tr>${days.map((d) => `<tr><td>${d.d}</td><td>${num4(d.view)}</td><td>${num4(d.click)} <span class="mut">${pct(d.click, d.view)}</span></td><td>${num4(d.sent)}</td><td>${num4(d.confirm)}</td><td>${num4(d.close)}</td></tr>`).join("")}</table><p class="mut" style="margin:10px 0 0">Son veces, no personas: quien vuelve a entrar cuenta otra vez. Solo se cuenta a quien acepta las cookies, salvo \xABApuntados en total\xBB, que son todos.</p></div>` : ""}
  ${gone.length ? `<details class="card"><summary>Borradas (${gone.length})</summary><table data-nosort>${gone.map((c) => `<tr><td>${esc4(c.name)}</td><td class="acts">${form(ctx, "restore", c.id, "Recuperar")}</td></tr>`).join("")}</table></details>` : ""}`;
  }
  __name(list, "list");
  async function editor(pool2, ctx) {
    const c = ctx.query.id ? await get(pool2, ctx.query.id) : null;
    if (ctx.query.id && !c) return head("Esa campa\xF1a no existe", { back: [PATH, "Campa\xF1as"], sub: "Puede que la hayas borrado. Las borradas se recuperan al final de la lista." });
    const [files, pics] = await Promise.all([
      pool2.query("SELECT id, name, ext, size FROM web_campaign_media ORDER BY created_at DESC LIMIT 300"),
      pool2.query(`SELECT DISTINCT ON (image) image, subject FROM email_templates WHERE image LIKE '/email/%' AND NOT discarded ORDER BY image`)
    ]);
    const data2 = {
      csrf: ctx.session.csrf,
      id: c ? String(c.id) : "",
      name: c?.name || "",
      design: c ? cleanDesign(c.design) : null,
      rules: cleanRules(c?.rules),
      from: c?.starts_on || "",
      to: c?.ends_on || "",
      active: Boolean(c?.active),
      path: PATH,
      maxFile: MAX_FILE,
      files: files.rows.map((f) => ({ src: `/avisos/m/${f.id}.${f.ext}`, name: f.name, size: f.size })),
      pics: pics.rows.map((p) => ({ src: p.image, name: p.subject }))
    };
    return `<div id="cp-ed" data-ed="${esc4(JSON.stringify(data2))}"><noscript>Activa JavaScript para usar el compositor.</noscript></div>`;
  }
  __name(editor, "editor");
  async function save(pool2, ctx, res) {
    const b = ctx.body, name = String(b.name || "").replace(/\s+/g, " ").trim().slice(0, 80) || "Campa\xF1a sin nombre";
    const design = cleanDesign(b.design), rules = cleanRules(b.rules), { from, to } = cleanDates(b.from, b.to), id = campaignId(b.id);
    const old = id ? await get(pool2, id) : null;
    if (b.id && !old) return res.status(404).json({ ok: false, error: "Esa campa\xF1a ya no existe." });
    const on = b.activate === true, bad2 = on || old?.active ? problems(design, rules) : [];
    if (bad2.length) return res.status(400).json({ ok: false, error: bad2.join(" ") });
    const values = [name, JSON.stringify(design), JSON.stringify(rules), from, to, on];
    const { rows: [r] } = old ? await pool2.query(`UPDATE web_campaigns SET name = $1, design = $2, rules = $3, starts_on = $4, ends_on = $5, activated_at = CASE WHEN $6 AND NOT active THEN now() ELSE activated_at END, active = active OR $6, updated_at = now() WHERE id = $7 RETURNING id, active`, [...values, id]) : await pool2.query(`INSERT INTO web_campaigns (name, design, rules, starts_on, ends_on, active, activated_at) VALUES ($1, $2, $3, $4, $5, $6, CASE WHEN $6 THEN now() END) RETURNING id, active`, values);
    await audit2(pool2, ctx.session, old ? "web_campaign_updated" : "web_campaign_created", { id: String(r.id), name, active: r.active }, ctx.ip);
    return res.status(200).json({ ok: true, id: String(r.id), active: r.active });
  }
  __name(save, "save");
  async function upload(pool2, ctx, res) {
    const b = ctx.body, ext = Buffer.isBuffer(b) && b.length <= MAX_FILE ? sniff(b) : null;
    if (!ext) return res.status(400).json({ ok: false, error: "Ese archivo no vale. Usa una foto (JPG, PNG, WebP), un GIF o un v\xEDdeo MP4 o WebM de hasta 4,4 MB." });
    const id = crypto3.randomBytes(12).toString("hex"), name = String(ctx.query.name || "").replace(/[\u0000-\u001f]/g, "").slice(0, 120);
    await pool2.query("INSERT INTO web_campaign_media (id, name, ext, size, bytes) VALUES ($1, $2, $3, $4, $5)", [id, name, ext, b.length, b]);
    await audit2(pool2, ctx.session, "web_campaign_file_added", { id, name, type: MIME[ext], size: b.length }, ctx.ip);
    return res.status(200).json({ ok: true, file: { src: `/avisos/m/${id}.${ext}`, name, size: b.length } });
  }
  __name(upload, "upload");
  async function removeFile(pool2, ctx, res) {
    const id = /^\/avisos\/m\/([a-f0-9]{24})\.\w+$/.exec(String(ctx.body.src || ""))?.[1];
    if (!id) return res.status(400).json({ ok: false, error: "Ese archivo no existe." });
    const { rows: [used] } = await pool2.query("SELECT name FROM web_campaigns WHERE strpos(design::text, $1) > 0 LIMIT 1", [id]);
    if (used) return res.status(400).json({ ok: false, error: `No se puede borrar: lo usa la campa\xF1a \xAB${used.name}\xBB.` });
    await pool2.query("DELETE FROM web_campaign_media WHERE id = $1", [id]);
    await audit2(pool2, ctx.session, "web_campaign_file_deleted", { id }, ctx.ip);
    return res.status(200).json({ ok: true });
  }
  __name(removeFile, "removeFile");
  async function data(pool2, ctx, res) {
    const c = await get(pool2, ctx.query.id);
    return c ? res.status(200).json({ id: String(c.id), design: cleanDesign(c.design), rules: cleanRules(c.rules) }) : res.status(404).json({ ok: false });
  }
  __name(data, "data");
  const change = /* @__PURE__ */ __name((sql, action2, done) => async (pool2, ctx) => {
    const id = campaignId(ctx.body.id), r = id ? await pool2.query(sql, [id]) : { rowCount: 0 };
    if (!r.rowCount) return [PATH, "e", "Esa campa\xF1a no existe."];
    await audit2(pool2, ctx.session, action2, { id }, ctx.ip);
    return [PATH, "m", done];
  }, "change");
  const actions = {
    async "campaigns/toggle"(pool2, ctx) {
      const c = await get(pool2, ctx.body.id);
      if (!c) return [PATH, "e", "Esa campa\xF1a no existe."];
      const bad2 = c.active ? [] : problems(cleanDesign(c.design), cleanRules(c.rules));
      if (bad2.length) return [`${EDITOR2}?id=${c.id}`, "e", bad2.join(" ")];
      await pool2.query("UPDATE web_campaigns SET active = NOT active, activated_at = CASE WHEN active THEN activated_at ELSE now() END, updated_at = now() WHERE id = $1", [c.id]);
      await audit2(pool2, ctx.session, c.active ? "web_campaign_off" : "web_campaign_on", { id: String(c.id), name: c.name }, ctx.ip);
      return [PATH, "m", c.active ? "Campa\xF1a apagada. Deja de salir en un minuto." : "Campa\xF1a activada. Sale en la web en un minuto."];
    },
    async "campaigns/device"(pool2, ctx) {
      const c = await get(pool2, ctx.body.id), k = ctx.body.device;
      if (!c || !["d", "m"].includes(k)) return [PATH, "e", "Esa campa\xF1a no existe."];
      const on = shownOn(c);
      on[k] = !on[k];
      const active = on.d || on.m, rules = { ...cleanRules(c.rules), ...active ? { devices: on.d && on.m ? "todos" : on.d ? "d" : "m" } : {} };
      const bad2 = active && !c.active ? problems(cleanDesign(c.design), rules) : [];
      if (bad2.length) return [`${EDITOR2}?id=${c.id}`, "e", bad2.join(" ")];
      await pool2.query("UPDATE web_campaigns SET rules = $2, active = $3, activated_at = CASE WHEN $3 AND NOT active THEN now() ELSE activated_at END, updated_at = now() WHERE id = $1", [c.id, JSON.stringify(rules), active]);
      await audit2(pool2, ctx.session, "web_campaign_device", { id: String(c.id), name: c.name, ...on }, ctx.ip);
      return [PATH, "m", `\xAB${c.name}\xBB ${on[k] ? "activada" : "apagada"} en el ${k === "m" ? "m\xF3vil" : "ordenador"}. Se nota en un minuto.`];
    },
    async "campaigns/guide"(pool2, ctx) {
      const k = ctx.body.device, on = await guideSwitch(pool2);
      if (!["d", "m"].includes(k)) return [PATH, "e", "No se ha podido cambiar."];
      on[k] = !on[k];
      await pool2.query("INSERT INTO settings (key, value, updated_at) VALUES ($1, $2, now()) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()", [GUIDE_KEY, JSON.stringify(on)]);
      await audit2(pool2, ctx.session, "guide_popup", on, ctx.ip);
      return [PATH, "m", `Ventana \xAB${POPUP_COPY.title}\xBB ${on[k] ? "activada" : "apagada"} en el ${k === "m" ? "m\xF3vil" : "ordenador"}. Se nota en un minuto.`];
    },
    "campaigns/duplicate": change(`INSERT INTO web_campaigns (name, design, rules) SELECT left(name, 72) || ' (copia)', design, rules FROM web_campaigns WHERE id = $1 AND deleted_at IS NULL`, "web_campaign_duplicated", "Copia creada, apagada."),
    "campaigns/delete": change("UPDATE web_campaigns SET deleted_at = now(), active = false WHERE id = $1 AND deleted_at IS NULL", "web_campaign_deleted", "Campa\xF1a borrada. Puedes recuperarla al final de la p\xE1gina."),
    "campaigns/restore": change("UPDATE web_campaigns SET deleted_at = NULL WHERE id = $1", "web_campaign_restored", "Campa\xF1a recuperada, apagada.")
  };
  return { views: { campaigns: list, "campaigns/editor": editor }, actions, json: { "campaigns/save": save, "campaigns/upload": upload, "campaigns/file-delete": removeFile }, data };
}
__name(makeCampaignsAdmin, "makeCampaignsAdmin");

// api/_lib/campaigns/composerCss.js
var COMPOSER_CSS = `
main:has(#cp-ed){max-width:none;padding:0}
#cp-ed{display:flex;flex-direction:column;height:100vh;min-height:620px}
#cp-ed [hidden]{display:none!important}
.ce-top{display:flex;align-items:center;gap:8px;padding:10px 14px;border-bottom:1px solid var(--line);background:var(--side)}
.ce-top .back{margin:0 4px 0 0}.ce-top input{width:auto;flex:0 1 250px;min-width:110px;padding:7px 11px;font-weight:600}.ce-top .gap{flex:1}.ce-top button,.ce-top .btn{padding:8px 13px;font-size:13.5px;white-space:nowrap}
.ce-ic{display:inline-flex;align-items:center;justify-content:center;width:36px;height:36px;padding:0!important}.ce-ic .ic{width:18px;height:18px}
.ce-state{color:var(--mut);font-size:12.5px;white-space:nowrap}
.ce-seg{display:inline-flex;padding:3px;gap:2px;border-radius:10px;background:var(--sec);box-shadow:inset 0 0 0 1px var(--line)}.ce-seg button{position:relative;padding:6px 12px;border-radius:7px;font-size:13px;background:none;color:var(--mut);box-shadow:none}.ce-seg button[aria-pressed=true]{background:var(--card);color:var(--text);box-shadow:0 1px 3px var(--shadow)}
.ce-seg .dot::after{content:"";position:absolute;top:3px;right:3px;width:8px;height:8px;border-radius:50%;background:var(--warn)}
.ce-body{flex:1;min-height:0;display:grid;grid-template-columns:212px minmax(0,1fr) 318px}
.ce-l,.ce-r{overflow-y:auto;background:var(--side);padding:14px;scrollbar-width:thin}.ce-l{border-right:1px solid var(--line)}.ce-r{border-left:1px solid var(--line)}
.ce-l h3,.ce-r h3{margin:20px 0 8px;font-size:11.5px;letter-spacing:.7px;text-transform:uppercase;color:var(--mut)}.ce-l h3:first-child,.ce-r h3:first-child{margin-top:0}
.ce-add{display:grid;grid-template-columns:1fr 1fr;gap:8px}.ce-add button{display:flex;flex-direction:column;align-items:center;gap:6px;padding:12px 4px 10px;font-size:12.5px;background:var(--sec);color:var(--text);box-shadow:inset 0 0 0 1px var(--line)}.ce-add button:hover{background:var(--sec2);filter:none}.ce-add .ic{width:21px;height:21px;color:var(--acc)}.ce-add .wide{grid-column:1/-1;flex-direction:row;justify-content:center;padding:11px}
.ce-lay{list-style:none;margin:0;padding:0}.ce-lay li{display:flex;align-items:center;gap:2px;border-radius:8px}.ce-lay li.on{background:color-mix(in srgb,var(--acc) 14%,transparent)}.ce-lay li.over{box-shadow:0 -2px 0 var(--acc)}.ce-lay li>button{background:none;box-shadow:none;color:var(--text);padding:7px 6px}.ce-lay li>button:first-child{flex:1;min-width:0;display:flex;align-items:center;gap:8px;text-align:left;font-size:13px;font-weight:500;cursor:grab}.ce-lay span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ce-lay .ic{width:16px;height:16px;color:var(--mut)}.ce-lay li.off span{opacity:.45;text-decoration:line-through}
.ce-c{position:relative;overflow:hidden;background:radial-gradient(circle at 50% 35%,#3a4257,#171b27);touch-action:none;user-select:none;outline:0}
.ce-c.drop::before{content:"Suelta aqu\xED la foto, el GIF o el v\xEDdeo";position:absolute;inset:14px;z-index:20;display:grid;place-items:center;border:3px dashed var(--acc);border-radius:16px;background:#0b1220cc;color:#fff;font-weight:700;font-size:18px}
.ce-pg{position:absolute;inset:0;pointer-events:none;opacity:.13;display:grid;grid-template-rows:54px 1fr;gap:26px}.ce-pg i{display:block;background:#fff}.ce-pg b{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:22px;padding:0 40px}.ce-pg b i{height:110px;border-radius:12px}
.ce-dim{position:absolute;inset:0;background:#000}
.ce-box{position:absolute}
.ce-sel{position:absolute;box-shadow:0 0 0 1.5px var(--acc),0 0 0 2.5px #0008;pointer-events:none;z-index:5}.ce-sel i{position:absolute;width:12px;height:12px;margin:-6px;border-radius:3px;background:#fff;box-shadow:0 0 0 1.5px var(--acc),0 1px 4px #000a;pointer-events:auto;touch-action:none}.ce-sel i::before{content:"";position:absolute;inset:-9px}
.ce-hov{position:absolute;box-shadow:0 0 0 1.5px color-mix(in srgb,var(--acc) 60%,transparent);pointer-events:none;z-index:4}
.ce-g{position:absolute;z-index:6;background:#f472b6;pointer-events:none}.ce-g.v{width:1px;top:0;bottom:0}.ce-g.h{height:1px;left:0;right:0}
.ce-tip{position:absolute;left:50%;bottom:12px;transform:translateX(-50%);padding:5px 13px;border-radius:99px;background:#0b1220c0;color:#cbd5e1;font-size:12.5px;white-space:nowrap;pointer-events:none;z-index:7}
.ce-tabs{display:grid;grid-template-columns:repeat(3,1fr);margin-bottom:16px}.ce-tabs button{padding:8px 4px}
.ce-r label{margin:12px 0 5px}.ce-r input:not([type=checkbox]):not([type=range]):not([type=color]),.ce-r select,.ce-r textarea{padding:8px 10px;font-size:14px}
.ce-two{display:grid;grid-template-columns:1fr 1fr;gap:0 10px}.ce-two>div{min-width:0}
.ce-rng{display:flex;align-items:center;gap:9px}.ce-rng input[type=range]{flex:1;min-width:0;padding:0;border:0;background:none;box-shadow:none;accent-color:var(--acc)}.ce-r .ce-rng input[type=number]{width:66px;padding:6px 7px;text-align:right}
.ce-col{display:flex;align-items:center;gap:7px}.ce-col input[type=color]{width:42px;height:34px;padding:3px;flex:none;cursor:pointer}.ce-sw{display:flex;flex-wrap:wrap;gap:5px}.ce-sw button{width:20px;height:20px;padding:0;border-radius:50%;box-shadow:inset 0 0 0 1px #8888}.ce-sw button.no{background:linear-gradient(135deg,#fff 45%,#ef4444 45% 55%,#fff 55%)!important}
.ce-r .chk{margin:12px 0;font-size:14px}.ce-r .mut{line-height:1.45}
.ce-pos{display:grid;grid-template-columns:repeat(3,1fr);gap:5px;padding:9px;border-radius:12px;background:var(--input);border:1px solid var(--line2)}.ce-pos button{height:32px;padding:0;background:var(--sec);box-shadow:none;border-radius:6px;font-size:12px;color:var(--mut)}.ce-pos button:hover{background:var(--sec2);filter:none}.ce-pos button.all{grid-column:1/-1;height:25px}.ce-pos button[aria-pressed=true]{background:var(--acc);color:#04121d}
.ce-acts{display:flex;flex-wrap:wrap;gap:7px;margin:0 0 12px}.ce-acts button{padding:7px 11px;font-size:13px}
.ce-pic{display:block;width:100%;height:118px;margin:0 0 4px;padding:0;border-radius:10px;background:var(--input) center/contain no-repeat;box-shadow:inset 0 0 0 1px var(--line2);color:var(--mut);overflow:hidden}.ce-pic video{width:100%;height:100%;object-fit:contain}
.ce-dlg{width:min(1080px,96vw);height:min(820px,92vh);max-width:none;max-height:none;padding:0;border:0;border-radius:16px;background:var(--card);color:var(--text);overflow:hidden}.ce-dlg[open]{display:flex;flex-direction:column}.ce-dlg::backdrop{background:rgba(5,7,14,.65)}.ce-dlg.web{width:97vw;height:95vh}
.ce-dlg header{display:flex;flex-wrap:wrap;align-items:center;gap:10px;padding:12px 16px;border-bottom:1px solid var(--line)}.ce-dlg header b{margin-right:auto;font-size:16px}.ce-dlg header input{flex:0 1 220px;width:auto;padding:8px 11px}.ce-dlg header button{padding:8px 13px}
.ce-grid{flex:1;overflow:auto;display:grid;grid-template-columns:repeat(auto-fill,minmax(168px,1fr));grid-auto-rows:max-content;gap:12px;padding:16px;align-content:start}.ce-grid.big{grid-template-columns:repeat(auto-fill,minmax(300px,1fr))}
.ce-grid figure{position:relative;margin:0}.ce-grid figure>button:first-child{display:block;width:100%;padding:0;overflow:hidden;background:var(--input);color:var(--text);box-shadow:inset 0 0 0 1px var(--line2);text-align:left}.ce-grid figure>button:first-child:hover{box-shadow:0 0 0 2px var(--acc);filter:none}
.ce-grid .pic{position:relative;display:block;height:108px;background:repeating-conic-gradient(#8883 0 25%,#0000 0 50%) 0/18px 18px;overflow:hidden}.ce-grid .pic img,.ce-grid .pic video{width:100%;height:100%;object-fit:contain;display:block}.ce-grid.big .pic{height:198px;background:radial-gradient(circle at 50% 30%,#3b4256,#1a1e2b)}.ce-grid .pic.sc{background:#111827;padding:8px}
.ce-grid small{display:block;padding:7px 10px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12.5px;font-weight:500}.ce-grid .del{position:absolute;right:6px;top:6px;padding:4px 9px;font-size:12px;background:var(--card);color:var(--bad);box-shadow:0 1px 5px #0008}.ce-grid p{grid-column:1/-1;margin:0;color:var(--mut)}
.ce-web{flex:1;min-height:0;display:flex;justify-content:center;background:#0b0d13}.ce-web iframe{width:100%;height:100%;border:0;background:#000}.ce-web.m iframe{width:390px;max-height:844px;margin:auto;border-radius:14px}
@media(max-width:1180px) and (min-width:901px){.ce-body{grid-template-columns:150px minmax(0,1fr) 286px}.ce-l,.ce-r{padding:11px}.ce-state{display:none}}
@media(max-width:900px){#cp-ed{height:auto}.ce-top{flex-wrap:wrap}.ce-body{display:flex;flex-direction:column}.ce-c{order:-1;height:56vh;flex:none}.ce-l,.ce-r{border:0;border-top:1px solid var(--line);overflow:visible}.ce-add{grid-template-columns:repeat(4,1fr)}.ce-tip{display:none}.ce-dlg,.ce-dlg.web{width:100vw;height:100dvh;border-radius:0}.ce-grid.big{grid-template-columns:1fr}}
`;

// api/admin.js
init_core2();
init_layout();

// api/_lib/panel/pins.js
var PINS_KEY = "panel_pins";
var MAX_PINS = 12;
var HREF = /^\/admin(\/[a-z0-9-]+){0,3}(#[a-z0-9-]{1,60})?$/;
function cleanPin(pin) {
  const href = typeof pin?.href === "string" ? pin.href : "";
  const label = typeof pin?.label === "string" ? pin.label.replace(/\s+/g, " ").trim().slice(0, 80) : "";
  return HREF.test(href) && href.length <= 120 && label ? { href, label } : null;
}
__name(cleanPin, "cleanPin");
function listPins(stored) {
  const seen = /* @__PURE__ */ new Set();
  if (typeof stored === "string") {
    try {
      stored = JSON.parse(stored);
    } catch {
      stored = [];
    }
  }
  return (Array.isArray(stored) ? stored : []).map(cleanPin).filter((p) => p && !seen.has(p.href) && seen.add(p.href)).slice(0, MAX_PINS);
}
__name(listPins, "listPins");
function togglePin(stored, pin, on) {
  const pins = listPins(stored);
  const href = typeof pin?.href === "string" ? pin.href : "";
  if (!on) return { pins: pins.filter((p) => p.href !== href) };
  const clean2 = cleanPin(pin);
  if (!clean2) return { error: "Ese apartado no se puede fijar." };
  const rest = pins.filter((p) => p.href !== clean2.href);
  if (rest.length >= MAX_PINS) return { error: `Ya tienes ${MAX_PINS} fijados. Quita alguno en Inicio.` };
  return { pins: [...rest, clean2] };
}
__name(togglePin, "togglePin");

// api/admin.js
var SESSION_DAYS2 = 15;
var fmtDate = /* @__PURE__ */ __name((d) => d ? new Date(d).toLocaleString("es-ES", { timeZone: "Europe/Madrid", dateStyle: "short", timeStyle: "short" }) : "\u2014", "fmtDate");
var fmtDay = /* @__PURE__ */ __name((d) => d ? new Date(d).toLocaleDateString("es-ES", { timeZone: "Europe/Madrid", day: "numeric", month: "short", year: "numeric" }) : "\u2014", "fmtDay");
var num3 = /* @__PURE__ */ __name((n) => Number(n || 0).toLocaleString("es-ES"), "num");
var asBool = /* @__PURE__ */ __name((v) => v === true || v === "true", "asBool");
var plural = /* @__PURE__ */ __name((c, one, many) => `${num3(c)} ${Number(c) === 1 ? one : many}`, "plural");
var SYNC_INTERVALS = [[30, "Cada 30 minutos"], [60, "Cada hora"], [180, "Cada 3 horas"], [360, "Cada 6 horas"], [720, "Cada 12 horas"], [1440, "Una vez al d\xEDa"]];
var flashBox = /* @__PURE__ */ __name((q) => q.m ? `<div class="flash">${esc2(String(q.m).slice(0, 300))}</div>` : q.e ? `<div class="flash err">${esc2(String(q.e).slice(0, 300))}</div>` : "", "flashBox");
function redirect(res, to, kind, msg) {
  const sep = to.includes("?") ? "&" : "?";
  res.status(303).setHeader("Location", msg ? `${to}${sep}${kind}=${encodeURIComponent(msg)}` : to).end();
}
__name(redirect, "redirect");
var clientIp5 = /* @__PURE__ */ __name((req) => String(req.headers["x-real-ip"] || req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "desconocida", "clientIp");
async function audit(pool2, session, action2, detail, ip) {
  await pool2.query("INSERT INTO audit_log (admin_id, action, detail, ip) VALUES ($1,$2,$3,$4)", [session?.adminId ?? null, action2, JSON.stringify(detail || {}), ip]).catch(() => {
  });
}
__name(audit, "audit");
async function startSession(pool2, req, res, adminId) {
  const token = randomToken(32);
  await pool2.query(
    `INSERT INTO admin_sessions (admin_id, token_hash, ip, user_agent, expires_at) VALUES ($1,$2,$3,$4, now() + ($5 || ' days')::interval)`,
    [adminId, sha256(token), clientIp5(req), String(req.headers["user-agent"] || "").slice(0, 300), String(SESSION_DAYS2)]
  );
  res.setHeader("Set-Cookie", `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${SESSION_DAYS2 * 86400}`);
}
__name(startSession, "startSession");
async function tooManyAttempts2(pool2, ip, email) {
  const { rows } = await pool2.query(
    `SELECT count(*) FILTER (WHERE ip = $1) AS by_ip, count(*) FILTER (WHERE email = $2) AS by_email
     FROM login_attempts WHERE NOT success AND ts > now() - interval '15 minutes'`,
    [ip, email]
  );
  return Number(rows[0].by_ip) >= 5 || Number(rows[0].by_email) >= 8;
}
__name(tooManyAttempts2, "tooManyAttempts");
async function getSetting2(pool2, key, def) {
  const { rows } = await pool2.query("SELECT value FROM settings WHERE key = $1", [key]);
  return rows[0] ? rows[0].value : def;
}
__name(getSetting2, "getSetting");
async function setSetting(pool2, key, value) {
  await pool2.query(`INSERT INTO settings (key, value, updated_at) VALUES ($1,$2,now()) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`, [key, JSON.stringify(value)]);
}
__name(setSetting, "setSetting");
function loginForm(nonce, res, error) {
  return page(res, "Entrar", `<div class="card"><h1>Bienvenido</h1><p class="sub">Entra con Google o, como v\xEDa de reserva, con tu contrase\xF1a y el c\xF3digo de tu app de autenticaci\xF3n.</p>${error ? `<div class="flash err">${esc2(error)}</div>` : ""}
    <form method="post" action="/admin/login" autocomplete="off">
    <label>Email</label><input name="email" type="email" required autocomplete="username">
    <label>Contrase\xF1a</label><input name="password" type="password" required autocomplete="current-password">
    <label>C\xF3digo de la app de autenticaci\xF3n (6 d\xEDgitos)</label><input name="code" inputmode="numeric" pattern="[0-9 ]{6,7}" required autocomplete="one-time-code">
    <p style="margin-top:20px"><button type="submit">Entrar</button></p></form>
    ${googleConfigured() ? '<p class="sub" style="text-align:center;margin:18px 0 8px">o</p><a href="/api/auth/login?next=/admin" style="text-decoration:none"><button type="button" class="sec">Entrar con Google</button></a>' : ""}
    ${googleConfigured() ? '<p style="text-align:center;margin:18px 0 0"><a href="/admin/recuperar">He olvidado la contrase\xF1a</a></p>' : ""}</div>`, { nonce, nav: false, status: error ? 401 : 200 });
}
__name(loginForm, "loginForm");
function pageRecover(res, nonce) {
  const body2 = googleConfigured() ? `<p class="sub">Entra con tu cuenta de Google y elige una contrase\xF1a nueva. Ten a mano tu app de autenticaci\xF3n.</p>
    <p style="margin:20px 0 0"><a href="/api/auth/login?next=/admin/password" style="text-decoration:none"><button type="button">Continuar con Google</button></a></p>` : '<p class="sub">La recuperaci\xF3n no est\xE1 disponible: falta configurar la entrada con Google.</p>';
  return page(res, "Recuperar contrase\xF1a", `<div class="card"><h1>Recuperar la contrase\xF1a</h1>${body2}
    <p style="text-align:center;margin:18px 0 0"><a href="/admin/login">Volver</a></p></div>`, { nonce, nav: false });
}
__name(pageRecover, "pageRecover");
function passwordForm(res, nonce, session, error, status = 200) {
  return page(res, "Nueva contrase\xF1a", `<div class="card"><h1>Nueva contrase\xF1a</h1><p class="sub">Al guardarla se cierran las dem\xE1s sesiones abiertas.</p>${error ? `<div class="flash err">${esc2(error)}</div>` : ""}
    <form method="post" action="/admin/password" autocomplete="off"><input type="hidden" name="csrf" value="${esc2(session.csrf)}">
    <input type="email" name="username" value="${esc2(session.email)}" autocomplete="username" readonly hidden>
    <label>Contrase\xF1a nueva (m\xEDnimo 12 caracteres)</label><input name="password" type="password" minlength="12" maxlength="200" required autocomplete="new-password">
    <label>Repite la contrase\xF1a</label><input name="password2" type="password" minlength="12" maxlength="200" required autocomplete="new-password">
    <label>C\xF3digo de la app de autenticaci\xF3n (6 d\xEDgitos)</label><input name="code" inputmode="numeric" pattern="[0-9 ]{6,7}" required autocomplete="one-time-code">
    <p style="margin-top:20px"><button type="submit">Guardar contrase\xF1a</button></p></form>
    <p style="text-align:center;margin:18px 0 0"><a href="/admin">Ahora no</a></p></div>`, { nonce, nav: false, status });
}
__name(passwordForm, "passwordForm");
async function handlePassword(pool2, req, res, nonce, ctx) {
  const { session, body: body2, ip } = ctx;
  if (req.method === "GET") return passwordForm(res, nonce, session);
  const key = `cambio:${session.email}`;
  if (await tooManyAttempts2(pool2, "", key)) return passwordForm(res, nonce, session, "Demasiados intentos. Espera 15 minutos.", 429);
  const pw = String(body2.password || "");
  if (pw.length < 12 || pw.length > 200 || pw !== String(body2.password2 || "")) {
    return passwordForm(res, nonce, session, "La contrase\xF1a debe tener al menos 12 caracteres y coincidir en los dos campos.", 400);
  }
  const { rows: [user] } = await pool2.query("SELECT totp_secret_enc FROM admin_users WHERE id = $1", [session.adminId]);
  const step = verifyTotp(decrypt(user.totp_secret_enc), body2.code);
  if (step === null || step <= Number(await getSetting2(pool2, "admin_totp_last", 0))) {
    await pool2.query("INSERT INTO login_attempts (ip, email, success) VALUES ($1,$2,false)", [ip, key]);
    await audit(pool2, session, "password_change_failed", {}, ip);
    return passwordForm(res, nonce, session, "C\xF3digo incorrecto o ya usado. Espera al siguiente e int\xE9ntalo de nuevo.", 400);
  }
  await setSetting(pool2, "admin_totp_last", step);
  await pool2.query("UPDATE admin_users SET password_hash = $2 WHERE id = $1", [session.adminId, hashPassword(pw)]);
  await pool2.query("UPDATE admin_sessions SET revoked_at = now() WHERE admin_id = $1 AND id <> $2 AND revoked_at IS NULL", [session.adminId, session.id]);
  await pool2.query("UPDATE diet_sessions SET revoked_at = now() WHERE owner_id = $1 AND revoked_at IS NULL", [session.adminId]);
  await audit(pool2, session, "password_changed", {}, ip);
  return redirect(res, "/admin", "m", "Contrase\xF1a cambiada.");
}
__name(handlePassword, "handlePassword");
async function handleLogin(pool2, req, res, nonce) {
  if (req.method === "GET") return loginForm(nonce, res);
  if (!sameOrigin(req)) return res.status(403).send("Origen no permitido");
  const ip = clientIp5(req);
  const email = String(req.body?.email || "").trim().toLowerCase().slice(0, 200);
  if (await tooManyAttempts2(pool2, ip, email)) return page(res, "Bloqueado", `<div class="card" style="max-width:420px;margin:40px auto"><h1>Demasiados intentos</h1><p>Espera 15 minutos antes de volver a intentarlo.</p>${googleConfigured() ? '<p><a href="/admin/recuperar">He olvidado la contrase\xF1a</a></p>' : ""}</div>`, { nonce, nav: false, status: 429 });
  const { rows } = await pool2.query("SELECT id, email, password_hash, totp_secret_enc FROM admin_users WHERE email = $1", [email]);
  const user = rows[0];
  const pwOk = verifyPassword(String(req.body?.password || ""), user?.password_hash);
  let step = null;
  if (user && pwOk) {
    step = verifyTotp(decrypt(user.totp_secret_enc), req.body?.code);
    if (step !== null) {
      const last = Number(await getSetting2(pool2, "admin_totp_last", 0));
      if (step <= last) step = null;
    }
  }
  const ok = Boolean(user && pwOk && step !== null);
  await pool2.query("INSERT INTO login_attempts (ip, email, success) VALUES ($1,$2,$3)", [ip, email, ok]);
  if (!ok) {
    await audit(pool2, null, "login_failed", { email }, ip);
    return loginForm(nonce, res, "Datos incorrectos.");
  }
  await setSetting(pool2, "admin_totp_last", step);
  await pool2.query("UPDATE admin_users SET last_login_at = now() WHERE id = $1", [user.id]);
  await startSession(pool2, req, res, user.id);
  await audit(pool2, { adminId: user.id }, "login", {}, ip);
  return redirect(res, "/admin");
}
__name(handleLogin, "handleLogin");
async function handleSetup(pool2, req, res, nonce) {
  const ip = clientIp5(req);
  const noSetup = /* @__PURE__ */ __name(() => page(res, "Alta", '<div class="card" style="max-width:420px;margin:40px auto"><h1>Enlace no v\xE1lido</h1><p>El enlace de alta ha caducado o ya se us\xF3.</p></div>', { nonce, nav: false, status: 404 }), "noSetup");
  const { rows: existing } = await pool2.query("SELECT 1 FROM admin_users LIMIT 1");
  if (existing.length) return noSetup();
  const setup = await getSetting2(pool2, "admin_setup", null);
  const token = String(req.query.t || req.body?.t || "");
  if (!setup || new Date(setup.exp) < /* @__PURE__ */ new Date() || !token || !safeEqual(sha256(token), setup.hash)) return noSetup();
  if (req.method === "POST" && !sameOrigin(req)) return res.status(403).send("Origen no permitido");
  const hidden = `<input type="hidden" name="t" value="${esc2(token)}">`;
  if (req.method === "POST" && req.body?.step === "confirm") {
    const st = readState(req.body.state);
    if (!st || st.email !== setup.email) return noSetup();
    const secret = decrypt(st.secret);
    const firstStep = verifyTotp(secret, req.body.code);
    if (firstStep === null) {
      return page(res, "Alta", setupConfirmHtml(await qr(secret, st.email), secret, req.body.state, hidden, "C\xF3digo incorrecto, prueba de nuevo."), { nonce, nav: false, status: 400 });
    }
    const { rows } = await pool2.query("INSERT INTO admin_users (email, password_hash, totp_secret_enc) VALUES ($1,$2,$3) RETURNING id", [st.email, st.ph, st.secret]);
    await pool2.query(`DELETE FROM settings WHERE key = 'admin_setup'`);
    await setSetting(pool2, "admin_totp_last", firstStep);
    await startSession(pool2, req, res, rows[0].id);
    await audit(pool2, { adminId: rows[0].id }, "admin_created", { email: st.email }, ip);
    return redirect(res, "/admin", "m", "Cuenta creada. Ya est\xE1s dentro.");
  }
  if (req.method === "POST" && req.body?.step === "password") {
    const pw = String(req.body.password || "");
    if (pw.length < 12 || pw !== String(req.body.password2 || "")) {
      return page(res, "Alta", setupPasswordHtml(hidden, "La contrase\xF1a debe tener al menos 12 caracteres y coincidir en los dos campos."), { nonce, nav: false, status: 400 });
    }
    const secret = newTotpSecret();
    const state = signState({ email: setup.email, ph: hashPassword(pw), secret: encrypt(secret) }, 15 * 6e4);
    return page(res, "Alta", setupConfirmHtml(await qr(secret, setup.email), secret, state, hidden), { nonce, nav: false });
  }
  return page(res, "Alta", setupPasswordHtml(hidden), { nonce, nav: false });
}
__name(handleSetup, "handleSetup");
var qr = /* @__PURE__ */ __name(async (secret, email) => QRCode2.toString(otpauthUrl(secret, email), { type: "svg", margin: 0 }), "qr");
var setupPasswordHtml = /* @__PURE__ */ __name((hidden, error) => `<div class="card" style="max-width:460px;margin:40px auto"><h1>Crear cuenta de administrador</h1>${error ? `<div class="flash err">${esc2(error)}</div>` : ""}
  <form method="post" action="/admin/setup" autocomplete="off">${hidden}<input type="hidden" name="step" value="password">
  <label>Contrase\xF1a (m\xEDnimo 12 caracteres)</label><input name="password" type="password" minlength="12" required autocomplete="new-password">
  <label>Repite la contrase\xF1a</label><input name="password2" type="password" minlength="12" required autocomplete="new-password">
  <p><button>Continuar</button></p></form></div>`, "setupPasswordHtml");
var setupConfirmHtml = /* @__PURE__ */ __name((svg2, secret, state, hidden, error) => `<div class="card" style="max-width:460px;margin:40px auto"><h1>Activa el segundo factor</h1>
  <p class="mut">Escanea el c\xF3digo con Google Authenticator, Microsoft Authenticator, 1Password o similar. Si no puedes escanearlo, introduce esta clave: <code>${esc2(secret)}</code></p>
  <div class="qr">${svg2}</div>${error ? `<div class="flash err">${esc2(error)}</div>` : ""}
  <form method="post" action="/admin/setup" autocomplete="off">${hidden}<input type="hidden" name="step" value="confirm"><input type="hidden" name="state" value="${esc2(state)}">
  <label>C\xF3digo de 6 d\xEDgitos que muestra la app</label><input name="code" inputmode="numeric" pattern="[0-9 ]{6,7}" required autocomplete="one-time-code">
  <p><button>Crear cuenta</button></p></form></div>`, "setupConfirmHtml");
var safe = /* @__PURE__ */ __name((promise) => promise.then((r) => r, () => null), "safe");
var csrfField = /* @__PURE__ */ __name((ctx) => `<input type="hidden" name="csrf" value="${esc2(ctx.session.csrf)}">`, "csrfField");
var postBtn = /* @__PURE__ */ __name((ctx, action2, fields, label, cls = "") => `<form method="post" action="/admin/${action2}">${csrfField(ctx)}${Object.entries(fields).map(([k, v]) => `<input type="hidden" name="${k}" value="${esc2(v)}">`).join("")}<button${cls ? ` class="${cls}"` : ""}>${label}</button></form>`, "postBtn");
function pinTile(p) {
  const parts = p.label.split(" \xB7 "), name = parts.pop(), where = parts.join(" \xB7 ");
  const key = p.href.slice("/admin/".length).split(/[/#]/)[0];
  return `<div class="pinned"><a href="${esc2(p.href)}">${icon(key)}<span>${esc2(name)}${where ? `<small>${esc2(where)}</small>` : ""}</span></a><button type="button" class="pin" aria-pressed="true" data-pin="${esc2(p.href)}" data-label="${esc2(p.label)}" title="Quitar de Inicio" aria-label="Quitar de Inicio: ${esc2(p.label)}">${icon("pin")}</button></div>`;
}
__name(pinTile, "pinTile");
async function navBadges(pool2) {
  const r = await safe(pool2.query(`SELECT count(*)::int n FROM collaborations WHERE status = 'new'`));
  return { collaborations: r?.rows[0].n || 0 };
}
__name(navBadges, "navBadges");
var configChecks = /* @__PURE__ */ __name(() => [
  ["Despliegue autom\xE1tico (Deploy Hook)", process.env.DEPLOY_HOOK_URL],
  ["Notificaciones push (claves VAPID)", process.env.VAPID_PRIVATE_KEY && process.env.VAPID_PUBLIC_KEY],
  ["Env\xEDo de emails (SMTP_USER y SMTP_PASS)", mailConfigured()],
  ["Clave de la API de YouTube (estad\xEDsticas en vivo)", process.env.YOUTUBE_API_KEY]
], "configChecks");
async function pageDashboard(pool2, ctx) {
  const pins = ctx.pins || [];
  const [v, s, n, r, d, q, live2, col, subs, mem, auto] = await Promise.all([
    pool2.query(`SELECT count(*) total, coalesce(sum(views) FILTER (WHERE NOT hidden AND yt_public),0) views, max(published_at) last,
      count(*) FILTER (WHERE NOT hidden AND NOT is_short AND yt_public AND NOT delay_hold) visible,
      count(*) FILTER (WHERE NOT hidden AND yt_public AND delay_hold) held,
      count(*) FILTER (WHERE NOT hidden AND NOT is_short AND yt_public AND coalesce(extra->>'category','') = '') uncategorized FROM videos`),
    pool2.query(`SELECT count(*) FILTER (WHERE status='active') active FROM push_subscriptions`),
    pool2.query(`SELECT count(*) FILTER (WHERE status='scheduled') pending, max(sent_at) last FROM notifications`),
    pool2.query(`SELECT * FROM sync_runs ORDER BY id DESC LIMIT 1`),
    pool2.query(`SELECT count(*) c FROM visits WHERE ts > now() - interval '7 days'`),
    pool2.query(`SELECT lower(x) term, count(*)::int sessions FROM analytics_sessions, jsonb_array_elements_text(searches) x
      WHERE ts > now() - interval '30 days' GROUP BY 1 ORDER BY 2 DESC LIMIT 200`),
    pool2.query(`SELECT title, description, slug, key_tip, extra->>'category' category FROM videos WHERE NOT hidden AND NOT is_short AND yt_public AND NOT delay_hold`),
    safe(pool2.query(`SELECT count(*)::int n FROM collaborations WHERE status = 'new'`)),
    safe(pool2.query(`SELECT count(*)::int n FROM subscribers s WHERE ${CAN_RECEIVE}`)),
    safe(pool2.query(`SELECT count(*)::int n FROM yt_members WHERE status = 'active'`)),
    safe(getConfig(pool2))
  ]);
  const run = r.rows[0], t = v.rows[0];
  const missing = searchesWithoutResults(q.rows, live2.rows);
  const fresh = col?.rows[0].n || 0;
  const todo = [
    fresh && [`<a href="/admin/collaborations">${plural(fresh, "mensaje nuevo", "mensajes nuevos")}</a> en Colaboraciones.`, "/admin/collaborations", "Leer"],
    Number(t.uncategorized) && [`<a href="/admin/videos?ver=sincat">${plural(t.uncategorized, "v\xEDdeo sin categor\xEDa", "v\xEDdeos sin categor\xEDa")}</a>: ponles una para que se sumen a su curso.`, "/admin/videos?ver=sincat", "Ver cu\xE1les"],
    Number(t.held) && [`<a href="/admin/videos?ver=retenido">${plural(t.held, "v\xEDdeo retenido", "v\xEDdeos retenidos")}</a>: sale solo al cumplirse el retraso, o ya con \xABPublicar ya\xBB.`, "/admin/videos?ver=retenido", "Verlos"],
    missing.length && [`Lo buscan en la web y no hay v\xEDdeo (30 d\xEDas): ${missing.map((m) => `<b>${esc2(m.term)}</b> (${num3(m.sessions)})`).join(", ")}.`]
  ].filter(Boolean);
  const checks = configChecks(), bad2 = checks.filter(([, ok]) => !ok).length;
  const quick = [
    ["videos", "A\xF1adir un v\xEDdeo", "Pegando su enlace de YouTube", "/admin/videos#nuevo"],
    ["emails", "Escribir un email", "A todos o a la lista del curso", "/admin/emails/editor"],
    ["subscribers", "Emails enviados", "Los que ya han salido y tus borradores", "/admin/emails#enviados"],
    ["calendar", "Calendario de emails", "Qu\xE9 sale cada d\xEDa", "/admin/emails/calendar"],
    ["messages", "Copiar un mensaje privado", "Para Instagram, TikTok\u2026", "/admin/messages"],
    ["notifications", "Enviar una notificaci\xF3n", "Aviso push a los dispositivos", "/admin/notifications"]
  ];
  return `${head("Inicio", { sub: "Lo pendiente, las cifras de hoy y los atajos a lo que m\xE1s se usa.", actions: btn("Ver la web", { href: "/", ic: "eye", sec: true, view: "capacero3d.com" }) })}${flashBox(ctx.query)}
  ${pins.length ? `<div class="card"><h2>Fijado por ti</h2><div class="quick fill">${pins.map(pinTile).join("")}</div></div>` : ""}
  <div class="card"><h2>Qu\xE9 hacer</h2>${todo.length ? `<ul class="todo">${todo.map(([text2, href, label]) => `<li><span class="t">${text2}</span>${href ? `<span class="acts"><a href="${href}">${label}</a></span>` : ""}</li>`).join("")}</ul>` : '<p class="ok" style="margin:0">Nada pendiente.</p>'}</div>
  ${kpis([
    ["Visitas, 7 d\xEDas", num3(d.rows[0].c), "a la web", "/admin/stats"],
    subs && ["Reciben emails", num3(subs.rows[0].n), "suscriptores", "/admin/subscribers"],
    mem && ["Miembros activos", num3(mem.rows[0].n), "del canal", "/admin/members"],
    ["V\xEDdeos en la web", num3(t.visible), `de ${num3(t.total)} guardados`, "/admin/videos"],
    ["Visualizaciones", num3(t.views), "en YouTube", "/admin/stats"],
    ["Avisos push", num3(s.rows[0].active), "dispositivos", "/admin/notifications"]
  ])}
  <div class="card"><h2>Atajos</h2><div class="quick">${quick.map(([ic, label, note, href]) => `<a href="${href}">${icon(ic)}<span>${label}<small>${note}</small></span></a>`).join("")}</div>
    <p class="mut" style="margin:12px 0 0">Para tener aqu\xED arriba cualquier otra cosa, pulsa la chincheta <span class="pin" style="opacity:1;margin:-6px 0;cursor:default">${icon("pin")}</span> que hay junto al t\xEDtulo de cada pantalla y de cada bloque.</p></div>
  <div class="cols"><div class="card"><h2>Estado</h2><ul class="state">
    <li class="${!run ? "off" : run.status === "ok" ? "" : "no"}"><span>Sincronizaci\xF3n con YouTube: ${run ? `${fmtDate(run.started_at)} \xB7 <span class="${run.status === "ok" ? "ok" : "bad"}">${esc2(run.status)}</span> \xB7 ${run.new_videos ?? 0} nuevos \xB7 ${run.updated_videos ?? 0} actualizados${run.error ? `<br><span class="bad">${esc2(run.error)}</span>` : ""}` : "a\xFAn no se ha ejecutado."}<div class="mut">\xDAltimo v\xEDdeo publicado: ${fmtDate(t.last)}</div></span></li>
    ${auto ? `<li class="${auto.on ? "" : "off"}"><span>Newsletter autom\xE1tica: ${auto.on ? '<span class="ok">activada</span>' : "apagada"} \xB7 <a href="/admin/emails">ver env\xEDos</a></span></li>` : ""}
    <li class="${Number(n.rows[0].pending) ? "" : "off"}"><span>Notificaciones push: ${plural(n.rows[0].pending, "programada", "programadas")}<div class="mut">\xDAltima enviada: ${fmtDate(n.rows[0].last)}</div></span></li></ul></div>
  <div class="card"><h2>Estado de la configuraci\xF3n</h2><ul class="state">${checks.map(([l, ok]) => `<li${ok ? "" : ' class="no"'}><span>${esc2(l)}${ok ? "" : ' <span class="bad">\xB7 falta</span>'}</span></li>`).join("")}</ul>
    ${bad2 ? '<p class="mut" style="margin:10px 0 0">Lo que falta se a\xF1ade en Cloudflare, como secreto del Worker.</p>' : ""}</div></div>`;
}
__name(pageDashboard, "pageDashboard");
var VIDEO_VIEWS = { web: "En la web", retenido: "Retenidos", sincat: "Sin categor\xEDa", oculto: "Ocultos", nopublico: "No p\xFAblicos en YouTube", destacado: "Destacados" };
async function pageVideos(pool2, ctx) {
  const { rows } = await pool2.query(`SELECT youtube_id, slug, title, published_at, views, hidden, is_featured, is_scheduled, is_short, extra->>'category' AS category, key_tip, delay_hold, yt_public FROM videos ORDER BY published_at DESC NULLS LAST LIMIT 300`);
  const cats = (await pool2.query(`SELECT DISTINCT extra->>'category' c FROM videos WHERE extra->>'category' IS NOT NULL ORDER BY 1`)).rows.map((r) => r.c);
  const csrf = esc2(ctx.session.csrf);
  const ver = ctx.query.ver in VIDEO_VIEWS ? ctx.query.ver : "";
  const live2 = /* @__PURE__ */ __name((v) => !v.hidden && v.yt_public && !v.delay_hold && !v.is_short, "live");
  const marks = /* @__PURE__ */ __name((v) => [live2(v) && "web", v.hidden && "oculto", !v.yt_public && "nopublico", v.delay_hold && !v.hidden && v.yt_public && "retenido", !v.category && "sincat", v.is_featured && "destacado", v.category && `c:${v.category}`].filter(Boolean), "marks");
  const count2 = /* @__PURE__ */ __name((k) => rows.filter((v) => marks(v).includes(k)).length, "count");
  const post = /* @__PURE__ */ __name((v, action2, extra, label, cls) => `<form method="post" action="/admin/videos/${action2}"><input type="hidden" name="csrf" value="${csrf}"><input type="hidden" name="id" value="${esc2(v.youtube_id)}">${extra}<button${cls ? ` class="${cls}"` : ""}>${label}</button></form>`, "post");
  return `${head("V\xEDdeos", { sub: `${num3(count2("web"))} en la web de ${num3(rows.length)} guardados. Los nuevos del canal entran solos; aqu\xED se les pone categor\xEDa, se ocultan o se adelantan.`, actions: btn("A\xF1adir v\xEDdeo", { open: "nuevo", ic: "plus" }) })}${flashBox(ctx.query)}
  <details class="card pop" id="nuevo"><summary>A\xF1adir un v\xEDdeo pegando el enlace</summary>
  <form class="form" method="post" action="/admin/videos/add"><input type="hidden" name="csrf" value="${csrf}">
    <label>Enlace de YouTube</label><input name="url" required placeholder="https://www.youtube.com/watch?v=..." autocomplete="off">
    <div class="row"><div><label>Categor\xEDa</label><select name="category"><option value="">(sin categor\xEDa)</option>${cats.map((c) => `<option>${esc2(c)}</option>`).join("")}</select></div>
    <div><label>Consejo clave (opcional)</label><input name="tip" maxlength="300"></div></div>
    <div class="chk"><input type="checkbox" name="notify" id="n" checked><label for="n" style="margin:0;color:inherit">Avisar a los suscriptores cuando la p\xE1gina est\xE9 publicada</label></div>
    <button>A\xF1adir v\xEDdeo</button></form>
    <p class="mut">Se leen los datos del v\xEDdeo, se guarda en la base, se regenera la web y se programa el aviso.</p></details>
  <div class="card scroll"><div class="filters" data-list="vids" style="margin-top:0"><input type="search" placeholder="Buscar por t\xEDtulo" aria-label="Buscar">
    <select aria-label="Estado"><option value="">Todos los estados</option>${Object.entries(VIDEO_VIEWS).map(([k, l]) => `<option value="${k}"${k === ver ? " selected" : ""}>${l} (${num3(count2(k))})</option>`).join("")}</select>
    <select aria-label="Categor\xEDa"><option value="">Todas las categor\xEDas</option>${cats.map((c) => `<option value="${esc2(`c:${c}`)}">${esc2(c)}</option>`).join("")}</select><span class="mut" data-count></span></div>
  <table class="rows" id="vids"><tr><th>V\xEDdeo</th><th>Publicado</th><th class="num">Vistas</th><th></th></tr>
  ${rows.map((v) => `<tr data-row="|${esc2(marks(v).join("|"))}|" data-find="${esc2(`${v.title} ${v.category || ""}`)}"><td style="min-width:240px"><a class="t" href="/video/${esc2(v.slug)}" ${VIEW}>${esc2(v.title)}</a>
    <div class="tags"><span class="tag">${esc2(v.category || "Sin categor\xEDa")}</span>${v.hidden ? '<span class="tag bad">Oculto</span>' : ""}${v.yt_public ? "" : '<span class="tag bad">No p\xFAblico en YouTube</span>'}${v.delay_hold ? '<span class="tag warn">Retenido</span>' : ""}${v.is_scheduled ? '<span class="tag">Programado</span>' : ""}${v.is_featured ? '<span class="tag ok">\u2605 Destacado</span>' : ""}</div>
    <details style="margin-top:8px"><summary class="mut" style="cursor:pointer">Editar categor\xEDa y consejo</summary>
    <form method="post" action="/admin/videos/edit" style="max-width:420px"><input type="hidden" name="csrf" value="${csrf}"><input type="hidden" name="id" value="${esc2(v.youtube_id)}">
    <label>Categor\xEDa</label><select name="category"><option value="">(sin categor\xEDa)</option>${cats.map((c) => `<option${c === v.category ? " selected" : ""}>${esc2(c)}</option>`).join("")}</select>
    <label>Consejo clave</label><textarea name="tip" rows="3" maxlength="1000">${esc2(v.key_tip || "")}</textarea>
    <p><button>Guardar</button></p></form></details></td>
    <td class="mut" data-l="Publicado" data-s="${v.published_at ? new Date(v.published_at).getTime() : ""}" style="white-space:nowrap">${fmtDay(v.published_at)}</td><td class="num" data-l="Vistas">${num3(v.views)}</td>
    <td><div class="acts">${v.delay_hold && !v.hidden && v.yt_public && !v.is_scheduled ? post(v, "release", "", "Publicar ya", "main") : ""}
    ${post(v, "toggle", '<input type="hidden" name="field" value="hidden">', v.hidden ? "Mostrar" : "Ocultar")}
    ${post(v, "toggle", '<input type="hidden" name="field" value="is_featured">', v.is_featured ? "Quitar destacado" : "\u2606 Destacar")}</div></td></tr>`).join("") || '<tr><td colspan="4" class="mut">Todav\xEDa no hay v\xEDdeos.</td></tr>'}
  </table></div>
  <details class="card"><summary>Qu\xE9 significa cada estado</summary>
    <p><b>No p\xFAblico en YouTube</b>: no sale en la web; vuelve solo si lo haces p\xFAblico.</p>
    <p><b>Retenido</b>: sale al cumplirse el retraso de <a href="/admin/settings">Ajustes</a> o al pulsar \xABPublicar ya\xBB.</p>
    <p><b>Sin categor\xEDa</b>: la web lo pone en \xABBambu Studio\xBB.</p>
    <p style="margin-bottom:0"><b>Oculto</b>: lo has quitado t\xFA de la web; vuelve con \xABMostrar\xBB.</p></details>`;
}
__name(pageVideos, "pageVideos");
async function pageNotifications(pool2, ctx) {
  await processDueNotifications(pool2).catch(() => {
  });
  const [subs, list] = await Promise.all([
    pool2.query(`SELECT count(*) FILTER (WHERE status='active') active, count(*) total FROM push_subscriptions`),
    pool2.query(`SELECT * FROM notifications ORDER BY id DESC LIMIT 50`)
  ]);
  const csrf = esc2(ctx.session.csrf);
  const enabled = asBool(await getSetting2(pool2, "notifications_enabled", false));
  const STATUS2 = { draft: "borrador", scheduled: "programada", sending: "enviando", sent: "enviada", failed: "fall\xF3", cancelled: "cancelada" };
  return `${head("Notificaciones push", { sub: "Avisos que llegan al navegador o al m\xF3vil de quien los activ\xF3 en la web. No son emails: esos est\xE1n en Newsletter." })}${flashBox(ctx.query)}
  ${enabled ? "" : '<div class="flash err">Las notificaciones est\xE1n desactivadas en <a href="/admin/settings">Ajustes</a>: no se enviar\xE1 nada.</div>'}
  ${kpis([["Dispositivos activos", num3(subs.rows[0].active)], ["Registrados en total", num3(subs.rows[0].total)], ["Programadas", num3(list.rows.filter((x) => x.status === "scheduled").length)]])}
  <div class="card"><h2>Enviar una notificaci\xF3n</h2>
  <form class="form" method="post" action="/admin/notifications/send"><input type="hidden" name="csrf" value="${csrf}">
    <label>T\xEDtulo</label><input name="title" required maxlength="80"><label>Mensaje</label><textarea name="body" rows="3" required maxlength="200"></textarea>
    <label>Enlace al pulsar (ruta de la web)</label><input name="url" value="/" maxlength="300">
    <div class="row"><div><label>Cu\xE1ndo</label><select name="when"><option value="now">Ahora</option><option value="later">Programar\u2026</option></select></div>
    <div><label>Fecha y hora (hora de Madrid, solo si programas)</label><input name="at" type="datetime-local"></div></div>
    <p><button>Enviar</button></p></form></div>
  <div class="card scroll"><h2>Historial</h2><table class="rows"><tr><th>Aviso</th><th>Estado</th><th>Fecha</th><th>Enviados</th></tr>
  ${list.rows.map((x) => `<tr><td><b>${esc2(x.title)}</b><div class="mut">${esc2(x.body)}</div><div class="mut">${esc2(x.url)}</div></td><td><span class="tag${x.status === "sent" ? " ok" : x.status === "failed" ? " bad" : x.status === "scheduled" ? " warn" : ""}">${STATUS2[x.status] || esc2(x.status)}</span>${x.status === "scheduled" ? ` <form class="inline" method="post" action="/admin/notifications/cancel"><input type="hidden" name="csrf" value="${csrf}"><input type="hidden" name="id" value="${x.id}"><button class="link">cancelar</button></form>` : ""}</td>
    <td class="mut" data-l="Fecha">${fmtDate(x.sent_at || x.scheduled_for || x.created_at)}</td><td data-l="Enviados">${x.status === "sent" ? `${num3(x.sent_count)} (${num3(x.failed_count)} fallos)` : "\u2014"}</td></tr>`).join("") || '<tr><td colspan="4" class="mut">Todav\xEDa no hay avisos.</td></tr>'}
  </table></div>
  <details class="card"><summary>Recibir los avisos en este dispositivo</summary><p class="mut">Registra este navegador como suscriptor de prueba, para ver c\xF3mo llegan.</p>
    <button id="sub" class="sec" type="button">Activar en este dispositivo</button> <span id="subst" class="mut"></span></details>`;
}
__name(pageNotifications, "pageNotifications");
var SUBSCRIBE_JS = /* @__PURE__ */ __name((csrf, vapid) => `
const b=document.getElementById('sub'),st=document.getElementById('subst');
const key=${JSON.stringify(vapid)};
function u8(s){const p='='.repeat((4-s.length%4)%4),r=atob((s+p).replace(/-/g,'+').replace(/_/g,'/'));return Uint8Array.from(r,c=>c.charCodeAt(0));}
b&&b.addEventListener('click',async()=>{try{
 if(!key){st.textContent='Faltan las claves VAPID en el servidor.';return;}
 if(!('serviceWorker' in navigator)||!('PushManager' in window)){st.textContent='Este navegador no admite push.';return;}
 if(await Notification.requestPermission()!=='granted'){st.textContent='Permiso denegado.';return;}
 const reg=await navigator.serviceWorker.register('/sw.js',{scope:'/'});await navigator.serviceWorker.ready;
 let sub=await reg.pushManager.getSubscription();if(sub)await sub.unsubscribe();
 sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:u8(key)});
 const r=await fetch('/admin/push/subscribe',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF':${JSON.stringify(csrf)}},body:JSON.stringify(sub.toJSON())});
 st.textContent=r.ok?'Dispositivo activado \u2714':'Error al registrar ('+r.status+')';
}catch(e){st.textContent='Error: '+e.message;}});`, "SUBSCRIBE_JS");
async function pageStats(pool2) {
  const [tot, top, subs, vis] = await Promise.all([
    pool2.query(`SELECT coalesce(sum(views),0) v, coalesce(sum(likes),0) l, coalesce(sum(comments),0) c FROM videos WHERE NOT hidden AND yt_public`),
    pool2.query(`SELECT title, slug, views, likes, comments FROM videos WHERE NOT hidden AND yt_public ORDER BY views DESC LIMIT 10`),
    pool2.query(`SELECT count(*) FILTER (WHERE status = 'active') active FROM push_subscriptions`),
    pool2.query(`SELECT date_trunc('day', ts) d, count(*) c, count(DISTINCT visitor_id) u FROM visits WHERE ts > now() - interval '14 days' GROUP BY 1 ORDER BY 1 DESC`)
  ]);
  const more = [
    ["stats", "Panel completo de la web", "Visitas, b\xFAsquedas, pa\xEDses y v\xEDdeos", "/estadisticas", true],
    ["emails", "Emails", "Aperturas, clics y bajas", "/admin/emails/stats"],
    ["subscribers", "Enlace de la gu\xEDa", "Qui\xE9n lo pulsa y hasta d\xF3nde llega", "/admin/emails/guide"],
    ["subscribers", "Qu\xE9 hacen en la web", "Qu\xE9 ven y qu\xE9 tocan los que se apuntan", "/admin/emails/web"],
    ["messages", "Enlace para hacerse miembro", "Pulsaciones por red social", "/admin/messages#pulsaciones"]
  ];
  return `${head("Estad\xEDsticas", { sub: "Resumen del canal y de la web. Cada apartado guarda adem\xE1s sus propias cifras." })}
  <div class="card"><h2>Todas las estad\xEDsticas</h2><div class="quick two">${more.map(([ic, label, note, href, view]) => `<a href="${href}"${view ? ` ${VIEW} data-title="${label}"` : ""}>${icon(ic)}<span>${label}<small>${note}</small></span></a>`).join("")}</div></div>
  ${kpis([["Visualizaciones", num3(tot.rows[0].v), "en YouTube"], ["Me gusta", num3(tot.rows[0].l)], ["Comentarios", num3(tot.rows[0].c)], ["Visitas, 14 d\xEDas", num3(vis.rows.reduce((a, x) => a + Number(x.c), 0)), "a la web"], ["Avisos push", num3(subs.rows[0].active), "dispositivos activos"]])}
  <div class="card scroll"><h2>V\xEDdeos m\xE1s vistos</h2><table><tr><th>V\xEDdeo</th><th class="num">Vistas</th><th class="num">Me gusta</th><th class="num">Comentarios</th></tr>
  ${top.rows.map((x) => `<tr><td><a class="t" href="/video/${esc2(x.slug)}" ${VIEW}>${esc2(x.title)}</a></td><td class="num">${num3(x.views)}</td><td class="num">${num3(x.likes)}</td><td class="num">${num3(x.comments)}</td></tr>`).join("")}</table></div>
  <div class="card scroll"><h2>Visitas a la web (14 d\xEDas)</h2><table><tr><th>D\xEDa</th><th class="num">Visitas</th><th class="num">Visitantes</th></tr>${vis.rows.map((x) => `<tr><td data-s="${new Date(x.d).getTime()}">${fmtDay(x.d)}</td><td class="num">${num3(x.c)}</td><td class="num">${num3(x.u)}</td></tr>`).join("") || '<tr><td colspan="3" class="mut">Todav\xEDa no hay visitas registradas.</td></tr>'}</table></div>`;
}
__name(pageStats, "pageStats");
async function pageSettings(pool2, ctx) {
  const notif = asBool(await getSetting2(pool2, "notifications_enabled", false));
  const auto = asBool(await getSetting2(pool2, "auto_notify_new_video", false));
  const interval = Number(await getSetting2(pool2, "sync_interval_minutes", 360)) || 360;
  const delayDays = await getDelayDays(pool2);
  const held = Number((await pool2.query(`SELECT count(*) c FROM videos WHERE delay_hold AND NOT hidden AND yt_public`)).rows[0].c);
  const runs = (await pool2.query(`SELECT * FROM sync_runs ORDER BY id DESC LIMIT 15`)).rows;
  const csrf = esc2(ctx.session.csrf);
  return `${head("Ajustes", { sub: "C\xF3mo se sincroniza la web con YouTube, los avisos y la seguridad del panel." })}${flashBox(ctx.query)}
  <div class="card"><h2>Sincronizaci\xF3n con YouTube</h2><p class="mut">Busca v\xEDdeos nuevos del canal y actualiza estad\xEDsticas de forma autom\xE1tica con la frecuencia que elijas.</p>
    <form class="form" method="post" action="/admin/settings/sync-interval"><input type="hidden" name="csrf" value="${csrf}"><label>Frecuencia de la b\xFAsqueda autom\xE1tica</label>
      <select name="minutes">${SYNC_INTERVALS.map(([m, l]) => `<option value="${m}"${m === interval ? " selected" : ""}>${l}</option>`).join("")}</select>
      <p style="margin-top:14px"><button>Guardar frecuencia</button></p></form>
    <hr>
    <div class="acts left"><form method="post" action="/admin/sync"><input type="hidden" name="csrf" value="${csrf}"><button>Sincronizar ahora</button></form>
    <form method="post" action="/admin/deploy"><input type="hidden" name="csrf" value="${csrf}"><button>Regenerar la web ahora</button></form></div>
    <details style="margin-top:16px"><summary class="mut" style="cursor:pointer">\xDAltimas sincronizaciones</summary><div class="scroll"><table><tr><th>Inicio</th><th>Origen</th><th>Estado</th><th>Nuevos</th><th>Error</th></tr>
    ${runs.map((x) => `<tr><td>${fmtDate(x.started_at)}</td><td>${esc2(x.source)}</td><td class="${x.status === "ok" ? "ok" : "bad"}">${esc2(x.status)}</td><td>${x.new_videos ?? "\u2014"}</td><td>${esc2(x.error || "")}</td></tr>`).join("") || '<tr><td colspan="5" class="mut">A\xFAn no se ha ejecutado.</td></tr>'}</table></div></details></div>
  <div class="card"><h2>Retraso de v\xEDdeos nuevos</h2><p class="mut">Un v\xEDdeo nuevo de YouTube aparece en la web pasados estos d\xEDas desde su fecha de publicaci\xF3n (si publicas hoy, entra dentro de ese n\xFAmero de d\xEDas). Solo afecta a los v\xEDdeos nuevos detectados por la sincronizaci\xF3n; los que ya est\xE1n en la web no cambian. Al guardar, se aplica al momento a los v\xEDdeos retenidos.</p>
    <form class="form" method="post" action="/admin/settings/delay"><input type="hidden" name="csrf" value="${csrf}"><label>D\xEDas de retraso (0 = aparece de inmediato)</label>
      <input name="days" type="number" min="0" max="${MAX_DELAY_DAYS}" step="1" value="${delayDays}" required>
      <p class="mut">Ahora mismo hay ${held} v\xEDdeo${held === 1 ? "" : "s"} retenido${held === 1 ? "" : "s"} (en la lista de <a href="/admin/videos?ver=retenido">V\xEDdeos</a> llevan la etiqueta \xABRetenido\xBB).</p>
      <p style="margin-top:14px"><button>Guardar retraso</button></p></form></div>
  <div class="card"><h2>Notificaciones push</h2><form method="post" action="/admin/settings"><input type="hidden" name="csrf" value="${csrf}">
    <div class="chk"><input type="checkbox" name="notifications_enabled" id="a" ${notif ? "checked" : ""}><label for="a" style="margin:0;color:inherit">Notificaciones activadas</label></div>
    <div class="chk"><input type="checkbox" name="auto_notify_new_video" id="b" ${auto ? "checked" : ""}><label for="b" style="margin:0;color:inherit">Avisar autom\xE1ticamente de cada v\xEDdeo nuevo que detecte la sincronizaci\xF3n</label></div>
    <button>Guardar</button></form></div>
  <div class="card"><h2>Otros ajustes</h2><p class="mut">Est\xE1n junto a lo que cambian.</p><div class="quick">
    <a href="/admin/emails/calendar#ajustes">${icon("calendar")}<span>Newsletter<small>D\xEDas, hora, tope semanal y pausas</small></span></a>
    <a href="/admin/tools">${icon("tools")}<span>Herramientas<small>Qui\xE9n puede usar cada una</small></span></a>
    <a href="/admin/members">${icon("members")}<span>Miembros<small>Conexi\xF3n con el canal e invitados</small></span></a></div></div>
  <div class="card"><h2>Estado de la configuraci\xF3n</h2><ul class="state">${configChecks().map(([l, ok]) => `<li${ok ? "" : ' class="no"'}><span>${esc2(l)}${ok ? "" : ' <span class="bad">\xB7 falta</span>'}</span></li>`).join("")}</ul></div>
  <div class="card"><h2>Seguridad</h2><p class="mut">Sesi\xF3n de ${esc2(ctx.session.email)}. Cada dispositivo pide entrar de nuevo a los ${SESSION_DAYS2} d\xEDas.</p>
    <div class="acts left"><a href="/admin/password">Cambiar la contrase\xF1a</a><a href="/admin/audit">Ver la auditor\xEDa</a>
    <form method="post" action="/admin/logout-all"><input type="hidden" name="csrf" value="${csrf}"><button class="del">Cerrar todas las sesiones</button></form></div></div>`;
}
__name(pageSettings, "pageSettings");
async function pageModels(pool2, ctx) {
  const { rows } = await pool2.query("SELECT * FROM models ORDER BY sort_order, id");
  const csrf = esc2(ctx.session.csrf);
  const editId = parseInt(ctx.query.edit, 10) || 0;
  const m = rows.find((r) => r.id == editId) || { id: "", sort_order: rows.length ? Math.max(...rows.map((r) => r.sort_order)) + 1 : 1, name: "", link: "https://makerworld.com/es/models/", description: "", tag: "\u2728 NUEVO", button_text: "IR A DISE\xD1O", price: "0", show_price: false, carousel_interval: 3500, images: [] };
  return `${head("Modelos", { sub: "Los modelos de MakerWorld que salen en la portada, en el orden que les des.", actions: btn("A\xF1adir modelo", { open: "nuevo", ic: "plus" }) })}${flashBox(ctx.query)}
  <details class="card pop" id="nuevo"${m.id ? " open" : ""}><summary>${m.id ? `Editar \xAB${esc2(m.name)}\xBB` : "A\xF1adir un modelo"}</summary>
  <form class="form" method="post" action="/admin/models/save"><input type="hidden" name="csrf" value="${csrf}"><input type="hidden" name="id" value="${esc2(m.id)}">
    <div class="row"><div><label>Nombre</label><input name="name" required maxlength="150" value="${esc2(m.name)}"></div><div><label>Orden</label><input name="sort_order" type="number" value="${esc2(m.sort_order)}"></div></div>
    <label>Enlace al modelo</label><input name="link" required maxlength="400" value="${esc2(m.link)}">
    <label>Descripci\xF3n</label><textarea name="description" rows="3" maxlength="600">${esc2(m.description)}</textarea>
    <div class="row"><div><label>Etiqueta</label><input name="tag" maxlength="40" value="${esc2(m.tag)}"></div><div><label>Texto del bot\xF3n</label><input name="button_text" maxlength="40" value="${esc2(m.button_text)}"></div>
    <div><label>Precio</label><input name="price" maxlength="20" value="${esc2(m.price)}"></div><div><label>Segundos por imagen</label><input name="interval" type="number" step="0.5" min="2.5" value="${esc2(m.carousel_interval / 1e3)}"></div></div>
    <div class="chk"><input type="checkbox" name="show_price" id="sp" ${m.show_price ? "checked" : ""}><label for="sp" style="margin:0;color:inherit">Mostrar precio</label></div>
    <label>Im\xE1genes (una URL por l\xEDnea, m\xE1ximo 10)</label><textarea name="images" rows="5">${esc2((m.images || []).join("\n"))}</textarea>
    <p><button>Guardar</button> ${m.id ? '<a href="/admin/models" style="color:var(--mut);margin-left:10px">cancelar</a>' : ""}</p></form></details>
  <div class="card scroll"><table class="rows"><tr><th>Orden</th><th>Modelo</th><th></th></tr>
  ${rows.map((r) => `<tr><td class="mut" data-l="Orden" style="width:70px">${r.sort_order}</td><td><b>${esc2(r.name)}</b>${r.active ? "" : ' <span class="tag bad">Oculto</span>'}<div class="mut">${plural((r.images || []).length, "imagen", "im\xE1genes")} \xB7 <a href="${esc2(r.link)}" target="_blank" rel="noopener" style="color:inherit">${esc2(r.link)}</a></div></td>
    <td><div class="acts"><a href="/admin/models?edit=${r.id}#nuevo">Editar</a>${postBtn(ctx, "models/toggle", { id: r.id }, r.active ? "Ocultar" : "Mostrar")}${postBtn(ctx, "models/delete", { id: r.id }, "Borrar", "del")}</div></td></tr>`).join("") || '<tr><td colspan="3" class="mut">Sin modelos. A\xF1ade el primero con el bot\xF3n de arriba.</td></tr>'}
  </table></div>`;
}
__name(pageModels, "pageModels");
async function pageCollaborations(pool2, ctx) {
  const show = ["new", "read", "archived"].includes(ctx.query.s) ? ctx.query.s : "new";
  const [counts, list] = await Promise.all([
    pool2.query(`SELECT status, count(*)::int n FROM collaborations GROUP BY status`),
    pool2.query(`SELECT * FROM collaborations WHERE status = $1 ORDER BY created_at DESC, id DESC LIMIT 200`, [show])
  ]);
  const n = Object.fromEntries(counts.rows.map((r) => [r.status, r.n]));
  const tab = /* @__PURE__ */ __name((s, l) => `<a href="/admin/collaborations?s=${s}"${s === show ? ' class="on" aria-current="page"' : ""}>${l} (${num3(n[s])})</a>`, "tab");
  const move = /* @__PURE__ */ __name((id, status, label) => postBtn(ctx, "collaborations/status", { id, status, s: show }, label), "move");
  return `${head("Colaboraciones", { sub: "Los mensajes que llegan desde el formulario de colaboraci\xF3n de la web." })}
  <div class="tabs">${tab("new", "Nuevos")}${tab("read", "Le\xEDdos")}${tab("archived", "Archivados")}</div>${flashBox(ctx.query)}
  ${list.rows.map((r) => `<div class="card" data-loose><div class="mut">${fmtDate(r.created_at)} \xB7 ${esc2(r.kind || "Sin tipo")}</div>
    <h2 style="margin:4px 0 10px">${esc2(r.name)} <span class="mut" style="font-weight:500">\xB7 ${esc2(r.email)}</span></h2>
    <div style="white-space:pre-wrap;overflow-wrap:anywhere;margin-bottom:14px">${esc2(r.message)}</div>
    <div class="acts left"><a href="mailto:${esc2(r.email)}">Responder por email</a>${r.status !== "read" ? move(r.id, "read", "Marcar le\xEDdo") : ""}${r.status !== "new" ? move(r.id, "new", "Marcar nuevo") : ""}${r.status !== "archived" ? move(r.id, "archived", "Archivar") : ""}</div></div>`).join("") || `<div class="card mut">${show === "new" ? "No hay mensajes nuevos." : "No hay mensajes."}</div>`}`;
}
__name(pageCollaborations, "pageCollaborations");
async function pageAudit(pool2) {
  const { rows } = await pool2.query(`SELECT * FROM audit_log ORDER BY id DESC LIMIT 100`);
  return `${head("Auditor\xEDa", { sub: "Las \xFAltimas 100 acciones hechas en el panel, con su fecha y desde d\xF3nde." })}<div class="card scroll"><table class="rows"><tr><th>Fecha</th><th>Acci\xF3n</th><th>Detalle</th><th>IP</th></tr>
  ${rows.map((r) => `<tr><td style="white-space:nowrap">${fmtDate(r.ts)}</td><td>${esc2(r.action)}</td><td class="mut" style="overflow-wrap:anywhere">${esc2(JSON.stringify(r.detail))}</td><td class="mut" data-l="IP">${esc2(r.ip)}</td></tr>`).join("") || '<tr><td colspan="4" class="mut">Todav\xEDa no hay acciones registradas.</td></tr>'}</table></div>`;
}
__name(pageAudit, "pageAudit");
async function addVideo(pool2, ctx) {
  const id = extractYoutubeId(ctx.body.url);
  if (!id) return ["e", "No reconozco ese enlace de YouTube."];
  if ((await pool2.query("SELECT 1 FROM videos WHERE youtube_id = $1", [id])).rowCount) return ["e", "Ese v\xEDdeo ya est\xE1 en la web."];
  let meta;
  try {
    meta = await fetchVideoById(id);
  } catch (err) {
    return ["e", `No pude leer el v\xEDdeo en YouTube: ${err.message}`];
  }
  if (!meta) return ["e", "YouTube no devuelve datos de ese v\xEDdeo (\xBFes privado, oculto o no existe?). La web solo muestra v\xEDdeos p\xFAblicos."];
  if (meta.isShort) return ["e", "Ese v\xEDdeo es un Short (un v\xEDdeo vertical de hasta 3 minutos); la web solo muestra v\xEDdeos largos."];
  const slug = await insertVideo(pool2, meta, { source: "admin", category: String(ctx.body.category || "").slice(0, 80) || null, keyTip: String(ctx.body.tip || "").slice(0, 300) || null });
  if (!slug) return ["e", "Ese v\xEDdeo ya estaba guardado."];
  const deployed = await triggerDeploy();
  let extra = "";
  if (ctx.body.notify === "on" && asBool(await getSetting2(pool2, "notifications_enabled", false))) {
    await pool2.query(
      `INSERT INTO notifications (kind, title, body, url, status, scheduled_for, youtube_id, created_by) VALUES ('new_video',$1,$2,$3,'scheduled', now() + interval '5 minutes',$4,$5)`,
      ["Nuevo v\xEDdeo en Capa Cero 3D", meta.title, `/video/${slug}`, id, ctx.session.adminId]
    );
    extra = " Aviso programado para dentro de 5 minutos.";
  } else if (ctx.body.notify === "on") extra = " El aviso no se program\xF3 porque las notificaciones est\xE1n desactivadas en Ajustes.";
  await audit(pool2, ctx.session, "video_added", { id, slug, deployed }, ctx.ip);
  return ["m", deployed ? `A\xF1adido \xAB${meta.title}\xBB. La web se est\xE1 regenerando (1-2 minutos).${extra}` : `A\xF1adido \xAB${meta.title}\xBB. Falta configurar el Deploy Hook: la p\xE1gina saldr\xE1 en el pr\xF3ximo despliegue autom\xE1tico.${extra}`];
}
__name(addVideo, "addVideo");
var ACCESS = makeAccessAdmin({ esc: esc2, fmtDate, num: num3, flashBox, audit });
var NEWSLETTER = makeNewsletterAdmin({ esc: esc2, fmtDate, num: num3, flashBox, audit });
var MESSAGES = makeMessagesAdmin({ esc: esc2, num: num3, flashBox, audit });
var CAMPAIGNS = makeCampaignsAdmin({ esc: esc2, num: num3, flashBox, audit });
var SUBSCRIBERS = makeSubscribersAdmin({ esc: esc2, fmtDate, num: num3, flashBox, audit });
var POST_ACTIONS = {
  ...CAMPAIGNS.actions,
  ...ACCESS.actions,
  ...NEWSLETTER.actions,
  ...SUBSCRIBERS.actions,
  ...MESSAGES.actions,
  async "collaborations/status"(pool2, ctx) {
    const back = `/admin/collaborations?s=${["new", "read", "archived"].includes(ctx.body.s) ? ctx.body.s : "new"}`;
    const id = parseInt(ctx.body.id, 10);
    if (!Number.isInteger(id) || !["new", "read", "archived"].includes(ctx.body.status)) return [back, "e", "Petici\xF3n no v\xE1lida."];
    await pool2.query("UPDATE collaborations SET status = $2 WHERE id = $1", [id, ctx.body.status]);
    return [back, "m", "Guardado."];
  },
  async "videos/add"(pool2, ctx) {
    return ["/admin/videos", ...await addVideo(pool2, ctx)];
  },
  async "videos/toggle"(pool2, ctx) {
    const field = { hidden: "hidden", is_featured: "is_featured" }[ctx.body.field];
    if (!field || !/^[A-Za-z0-9_-]{11}$/.test(String(ctx.body.id))) return ["/admin/videos", "e", "Petici\xF3n no v\xE1lida."];
    await pool2.query(`UPDATE videos SET ${field} = NOT ${field}, updated_at = now() WHERE youtube_id = $1`, [ctx.body.id]);
    await audit(pool2, ctx.session, "video_toggle", { id: ctx.body.id, field }, ctx.ip);
    const deployed = await triggerDeploy();
    return ["/admin/videos", "m", deployed ? "Guardado. La web se est\xE1 regenerando." : "Guardado. Se ver\xE1 en el pr\xF3ximo despliegue."];
  },
  async "videos/release"(pool2, ctx) {
    const id = String(ctx.body.id);
    if (!/^[A-Za-z0-9_-]{11}$/.test(id)) return ["/admin/videos", "e", "Petici\xF3n no v\xE1lida."];
    const rel = await releaseVideo(pool2, id);
    if (!rel) return ["/admin/videos", "e", "Ese v\xEDdeo no est\xE1 retenido o no es p\xFAblico."];
    await audit(pool2, ctx.session, "video_released", { id, slug: rel.slug, deployed: rel.deployTriggered, notificationsQueued: rel.notificationsQueued }, ctx.ip);
    return ["/admin/videos", "m", `Publicado \xAB${rel.title}\xBB. ${rel.deployTriggered ? "La web se est\xE1 regenerando (1-2 minutos)." : "Se ver\xE1 en el pr\xF3ximo despliegue."}${rel.notificationsQueued ? " Aviso a los suscriptores programado para dentro de 5 minutos." : ""}`];
  },
  async "videos/edit"(pool2, ctx) {
    const id = String(ctx.body.id), category = String(ctx.body.category || "").trim(), tip = String(ctx.body.tip || "").trim().slice(0, 1e3);
    if (!/^[A-Za-z0-9_-]{11}$/.test(id)) return ["/admin/videos", "e", "Petici\xF3n no v\xE1lida."];
    if (category && !(await pool2.query(`SELECT 1 FROM videos WHERE extra->>'category' = $1 LIMIT 1`, [category])).rowCount) return ["/admin/videos", "e", "Esa categor\xEDa no existe."];
    const { rows } = await pool2.query(`SELECT title, extra->>'category' AS category, key_tip FROM videos WHERE youtube_id = $1`, [id]);
    if (!rows[0]) return ["/admin/videos", "e", "Ese v\xEDdeo no existe."];
    const before = { category: rows[0].category || "", tip: rows[0].key_tip || "" };
    if (before.category === category && before.tip === tip) return ["/admin/videos", "m", "No hab\xEDa cambios."];
    await pool2.query(
      `UPDATE videos SET key_tip = $2, updated_at = now(),
         extra = CASE WHEN $3 = '' THEN coalesce(extra, '{}'::jsonb) - 'category' - 'categoryAuto' ELSE (coalesce(extra, '{}'::jsonb) - 'categoryAuto') || jsonb_build_object('category', $3::text) END
       WHERE youtube_id = $1`,
      [id, tip || null, category]
    );
    await audit(pool2, ctx.session, "video_edited", { id, before, after: { category, tip } }, ctx.ip);
    const deployed = await triggerDeploy();
    return ["/admin/videos", "m", `Guardado \xAB${rows[0].title}\xBB. ${deployed ? "La web se est\xE1 regenerando (1-2 minutos)." : "Se ver\xE1 en el pr\xF3ximo despliegue."}`];
  },
  async "notifications/send"(pool2, ctx) {
    const title = String(ctx.body.title || "").trim().slice(0, 80), body2 = String(ctx.body.body || "").trim().slice(0, 200);
    let url = String(ctx.body.url || "/").trim();
    if (!/^\/[^\s]*$/.test(url) && !/^https:\/\/(www\.)?capacero3d\.com(\/\S*)?$/.test(url)) return ["/admin/notifications", "e", "El enlace debe ser una ruta de la web (por ejemplo /video/...)."];
    if (!title || !body2) return ["/admin/notifications", "e", "Falta el t\xEDtulo o el mensaje."];
    let at = /* @__PURE__ */ new Date();
    if (ctx.body.when === "later") {
      const m = String(ctx.body.at || "").match(/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})$/);
      if (!m) return ["/admin/notifications", "e", "Indica la fecha y hora."];
      const guess = /* @__PURE__ */ new Date(`${m[1]}T${m[2]}:00Z`);
      const madrid2 = new Date(guess.toLocaleString("en-US", { timeZone: "Europe/Madrid" }));
      at = new Date(guess.getTime() - (madrid2.getTime() - new Date(guess.toLocaleString("en-US", { timeZone: "UTC" })).getTime()));
      if (at.getTime() < Date.now()) return ["/admin/notifications", "e", "La fecha ya ha pasado."];
    }
    const { rows } = await pool2.query(`INSERT INTO notifications (kind, title, body, url, status, scheduled_for, created_by) VALUES ('manual',$1,$2,$3,'scheduled',$4,$5) RETURNING id`, [title, body2, url, at, ctx.session.adminId]);
    await audit(pool2, ctx.session, "notification_created", { id: rows[0].id, title, at }, ctx.ip);
    if (ctx.body.when !== "later") {
      if (!asBool(await getSetting2(pool2, "notifications_enabled", false))) return ["/admin/notifications", "e", "Las notificaciones est\xE1n desactivadas en Ajustes. El aviso queda programado."];
      const r = await sendNotification(pool2, rows[0].id).catch((err) => ({ error: err.message }));
      return ["/admin/notifications", r.error ? "e" : "m", r.error ? `No se pudo enviar: ${r.error}` : `Enviado a ${r.sent} dispositivos (${r.failed} fallos).`];
    }
    return ["/admin/notifications", "m", "Aviso programado."];
  },
  async "notifications/cancel"(pool2, ctx) {
    await pool2.query(`UPDATE notifications SET status = 'cancelled' WHERE id = $1 AND status = 'scheduled'`, [parseInt(ctx.body.id, 10) || 0]);
    await audit(pool2, ctx.session, "notification_cancelled", { id: ctx.body.id }, ctx.ip);
    return ["/admin/notifications", "m", "Aviso cancelado."];
  },
  async "models/save"(pool2, ctx) {
    const b = ctx.body;
    const name = String(b.name || "").trim().slice(0, 150);
    const link2 = String(b.link || "").trim().slice(0, 400);
    if (!name || !/^https:\/\/(www\.)?makerworld\.com\/\S*$/.test(link2)) return ["/admin/models", "e", "Falta el nombre o el enlace no es de makerworld.com."];
    const images = String(b.images || "").split(/\r?\n/).map((x) => x.trim()).filter((x) => /^https:\/\/\S+$/.test(x)).slice(0, 10);
    const interval = Math.max(2500, Math.round((parseFloat(b.interval) || 3.5) * 1e3));
    const vals = [parseInt(b.sort_order, 10) || 0, name, link2, String(b.description || "").slice(0, 600), String(b.tag || "").slice(0, 40), String(b.button_text || "").slice(0, 40) || "IR A DISE\xD1O", String(b.price || "0").slice(0, 20), b.show_price === "on", interval, JSON.stringify(images)];
    const id = parseInt(b.id, 10) || 0;
    if (id) await pool2.query(`UPDATE models SET sort_order=$1, name=$2, link=$3, description=$4, tag=$5, button_text=$6, price=$7, show_price=$8, carousel_interval=$9, images=$10, updated_at=now() WHERE id=$11`, [...vals, id]);
    else await pool2.query(`INSERT INTO models (sort_order, name, link, description, tag, button_text, price, show_price, carousel_interval, images) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`, vals);
    await audit(pool2, ctx.session, id ? "model_updated" : "model_created", { id, name }, ctx.ip);
    return ["/admin/models", "m", "Modelo guardado. En la web se ver\xE1 en un minuto."];
  },
  async "models/toggle"(pool2, ctx) {
    await pool2.query("UPDATE models SET active = NOT active, updated_at = now() WHERE id = $1", [parseInt(ctx.body.id, 10) || 0]);
    await audit(pool2, ctx.session, "model_toggle", { id: ctx.body.id }, ctx.ip);
    return ["/admin/models", "m", "Guardado."];
  },
  async "models/delete"(pool2, ctx) {
    await pool2.query("DELETE FROM models WHERE id = $1", [parseInt(ctx.body.id, 10) || 0]);
    await audit(pool2, ctx.session, "model_deleted", { id: ctx.body.id }, ctx.ip);
    return ["/admin/models", "m", "Modelo borrado."];
  },
  async "subscribers/add"(pool2, ctx) {
    const email = String(ctx.body.email || "").trim().toLowerCase().slice(0, 200);
    if (!/^[a-z0-9][a-z0-9._%+'-]*@[a-z0-9.-]+\.[a-z]{2,}$/.test(email)) return ["/admin/subscribers", "e", "Email no v\xE1lido."];
    const consent = ctx.body.consent === "on";
    const r = await pool2.query(
      `INSERT INTO subscribers (email, first_name, source, consent_marketing, consent_at, consent_note, tracking_ok, tracking_note) VALUES ($1,$2,$3,$4,$5,$6,true,$7) ON CONFLICT (lower(email)) DO NOTHING`,
      [email, String(ctx.body.first_name || "").slice(0, 80) || null, String(ctx.body.source || "manual").slice(0, 60), consent, consent ? /* @__PURE__ */ new Date() : null, consent ? "Marcado manualmente en el panel" : null, ADMIN_TRACKING]
    );
    await audit(pool2, ctx.session, "subscriber_added", { added: r.rowCount }, ctx.ip);
    return ["/admin/subscribers", r.rowCount ? "m" : "e", r.rowCount ? "Suscriptor a\xF1adido." : "Ese email ya existe."];
  },
  async settings(pool2, ctx) {
    await setSetting(pool2, "notifications_enabled", ctx.body.notifications_enabled === "on");
    await setSetting(pool2, "auto_notify_new_video", ctx.body.auto_notify_new_video === "on");
    await audit(pool2, ctx.session, "settings_saved", { notifications: ctx.body.notifications_enabled === "on", auto: ctx.body.auto_notify_new_video === "on" }, ctx.ip);
    return ["/admin/settings", "m", "Ajustes guardados."];
  },
  async "settings/sync-interval"(pool2, ctx) {
    const minutes = parseInt(ctx.body.minutes, 10);
    if (!SYNC_INTERVALS.some(([m]) => m === minutes)) return ["/admin/settings", "e", "Frecuencia no v\xE1lida."];
    await setSetting(pool2, "sync_interval_minutes", minutes);
    await audit(pool2, ctx.session, "sync_interval_saved", { minutes }, ctx.ip);
    return ["/admin/settings", "m", "Frecuencia guardada."];
  },
  async "settings/delay"(pool2, ctx) {
    const raw = String(ctx.body.days ?? "").trim();
    const days = /^\d{1,3}$/.test(raw) ? parseInt(raw, 10) : -1;
    if (days < 0 || days > MAX_DELAY_DAYS) return ["/admin/settings", "e", `Indica un n\xFAmero de d\xEDas entre 0 y ${MAX_DELAY_DAYS}.`];
    const before = await getDelayDays(pool2);
    await setSetting(pool2, "new_video_delay_days", days);
    const rel = await releaseDueVideos(pool2);
    let deployed = rel.deployTriggered;
    if (!rel.released && days !== before) deployed = await triggerDeploy();
    await audit(pool2, ctx.session, "new_video_delay_saved", { before, days, released: rel.released, deployed }, ctx.ip);
    return ["/admin/settings", "m", `Retraso guardado: ${days} d\xEDa${days === 1 ? "" : "s"}.${rel.released ? ` Se liberan ${rel.released} v\xEDdeo(s).` : ""}${deployed ? " La web se est\xE1 regenerando (1-2 minutos)." : ""}`];
  },
  async sync(pool2, ctx) {
    const r = await runSync(pool2, "admin").catch((err) => ({ error: err.message }));
    await audit(pool2, ctx.session, "sync_now", r, ctx.ip);
    return ["/admin/settings", r.error ? "e" : "m", r.error ? `Error: ${r.error}` : `Sincronizado: ${r.new} v\xEDdeos nuevos, ${r.updated} actualizados.${r.unpublished.length ? ` ${r.unpublished.length} ya no son p\xFAblicos en YouTube y salen de la web.` : ""}${r.republished.length ? ` ${r.republished.length} vuelven a ser p\xFAblicos.` : ""}${r.refreshError ? " No se pudieron actualizar los datos de los ya guardados; se reintentar\xE1." : ""}`];
  },
  async deploy(pool2, ctx) {
    const ok = await triggerDeploy();
    await audit(pool2, ctx.session, "deploy_now", { ok }, ctx.ip);
    return ["/admin/settings", ok ? "m" : "e", ok ? "Despliegue lanzado." : "No hay Deploy Hook configurado (DEPLOY_HOOK_URL)."];
  },
  async "logout-all"(pool2, ctx) {
    await pool2.query(`UPDATE admin_sessions SET revoked_at = now() WHERE admin_id = $1 AND revoked_at IS NULL`, [ctx.session.adminId]);
    await audit(pool2, ctx.session, "logout_all", {}, ctx.ip);
    return ["/admin/login"];
  }
};
var startDietSession = /* @__PURE__ */ __name(async (pool2, req, res, ownerId) => (await Promise.resolve().then(() => (init_handler(), handler_exports))).startOwnerSession(pool2, req, res, ownerId), "startDietSession");
function qpushAccess(pool2) {
  return {
    async check(req) {
      const r = await checkTool(pool2, req, "llamadas");
      return { ok: r.ok, status: r.status, userId: r.ctx?.user?.id ?? null };
    },
    async bindLink(linkId, userId) {
      if (userId) await pool2.query("UPDATE call_links SET user_id = $2 WHERE id = $1", [linkId, userId]);
    },
    async loggedIn(req) {
      return Boolean(await loadAccessContext(pool2, req));
    }
  };
}
__name(qpushAccess, "qpushAccess");
async function handler(req, res) {
  const qroute = String(req.query.p || "").replace(/^\/+|\/+$/g, "");
  if (qroute === "qpush" || qroute.startsWith("qpush/")) {
    const [{ qpushHandler: qpushHandler2 }, { pgStore: pgStore2 }] = await Promise.all([Promise.resolve().then(() => (init_handler2(), handler_exports2)), Promise.resolve().then(() => (init_store2(), store_exports2))]);
    return qpushHandler2(req, res, qroute.slice(5), { store: pgStore2(), access: qpushAccess(getPool()) });
  }
  if (qroute === "auth" || qroute.startsWith("auth/")) {
    const pool3 = getPool();
    return accessHandler(req, res, qroute, { pool: pool3, getAdminSession: /* @__PURE__ */ __name(() => getSession(pool3, req), "getAdminSession"), startAdminSession: startSession, startDietSession, audit });
  }
  if (qroute.startsWith("newsletter/")) {
    const { newsletterHandler: newsletterHandler2 } = await Promise.resolve().then(() => (init_handler3(), handler_exports3));
    return newsletterHandler2(req, res, qroute, { pool: getPool() });
  }
  if (qroute.startsWith("avisos/")) {
    const { campaignsHandler: campaignsHandler2 } = await Promise.resolve().then(() => (init_store(), store_exports));
    return campaignsHandler2(req, res, qroute, { pool: getPool() });
  }
  if (qroute === "unirme" || qroute.startsWith("unirme/")) return joinRedirect(req, res, qroute.slice(7), getPool);
  const nonce = crypto6.randomBytes(16).toString("base64");
  res.setHeader("Cache-Control", "no-store, private");
  res.setHeader("X-Robots-Tag", "noindex, nofollow");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "same-origin");
  res.setHeader("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload");
  res.setHeader("Content-Security-Policy", `default-src 'none'; style-src 'nonce-${nonce}'; style-src-attr 'unsafe-inline'; script-src 'nonce-${nonce}'; img-src 'self' data:; media-src 'self'; font-src 'self'; connect-src 'self'; frame-src 'self' https://www.youtube-nocookie.com; form-action 'self'; base-uri 'none'; frame-ancestors 'none'`);
  if (req.method !== "GET" && req.method !== "POST") return res.status(405).end();
  const route = String(req.query.p || "").replace(/^\/+|\/+$/g, "");
  if (route === "gone") {
    res.setHeader("Cache-Control", "public, max-age=3600");
    return res.status(410).setHeader("Content-Type", "text/html; charset=utf-8").send('<!doctype html><html lang="es"><meta charset="utf-8"><meta name="robots" content="noindex"><title>P\xE1gina eliminada</title><body style="font-family:system-ui;text-align:center;padding:60px"><h1>Esta p\xE1gina ya no existe</h1><p><a href="https://www.capacero3d.com/">Ir a Capa Cero 3D</a></p></body></html>');
  }
  if (route === "dieta" || route.startsWith("dieta/")) {
    const { dietaHandler: dietaHandler2 } = await Promise.resolve().then(() => (init_handler(), handler_exports));
    return dietaHandler2(req, res, route);
  }
  const pool2 = getPool();
  try {
    if (route === "login" && req.method === "GET" && await getSession(pool2, req)) return redirect(res, "/admin");
    if (route === "login") return await handleLogin(pool2, req, res, nonce);
    if (route === "setup") return await handleSetup(pool2, req, res, nonce);
    if (route === "recuperar" && req.method === "GET") return pageRecover(res, nonce);
    const session = await getSession(pool2, req);
    if (!session) return route === "" && req.method === "GET" ? loginForm(nonce, res) : redirect(res, "/admin/login");
    const ctx = { session, query: req.query, body: req.body || {}, ip: clientIp5(req) };
    if (req.method === "POST") {
      if (!sameOrigin(req)) return res.status(403).send("Origen no permitido");
      const token = req.headers["x-csrf"] || ctx.body.csrf;
      if (!token || !safeEqual(token, session.csrf)) return res.status(403).send("Token de seguridad no v\xE1lido. Recarga la p\xE1gina.");
      if (route === "logout") {
        await pool2.query("UPDATE admin_sessions SET revoked_at = now() WHERE id = $1", [session.id]);
        res.setHeader("Set-Cookie", `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`);
        return redirect(res, "/admin/login");
      }
      if (route === "push/subscribe") {
        const s = req.body || {};
        if (!/^https:\/\/[^\s]+$/.test(String(s.endpoint)) || !s.keys?.p256dh || !s.keys?.auth) return res.status(400).json({ ok: false });
        await pool2.query(
          `INSERT INTO push_subscriptions (endpoint, p256dh, auth, status, device, user_agent) VALUES ($1,$2,$3,'active','admin',$4)
           ON CONFLICT (endpoint) DO UPDATE SET p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth, status = 'active', last_seen_at = now()`,
          [s.endpoint, s.keys.p256dh, s.keys.auth, String(req.headers["user-agent"] || "").slice(0, 300)]
        );
        await audit(pool2, session, "push_device_added", {}, ctx.ip);
        return res.status(200).json({ ok: true });
      }
      if (route === "pins") {
        const next = togglePin(await getSetting2(pool2, PINS_KEY, []), req.body, req.body?.on === true || req.body?.on === "1");
        if (next.error) return res.status(400).json({ ok: false, error: next.error });
        await setSetting(pool2, PINS_KEY, next.pins);
        return res.status(200).json({ ok: true, pins: next.pins.map((x) => x.href) });
      }
      if (route === "password") return await handlePassword(pool2, req, res, nonce, ctx);
      if (route === "emails/render") return await NEWSLETTER.render(pool2, ctx, res);
      if (Object.hasOwn(CAMPAIGNS.json, route)) return await CAMPAIGNS.json[route](pool2, ctx, res);
      const action2 = POST_ACTIONS[route];
      if (!action2) return res.status(404).send("No encontrado");
      const [to, kind, msg] = await action2(pool2, ctx);
      return redirect(res, to, kind, msg);
    }
    if (route === "subscribers/export" && req.method === "GET") {
      const { rows } = await pool2.query(`SELECT email, first_name, last_name, country, source, consent_at FROM subscribers s WHERE ${CAN_RECEIVE} ORDER BY id`);
      const cell = /* @__PURE__ */ __name((v) => {
        let t = String(v ?? "");
        if (/^[=+\-@\t\r]/.test(t)) t = "'" + t;
        return `"${t.replace(/"/g, '""')}"`;
      }, "cell");
      const csv = ["email,first_name,last_name,country,source,consent_at", ...rows.map((r) => [r.email, r.first_name, r.last_name, r.country, r.source, r.consent_at ? new Date(r.consent_at).toISOString() : ""].map(cell).join(","))].join("\n");
      await audit(pool2, session, "subscribers_exported", { rows: rows.length }, ctx.ip);
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", 'attachment; filename="suscriptores.csv"');
      return res.status(200).send(csv);
    }
    if (route === "password") return await handlePassword(pool2, req, res, nonce, ctx);
    if (route === "emails/export" && req.method === "GET") return await NEWSLETTER.exportStats(pool2, ctx, res);
    if (route === "emails/guide-export" && req.method === "GET") return await NEWSLETTER.exportGuide(pool2, ctx, res);
    if (route === "emails/preview" && req.method === "GET") return await NEWSLETTER.preview(pool2, req, res);
    if (route === "campaigns/data") return await CAMPAIGNS.data(pool2, ctx, res);
    const views = { ...CAMPAIGNS.views, ...ACCESS.views, ...NEWSLETTER.views, ...SUBSCRIBERS.views, ...MESSAGES.views, "": pageDashboard, videos: pageVideos, models: pageModels, collaborations: pageCollaborations, notifications: pageNotifications, stats: pageStats, settings: pageSettings, audit: pageAudit };
    const partial = Boolean(ctx.query.parte);
    const [badges, pins] = partial ? [{}, []] : await Promise.all([navBadges(pool2), safe(getSetting2(pool2, PINS_KEY, [])).then(listPins)]);
    ctx.pins = pins;
    if (!(route in views)) return page(res, "No encontrado", `${head("No encontrado", { sub: "Esa pantalla no existe.", actions: btn("Ir a Inicio", { href: "/admin" }) })}`, { nonce, session, status: 404, route, badges });
    const body2 = await views[route](pool2, ctx);
    const script = route === "notifications" ? SUBSCRIBE_JS(session.csrf, process.env.VAPID_PUBLIC_KEY || "") : route === "members" ? MEMBERS_JS : route === "messages" ? MESSAGES_JS : route === "emails" ? [OLD_WRITE_JS, LIST_JS, SENDING_JS] : route === "emails/calendar" ? CALENDAR_JS : route === "emails/editor" ? EDITOR_JS : ["videos", "emails/stats", "emails/guide", "emails/web"].includes(route) || route === "emails/templates" && ctx.query.enviar ? LIST_JS : ["emails/templates", "subscribers"].includes(route) ? TEMPLATES_JS : "";
    return page(res, sectionOf(route) || "Panel", body2, { nonce, session, script: route.startsWith("emails") ? [].concat(script, READ_JS) : script, src: route.startsWith("campaigns") ? CAMPAIGNS_SCRIPT : "", css: route === "emails/editor" ? EDITOR_CSS : route === "campaigns" ? LIST_CSS : route === "campaigns/editor" ? COMPOSER_CSS : "", route, badges, pins });
  } catch (err) {
    console.error("admin error:", err);
    return page(res, "Error", '<div class="card"><h1>Algo ha fallado</h1><p>Revisa los registros del servidor.</p></div>', { nonce, status: 500, nav: false });
  }
}
__name(handler, "handler");
export {
  handler as default
};
