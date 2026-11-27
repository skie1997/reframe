// Run in ego-browser with a supplied Page; verify usable layout rather than CSS rules.
await page.goto('http://localhost:8765');
await page.waitForFunction(() => window.reframe?.getState().ready);
await page.click('[data-action="browse"]');
await page.waitForFunction(() => document.querySelector('#browseDrawer').dataset.phase === 'open');
for (const width of [1440, 900, 390]) {
  await page.cdp('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: width === 390 });
  await page.waitForFunction(() => {
    const cards = [...document.querySelectorAll('#cards .card')];
    const gap = parseFloat(getComputedStyle(document.querySelector('#cards')).getPropertyValue('--masonry-gap'));
    const columns = new Map();
    return cards.length === Math.min(window.reframe.getState().pageSize, window.reframe.listPrompts().length) && cards.every(card => {
      const rect = card.getBoundingClientRect();
      const key = Math.round(rect.left);
      const previous = columns.get(key);
      columns.set(key, rect);
      return !previous || (rect.top - previous.bottom >= gap - .5 && rect.top - previous.bottom < gap + 4.5);
    });
  });
  const state = await page.evaluate(() => ({
    count: document.querySelectorAll('#cards .card').length,
    overflow: document.documentElement.scrollWidth > innerWidth,
    order: [...document.querySelectorAll('#cards .card')].map(c => c.dataset.promptId).join() === window.reframe.listPrompts().slice(0, window.reframe.getState().pageSize).map(c => c.id).join()
  }));
  if (state.overflow || !state.order) throw new Error('Masonry overflow or reading-order failure at ' + width);
  console.log('PASS independent columns, spacing, no overlap and source order at', width, state.count);
}
const boxes = await page.evaluate(() => [...document.querySelectorAll('#cards .card')].slice(0, 3).map(c => c.getBoundingClientRect().toJSON()));
if (!(boxes[2].top < boxes[1].bottom)) throw new Error('The short first card still waits for the second card');
console.log('PASS next card fills the short column');
await page.cdp('Emulation.clearDeviceMetricsOverride');
