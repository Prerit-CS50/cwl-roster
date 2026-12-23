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
//   GET  /api/sync     admin only — live member lists and CWL leagues of the 4 in-game clans
//   POST /api/players  admin only — name, Town Hall and league for up to 40 player tags
//   GET  /api/player   anyone — one rostered player's profile (?tag=)
//   GET  /api/live     anyone — the current CWL war of each clan (empty outside CWL)

import { heroPercent } from "../../lib/heroes.js";

const CLAN_IDS = ["avengers", "mini", "avengers2", "camp"];
const DEFAULT_CWL = { avengers: "Master II", mini: "Master II", avengers2: "Master III", camp: "Gold II" };
const DEFAULT_TAG = { avengers: "#2PC2292CP", mini: "#2J8VVVV9Y", avengers2: "#29VJ9JGYC", camp: "#2CC9LUJU9" };
// Supercell only accepts fixed IPs, so requests go through RoyaleAPI's free relay (same paths as the official API)
const COC_API_DEFAULT = "https://cocproxy.royaleapi.dev/v1";
const TAG_RE = /^#[0-9A-Z]{3,15}$/;
const cleanTag = (t) => { const s = String(t ?? "").trim().toUpperCase().replace(/^([^#])/, "#$1"); return TAG_RE.test(s) ? s : ""; };
const CWL_RE = /^[A-Z][a-z]+ I{1,3}$/; // "Master II"
const cwlName = (c) => { const n = String(c?.warLeague?.name || "").replace(" League", ""); return CWL_RE.test(n) ? n : ""; };
// Player leagues are stored as a tier number: 1 = Skeleton 1 … 33 = Electro 33, 34-36 = Legend III-I, 0 = none.
// Older saves used a name; each maps to the first tier of that league until the next Sync.
const OLD_LEAGUES = { skeleton: 1, barbarian: 4, archer: 7, wizard: 10, valkyrie: 13, witch: 16, golem: 19, pekka: 22,
  titan: 25, dragon: 28, electro: 31, "legend-III": 34, "legend-II": 35, "legend-I": 36 };
const cleanLeague = (v) => { const n = OLD_LEAGUES[v] ?? Number(v || 0); return Number.isInteger(n) && n >= 0 && n <= 36 ? n : null; };
const tierOf = (m) => { const n = (Number((m?.leagueTier || m?.league)?.id) || 0) - 105000000; return n >= 1 && n <= 36 ? n : 0; };
// Set by admins for each player's profile (the armies are listed in public/common.js)
const cleanRating = (v) => { const n = Math.round(Number(v) * 2) / 2; return n >= 0.5 && n <= 5 ? n : 0; };
const cleanPercent = (v) => { const n = Math.round(Number(v)); return n >= 1 && n <= 100 ? n : 0; };
const cleanKey = (v) => (/^[a-z0-9_]{1,24}$/.test(String(v || "")) ? String(v) : "");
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
    if (!CWL_RE.test(c.cwl)) c.cwl = DEFAULT_CWL[id];
    if (typeof c.general !== "string") c.general = "";
    if (typeof c.tag !== "string") c.tag = DEFAULT_TAG[id];
    if (!Array.isArray(c.players)) c.players = [];
  }
  if (!Array.isArray(r.bucket)) r.bucket = [];
  for (const p of [...CLAN_IDS.flatMap((id) => r.clans[id].players), ...r.bucket]) p.league = cleanLeague(p.league) ?? 0;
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
    const league = cleanLeague(p?.league);
    let pid = String(p?.id ?? "").slice(0, 40);
    if (!name || name.length > 30) return [null, `Every player needs a name (max 30 characters).`];
    if (!Number.isInteger(th) || th < 1 || th > 20) return [null, `Bad Town Hall for ${name}.`];
    if (league === null) return [null, `Bad league for ${name}.`];
    if (!pid || seenIds.has(pid)) pid = crypto.randomUUID();
    seenIds.add(pid);
    const tag = cleanTag(p?.tag);
    const at = CLAN_IDS.includes(p?.at) ? p.at : ""; // the in-game clan they were in at the last Sync
    players.push({ id: pid, name, th, league, joined: inClan && p.joined === true, ...(tag ? { tag } : {}), ...(at ? { at } : {}) });
    const extra = { rating: cleanRating(p?.rating), army: cleanKey(p?.army), scene: cleanKey(p?.scene), maxed: cleanPercent(p?.maxed) };
    for (const [k, v] of Object.entries(extra)) if (v) players[players.length - 1][k] = v;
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
    if (!CWL_RE.test(c.cwl)) return [null, `Unknown CWL league for ${id}.`];
    const [players, err] = cleanPlayers(c.players, MAX_IN_CLAN, id, seenIds, true);
    if (err) return [null, err];
    const general = String(c.general ?? "").trim().slice(0, 30);
    out.clans[id] = { cwl: c.cwl, general, tag: cleanTag(c.tag), players };
  }
  const [bucket, err] = cleanPlayers(body.bucket ?? [], MAX_IN_BUCKET, "the bucket", seenIds, false);
  if (err) return [null, err];
  out.bucket = bucket;
  return [out, null];
}

const publicView = ({ updated, clans }) => ({ updated, clans });

// One request to the Clash of Clans API. ttl = seconds Cloudflare may reuse the answer.
async function coc(env, path, ttl = 0) {
  const base = (env.COC_API_BASE || COC_API_DEFAULT).replace(/\/$/, "");
  const key = String(env.COC_API_TOKEN || "").trim().replace(/^["']|["']$/g, "");
  let r;
  try {
    r = await fetch(base + path, {
      headers: { authorization: `Bearer ${key}`, accept: "application/json" },
      ...(ttl ? { cf: { cacheTtlByStatus: { "200-299": ttl, "404": ttl, "400-403": 0, "405-599": 0 }, cacheEverything: true } } : {}),
    });
  } catch {
    return { ok: false, status: 0 };
  }
  if (!r.ok) return { ok: false, status: r.status };
  const data = await r.json().catch(() => null);
  return data ? { ok: true, data } : { ok: false, status: 0 };
}

// Reads one in-game clan's current members. Returns { ok, members } or { ok: false, error }
async function fetchMembers(env, tag) {
  if (!tag) return { ok: false, error: "No clan tag set." };
  const r = await coc(env, `/clans/${encodeURIComponent(tag)}/members?limit=50`);
  if (!r.ok) {
    const why = {
      0: "Couldn't reach the Clash of Clans relay.",
      400: "Bad request to the Clash of Clans API.",
      403: "The API key was refused. Check COC_API_TOKEN and that the key's IP is 45.79.218.79.",
      404: `Clan ${tag} wasn't found. Check the clan tag.`,
      429: "Too many requests. Try again in a minute.",
      503: "Clash of Clans is in maintenance. Try again later.",
    }[r.status] || `Clash of Clans API error (${r.status}).`;
    return { ok: false, error: why };
  }
  const members = (r.data.items || []).map((m) => ({
    tag: m.tag, name: m.name, th: m.townHallLevel || null, xp: m.expLevel || null, role: m.role || "", league: tierOf(m),
  }));
  return { ok: true, members };
}

// ---------- player profile ----------
// War history comes from ClashKing, which records every war attack and defence (Supercell's own API doesn't keep them).
const HISTORY = "https://api.clashk.ing/player/";
const DAYS_90 = 90 * 86400_000;

// Last 90 days of clan wars and CWL; friendly wars don't count.
async function warStats(tag) {
  let items;
  try {
    const r = await fetch(`${HISTORY}${encodeURIComponent(tag)}/warhits?limit=50`, { headers: { accept: "application/json" }, cf: { cacheTtlByStatus: { "200-299": 1800, "400-599": 0 }, cacheEverything: true } });
    if (!r.ok) return null;
    items = (await r.json()).items || [];
  } catch { return null; }
  const wars = items.map((w) => ({ ...w, type: w.war_data?.type, at: cocTime(w.war_data?.startTime) }))
    .filter((w) => w.type !== "friendly" && Date.now() - w.at < DAYS_90).sort((a, b) => a.at - b.at);
  const hits = wars.flatMap((w) => w.attacks || []);
  const cwl = wars.filter((w) => w.type === "cwl");
  const month = (t) => new Date(t).toISOString().slice(0, 7);
  const last = cwl.length ? month(cwl[cwl.length - 1].at) : "";
  return {
    attacks: hits.length, triples: hits.filter((a) => a.stars === 3).length,
    cwl: last ? { month: last, wars: cwl.filter((w) => month(w.at) === last).map((w) => { const a = w.attacks?.[0]; return a ? { s: a.stars, p: Math.round(a.destructionPercentage) } : null; }) } : null,
  };
}

// Ranked battles against this player's base, from this week's and last week's lobby and the recent battle log.
// Returns [stars, percent, attacker's Town Hall or 0] for each, newest first.
async function rankedDefenses(env, p) {
  const tag = encodeURIComponent(p.tag);
  const group = (g, season) => (g && Number(season) ? coc(env, `/leaguegroup/${encodeURIComponent(g)}/${season}?playerTag=${tag}`, 600) : { ok: false });
  const [now, before, log] = await Promise.all([
    group(p.currentLeagueGroupTag, p.currentLeagueSeasonId), group(p.previousLeagueGroupTag, p.previousLeagueSeasonId), coc(env, `/players/${tag}/battlelog`, 600)]);
  const all = [];
  const add = (at, who, d, th) => {
    if (!at || all.some((x) => x.who === who && Math.abs(x.at - at) < 900_000)) return; // the same battle can be in both places
    all.push({ at, who, d: [Number(d.stars) || 0, Math.round(Number(d.destructionPercentage) || 0), Number(th) || 0] });
  };
  for (const e of (log.ok && (Array.isArray(log.data) ? log.data : log.data.items)) || [])
    if (!e.attack && /ranked|legend/i.test(e.battleType || "")) add(cocTime(e.battleTimestamp), e.opponentPlayerTag, e, e.opponentTownHallLevel);
  for (const g of [now, before]) for (const e of (g.ok && g.data.defenseLogs) || []) add(Date.parse(e.creationTime || "") || cocTime(e.creationTime), e.opponentPlayerTag, e);
  return all.sort((a, b) => b.at - a.at).map((x) => x.d);
}

const profiles = new Map(); // tag -> { at, data }, kept for 5 minutes
const again = async (ask, ok) => { // one more try if the first gets no answer
  const first = await ask();
  if (ok(first)) return first;
  await new Promise((r) => setTimeout(r, 400));
  return ask();
};
async function profile(env, { tag, th }) {
  const hit = profiles.get(tag);
  if (hit && Date.now() - hit.at < 300_000) return hit.data;
  const [me, war] = await Promise.all([
    env.COC_API_TOKEN ? again(() => coc(env, `/players/${encodeURIComponent(tag)}`, 300), (r) => r.ok || r.status === 404) : { ok: false },
    again(() => warStats(tag), Boolean),
  ]);
  const p = me.ok ? me.data : null;
  const heroes = (p?.heroes || []).filter((h) => h.village === "home");
  const game = p && { xp: p.expLevel || 0, warStars: p.warStars || 0, heroes: heroes.map((h) => ({ name: h.name, level: h.level, max: h.maxLevel })), heroPct: heroPercent(heroes, p.townHallLevel || th), ranked: await rankedDefenses(env, p).catch(() => []) };

  // The last good copy is kept, and fills in whenever the game or the war history doesn't answer
  const key = "profile2:" + tag;
  const saved = await env.ROSTER.get(key, "json").catch(() => null);
  const data = { ...(game || saved?.data || {}), war: war || saved?.data?.war || null };
  data.complete = !!(data.heroes && data.war);
  if (game && war) {
    if (profiles.size > 300) profiles.clear();
    profiles.set(tag, { at: Date.now(), data });
    if (!saved || Date.now() - saved.at > 12 * 3600_000) await env.ROSTER.put(key, JSON.stringify({ at: Date.now(), data })).catch(() => {});
  }
  return data;
}

// ---------- live CWL ----------
const cocTime = (s) => { const m = /^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)/.exec(s || ""); return m ? Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]) : 0; };
const side = (c) => ({ name: c?.name || "", badge: c?.badgeUrls?.small || "", stars: c?.stars || 0, pct: Math.round((c?.destructionPercentage || 0) * 10) / 10, attacks: c?.attacks || 0 });

