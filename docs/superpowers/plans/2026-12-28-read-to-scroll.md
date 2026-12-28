# Read-to-scroll Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A desktop app where reading `n` PDF pages in `m` minutes earns the next Reel or Short, and only the app can scroll.

**Architecture:** The main process owns a pure `Session` state machine and a `Feed` controller. The window's own page shows the PDF and controls. The feed is a `WebContentsView` holding the real site, with a second "shield" view on top that is opaque while reading and transparent during a video, so it takes every click and scroll.

**Tech Stack:** Electron, pdfjs-dist, plain JS/HTML/CSS, `node:test`, Playwright's Electron driver, electron-builder.

**Spec:** docs/superpowers/specs/2026-12-28-read-to-scroll-design.md

## Global Constraints
- Page dwell 5 s; video cap 90 s; feed search limit 20 s.
- `n`: whole number 1–500. `m`: whole number 1–180.
- Never read, log or store credentials; sign-in happens only on the site's page.
- Feed pages get no Node access, no app IPC, and all permission requests are refused.
- Do not disguise the app as another browser.

## Review Focus
1. Laptop sleeps mid-round: the timer must not jump (Task 1).
2. PDF shorter than `n`: the round is still finishable (Task 1).
3. Last PDF moved, corrupt or password-protected: plain message, setup still works (Task 3).
4. Session ended while a video is loading or playing: sound stops, no late uncover (Task 4).
5. Site loops the video or moves on by itself: treated as finished, never a second video (Task 2).

### Task 1: Session rules
**Files:** Create `package.json`, `src/session.js`, `src/settings.js`; Test `test/session.test.js`, `test/settings.test.js`

**Produces:**
- `new Session({pages, minutes, totalPages, currentPage, minuteMs=60000, dwellMs=5000})`
- `.phase`: `'reading' | 'asking' | 'finishing' | 'video'`
- `.tick(elapsedMs)`, `.showPage(n)`, `.answer(startNow: boolean)`, `.videoFinished()`
- `.snapshot() -> {phase, pagesRead, pagesNeeded, msLeft}`
- `validate({pages, minutes, feed}) -> {ok, error?}`; `loadSettings(file)`, `saveSettings(file, data)`

- [ ] Write failing tests: 4.9 s on a page does not count and 5 s does; a page counts once per session; timer end with pages done → `video`; timer end without → `asking`; `answer(true)` → `video`; `answer(false)` → `finishing` → `video` on last page; early pages do not shorten the timer; `videoFinished()` → fresh `reading`; one tick is capped at 1 s (sleep); 3-page PDF with n=10 needs 3; fully read PDF starts over; bad `n`/`m` rejected; corrupt settings file gives defaults.
- [ ] Run `npm test`, see them fail; implement; run again, all pass; commit.

### Task 2: Feed controller
**Files:** Create `src/feeds.js`, `src/feed-agent.js` (feed preload), `src/feed.js`; Test `test/fixtures/feed.html`, `test/feed.e2e.js`

**Produces:**
- `FEEDS = {instagram|youtube: {name, feedUrl, signInUrl}}`
- `new Feed(webContents)`; `.open(url)`, `.hold()`, `.waitForVideo(ms) -> boolean`, `.playNext({onPlaying, signal}) -> 'finished' | 'not-found' | 'aborted'`
- Agent (isolated world): `hold()`, `release()`, `scrollNext()`, `state() -> {key, hasVideo, time, finished}`

Advance by sending a Down key; if the video has not changed after 1.5 s, scroll its container one screen.

- [ ] Write failing tests against the local fixture: videos stay paused while held; first play uses the current video; second play moves on exactly one; looping counts as finished; a page with no video gives `not-found`; abort stops playback.
- [ ] Implement, pass, commit.

### Task 3: Window, PDF reader and setup screen
**Files:** Create `src/main.js`, `src/preload.js`, `src/ui/{index.html,app.js,style.css,shield.html}`; Test `test/app.e2e.js`

- [ ] Write failing tests: choosing a PDF shows page 1; arrows turn pages; reopening restores the page, n, m and feed; corrupt or missing PDF shows a message and setup still works.
- [ ] Implement, pass, commit.

### Task 4: Whole session
**Files:** Modify `src/main.js`, `src/ui/*`; Test `test/app.e2e.js`

- [ ] Write failing tests: Start with no video in the feed stays on setup with a sign-in message; pages done → video starts alone; pages not done → question appears and both answers work; mouse wheel, click and keys during a video do not move the feed; End session mid-video silences it and returns to setup.
- [ ] Implement, pass, look at screenshots, commit.

### Task 5: Packaging and README
- [ ] Add electron-builder config and `npm run dist`; README covers install, use and known limits; build once unpacked; commit and push.
