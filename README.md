# Read to Scroll

A desktop app that shows your PDF next to YouTube Shorts or Instagram Reels. You read, the app
gives you one video, and then you read again. Only the app can scroll the feed.

## Run it

Install [Node.js](https://nodejs.org) 22 or newer, then in this folder:

```bash
npm install
```

```bash
npm start
```

To make an installer for the computer you are on (it lands in `dist/`):

```bash
npm run dist
```

## Use it

1. Choose a PDF.
2. Set how many pages to read and how many minutes the timer runs.
3. Choose a feed, press **Sign in**, sign in on the site's own page, then press **Done**.
4. Press **Start reading**.

The PDF shows one page at a time. Scroll past the end of a page to turn it, or use the previous
and next buttons or the arrow keys.

## The rules

- A page counts after 5 seconds on screen, once per session.
- When the timer ends and your pages are done, the next video starts by itself.
- If pages are missing, the app asks. **Start video** plays it now. **Keep reading** plays it as
  soon as you finish the pages.
- A video plays once, for 90 seconds at most. Then the feed is covered and a new round starts.
- Clicks, scrolling and keys do nothing on the feed. **End session** always works.
- The timer stops while the window is minimised.

## Known limits

- Neither site offers an official way to show your feed in another app, so this opens the real
  website. If a site changes its layout, moving to the next video may stop working.
- Google sometimes refuses to sign in inside apps. Shorts can still play signed out.
- Automatic scrolling may go against a site's rules. A spare account is safer.

## Tests

```bash
npm test
```

```bash
npm run test:e2e
```

The second one opens real app windows and uses a stand-in feed, not the real sites.
