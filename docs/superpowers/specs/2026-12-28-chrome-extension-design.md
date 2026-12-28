# Read to Scroll for Chrome: design

## Intent
The same reading-for-videos rules as the desktop app, inside the Chrome the user already uses and
is signed in to. No separate sign-in, no unsigned `.exe`, a few MB.

## What the user meets
1. Clicking the extension opens the reader page: PDF on three parts, setup on one part.
2. **Start reading** shrinks that window to the left three quarters of the screen and opens the
   feed in a small window on the right quarter, covered.
3. The cover says **Begin**. That click starts the timer, and lets Chrome play videos with sound.
4. Then the session rules in `2026-12-28-read-to-scroll-design.md` apply unchanged.
5. **End session**, or closing either window, ends it and closes the feed window.

## Approaches considered
- **Two windows: extension page and the real site (chosen).** The site runs normally with the
  user's own sign-in. Cost: either window can be closed or covered.
- **One page with the site in a frame.** Both sites refuse framing, and sign-in cookies are
  usually blocked in frames.
- **A website.** Cannot open or control a personal feed.

## Decisions
- Ordinary visits to the two sites are untouched. The content script does nothing unless the
  reader opened that tab.
- Moving on: the site's own next button, then scrolling the list, then a Down key. Each is
  checked before the next is tried.
- Permissions: storage and the two sites. No tab history, no other sites, no remote code.
- The session lives in the reader page, because Chrome stops extension background scripts.
- `extension/` is complete in the repository, so it can be loaded straight from a download.
  `npm run build:extension` copies the shared files in, and a test fails if they are out of date.

## Non-goals
Stopping someone who opens another tab or removes the extension. Chrome Web Store listing.
