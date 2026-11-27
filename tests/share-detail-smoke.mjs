// Caller supplies an ego-browser Page. Native share/clipboard are mocked so this
// check never sends messages, opens OS share sheets, or changes the clipboard.
function check(value, message) { if (!value) throw new Error(message); console.log('PASS', message); }
const base = 'http://localhost:8765/';
await page.goto(base + '?q=泡泡&page=2#prompt/collected-20261125-004');
await page.waitForSelector('#detail[open]');
check(await page.evaluate(() => document.querySelector('.image-info').open && !document.querySelector('#promptOrigin')
  && document.querySelector('#shareDetail').textContent.trim() === '分享'), 'detail has a labeled share control, expanded image information, and no repeated paragraph');
await page.click('.image-info summary');
await page.evaluate(() => { location.hash = '#prompt/collected-20261125-001'; });
await page.waitForFunction(() => window.reframe.getState().selectedId === 'collected-20261125-001');
check(await page.evaluate(() => document.querySelector('.image-info').open), 'opening another case expands image information again');

async function mock(mode) {
  await page.evaluate(mode => {
    window.shareDescriptors = Object.fromEntries(['share', 'canShare', 'clipboard'].map(key => [key, Object.getOwnPropertyDescriptor(navigator, key)]));
    window.shareCapture = { calls: [], copies: [] };
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async value => { window.shareCapture.copies.push(value); } } });
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => mode !== 'unsupported-data' });
    Object.defineProperty(navigator, 'share', { configurable: true, value: mode === 'unavailable' ? undefined : async data => {
      window.shareCapture.calls.push({ ...data });
      if (mode === 'cancelled') throw new DOMException('Cancelled', 'AbortError');
      if (mode === 'denied') throw new DOMException('Not allowed', 'NotAllowedError');
      if (mode === 'pending') await new Promise(resolve => { window.resolveNativeShare = resolve; });
    } });
  }, mode);
}
async function restore() {
  await page.evaluate(() => {
    for (const [key, descriptor] of Object.entries(window.shareDescriptors || {})) {
      if (descriptor) Object.defineProperty(navigator, key, descriptor);
      else delete navigator[key];
    }
    delete window.shareDescriptors;
    delete window.shareCapture;
    delete window.resolveNativeShare;
  });
}
const expectedURL = new URL('./', await page.url());
expectedURL.hash = 'prompt/collected-20261125-001';
for (const mode of ['pending', 'cancelled', 'unavailable', 'unsupported-data', 'denied']) {
  await mock(mode);
  try {
    await page.click('#shareDetail');
    if (mode === 'pending') {
      check(await page.evaluate(() => document.querySelector('#shareDetail').disabled && document.querySelector('#shareDetail').getAttribute('aria-busy') === 'true'), 'sharing prevents duplicate activation while the native operation is pending');
      await page.evaluate(() => window.resolveNativeShare());
    }
    await page.waitForFunction(() => !document.querySelector('#shareDetail').disabled);
    const captured = await page.evaluate(() => ({ ...window.shareCapture, toastInModal: document.querySelector('#detail').contains(document.querySelector('#toast')), focused: document.activeElement.id }));
    if (['unavailable', 'unsupported-data', 'denied'].includes(mode)) {
      check(captured.copies.length === 1 && captured.copies[0] === expectedURL.href && captured.toastInModal, `${mode}: copies a stable case link and shows feedback inside the modal`);
    } else {
      check(captured.copies.length === 0 && captured.calls.length === 1 && captured.calls[0].url === expectedURL.href, `${mode}: native share uses the selected case and never silently copies`);
    }
    check(captured.focused === 'shareDetail', `${mode}: focus returns to the share button`);
  } finally { await restore(); }
}

const fixtureId = 'custom-share-check-' + Date.now();
try {
  await page.evaluate(id => {
    const item = { ...window.reframe.getPrompt('collected-20261125-001'), id, title: '本机分享验证', effectStatus: 'user-reported' };
    localStorage.setItem('kapian-custom', JSON.stringify([item, ...JSON.parse(localStorage.getItem('kapian-custom') || '[]')]));
  }, fixtureId);
  await page.goto(base + '#prompt/' + fixtureId);
  await page.waitForSelector('#detail[open]');
  for (const mode of ['pending', 'unavailable']) {
    await mock(mode);
    try {
      await page.click('#shareDetail');
      if (mode === 'pending') await page.evaluate(() => window.resolveNativeShare());
      await page.waitForFunction(() => !document.querySelector('#shareDetail').disabled);
      check(await page.evaluate(mode => {
        const prompt = document.querySelector('#detailPrompt').textContent;
        return mode === 'pending'
          ? window.shareCapture.calls[0].text === prompt && !('url' in window.shareCapture.calls[0])
          : window.shareCapture.copies[0] === prompt;
      }, mode), `${mode}: local collections share text without an unusable private case URL`);
    } finally { await restore(); }
  }
} finally {
  await page.evaluate(id => {
    const items = JSON.parse(localStorage.getItem('kapian-custom') || '[]');
    localStorage.setItem('kapian-custom', JSON.stringify(items.filter(item => item.id !== id)));
  }, fixtureId);
  await page.goto(base + '#prompt/collected-20261125-004');
  await page.reload();
  await page.waitForSelector('#detail[open]');
  check(await page.evaluate(() => window.reframe.getState().totalResults === 604), 'temporary local collection is removed after the check');
}
for (const width of [1440, 390, 320]) {
  await page.cdp('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: width < 650 });
  check(await page.evaluate(() => {
    const actions = document.querySelector('.detail-actions');
    return actions.scrollWidth <= actions.clientWidth && [...actions.querySelectorAll('button')].every(button => {
      const box = button.getBoundingClientRect();
      return box.width >= 44 && box.height >= 44;
    });
  }), `detail actions fit at ${width}px with usable touch targets`);
}
await page.cdp('Emulation.clearDeviceMetricsOverride');
