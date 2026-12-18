# Sawpeoko in Home Assistant

Use the signed-in sidebar on [Home Assistant OS](https://www.home-assistant.io/apps/). **No extra port is needed.** For a fresh checkout, [prepare the browser build](../README.md#run-the-browser-build) through `npm run wasm`.

## Install from a Mac

1. In **Settings → Apps → Install app**, install **Samba share**. Set a unique password. For a dedicated share, limit `enabled_shares` to `local_apps` and `allow_hosts` to your Mac’s local IP. Save and start [Samba](https://github.com/home-assistant/addons/blob/master/samba/DOCS.md).
2. In Finder, press **⌘K**, enter `smb://homeassistant.local`, sign in with your Samba credentials and select **local_apps**.
3. In Terminal, from the Sawpeoko project folder, run

   ```sh
   npm run ha:app -- --to /Volumes/local_apps
   ```

   Wait for `ha:app: copied to /Volumes/local_apps/sawpeoko`. Eject the share. If Samba is only for transfers, stop it and turn off **Start on boot**.
4. Open **Settings → Apps → Install app → ⋮ → Check for updates**. Refresh the page. Under **Local apps**, choose **Sawpeoko → Install → Start**. Turn on **Show in sidebar**.

## Open and save

Open **Sawpeoko** in the sidebar over HTTPS. Keep **Protection mode** on. Leave **8080/tcp** empty, **phone_origin** unset and **allow_direct_editor** off.

Choose **Kitchen** to enable the cabinet generator. Projects stay in each browser. Use **File → Save As** to save a `.shz` file, then **File → Open** on another device.

For QR labels, open **Settings → Apps → Sawpeoko → Documentation** or read [Phone cards](../home-assistant/sawpeoko/DOCS.md#phone-cards-optional).

## Update

Back up Sawpeoko. If you used the old port 8765, save projects there first and clear the old **8080/tcp** mapping. Never forward that port on your router. Start Samba, repeat steps 2–3, then choose **Settings → Apps → Sawpeoko → Update**.

Missing app or update? [Check for updates](https://contributors.home-assistant.io/apps/first-app/) again. Check **Settings → System → Logs → Supervisor** for `sawpeoko`.
