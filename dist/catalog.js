/* Shared by the browser, the mini program and regression checks. No DOM or storage. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ReframeCatalog = factory();
})(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';
  const categories = Object.freeze([
    { value: 'all', label: '全部' },
    ...['萌宠世界', '人像写真', '旅行风景', '艺术风格', '美食静物', '空间设计']
      .map(value => ({ value, label: value.replace('世界', '').replace('写真', '').replace('风景', '').replace('风格', '').replace('静物', '').replace('设计', '') }))
  ]);
  const sorts = Object.freeze(['recommended', 'newest', 'popular']);
  const imageStates = Object.freeze({
    'published-example': { label: '原帖效果', description: '原作者在抖音展示的豆包效果，本站未独立复测；原有水印保留。' },
    'source-reference': { label: '原图 · 待实测', description: '宠物原图，尚未用此指令在豆包实测。' },
    illustrative: { label: '参考图 · 待实测', description: '风格参考图片，非此指令在豆包的生成结果。' },
    'user-reported': { label: '用户效果', description: '用户上传并声明为豆包生成结果，未经独立核验。' }
  });
  function normalizeState(input = {}) {
    return {
      query: typeof input.query === 'string' ? input.query : '',
      category: categories.some(c => c.value === input.category) ? input.category : 'all',
      view: input.view === 'favorites' ? 'favorites' : 'all',
      sort: sorts.includes(input.sort) ? input.sort : 'recommended'
    };
  }
  function validSourceURL(value) {
    return typeof value === 'string' && (
      /^https:\/\/www\.(douyin\.com\/(note|video)\/\d+|xiaohongshu\.com\/explore\/[a-f0-9]{24})$/.test(value) ||
      /^https:\/\/(?:www\.)?(?:x|twitter)\.com\/[a-zA-Z0-9_]+\/status\/\d+$/.test(value) ||
      /^https:\/\/imagepromptgallery\.com\/cases\/[a-zA-Z0-9-]+$/.test(value) ||
      /^https:\/\/huggingface\.co\/datasets\/vera365\/lexica_dataset\/viewer\/default\/train\?row=\d+$/.test(value)
    );
  }
  function validPrompt(value) {
    return !!value && typeof value === 'object' &&
      ['id', 'title', 'prompt', 'category', 'image'].every(key => typeof value[key] === 'string' && value[key].trim()) &&
      Array.isArray(value.tags) && value.tags.every(tag => typeof tag === 'string') &&
      Object.prototype.hasOwnProperty.call(imageStates, value.effectStatus) &&
      (!value.nativeImage || /^(?:assets\/|imagepacks\/p\d{2}\/)[a-zA-Z0-9._-]+$/.test(value.nativeImage)) &&
      (value.effectStatus !== 'published-example' || (typeof value.sourceAuthor === 'string' && validSourceURL(value.sourceUrl) && ['original', 'adapted', 'reconstructed', 'adapted-from-description'].includes(value.promptKind))) &&
      (/^assets\/[a-zA-Z0-9._-]+$/.test(value.image) || /^data:image\/(jpeg|png|webp);base64,[a-zA-Z0-9+/=]+$/.test(value.image));
  }
  function selectPrompts(items, input, favorites = []) {
    const state = normalizeState(input);
    const saved = favorites instanceof Set ? favorites : new Set(Array.isArray(favorites) ? favorites : []);
    const terms = state.query.normalize('NFKC').trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
    return items.filter(item =>
      (state.view !== 'favorites' || saved.has(item.id)) &&
      (state.category === 'all' || item.category === state.category) &&
      terms.every(term => {
        const tags = (item.tags || []).map(tag => tag.normalize('NFKC').toLocaleLowerCase());
        if (term.startsWith('#')) return term === '#' || tags.includes(term.slice(1));
        return [item.title, item.category, item.prompt, ...tags].join(' ').normalize('NFKC').toLocaleLowerCase().includes(term);
      })
    ).sort((a, b) => {
      if (state.sort === 'newest') return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
      if (state.sort === 'popular') return (Number(b.uses) || 0) - (Number(a.uses) || 0);
      return Number(!!b.featured) - Number(!!a.featured);
    });
  }
  function imageState(item) {
    if (item.effectStatus === 'published-example') {
      const platform = item.generatorPlatform || item.platform || '未注明';
      const tool = platform === '未注明' || platform === '通用AI' ? '原帖未注明生成工具' : `原帖标注工具：${platform}`;
      return { label: item.promptKind === 'reconstructed' ? '原帖效果 · 指令推写' : '原帖效果', description: `${item.sourcePlatform || '抖音'}公开展示的生成效果；${tool}。本站未独立复测，保留原图水印。` };
    }
    return imageStates[item.effectStatus] || { label: '状态未知', description: '尚无图片来源记录。' };
  }
  return Object.freeze({ categories, sorts, normalizeState, validSourceURL, validPrompt, selectPrompts, imageState });
});
