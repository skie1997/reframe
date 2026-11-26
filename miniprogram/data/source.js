const catalog = require('./catalog')
const qrcode = require('./vendor/qrcode')

function previewSource(item) {
  if (!item || !catalog.validSourceURL(item.sourceUrl)) return Promise.reject(new Error('Missing source'))
  const qr = qrcode(0, 'M')
  qr.addData(item.sourceUrl, 'Byte')
  qr.make()
  const data = qr.createDataURL(8, 32).split(',')[1]
  const filePath = wx.env.USER_DATA_PATH + '/reframe-source.gif'
  return new Promise((resolve, reject) => {
    wx.getFileSystemManager().writeFile({
      filePath, data, encoding: 'base64',
      success() { wx.previewImage({ urls: [filePath], success: resolve, fail: reject }) },
      fail: reject
    })
  })
}
module.exports = { previewSource }
