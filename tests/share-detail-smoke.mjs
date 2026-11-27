// Caller supplies an ego-browser Page. Share and clipboard APIs are mocked so
// this check never opens OS share sheets or changes the clipboard.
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
    window.shareDescriptors = Object.fromEntries(['share', 'clipboard'].map(key => [key, Object.getOwnPropertyDescriptor(navigator, key)]));
    window.originalExecCommand = document.execCommand;
    window.shareCapture = { nativeCalls: 0, copies: [], fallbackCopies: [] };
    Object.defineProperty(navigator, 'share', { configurable: true, value: () => { window.shareCapture.nativeCalls += 1; throw new Error('Native share must not be called'); } });
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async value => {
      if (mode === 'fallback' || mode === 'failure') throw new Error('Clipboard unavailable');
      window.shareCapture.copies.push(value);
      if (mode === 'pending') await new Promise(resolve => { window.resolveClipboard = resolve; });
    } } });
    document.execCommand = command => {
      if (command !== 'copy') throw new Error('Unexpected command');
      window.shareCapture.fallbackCopies.push(document.activeElement.value);
      return mode === 'fallback';
    };
  }, mode);
}
async function restore() {
  await page.evaluate(() => {
    for (const [key, descriptor] of Object.entries(window.shareDescriptors || {})) {
      if (descriptor) Object.defineProperty(navigator, key, descriptor);
      else delete navigator[key];
    }
    document.execCommand = window.originalExecCommand;
    delete window.originalExecCommand;
    delete window.shareDescriptors;
    delete window.shareCapture;
    delete window.resolveClipboard;
  });
}
const expectedURL = new URL('./', await page.url());
expectedURL.hash = 'prompt/collected-20261125-001';
for (const mode of ['pending', 'fallback', 'failure']) {
  await mock(mode);
  try {
    await page.click('#shareDetail');
    if (mode === 'pending') {
      check(await page.evaluate(() => document.querySelector('#shareDetail').disabled && document.querySelector('#shareDetail').getAttribute('aria-busy') === 'true'), 'copying prevents duplicate activation while the clipboard operation is pending');
      await page.evaluate(() => window.resolveClipboard());
    }
    await page.waitForFunction(() => !document.querySelector('#shareDetail').disabled);
    const captured = await page.evaluate(() => ({ ...window.shareCapture, toastInModal: document.querySelector('#detail').contains(document.querySelector('#toast')), toast: document.querySelector('#toast').textContent, visible: document.querySelector('#toast').classList.contains('visible'), focused: document.activeElement.id }));
    const copies = mode === 'pending' ? captured.copies : captured.fallbackCopies;
    check(captured.nativeCalls === 0 && copies.length === 1 && copies[0] === expectedURL.href, `${mode}: directly copies a stable case link without invoking system sharing`);
    check(captured.toastInModal && captured.visible && captured.toast === (mode === 'failure' ? '链接拷贝失败，请重试' : '链接已拷贝'), `${mode}: displays accurate feedback above the detail dialog`);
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
  await mock('pending');
  try {
    await page.click('#shareDetail');
    check(await page.evaluate(() => window.shareCapture.nativeCalls === 0 && window.shareCapture.copies.length === 0 && document.querySelector('#toast').textContent === '本机收录仅保存在当前设备，暂不能分享链接'), 'local collections explain that a private case link cannot be shared');
  } finally { await restore(); }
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
