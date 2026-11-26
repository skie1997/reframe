const images = require('./images')

function invoke(name, options) {
  return new Promise((resolve, reject) => wx[name]({ ...options, success: resolve, fail: reject }))
}
async function copyWithReference(item) {
  if (!item?.prompt) throw new Error('Missing prompt')
  await invoke('setClipboardData', { data: item.prompt })
  try {
    const image = await images.load(item.image)
    const info = await invoke('getImageInfo', { src: image })
    await invoke('saveImageToPhotosAlbum', { filePath: info.path })
    return { copied: true, imageSaved: true }
  } catch (error) {
    return { copied: true, imageSaved: false, error }
  }
}
async function copy(item) {
  try {
    const result = await copyWithReference(item)
    if (result.imageSaved) wx.showToast({ title: '指令已复制，参考图已存相册', icon: 'none' })
    else wx.showModal({
      title: '指令已复制', content: '参考图未能保存到相册。你也可以打开图片后长按保存。',
      confirmText: '查看图片', cancelText: '关闭',
      success(res) {
        if (res.confirm) images.load(item.image).then(image => wx.previewImage({ urls: [image] }))
          .catch(() => wx.showToast({ title: '图片暂时无法加载，请稍后重试', icon: 'none' }))
      }
    })
    return result
  } catch (error) {
    wx.showToast({ title: '指令复制失败，请重试', icon: 'none' })
    return { copied: false, imageSaved: false, error }
  }
}
module.exports = { copyWithReference, copy }
