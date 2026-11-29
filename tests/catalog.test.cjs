const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const catalog = require('../dist/catalog.js');
const data = require('../dist/prompts.json');

function jpegDimensions(bytes) {
  for (let offset = 2; offset + 9 < bytes.length;) {
    const marker = bytes.readUInt16BE(offset);
    if (marker === 0xffc0 || marker === 0xffc2) return [bytes.readUInt16BE(offset + 7), bytes.readUInt16BE(offset + 5)];
    const length = bytes.readUInt16BE(offset + 2);
    if (length < 2) break;
    offset += 2 + length;
  }
  return null;
}

test('published IDs stay stable while all reference-only records are removed', () => {
  assert.equal(data.length, 604);
  assert.equal(new Set(data.map(p => p.id)).size, data.length);
  assert.ok(data.every(catalog.validPrompt));
  for (let id = 1; id <= 16; id++) assert.ok(!data.some(p => p.id === String(id)));
  assert.ok(data.every(p => p.effectStatus === 'published-example'));
});
test('the mini program consumes the same records and selection rules', () => {
  const native = require('../miniprogram/data/prompts.js');
  assert.equal(native.length, data.length);
  const displayed = p => [p.id, p.title, p.prompt, p.category, p.image, p.nativeImage, p.tags, p.material, p.promptNote, p.sourceUrl, p.sourceAuthor, p.sourcePublishedAt, p.generatorPlatform, p.sourceImageSha256];
  assert.deepEqual(native.map(displayed), data.map(displayed));
  for (const category of catalog.categories.map(c => c.value)) {
    assert.deepEqual(catalog.selectPrompts(native, { category }).map(p => p.id), catalog.selectPrompts(data, { category }).map(p => p.id));
  }
  assert.equal(fs.readFileSync(path.join(__dirname, '../dist/catalog.js'), 'utf8'), fs.readFileSync(path.join(__dirname, '../miniprogram/data/catalog.js'), 'utf8'));
});
test('pet category retains the 104 published cases', () => {
  const ids = catalog.selectPrompts(data, { category: '萌宠世界' }).map(p => p.id);
  assert.equal(ids.length, 104);
  ['case-watercolor', 'case-avatar', 'case-mirror', 'case-crayon'].forEach(id => assert.ok(ids.includes(id)));
});
test('search and favorites compose without leaking other records', () => {
  assert.deepEqual(catalog.selectPrompts(data, { query: ' 把狗狗画进水彩纸 ', view: 'favorites' }, ['case-watercolor', 'case-avatar']).map(p => p.id), ['case-watercolor']);
  assert.equal(catalog.selectPrompts(data, { query: '把狗狗画进水彩纸', category: '旅行风景' }).length, 0);
  assert.equal(catalog.selectPrompts(data, { view: 'favorites' }, []).length, 0);
});
test('recommendations, dates and popularity preserve their existing ordering semantics', () => {
  const recommendations = catalog.selectPrompts(data, {}).slice(0, 6);
  assert.ok(recommendations.every(p => p.category === '萌宠世界'));
  const dates = catalog.selectPrompts(data, { sort: 'newest' }).map(p => p.createdAt);
  assert.deepEqual(dates, [...dates].sort().reverse());
  const counts = catalog.selectPrompts(data, { sort: 'popular' }).map(p => p.uses);
  assert.deepEqual(counts, [...counts].sort((a, b) => b - a));
});
test('every published case has specific, unique tags and keeps its category tag', () => {
  const categoryTags = { 萌宠世界: '萌宠', 人像写真: '人像', 旅行风景: '风景', 艺术风格: '艺术', 美食静物: '美食', 空间设计: '空间' };
  for (const item of data) {
    assert.ok(item.tags.length >= 3 && item.tags.length <= 6, item.id);
    assert.equal(new Set(item.tags).size, item.tags.length, item.id);
    assert.ok(item.tags.every(tag => tag.trim() === tag && tag.length > 0), item.id);
    assert.ok(item.tags.includes(categoryTags[item.category]), item.id);
  }
  assert.ok(data.find(item => item.id === 'collected-20261125-001').tags.includes('贴纸'));
  assert.ok(data.find(item => item.id === 'expanded-20261126-portrait-002').tags.includes('九宫格'));
  assert.ok(data.find(item => item.title === '出租屋的奶油原木改造').tags.includes('奶油风'));
});
test('hashtag searches match exact tags, combine with text, category and favorites', () => {
  const items = [
    { id: 'tagged', title: '傍晚', category: '人像写真', prompt: 'Portrait with film grain', tags: ['胶片', '街拍', 'CCD'] },
    { id: 'text-only', title: '胶片字样', category: '艺术风格', prompt: '文字设计', tags: ['贴纸'] },
    { id: 'other', title: '清晨', category: '人像写真', prompt: 'Studio portrait', tags: ['胶片', '棚拍'] }
  ];
  const ids = input => catalog.selectPrompts(items, input, ['tagged']).map(item => item.id);
  assert.deepEqual(ids({ query: '胶片' }), ['tagged', 'text-only', 'other']);
  assert.deepEqual(ids({ query: '#胶片' }), ['tagged', 'other']);
  assert.deepEqual(ids({ query: '＃ＣＣＤ' }), ['tagged']);
  assert.deepEqual(ids({ query: '#胶片 #街拍' }), ['tagged']);
  assert.deepEqual(ids({ query: '#胶片 傍晚' }), ['tagged']);
  assert.deepEqual(ids({ query: '#胶片', view: 'favorites' }), ['tagged']);
  assert.deepEqual(ids({ query: '#胶片', category: '艺术风格' }), []);
  assert.deepEqual(ids({ query: '#片' }), []);
});
test('Chinese tags find English prompts across the full catalog', () => {
  const results = catalog.selectPrompts(data, { query: '#水彩' });
  assert.ok(results.some(item => /watercolou?r/i.test(item.prompt) && !item.title.includes('水彩')));
  assert.ok(results.every(item => item.tags.includes('水彩')));
  assert.ok(catalog.selectPrompts(data, { query: '#胶片 #街拍' }).length > 0);
});
test('selection does not mutate source data or persisted favorite IDs', () => {
  const before = JSON.stringify(data);
  const ids = new Set(['1', '3']);
  catalog.selectPrompts(data, { sort: 'popular', view: 'favorites' }, ids);
  assert.equal(JSON.stringify(data), before);
  assert.deepEqual([...ids], ['1', '3']);
});
test('unrecognized URL state falls back to supported controls', () => {
  assert.deepEqual(catalog.normalizeState({ query: 123, category: '<script>', view: 'admin', sort: 'invalid' }), { query: '', category: 'all', view: 'all', sort: 'recommended' });
});
test('historical uploaded records remain usable; invalid storage entries are rejected', () => {
  const legacy = { ...data[0], id: 'custom-123', image: 'data:image/jpeg;base64,YQ==', effectStatus: 'user-reported', tags: ['我的收录'] };
  assert.ok(catalog.validPrompt(legacy));
  assert.equal(catalog.validPrompt({ ...legacy, image: 'javascript:alert(1)' }), false);
  assert.equal(catalog.validPrompt({ ...legacy, tags: null }), false);
  assert.equal(catalog.validPrompt({ ...legacy, nativeImage: 'imagepacks/p00/../../secret.jpg' }), false);
  assert.equal(catalog.validPrompt(null), false);
});
test('image labels cannot confuse original photos with generated effects', () => {
  assert.equal(catalog.imageState({ effectStatus: 'source-reference' }).label, '原图 · 待实测');
  assert.equal(catalog.imageState({ effectStatus: 'illustrative' }).label, '参考图 · 待实测');
  assert.equal(catalog.imageState({ effectStatus: 'user-reported' }).label, '用户效果');
  assert.equal(catalog.imageState({ effectStatus: 'unknown' }).label, '状态未知');
});
test('mini program retains legacy favorites and changes only the requested ID', () => {
  const memory = { 'kapian-favorites': ['1', 'case-watercolor'] };
  global.wx = { getStorageSync: key => memory[key], setStorageSync: (key, value) => { memory[key] = value; } };
  const store = require('../miniprogram/data/store.js');
  assert.deepEqual(store.getFavorites(), ['1', 'case-watercolor']);
  assert.deepEqual(store.toggleFavorite('case-watercolor'), ['1']);
  assert.deepEqual(store.toggleFavorite('case-avatar'), ['1', 'case-avatar']);
  assert.equal(store.getPrompts().length, data.length);
  assert.ok(store.getPrompts().every(p => p.image.startsWith('/imagepacks/')));
});
test('mini program tolerates malformed persisted values without overwriting them', () => {
  const corrupt = { 'kapian-favorites': { id: '1' }, 'kapian-custom': 'invalid' };
  let writes = 0;
  global.wx = { getStorageSync: key => corrupt[key], setStorageSync: () => { writes++; } };
  const store = require('../miniprogram/data/store.js');
  assert.deepEqual(store.getFavorites(), []);
  assert.equal(store.getPrompts().length, data.length);
  assert.equal(writes, 0);
});

