'use strict'
const $ = selector => document.querySelector(selector)
const canvas = $('#lcd')
const ctx = canvas.getContext('2d', {alpha:false})
const image = ctx.createImageData(396, 224)
const games = {
  castrack: ['CasTrack', 'CasTrack.g3a', 'Enter starts the race. Hold ↑ to accelerate. Steer with ← and →.'],
  polycas: ['Polycas', 'Polycas.g3a', 'Move with the arrows. Enter places a piece, Shift changes the brace and F6 tests the bridge.'],
  rencas: ['Ren’cas', 'Rencas.g3a', 'Enter advances the story. Esc opens the menu. F1 saves and F2 loads.']
}
const packs = {'RNCIMG.DAT':['RNG2','RNG3'], 'RNCFRM.DAT':['RNF1'], 'RNCTIM.DAT':['RNL1']}
const selected = new URLSearchParams(location.search).get('game')
const local = globalThis.bundledGames
const bridge = $('#winter')
const dark = matchMedia('(prefers-color-scheme: dark)')
const still = matchMedia('(prefers-reduced-motion: reduce)')
const scene = createScene(bridge, dark, false)
let animation
function draw() {
  clearTimeout(animation)
  if (bridge.hidden || document.hidden) return
  scene.draw(still.matches ? 0 : Date.now()/1000)
  if (!still.matches) animation = setTimeout(draw, 1000/24)
}
dark.onchange = () => { scene.repaint(); draw() }
still.onchange = draw
draw()

let worker, workerUrl, current, running = false, paused = false, generation = 0, wantData = false
let pendingFiles = []
let selection = 0
function stageFiles(files) {
  pendingFiles = files
  $('#files').textContent = files.map(([name]) => name).join(' · ')
  $('#selection').hidden = !files.length
}
function showControls() {
  stageFiles([])
  $('#extras').hidden = true
  $('#controls').hidden = false
}
// Track each physical input separately. A thumb, W and ArrowUp can all
// hold UP at once, and the last one released ends the press.
const sources = new Map()
const held = new Set()
const buttons = new Map()
function setKeys(source, keys = []) {
  const before = sources.get(source) || []
  if (before.length === keys.length && before.every((k, i) => k === keys[i])) return
  if (keys.length) sources.set(source, keys)
  else sources.delete(source)
  for (const name of new Set([...before, ...keys])) {
    const down = [...sources.values()].some(group => group.includes(name))
    if (held.has(name) === down) continue
    if (down) held.add(name)
    else held.delete(name)
    for (const button of buttons.get(name)) button.classList.toggle('hit', down)
    if (running && !paused) worker.postMessage({i:keyNames.indexOf(name), on:down})
  }
}
const shifts = new Set()
function clearKeys() {
  shifts.clear()
  for (const source of sources.keys()) setKeys(source)
  if (running) worker.postMessage({clear:true})
}
function tap(name) {
  const source = Symbol()
  setKeys(source, [name])
  setTimeout(() => setKeys(source), 90)
}

const labels = {
  XOT:'X,θ,T', SQUARE:'x²', POWER:'xʸ', FD:'F↔D', FRAC:'a/b', LPAR:'(', RPAR:')',
  COMMA:',', ARROW:'→', UP:'↑', DOWN:'↓', LEFT:'←', RIGHT:'→', MULT:'×', DIV:'÷',
  MINUS:'−', PLUS:'+', NEG:'(−)', DP:'.', EXP:'×10ˣ', LOG:'log', LN:'ln', SIN:'sin', COS:'cos', TAN:'tan'
}
const shortcuts = {SHIFT:'Z', ALPHA:'X', VARS:'C', EXIT:'Esc', EXE:'Enter'}
const directions = {UP:'W', LEFT:'A', DOWN:'S', RIGHT:'D'}
function makeKey(parent, name) {
  const b = document.createElement('button')
  b.dataset.k = name
  if (directions[name]) b.className = 'direction'
  b.textContent = labels[name] || name
  b.setAttribute('aria-label', name)
  if (!buttons.has(name)) buttons.set(name, [])
  buttons.get(name).push(b)
  parent.append(b)
  if (parent.id === 'actions') {
    const legend = document.createElement('small')
    legend.textContent = shortcuts[name]
    b.append(legend)
  }
  if (parent.id !== 'dpad') {
    b.onpointerdown = e => {
      if (e.button !== 0) return
      e.preventDefault()
      b.setPointerCapture(e.pointerId)
      setKeys(e.pointerId, [name])
    }
    b.onpointerup = b.onlostpointercapture = b.onpointercancel = e => setKeys(e.pointerId)
  }
  b.onclick = e => { if (e.detail === 0) tap(name) }
}
for (const name of ['F1','F2','F3','F4','F5','F6']) makeKey($('#functions'), name)
for (const name of Object.keys(shortcuts)) makeKey($('#actions'), name)
const dpad = $('#dpad')
for (const name of Object.keys(directions)) makeKey(dpad, name)
for (const keys of [
  'SHIFT OPTN VARS MENU UP EXIT', 'ALPHA SQUARE POWER LEFT DOWN RIGHT',
  'XOT LOG LN SIN COS TAN', 'FRAC FD LPAR RPAR COMMA ARROW',
  '7 8 9 DEL AC', '4 5 6 MULT DIV', '1 2 3 PLUS MINUS', '0 DP EXP NEG EXE'
]) {
  const row = document.createElement('div')
  row.className = 'row'
  $('#all-keys').append(row)
  for (const name of keys.split(' ')) makeKey(row, name)
}

