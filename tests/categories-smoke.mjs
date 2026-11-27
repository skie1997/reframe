// Caller supplies an ego-browser Page; check that collected cases are usable in every new category.
await page.goto('http://localhost:8765');
await page.waitForFunction(() => window.reframe?.getState().ready);
await page.click('#browseToggle');
await page.waitForFunction(() => window.reframe.getState().drawerPhase === 'open');
for (const category of ['人像写真', '旅行风景', '艺术风格', '美食静物', '空间设计']) {
  await page.click(`[data-category="${category}"]`);
  const result = await page.evaluate(async () => {
    const items = window.reframe.listPrompts();
    const collected = items.filter(p => p.effectStatus === 'published-example');
    const images = [...document.querySelectorAll('#cards img')];
    await Promise.all(images.map(image => { image.loading = 'eager'; return image.decode(); }));
    return { count: collected.length, categories: [...new Set(items.map(p => p.category))], images: images.length <= 24 && images.every(image => image.naturalWidth > 0) };
  });
  if (result.count !== 100 || !result.images || result.categories.join() !== category) throw new Error('Category/image failure: ' + category);
  await page.click('.card[data-prompt-id^="expanded-20261126-"] .card-link >> nth=0');
  await page.waitForSelector('#detail[open]');
  const detail = await page.evaluate(() => ({
    id: window.reframe.getState().selectedId,
    prompt: document.querySelector('#detailPrompt').textContent,
    source: document.querySelector('#detailSource a')?.href,
    provenance: document.querySelector('#promptOrigin').textContent
  }));
  if (!detail.id.startsWith('expanded-20261126-') || detail.prompt.length < 50 || !detail.source?.startsWith('https://') || !detail.provenance.includes('复测')) throw new Error('Detail provenance failure: ' + category);
  await page.click('#copyDetail');
  await page.waitForFunction(() => document.querySelector('#toast').textContent === '已复制');
  await page.press('#copyDetail', 'Escape');
  await page.waitForFunction(() => !document.querySelector('#detail').open && window.reframe.getState().selectedId === null);
  console.log('PASS category, 100 sourced records, bounded previews, source, prompt and copy:', category);
}
