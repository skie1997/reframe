// Caller supplies an ego-browser Page. Only the upload fixture created here is removed.
function check(condition, message) { if (!condition) throw new Error(message); console.log('PASS', message); }
const base = 'http://localhost:8765/';
await page.goto(base);
await page.waitForFunction(() => window.reframe?.getState().ready);
check(await page.evaluate(() => window.reframe.listPrompts().every(item => item.tags.length >= 3)), 'all built-in cases have searchable tags');
check(await page.evaluate(() => [...document.querySelectorAll('.card')].every(card => card.querySelectorAll('.case-tag').length === 3)), 'cards show three tags without adding unbounded content');
await page.click('.card:first-child .case-tag:first-child');
await page.waitForFunction(() => window.reframe.getState().query.startsWith('#'));
check(await page.evaluate(() => {
  const state = window.reframe.getState();
  return window.reframe.listPrompts().every(item => item.tags.includes(state.query.slice(1)))
    && new URLSearchParams(location.search).get('q') === state.query;
}), 'clicking a card tag filters exact tags and writes a reloadable URL');
await page.reload();
await page.waitForFunction(() => window.reframe?.getState().ready);
await page.click('.card:first-child .card-link');
await page.waitForSelector('#detail[open]');
check(await page.evaluate(() => document.querySelectorAll('#detailTags .case-tag').length === window.reframe.getPrompt(window.reframe.getState().selectedId).tags.length), 'detail shows every tag');
await page.click('#detailTags .case-tag:last-child');
await page.waitForFunction(() => !document.querySelector('#detail').open && window.reframe.getState().query === '#萌宠');
check(await page.evaluate(() => location.hash === '' && window.reframe.getState().totalResults === 104), 'detail tag returns to matching results without reopening the modal');
await page.fill('#search', '#胶片 #街拍');
await page.press('#search', 'Enter');
check(await page.evaluate(() => window.reframe.getState().totalResults > 0 && window.reframe.listPrompts().every(item => item.tags.includes('胶片') && item.tags.includes('街拍'))), 'search combines multiple tags');

await page.goto(base);
await page.waitForFunction(() => window.reframe?.getState().ready);
await page.click('#browseToggle');
await page.waitForFunction(() => window.reframe.getState().drawerPhase === 'open');
await page.click('#browseDrawer .card:first-child .case-tag:first-child');
check(await page.evaluate(() => document.querySelector('#browseDrawer').open && window.reframe.getState().query === '#贴纸' && document.querySelectorAll('.card').length <= 24), 'tag filtering stays usable inside the drawer and keeps the 24-card limit');
await page.click('#browseToggle');
await page.waitForFunction(() => window.reframe.getState().drawerPhase === 'closed');

const title = '本机标签验证-' + Date.now();
let fixtureId;
try {
  await page.click('.header-actions [data-action="submit"]');
  await page.waitForSelector('#submit[open]');
  await page.fill('#inputTitle', title);
  await page.fill('#inputTags', '#标签验证，#胶片 胶片');
  await page.fill('#inputPrompt', '保留主体外貌，生成柔和胶片风格的清晰图片。');
  await page.setInputFiles('#inputImage', ['/Users/bytedance/Documents/Codex/2026-11-25/wo-x/work/reframe-github/dist/assets/decorations/case-watercolor.jpg']);
  await page.click('#submitForm input[name="confirmed"]');
  await page.click('#submitForm button[type="submit"]');
  await page.waitForSelector('#detail[open]');
  fixtureId = await page.evaluate(() => window.reframe.getState().selectedId);
  check(await page.evaluate(() => {
    const item = window.reframe.getPrompt(window.reframe.getState().selectedId);
    return item.title.startsWith('本机标签验证-') && JSON.stringify(item.tags) === JSON.stringify(['标签验证', '胶片']);
  }), 'new local collections save optional tags with separators and duplicates normalized');
  await page.click('#detailTags .case-tag:first-child');
  await page.waitForFunction(() => !document.querySelector('#detail').open);
  check(await page.evaluate(() => window.reframe.getState().query === '#标签验证' && window.reframe.listPrompts().length === 1), 'local collection tags work in the same search');
} finally {
  await page.evaluate(({ id, title }) => {
    const items = JSON.parse(localStorage.getItem('kapian-custom') || '[]');
    localStorage.setItem('kapian-custom', JSON.stringify(items.filter(item => id ? item.id !== id : item.title !== title)));
  }, { id: fixtureId, title });
  await page.goto(base + '?q=%23胶片');
  await page.reload();
  await page.waitForFunction(() => window.reframe?.getState().ready);
}
for (const width of [1440, 390, 320]) {
  await page.cdp('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: width < 650 });
  check(await page.evaluate(() => [...document.querySelectorAll('.case-tags')].filter(list => list.closest('.card')).every(list => list.scrollWidth <= list.clientWidth)), `tags wrap without overflow at ${width}px`);
}
await page.cdp('Emulation.clearDeviceMetricsOverride');
