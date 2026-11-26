const builtin = require('./prompts')
const catalog = require('./catalog')
function readArray(key) {
  try { const value = wx.getStorageSync(key); return Array.isArray(value) ? value : [] }
  catch { return [] }
}
function getPrompts() {
  return [...readArray('kapian-custom').filter(catalog.validPrompt), ...builtin]
    .map(item => { const image = item.nativeImage || item.image; return { ...item, image: /^(assets|imagepacks)\//.test(image) ? '/' + image : image } })
}
function getFavorites() { return readArray('kapian-favorites').filter(id => typeof id === 'string') }
function toggleFavorite(id) {
  if (!getPrompts().some(item => item.id === id)) return getFavorites()
  const values = getFavorites()
  const next = values.includes(id) ? values.filter(value => value !== id) : [...values, id]
  wx.setStorageSync('kapian-favorites', next)
  return next
}
module.exports = { getPrompts, getFavorites, toggleFavorite }
