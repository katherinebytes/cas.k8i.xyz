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
const held = new Set()
function key(k, on) {
  const i = keyNames.indexOf(k)
  if (i < 0 || !worker || (on && (!running || paused)) || held.has(k) === on) return
  if (on) held.add(k)
  else held.delete(k)
  document.querySelector('[data-k="'+k+'"]').classList.toggle('hit', on)
  worker.postMessage({i, on})
}
function clearKeys() { for (const k of held) key(k, false) }
const labels={XOT:'X,θ,T',SQUARE:'x²',POWER:'xʸ',FD:'F↔D',FRAC:'a/b',LPAR:'(',RPAR:')',COMMA:',',ARROW:'→',UP:'↑',DOWN:'↓',LEFT:'←',RIGHT:'→',MULT:'×',DIV:'÷',MINUS:'−',PLUS:'+',NEG:'(−)',DP:'.',EXP:'×10ˣ',LOG:'log',LN:'ln',SIN:'sin',COS:'cos',TAN:'tan'};
for(let row of ['F1 F2 F3 F4 F5 F6','SHIFT OPTN VARS MENU LEFT UP','ALPHA SQUARE POWER EXIT DOWN RIGHT','XOT LOG LN SIN COS TAN','FRAC FD LPAR RPAR COMMA ARROW','7 8 9 DEL AC','4 5 6 MULT DIV','1 2 3 PLUS MINUS','0 DP EXP NEG EXE']){
 let r=document.createElement('div');r.className='row';$('#pad').append(r);
 for(let k of row.split(' ')){
   let b=document.createElement('button');r.append(b);b.dataset.k=k;b.textContent=labels[k]||k;b.title=k;
   if(['UP','DOWN','LEFT','RIGHT'].includes(k))b.className='dir';
   if(k==='EXE')b.className='solid';
   b.setAttribute('aria-label',k);
   if(['DEL','AC'].includes(k))b.className='warn';
   b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);key(k,true)};
   b.onlostpointercapture=b.onpointercancel=b.onpointerup=()=>key(k,false);
   b.onclick=e=>{if(e.detail===0){key(k,true);setTimeout(()=>key(k,false),135)}};
 }
}
const mapping={ArrowUp:'UP',ArrowRight:'RIGHT',ArrowLeft:'LEFT',ArrowDown:'DOWN',Enter:'EXE',Escape:'EXIT',Home:'MENU',End:'AC',Backspace:'DEL',Delete:'DEL',Shift:'SHIFT',Control:'ALPHA','.':'DP',',':'COMMA','(':'LPAR',')':'RPAR','+':'PLUS','-':'MINUS','*':'MULT','/':'DIV','^':'POWER'};
for(let type of ['keydown','keyup'])window.addEventListener(type,e=>{
 if(e.metaKey||e.altKey||e.ctrlKey&&e.key!=='Control')return;
 let k=mapping[e.key]||e.key;if(!keyNames.includes(k))return;
 if(e.key==='Enter'&&e.target.matches('a,summary,button:focus-visible'))return;
 e.preventDefault();if(!e.repeat)key(k,type==='keydown')
});
window.onblur=clearKeys;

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
function pause(value) {
  if (!running) return
  clearKeys()
  paused = value
  $('#pause').textContent = paused ? 'Resume' : 'Pause'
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
  clearKeys()
  disposeWorker()
  current = item
  running = paused = wantData = false
  $('#screen').classList.remove('running')
  $('#pause').textContent = 'Pause'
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
  $('#hint').textContent = item.hint
  try {
    const [state, source, bytes] = await Promise.all([
      storage(item.id),
      globalThis.bundledWorker || request('worker.js').then(r => r.text()),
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
    wantData = true
    selectGame(id)
    title(name)
    $('#convert').hidden = false
    $('#drop').textContent = 'Choose .DAT files'
    status('Your copy of Z.A.T.O.')
    $('#hint').textContent = 'Select RNCIMG.DAT, RNCFRM.DAT and RNCTIM.DAT together. They stay on your device.'
    return
  }
  return launch({id,name,file,hint,extra,legacy})
}
async function load(files) {
  if (!files.length) return
  const token = ++generation
  warning('')
  try {
    const apps = files.filter(f => /\.g3a$/i.test(f.name))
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
      if (token === generation) await play('rencas',extra,legacy)
      return
    }
    if (apps.length !== 1) throw Error('Choose one .g3a and any data files it needs together.')
    const app = apps[0]
    const extra = files.filter(f => f !== app).map(f => [f.name, f])
    if (extra.some(([n]) => !n || n === '.' || n === '..' || /[\\/]/.test(n)) ||
        new Set(extra.map(([n]) => n)).size !== extra.length)
      throw Error('Choose files with unique names.')
    if (app.size > 32*1024**2) throw Error('This add-in is too large for the fx-CG50.')
    const bytes = new Uint8Array(await app.arrayBuffer())
    validate(bytes)
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))
    const id = 'local-' + Array.from(hash,b => b.toString(16).padStart(2,'0')).join('')
    if (token === generation) await launch({id, image:bytes, extra, name:app.name.replace(/\.g3a$/i,'').slice(0,32),
      hint:'Enter = EXE · Esc = EXIT · Home = MENU. Use the on-screen keys or your keyboard.'})
  } catch (e) { warning(e.message) }
}
function choose(data) {
  $('#picker').accept = data ? '.dat,.DAT' : ''
  $('#picker').click()
}
$('#open').onclick = () => choose(false)
$('#drop').onclick = () => choose(wantData)
$('#picker').onchange = e => { load([...e.target.files]); e.target.value = '' }
window.ondragover = e => e.preventDefault()
window.ondrop = e => { e.preventDefault(); load([...e.dataTransfer.files]) }
$('#pause').onclick = () => pause(!paused)
$('#reset').onclick = () => launch(current)
$('#demo').onclick = () => launch({name:'Demo',id:'demo',image:decode(demoData),hint:'Press Esc or EXIT to close the test add-in.'})
if (Object.hasOwn(games,selected)) play(selected)
