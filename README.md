# Avengers CWL Roster

Shows members which of the 4 clans they're in for CWL. Players search their name, or tap a clan.

- Public page: `https://<your-site>.pages.dev`
- Admin page: `https://<your-site>.pages.dev/admin` (needs the admin password)
- Link straight to one clan: add `#avengers`, `#mini`, `#avengers2` or `#camp` to the end of the link

## What's in here

| Path | What it is |
|---|---|
| `public/index.html` | The page members see |
| `public/admin.html` | The editor (password protected) |
| `public/common.js` | Clan names, colours, leagues, Town Halls (edit here to change a colour or name) |
| `public/style.css` | Look and feel |
| `public/assets/` | League, Town Hall and war icons |
| `public/sw.js`, `public/manifest.webmanifest`, `public/icons/` | Lets the site install to the home screen |
| `functions/api/[[path]].js` | The small server: saves and loads the roster, reads the game (Sync, live CWL) |

## One-time setup

1. **GitHub**: create a new repo (e.g. `cwl-roster`) and upload everything in this folder.
2. **Cloudflare → Workers & Pages → Create → Pages → Connect to Git**: pick the repo.
   - Framework preset: **None**
   - Build command: *(leave empty)*
   - Build output directory: **`public`**
   - Click **Save and Deploy**.
3. **Cloudflare → Storage & Databases → KV → Create**: name it `cwl-roster`.
4. **Your Pages project → Settings → Bindings → Add → KV namespace**
   - Variable name: **`ROSTER`** (exactly this)
   - KV namespace: `cwl-roster`
5. **Your Pages project → Settings → Variables and Secrets → Add**
   - Type: **Secret**
   - Name: **`ADMIN_PASSWORD`** (exactly this)
   - Value: your password (use something long; it's shared between admins)
   - Add a second secret, **`COC_API_TOKEN`**: a key from developer.clashofclans.com with IP `45.79.218.79`. Sync and live CWL need it.
6. **Deployments → latest deployment → ⋯ → Retry deployment**, so the new settings take effect.
7. Open `/admin`, enter the password, press **Sync** to fill the bucket. Click a clan to select it, click players to add them, then press **Save**.

## Notes

- Player profiles: in the admin page, click a player in a clan to set their attack rating, army and scenery. War stats come from ClashKing's war history (last 90 days, no friendly wars). Defense Rating uses Town Hall and % maxed (`defenseRating` in `public/common.js`): the Base maxed % an admin typed, otherwise hero levels (`lib/heroes.js`).
- The army list is `ARMIES` in `public/common.js`.
- Saves are live straight away. Nothing needs redeploying.
- After 10 wrong passwords, a device is locked out for 15 minutes.
- If two admins edit at once, the second save is blocked with a "reload" message instead of overwriting the first person's changes.
- To change the password, edit `ADMIN_PASSWORD` in Cloudflare and retry the deployment.
