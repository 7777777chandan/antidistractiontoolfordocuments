// Runs on YouTube and Instagram pages. Does nothing at all unless the reader opened this tab.
// Then it covers the page, takes every scroll, click and key, and plays one video when told to.
// Uses feedAgent, Player and createCover from the files loaded before it.

(() => {
  const MARK = '#read-to-scroll'; // put on the address by reader.js
  const FLAG = 'read-to-scroll'; // remembers it for this tab, as the site rewrites its address

  let started = false;

  const marked = () => {
    try {
      if (location.hash === MARK) sessionStorage.setItem(FLAG, '1');
      return sessionStorage.getItem(FLAG) === '1';
    } catch {
      return location.hash === MARK;
    }
  };

  // The reader asks directly when a redirect dropped the mark.
  chrome.runtime.onMessage.addListener((message) => {
    if (message?.type === 'activate') start();
  });
  if (marked()) start();

  function start() {
    if (started) return;
    started = true;
    try {
      sessionStorage.setItem(FLAG, '1');
    } catch {
      // Private settings can forbid storage. The reader will activate us again after a reload.
    }
    feedAgent.hold();

    const { host, show } = putCoverOnPage({
      keep: () => send({ type: 'answer', startNow: false }),
      play: () => send({ type: 'answer', startNow: true }),
      cancel: () => send({ type: 'cancel' }),
      begin: () => send({ type: 'begin' }),
    });
    lockInput(host);

    const port = chrome.runtime.connect({ name: 'feed' });
    const send = (message) => {
      try {
        port.postMessage(message);
      } catch {
        // Disconnected. onDisconnect below cleans up.
      }
    };
    const stop = new AbortController();

    const player = new Player({
      state: async () => feedAgent.state(),
      release: async () => feedAgent.release(),
      hold: async () => {
        send({ type: 'sound', on: false });
        feedAgent.hold();
      },
      steps: [
        async () => feedAgent.clickNext(),
        async () => feedAgent.scrollNext(),
        async () => feedAgent.pressDown(),
      ],
      setMuted: (muted) => send({ type: 'sound', on: !muted }),
      gone: () => stop.signal.aborted,
    });

    let checked = false;
    port.onMessage.addListener(async (message) => {
      if (message.type === 'state') {
        show(message.state);
      } else if (message.type === 'check' && !checked) {
        checked = true;
        Object.assign(player, message.limits);
        const found = await player.waitForVideo(undefined, stop.signal);
        send({ type: 'checked', found });
      } else if (message.type === 'play') {
        const result = await player.playNext({ signal: stop.signal, onPlaying: () => send({ type: 'playing' }) });
        if (result !== 'aborted') send({ type: 'done', result });
      }
    });

    // The reader was closed or the extension was reloaded.
    port.onDisconnect.addListener(() => {
      stop.abort();
      feedAgent.hold();
      show({ stage: 'gone', feedName: '', session: null });
      try {
        sessionStorage.removeItem(FLAG);
        chrome.runtime.sendMessage({ type: 'reader-gone' }).catch(() => {});
      } catch {
        // The extension itself is gone. The page stays covered until it is closed.
      }
    });
  }

  function putCoverOnPage(actions) {
    const host = document.createElement('div');
    host.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483647;display:block';
    const root = host.attachShadow({ mode: 'open' });
    const show = createCover(root, actions);
    // Solid from the first moment, before the stylesheet arrives.
    const cover = root.getElementById('cover');
    cover.style.background = '#1f4a3d';
    show({ stage: 'checking', feedName: 'the feed', session: null });

    const load = (file) => fetch(chrome.runtime.getURL(`shared/${file}`));
    load('cover.css').then((r) => r.text()).then((css) => {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(css);
      root.adoptedStyleSheets = [sheet];
    }).catch(() => {});
    load('font.woff2').then((r) => r.arrayBuffer()).then(async (data) => {
      const font = new FontFace('Atkinson', data, { weight: '200 800' });
      document.fonts.add(await font.load());
    }).catch(() => {});

    // Some sites rebuild the whole page while starting up.
    const attach = () => {
      if (!host.isConnected) document.documentElement?.append(host);
    };
    attach();
    new MutationObserver(attach).observe(document, { childList: true, subtree: true });
    return { host, show };
  }

  function lockInput(host) {
    const block = (event) => {
      if (!event.isTrusted) return; // our own Down key
      const onCover = event.target === host;
      // The cover's buttons still need the mouse, Tab, Enter and Space.
      const allowed = onCover && (event instanceof KeyboardEvent
        ? ['Tab', 'Enter', ' '].includes(event.key)
        : !['wheel', 'touchmove', 'contextmenu', 'auxclick'].includes(event.type));
      if (allowed) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    const types = [
      'wheel', 'touchstart', 'touchmove', 'touchend', 'keydown', 'keypress', 'keyup', 'pointerdown', 'pointerup',
      'mousedown', 'mouseup', 'click', 'dblclick', 'auxclick', 'contextmenu', 'dragstart',
    ];
    for (const type of types) window.addEventListener(type, block, { capture: true, passive: false });
    // Keep the site from reacting to clicks and keys meant for the cover.
    for (const type of types) host.addEventListener(type, (event) => event.stopPropagation());
  }
})();
