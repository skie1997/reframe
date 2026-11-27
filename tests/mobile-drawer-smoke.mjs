// Caller supplies an ego-browser Page. Keep all cards available through search,
// but bound the rendered list and exercise touch + interrupted/failed animations.
function check(value, message) { if (!value) throw new Error(message); console.log('PASS', message); }
await page.goto('http://localhost:8765');
await page.cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
await page.waitForFunction(() => window.reframe?.getState().ready);
check(await page.evaluate(() => {
  window.drawerTestMarker = 'same-document';
  const state = window.reframe.getState();
  return state.totalResults === 604 && state.pageCount === 26 && document.querySelectorAll('.card').length === 24
    && document.querySelectorAll('*').length < 1500
    && [...document.querySelectorAll('.floating-photo img')].every(image => image.getAttribute('src').startsWith('assets/decorations/'))
    && [...document.querySelectorAll('#cards img')].every(image => image.getAttribute('src').startsWith('assets/previews/'));
}), 'all 604 records remain searchable while only 24 lightweight cards are rendered');
for (let cycle = 0; cycle < 5; cycle++) {
  await page.click('#browseToggle');
  await page.waitForFunction(() => window.reframe.getState().drawerPhase === 'open');
  check(await page.evaluate(() => {
    const d = document.querySelector('#browseDrawer').getBoundingClientRect();
    const b = document.querySelector('#browseToggle').getBoundingClientRect();
    const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
    return getComputedStyle(document.body).position === 'fixed' && b.top >= d.top && b.bottom < d.bottom
      && hit?.closest('#browseToggle') && document.querySelectorAll('.card').length <= 24;
  }), `cycle ${cycle + 1}: close button remains inside the modal and accepts input`);
  await page.click('#browseToggle');
  await page.waitForFunction(() => window.reframe.getState().drawerPhase === 'closed');
}
await page.click('#browseToggle');
await page.waitForFunction(() => window.reframe.getState().drawerPhase === 'open');
await page.cdp('Input.synthesizeScrollGesture', { x: 195, y: 600, yDistance: -320, gestureSourceType: 'touch' });
await page.waitForFunction(() => document.querySelector('#drawerContent').scrollTop > 0);
check(await page.evaluate(() => window.scrollY === 0 && document.querySelector('#drawerContent').scrollTop > 0), 'touch scroll stays inside the drawer');
// The long image list can exceed the browser action helper's bounded wheel budget.
await page.evaluate(() => document.querySelector('#pagination').scrollIntoView({ block: 'end' }));
await page.click('[data-action="next-page"]');
check(await page.evaluate(() => {
  const state = window.reframe.getState();
  const rendered = [...document.querySelectorAll('.card')].map(card => card.dataset.promptId);
  return state.page === 2 && new URL(location.href).searchParams.get('page') === '2'
    && rendered.join() === window.reframe.listPrompts().slice(24, 48).map(item => item.id).join()
    && document.querySelector('#drawerContent').scrollTop === 0;
}), 'next page replaces the current 24 cards, updates the URL, and resets drawer scroll');
await page.evaluate(() => history.back());
await page.waitForFunction(() => window.reframe.getState().page === 1);
await page.click('#cards .card:first-child .card-link');
await page.waitForSelector('#detail[open]');
check(await page.evaluate(() => document.querySelector('#detailImage').getAttribute('src') === window.reframe.getPrompt(window.reframe.getState().selectedId).image), 'detail keeps the full original image');
await page.click('#detail .close-dialog');
await page.waitForFunction(() => !document.querySelector('#detail').open);
await page.click('#browseToggle');
await page.waitForFunction(() => window.reframe.getState().drawerPhase === 'closed');
for (const mode of ['missing', 'throwing', 'unfinished', 'stalled']) {
  await page.evaluate(mode => {
    window.originalDrawerAnimate = Element.prototype.animate;
    Element.prototype.animate = mode === 'missing' ? undefined : mode === 'throwing' ? function () { throw new Error('Unavailable animation'); } : function (...args) {
      const animation = window.originalDrawerAnimate.apply(this, args);
      if (mode === 'stalled') { animation.pause(); animation.currentTime = 0; }
      Object.defineProperty(animation, 'finished', { value: mode === 'unfinished' ? undefined : new Promise(() => {}) });
      return animation;
    };
  }, mode);
  try {
    await page.click('#browseToggle');
    await page.waitForFunction(() => window.reframe.getState().drawerPhase === 'open');
    check(await page.evaluate(() => getComputedStyle(document.querySelector('.drawer-panel')).transform === 'none'), `${mode} animation cannot leave the list offscreen`);
    await page.click('#browseToggle');
    await page.waitForFunction(() => window.reframe.getState().drawerPhase === 'closed');
  } finally {
    await page.evaluate(() => { Element.prototype.animate = window.originalDrawerAnimate; delete window.originalDrawerAnimate; });
  }
}
check(await page.evaluate(() => window.drawerTestMarker === 'same-document' && !document.body.classList.contains('drawer-open') && document.querySelectorAll('.card').length === 24), 'no document reload, orphaned overlay, or unbounded card list after repeated openings');
await page.cdp('Emulation.clearDeviceMetricsOverride');
