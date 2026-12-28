const show = createCover(document.body, {
  keep: () => window.api.answer(false),
  play: () => window.api.answer(true),
  cancel: () => window.api.end(),
});

window.api.onState((state) => {
  if (state.stage === 'checking' || state.session) show(state);
});
