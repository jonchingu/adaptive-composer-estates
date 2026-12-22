---
id: agent-photos
node:
release:              # not assigned to a release yet
after: []
next: []
part-of:
outcome:
---

# Quick-listing fixes and listing photos (R2)

Status: all of it is on `main` and live since 2026-12-13 (about 08:25 KST), including the GPS fix for pictures appended to a JPEG, the repeated-publish fix and deleting a listing. AGENT_TOKEN was replaced first, and the old one now answers 401. Checked live: `/api/listings` 200, and `/api/agent/listings` and an agent DELETE without a token 401. Still to do: the signed-in checks in step 8. Steps 2 and 3 were not repeated in full on the merged build.

## Retest checklist, 2026-12-09

Run this in a **separate session** from the one that built the branch, on a clean checkout of `feat/agent-photos`. Every box must pass before the deploy steps start. If one fails, stop, fix it on the branch and start the checklist again from the top.

Rules for the whole run:
- Never print, paste or commit `.dev.vars`, `.env.agent` or `.env.proxy`. Never commit people's photos. Use only the generated test images below.
- Don't touch `wrangler.jsonc`. Every wrangler command passes `-c wrangler.d1.jsonc`.
- Commit locally only, with no trailers. Don't push or merge.

### 1. Setup

- [ ] `git status` is clean and `git log --oneline integrate/agent-pages..HEAD` shows the 5 branch commits.
- [ ] `bun install`, then `bun run check` passes (typecheck, lint, all tests; 339 or more pass, 0 fail).
- [ ] Fresh local database. First look at what's in `.wrangler/state`, then remove it, then run `bunx wrangler d1 migrations apply estates --local -c wrangler.d1.jsonc`. Migrations 0001–0008 apply with no errors.
- [ ] `.dev.vars` holds a **local-only** test `AGENT_TOKEN` of 32+ characters, never the production one. Check only that the key is there (`grep -c '^AGENT_TOKEN=' .dev.vars` prints 1), without printing the value.
- [ ] Start the site with `CF_CONFIG=wrangler.d1.jsonc bun run dev` (the `agent-photos` entry in `.claude/launch.json`). `/estate` loads with no console errors.
- [ ] Make the test images in the scratchpad, not in the repo:
  ```bash
  python3 -I -c "
  from PIL import Image
  im = Image.new('RGB', (4000, 3000), (120, 160, 200))
  ex = Image.Exif(); ex[0x8825] = {1: 'N', 2: (22.0, 19.0, 9.0), 3: 'E', 4: (114.0, 10.0, 9.0)}
  im.save('gps.jpg', exif=ex, quality=85)
  im.save('prog.jpg', exif=ex, quality=85, progressive=True)
  im.resize((800, 600)).save('small.png')
  im.resize((800, 600)).save('small.webp')
  open('evil.svg', 'w').write('<svg xmlns=\"http://www.w3.org/2000/svg\"><script>alert(1)</script></svg>')
  "
  ```
  `gps.jpg` carries GPS EXIF. To check a file, run `python3 -I -c "import sys; from PIL import Image; print(dict(Image.open(sys.argv[1]).getexif().get_ifd(0x8825)))" gps.jpg`: it prints the GPS fields, or `{}` when there are none.

### 2. Quick listing (/agent/new), desktop and phone width

Sign in with the local test token. For each message below, paste it, choose nothing else, and press read.

- [ ] `月租 15000` typed in the price box with sale/rent blank: reads as **rent**, HK$15,000.
- [ ] `叫價 438萬` with **rent** chosen: a red item says the label clashes, and publishing is blocked.
- [ ] A message with no sale/rent word and no price label: sale/rent stays **blank**, "請選擇售盤或租盤。" shows and publishing is blocked until one is picked.
- [ ] `將軍澳 新都城 2座 …`: area 將軍澳, estate 新都城, block 2座.
- [ ] `馬鞍山新港城 …`: area 馬鞍山, estate 新港城. The area isn't repeated in the title or copy.
- [ ] `大埔道 唐樓 …`: estate blank, with the warning that 大埔道 looks like a street.
- [ ] A sale listing with rooms but no halls: the review notes that halls weren't given. After publishing, the sale page shows `2 房` (no made-up `1廳`) and **no 放盤到期日**.
- [ ] The public summary on the card and in the drawer reads as sentences, with no run-on line and no bullet marks.
- [ ] The chosen title shows on the /estate card, in the rent drawer and on the sale page.
- [ ] Double-click publish (or publish, go back, publish again): only **one** listing is made.

