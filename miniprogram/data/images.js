const packLoader = require('./image-packs.js')
const packs = packLoader.packs
const loaded = new Set()
const pending = new Map()
const queue = []
let active = 0

function packageFor(path) {
  const relative = path.replace(/^\//, '')
  return packs.find(pack => relative.startsWith(pack.root + '/'))
}
function readyPath(path) {
  const pack = packageFor(path)
  return !pack || loaded.has(pack.name) ? path : ''
}
function pump() {
  while (active < 2 && queue.length) {
    const { pack, resolve, reject } = queue.shift()
    active++
    Promise.resolve().then(() => packLoader.load(pack.name)).then(() => {
      loaded.add(pack.name)
      resolve()
    }).catch(error => {
      pending.delete(pack.name)
      reject(error)
    }).finally(() => { active--; pump() })
  }
}
function load(path) {
  const pack = packageFor(path)
  if (!pack || loaded.has(pack.name)) return Promise.resolve(path)
  if (!pending.has(pack.name)) {
    const request = new Promise((resolve, reject) => queue.push({ pack, resolve, reject }))
    pending.set(pack.name, request)
  }
  const request = pending.get(pack.name)
  pump()
  return request.then(() => path)
}
module.exports = { load, readyPath }
