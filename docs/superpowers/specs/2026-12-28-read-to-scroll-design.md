# Read-to-scroll desktop app: design

## Intent
Make short videos a small reward for reading. The user reads a PDF; between
videos they must read `n` pages while an `m`-minute timer runs. The app, not
the user, advances the feed.

## Goals
- One window: PDF on the left, Instagram Reels or YouTube Shorts on the right.
- User inputs: PDF, feed, `n` pages, `m` minutes.
- User signs in on the site's own page, once. The app never reads or stores the password.
- The user cannot scroll, click or use the keyboard on the feed during a session.

## Non-goals
- No downloading of videos, no other feeds, no accounts or server of our own.
- Not tamper-proof: ending the session or quitting the app is always possible.

## Session rules
1. Start begins with **reading**: feed covered, muted and paused; timer at `m`; pages at 0.
2. A page counts once it has been on screen for 5 seconds. Each page counts once per round.
   Time does not count while the window is hidden or minimised.
3. When the timer reaches zero:
   - `n` pages read: the next video starts by itself.
   - fewer than `n`: the app **asks** "Start the video or keep reading?" (user's decision).
     - Start video: it plays now.
     - Keep reading: it plays by itself as soon as the remaining pages are read.
4. Finishing the pages early does not shorten the timer.
5. If the PDF has fewer unread pages left than `n`, the round needs only what is left
   (at least one page), so the last round can always be finished.
6. **Video**: feed uncovered, the next video plays once. When it ends, loops, or
   reaches 90 seconds, the feed is covered and a new round starts.
7. If a video cannot be found or played within 20 seconds, say so and return to reading.

The app reopens the last PDF at the last page, with the last `n`, `m` and feed.

## Approaches considered
- **Electron app showing the real sites (chosen).** One window holds a PDF and a full
  browser view with a lasting sign-in. Cost: large download; breaks if a site changes layout.
- **Browser extension.** Less to build and avoids Google's embedded sign-in block, but is
  not a desktop app and is easy to bypass in another tab.
- **Official APIs / embeds.** Neither site is known to offer a personal feed this way, so it
  cannot show the user's own recommendations.

## Known limits
- Google may refuse sign-in inside the app; Shorts still work signed out.
- Automated advancing may break site rules; the setup screen says so.

## Left to the builder
Visual design, PDF rendering library, exact way of advancing each feed, packaging.
The 5 s, 90 s and 20 s values are builder's calls, already shown to or adjustable by the user.