function slimWar(w, tag, round) {
  const us = w.clan?.tag === tag ? w.clan : w.opponent, them = us === w.clan ? w.opponent : w.clan;
  const players = {}; // tag -> null (attack not used) or { s: stars, p: percent }
  for (const m of us?.members || []) { const a = m.attacks?.[0]; players[m.tag] = a ? { s: a.stars, p: Math.round(a.destructionPercentage) } : null; }
  return { round, state: w.state, start: cocTime(w.startTime), end: cocTime(w.endTime), size: w.teamSize || 0, us: side(us), them: side(them), players };
}

// The war being fought now; if there isn't one, the next one; if CWL just finished, the last one (for a day).
async function liveWar(env, tag) {
  if (!tag) return null;
  const g = await coc(env, `/clans/${encodeURIComponent(tag)}/currentwar/leaguegroup`, 300);
  if (!g.ok || !Array.isArray(g.data.rounds)) return null;
  const rounds = g.data.rounds.map((r) => (r.warTags || []).filter((t) => t && t !== "#0"));
  let last = rounds.length - 1;
  while (last >= 0 && !rounds[last].length) last--;
  let next = null;
  for (let i = last; i >= 0 && i > last - 2; i--) {
    const wars = await Promise.all(rounds[i].map((t) => coc(env, `/clanwarleagues/wars/${encodeURIComponent(t)}`, 60)));
    const w = wars.find((x) => x.ok && (x.data.clan?.tag === tag || x.data.opponent?.tag === tag))?.data;
    if (!w) continue;
    const war = slimWar(w, tag, i + 1);
    if (war.state === "inWar") return war;
    if (war.state === "preparation") { next = war; continue; }
    return next || (Date.now() - war.end < 24 * 3600_000 ? war : null);
  }
  return next;
}