### 3. Photos in the browser (desktop and phone width)

- [ ] Add `gps.jpg`, `prog.jpg`, `small.png` and `small.webp`. Each shows a preview, then becomes ready. The first is marked 封面.
- [ ] Add `evil.svg`: refused with "只接受 JPEG、PNG 或 WebP 相片。", and nothing is uploaded.
- [ ] Pick more files than the free slots: only the free slots fill, and the count stays at most 10/10.
- [ ] Move a photo left or right: the cover changes. Remove one: it disappears.
- [ ] Publishing is blocked while a photo is uploading, or while a failed one remains.
- [ ] Publish. On `/agent` the row shows the cover and `N 張相片`. On `/estate` the card shows the cover. The rent drawer shows the cover large and thumbnails that switch it. The sale page gallery reads `共 N 張相片`.
- [ ] A listing with no photos still shows 暫無相片 on the workspace row, the card or drawer, and the sale gallery.
- [ ] Edit the listing: its photos load in order. Reorder, remove one, save. The public pages show the new order, and the removed photo's `/api/photos/<id>` is 404.
- [ ] Hide the listing from `/agent`. In a **private window** (no cache), its `/api/photos/<id>` URLs are 404. Editing the hidden listing still shows its photos. Show it again and the URLs are 200.
- [ ] Hide or show quickly more than 30 times in a minute: "操作太頻密，請一分鐘後再試。" shows, not a generic error.
- [ ] `/agent` lists only the agent's own listings: no demo (示例) rows, and the counts match.

**Deleting (/agent, slide to confirm), at desktop and phone width**

- [ ] 刪除樓盤 opens a dialog with the listing's title, id, photo count and "永久刪除，無法復原". It suggests 隱藏樓盤 for taking a listing down only for a while.
- [ ] Drag the handle halfway and let go: it springs back and nothing is deleted. Tapping the track does nothing.
- [ ] Keyboard: Tab to the handle, then ArrowRight steps it along. Escape (or 取消) closes the dialog with nothing deleted.
- [ ] Slide to the end: "刪除中…", then the row is gone, 已刪除樓盤 shows and the counts update. The listing's `/estate` card and sale or rent page are gone, and its photos are 404 on both photo routes.
- [ ] Stop the Worker and slide to delete: an error toast shows, the handle goes back to the start and the row stays.

### 4. API checks with curl (local Worker)

Read the token into a shell variable without echoing it, e.g. `T=$(grep '^AGENT_TOKEN=' .dev.vars | cut -d= -f2-)`. Never `echo $T`.

- [ ] `GET /api/listings` → 200. `GET /api/agent/listings` with no token → 401.
- [ ] Upload `gps.jpg` raw (`--data-binary @gps.jpg -H 'content-type: image/jpeg'`) → 201 with an id. Fetch it from `/api/agent/photos/<id>` → the GPS check from step 1 prints `{}`, and the image still opens at its full size.
- [ ] Same for `prog.jpg` (progressive): 201, no GPS, still opens.
- [ ] `evil.svg` sent as `image/svg+xml`, and sent as `image/jpeg` → 415 both. `gps.jpg` sent as `image/png` → 415.
- [ ] A file over 3 MB → 413. No token → 401.
- [ ] The upload not yet saved: `/api/photos/<id>` → 404, `cache-control: no-store`.
- [ ] `POST /api/agent/listings` with a made-up photo id and a `key` → 400, and **no** listing is created. Repeat with good ids and the same key → 201 with the photos. Repeat again → 200, the same listing, photos included.
- [ ] A published photo: 200, `content-type` image/…, `cache-control: public, no-cache`, `x-content-type-options: nosniff`, `content-security-policy: default-src 'none'; sandbox`. With `If-None-Match: "<id>"` → 304.
- [ ] `/api/agent/photos/<id>` sends `cache-control: no-store` and the same CSP.
- [ ] `DELETE /api/agent/listings/<id>` with no token → 401. On a demo row's id → 404, and the row is still there. On the agent's listing → 204. Then `GET` on it → 404, its photos are 404 on both routes, and `.wrangler/state/v3/r2/onesay-photos/blobs` has fewer files. Deleting it again → 404.
- [ ] `/api/photos/../x`, an uppercase id, and a 32-char non-hex id → 404.

