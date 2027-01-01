// A process of its own that turns text into numbers, so that what means the same lies close together. It runs the model in the folder it is given, on
// this Mac and without the net, and is closed again when nobody asks (meaning.js). One text after the other, at a low priority: the bees go first
'use strict'
const fs = require('fs'), path = require('path'), os = require('os')
const port = process.parentPort || { on: (k, f) => process.on(k, data => f({ data })), postMessage: x => process.send(x) }
const dir = process.argv[process.argv.length - 1]
try { os.setPriority(7) } catch {}

async function load() {
  const ort = require('onnxruntime-web'), { Tokenizer } = require('@huggingface/tokenizers'), json = f => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))
  ort.env.wasm.numThreads = Math.max(1, Math.min(4, Math.floor(os.cpus().length / 2))); ort.env.logLevel = 'error'
  const tk = new Tokenizer(json('tokenizer.json'), json('tokenizer_config.json')), s = await ort.InferenceSession.create(fs.readFileSync(path.join(dir, 'model.onnx')), { executionProviders: ['wasm'], graphOptimizationLevel: 'all' })
  return async text => {
    const ids = tk.encode(text).ids.slice(0, 512), n = ids.length, t = f => new ort.Tensor('int64', BigInt64Array.from(ids, f), [1, n])
    const { last_hidden_state: out } = await s.run({ input_ids: t(x => BigInt(x)), attention_mask: t(() => 1n) }), d = out.dims[2], v = new Float32Array(d)
    for (let i = 0; i < n; i++) for (let k = 0; k < d; k++) v[k] += out.data[i * d + k]
    const len = Math.hypot(...v) || 1
    return v.map(x => x / len)
  }
}
let ready = null, last = Promise.resolve()
port.on('message', ({ data: { id, texts } }) => {
  last = last.then(async () => {
    try { const run = await (ready = ready || load()), vecs = []; for (const t of texts) vecs.push(await run(t)); port.postMessage({ id, vecs }) } catch (e) { port.postMessage({ id, err: String((e && e.message) || e).slice(0, 300) }) }
  })
})
