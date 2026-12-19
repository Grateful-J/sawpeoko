# Sawpeoko

Turn on **Show in sidebar**, then open **Sawpeoko** from Home Assistant over HTTPS. Keep **Protection mode** on. Leave the network port empty for normal use.

- In **Kitchen**, enable **Cabinet generator** to create cabinets or **Room layout** to draw walls.
- Each browser keeps its own projects. To switch devices, choose **File → Save As**, transfer the `.shz` file and choose **File → Open**.

## Phone cards (optional)

A keyboard scanner works with plain labels. For camera links, use a trusted network only. Anyone who can reach the port and has a label link can read that card. HTTP is unencrypted. Never forward this port to the internet.

1. In **Configuration**, set `phone_origin` to `http://homeassistant.local:8765` without a trailing slash. Under **Network**, set **8080/tcp** to `8765`. Leave `allow_direct_editor` off. Save and restart.
2. From the sidebar, save CNC files with **Include batch index**. In **Shop Mode → Parts & labels**, check the address, select **Send to phones**, then **Print labels**.
3. Test one label before printing the batch. The base address returns 404 by design. Send again after edits or reopening the panel.

A card shows where the part is, then its cabinet's assembly steps with this part's step marked, then the cabinet's hardware guides. The steps go only when the open project's cabinets match the batch; otherwise the app says so and sends the parts without them.

Sawpeoko keeps cards for the 50 most recent jobs. If two jobs share a label, correct the duplicate and send again.

**Turn cards off** by removing `phone_origin` and clearing **8080/tcp**. Save and restart.

## Recover a project from the old address

On an isolated network, set `phone_origin` and **8080/tcp** to match your old address and port. Temporarily enable `allow_direct_editor` and restart. Anyone on that network can now open the editor without signing in. Save the project from the original browser, disable the setting immediately and restart. Clear both phone settings too if you don’t use cards.
