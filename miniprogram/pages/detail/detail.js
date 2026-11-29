const store = require('../../data/store')
const themes = require('../../data/theme')
const catalog = require('../../data/catalog')
const images = require('../../data/images')
const source = require('../../data/source')
const transfer = require('../../data/transfer')
const builtin = require('../../data/prompts')
Page({
  data: { item: null, saved: false, theme: 'light', imageStatus: '', imageDescription: '', copying: false },
  onShow() { this.setData({ theme: themes.getTheme() }); themes.applyTheme(this.data.theme) },
  onLoad(options) {
    const item = store.getPrompts().find(value => value.id === options.id)
    if (!item) { wx.showToast({ title: '指令不存在', icon: 'none' }); return }
    const info = catalog.imageState(item)
    this.assetPath = item.image
    const origin = item.promptKind === 'reconstructed' ? '指令按画面整理，非原帖完整口令。'
      : item.promptKind === 'adapted-from-description' ? '指令由原帖描述整理。' : ''
    this.setData({ item: { ...item, image: images.readyPath(item.image) }, saved: store.getFavorites().includes(item.id), imageStatus: info.label, imageDescription: origin + info.description })
    images.load(item.image).then(image => { if (!this.unloaded) this.setData({ 'item.image': image }) })
      .catch(() => { if (!this.unloaded) wx.showToast({ title: '图片加载失败，请重新打开重试', icon: 'none' }) })
    wx.setNavigationBarTitle({ title: item.title })
  },
  searchTag(event) {
    const tag = event.currentTarget.dataset.tag
    if (typeof tag !== 'string' || !tag.trim()) return
    const pages = getCurrentPages()
    const previous = pages[pages.length - 2]
    if (previous?.route === 'pages/index/index' && typeof previous.applyTag === 'function') {
      previous.applyTag(tag)
      wx.navigateBack()
    } else wx.redirectTo({ url: '/pages/index/index?q=' + encodeURIComponent('#' + tag) })
  },
  share() {
    const item = this.data.item
    if (!item || this.sharing) return
    if (!builtin.some(entry => entry.id === item.id)) {
      wx.showToast({ title: '本机收录暂不能分享链接', icon: 'none' })
      return
    }
    this.sharing = true
    wx.setClipboardData({
      data: 'https://skie1997.github.io/reframe/#prompt/' + encodeURIComponent(item.id),
      success: () => { if (!this.unloaded) wx.showToast({ title: '链接已拷贝', icon: 'none' }) },
      fail: () => { if (!this.unloaded) wx.showToast({ title: '链接拷贝失败，请重试', icon: 'none' }) },
      complete: () => { this.sharing = false }
    })
  },
  copy() {
    if (!this.data.item || this.data.copying) return
    this.setData({ copying: true })
    const item = { ...this.data.item, image: this.assetPath }
    transfer.copy(item).finally(() => { if (!this.unloaded) this.setData({ copying: false }) })
  },
  copySource() {
    const item = this.data.item
    if (item?.sourceUrl) wx.setClipboardData({ data: item.sourceUrl, success: () => {
      const platform = item.sourcePlatform === '小红书' || item.sourcePlatform === '抖音' ? item.sourcePlatform : '浏览器'
      wx.showToast({ title: '已复制，在' + platform + '粘贴打开', icon: 'none' })
    } })
  },
  openSource() {
    if (this.openingSource) return
    this.openingSource = true
    source.previewSource(this.data.item).catch(() => {
      if (!this.unloaded) wx.showToast({ title: '二维码打开失败，可复制链接', icon: 'none' })
    }).finally(() => { this.openingSource = false })
  },
  favorite() {
    try { const ids = store.toggleFavorite(this.data.item.id); this.setData({ saved: ids.includes(this.data.item.id) }) }
    catch { wx.showToast({ title: '存储失败', icon: 'none' }) }
  },
  preview() {
    const item = this.data.item
    if (item.image) wx.previewImage({ urls: [item.image] })
  },
  onUnload() { this.unloaded = true },
  onShareAppMessage() { return { title: this.data.item.title, path: '/pages/detail/detail?id=' + encodeURIComponent(this.data.item.id) } }
})