test('published cases retain auditable sources and distinct prompt origins', () => {
  const cases = data.filter(p => p.effectStatus === 'published-example');
  assert.equal(cases.length, 604);
  for (const item of cases) {
    assert.ok(item.sourceAuthor && item.collectedAt && item.sourcePublishedAt);
    assert.ok(catalog.validSourceURL(item.sourceUrl));
    assert.ok(fs.existsSync(path.join(__dirname, '../dist', item.image)));
    assert.ok(fs.existsSync(path.join(__dirname, '../miniprogram', item.nativeImage)));
    assert.equal(catalog.validPrompt({ ...item, sourceUrl: 'javascript:alert(1)' }), false);
  }
  const crayon = cases.find(p => p.id === 'case-crayon');
  assert.equal(crayon.promptKind, 'reconstructed');
  assert.match(crayon.promptNote, /未取得/);
  assert.match(catalog.imageState(crayon).label, /推写/);
});

test('the new batch has 100 distinct sourced effects and no access tokens', () => {
  const batch = data.filter(p => p.collectionBatch === '2026-11-25-100');
  assert.equal(batch.length, 100);
  assert.equal(new Set(batch.map(p => p.prompt)).size, 100);
  assert.equal(new Set(batch.map(p => p.sourceImageSha256)).size, 100);
  assert.equal(batch.filter(p => p.sourcePlatform === '抖音').length, 25);
  assert.equal(batch.filter(p => p.sourcePlatform === '小红书').length, 75);
  assert.ok(batch.every(p => p.imageWidth > 0 && p.imageHeight > 0 && p.sourcePublishedAt && p.generatorPlatform));
  assert.ok(!JSON.stringify(batch).includes('xsec_token'));
  assert.equal(catalog.validSourceURL('https://www.xiaohongshu.com/explore/anything'), false);
  assert.equal(catalog.validSourceURL('javascript:alert(1)'), false);
  const other = batch.find(p => p.generatorPlatform === '即梦');
  assert.match(catalog.imageState(other).description, /即梦/);
  assert.ok(!catalog.imageState(other).description.includes('豆包效果'));
});

