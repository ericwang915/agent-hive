// hive-browser: the built-in browser from a shell, for a bee whose CLI has no tools of its own. Run by the app's own binary as node
'use strict'
const http = require('http'), fs = require('fs'), os = require('os'), path = require('path')
const { cliArgs } = require('./browsertools')
const [port, token] = String(process.env.HIVE_WEB || '').split(':')
const fail = m => { process.stderr.write(m + '\n'); process.exit(1) }
let call
try { call = cliArgs(process.argv.slice(2)) } catch (e) { const help = !process.argv[2] || process.argv[2] === 'help'; (help ? process.stdout : process.stderr).write(e.message + '\n'); process.exit(help ? 0 : 2) }
if (!port || !token) fail('hive-browser only works inside a bee of Agent Hive')
const data = JSON.stringify(call)
const req = http.request({ host: '127.0.0.1', port, path: '/web', method: 'POST', headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(data), 'x-hive-token': token } }, res => {
  let out = ''
  res.setEncoding('utf8'); res.on('data', d => (out += d))
  res.on('end', () => {
    let got = null
    try { got = JSON.parse(out) } catch {}
    if (!got) fail(res.statusCode === 403 ? 'This run is over: its browser is closed to it' : 'Agent Hive gave no valid answer')
    if (got.error) fail(got.error)
    let text = String(got.text || 'Done')
    if (got.image) { const f = path.join(os.tmpdir(), `hive-browser-${Date.now()}.jpg`); fs.writeFileSync(f, Buffer.from(got.image, 'base64')); text += `\nPicture: ${f}` }
    process.stdout.write(text + '\n')
  })
})
req.on('error', () => fail('Cannot reach Agent Hive. If you run in a sandbox without network access, the browser is out of reach: say so to the user'))
req.end(data)
