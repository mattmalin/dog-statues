# Dog Statue Atlas

A mobile-first owner workspace and public statue pages. This checkout covers Milestones 0 and 1. The database starts empty.

## Run locally on Windows

Use Node.js 24.15 or later in the 24.x series. Run these commands from the project directory.

```powershell
npm.cmd ci
Copy-Item .env.example .env
notepad .env
```

Set `LOCAL_ADMIN_PASSWORD` to a unique passphrase of at least 24 characters. Save the file, then run:

```powershell
npm.cmd run dev
```

Open [the owner sign-in](http://127.0.0.1:5173/admin) and use that passphrase. Vite prints the actual port. The first request that reads or writes records creates `.atlas/atlas.sqlite` and applies the local migration. Photos are stored under `.atlas/media/`. The browser needs JavaScript for the editor.

For real photos and notes you want to keep outside Dropbox sync, set `ATLAS_DATA_DIR` in `.env` to a local directory outside your Dropbox folder.

## Private previews, research and website updates

Open a statue editor and use **Delete statue**, or a saved potential editor and use **Delete potential statue**. A confirmation names the entry; cancelling leaves it unchanged. Confirmed deletion cannot be undone in the app. For statues it also removes the public page, RSS/directory entry and app access to associated photos. Existing Instagram posts remain on Instagram. An in-progress or uncertain Instagram publication must be checked before deletion. Potential deletion leaves any separate main statue post alone. Restore deleted record data from a backup if needed; private media files remain in storage until a separate cleanup, matching individual photo removal. Re-importing researched suggestions can recreate a deleted starter potential entry.

The editor saves private drafts. **Private preview** saves the latest text and opens an authenticated preview using the public page layout and the selected approved photos. Return to the editor to publish. Saving changes to a published statue keeps the existing public version online until **Publish website update** is confirmed. This includes the homepage, RSS, photo captions and gallery ordering. **Unpublish** hides the page and its public photos.

Research has private source titles, links, checked dates and notes, plus sculptor, unveiling details and plaque transcription fields. These are excluded from the public page and its serialized data. Write verified information into your website description when you want to publish it. The publishing checklist links to missing required fields and optional map information. Statue lists include **Resume Instagram draft** for saved Instagram preparations.

Apply `006_private_publication.sql` through `npm.cmd run migrate` before deploying. It adds the research fields and captures the current public content and photos of every already published statue. The app continues editing the draft columns and publishes a new snapshot inside its existing publication transaction. SQLite applies its matching migration automatically.

## Import a Google Maps pin

In the statue editor, paste a Google Maps share link under **Location** and select **Import location from pin**. In quick add, open **Add more details** to reach Location. Check the coordinates and address before publishing. The existing public maps link opens the saved pin when present.

The import expands supported Google short links and uses coordinates and street addresses when the resulting URL contains them. A pin with coordinates alone needs an address lookup. Set the optional server variable `ATLAS_REVERSE_GEOCODER_URL` to a trusted reverse-geocoding endpoint that accepts `lat`, `lon`, and `format=jsonv2`, returns `display_name`, and permits storing and publishing the address. Configure the provider's attribution if required. Otherwise enter the address manually. Apply `003_google_maps_pin.sql` via the usual migration command before deploying to Azure SQL. Local SQLite applies its migration when opened.

## Instagram publishing

In the full owner editor, **Open in Instagram** prepares the approved photos for the device share menu. Instagram handles the account, audience and final share. The **Publish to @dogstatues** button previews the selected photos and caption, then publishes a public feed post when you confirm in the Atlas. Both use the website description followed by `Location: City, Country`.

Open **Square crop** for a selected photo to change its zoom and position. **Save Instagram draft** stores the photo selection and crop settings on the statue, and **Resume Instagram draft** restores them later. The caption preview uses the current website description and location. When you confirm direct publishing, the Atlas generates square JPEGs from the selected crops. Apply `004_instagram_draft.sql` before deploying to Azure SQL. Local SQLite applies the migration when opened.

For a production release, apply `migrations/002_instagram.sql` via `npm.cmd run migrate` with the SQL migration principal. Ensure the Atlas runtime identity can select, insert, update and delete rows in `instagram_publications`. Deploy the new image and add the Dog Statues Unified Login token in **Azure Portal → dogatlas-app → Secrets** as `instagram-access-token`. In the container revision's environment variables, set `INSTAGRAM_ACCESS_TOKEN` to reference that secret. The token must have `instagram_basic` and `instagram_content_publish` for Dog Statues. Keep it out of Git and chat. The public domain must serve the expiring photo links at `/instagram-media/` so Meta can retrieve the JPEGs.

For a local dry run, execute `npm.cmd test` with the Playwright Chromium browser installed, or set `$env:PLAYWRIGHT_CHANNEL='msedge'` to use installed Edge. The tests use fixture photos and simulated Meta responses, including an interrupted publishing request. If a live publishing result is uncertain, use **Check publishing status** and check the @dogstatues feed. The Atlas blocks repeat publishing for that statue until the outcome is known.

## Try the Android flow

For a quick simulation, use Chrome DevTools device mode at 393 × 851 CSS pixels. To use an Android phone's camera and system photo picker, stop the loopback server, connect both devices to a trusted Wi-Fi network and run:

```powershell
npm.cmd run dev -- --host 0.0.0.0 --port 5173 --strictPort
ipconfig
```

Open `http://<computer-Wi-Fi-IPv4>:5173/admin` in Chrome on the phone. If Windows Firewall prompts, allow it on the private network. The HTTP development fixture is for test data on a trusted network. Use a trusted HTTPS origin to exercise Chrome's installed home-screen experience. The manifest and icons are supplied, and installation behavior depends on the browser and origin.

1. Tap **Add statue**. Select several JPEGs at once, or tap **Take photo**. Enter a quick private note and leave the name blank. The photos show individual progress while you type.
2. Wait for **Saved to Atlas**, then tap **Save draft**. Reopen the untitled record from the inbox. The text and photos should persist after a reload.
3. In the full editor, move a photo earlier or later and set the cover. Open **Photo details**, enter alt text and approve it for website display. Enter a name, city and country or both coordinates, and the public description.
4. Choose **Publish to website**, confirm, then open **View public page**. Try that URL in an incognito tab. The description and approved photos should appear.
5. Rename the record and let it autosave. The public link should stay the same. Change the visit status independently. Tap **Unpublish** and reload the public URL and photo URL in incognito. Both should return 404.
6. To exercise retries, turn off the connection while editing a field or uploading, then reconnect. Verify that the edited text stays in the tab and that a failed photo offers **Retry photo**. Browser refresh recovery covers text. Keep the tab open to retry the selected files.

Use your own test photos or clearly fictitious fixtures. Shut down the LAN server with Ctrl+C when done.

## Automated checks

### Photo editing

Each photo card has **Edit photo**. Adjust brightness, gamma (midtones), contrast, saturation, warmth, shadows, highlights and sharpness. **Crop and orientation** adds quarter-turn rotation, horizontal/vertical flips, straightening, crop presets and independent crop size/position sliders. Straightening automatically trims empty corners. Phone controls have a pinned preview and save actions. Hold **Before** with touch/mouse, or hold Space/Enter while the comparison button is focused, to see the unedited image. Cancel discards adjustments after confirmation; **Reset adjustments** starts again with neutral controls.

**Save for** chooses Website, Instagram, or Website and Instagram. Each destination has its own version. **Load website settings / Load Instagram settings** lets you start with either saved recipe; switching destination loads that destination's saved settings and asks before discarding unsaved adjustments. **Version to use → Original (unedited)** restores the unedited image for the selected destination(s) when saved. **Download original** retrieves the untouched uploaded file. Edits start from the unchanged web-sized baseline (up to 1800 pixels on the longest edge), rather than applying changes repeatedly to previously edited JPEGs. The live preview uses a smaller image for speed.

Website saves remain private until **Publish website update**. Private previews, owner thumbnails and JPEG downloads show the selected website draft version. Published pages and homepage thumbnails use the exact version captured at publication, including its dimensions. Resetting or saving further edits does not change that published image until another website publication. Instagram preparation and device sharing use the independently selected Instagram version; its existing square-crop controls apply afterwards. Changing an Instagram version requires reviewing an open post preview again. Signed Meta image URLs bind the selected immutable version as well as the crop/expiry, so a later edit cannot change an image already being fetched for a confirmed post. Photo alt text, credit, permission, position and cover selection are preserved by image adjustments.

Migration `011_photo_edits.sql` adds destination pointers and an edit revision to media metadata, plus the `photo_edits` version/settings table. SQLite migrates automatically; SQL deployments must back up and run `npm.cmd run migrate` before deploying. Revisions protect against stale photo edits independently from statue autosave. No Azure resources or npm dependencies are added. Existing database exports include edit settings and version records; recursive media backups include original uploads, baseline images and immutable edited JPEGs/thumbnails under `statue/photo/edits/version/`. Keep both stores for recovery. Older application images from before this feature ignore the edit pointers and would display baseline photos; use a compatible image for rollback if edited photos have been published.

Run `npx.cmd playwright test tests/photo-edits.spec.ts --workers=1` for targeted checks with the isolated database (set `PLAYWRIGHT_CHANNEL=msedge` for installed Edge). These exercise pixel transformations, the mobile/desktop editor, comparison, crop/orientation, independent destinations, original reset, unpublished/public isolation, immutable signed Instagram images, failed saves and stale-edit rejection.

### Potential statue references

In a statue's private editor, **Potential reference** jumps to a research panel. Suggestions use the current statue name and location; search matches saved potential-record fields, notes, source URLs and image details. **View research** previews a candidate; **Link this potential record** saves the association. A statue entry has at most one linked potential record. You can explicitly replace it or remove the link. These actions never copy content or alter any existing statue fields, media, revision or publication snapshot, and do not interfere with the field autosave. Reference images remain external research references, not uploaded photos or permissions.

The linked panel loads current saved research when the editor opens, refreshes on returning to the tab, and offers **Refresh research**. Unsaved changes in the potential editor are not visible until saved. **Open potential record** opens its editor in another tab. The link and research are private: public pages, private public-page previews, RSS and Instagram captions exclude them.

Potential lists show a separate **Catalogue stage**, with a filter under **More filters**: **Active potential** means no linked statue entry; **In draft** means a linked entry exists but none is currently published (including hidden entries); **Already published** means at least one linked entry is currently published. This stage is derived, not manually edited. Linking does not archive a potential record or change its existing research/visit status. If more than one statue entry references the same potential record, a currently published entry takes priority. Potential editors show their stage and links back to the statue editors. Removing either record removes the association and preserves the other record.

SQLite applies migration 010 automatically. Production SQL needs `010_potential_links.sql` via `npm.cmd run migrate` before deploying this version. Database backups include the new `dog_statues.statue_potential_links` table; no new Azure resources or file storage are required. Run `npx.cmd playwright test tests/potential-reference.spec.ts --workers=1` (with `PLAYWRIGHT_CHANNEL=msedge` for installed Edge) to check suggestions/search, latest research, field preservation, private/public separation, stages, deletion and stale-link protection in the isolated test database.

### Video clips

The statue editor's **Videos** section accepts multiple MP4, MOV or WebM files, or **Record video** on a phone. Each statue can hold six clips, up to 100 MiB and 90 seconds each, at up to 4K input resolution. Uploads show progress, process one at a time, and offer **Retry video** if interrupted. Keep the editor tab open until completion; selected files cannot be recovered after closing it. **Video details** provides a description, credit, website permission and optional WebVTT captions for speech/meaningful sound. Reorder clips with the arrows. Removal asks for confirmation. Originals remain in private storage for backup/recovery after record/clip removal, as with photos.

Clips begin private. Approve each clip and use **Private preview**, then **Publish to website / Publish website update** to include approved clips in the public Gallery. Later edits stay in the draft until the next publication. One approved video can satisfy the media requirement without a photo. Public videos use native controls, inline playback and no autoplay; video bytes load on demand, with byte-range support for seeking. Captions, descriptions and credits use the published snapshot. Public routes never expose originals. Unpublishing hides clips/posters/captions, and deleting a clip revokes its media URL immediately. Republish after deleting to remove it from an existing published gallery. Instagram preparation still uses photos only.

FFmpeg validates/decodes each file, applies orientation, and creates an MP4 with H.264/AAC, a maximum 1280-pixel edge, 30 fps and a JPEG poster. Public derivatives omit source metadata such as GPS. Original audio is retained; captions are owner-written, with no generated transcript. Uploads and transfers use disk/streams rather than loading whole videos into app memory. Processing is limited to one clip per app process, with a bounded duration and timeout. Videos share the existing private media store and have metadata in the separate `video_assets` table.

On this Windows PC the portable tools are already installed under ignored `.atlas/tools`. For another Windows checkout, run `powershell -ExecutionPolicy Bypass -File scripts/setup-video-tools.ps1` once; it downloads checksum-verified x64 FFmpeg tools (also usable through Windows ARM64 emulation). Alternatively install current FFmpeg/ffprobe on PATH, or set the `ATLAS_FFMPEG_PATH` and `ATLAS_FFPROBE_PATH` process environment variables before starting the app. On Debian/Ubuntu, install `ffmpeg` through apt. The Docker image and GitHub validation workflow install it automatically. [FFmpeg documentation](https://ffmpeg.org/documentation.html).

SQLite applies migration 009 on startup. Before deploying to SQL, take the paired SQL/media backup, run `npm.cmd run migrate` as the migration principal to apply `009_videos.sql`, then deploy the new image. The migration grants the existing Dog Statues runtime identity access to its new table. The image sets `BODY_SIZE_LIMIT=101M`; update any explicit older override to that value. The feature adds no Azure resource. Existing whole-database backups include video metadata/captions; the recursive media backup includes original clips, converted MP4s and posters. Include a playing clip and its captions in recovery checks. Test local previews against SQLite or a migrated test database rather than an unmigrated production database.

Run `npx.cmd playwright test tests/videos.spec.ts --workers=1` for targeted checks (set `PLAYWRIGHT_CHANNEL=msedge` in PowerShell when using installed Edge). Tests use synthetic clips in the isolated SQLite store and check permissions, publication snapshots, range requests, removal, retry/idempotency, validation, MOV orientation and WebM audio conversion.

Both **All statues** (and the draft inbox) and **Potential future dog statues** have search, status and sort controls above the records. Search is case/accent insensitive and matches every entered word across saved text, locations, coordinates, statuses, notes, sources and image metadata, including credits. It searches the current editable record, rather than an older published snapshot or the contents of linked websites/images. Use **More filters** for country/city, images, map details and sources; statue records also have editorial/visit status and saved Instagram preparation filters. Combine filters to narrow the results. Sorting includes name, city/country, creation/update date and image count; potential entries retain **London first** as the default. **Reset filters and sort** restores the defaults (including hiding archived potential entries). Controls apply immediately and reset when you leave/reload the page. The potential map uses the same filtered records as the list. No database migration is required.

To check these controls specifically, run `$env:PLAYWRIGHT_CHANNEL = 'msedge'` followed by `npx.cmd playwright test tests/record-lists.spec.ts --workers=1`. These checks create private fixtures in the isolated test database and exercise search across notes/source/image metadata, combined filters, sorting, reset, map counts and phone-width layouts.

The owner area's **Potential future dog statues** catalogue stores research leads separately from statue posts. It supports searching, a London filter, visit statuses, editable notes and sources, Google Maps links and coordinate import. Open **Researched suggestions → Add researched suggestions** to import the curated research, including all 47 supplied London CSV records with seven initial duplicates merged. The 55 entries include one archived historical record; select **All** to see it. Re-importing preserves your edits. See [research/README.md](research/README.md) for provenance and unresolved details.

The catalogue uses explicit **Save potential statue** actions. It never publishes a record. SQLite adds migration 007 automatically; SQL deployments must run `npm.cmd run migrate` before releasing this feature. Azure's existing whole-database backups/BACPAC exports include `dog_statues.potential_statues`; local backups of the complete data directory include the SQLite table. After a recovery, check a research note, a pin and an archived entry as well as the statue posts.

Its embedded map follows the same search, London and status filters as the list. Use **Fit results** after panning; tap numbered markers to see all entries at nearby or shared locations. Outlined markers are approximate research/postcode locations. Saved coordinates take priority, and records without a usable location are listed under **entries need coordinates**. Select **All** to include archived entries. Maps use Leaflet and attributed OpenStreetMap tiles, with no API key or paid Azure mapping resource.

In a potential entry, **Research images → Add image link** accepts a direct HTTPS image URL, its source page, credit and licence/permission notes. **Use as thumbnail** moves an image first; save the record to keep the change. To add the curated images to existing candidates, use **Researched suggestions → Add researched images** on the catalogue page. Repeating it preserves existing links and the chosen first image. New researched suggestions include their image references automatically. The research includes product editions and a labelled 3D model render where an installation photograph was unavailable.

Owner statue lists show the cover photo or first uploaded photo; potential lists show the first research image. Remote images may be moved, blocked or removed by their hosts. These are private reference links, not downloaded archival copies or publication permissions. Backups include the stored URLs, source pages, credits and notes. Apply SQL migration `008_potential_images.sql` before deployment; local SQLite migrates automatically. No Azure services or keys are added.

For a focused catalogue check, set `$env:PLAYWRIGHT_CHANNEL = 'msedge'` if using installed Edge, then run `npx.cmd playwright test tests/potential.spec.ts --workers=1`. This uses the isolated test database, not your configured production database.

```powershell
npx.cmd playwright install chromium
npm.cmd run check
npm.cmd run lint
npm.cmd test
```

To use already-installed Chrome, set `$env:PLAYWRIGHT_CHANNEL = 'chrome'` before running tests. The suite builds the production bundle, then uses an isolated SQLite database and filesystem under the ignored `test-results` directory with a development-only sign-in fixture. It runs in Chromium at Android and desktop viewport sizes. The test server uses port 4177.

## Optional local SQL Server and Azurite

Use a dedicated empty SQL Server database. Add a `DATABASE_URL` to `.env`, for example `Server=localhost,1433;Database=atlas;User Id=<local-user>;Password=<password>;Encrypt=true;TrustServerCertificate=true`. The latter certificate setting is for local testing. Run `npm.cmd run migrate` before starting the app. Leave the variable empty to use SQLite.

For Azurite, set `AZURE_STORAGE_CONNECTION_STRING=UseDevelopmentStorage=true`, start Azurite on its default ports and create a private blob container named `atlas` using its emulator connection in Storage Explorer. Change `AZURE_STORAGE_CONTAINER` if using another name. With both Blob settings unset, media uses local files.

## Local backup and recovery

Stop the local server before copying the entire `.atlas` directory, or the configured `ATLAS_DATA_DIR`. The directory contains private notes and original photos. Store the copy in private storage. To check recovery, set `ATLAS_DATA_DIR` to the copy, restart the app and open a draft and photo. Keep this directory outside `static/`. SQL Server and Blob users need backups of both stores. Owner exports and cloud recovery drills belong to the next milestone.

See [DECISIONS.md](DECISIONS.md) for the implementation choices and [the Azure infrastructure draft](infra/README.md) for the proposed deployment.
