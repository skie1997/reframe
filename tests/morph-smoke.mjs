// Caller supplies an ego-browser Page; exercise the shared control's lifecycle.
function check(value, message) { if (!value) throw new Error(message); console.log('PASS', message); }
await page.goto('http://localhost:8765');
await page.waitForFunction(() => window.reframe?.getState().ready);
check(await page.evaluate(() => {
  const button = document.querySelector('#browseToggle');
  window.originalBrowseControl = button;
  const home = button.getBoundingClientRect();
  button.focus();
  button.click();
  const motions = [...document.querySelector('.drawer-panel').getAnimations(), ...button.getAnimations()];
  motions.forEach(motion => { motion.pause(); motion.currentTime = 0; });
  const start = button.getBoundingClientRect();
  return motions.length === 2 && motions.every(motion => motion.effect.getTiming().delay === 160)
    && Math.abs(start.top - home.top) < 1 && Math.abs(start.left - home.left) < 1
    && button.classList.contains('is-close');
}), 'rotation begins at the original button position before drawer movement');
await page.evaluate(() => {
  document.querySelector('.drawer-panel').getAnimations().forEach(m => m.finish());
  document.querySelector('#browseToggle').getAnimations().forEach(m => m.finish());
});
await page.waitForFunction(() => window.reframe.getState().drawerPhase === 'open');
check(await page.evaluate(() => {
  const button = document.querySelector('#browseToggle'), box = button.getBoundingClientRect();
  const drawer = document.querySelector('.drawer-panel').getBoundingClientRect();
  return button === window.originalBrowseControl && document.querySelectorAll('[data-action="close-drawer"]').length === 1
    && box.bottom < drawer.top && box.top >= 0 && Math.abs(box.left + box.width / 2 - drawer.left - drawer.width / 2) < 1;
}), 'the same button becomes the single centered close control above the drawer');
await page.click('#browseToggle');
await page.waitForFunction(() => window.reframe.getState().drawerPhase === 'closed');
check(await page.evaluate(() => document.querySelector('#browseToggle') === window.originalBrowseControl
  && !document.querySelector('.browse-placeholder') && document.activeElement.id === 'browseToggle'), 'closing restores the original button and focus');
await page.evaluate(() => { document.querySelector('#browseToggle').click(); document.querySelector('#browseToggle').click(); });
await page.waitForFunction(() => window.reframe.getState().drawerPhase === 'closed');
check(await page.evaluate(() => !document.querySelector('#browseDrawer').open && !document.querySelector('.browse-placeholder')
  && document.querySelector('#browseToggle').dataset.action === 'browse'), 'closing during opening leaves a clean homepage');
for (const [width, height] of [[390, 844], [844, 390]]) {
  await page.cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: true });
  await page.evaluate(() => document.querySelector('#browseToggle').click());
  await page.waitForFunction(() => window.reframe.getState().drawerPhase === 'open');
  check(await page.evaluate(() => {
    const r = document.querySelector('#browseToggle').getBoundingClientRect();
    return r.top >= 0 && r.bottom <= innerHeight && r.width >= 44 && document.documentElement.scrollWidth <= innerWidth;
  }), `close control stays visible at ${width} × ${height}`);
  if (width === 390) await page.screenshot({ path: '/Users/bytedance/Documents/Codex/2026-11-25/wo-x/outputs/复映-按钮联动-手机.png' });
  await page.evaluate(() => document.querySelector('#browseToggle').click());
  await page.waitForFunction(() => window.reframe.getState().drawerPhase === 'closed');
}
await page.cdp('Emulation.clearDeviceMetricsOverride');
await page.cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
await page.evaluate(() => document.querySelector('#browseToggle').click());
await page.waitForFunction(() => window.reframe.getState().drawerPhase === 'open');
check(await page.evaluate(() => !document.querySelector('.drawer-panel').getAnimations().length), 'reduced motion opens without movement');
await page.evaluate(() => document.querySelector('#browseToggle').click());
await page.waitForFunction(() => window.reframe.getState().drawerPhase === 'closed');
await page.cdp('Emulation.setEmulatedMedia', { features: [] });
