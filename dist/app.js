/* DOM orchestration. Catalog rules live in catalog.js; existing storage keys stay compatible. */
(() => {
  'use strict';
  const catalog = window.ReframeCatalog;
  const $ = selector => document.querySelector(selector);
  const $$ = selector => [...document.querySelectorAll(selector)];
  const storageKeys = { favorites: 'kapian-favorites', custom: 'kapian-custom', theme: 'kapian-theme' };
  const elements = {
    cards: $('#cards'), search: $('#search'), sort: $('#sort'), sortMenu: $('#sortMenu'), chips: $('#chips'),
    browse: $('#browseToggle'), panel: $('#browseDrawer .drawer-panel'),
    drawer: $('#browseDrawer'), collection: $('#collection'),
    detail: $('#detail'), guide: $('#guide'), submit: $('#submit'), empty: $('#empty')
  };
  const icon = name => `<svg aria-hidden="true"><use href="#i-${name}"/></svg>`;
  const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  function tagLinks(tags = [], limit = tags.length) {
    return [...new Set(tags)].filter(tag => tag.trim()).slice(0, limit).map(tag => {
      const url = new URL(location.href);
      url.searchParams.set('q', '#' + tag);
      url.searchParams.delete('page');
      url.hash = '';
      return `<a class="case-tag" href="${escapeHTML(url.href)}" data-action="search-tag" data-tag="${escapeHTML(tag)}" aria-label="按标签搜索：${escapeHTML(tag)}">#${escapeHTML(tag)}</a>`;
    }).join('');
  }
  function readArray(key) {
    try { const value = JSON.parse(localStorage.getItem(key)); return Array.isArray(value) ? value : []; }
    catch { return []; }
  }
  let favorites = new Set(readArray(storageKeys.favorites).filter(id => typeof id === 'string'));
  let custom = readArray(storageKeys.custom).filter(catalog.validPrompt);
  let prompts = [];
  let selected = null;
  let opener = null;
  let ready = false;
  let toastTimer;
  const pageSize = 24;
  const pageFromURL = () => {
    const value = Number(new URLSearchParams(location.search).get('page'));
    return Number.isSafeInteger(value) && value > 0 ? value : 1;
  };
  let currentPage = pageFromURL();
  let pageCount = 1;
  let totalResults = 0;
  const collectionHome = document.createComment('collection-home');
  elements.collection.before(collectionHome);
  let drawerOpener = null;
  let drawerPhase = 'closed';
  let drawerRun = 0;
  let drawerMotions = [];
  let browsePlaceholder = null;
  let drawerScrollY = 0;
  function setDrawerPhase(phase) {
    drawerPhase = phase;
    elements.drawer.dataset.phase = phase;
  }
  function stopDrawerMotion() {
    drawerMotions.forEach(motion => motion.cancel());
    drawerMotions = [];
  }
  function rectTransform(rect, base) {
    return `translate(${rect.left + rect.width / 2 - base.left - base.width / 2}px, ${rect.top + rect.height / 2 - base.top - base.height / 2}px) scale(${rect.width / base.width})`;
  }
  function animateDrawer(opening, fromButton, fromPanel) {
    stopDrawerMotion();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || typeof elements.panel.animate !== 'function') return Promise.resolve();
    const base = elements.browse.getBoundingClientRect();
    const destination = opening ? base : browsePlaceholder.getBoundingClientRect();
    const timing = { delay: opening ? 160 : 0, duration: opening ? 460 : 300, easing: opening ? 'cubic-bezier(.22,1,.36,1)' : 'cubic-bezier(.4,0,.7,1)', fill: 'both' };
    try {
      drawerMotions.push(elements.panel.animate([{ transform: fromPanel }, { transform: opening ? 'translateY(0)' : 'translateY(100%)' }], timing));
      drawerMotions.push(elements.browse.animate([{ transform: rectTransform(fromButton, base) }, { transform: rectTransform(destination, base) }], timing));
    } catch {
      stopDrawerMotion();
      return Promise.resolve();
    }
    let timer;
    return Promise.race([
      Promise.all(drawerMotions.map(motion => Promise.resolve(motion.finished).catch(() => {}))),
      new Promise(resolve => { timer = setTimeout(resolve, timing.delay + timing.duration + 180); })
    ]).finally(() => clearTimeout(timer));
  }
  function restoreBrowseButton() {
    if (browsePlaceholder) { browsePlaceholder.replaceWith(elements.browse); browsePlaceholder = null; }
    elements.browse.classList.remove('is-close');
    elements.browse.dataset.action = 'browse';
    elements.browse.setAttribute('aria-label', '浏览指令');
    elements.browse.setAttribute('aria-expanded', 'false');
    elements.browse.removeAttribute('autofocus');
    elements.browse.setAttribute('aria-haspopup', 'dialog');
    stopDrawerMotion();
  }
  async function openDrawer() {
    if (drawerPhase !== 'closed') return;
    const run = ++drawerRun;
    const start = elements.browse.getBoundingClientRect();
    drawerScrollY = window.scrollY;
    drawerOpener = document.activeElement;
    browsePlaceholder = document.createElement('span');
    browsePlaceholder.className = 'landing-browse icon-button browse-placeholder';
    browsePlaceholder.setAttribute('aria-hidden', 'true');
    elements.browse.before(browsePlaceholder);
    $('#drawerToggleDock').append(elements.browse);
    elements.browse.dataset.action = 'close-drawer';
    elements.browse.setAttribute('aria-label', '收起指令抽屉');
    elements.browse.setAttribute('aria-expanded', 'true');
    elements.browse.setAttribute('autofocus', '');
    elements.browse.removeAttribute('aria-haspopup');
    $('#drawerContent').append(elements.collection);
    setDrawerPhase('opening');
    document.body.style.setProperty('--drawer-scroll-top', `${-drawerScrollY}px`);
    document.body.classList.add('drawer-open');
    elements.drawer.showModal();
    layoutMasonry();
    elements.browse.classList.add('is-close');
    await animateDrawer(true, start, 'translateY(100%)');
    if (run === drawerRun && elements.drawer.open) {
      stopDrawerMotion();
      setDrawerPhase('open');
    }
  }
  async function closeDrawer() {
    if (!elements.drawer.open || drawerPhase === 'closing') return;
    closeSort();
    const run = ++drawerRun;
    const start = elements.browse.getBoundingClientRect();
    const panelStart = getComputedStyle(elements.panel).transform;
    setDrawerPhase('closing');
    elements.browse.classList.remove('is-close');
    await animateDrawer(false, start, panelStart);
    if (run !== drawerRun) return;
    elements.drawer.close();
    restoreBrowseButton();
  }
  elements.drawer.addEventListener('cancel', event => { event.preventDefault(); closeDrawer(); });
  elements.drawer.addEventListener('close', () => {
    ++drawerRun;
    restoreBrowseButton();
    collectionHome.after(elements.collection);
    scheduleMasonry();
    document.body.classList.remove('drawer-open');
    document.body.style.removeProperty('--drawer-scroll-top');
    window.scrollTo(0, drawerScrollY);
    setDrawerPhase('closed');
    drawerOpener?.focus({ preventScroll: true });
  });
  function stateFromURL() {
    const params = new URLSearchParams(location.search);
    return catalog.normalizeState({ query: params.get('q'), category: params.get('category'), view: params.get('view'), sort: params.get('sort') });
  }
  let state = stateFromURL();
  let landingCompact = Boolean(state.query || state.view === 'favorites' || state.category !== 'all');
  function writeURL(push = false) {
    const url = new URL(location.href);
    const values = { q: state.query, category: state.category === 'all' ? '' : state.category, view: state.view === 'all' ? '' : state.view, sort: state.sort === 'recommended' ? '' : state.sort, page: currentPage > 1 ? currentPage : '' };
    Object.entries(values).forEach(([key, value]) => value ? url.searchParams.set(key, value) : url.searchParams.delete(key));
    if (url.href !== location.href) history[push ? 'pushState' : 'replaceState'](null, '', url);
  }
  function notify(message) {
    const toast = $('#toast');
    const host = $$('dialog[open]').at(-1) || document.body;
    if (toast.parentElement !== host) host.append(toast);
    toast.textContent = message;
    toast.classList.add('visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => $('#toast').classList.remove('visible'), 1800);
  }
  function save(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; }
    catch { notify('存储失败，设备空间不足或存储不可用'); return false; }
  }
  // Row spans fill each column independently while preserving source/keyboard order.
  let masonryFrame = 0;
  const masonryObserver = new ResizeObserver(() => scheduleMasonry());
  elements.cards.dataset.layout = 'masonry';
  function layoutMasonry() {
    const gridStyle = getComputedStyle(elements.cards);
    const row = parseFloat(gridStyle.gridAutoRows) || 4;
    const gap = parseFloat(gridStyle.getPropertyValue('--masonry-gap')) || 24;
    const sizes = [...elements.cards.children].map(card => ({
      card, span: Math.ceil((card.getBoundingClientRect().height + gap) / row)
    }));
    sizes.forEach(({ card, span }) => {
      const value = `span ${span}`;
      if (card.style.gridRowEnd !== value) card.style.gridRowEnd = value;
    });
  }
  function scheduleMasonry() {
    if (masonryFrame) return;
    masonryFrame = requestAnimationFrame(() => { masonryFrame = 0; layoutMasonry(); });
  }
  window.addEventListener('resize', scheduleMasonry);
  document.fonts.ready.then(scheduleMasonry);
  function renderCards() {
    masonryObserver.disconnect();
    const items = catalog.selectPrompts(prompts, state, favorites);
    totalResults = items.length;
    pageCount = Math.max(1, Math.ceil(totalResults / pageSize));
    currentPage = Math.min(currentPage, pageCount);
    const visibleItems = items.slice((currentPage - 1) * pageSize, currentPage * pageSize);
    const gridStyle = getComputedStyle(elements.cards);
    const width = parseFloat(gridStyle.gridTemplateColumns) || 300;
    const gap = parseFloat(gridStyle.getPropertyValue('--masonry-gap')) || 24;
    elements.cards.innerHTML = visibleItems.map(item => {
      const id = escapeHTML(item.id);
      const title = escapeHTML(item.title);
      const saved = favorites.has(item.id);
      const preview = item.nativeImage && Math.max(item.imageWidth, item.imageHeight) > 960
        ? `assets/previews/${encodeURIComponent(item.id)}.jpg` : item.image;
      const imageHeight = width * (item.imageHeight / item.imageWidth || 1.25);
      const lines = Math.ceil(item.title.length / Math.max(1, Math.floor(width / 18)));
      const initialSpan = Math.ceil((imageHeight + lines * 30 + 105 + gap) / 4);
      return `<article style="grid-row-end:span ${initialSpan}" class="card" data-prompt-id="${id}" data-effect-status="${escapeHTML(item.effectStatus)}">
        <a class="card-link" href="#prompt/${encodeURIComponent(item.id)}" aria-labelledby="title-${id}">
          <figure><img src="${escapeHTML(preview)}" alt="" loading="lazy" decoding="async" ${item.imageWidth && item.imageHeight ? `width="${Number(item.imageWidth)}" height="${Number(item.imageHeight)}"` : ''}><figcaption>${escapeHTML(catalog.imageState(item).label)}</figcaption></figure>
          <h2 id="title-${id}">${title}</h2>
        </a>
        <div class="case-tags" aria-label="案例标签">${tagLinks(item.tags, 3)}</div>
        <div class="card-actions">
          <button class="copy-card" data-action="copy" data-id="${id}" aria-label="复制${title}的指令">${icon('copy')}<span>复制</span></button>
          <button class="icon-button save-button ${saved ? 'saved' : ''}" data-action="save" data-id="${id}" aria-label="${saved ? '取消收藏' : '收藏'}${title}" aria-pressed="${saved}">${icon('heart')}</button>
        </div>
      </article>`;
    }).join('');
    [...elements.cards.children].forEach(card => masonryObserver.observe(card));
    layoutMasonry();
    elements.empty.hidden = items.length > 0;
    $('#emptyTitle').textContent = state.view === 'favorites' && !state.query && state.category === 'all' ? '暂无收藏' : '暂无结果';
    $('#resultStatus').textContent = `${state.view === 'favorites' ? '收藏' : '找到'} ${items.length} 条指令`;
    elements.cards.setAttribute('aria-busy', 'false');
    $('#pagination').hidden = pageCount < 2;
    $('#pageNumber').textContent = `${currentPage} / ${pageCount}`;
    $('[data-action="previous-page"]').disabled = currentPage === 1;
    $('[data-action="next-page"]').disabled = currentPage === pageCount;
    writeURL();
  }
  function render() {
    closeSort();
    elements.search.value = state.query;
    elements.sort.value = state.sort;
    const sortLabel = elements.sortMenu.querySelector(`[data-sort="${state.sort}"] span`)?.textContent || '热度';
    $('#sortLabel').textContent = sortLabel;
    elements.sort.setAttribute('aria-label', `排序方式：${sortLabel}`);
    $$('#sortMenu [data-sort]').forEach(option => option.setAttribute('aria-selected', String(option.dataset.sort === state.sort)));
    $('#clearSearch').hidden = !state.query;
    $('#pageTitle').textContent = state.view === 'favorites' ? '收藏的指令' : 'AI 修图指令';
    document.body.dataset.currentView = state.view;
    document.body.dataset.landingCompact = String(landingCompact || state.view === 'favorites');
    $$('[data-view]').forEach(link => {
      if (link.dataset.view === state.view) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
    $$('[data-category]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.category === state.category)));
    renderCards();
    updateDetailSave();
  }
  function setState(patch, push = false) {
    if (Object.entries(patch).some(([key, value]) => state[key] !== value)) currentPage = 1;
    state = catalog.normalizeState({ ...state, ...patch });
    writeURL(push);
    render();
  }
  function changePage(delta) {
    const next = Math.max(1, Math.min(pageCount, currentPage + delta));
    if (next === currentPage) return;
    currentPage = next;
    writeURL(true);
    renderCards();
    if (elements.drawer.open) $('#drawerContent').scrollTo(0, 0);
    else elements.collection.scrollIntoView({ block: 'start' });
    elements.collection.focus({ preventScroll: true });
  }
  function toggleFavorite(id) {
    if (!prompts.some(item => item.id === id)) return;
    const active = document.activeElement;
    const next = new Set(favorites);
    next.has(id) ? next.delete(id) : next.add(id);
    if (!save(storageKeys.favorites, [...next])) return;
    favorites = next;
    render();
    if (active?.dataset.action === 'save') {
      const button = elements.cards.querySelector(`[data-action="save"][data-id="${CSS.escape(id)}"]`);
      (button || elements.cards.querySelector('.card-link') || elements.search).focus();
    }
    notify(favorites.has(id) ? '已收藏' : '已取消收藏');
  }
  function updateDetailSave() {
    if (!selected) return;
    const saved = favorites.has(selected.id);
    const button = $('#saveDetail');
    button.setAttribute('aria-pressed', String(saved));
    button.classList.toggle('saved', saved);
    button.querySelector('span').textContent = saved ? '已收藏' : '收藏';
  }
  async function copyText(value, message = '已复制', failureMessage = '复制失败，请选择指令文字复制') {
    try { await navigator.clipboard.writeText(value); notify(message); return true; }
    catch { /* Clipboard API may be unavailable on local HTTP or denied by the host. */ }
    const field = document.createElement('textarea');
    field.value = value;
    field.style.cssText = 'position:fixed;opacity:0';
    ($$('dialog[open]').at(-1) || document.body).appendChild(field);
    field.select();
    let copied = false;
    try { copied = document.execCommand('copy'); } catch { /* Report the failed action below. */ }
    field.remove();
    notify(copied ? message : failureMessage);
    return copied;
  }
  function promptURL(id) {
    const url = new URL('./', location.href);
    url.hash = `prompt/${encodeURIComponent(id)}`;
    return url.href;
  }
  async function sharePrompt(button) {
    if (!selected || button.disabled) return;
    if (custom.some(entry => entry.id === selected.id)) {
      notify('本机收录仅保存在当前设备，暂不能分享链接');
      return;
    }
    const url = promptURL(selected.id);
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
    try {
      await copyText(url, '链接已拷贝', '链接拷贝失败，请重试');
    } finally {
      button.disabled = false;
      button.removeAttribute('aria-busy');
      if (elements.detail.open && button.isConnected) button.focus({ preventScroll: true });
    }
  }
  function showDetail(id) {
    const item = prompts.find(value => value.id === id);
    if (!item) { notify('指令不存在'); clearDetailHash(); return; }
    selected = item;
    const info = catalog.imageState(item);
    $('#detailTitle').textContent = item.title;
    $('#detailTags').innerHTML = tagLinks(item.tags);
    $('#detailImage').src = item.image;
    $('#detailImage').alt = `${item.title}，${info.label}`;
    $('#effectLabel').textContent = info.label;
    $('#detailMaterial').textContent = item.material || '清晰的原始照片';
    $('#detailPrompt').textContent = item.prompt;
    const source = $('#detailSource');
    source.textContent = '';
    if (catalog.validSourceURL(item.sourceUrl)) {
      const link = document.createElement('a');
      link.href = item.sourceUrl; link.target = '_blank'; link.rel = 'noopener noreferrer';
      link.textContent = `${item.source} · 查看来源`;
      source.append(link);
      if (item.sourcePublishedAt) source.append(document.createTextNode(`（${item.sourcePublishedAt}）`));
    } else source.textContent = item.source || '未记录';
    const origin = item.promptKind === 'reconstructed' ? '指令按画面整理，非原帖完整口令。'
      : item.promptKind === 'adapted-from-description' ? '指令由原帖描述整理。' : '';
    $('#detailStatus').textContent = origin + info.description;
    $('.image-info').open = true;
    $('#shareDetail').setAttribute('aria-label', custom.some(entry => entry.id === item.id) ? '本机收录暂不能分享链接' : '分享这条指令');
    elements.detail.dataset.promptId = item.id;
    elements.detail.dataset.effectStatus = item.effectStatus;
    updateDetailSave();
    if (!elements.detail.open) {
      opener = document.activeElement;
      elements.detail.showModal();
    }
    elements.detail.scrollTop = 0;
    document.title = `${item.title} · 复映 REFRAME`;
  }
  function clearDetailHash() {
    if (!location.hash.startsWith('#prompt/')) return;
    const url = new URL(location.href);
    url.hash = '';
    history.replaceState(null, '', url);
  }
  function syncRoute() {
    if (!ready) return;
    state = stateFromURL();
    currentPage = pageFromURL();
    render();
    const match = location.hash.match(/^#prompt\/(.+)$/);
    if (match) {
      let id;
      try { id = decodeURIComponent(match[1]); }
      catch { clearDetailHash(); notify('链接无效'); return; }
      showDetail(id);
    } else if (elements.detail.open) elements.detail.close();
  }
  function openPrompt(id) {
    const hash = `#prompt/${encodeURIComponent(id)}`;
    if (location.hash === hash) showDetail(id);
    else location.hash = hash;
  }
  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    const label = `切换到${theme === 'dark' ? '浅' : '深'}色模式`;
    $$('.theme-toggle').forEach(button => {
      button.setAttribute('aria-label', label);
      button.title = label;
      button.innerHTML = icon(theme === 'dark' ? 'sun' : 'moon');
    });
    $('meta[name="theme-color"]').content = theme === 'dark' ? '#000000' : '#f3f0e9';
  }
  function showDialog(dialog) { if (!dialog.open) dialog.showModal(); }
  const actions = {
    theme() {
      const theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
      applyTheme(theme);
      save(storageKeys.theme, theme);
    },
    help() { showDialog(elements.guide); },
    submit() { $('#formError').textContent = ''; showDialog(elements.submit); },
    'close-dialog'(button) { button.closest('dialog').close(); },
    'close-drawer'() { closeDrawer(); },
    'clear-search'() { setState({ query: '' }); elements.search.focus(); },
    'search-tag'(link) {
      if (elements.detail.open) elements.detail.close();
      clearDetailHash();
      landingCompact = true;
      setState({ query: '#' + link.dataset.tag }, true);
      if (elements.drawer.open) $('#drawerContent').scrollTo({ top: 0, behavior: 'instant' });
      else window.scrollTo({ top: 0, behavior: 'instant' });
      elements.collection.focus({ preventScroll: true });
    },
    reset() { setState({ query: '', category: 'all' }); elements.search.focus(); },
    browse() { openDrawer(); },
    'previous-page'() { changePage(-1); },
    'next-page'() { changePage(1); },
    random() {
      const pets = prompts.filter(item => item.category === '萌宠世界');
      if (pets.length) openPrompt(pets[Math.floor(Math.random() * pets.length)].id);
    },
    copy(button) { const item = prompts.find(value => value.id === button.dataset.id); if (item) copyText(item.prompt); },
    save(button) { toggleFavorite(button.dataset.id); },
    'copy-detail'() { if (selected) copyText(selected.prompt); },
    'save-detail'() { if (selected) toggleFavorite(selected.id); },
    share: sharePrompt,
    'copy-link'() { sharePrompt($('#shareDetail')); }
  };
  elements.chips.innerHTML = catalog.categories.map(category => `<button type="button" data-category="${escapeHTML(category.value)}" aria-pressed="false">${escapeHTML(category.label)}</button>`).join('');
  $('#inputCategory').innerHTML = catalog.categories.slice(1).map(category => `<option value="${escapeHTML(category.value)}">${escapeHTML(category.label)}</option>`).join('');
  document.addEventListener('click', event => {
    const target = event.target.closest('[data-action], [data-view], [data-category]');
    if (!target) return;
    if (target.dataset.action) {
      if (target.tagName === 'A') {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
      }
      actions[target.dataset.action]?.(target); return;
    }
    if (target.dataset.view) {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      if (elements.detail.open) elements.detail.close();
      clearDetailHash();
      landingCompact = target.dataset.view === 'favorites';
      setState({ view: target.dataset.view, category: 'all', query: '' }, true);
      window.scrollTo({ top: 0, behavior: 'instant' });
    } else {
      if (!elements.drawer.open) landingCompact = true;
      setState({ category: target.dataset.category }, true);
      if (elements.drawer.open) $('#drawerContent').scrollTo({ top: 0, behavior: 'instant' });
      else window.scrollTo({ top: 0, behavior: 'instant' });
    }
  });
  elements.search.addEventListener('input', () => setState({ query: elements.search.value }));
  $('#searchForm').addEventListener('submit', event => { event.preventDefault(); landingCompact = true; setState({ query: elements.search.value }); window.scrollTo({ top: 0, behavior: 'instant' }); });
  function closeSort(restoreFocus = false) {
    if (elements.sortMenu.hidden) return;
    elements.sortMenu.hidden = true;
    elements.sort.setAttribute('aria-expanded', 'false');
    if (restoreFocus) elements.sort.focus({ preventScroll: true });
  }
  function openSort(index) {
    const options = $$('#sortMenu [data-sort]');
    elements.sortMenu.hidden = false;
    elements.sort.setAttribute('aria-expanded', 'true');
    const trigger = elements.sort.getBoundingClientRect();
    const clip = elements.sort.closest('.drawer-content')?.getBoundingClientRect();
    const height = elements.sortMenu.offsetHeight + 8;
    const below = Math.min(innerHeight, clip?.bottom ?? innerHeight) - trigger.bottom;
    const above = trigger.top - Math.max(0, clip?.top ?? 0);
    elements.sortMenu.dataset.placement = below < height && above >= height ? 'above' : 'below';
    const selectedIndex = options.findIndex(option => option.dataset.sort === state.sort);
    options[index ?? Math.max(0, selectedIndex)].focus({ preventScroll: true });
  }
  elements.sort.addEventListener('click', () => elements.sortMenu.hidden ? openSort() : closeSort(true));
  elements.sortMenu.addEventListener('click', event => {
    const option = event.target.closest('[data-sort]');
    if (!option) return;
    closeSort(true);
    setState({ sort: option.dataset.sort }, true);
  });
  elements.sort.closest('.sort-control').addEventListener('keydown', event => {
    const options = $$('#sortMenu [data-sort]');
    if (event.key === 'Escape' && !elements.sortMenu.hidden) {
      event.preventDefault(); event.stopPropagation(); closeSort(true);
    } else if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
      event.preventDefault();
      if (elements.sortMenu.hidden) { openSort(event.key === 'ArrowUp' || event.key === 'End' ? options.length - 1 : 0); return; }
      const current = options.indexOf(document.activeElement);
      const index = event.key === 'Home' ? 0 : event.key === 'End' ? options.length - 1 : (current + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length;
      options[index].focus({ preventScroll: true });
    }
  });
  document.addEventListener('pointerdown', event => { if (!event.target.closest('.sort-control')) closeSort(); });
  document.addEventListener('focusin', event => { if (!event.target.closest('.sort-control')) closeSort(); });
  window.addEventListener('resize', () => closeSort());
  // Keep programmatic value/change integrations compatible with the previous control.
  elements.sort.addEventListener('change', () => setState({ sort: elements.sort.value }, true));
  document.addEventListener('keydown', event => {
    if (event.key === '/' && !document.querySelector('dialog[open]') && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName) && !document.activeElement.isContentEditable) {
      event.preventDefault(); elements.search.focus();
    }
  });
  $$('dialog').forEach(dialog => {
    dialog.addEventListener('click', event => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) {
        if (dialog === elements.drawer) closeDrawer(); else dialog.close();
      }
    });
    dialog.addEventListener('close', () => {
      if (dialog.contains($('#toast'))) document.body.append($('#toast'));
      if (dialog !== elements.detail) return;
      const id = selected?.id;
      clearDetailHash();
      selected = null;
      document.title = '复映 REFRAME · AI 修图指令库';
      const fallback = id && elements.cards.querySelector(`[data-prompt-id="${CSS.escape(id)}"] .card-link`);
      if (opener?.isConnected && opener !== document.body) opener.focus();
      else fallback?.focus();
    });
  });
  $('#submitForm').addEventListener('submit', async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const file = data.get('image');
    const title = String(data.get('title') || '').trim();
    const prompt = String(data.get('prompt') || '').trim();
    const error = $('#formError');
    error.textContent = '';
    if (!title || prompt.length < 10) { error.textContent = '请填写名称和至少 10 个字的指令。'; return; }
    if (!file?.size || file.size > 3 * 1024 * 1024 || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      error.textContent = '请选择不超过 3MB 的 JPG、PNG 或 WebP 图片。'; return;
    }
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      const bitmap = await createImageBitmap(file);
      const scale = Math.min(1, 1000 / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close();
      const item = {
        id: `custom-${Date.now()}`, title, prompt, category: data.get('category'),
        image: canvas.toDataURL('image/jpeg', .82), subtitle: '我的收录',
        material: '生成效果时使用的原始照片',
        tags: [...new Set(String(data.get('tags') || '').split(/[\s,，、;；]+/).map(tag => tag.replace(/^[#＃]+/, '').trim()).filter(Boolean))].slice(0, 6), featured: false,
        platform: '豆包', effectStatus: 'user-reported', effectLabel: '用户上传 · 豆包效果',
        source: '用户上传', uses: 0, createdAt: new Date().toISOString()
      };
      if (!item.tags.length) item.tags = ['我的收录'];
      if (!save(storageKeys.custom, [item, ...custom])) return;
      custom = [item, ...custom];
      prompts = [item, ...prompts];
      form.reset();
      elements.submit.close();
      landingCompact = true;
      currentPage = 1;
      setState({ view: 'all', category: 'all', query: '', sort: 'newest' });
      notify('已保存到本机');
      openPrompt(item.id);
    } catch { error.textContent = '图片读取失败，请换一张图片。'; }
    finally { button.disabled = false; }
  });
  window.addEventListener('hashchange', syncRoute);
  window.addEventListener('popstate', syncRoute);
  window.addEventListener('storage', event => {
    if (event.key === storageKeys.theme) {
      try { applyTheme(JSON.parse(event.newValue) === 'dark' ? 'dark' : 'light'); } catch { applyTheme('light'); }
    }
    if (event.key === storageKeys.favorites) { favorites = new Set(readArray(storageKeys.favorites).filter(id => typeof id === 'string')); render(); }
    if (event.key === storageKeys.custom) {
      custom = readArray(storageKeys.custom).filter(catalog.validPrompt);
      prompts = [...custom, ...prompts.filter(item => !item.id.startsWith('custom-'))];
      render();
    }
  });
  // Read-only inspection surface; UI actions use the same records and pure selector.
  window.reframe = Object.freeze({
    getState: () => ({ ...state, selectedId: selected?.id || null, drawerOpen: elements.drawer.open, drawerPhase, page: currentPage, pageCount, totalResults, pageSize, ready }),
    listPrompts: () => JSON.parse(JSON.stringify(catalog.selectPrompts(prompts, state, favorites))),
    getPrompt: id => { const item = prompts.find(value => value.id === id); return item ? JSON.parse(JSON.stringify(item)) : null; }
  });
  applyTheme(document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');
  fetch('prompts.json?v=20261127-tags-1').then(response => {
    if (!response.ok) throw new Error('load');
    return response.json();
  }).then(data => {
    if (!Array.isArray(data) || data.some(item => !catalog.validPrompt(item)) || new Set(data.map(item => item.id)).size !== data.length) throw new Error('data');
    prompts = [...custom, ...data];
    ready = true;
    syncRoute();
  }).catch(() => {
    prompts = [...custom];
    ready = true;
    render();
    if (!prompts.length) {
      $('#emptyTitle').textContent = '加载失败';
      const button = elements.empty.querySelector('button');
      button.textContent = '重新加载';
      button.removeAttribute('data-action');
      button.addEventListener('click', () => location.reload());
    }
    notify('指令加载失败');
  });
})();
