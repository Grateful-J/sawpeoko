# Sawpeoko in Home Assistant

Open Sawpeoko in the Home Assistant sidebar over trusted HTTPS. Keep Protection mode on. The add-on starts with direct network access off, even if an old host port is still mapped. The editor and CNC exports use the signed-in sidebar.

## Before updating an existing installation

Save any work at the old direct address as project files **before updating**. The sidebar uses different browser storage. Open those files in the sidebar after the update. Back up the app data and clear any old **8080/tcp** host mapping. Remove router forwards and public proxy routes to this port. Direct links on printed labels require the optional setup below. The editor stays off on that port by default.

## Install it (once)

1. **Home Assistant:** **Settings > Apps > Install app**, search for **Samba share**, then **Install**. Choose a unique password. For a dedicated transfer, set `enabled_shares` to just `local_apps` and restrict `allow_hosts` to the Mac. Require signing if supported. Check other uses before changing an existing share. Save and start. See [Samba options](https://github.com/home-assistant/addons/blob/master/samba/DOCS.md).
2. **Mac:** in Finder, **Go > Connect to Server** (Cmd + K), type `smb://homeassistant.local`, then **Connect**. Sign in as `homeassistant` with that password and pick **local_apps**. It mounts at `/Volumes/local_apps`.
3. **Terminal, in the sawhorse folder:**

   ```sh
   npm run ha:app -- --to /Volumes/local_apps
   ```

   Check the final copy confirmation. Eject the share. If Samba is just for installs, stop it and disable Start on boot between transfers.
4. **Home Assistant:** **Settings > Apps > Install app**. In the top-right menu (⋮), choose **Check for updates**, then refresh the page. Under **Local apps**, pick **Sawpeoko**, then **Install**. The box builds it, which takes a few minutes on a Raspberry Pi. Then **Start**, and turn on **Show in sidebar** and **Watchdog**.
5. Check that the app log reports port 8099 for Home Assistant. Open the sidebar and verify the old direct port is unreachable. Keep **phone_origin** unset and **8080/tcp** empty unless you need direct phone links.

## Update it

Follow the backup and migration steps above. Repeat the transfer, then choose **Settings > Apps > Sawpeoko > Update**. If necessary, choose **Check for updates** in the app store first.

## Optional part labels on phones

By default a label holds only a part code. A keyboard scanner works offline. Enable phone links only on a trusted network. Anyone with network access and a known label can read the card without a login. HTTP can be read or changed in transit. Never forward the port to the internet.

1. In **Configuration**, set **phone_origin** to the address your phone will use, without a path or trailing slash. For example, use `http://homeassistant.local:8765` or the box's private IPv4 address with the same port. For previous labels use the exact original address.
2. Under **Network**, map **8080/tcp** to the matching port, here `8765`. Save and restart. Only card URLs work. The root page and shop API return 404. A trusted HTTPS proxy must terminate TLS, preserve the original Host header and stay private. The card listener itself speaks HTTP.
3. In the sidebar, open the project, save CNC files with **Include batch index**, then open **Shop Mode › Parts & labels**. Check the fixed address, save racks and bags, press **Send to phones**, then **Print labels**. Scan one before printing the batch.
4. Send again after changes or reopening the panel. Only the current acknowledged job gets linked labels. Backups include the newest 50 jobs.
5. To turn cards off, remove **phone_origin**, clear **8080/tcp**, save and restart. Check a previously working link.

## Recover work at the old address

If an unsaved project is still in the old browser, use a trusted isolated network. Enable the steps above with the exact previous address and set **allow_direct_editor** to true. Save and restart. This temporarily serves the editor without a login to anyone who can reach the port. Open the old address in the same browser profile and save your work as a file. Turn **allow_direct_editor** off and restart immediately. Close the port too if phone cards are unnecessary. Use the signed-in sidebar for CNC files. The direct port never exposes the shop API.

## Protect saved cards

A printed code must belong to one job. If two older jobs share a label, the box hides that card. Send the corrected job without the duplicate before reusing the label. The other cards remain available.

If the box cannot read its saved cards, it refuses to overwrite them. Save a copy of the app data, restore a known good backup of Sawpeoko and restart. A missing file starts an empty store.

## How it is put together

| Piece | What it does |
|---|---|
| `home-assistant/sawpeoko/` | The app's `config.yaml`, `Dockerfile` and `DOCS.md` (the app's own Documentation tab). |
| `packages/shop-server/server.mjs` | Serves the built app. Node's own modules only. Internal port 8080 serves optional cards and separately enabled editor recovery via [app options](https://contributors.home-assistant.io/apps/guides/options/). Port 8099 for the sidebar, which answers Home Assistant's Supervisor (172.30.32.2) alone, as the [ingress guide](https://contributors.home-assistant.io/apps/guides/ingress/) asks. |
| `scripts/ha-app.mjs` | `npm run ha:app`: the production build, the server and the app folder in `dist-ha/sawpeoko`, with a version that only goes up (`2026.12.18.1532`), copied with `--to`. |
| `packages/shop-server/parts.mjs` | The sent parts and the phone card. `PUT /api/parts` on the sidebar's port only, every field checked, kept in `/data/parts.json`. `GET /P/<label code>` is the card: no script, its own strict policy. |
| `src/progress/phones.ts` | **Send to phones** and the link a label's QR holds: `HTTP://<BOX>:8765/P/SHOP-…`, upper case so the QR stays in its small alphanumeric mode. |
| `src/lib/secureContext.ts` | Over plain http, browsers give no `crypto.randomUUID` and no Web Crypto. This supplies the first. Bench and shop-mark keys use the app's own SHA-256. |

The sidebar serves the app under a path that changes per install, so the build keeps every URL relative (the default; `VITE_BASE` builds are refused). Tested by `packages/shop-server/server.test.ts` and `e2e/shop-server.spec.ts`. That spec opens the app over plain http at a name that is not this computer, saves Carbide Create files, and loads it through a stand-in for the sidebar's path.

The app follows Home Assistant's [app configuration](https://contributors.home-assistant.io/apps/reference/configuration/), [container image](https://contributors.home-assistant.io/apps/guides/dockerfile/) and [first app](https://contributors.home-assistant.io/apps/first-app/) guides, read 2026-12-18.
