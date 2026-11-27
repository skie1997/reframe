// Run through ego-browser nodejs after selecting the active task space.
// The caller supplies page. This exercises the UI and preserves existing favorites.
async function check(condition, message) { if (!condition) throw new Error(message); console.log('PASS', message); }
await page.goto('http://localhost:8765');
await page.waitForFunction(() => window.reframe?.getState().ready);
const originalFavorites = await page.evaluate(() => JSON.parse(localStorage.getItem('kapian-favorites') || '[]'));
await page.click('[data-category="萌宠世界"]');
await check(await page.evaluate(() => window.reframe.listPrompts().length >= 6), 'pet filter');
await page.fill('#search', '把狗狗画进水彩纸');
await page.press('#search', 'Enter');
await check(await page.evaluate(() => window.reframe.listPrompts().some(p => p.id === 'case-watercolor') && window.reframe.listPrompts().every(p => (p.title + p.prompt).includes('把狗狗画进水彩纸'))), 'combined search and category');
await page.click('[data-prompt-id="case-watercolor"] .card-link');
await page.waitForSelector('#detail[open]');
await check(await page.evaluate(() => location.hash === '#prompt/case-watercolor' && window.reframe.getState().selectedId === 'case-watercolor'), 'card navigation opens the correct prompt');
await page.click('#copyDetail');
await page.waitForFunction(() => document.querySelector('#toast').textContent === '已复制');
await page.evaluate(() => {
  window.shareDescriptor = Object.getOwnPropertyDescriptor(navigator, 'share');
  Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
});
try {
  await page.click('[data-action="share"]');
  await page.waitForFunction(() => document.querySelector('#toast').textContent === '链接已复制，可粘贴分享');
} finally {
  await page.evaluate(() => {
    if (window.shareDescriptor) Object.defineProperty(navigator, 'share', window.shareDescriptor);
    else delete navigator.share;
    delete window.shareDescriptor;
  });
}
await page.reload();
await page.waitForSelector('#detail[open]');
await check(await page.evaluate(() => window.reframe.getState().selectedId === 'case-watercolor' && document.querySelector('#effectLabel').textContent.includes('原帖效果')), 'deep link reload and image provenance');
await page.press('#copyDetail', 'Escape');
await page.waitForFunction(() => !document.querySelector('#detail').open && window.reframe.getState().selectedId === null && document.activeElement.classList.contains('card-link'));
await check(await page.evaluate(() => location.hash === '' && document.activeElement.classList.contains('card-link')), 'Escape closes detail and restores focus');
await page.click('[data-action="clear-search"]');
await page.click('[data-category="all"]');
const favoriteId = await page.evaluate(() => window.reframe.listPrompts()[0].id);
const alreadySaved = originalFavorites.includes(favoriteId);
if (!alreadySaved) await page.click(`[data-action="save"][data-id="${favoriteId}"]`);
await page.click('.header-nav [data-view="favorites"]');
await page.reload();
await page.waitForFunction(() => window.reframe?.getState().ready);
await check(await page.evaluate(id => window.reframe.getState().view === 'favorites' && window.reframe.listPrompts().some(p => p.id === id), favoriteId), 'favorite survives view change and reload');
if (!alreadySaved) await page.click(`[data-action="save"][data-id="${favoriteId}"]`);
await check((await page.evaluate(() => JSON.parse(localStorage.getItem('kapian-favorites') || '[]').join())) === originalFavorites.join(), 'existing favorites preserved');
await page.click('.header-nav [data-view="all"]');
await page.click('#sort');
await page.click('#sortMenu [data-sort="newest"]');
await check(await page.evaluate(() => window.reframe.getState().sort === 'newest'), 'sort selection');
await page.click('#sort');
await page.click('#sortMenu [data-sort="recommended"]');
console.log('UI regression complete.');
