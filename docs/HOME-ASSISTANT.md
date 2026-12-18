# Sawpeoko in Home Assistant

Sawpeoko runs as a Home Assistant app (Home Assistant's new name for an add-on). It is in the sidebar, and every computer, tablet and phone on the house network opens it at `http://homeassistant.local:8765`.

## Install it (once)

1. **Home Assistant:** **Settings > Apps > Install app**, search for **Samba share**, then **Install**. On its **Configuration** tab, set a **password** and save. Then **Start**.
2. **Mac:** in Finder, **Go > Connect to Server** (Cmd + K), type `smb://homeassistant.local`, then **Connect**. Sign in as `homeassistant` with that password and pick **local_apps**. It mounts at `/Volumes/local_apps`.
3. **Terminal, in the sawhorse folder:**

   ```sh
   npm run ha:app -- --to /Volumes/local_apps
   ```

   It builds the app (about a minute). The last line reads `ha:app: copied to /Volumes/local_apps/sawpeoko`.
4. **Home Assistant:** **Settings > Apps > Install app**. In the top-right menu (⋮), choose **Check for updates**, then refresh the page. Under **Local apps**, pick **Sawpeoko**, then **Install**. The box builds it, which takes a few minutes on a Raspberry Pi. Then **Start**, and turn on **Show in sidebar** and **Watchdog**.
5. **Check it:** the app's **Log** tab reads `Sawpeoko is up on port 8080 for the network, 8099 for Home Assistant`. Open **Sawpeoko** in the sidebar. On a phone on the same Wi-Fi, open `http://homeassistant.local:8765`. If the phone cannot find it (some Android phones), use the box's address from **Settings > System > Network**, like `http://192.168.1.20:8765`.

If a step goes wrong, send back the text of the app's **Log** tab. If Sawpeoko does not show under Local apps, send the lines that mention `sawpeoko` under **Settings > System > Logs**, with **Supervisor** chosen in the top-right menu.

## Update it

Run step 3 again. Then, on **Settings > Apps > Sawpeoko**, press **Update**. If it is not offered, choose **Check for updates** in the app store menu first.

## What to expect

- Everything works from the network address, Carbide Create files included.
- Each browser keeps its own projects, as before. The phone does not see the Mac's projects. Carry a project as a file.
- **Save** downloads the file. Browsers save in place only over HTTPS.
- The network address has no password. Anyone on your Wi-Fi can open the app, but no project is kept on the box. Do not forward port 8765 on the router.
- Next: scanning a part label on a phone opens that part's card.

## How it is put together

| Piece | What it does |
|---|---|
| `home-assistant/sawpeoko/` | The app's `config.yaml`, `Dockerfile` and `DOCS.md` (the app's own Documentation tab). |
| `packages/shop-server/server.mjs` | Serves the built app. Node's own modules only. Port 8080 (8765 on the box) for the network. Port 8099 for the sidebar, which answers Home Assistant's Supervisor (172.30.32.2) alone, as the [ingress guide](https://contributors.home-assistant.io/apps/guides/ingress/) asks. |
| `scripts/ha-app.mjs` | `npm run ha:app`: the production build, the server and the app folder in `dist-ha/sawpeoko`, with a version that only goes up (`2026.12.18.1532`), copied with `--to`. |
| `src/lib/secureContext.ts` | Over plain http, browsers give no `crypto.randomUUID` and no Web Crypto. This supplies the first. Bench and shop-mark keys use the app's own SHA-256. |

The sidebar serves the app under a path that changes per install, so the build keeps every URL relative (the default; `VITE_BASE` builds are refused). Tested by `packages/shop-server/server.test.ts` and `e2e/shop-server.spec.ts`. That spec opens the app over plain http at a name that is not this computer, saves Carbide Create files, and loads it through a stand-in for the sidebar's path.

The app follows Home Assistant's [app configuration](https://contributors.home-assistant.io/apps/reference/configuration/), [container image](https://contributors.home-assistant.io/apps/guides/dockerfile/) and [first app](https://contributors.home-assistant.io/apps/first-app/) guides, read 2026-12-18.
