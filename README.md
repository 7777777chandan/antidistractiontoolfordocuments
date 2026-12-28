<img src="build/icon.png" width="96" alt="">

# Read to Scroll

Read your PDF first, then get one short video.

Read to Scroll puts your PDF next to YouTube Shorts or Instagram Reels. You choose how many pages to
read and how long the timer runs. The feed stays covered until you've earned the next video, and
only the app can scroll it.

It comes as a **Chrome extension**, which uses the account you're already signed in to, and as a
**Windows app**, which keeps its own sign-in.

![Chrome with a PDF on the left. On the right, a timer and 3 of 5 pages read.](docs/images/chrome.png)

## Add it to Chrome

1. On this repository's page, choose **Code**, then **Download ZIP**, and unpack the file.
2. In Chrome, open `chrome://extensions` and turn on **Developer mode** (top right).
3. Choose **Load unpacked** and pick the `extension` folder inside the unpacked folder.
4. Click the puzzle icon in Chrome's toolbar, then **Read to Scroll**.

Keep the unpacked folder: Chrome loads the extension from it. You need Chrome 120 or newer. Edge and
Brave should work the same way, but they aren't tested.

### Use it in Chrome

1. Sign in to YouTube or Instagram in Chrome as usual.
2. Open Read to Scroll, choose a PDF, set the pages and minutes, and pick a feed.
3. Press **Start reading**. The feed opens in a small window beside your PDF.
4. Press **Begin** in that window. The timer starts.

Closing either window, or pressing **End session**, ends the session. Ordinary visits to YouTube and
Instagram are left alone.

## Get it for Windows

1. Open [Releases](../../releases) and choose the newest version.
2. Under **Assets**, download `ReadToScroll.exe`.
3. Double-click it. That one file is the whole app, so there's nothing to install. It unpacks
   itself each time, so the window can take a few seconds to appear.

The app isn't code-signed, so Windows may show **Windows protected your PC**. If you downloaded it
from this repository, choose **More info**, then **Run anyway**. On PCs where Smart App Control is
on, Windows can block unsigned apps and offers no such button.

To remove the app, delete the file. Your settings and sign-in stay in `%APPDATA%\Read to Scroll`,
so delete that folder too if you want them gone.

## Use the Windows app

1. Choose a PDF.
2. Set the number of pages and minutes between videos.
3. Pick YouTube Shorts or Instagram Reels. Press **Sign in**, sign in on the site's own page, then
   press **Done**. Instagram needs this. Shorts can work without it.
4. Press **Start reading**.

![The setup screen](docs/images/setup.png)

### Settings

| Setting | Allowed | At first |
| --- | --- | --- |
| Pages between videos | 1 to 500 | 5 |
| Minutes between videos | 1 to 180 | 10 |
| Video feed | YouTube Shorts or Instagram Reels | YouTube Shorts |

The app remembers your settings, your last PDF and the page you were on.

### Moving through the PDF

One page shows at a time. Scroll past the end of a page to turn it, or use the **‹** and **›**
buttons, the arrow keys, or the page box. **−** and **+** change the size.

## The rules

- A page counts after 5 seconds on screen, once per session.
- When the timer ends and your pages are done, the next video starts by itself.
- If pages are missing, the app asks. **Start video** plays it now. **Keep reading** plays it as
  soon as you finish the pages.
- A video plays once, for 90 seconds at most. Then the feed is covered and a new round starts.
- Clicks, scrolling and keys do nothing on the feed. **End session** always works.
- The timer stops while the PDF window is minimised or hidden.

![The question when time runs out before the pages are done](docs/images/question.png)

## Privacy

You sign in on the site's own page, and neither version reads or saves your password. Your settings
stay on your computer. The Windows app also keeps the site's sign-in cookies and the location of
your last PDF. The extension keeps a copy of your last PDF, so it can reopen it. There is no
server, and nothing is sent to the makers.

The extension asks for access to `www.youtube.com` and `www.instagram.com` only.

## Known limits

- Neither site offers an official way to show your feed in another app, so this opens the real
  website. If a site changes its layout, moving to the next video may stop working.
- Playing videos has been tested with a stand-in feed, not yet with the real sites.
- Google sometimes refuses to sign in inside the Windows app. Use the extension instead.
- Automatic scrolling may go against a site's rules. A spare account is safer. In Chrome, that means
  a separate Chrome profile.
- The extension can't stop you from opening another tab or turning it off.

## If something goes wrong

| What you see | What to do |
| --- | --- |
| "No video showed up" | Check your connection. In Chrome, open the site in a normal tab and check that you're signed in. In the Windows app, press **Sign in**. Then start again. |
| The PDF won't open | It may be damaged or password-protected. Save a copy without the password. |
| `spawn UNKNOWN` after `npm start` | Windows couldn't run Electron. Delete `node_modules\electron`, run `npm install` again and let it finish. If it still fails, Windows security may be blocking it. |

## Run from the source code

This also works on Mac and Linux, though only Linux and Windows are tested. You need
[Node.js](https://nodejs.org) 22 or newer.

```bash
npm install
```

```bash
npm start
```

| Command | What it does |
| --- | --- |
| `npm test` | Tests the session rules and settings |
| `npm run test:e2e` | Tests the real app window against a stand-in feed |
| `npm run test:extension` | Tests the extension in a real Chrome against a stand-in feed. Run `npx playwright-core install chromium` once first |
| `npm run build:extension` | Copies the shared files from `src/` into `extension/`. Run it after changing them |
| `npm run dist` | Builds an app for your computer into `dist/` |

To publish a new version, change `version` in `package.json` and push a tag such as `v0.2.0`. GitHub
then tests the app on Windows, builds `ReadToScroll.exe` and adds it to Releases.

### Where things are

| File | Job |
| --- | --- |
| `src/session.js` | The rules: pages, timer, when a video starts |
| `src/player.js`, `src/feed-agent.js` | Finding, playing and stopping videos |
| `src/feeds.js` | The addresses of the two sites |
| `src/views.js` | The window and the cover over the feed |
| `src/ui/` | What you see |
| `extension/` | The Chrome extension. `extension/shared/` is copied from `src/` |

The [design notes](docs/superpowers/specs/2026-12-28-read-to-scroll-design.md) explain why it works
this way.
