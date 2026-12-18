---
id: audio-slicer-team
node:
release:              # not assigned to a release yet
after: []
next: []
part-of:
outcome:
---

# Audio slicer as a team tool (Worker + D1 + R2)

Status: built on `claude/audio-slicer-worker-fd923c`; not deployed, migration not applied remotely.

The Audio slicer (a single-file browser tool for checking AI Cantonese voice-overs) moves from a private
claude.ai artifact to the `onesay-api` Worker, so the team can reopen each other's work.

## What is shared

- **Audio**: the original upload (R2 `audio/<id>/original`) and the cleaned render (`audio/<id>/cleaned.wav`),
  in the existing `PHOTOS` bucket (`onesay-photos`). Up to 200 MB each.
- **Slices**: phrase and syllable boundaries with manual edits, plus the three slicer settings they came from.
- **Subtitles**: script name, sentences with aligned sentence and word times, pins and confidence.
- **Clean-up settings**: stored with the cleaned file only.
- **Not shared**: the analysis report. It is recomputed in the browser on open.

## How

- Migration `0012_audio_sessions.sql`: one table; slices, subtitles and settings are JSON columns.
  Numbered 0012 because `0010_crm` and `0011_agent_accounts` exist uncommitted in the main checkout.
- `worker/routes/audio.ts` at `/api/audio/sessions`: list, create (streamed into R2, length-checked),
  get, PATCH (name, slices, subtitles, settings), PUT cleaned, GET original/cleaned with Range, DELETE
  (R2 objects first, then the row). Auth is the existing `AGENT_TOKEN` bearer; writes count against
  `AGENT_LIMIT`. `x-author` is a label typed in the page, not an identity.
- Page: `worker/audio/page.html`, served by the Worker at `/tools/audio` (added to `run_worker_first`).
  Team sessions panel (connect, save, open, rename, delete), autosave 1.5 s after edits stop, with a
  saved / saving / failed state and who saved last. Exports are plain `<a download>` links.
- Use the `onesay-api` workers.dev URL for the page, not the Vercel site: Vercel forwards only `/api`,
  and its function body limit (~4.5 MB) would refuse uploads.

## Open

- Autosave shares `AGENT_LIMIT` (30 writes a minute per address) with the agent pages.
- Pre-existing page bug: the Test sound button and the Room tone slider share `id="tone"`, so the
  clean-up reads room tone from the button (stored settings show `tone: 0`).

## Decisions

- 2026-12-18: reuse `AGENT_TOKEN` and the `PHOTOS` bucket rather than a new secret or bucket.
