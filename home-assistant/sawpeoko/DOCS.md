# Sawpeoko

## Open it

Turn on **Show in sidebar** and open Sawpeoko from Home Assistant. Use a trusted HTTPS connection and keep Protection mode on. Each browser keeps its own work. Save a project as a file to carry it to another device.

**Updating from the old network app?** Save work from the old browser address before updating. Open the saved file from the sidebar after the update. Clear any old **8080/tcp** host port under **Network** and restart. The old address no longer opens the editor by default.

## Optional phone cards

Leave **phone_origin** unset and **8080/tcp** empty to keep direct access off. Printed labels still work with a keyboard scanner.

On a trusted network only, you can enable read-only cards. Anyone who can reach the port and has a label link can read its card without signing in. HTTP can be read or changed in transit. Never forward the port to the internet.

1. Under **Configuration**, set **phone_origin** to your phone-facing address, for example `http://homeassistant.local:8765`. Under **Network**, set **8080/tcp** to the matching host port, here `8765`. Save and restart. Use the original address for existing labels.
2. Open the project in the sidebar. Save the CNC files with **Include batch index**. In **Shop Mode › Parts & labels**, check the address, press **Send to phones**, then **Print labels**. Test one label first.
3. After a change or reopening the panel, send again before printing linked labels. Home Assistant backups include the 50 newest sent jobs.

To disable cards, remove **phone_origin**, clear **8080/tcp**, save and restart.

## Recover unsaved work at the old address

Leave **allow_direct_editor** off unless recovering data in the old browser. This setting opens the editor without authentication. Only on a trusted isolated network, configure the exact original phone address and port above, turn it on and restart. Recover the project in the same browser, save the file, then turn it off and restart. Use the sidebar for CNC exports.

## Update

Back up Sawpeoko first. From the Mac, copy with `npm run ha:app -- --to /Volumes/local_apps`, then choose **Update** here. If Samba is only for this transfer, limit it to the Mac and the local_apps share, then stop it after copying.