### 5. Clean up the local run

- [ ] Stop the dev server. Delete the test images from the scratchpad.
- [ ] `git status` is clean: no test images, `.dev.vars` or `.wrangler` staged, nothing under `public/`.

### 6. Before deploying (you)

- [x] (2026-12-13; the old token now answers 401) Replace the exposed token: `wrangler secret put AGENT_TOKEN -c wrangler.d1.jsonc`, with a new value of 32+ random characters. Keep it in your password manager, not in chat or files.
- [x] Decide how browser caching should work when a listing is hidden. Decided 2026-12-23: browsers check with the server every time, so a hidden photo is gone on the next load. Live since then.
- [x] Merge ~~or open a PR for~~ `feat/agent-photos` ~~(it is based on `integrate/agent-pages`, which hasn't been merged yet)~~. Both branches are in `main`. Don't merge `feat/listing-yield` or `claude/filter-menu-58dd66` with it (on 2026-12-22 neither was in `main`).

### 7. Deploy, in this order

1. [x] ~~`bunx wrangler d1 migrations apply estates --remote -c wrangler.d1.jsonc`. Only 0008 should be pending.~~ Not needed: nothing was pending on 2026-12-13.
2. [x] Secrets are set (step 6).
3. [x] `bun run deploy:d1`, **not** `bun run deploy`. The output lists the `PHOTOS` R2 binding.
4. [x] Live Worker: `/api/listings` → 200, and `/api/agent/listings` without a token → 401.
5. [x] `bun run build:vercel`. It must **not** warn "No PROXY_SECRET".
6. [x] `vercel deploy --prebuilt --prod`. Deployed 2026-12-13.

### 8. After the deploy (live site)

- [ ] `https://<live site>/api/listings` → 200, and `/api/agent/listings` without a token → 401, both through the Vercel proxy.
- [ ] `/api/photos/<random 32 hex>` → 404.
- [ ] **Body size through the proxy:** upload one ~2.9 MB PNG to `/api/agent/photos` on the live site with the new token → 201, not 413 from Vercel. This settles the open question about Vercel's limit on external rewrites.
- [ ] One real round trip, kept out of public view: create a listing with `status: "hidden"` and one generated test photo. The photo shows in `/agent` and is 404 publicly. Then delete it from `/agent` with the slider. It's gone from the list, and its photo is 404 on the agent route too.
- [ ] The next day, the cron has swept any unsaved test uploads: `listing_photos` has no unattached rows older than a day (`wrangler d1 execute estates --remote -c wrangler.d1.jsonc --command "SELECT COUNT(*) FROM listing_photos WHERE listing_id IS NULL"`).

## Decisions

- 2026-12-09: Photos are served only through the Worker (`/api/photos/:id`), never from a public bucket, so hiding a listing stops them at once at the Worker.
- 2026-12-09: The server caps uploads at 3 MB. The browser resizes photos to a JPEG of at most 1600px first.
- 2026-12-09: Unsaved uploads are capped at 100 and swept after a day by the daily cron.
- 2026-12-09: Added `DELETE /api/agent/listings/:id`. It deletes the photo files, then their rows, then the listing, and can't be undone. Demo rows can't be deleted. In `/agent` the delete sits behind a slide-to-confirm dialog.
- 2026-12-23: Photos are sent with `no-cache` instead of a one-day cache. Vercel's CDN had also been keeping copies for up to a day, so a hidden photo could still reach new visitors. Copies made before the change expire by 2026-12-24.
