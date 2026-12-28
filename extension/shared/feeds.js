// Copied from src/feeds.js by scripts/build-extension.js. Edit it there.
const FEEDS = {
  youtube: {
    name: 'YouTube Shorts',
    feedUrl: 'https://www.youtube.com/shorts',
    signInUrl: 'https://accounts.google.com/ServiceLogin?service=youtube&continue=https%3A%2F%2Fwww.youtube.com%2F',
  },
  instagram: {
    name: 'Instagram Reels',
    feedUrl: 'https://www.instagram.com/reels/',
    signInUrl: 'https://www.instagram.com/accounts/login/',
  },
};

export { FEEDS };
