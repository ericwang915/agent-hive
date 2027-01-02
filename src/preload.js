const { contextBridge, ipcRenderer } = require('electron')

// Only for the app's own pages. This also runs in a preview, which shows a page a bee made
const pages = (process.argv.find(x => x.startsWith('--hive-pages=')) || '').slice(13).split(' ')
const plain = u => { try { return decodeURI(u) } catch { return u } }
if (pages.map(plain).includes(plain(location.href.split(/[?#]/)[0]))) contextBridge.exposeInMainWorld('hive', {
  look: ipcRenderer.sendSync('look'),          // the colour theme, known before the page is painted
  call: (ch, ...args) => ipcRenderer.invoke(ch, ...args),
  on: (ch, fn) => ipcRenderer.on(ch, (_e, d) => fn(d)),
})