// The centre rests in neutral. Sliding through a corner presses both axes.
function steer(e) {
  const box = dpad.getBoundingClientRect()
  const x = (e.clientX - box.left) / box.width - .5
  const y = (e.clientY - box.top) / box.height - .5
  const keys = []
  if (Math.max(Math.abs(x), Math.abs(y)) < .75) {
    if (Math.abs(x) > Math.max(.11, Math.abs(y) * .55)) keys.push(x < 0 ? 'LEFT' : 'RIGHT')
    if (Math.abs(y) > Math.max(.11, Math.abs(x) * .55)) keys.push(y < 0 ? 'UP' : 'DOWN')
  }
  setKeys(e.pointerId, keys)
}
dpad.onpointerdown = e => {
  if (e.button !== 0) return
  e.preventDefault()
  dpad.setPointerCapture(e.pointerId)
  steer(e)
}
dpad.onpointermove = e => { if (dpad.hasPointerCapture(e.pointerId)) steer(e) }
dpad.onpointerup = dpad.onlostpointercapture = dpad.onpointercancel = e => setKeys(e.pointerId)

const wasd = $('#wasd')
const shiftF = $('#shift-f')
const gameKeys = $('#game-keys')
const allKeys = $('#all-keys')
function preference(key) {
  try { return localStorage.getItem('cas.' + key) === '1' } catch { return false }
}
function remember(key, on) {
  try { localStorage.setItem('cas.' + key, on ? '1' : '0') } catch {}
}
function layout(full) {
  clearKeys()
  const [active, inactive] = full ? [allKeys, gameKeys] : [gameKeys, allKeys]
  inactive.remove()
  $('#functions').after(active)
  $('#gamepad').setAttribute('aria-pressed', String(!full))
  $('#keypad').setAttribute('aria-pressed', String(full))
}
layout(preference('keypad'))
for (const button of [$('#gamepad'), $('#keypad')]) {
  button.onclick = () => {
    const full = button.id === 'keypad'
    layout(full)
    remember('keypad', full)
  }
}
function showMappings() {
  $('#wasd-note').hidden = !wasd.checked
  $('#fn-note').hidden = !shiftF.checked
  $('#shift-note').textContent = shiftF.checked ? 'Tap Shift or hold Z' : 'Shift or Z'
  for (const [name, letter] of Object.entries(directions)) {
    dpad.querySelector('[data-k="' + name + '"]').textContent = wasd.checked ? letter : labels[name]
  }
  for (const button of $('#functions').children) {
    button.textContent = button.dataset.k
    if (shiftF.checked) {
      const legend = document.createElement('small')
      legend.textContent = '⇧' + button.dataset.k[1]
      button.append(legend)
    }
  }
  if (current) showHint()
}
function showHint() {
  $('#hint').textContent = current.id === 'castrack' && wasd.checked
    ? 'Enter starts the race. Hold W to accelerate. Steer with A and D.'
    : current.hint
}
for (const option of [wasd, shiftF]) {
  option.checked = preference(option.id)
  option.onchange = () => {
    clearKeys()
    remember(option.id, option.checked)
    showMappings()
  }
}
showMappings()

