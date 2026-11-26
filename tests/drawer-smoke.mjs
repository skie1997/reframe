// Caller supplies an ego-browser Page. Verify observable behavior after close events settle.
function check(value, message) { if (!value) throw new Error(message); console.log('PASS', message); }
await page.goto('http://localhost:8765');
await page.waitForFunction(() => window.reframe?.getState().ready);
await page.click('[data-action="browse"]');
await page.waitForFunction(() => document.querySelector('#browseDrawer').open && document.querySelector('#browseDrawer').dataset.phase === 'open');
check(await page.evaluate(() => document.querySelector('#browseDrawer #collection') && document.body.dataset.landingCompact === 'false' && getComputedStyle(document.body).overflow === 'hidden'), 'drawer opens over unchanged homepage');
await page.click('[data-category="萌宠世界"]');
check(await page.evaluate(() => window.reframe.listPrompts().length >= 10 && window.reframe.getState().drawerOpen), 'filter within drawer');
await page.click('.card[data-prompt-id="case-watercolor"] .card-link');
await page.waitForSelector('#detail[open]');
await page.click('#copyDetail');
await page.waitForFunction(() => document.querySelector('#toast').textContent === '已复制');
await page.press('#copyDetail', 'Escape');
await page.waitForFunction(() => !document.querySelector('#detail').open && window.reframe.getState().selectedId === null && document.querySelector('#browseDrawer').contains(document.activeElement));
check(await page.evaluate(() => document.querySelector('#browseDrawer').open), 'detail closes back into drawer');
await page.press('[data-action="close-drawer"]', 'Escape');
await page.waitForFunction(() => !document.querySelector('#browseDrawer').open && !document.body.classList.contains('drawer-open') && document.activeElement.dataset.action === 'browse');
check(await page.evaluate(() => !document.querySelector('#browseDrawer #collection')), 'Escape restores homepage, collection and focus');
await page.click('[data-action="browse"]');
await page.waitForFunction(() => document.querySelector('#browseDrawer').dataset.phase === 'open');
await page.mouse.click(5, 5, { label: 'Close using backdrop' });
await page.waitForFunction(() => !document.querySelector('#browseDrawer').open && !document.body.classList.contains('drawer-open'));
console.log('PASS backdrop closes drawer');