test('the category expansion contains five sourced cases per category with explicit prompt provenance', () => {
  const batch = data.filter(p => p.collectionBatch === '2026-11-26-categories');
  assert.equal(batch.length, 25);
  assert.equal(new Set(batch.map(p => p.sourceUrl)).size, 25);
  assert.equal(new Set(batch.map(p => p.sourceImageSha256)).size, 25);
  assert.equal(new Set(batch.map(p => p.prompt)).size, 25);
  for (const category of ['人像写真', '旅行风景', '艺术风格', '美食静物', '空间设计']) {
    assert.equal(batch.filter(p => p.category === category).length, 5);
    assert.ok(catalog.selectPrompts(data, { category }).some(p => p.collectionBatch === '2026-11-26-categories'));
  }
  assert.equal(batch.filter(p => p.promptKind === 'adapted-from-description').length, 2);
  assert.equal(batch.filter(p => p.generatorPlatform === '未注明').length, 3);
  assert.ok(batch.every(p => p.sourcePlatform === '小红书' && p.promptEvidence && p.sourceImageIndex > 0 && p.imageWidth > 0 && p.imageHeight > 0));
  assert.ok(!JSON.stringify(batch).includes('xsec_token'));
  const oldBatch = data.filter(p => p.collectionBatch === '2026-11-25-100');
  const oldHashes = new Set(oldBatch.map(p => p.sourceImageSha256));
  assert.ok(batch.every(p => !oldHashes.has(p.sourceImageSha256)));
});

