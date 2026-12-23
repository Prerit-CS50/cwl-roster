// CWL Roster API — Cloudflare Pages Function.
// Needs, in Cloudflare (Pages project → Settings):
//   Binding:  KV namespace bound as  ROSTER
//   Secret:   ADMIN_PASSWORD  (the password for /admin)
//   Secret:   COC_API_TOKEN   (Clash of Clans API key, created with IP 45.79.218.79 for the RoyaleAPI relay)
//
//   GET  /api/roster   anyone — the 4 clan rosters (the bucket is never sent here)
//   POST /api/login    checks the admin password
//   GET  /api/admin    admin only — rosters plus the bucket
//   PUT  /api/roster   admin only — saves everything
//   GET  /api/sync     admin only — live member lists of the 4 in-game clans

const CLAN_IDS = ["avengers", "mini", "avengers2", "camp"];
const DEFAULT_CWL = { avengers: "Master II", mini: "Master II", avengers2: "Master III", camp: "Gold II" };
const DEFAULT_TAG = { avengers: "#2PC2292CP", mini: "#2J8VVVV9Y", avengers2: "#29VJ9JGYC", camp: "#2CC9LUJU9" };
// Supercell only accepts fixed IPs, so requests go through RoyaleAPI's free relay (same paths as the official API)
const COC_API_DEFAULT = "https://cocproxy.royaleapi.dev/v1";
const TAG_RE = /^#[0-9A-Z]{3,15}$/;
const cleanTag = (t) => { const s = String(t ?? "").trim().toUpperCase().replace(/^([^#])/, "#$1"); return TAG_RE.test(s) ? s : ""; };
const CWL = ["Champion I", "Champion II", "Champion III", "Master I", "Master II", "Master III",
  "Crystal I", "Crystal II", "Crystal III", "Gold I", "Gold II", "Gold III",
  "Silver I", "Silver II", "Silver III", "Bronze I", "Bronze II", "Bronze III"];
const LEAGUES = ["", "skeleton", "barbarian", "archer", "wizard", "valkyrie", "witch", "golem", "pekka",
  "titan", "dragon", "electro", "legend-III", "legend-II", "legend-I"];
const MAX_IN_CLAN = 50;
const MAX_IN_BUCKET = 400;
const MAX_FAILS = 10;           // wrong passwords allowed…
const LOCK_SECONDS = 15 * 60;   // …per 15 minutes, per device

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
const fail = (status, error) => json({ error }, status);

async function readRoster(env) {
  const r = (await env.ROSTER.get("roster", "json")) || { updated: 0, clans: {} };
  r.clans ||= {};
  for (const id of CLAN_IDS) {
    const c = (r.clans[id] ||= {});
    if (!CWL.includes(c.cwl)) c.cwl = DEFAULT_CWL[id];
    if (typeof c.general !== "string") c.general = "";
    c.order = c.order === "custom" ? "custom" : "auto";
    if (typeof c.tag !== "string") c.tag = DEFAULT_TAG[id];
    if (!Array.isArray(c.players)) c.players = [];
  }
  if (!Array.isArray(r.bucket)) r.bucket = [];
  return r;
}

async function sha(s) {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
}
async function passwordOk(given, real) {
  const [a, b] = await Promise.all([sha(String(given || "")), sha(real)]);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

// Checks the password and slows down guessing. Returns an error Response, or null if OK.
async function guard(request, env) {
  if (!env.ADMIN_PASSWORD) return fail(500, "ADMIN_PASSWORD isn't set in Cloudflare yet.");
  const ip = request.headers.get("cf-connecting-ip") || "unknown";
  const key = "fails:" + ip;
  const fails = Number(await env.ROSTER.get(key)) || 0;
  if (fails >= MAX_FAILS) return fail(429, "Too many wrong attempts. Try again in 15 minutes.");
  if (await passwordOk(request.headers.get("x-admin-password"), env.ADMIN_PASSWORD)) return null;
  await env.ROSTER.put(key, String(fails + 1), { expirationTtl: LOCK_SECONDS });
  return fail(401, "Wrong password.");
}

// inClan: players in a clan keep their joined status (green/red dot); bucket players never have one
function cleanPlayers(list, max, where, seenIds, inClan) {
  if (!Array.isArray(list)) return [null, `Missing players for ${where}.`];
  if (list.length > max) return [null, `Too many players in ${where}.`];
  const players = [];
  for (const p of list) {
    const name = String(p?.name ?? "").trim();
    const th = Number(p?.th);
    const league = String(p?.league ?? "");
    let pid = String(p?.id ?? "").slice(0, 40);
    if (!name || name.length > 30) return [null, `Every player needs a name (max 30 characters).`];
    if (!Number.isInteger(th) || th < 1 || th > 20) return [null, `Bad Town Hall for ${name}.`];
    if (!LEAGUES.includes(league)) return [null, `Bad league for ${name}.`];
    if (!pid || seenIds.has(pid)) pid = crypto.randomUUID();
    seenIds.add(pid);
    const tag = cleanTag(p?.tag);
    players.push({ id: pid, name, th, league, joined: inClan && p.joined === true, ...(tag ? { tag } : {}) });
  }
  return [players, null];
}

function clean(body) {
  if (!body || typeof body !== "object" || !body.clans) return [null, "Bad data."];
  const out = { updated: Date.now(), clans: {}, bucket: [] };
  const seenIds = new Set();
  for (const id of CLAN_IDS) {
    const c = body.clans[id];
    if (!c) return [null, `Missing clan ${id}.`];
    if (!CWL.includes(c.cwl)) return [null, `Unknown CWL league for ${id}.`];
    const [players, err] = cleanPlayers(c.players, MAX_IN_CLAN, id, seenIds, true);
    if (err) return [null, err];
    const general = String(c.general ?? "").trim().slice(0, 30);
    out.clans[id] = { cwl: c.cwl, general, order: c.order === "custom" ? "custom" : "auto", tag: cleanTag(c.tag), players };
  }
  const [bucket, err] = cleanPlayers(body.bucket ?? [], MAX_IN_BUCKET, "the bucket", seenIds, false);
  if (err) return [null, err];
  out.bucket = bucket;
  return [out, null];
}

const publicView = ({ updated, clans }) => ({ updated, clans });

// Reads one in-game clan's current members. Returns { ok, members } or { ok: false, error }
async function fetchMembers(env, tag) {
  if (!tag) return { ok: false, error: "No clan tag set." };
  const base = (env.COC_API_BASE || COC_API_DEFAULT).replace(/\/$/, "");
  let r;
  try {
    r = await fetch(`${base}/clans/${encodeURIComponent(tag)}/members?limit=50`, {
      headers: { authorization: `Bearer ${env.COC_API_TOKEN}`, accept: "application/json" },
    });
  } catch {
    return { ok: false, error: "Couldn't reach the Clash of Clans relay." };
  }
  if (!r.ok) {
    const why = {
      400: "Bad request to the Clash of Clans API.",
      403: "The API key was refused. Check COC_API_TOKEN and that the key's IP is 45.79.218.79.",
      404: `Clan ${tag} wasn't found. Check the clan tag.`,
      429: "Too many requests. Try again in a minute.",
      503: "Clash of Clans is in maintenance. Try again later.",
    }[r.status] || `Clash of Clans API error (${r.status}).`;
    return { ok: false, error: why };
  }
  const data = await r.json().catch(() => ({}));
  const members = (data.items || []).map((m) => ({
    tag: m.tag, name: m.name, th: m.townHallLevel || null, xp: m.expLevel || null, role: m.role || "",
  }));
  return { ok: true, members };
}

export async function onRequest({ request, env, params }) {
  if (!env.ROSTER) return fail(500, "The ROSTER KV binding isn't set up in Cloudflare yet.");
  const path = (params.path || []).join("/");
  const method = request.method;

  if (path === "roster" && method === "GET") return json(publicView(await readRoster(env)));

  if (path === "login" && method === "POST") {
    return (await guard(request, env)) || json({ ok: true });
  }

  if (path === "admin" && method === "GET") {
    return (await guard(request, env)) || json(await readRoster(env));
  }

  if (path === "sync" && method === "GET") {
    const denied = await guard(request, env);
    if (denied) return denied;
    if (!env.COC_API_TOKEN) return fail(500, "COC_API_TOKEN isn't set in Cloudflare yet.");
    const roster = await readRoster(env);
    const results = await Promise.all(CLAN_IDS.map((id) => fetchMembers(env, roster.clans[id].tag)));
    const clans = {};
    CLAN_IDS.forEach((id, i) => (clans[id] = { tag: roster.clans[id].tag, ...results[i] }));
    return json({ clans });
  }

  if (path === "roster" && method === "PUT") {
    const denied = await guard(request, env);
    if (denied) return denied;
    const text = await request.text();
    if (text.length > 500_000) return fail(413, "Too much data.");
    let body;
    try { body = JSON.parse(text); } catch { return fail(400, "Bad data."); }
    const current = await readRoster(env);
    if (Number(body.base) !== Number(current.updated))
      return fail(409, "Someone else saved changes since you opened this page. Reload to get the latest, then redo your edits.");
    const [roster, err] = clean(body);
    if (err) return fail(400, err);
    await env.ROSTER.put("roster", JSON.stringify(roster));
    return json(roster);
  }

  return fail(404, "Not found.");
}