// Kept in memory for a minute, so many visitors at once don't mean many lookups.
let liveCache = { at: 0, data: null };
async function live(env) {
  if (!env.COC_API_TOKEN) return { clans: {} };
  if (liveCache.data && Date.now() - liveCache.at < 60_000) return liveCache.data;
  const roster = await readRoster(env);
  const wars = await Promise.all(CLAN_IDS.map((id) => liveWar(env, roster.clans[id].tag).catch(() => null)));
  const clans = {};
  CLAN_IDS.forEach((id, i) => { if (wars[i]) clans[id] = wars[i]; });
  liveCache = { at: Date.now(), data: { clans } };
  return liveCache.data;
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
    const tags = CLAN_IDS.map((id) => roster.clans[id].tag);
    const [results, info] = await Promise.all([
      Promise.all(tags.map((t) => fetchMembers(env, t))),
      Promise.all(tags.map((t) => (t ? coc(env, `/clans/${encodeURIComponent(t)}`) : { ok: false }))),
    ]);
    const clans = {};
    CLAN_IDS.forEach((id, i) => (clans[id] = { tag: tags[i], cwl: info[i].ok ? cwlName(info[i].data) : "", ...results[i] }));
    return json({ clans });
  }

  if (path === "player" && method === "GET") {
    const tag = cleanTag(new URL(request.url).searchParams.get("tag"));
    const roster = tag && (await readRoster(env));
    const player = roster && CLAN_IDS.flatMap((id) => roster.clans[id].players).find((p) => p.tag === tag);
    if (!player) return fail(404, "Not on a roster.");
    return json(await profile(env, player));
  }

  if (path === "live" && method === "GET") return json(await live(env));

  if (path === "players" && method === "POST") {
    const denied = await guard(request, env);
    if (denied) return denied;
    if (!env.COC_API_TOKEN) return fail(500, "COC_API_TOKEN isn't set in Cloudflare yet.");
    const body = await request.json().catch(() => ({}));
    const tags = [...new Set((Array.isArray(body.tags) ? body.tags : []).map(cleanTag).filter(Boolean))].slice(0, 40);
    const got = await Promise.all(tags.map((t) => coc(env, `/players/${encodeURIComponent(t)}`, 300)));
    const players = {};
    tags.forEach((t, i) => { if (got[i].ok) players[t] = { name: got[i].data.name || "", th: got[i].data.townHallLevel || null, league: tierOf(got[i].data) }; });
    return json({ players });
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