test('sharp offline images fit separate resource packages and keep the main package small', () => {
  function size(directory) {
    return fs.readdirSync(directory, { withFileTypes: true }).reduce((sum, entry) => {
      const target = path.join(directory, entry.name);
      return sum + (entry.isDirectory() ? size(target) : fs.statSync(target).size);
    }, 0);
  }
  const root = path.join(__dirname, '../miniprogram');
  const app = require('../miniprogram/app.json');
  const { packs } = require('../miniprogram/data/image-packs.js');
  assert.deepEqual(app.subPackages, packs);
  const packageBytes = packs.map(pack => size(path.join(root, pack.root)));
  assert.ok(packageBytes.every(bytes => bytes < 2 * 1024 * 1024));
  assert.ok(size(root) - packageBytes.reduce((a, b) => a + b, 0) < 1.5 * 1024 * 1024);
  assert.ok(size(root) < 30 * 1024 * 1024);
});

test('offline images use uploadable formats rather than simulator-only WebP files', () => {
  const nativeRoot = path.join(__dirname, '../miniprogram');
  for (const item of data) {
    assert.match(item.nativeImage, /^imagepacks\/p\d{2}\/[\w-]+\.jpg$/);
    const bytes = fs.readFileSync(path.join(nativeRoot, item.nativeImage));
    assert.equal(bytes.readUInt16BE(0), 0xffd8, item.nativeImage);
    assert.equal(bytes.readUInt16BE(bytes.length - 2), 0xffd9, item.nativeImage);
    const dimensions = jpegDimensions(bytes);
    assert.ok(dimensions && Math.max(...dimensions) >= 480, `Preview too small: ${item.nativeImage}`);
  }
  for (const page of ['index', 'detail']) {
    const template = fs.readFileSync(path.join(nativeRoot, `pages/${page}/${page}.wxml`), 'utf8');
    for (const [, asset] of template.matchAll(/src="(\/assets\/[^"{}]+)"/g)) {
      assert.match(asset, /\.jpg$/);
      assert.ok(fs.existsSync(path.join(nativeRoot, asset)), asset);
    }
  }
  assert.ok(!fs.readdirSync(path.join(nativeRoot, 'assets')).some(file => file.endsWith('.webp')));
});

test('resource packages deduplicate loads, limit concurrency and allow retry after failure', async () => {
  const jobs = [];
  const packLoader = require('../miniprogram/data/image-packs.js');
  const originalLoad = packLoader.load;
  packLoader.load = name => new Promise((success, fail) => jobs.push({ name, success, fail }));
  delete require.cache[require.resolve('../miniprogram/data/images')];
  const images = require('../miniprogram/data/images');
  const { packs } = packLoader;
  const paths = packs.slice(0, 4).map(pack => '/' + pack.root + '/example.jpg');
  const first = images.load(paths[0]);
  const samePackage = images.load(paths[0]);
  const second = images.load(paths[1]);
  const third = images.load(paths[2]);
  await new Promise(setImmediate);
  assert.equal(jobs.length, 2);
  assert.equal(images.readyPath(paths[0]), '');
  jobs[0].success();
  await new Promise(setImmediate);
  assert.equal(jobs.length, 3);
  jobs[1].success();
  jobs[2].success();
  assert.deepEqual(await Promise.all([first, samePackage, second, third]), [paths[0], paths[0], paths[1], paths[2]]);
  assert.equal(images.readyPath(paths[0]), paths[0]);
  assert.equal(images.readyPath('/assets/home.jpg'), '/assets/home.jpg');
  const failure = assert.rejects(images.load(paths[3]));
  await new Promise(setImmediate);
  jobs[3].fail(new Error('offline'));
  await failure;
  const retry = images.load(paths[3]);
  await new Promise(setImmediate);
  assert.equal(jobs.length, 5);
  jobs[4].success();
  assert.equal(await retry, paths[3]);
  packLoader.load = originalLoad;
});

test('all five categories have 100 real sourced effects and the new images are distinct', () => {
  const batch = data.filter(p => p.collectionBatch === '2026-11-26-five100');
  assert.equal(batch.length, 475);
  assert.equal(new Set(batch.map(p => p.sourceImageSha256)).size, 475);
  for (const category of ['人像写真', '旅行风景', '艺术风格', '美食静物', '空间设计']) {
    const items = catalog.selectPrompts(data, { category });
    assert.equal(items.length, 100);
    assert.ok(items.every(p => p.effectStatus === 'published-example' && catalog.validSourceURL(p.sourceUrl)));
  }
  assert.ok(batch.every(p => p.promptEvidence && p.assetFileSha256 && p.sourceImageSha256));
  assert.ok(!JSON.stringify(batch).includes('xsec_token'));
  assert.ok(catalog.validSourceURL('https://x.com/example/status/123456789'));
  assert.equal(catalog.validSourceURL('https://x.com.evil.test/example/status/123456789'), false);
  assert.equal(catalog.validSourceURL('https://huggingface.co/datasets/other/unsafe'), false);
});