const mapping = {
  ArrowUp:'UP', ArrowRight:'RIGHT', ArrowLeft:'LEFT', ArrowDown:'DOWN', Enter:'EXE',
  Escape:'EXIT', Home:'MENU', End:'AC', Backspace:'DEL', Delete:'DEL', Shift:'SHIFT',
  Control:'ALPHA', '.':'DP', ',':'COMMA', '(':'LPAR', ')':'RPAR', '+':'PLUS',
  '-':'MINUS', '*':'MULT', '/':'DIV', '^':'POWER', z:'SHIFT', x:'ALPHA', c:'VARS'
}
const movement = {w:'UP', a:'LEFT', s:'DOWN', d:'RIGHT'}
const guide = $('#guide')
// Mouse clicks shouldn't redirect the next EXE to a toolbar button.
// Leave keyboard focus alone for Tab + Enter and assistive technology.
document.addEventListener('click', e => {
  const button = e.target.closest('button')
  if (e.detail && button && button === document.activeElement) button.blur()
}, true)
window.addEventListener('keydown', e => {
  if (guide.open || e.isComposing || e.defaultPrevented) return
  const code = e.code || e.key
  if (e.key !== 'Shift') shifts.clear()
  if (e.metaKey || e.altKey || e.ctrlKey && e.key !== 'Control') return
  if (e.key === 'Enter' && e.target.matches?.('a,button:focus-visible')) return

  // Wait for keyup before sending a solo Shift. A chord must never send
  // calculator SHIFT, even if the user holds the modifier for a long time.
  if (shiftF.checked && e.key === 'Shift') {
    if (!e.repeat) shifts.add(code)
    return
  }
  const digit = shiftF.checked && e.shiftKey && /^(Digit|Numpad)[1-6]$/.test(code)
  const key = e.key.length === 1 ? e.key.toLowerCase() : e.key
  const name = digit ? 'F' + code.at(-1) : (wasd.checked && movement[key]) || mapping[key] || key
  if (!buttons.has(name) || paused) return
  if (running) e.preventDefault()
  if (!e.repeat) setKeys(code, [name])
})
window.addEventListener('keyup', e => {
  const code = e.code || e.key
  if (shifts.delete(code)) tap('SHIFT')
  setKeys(code)
})
window.addEventListener('blur', clearKeys)
let resumeAfterGuide = false
$('#help').onclick = () => {
  resumeAfterGuide = running && !paused
  if (resumeAfterGuide) pause(true)
  guide.showModal()
}
guide.onclose = () => {
  if (resumeAfterGuide) pause(false)
}

function status(text) { $('#stat').textContent = text }
function warning(text) { $('#warning').textContent = text }
function title(name) {
  $('#title').textContent = name
  document.title = name + ' · Cas'
}
function selectGame(id) {
  for (const link of document.querySelectorAll('footer nav a')) {
    if (link.search === '?game=' + id) link.setAttribute('aria-current','page')
    else link.removeAttribute('aria-current')
  }
}
function pauseLabel() {
  $('#pause span').textContent = paused ? 'Resume' : 'Pause'
  $('#pause path').setAttribute('d', paused ? 'M8 6l10 6-10 6z' : 'M8 5v14m8-14v14')
}
function pause(value) {
  if (!running) return
  clearKeys()
  paused = value
  pauseLabel()
  $('#overlay').hidden = !paused
  $('#overlay').textContent = 'Paused'
  worker.postMessage({paused})
}
document.addEventListener('visibilitychange', () => {
  draw()
  if (document.hidden) clearKeys()
  worker?.postMessage({paused: paused || document.hidden})
})
window.addEventListener('pageshow', () => worker?.postMessage({paused:paused || document.hidden}))

