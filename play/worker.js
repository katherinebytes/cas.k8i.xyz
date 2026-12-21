const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))
let paused = false
let ready = false
const down = new Set()
const hold = new Map()
self.presses = []

onmessage = ({ data }) => {
  if (data.boot) {
    start(data).catch(error => postMessage({error: String(error)}))
    return
  }
  if ('paused' in data) {
    paused = data.paused
    return
  }
  if (!ready) return
  if (data.clear) {
    down.clear()
    self.presses.length = 0
    // Release the emulated buttons on the next tick, even during the
    // minimum hold interval for short taps.
    for (const i of hold.keys()) hold.set(i, 0)
    return
  }
  if (data.on) {
    down.add(data.i)
    hold.set(data.i, 8)
    self.presses.push(data.i)
  } else down.delete(data.i)
}

// Keep the calculator's two writable volumes separate from the add-in.
// Only send changes. In particular, reading a .DAT must never save a copy.
function watchStorage(fs) {
  function scan(dir = '/storage', files = new Map()) {
    for (const name of fs.readdir(dir)) {
      if (name === '.' || name === '..') continue
      const path = dir + '/' + name
      const node = fs.lookupPath(path).node
      if (fs.isDir(node.mode)) scan(path, files)
      else if (fs.isFile(node.mode)) files.set(path, node)
    }
    return files
  }
  let known = scan()
  const changed = new Set()
  let queued = false
  function flush() {
    queued = false
    const files = scan()
    const delta = []
    for (const [path, node] of files) {
      if (known.get(path) !== node || changed.has(node)) delta.push([path, fs.readFile(path)])
    }
    for (const path of known.keys()) if (!files.has(path)) delta.push([path, null])
    known = files
    changed.clear()
    if (delta.length) postMessage({delta})
  }
  // Also catch writes just before a blocking GetKey, while tick is suspended.
  for (const name of ['write', 'doTruncate', 'unlink', 'rename', 'mknod', 'rmdir']) {
    const original = fs[name]
    fs[name] = function (...args) {
      const result = original.apply(fs, args)
      if (name === 'write') changed.add(args[0].node)
      if (name === 'doTruncate') changed.add(args[1])
      if (!queued) {
        queued = true
        queueMicrotask(flush)
      }
      return result
    }
  }
}

async function start({payload, image, extra, saves}) {
  const bytes = Uint8Array.from(atob(payload), c => c.charCodeAt(0))
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
  const compiled = await WebAssembly.compile(await new Response(stream).arrayBuffer())
  const engine = await Core({
    instantiateWasm: (imports, cb) => cb(new WebAssembly.Instance(compiled, imports), compiled)
  })
  const fs = engine.FS
  fs.writeFile('/app.g3a', image)
  fs.mkdirTree('/storage/fls0')
  for (const [name, file] of extra) fs.writeFile('/storage/fls0/' + name, new Uint8Array(await file.arrayBuffer()))
  for (const [path, data] of saves) {
    if (!path.startsWith('/storage/') || path.split('/').includes('..')) continue
    fs.mkdirTree(path.slice(0, path.lastIndexOf('/')))
    if (data) fs.writeFile(path, data)
    else if (fs.analyzePath(path).exists) fs.unlink(path)
  }
  watchStorage(fs)
  const ch = new MessageChannel()
  const yieldTurn = () => new Promise(resolve => {
    ch.port1.onmessage = () => resolve()
    ch.port2.postMessage(0)
  })
  if (!engine._start()) throw Error('Could not load this add-in.')
  ready = true
  postMessage({ready: true})
  let last = performance.now(), elapsed = 0, deadline = last
  while (true) {
    if (paused) {
      await sleep(50)
      deadline = last = performance.now()
      elapsed = 0
      continue
    }
    for (const [i,n] of hold) {
      engine._button(i, down.has(i) || n > 0 ? 1 : 0)
      if (n > 0) hold.set(i, n-1)
      else if (!down.has(i)) hold.delete(i)
    }
    const state = await engine.ccall('tick', 'number', [], [], {async:true})
    self.presses.length = 0
    if (state === 1) return postMessage({exited: true})
    if (state) throw Error(engine.UTF8ToString(engine._fault()) || 'CPU stopped')
    elapsed += 6
    const t = performance.now()
    if (t-last > 1000) {
      postMessage({speed: (elapsed / (t-last)).toFixed(2)})
      elapsed = 0
      last = t
    }
    deadline = Math.max(deadline + 6, t - 30)
    if (deadline - t >= 2) await sleep(deadline - t)
    else await yieldTurn()
  }
}