test('the native list does not send full prompts in a setData payload', () => {
  let definition;
  global.Page = value => { definition = value; };
  delete require.cache[require.resolve('../miniprogram/pages/index/index.js')];
  require('../miniprogram/pages/index/index.js');
  let payload;
  const instance = { ...definition, data: { ...definition.data }, setData(value) { payload = value; }, scheduleLayout() {} };
  instance.refresh();
  assert.equal(payload.items.length, 24);
  assert.equal(payload.totalResults, 604);
  assert.equal(payload.pageCount, 26);
  assert.ok(Buffer.byteLength(JSON.stringify(payload)) < 1024 * 1024);
  assert.ok(payload.items.every(item => !('prompt' in item)));
  assert.ok(payload.items.every(item => item.tags.length === 3));
});

test('native pagination covers the full catalog and tag searches reset to the first page', () => {
  let definition;
  global.Page = value => { definition = value; };
  global.wx = { getStorageSync: () => [], pageScrollTo() {} };
  delete require.cache[require.resolve('../miniprogram/pages/index/index.js')];
  require('../miniprogram/pages/index/index.js');
  const instance = { ...definition, data: structuredClone(definition.data), setData(value) { Object.assign(this.data, value); }, scheduleLayout() {} };
  instance.refresh();
  const seen = instance.data.items.map(item => item.id);
  for (let page = 2; page <= 26; page++) {
    instance.changePage({ currentTarget: { dataset: { delta: 1 } } });
    assert.equal(instance.data.page, page);
    assert.ok(instance.data.items.length <= 24);
    seen.push(...instance.data.items.map(item => item.id));
  }
  assert.deepEqual(seen, catalog.selectPrompts(data, {}).map(item => item.id));
  assert.equal(instance.data.items.length, 4);
  instance.applyTag('胶片');
  assert.equal(instance.data.query, '#胶片');
  assert.equal(instance.data.page, 1);
  assert.equal(instance.data.totalResults, catalog.selectPrompts(data, { query: '#胶片' }).length);
  assert.ok(instance.data.items.every(item => data.find(p => p.id === item.id).tags.includes('胶片')));
  instance.search({ detail: { value: '#胶片 #街拍' } });
  assert.equal(instance.data.totalResults, catalog.selectPrompts(data, { query: '#胶片 #街拍' }).length);
  instance.data.drawerMounted = true;
  instance.applyTag('萌宠');
  assert.equal(instance.data.drawerMounted, true);
  assert.equal(instance.data.totalResults, 104);
});

test('native detail tags return to existing results or redirect a standalone detail', () => {
  let definition;
  global.Page = value => { definition = value; };
  delete require.cache[require.resolve('../miniprogram/pages/detail/detail.js')];
  require('../miniprogram/pages/detail/detail.js');
  const calls = [];
  global.wx = { navigateBack: () => calls.push('back'), redirectTo: options => calls.push(options.url) };
  global.getCurrentPages = () => [{ route: 'pages/index/index', applyTag: tag => calls.push(tag) }, {}];
  const event = { currentTarget: { dataset: { tag: '胶片' } } };
  definition.searchTag(event);
  assert.deepEqual(calls, ['胶片', 'back']);
  global.getCurrentPages = () => [{}];
  definition.searchTag(event);
  assert.equal(calls[2], '/pages/index/index?q=' + encodeURIComponent('#胶片'));
});

test('native share copies the public case URL and reports accurate success or failure', () => {
  let definition;
  global.Page = value => { definition = value; };
  delete require.cache[require.resolve('../miniprogram/pages/detail/detail.js')];
  require('../miniprogram/pages/detail/detail.js');
  const copied = [], notices = [];
  global.wx = {
    setClipboardData(options) { copied.push(options.data); options.success(); options.complete(); },
    showToast(options) { notices.push(options.title); }
  };
  const instance = { ...definition, data: { item: data[0] } };
  instance.share();
  assert.deepEqual(copied, ['https://skie1997.github.io/reframe/#prompt/' + encodeURIComponent(data[0].id)]);
  assert.equal(notices.at(-1), '链接已拷贝');
  assert.equal(instance.sharing, false);
  wx.setClipboardData = options => { options.fail(); options.complete(); };
  instance.share();
  assert.equal(notices.at(-1), '链接拷贝失败，请重试');
  instance.data.item = { ...data[0], id: 'custom-private' };
  instance.share();
  assert.equal(copied.length, 1);
  assert.equal(notices.at(-1), '本机收录暂不能分享链接');
});

