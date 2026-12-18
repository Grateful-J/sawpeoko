# Sawpeoko

## Open it

- **Here:** turn on **Show in sidebar** on this page, then pick **Sawpeoko** in the sidebar.
- **On a phone, tablet or the shop computer:** open `http://homeassistant.local:8765`. If that does not load (some Android phones), use this box's address instead: **Settings > System > Network**, for example `http://192.168.1.20:8765`. Bookmark it, or add it to the home screen.

To use another port, change **8080/tcp** under **Network** on this page.

## Where your work is kept

Each browser keeps its own projects, as before. To carry a project to another device, save it to a file and open that file there. **Save** downloads the file: browsers save in place only over HTTPS.

## Part labels on phones

1. On the Mac, open Sawpeoko **from this sidebar** (only the sidebar can send). Save the CNC files with **Include batch index**.
2. **Shop Mode › Parts & labels:** check **Phone address**, press **Send to phones**, then **Print labels**.
3. Scan a label with a phone's camera: it opens that part's card, the rack first.

Send again after moving a part to another rack. Sent parts are kept in this app's folder, which is in Home Assistant's backups.

## Update

On the Mac, in the Sawpeoko folder: `npm run ha:app -- --to /Volumes/local_apps`. Then **Update** on this page.