// Use the calculator's files as the save format. A transaction covers all
// writes from one CPU slice, including picking a new slot and retiring the old one.
let database
const sessions = new Map()
function openDatabase() {
  if (!database) database = new Promise((resolve, reject) => {
    const req = indexedDB.open('cas-g3a', 1)
    req.onupgradeneeded = () => req.result.createObjectStore('games')
    req.onsuccess = () => resolve(req.result)
    req.onerror = req.onblocked = () => reject(Error('Storage unavailable'))
  })
  return database
}
async function storage(id) {
  if (sessions.has(id)) return sessions.get(id)
  const state = {files:new Map(), db:null, revision:0}
  try {
    const db = await openDatabase()
    const files = await new Promise((resolve,reject) => {
      const req = db.transaction('games').objectStore('games').get(id)
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
    state.files = files || new Map()
    state.db = db
  } catch { state.db = null }
  sessions.set(id,state)
  return state
}
function persist(id, state, delta) {
  for (const [path, data] of delta) state.files.set(path, data)
  if (!state.db) return
  const revision = ++state.revision
  status('Saving…')
  function failed() {
    state.db = null
    if (current?.id === id) status('Storage unavailable · session only')
  }
  try {
    const tx = state.db.transaction('games','readwrite')
    tx.onabort = failed
    tx.oncomplete = () => {
      if (current?.id === id && revision === state.revision) status('Saved in this browser')
    }
    tx.objectStore('games').put(state.files, id)
  } catch { failed() }
}

function releaseWorkerUrl() {
  if (workerUrl) URL.revokeObjectURL(workerUrl)
  workerUrl = null
}
function disposeWorker() {
  worker?.terminate()
  worker = null
  releaseWorkerUrl()
}
function stop(message) {
  clearKeys()
  disposeWorker()
  running = false
  $('#pause').disabled = true
  $('#speed').textContent = ''
  $('#overlay').hidden = false
  $('#overlay').textContent = message
  if (message === 'Add-in closed') $('#reset').focus({preventScroll:true})
}
// Match emuCasioCalc's RGB565 expansion exactly, including the low bits.
function render(raw) {
  const rencas = current.id === 'rencas' || /^Rencas(Full)?$/i.test(current.name)
  for (let i=0, j=0; i<raw.length; i++) {
    const v = raw[i]
    const r = v >> 11, g = v >> 5 & 63, b = v & 31
    image.data[j++] = rencas ? (r << 3 | r >> 2) : r*255/31
    image.data[j++] = rencas ? (g << 2 | g >> 4) : g*255/63
    image.data[j++] = rencas ? (b << 3 | b >> 2) : b*255/31
    image.data[j++] = 255
  }
  ctx.putImageData(image,0,0)
}
async function request(path) {
  const response = await fetch(path)
  if (!response.ok) throw Error('Could not load ' + path + '. Reload to try again.')
  return response
}
function validate(bytes) {
  if (bytes.length <= 28672 || bytes.length > 32*1024**2 ||
      ![...'USBPower'].every((c,i) => (255^bytes[i]) === c.charCodeAt(0)) || ![0xd3, 0x2c].includes(bytes[8]))
    throw Error('Choose a valid fx-CG50 .g3a file.')
}
function decode(s) { return Uint8Array.from(atob(s), c => c.charCodeAt(0)) }
async function launch(item) {
  const token = ++generation
  ++selection
  showControls()
  clearKeys()
  disposeWorker()
  current = item
  running = paused = wantData = false
  $('#screen').classList.remove('running')
  pauseLabel()
  $('#reset').disabled = $('#pause').disabled = true
  $('#convert').hidden = $('#drop').hidden = $('#overlay').hidden = true
  bridge.hidden = false
  draw()
  selectGame(item.id)
  title(item.name)
  warning(item.legacy ? 'Older image pack. Run the latest converter for the original menus, font and snow.' : '')
  if (item.legacy) $('#convert').hidden = false
  status('Loading…')
  $('#speed').textContent = ''
  showHint()
  try {
    const [state, source, bytes] = await Promise.all([
      storage(item.id),
      globalThis.bundledWorker || request('worker.js?v=pad1').then(r => r.text()),
      item.image || (local ? decode(local[item.file]) : request(item.file + (item.id === 'rencas' ? '?v=rnu1' : '')).then(r => r.arrayBuffer()).then(b => new Uint8Array(b)))
    ])
    if (token !== generation) return
    validate(bytes)
    item.image = bytes
    const [lib, payload] = WebAssembly.promising ? modern : classic
    workerUrl = URL.createObjectURL(new Blob([lib,'\n',source], {type:'text/javascript'}))
    // WebKit may still need the URL after the Worker constructor returns.
    const instance = worker = new Worker(workerUrl)
    $('#reset').disabled = false
    const fail = reason => {
      stop('Couldn’t run this add-in')
      status('Stopped')
      warning(reason)
    }
    instance.onerror = e => { if (worker === instance) fail(e.message || 'Check WebAssembly support in this browser.') }
    instance.onmessage = ({data:d}) => {
      if (worker !== instance) return
      if (d.delta) persist(item.id,state,d.delta)
      if (d.error) return fail(d.error)
      if (d.exited) return stop('Add-in closed')
      if (d.ready) {
        releaseWorkerUrl()
        clearKeys()
        running = true
        if (document.hidden) instance.postMessage({paused:true})
        $('#pause').disabled = false
        $('#screen').classList.add('running')
        status(state.db ? (state.files.size ? 'Saves loaded' : 'Saves in this browser') : 'Storage unavailable · session only')
      }
      if (d.speed) $('#speed').textContent = d.speed+'× speed'
      if (d.raw && !paused) {
        bridge.hidden = true
        render(d.raw)
      }
    }
    instance.postMessage({boot:true, image:bytes, extra:item.extra || [], saves:state.files, payload})
  } catch (e) {
    if (token !== generation) return
    disposeWorker()
    status('Couldn’t start')
    warning(e.message)
    $('#reset').disabled = false
  }
}

function play(id, extra, legacy = false) {
  const [name,file,hint] = games[id]
  if (id === 'rencas' && !extra) {
    showControls()
    wantData = true
    selectGame(id)
    title(name)
    $('#convert').hidden = false
    $('#drop span').textContent = 'Choose .DAT files'
    status('Your copy of Z.A.T.O.')
    $('#hint').textContent = 'Select RNCIMG.DAT, RNCFRM.DAT and RNCTIM.DAT together. They stay on your device.'
    return
  }
  return launch({id,name,file,hint,extra,legacy})
}
async function load(files, mode = 'app') {
  if (!files.length) return
  const token = ++selection
  warning('')
  try {
    const apps = files.filter(f => /\.g3a$/i.test(f.name))
    if (mode === 'extra' && apps.length) throw Error('Add just the data files here, then choose Run .g3a.')
    if (wantData && !apps.length) {
      const extra = []
      let legacy = false
      for (const [name, magic] of Object.entries(packs)) {
        const f = files.find(f => f.name.toUpperCase() === name)
        if (!f) throw Error('Missing ' + name + '. Select all three .DAT files together.')
        if (!magic.includes(await f.slice(0,4).text())) throw Error('Check ' + name + ' and try again.')
        if (name === 'RNCIMG.DAT') legacy = await f.slice(-24,-20).text() !== 'RNU1'
        extra.push([name,f])
      }
      if (token === selection) await play('rencas',extra,legacy)
      return
    }
    if (apps.length > 1 || (!apps.length && (mode === 'app' || $('#extras').hidden)))
      throw Error('Choose one .g3a and any data files it needs together.')
    const app = apps[0]
    const extra = pendingFiles.concat(files.filter(f => f !== app).map(f => [f.name, f]))
    if (extra.some(([n]) => !n || n === '.' || n === '..' || /[\\/]/.test(n)) ||
        new Set(extra.map(([n]) => n.toUpperCase())).size !== extra.length)
      throw Error('Choose files with unique names.')
    if (!app) return stageFiles(extra)
    if (app.size > 32*1024**2) throw Error('This add-in is too large for the fx-CG50.')
    const bytes = new Uint8Array(await app.arrayBuffer())
    validate(bytes)
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))
    const id = 'local-' + Array.from(hash,b => b.toString(16).padStart(2,'0')).join('')
    if (token !== selection) return
    const url = new URL(location.href)
    if (url.searchParams.has('game')) {
      url.searchParams.delete('game')
      history.replaceState(history.state, '', url)
    }
    await launch({id, image:bytes, extra, name:app.name.replace(/\.g3a$/i,'').slice(0,32) || 'Local add-in',
      hint:'Enter = EXE · Esc = EXIT · Home = MENU. Use the on-screen keys or your keyboard.'})
  } catch (e) { if (token === selection) warning(e.message) }
}
function choose(data) {
  $('#picker').accept = data ? '.dat,.DAT' : ''
  $('#picker').click()
}
$('#open').onclick = () => choose(false)
$('#drop').onclick = () => choose(wantData)
$('#add').onclick = () => $('#data-picker').click()
for (const picker of [$('#picker'), $('#data-picker')]) {
  picker.onchange = () => {
    load([...picker.files], picker.id === 'data-picker' ? 'extra' : 'app')
    picker.value = ''
  }
}
$('#clear').onclick = () => {
  ++selection
  stageFiles([])
  warning('')
  $('#add').focus()
}
const monitor = $('#monitor')
window.ondragover = e => {
  e.preventDefault()
  if (e.dataTransfer.types.includes('Files')) monitor.classList.add('dragging')
}
window.ondragleave = e => {
  if (!e.relatedTarget) monitor.classList.remove('dragging')
}
window.ondrop = e => {
  e.preventDefault()
  monitor.classList.remove('dragging')
  load([...e.dataTransfer.files], 'drop')
}
$('#pause').onclick = () => pause(!paused)
$('#reset').onclick = () => launch(current)
$('#demo').onclick = () => launch({name:'Demo',id:'demo',image:decode(demoData),hint:'Press Esc or EXIT to close the test add-in.'})
if (Object.hasOwn(games,selected)) play(selected)
