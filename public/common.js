// Shared settings for the roster page and the admin page.
// Clan colours live in style.css (--c-avengers etc.), with a dark and a light version.

const CLANS = [
  { id: "avengers",  name: "Avengers" },       // purple
  { id: "mini",      name: "Mini Avengers" },  // blue
  { id: "avengers2", name: "Avengers 2" },     // yellow
  { id: "camp",      name: "Camp Avengers" },  // red
].map((c) => ({ ...c, color: `var(--c-${c.id})` }));

// Player leagues, lowest to highest. Icons live in /assets/leagues/<id>.png
const LEAGUES = [
  { id: "skeleton",   name: "Skeleton" },
  { id: "barbarian",  name: "Barbarian" },
  { id: "archer",     name: "Archer" },
  { id: "wizard",     name: "Wizard" },
  { id: "valkyrie",   name: "Valkyrie" },
  { id: "witch",      name: "Witch" },
  { id: "golem",      name: "Golem" },
  { id: "pekka",      name: "P.E.K.K.A" },
  { id: "titan",      name: "Titan" },
  { id: "dragon",     name: "Dragon" },
  { id: "electro",    name: "Electro" },
  { id: "legend-III", name: "Legend III", tier: "III" },
  { id: "legend-II",  name: "Legend II",  tier: "II" },
  { id: "legend-I",   name: "Legend I",   tier: "I" },
];

// Town Hall levels. Icons live in /assets/th/th<n>.png
const TOWNHALLS = [19, 18, 17, 16, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6];
const TH_FALLBACK = 18; // shown when a Town Hall has no icon yet (e.g. th19.png not uploaded)

// Clan War League leagues, highest to lowest
const CWL_LEAGUES = ["Champion I", "Champion II", "Champion III", "Master I", "Master II", "Master III",
  "Crystal I", "Crystal II", "Crystal III", "Gold I", "Gold II", "Gold III",
  "Silver I", "Silver II", "Silver III", "Bronze I", "Bronze II", "Bronze III"];

const ROSTER_SIZE = 17;

const leagueRank = (id) => LEAGUES.findIndex((l) => l.id === id);
const leagueOf = (id) => LEAGUES.find((l) => l.id === id) || null;

function sortPlayers(list) {
  return [...list].sort((a, b) =>
    (b.th - a.th) || (leagueRank(b.league) - leagueRank(a.league)) || a.name.localeCompare(b.name));
}

// A clan's players in display order: custom order if the admin set one, otherwise auto-sorted
function orderedPlayers(clan) {
  const ps = clan?.players || [];
  return clan?.order === "custom" ? [...ps] : sortPlayers(ps);
}

// War General: stored as a name; matches the rostered player with the same name
const sameName = (a, b) => String(a || "").trim().toLowerCase() === String(b || "").trim().toLowerCase();
const isGeneral = (clan, p) => !!clan?.general && sameName(clan.general, p.name);
const CROWN = '<svg class="crown" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3 7l4.5 4L12 4l4.5 7L21 7l-2 12H5L3 7Z"/></svg>';
function generalLine(clan) {
  return clan?.general ? `<span class="general">${CROWN}War General <b>${esc(clan.general)}</b></span>` : "";
}
const generalTag = `<span class="gtag">${CROWN}General</span>`;

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

// Status dot: green = already in this clan in the game, red = not joined yet
function statusDot(p) {
  const t = p.joined ? "In the clan" : "Not in the clan yet";
  return `<span class="dot ${p.joined ? "in" : "out"}" title="${t}" aria-label="${t}"></span>`;
}

function thIcon(th, cls = "ic") {
  return `<img class="${cls}" src="/assets/th/th${th}.png" alt="TH${th}" title="Town Hall ${th}" width="96" height="96"
    onerror="this.onerror=null;this.src='/assets/th/th${TH_FALLBACK}.png'">`;
}

// Clan badge + name for the clan cards. Badges live in /assets/clans/<clan id>.png
function clanHead(c) {
  return `<span class="head"><img class="crest" src="/assets/clans/${c.id}.png" alt="" width="160" height="160"><span class="nm display">${esc(c.name).replace(/ (\S{1,2})$/, "&nbsp;$1")}</span></span>`;
}

// CWL league badge + name, e.g. "Master III" → /assets/cwl/master.png
function cwlBadge(name) {
  if (!name) return "";
  const file = name.split(" ")[0].toLowerCase();
  return `<span class="cwl"><img src="/assets/cwl/${file}.png" alt="" width="128" height="128">${esc(name)}</span>`;
}

function leagueIcon(id, cls = "ic") {
  const l = leagueOf(id);
  if (!l) return `<span class="${cls} lg-none" title="No league"></span>`;
  const tier = l.tier ? `<b class="tier">${l.tier}</b>` : "";
  return `<span class="lg-wrap"><img class="${cls}" src="/assets/leagues/${l.id}.png" alt="${esc(l.name)}" title="${esc(l.name)}" width="96" height="96">${tier}</span>`;
}

// ---------- light / dark theme ----------
// The first visit follows the device setting; after that the visitor's choice is remembered.
const SUN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2M12 19.5v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M2.5 12h2M19.5 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4"/></svg>';
const MOON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.5 14.2A8.5 8.5 0 1 1 9.8 3.5a7 7 0 0 0 10.7 10.7Z"/></svg>';
const currentTheme = () => document.documentElement.dataset.theme || "dark";
function setTheme(t) {
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem("cwl-theme", t); } catch {}
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", t === "light" ? "#f5f5f7" : "#000000");
  document.querySelectorAll(".theme-btn").forEach(paintThemeBtn);
}
function paintThemeBtn(b) {
  const light = currentTheme() === "light";
  b.innerHTML = light ? MOON : SUN;
  b.setAttribute("aria-label", light ? "Switch to dark mode" : "Switch to light mode");
  b.title = b.getAttribute("aria-label");
}
document.addEventListener("click", (e) => {
  if (e.target.closest(".theme-btn")) setTheme(currentTheme() === "light" ? "dark" : "light");
});
document.addEventListener("DOMContentLoaded", () => document.querySelectorAll(".theme-btn").forEach(paintThemeBtn));
