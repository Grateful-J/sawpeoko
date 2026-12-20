# Unload a sheet on two computers

**Shop sync starts off.** You can use **Check parts after cutting** on one computer without an account. The optional service shares part marks and sheet confirmations while the panel is open.

If you use [Home Assistant projects](HOME-ASSISTANT.md#one-project-for-the-shop), confirm the sheet, save the project and open that revision on the next computer. The extra Cloudflare service is only for sharing live checks between open panels.

## Upstairs and in the shop

1. Export once with **Save labels and sheet order** left on, then save the tracked project. Open copies of that same project on both computers. Starting two layouts creates separate records.
2. Open **Cut list → Progress → Check parts after cutting**. To share, expand **Shop sync** on each computer, enter the same Worker URL and shop key, then **Connect**. Check the time of the last sync and the pending count.
3. Match the batch, filename and printed labels. Tap **Good** or **Failed** on each piece. Tap the selected result again to clear it. While offline, keep using the same browser profile. Closing the panel disconnects it. Reconnect to send outstanding marks.
4. Resolve any **Check** against the actual piece. When every piece has a result, press **Confirm sheet** and save the project. Only confirmation on this computer updates its cut record and [recut queue](PROGRESS.md#a-part-failed).
5. On the other computer, **Confirmed elsewhere** means the sheet has already been handled. Review and confirm it locally to catch up. Do not run it again. If both machines were offline, let both finish syncing and check for disagreements first.
6. Use one computer for replacement orders. Review the queue for other changed parts too. **Only these, keep my other files** groups work that still needs a layout. Stock and fit determine how many sheets it takes. After export, save and transfer the updated project and files.

### Corrections and recovery

- Before confirmation, unconfirmed marks live in this browser. Clearing site data can lose unsent work. A saved project carries the local cut record. Keep backups.
- After confirmation, close unloading and correct the sheet under **Cut**. Reopen unloading and use **Share this project’s checked result** to publish the correction. After undoing a confirmation, use **Withdraw shared confirmation** if needed. Check the other computer too. It keeps its own cut record until you correct it there.
- The regular **It is cut** workflow stays local. Use **Compare progress** for saved copies. Save the project for [bench marks](PROGRESS.md#from-cutting-to-assembly), holds and notes. Model changes, CAM files and replacement layouts travel separately. Sync cannot prevent two operators from running the same job.

## Optional setup for a single trusted shop

Use the web app over HTTPS or localhost. The packaged desktop app restricts connections. To use it with a Worker, a private build must also allow that exact HTTPS origin in the existing Tauri `connect-src` policy. Keep the rest of the policy intact.

1. Use a Cloudflare account and a separately installed Wrangler CLI. From `shop-sync/`, run `wrangler login` and `wrangler d1 create shop-marks`. Leave automatic configuration off if prompted. See [Cloudflare's D1 guide](https://developers.cloudflare.com/d1/get-started/).
2. Copy `wrangler.example.toml` to the ignored `wrangler.toml`. Enter the D1 database ID and set `SHOP_ORIGINS` to the exact app origins, separated by commas. Include scheme and any port, with no path or trailing slash. Use a unique Worker name if needed. Keep the source tree together so the Worker can import the shared validator.
3. Run the following in that directory. At the secret prompt paste a random password of at least 32 ASCII letters and digits from a password manager. The service refuses marks until the key is set.

```sh
wrangler d1 execute shop-marks --remote --file=./schema.sql
wrangler deploy
wrangler secret put SHOP_KEY
```

4. Use the deployed HTTPS origin without a path in **Worker URL**. Verify the address before entering the key. The first successful connection pins that job to the service in this browser. Test with a spare tracked project first, including a disconnect and a conflicting mark.

Anyone with the shared key can submit marks for known jobs. Keep it out of source, builds and project files. Sawpeoko keeps it in memory for the connection. To rotate it, repeat the [secret command](https://developers.cloudflare.com/workers/configuration/secrets/) and reconnect both computers. The D1 history contains hashed job and sheet IDs, positions in the parts list, results and edit IDs. It persists until removed by the account owner. Disconnecting stops exchange and leaves existing records in place.

Each connected panel normally checks every five seconds. Two computers open eight hours make about 11,520 polls, plus setup, retries and catch-up. Review [Workers limits](https://developers.cloudflare.com/workers/platform/pricing/) and [D1 limits](https://developers.cloudflare.com/d1/platform/pricing/) along with other usage on the account. If service stops, local marks can continue until browser storage fills.