test('source codes use local files, reject invalid URLs and propagate write failures', async () => {
  const source = require('../miniprogram/data/source');
  let previews = 0;
  let written;
  global.wx = {
    env: { USER_DATA_PATH: '/local' },
    getFileSystemManager: () => ({ writeFile(options) { written = options; options.success(); } }),
    previewImage(options) { previews++; assert.deepEqual(options.urls, ['/local/reframe-source.gif']); options.success(); }
  };
  await source.previewSource(data[0]);
  assert.equal(written.encoding, 'base64');
  const gif = Buffer.from(written.data, 'base64');
  assert.match(gif.subarray(0, 6).toString(), /^GIF8[79]a$/);
  assert.ok(gif.readUInt16LE(6) >= 320);
  await assert.rejects(source.previewSource({ sourceUrl: 'javascript:alert(1)' }));
  assert.equal(previews, 1);
  global.wx.getFileSystemManager = () => ({ writeFile(options) { options.fail(new Error('disk full')); } });
  await assert.rejects(source.previewSource(data[0]), /disk full/);
  assert.equal(previews, 1);
});

test('copy with a reference writes text first and saves the resolved local image', async () => {
  const transfer = require('../miniprogram/data/transfer');
  const calls = [];
  global.wx = {
    setClipboardData(options) { calls.push(['clipboard', options.data]); options.success(); },
    getImageInfo(options) { calls.push(['image', options.src]); options.success({ path: '/local/reference.jpg' }); },
    saveImageToPhotosAlbum(options) { calls.push(['album', options.filePath]); options.success(); }
  };
  const result = await transfer.copyWithReference({ prompt: '保留宠物特征', image: '/assets/reference.jpg' });
  assert.deepEqual(calls, [['clipboard', '保留宠物特征'], ['image', '/assets/reference.jpg'], ['album', '/local/reference.jpg']]);
  assert.deepEqual(result, { copied: true, imageSaved: true });
});

test('denied album access preserves copied text and clipboard failure never saves an image', async () => {
  const transfer = require('../miniprogram/data/transfer');
  let albumCalls = 0;
  const denied = new Error('saveImageToPhotosAlbum:fail auth deny');
  global.wx = {
    setClipboardData(options) { options.success(); },
    getImageInfo(options) { options.success({ path: '/local/reference.jpg' }); },
    saveImageToPhotosAlbum(options) { albumCalls++; options.fail(denied); }
  };
  const item = { prompt: '保留宠物特征', image: '/assets/reference.jpg' };
  assert.deepEqual(await transfer.copyWithReference(item), { copied: true, imageSaved: false, error: denied });
  global.wx.setClipboardData = options => options.fail(new Error('clipboard denied'));
  await assert.rejects(transfer.copyWithReference(item), /clipboard denied/);
  assert.equal(albumCalls, 1);
});

test('Web preview assets cover large cases and bound decoding without removing originals', () => {
  const root = path.join(__dirname, '../dist');
  const manifest = require('../dist/assets/previews/manifest.json');
  const large = data.filter(item => Math.max(item.imageWidth, item.imageHeight) > 960);
  assert.deepEqual(Object.keys(manifest.cases).sort(), large.map(item => item.id).sort());
  for (const item of large) {
    assert.ok(fs.existsSync(path.join(root, item.image)), `Original missing: ${item.id}`);
    const bytes = fs.readFileSync(path.join(root, 'assets/previews', item.id + '.jpg'));
    assert.equal(bytes.readUInt16BE(0), 0xffd8);
    const dimensions = jpegDimensions(bytes);
    assert.ok(dimensions && Math.max(...dimensions) <= 960 && Math.max(...dimensions) >= 480, item.id);
  }
  assert.equal(Object.keys(manifest.decorations).length, 6);
  for (const [asset, info] of Object.entries(manifest.decorations)) {
    assert.ok(fs.existsSync(path.join(root, info.source)));
    const dimensions = jpegDimensions(fs.readFileSync(path.join(root, asset)));
    assert.ok(dimensions && Math.max(...dimensions) <= 360, asset);
  }
});
