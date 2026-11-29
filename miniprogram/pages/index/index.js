const store = require('../../data/store')
const themes = require('../../data/theme')
const catalog = require('../../data/catalog')
const images = require('../../data/images')
const transfer = require('../../data/transfer')
Page({
  data: {
    theme: 'light', query: '', category: 'all', favoritesOnly: false, compact: false, motionPaused: false,
    drawerMounted: false, drawerOpen: false, drawerClosing: false, toggleStyle: '', toggleActive: false,
    sort: 'recommended', categories: catalog.categories, items: [],
    page: 1, pageCount: 1, totalResults: 0, scrollTarget: '',
    sortLabels: ['推荐', '最近收录'], sortIndex: 0, copyingId: ''
  },
  onLoad(options) {
    const state = catalog.normalizeState({ query: options.q, category: options.category })
    this.setData({ query: state.query, category: state.category, compact: Boolean(state.query || state.category !== 'all') })
  },
  onShow() {
    this.setData({ theme: themes.getTheme(), motionPaused: false })
    themes.applyTheme(this.data.theme)
    this.refresh()
  },
  onHide() { this.setData({ motionPaused: true }) },
  refresh(resetPage = false) {
    clearTimeout(this.imagePatchTimer)
    this.imagePatchTimer = null
    this.imageFailureShown = false
    const favorites = store.getFavorites()
    const selected = catalog.selectPrompts(store.getPrompts(), {
      query: this.data.query, category: this.data.category,
      view: this.data.favoritesOnly ? 'favorites' : 'all', sort: this.data.sort
    }, favorites)
    const pageCount = Math.max(1, Math.ceil(selected.length / 24))
    const page = Math.max(1, Math.min(resetPage ? 1 : this.data.page, pageCount))
    const visible = selected.slice((page - 1) * 24, page * 24)
    this.imagePaths = Object.fromEntries(visible.map(item => [item.id, item.image]))
    const items = visible.map(item => ({ id: item.id, title: item.title, tags: item.tags.slice(0, 3), image: images.readyPath(item.image), imageWidth: item.imageWidth, imageHeight: item.imageHeight, saved: favorites.includes(item.id), imageStatus: catalog.imageState(item).label, rowSpan: this.cardSpans?.[item.id] || Math.ceil((325 * (item.imageHeight / item.imageWidth || 1.25) + 270) / 4) }))
    this.layoutRevision = (this.layoutRevision || 0) + 1
    const revision = this.imageRevision = (this.imageRevision || 0) + 1
    this.setData({ items, page, pageCount, totalResults: selected.length }, () => {
      this.scheduleLayout()
      items.slice(0, 12).forEach(item => this.loadImage(item.id, revision))
      if (this.pageReady) this.observeImages()
    })
  },
  scrollResultsToTop() {
    if (this.data.drawerMounted) this.setData({ scrollTarget: '' }, () => this.setData({ scrollTarget: 'collectionTop' }))
    else wx.pageScrollTo({ scrollTop: 0, duration: 0 })
  },
  changePage(event) {
    const page = Math.max(1, Math.min(this.data.pageCount, this.data.page + Number(event.currentTarget.dataset.delta)))
    if (page === this.data.page) return
    this.setData({ page })
    this.refresh()
    this.scrollResultsToTop()
  },
  applyTag(tag) {
    if (typeof tag !== 'string' || !tag.trim()) return
    this.setData({ query: '#' + tag, compact: this.data.drawerMounted ? this.data.compact : true })
    this.refresh(true)
    this.scrollResultsToTop()
  },
  searchTag(event) { this.applyTag(event.currentTarget.dataset.tag) },
  onReady() { this.pageReady = true; this.observeImages() },
  observeImages() {
    if (this.imageObserver) this.imageObserver.disconnect()
    const revision = this.imageRevision
    this.imageObserver = wx.createIntersectionObserver(this, { observeAll: true })
    this.imageObserver.relativeToViewport({ bottom: 400 }).observe('.grid .card', result => {
      if (result.intersectionRatio > 0 && result.dataset) this.loadImage(result.dataset.id, revision)
    })
  },
  loadImage(id, revision) {
    const path = this.imagePaths[id]
    if (!path || images.readyPath(path)) return
    images.load(path).then(() => {
      if (revision !== this.imageRevision || this.imagePatchTimer) return
      this.imagePatchTimer = setTimeout(() => {
        this.imagePatchTimer = null
        if (revision !== this.imageRevision) return
        const patch = {}
        this.data.items.forEach((item, index) => {
          const ready = images.readyPath(this.imagePaths[item.id])
          if (ready && item.image !== ready) patch[`items[${index}].image`] = ready
        })
        if (Object.keys(patch).length) this.setData(patch, () => this.scheduleLayout())
      }, 16)
    }).catch(() => {
      if (revision === this.imageRevision && !this.imageFailureShown) {
        this.imageFailureShown = true
        wx.showToast({ title: '图片加载失败，请重新打开重试', icon: 'none' })
      }
    })
  },
  scheduleLayout() {
    if (this.layoutTimer) return
    this.layoutTimer = setTimeout(() => { this.layoutTimer = null; this.measureLayout() }, 32)
  },
  measureLayout() {
    const revision = this.layoutRevision
    const windowInfo = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()
    const scale = 750 / windowInfo.windowWidth
    wx.createSelectorQuery().in(this).selectAll('.grid .card').boundingClientRect(rects => {
      if (revision !== this.layoutRevision || !rects || rects.length !== this.data.items.length) return
      const patch = {}
      this.cardSpans = this.cardSpans || {}
      rects.forEach((rect, index) => {
        const item = this.data.items[index]
        const span = Math.ceil((rect.height * scale + 46) / 4)
        this.cardSpans[item.id] = span
        if (item.rowSpan !== span) patch[`items[${index}].rowSpan`] = span
      })
      if (Object.keys(patch).length) this.setData(patch)
    }).exec()
  },
  onResize() { this.scheduleLayout(); if (this.data.drawerOpen) this.setData({ toggleStyle: this.togglePosition(this.dockPosition()) }) },
  toggleTheme() {
    const theme = this.data.theme === 'dark' ? 'light' : 'dark'
    this.setData({ theme })
    wx.setStorageSync('kapian-theme', theme)
    themes.applyTheme(theme)
  },
  search(event) { this.setData({ query: event.detail.value }); this.refresh(true) },
  searchSubmit() { this.setData({ compact: true }); wx.pageScrollTo({ scrollTop: 0, duration: 0 }) },
  toggleDrawer() { this.data.drawerMounted ? this.closeDrawer() : this.openDrawer() },
  togglePosition(rect) { return `left:${rect.left}px;top:${rect.top}px;width:${rect.width}px;height:${rect.height}px;` },
  dockPosition() {
    const info = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()
    const size = Math.min(48, info.windowWidth * 88 / 750)
    return { left: (info.windowWidth - size) / 2, top: Math.max(info.windowHeight * .12, 90) - size - 16, width: size, height: size }
  },
  openDrawer() {
    if (this.data.drawerMounted) return
    const run = this.drawerRun = (this.drawerRun || 0) + 1
    wx.createSelectorQuery().in(this).select('.browse').boundingClientRect(rect => {
      if (!rect || run !== this.drawerRun || this.data.drawerMounted) return
      this.homeToggleRect = rect
      this.setData({ drawerMounted: true, drawerClosing: false, toggleActive: true, toggleStyle: this.togglePosition(rect) }, () => {
        this.drawerTimer = setTimeout(() => {
          if (run === this.drawerRun) this.setData({ drawerOpen: true, toggleStyle: this.togglePosition(this.dockPosition()) })
        }, 160)
      })
    }).exec()
  },
  closeDrawer() {
    if (!this.data.drawerMounted || this.data.drawerClosing) return
    const run = this.drawerRun = (this.drawerRun || 0) + 1
    clearTimeout(this.drawerTimer)
    this.setData({ drawerClosing: true, drawerOpen: false, toggleActive: false })
    wx.createSelectorQuery().in(this).select('.browse-slot').boundingClientRect(rect => {
      if (run !== this.drawerRun) return
      this.setData({ toggleStyle: this.togglePosition(rect || this.homeToggleRect) }, () => {
        this.drawerTimer = setTimeout(() => {
          if (run === this.drawerRun) this.setData({ drawerMounted: false, drawerClosing: false, toggleStyle: '' })
        }, 300)
      })
    }).exec()
  },
  preventScroll() {},
  onUnload() { this.unloaded = true; this.drawerRun = (this.drawerRun || 0) + 1; clearTimeout(this.drawerTimer); clearTimeout(this.layoutTimer); clearTimeout(this.imagePatchTimer); this.imageRevision = (this.imageRevision || 0) + 1; if (this.imageObserver) this.imageObserver.disconnect(); this.layoutRevision = (this.layoutRevision || 0) + 1 },
  clearSearch() { this.setData({ query: '' }); this.refresh(true); this.scrollResultsToTop() },
  reset() { this.setData({ query: '', category: 'all' }); this.refresh(true); this.scrollResultsToTop() },
  category(event) { this.setData({ category: event.currentTarget.dataset.value, compact: this.data.drawerMounted ? this.data.compact : true }); this.refresh(true); this.scrollResultsToTop() },
  changeSort(event) {
    const sortIndex = Number(event.detail.value)
    this.setData({ sortIndex, sort: catalog.sorts[sortIndex] || 'recommended' })
    this.refresh(true)
    this.scrollResultsToTop()
  },
  switchView(event) {
    this.setData({ favoritesOnly: event.currentTarget.dataset.view === 'favorites', compact: event.currentTarget.dataset.view === 'favorites', category: 'all', query: '' })
    this.refresh(true)
    wx.pageScrollTo({ scrollTop: 0, duration: 0 })
  },
  favorite(event) {
    try { store.toggleFavorite(event.currentTarget.dataset.id); this.refresh() }
    catch { wx.showToast({ title: '存储失败', icon: 'none' }) }
  },
  detail(event) { wx.navigateTo({ url: '/pages/detail/detail?id=' + encodeURIComponent(event.currentTarget.dataset.id) }) },
  copy(event) {
    if (this.data.copyingId) return
    const item = store.getPrompts().find(value => value.id === event.currentTarget.dataset.id)
    if (!item) return
    this.setData({ copyingId: item.id })
    transfer.copy(item).finally(() => { if (!this.unloaded) this.setData({ copyingId: '' }) })
  },
  surprise() {
    const pets = store.getPrompts().filter(item => item.category === '萌宠世界')
    if (pets.length) wx.navigateTo({ url: '/pages/detail/detail?id=' + pets[Math.floor(Math.random() * pets.length)].id })
  },
  guide() {
    wx.showModal({ title: '使用', content: '“复制并存图”会复制指令并保存参考图到相册。到生成工具粘贴文字，再按需选择参考图和你的照片。\n\n收藏保存在当前设备。所有内置案例均附公开效果与来源，详情注明原帖工具，本站未独立复测。', showCancel: false })
  }
})
