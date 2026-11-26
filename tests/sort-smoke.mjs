// Caller supplies an ego-browser Page; use the actual menu rather than a synthetic select event.
function check(value, message) { if (!value) throw new Error(message); console.log('PASS', message); }
await page.goto('http://localhost:8765');
await page.waitForFunction(() => window.reframe?.getState().ready);
await page.click('#browseToggle');
await page.waitForFunction(() => window.reframe.getState().drawerPhase === 'open');
await page.click('#sort');
check(await page.evaluate(() => !document.querySelector('#sortMenu').hidden && document.querySelector('#sort').getAttribute('aria-expanded') === 'true'
  && document.querySelectorAll('#sortMenu [role="option"]').length === 2 && document.activeElement.id === 'sort-recommended'), 'menu opens with the selected option focused');
await page.press('#sort-recommended', 'ArrowDown');
await page.press('#sort-newest', 'Enter');
check(await page.evaluate(() => window.reframe.getState().sort === 'newest' && new URL(location.href).searchParams.get('sort') === 'newest'
  && document.querySelector('#sortMenu').hidden && document.activeElement.id === 'sort'), 'keyboard selection changes order and URL then restores focus');
await page.press('#sort', 'ArrowDown');
await page.press('#sort-newest', 'Escape');
check(await page.evaluate(() => document.querySelector('#sortMenu').hidden && window.reframe.getState().drawerOpen && document.activeElement.id === 'sort'), 'Escape closes only the sort menu');
await page.click('#sort');
await page.click('#browseTitle');
check(await page.evaluate(() => document.querySelector('#sortMenu').hidden), 'clicking outside dismisses the menu');
await page.click('#sort');
await page.click('#sortMenu [data-sort="recommended"]');
check(await page.evaluate(() => window.reframe.getState().sort === 'recommended' && document.querySelector('#sortLabel').textContent === '推荐'
  && !new URL(location.href).searchParams.has('sort')), 'pointer selection restores recommended order');
await page.click('#sort');
await page.press('#sort-recommended', 'Tab');
check(await page.evaluate(() => document.querySelector('#sortMenu').hidden && Boolean(document.activeElement.closest('#cards'))), 'Tab leaves the menu and continues into the results');
await page.evaluate(() => { const control = document.querySelector('#sort'); control.value = 'newest'; control.dispatchEvent(new Event('change')); });
check(await page.evaluate(() => window.reframe.getState().sort === 'newest'), 'existing value/change integrations keep working');
await page.click('#sort');
await page.click('#sortMenu [data-sort="recommended"]');
