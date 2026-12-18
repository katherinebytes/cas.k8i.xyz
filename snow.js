function mountPortfolio() {
// The build supplies just the connected scenes, keyed by their HTTPS origins.
function startPortfolio(home, scene, scenes) {
  const root = document.documentElement
  const dark = matchMedia('(prefers-color-scheme: dark)')
  const still = matchMedia('(prefers-reduced-motion: reduce)')
  const mobile = matchMedia('(max-width: 720px)')
  const canvas = document.querySelector('#winter-scene')
  const view = canvas.getContext('2d')
  const here = location.origin
  const current = scene(canvas, dark, true)
  let frame, last = -Infinity, arrival, departedTo, pending

  // A shared clock keeps the car and snow moving across document boundaries.
  function draw(now) {
    const time = still.matches ? 0 : (performance.timeOrigin + now) / 1000
    current.draw(time)
    if (!arrival) return
    const t = arrival.elapsed / arrival.ms
    if (t >= 1) {
      finish()
      return
    }
    if (!arrival.previous) return
    const { previous, buffer } = arrival
    previous.draw(time)
    const p = t * t * (3 - 2 * t)
    const { width, height } = canvas
    for (let y = 0; y < height; y += 4) {
      const edge = (y / 4 * 71) % 11 - 5
      const revealed = 4 * Math.floor((width / 4 + 12) * p - 6 + edge)
      const w = Math.min(width, width - revealed)
      const x = here === home ? 0 : width - w
      if (w > 0) view.drawImage(buffer, x, y, w, 4, x, y, w, 4)
    }
  }

  function tick(now) {
    // A slow first paint or a stalled tab must not consume the whole sweep.
    if (arrival) {
      arrival.elapsed += Math.min(40, Math.max(0, now - (arrival.last ?? now)))
      arrival.last = now
    }
    if (arrival || !current.fps || now - last >= 1000 / current.fps) {
      draw(now)
      last = now
    }
    frame = requestAnimationFrame(tick)
  }

  function finish() {
    arrival = null
    delete root.dataset.arrival
  }

  function resume() {
    cancelAnimationFrame(frame)
    if (document.hidden) return
    last = performance.now()
    draw(last)
    if (!still.matches) frame = requestAnimationFrame(tick)
  }

  function enter(origin) {
    finish()
    pending = null
    if (!still.matches && origin !== here && Object.hasOwn(scenes, origin)) {
      if (document.hidden) {
        pending = origin
        return
      }
      if (mobile.matches) {
        arrival = { origin, elapsed: 0, ms: 170 }
        root.dataset.arrival = 'soft'
      } else {
        const buffer = canvas.cloneNode(false)
        const previous = scenes[origin](buffer, dark, false)
        arrival = { origin, elapsed: 0, ms: 260, buffer, previous }
        root.dataset.arrival = 'pixel'
      }
    }
    resume()
  }

  // Restoring a page from the back/forward cache can send media events just
  // after pageshow. Repaint both sides without cancelling a fresh sweep.
  dark.addEventListener('change', () => {
    current.repaint()
    arrival?.previous?.repaint()
    resume()
  })
  mobile.addEventListener('change', () => {
    const mode = mobile.matches ? 'soft' : 'pixel'
    if (arrival && root.dataset.arrival !== mode) enter(arrival.origin)
  })
  still.addEventListener('change', () => {
    if (still.matches) {
      pending = null
      finish()
    }
    resume()
  })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && arrival) {
      pending = arrival.origin
      finish()
    }
    if (!document.hidden && pending) enter(pending)
    else resume()
  })
  window.addEventListener('pagehide', () => { pending = null; cancelAnimationFrame(frame); finish() })
  window.addEventListener('pageshow', event => {
    if (event.persisted) enter(departedTo || source)
  })

  const navigation = performance.getEntriesByType('navigation')[0]
  // Keep the handoff within this navigation, even with referrers disabled.
  // Only accept a known scene. Strip the fragment without adding a history entry.
  const marker = '#k8i-from='
  const from = Object.keys(scenes).find(origin => location.hash === marker + new URL(origin).hostname)
  if (from) {
    try {
      history.replaceState({ ...history.state, portfolioFrom: from }, '', location.pathname + location.search)
    } catch { /* History may be unavailable in a sandboxed preview. */ }
  }
  const referrer = document.referrer && new URL(document.referrer).origin
  const source = navigation?.type === 'back_forward'
    ? history.state?.portfolioTo || history.state?.portfolioFrom || from || referrer
    : from || referrer
  enter(navigation?.type === 'reload' ? null : source)

  function destination(anchor) {
    return anchor && !anchor.hasAttribute('download') && !anchor.target &&
      anchor.origin !== here && Object.hasOwn(scenes, anchor.origin) &&
      anchor.href === anchor.origin + '/' ? anchor.origin : null
  }

  // Never delay navigation or override browser link handling.
  document.addEventListener('click', event => {
    if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    const anchor = event.target.closest('a[href]')
    departedTo = destination(anchor)
    if (departedTo) {
      const href = anchor.getAttribute('href')
      anchor.hash = marker + location.hostname
      setTimeout(() => anchor.setAttribute('href', href), 0)
    }
    if (departedTo || history.state?.portfolioTo) {
      try {
        history.replaceState({ ...history.state, portfolioTo: departedTo }, '')
      } catch { /* History may be unavailable in a sandboxed preview. */ }
    }
  })

  function warmLinks() {
    const links = [...document.links].filter(destination)
    const warmed = new Set(), prefetched = new Set()
    let lastX, lastY, hoverTimer
    function hint(origin, rel) {
      const network = navigator.connection
      if (!origin || document.hidden || !navigator.onLine || network?.saveData ||
          /(^|-)2g$/.test(network?.effectiveType)) return
      const sent = rel === 'preconnect' ? warmed : prefetched
      if (sent.has(origin)) return
      sent.add(origin)
      const link = document.createElement('link')
      link.rel = rel
      link.href = origin + '/'
      if (rel === 'prefetch') link.fetchPriority = 'low'
      document.head.append(link)
    }

    // Only the nearest approaching project gets a connection. Reading across a
    // row shouldn't fetch every site the cursor passes.
    document.addEventListener('pointermove', ({ clientX: x, clientY: y, pointerType }) => {
      if (pointerType !== 'mouse') return
      let nearest, limit = 96
      for (const link of links) {
        const rect = link.getBoundingClientRect()
        const distance = (px, py) => Math.hypot(
          Math.max(rect.left - px, 0, px - rect.right),
          Math.max(rect.top - py, 0, py - rect.bottom))
        const d = distance(x, y)
        if (d < limit && d < distance(lastX, lastY)) {
          nearest = link
          limit = d
        }
      }
      lastX = x
      lastY = y
      if (nearest) hint(nearest.origin, 'preconnect')
    }, { passive: true })

    for (const link of links) {
      const connect = () => hint(link.origin, 'preconnect')
      const intent = () => {
        connect()
        // The home document is normally already cached on the return trip.
        if (here !== home) return
        clearTimeout(hoverTimer)
        hoverTimer = setTimeout(() => hint(link.origin, 'prefetch'), 90)
      }
      link.addEventListener('pointerenter', event => { if (event.pointerType === 'mouse') intent() })
      link.addEventListener('pointerleave', () => clearTimeout(hoverTimer))
      link.addEventListener('focus', intent)
      link.addEventListener('blur', () => clearTimeout(hoverTimer))
      link.addEventListener('pointerdown', connect, { passive: true })
    }
    window.addEventListener('pagehide', () => clearTimeout(hoverTimer))
  }
  document.addEventListener('DOMContentLoaded', warmLinks, { once: true })
}

startPortfolio("https://k8i.xyz", function createScene(canvas, dark) {
  // The crossing. All coordinates are on the 264 × 144 pixel grid.
  const { width, height } = canvas;
  const view = canvas.getContext("2d");
  const coast = document.createElement("canvas");
  coast.width = width;
  coast.height = height;
  const ink = coast.getContext("2d");

  function seededRandom(seed) {
    return () => {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  }

  function rect(c, x, y, w = 1, h = 1) {
    ink.fillStyle = c;
    ink.fillRect(Math.round(x), Math.round(y), w, h);
  }

  // Fill horizontal spans so the silhouettes keep their stair-stepped edges.
  function shape(c, points) {
    const ys = points.map(p => p[1]);
    const bottom = Math.max(...ys);
    for (let y = Math.min(...ys); y < bottom; y++) {
      const hits = [];
      for (let i = 0; i < points.length; i++) {
        const [a, b] = points[i], [x, t] = points[(i + 1) % points.length];
        if ((b > y) !== (t > y)) hits.push(Math.round(a + (x-a) * (y-b) / (t-b)));
      }
      hits.sort((a,b) => a-b);
      for (let i = 0; i < hits.length; i += 2) rect(c, hits[i], y, hits[i+1]-hits[i]);
    }
  }

  function drawCoast() {
    const rand = seededRandom(171);
    const [night, sky, plum, rock, rose, blush, snow, light] = dark.matches
      ? ["#240e19","#3b1523","#602436","#894052","#b46168","#e89684","#ffcfaf","#fff0cd"]
      : ["#36111c","#4d1b2b","#742a3c","#994454","#c4696c","#ea9883","#ffd1b0","#fff1d3"];

    const needles = seededRandom(103);
    function pine(x, y, h, color, ice) {
      rect(color,x,y-h,1,h);
      for (let i = 2; i < h - 2;) {
        const depth = Math.min(h - i - 2, 3 + Math.floor(i / 14 + needles() * 2));
        for (let j = 0; j < depth; j++) {
          const reach = (i + j) * .23 * (.47 + .53 * j / depth);
          const left = Math.floor(reach + needles() * 1.6);
          const right = Math.floor(reach + needles() * 1.6);
          const row = y - h + i + j;
          rect(color, x - left, row, left + right + 1);
          if (j === 1 && left > 1) {
            rect(ice, x - left, row, Math.ceil(left * .65));
            if (left > 3) rect(ice, x - left - 1, row + 1, 2);
          }
        }
        i += depth;
      }
    }

    // Dither from the dark upper sky to the last light behind the pass.
    const bands = [sky,sky,plum,rock,rose,blush,snow];
    for (let y=0; y<98; y++) {
      const v = y / 17;
      for (let x=0; x<width; x++) {
        const threshold = .12 + ((x+y)%2)*.43 + rand()*.33;
        rect(bands[Math.floor(v) + (v%1 > threshold ? 1 : 0)],x,y);
      }
    }
    for (const [x,y,s] of [[11,52,26],[42,49,21],[78,59,51],[100,57,17],[141,64,55],[217,43,34],[235,40,34]]) {
      rect(rose,x,y,s);
      rect(rose,x+5,y-1,Math.floor(s*.46));
    }

    // Crescent and stars.
    for(let y=-9; y<=9; y++) for(let x=-9; x<=9; x++) {
      if(x*x+y*y<=83 && (x-4)**2+(y+3)**2>73) rect(light,52+x,20+y);
    }
    for (const [x,y] of [[21,16],[85,9],[123,25],[225,13],[247,29]]) {
      rect(blush,x-1,y,3); rect(blush,x,y-1,1,3); rect(light,x,y);
    }
    shape(rose,[[0,66],[26,60],[49,74],[73,62],[82,66],[108,50],[124,65],[130,64],[150,79],[185,67],[216,85],[264,61],[264,99],[0,99]]);
    shape(snow,[[55,78],[73,62],[82,66],[108,50],[96,63],[91,64],[84,73],[78,70],[72,67]]);
    shape(blush,[[108,50],[124,65],[130,64],[150,79],[131,71],[122,72],[115,62],[110,63]]);
    shape(rock,[[0,57],[13,61],[24,55],[45,71],[58,74],[78,85],[115,78],[137,88],[175,79],[220,87],[264,58],[264,99],[0,99]]);
    shape(blush,[[24,55],[45,71],[58,74],[78,85],[49,75],[43,76],[32,66],[29,67]]);
    shape(plum,[[0,78],[31,82],[55,91],[74,93],[90,97],[116,95],[147,87],[180,90],[264,65],[264,101],[0,101]]);
    for(let x=0;x<71;x+=2) pine(x,88+x*.12,4+Math.floor(rand()*10),plum,rock);

    // Narrow ripples get wider towards the near shore.
    rect(rock,0,98,width,46);
    for (let y=98; y<144; y++) {
      const depth=(y-98)/46;
      for (let i=0; i<55; i++) {
        const x=rand()*width;
        const highlight=Math.abs(x-107)<rand()*(28-depth*16);
        const c = highlight ? (rand()>.5 ? snow : blush) : rand()<depth ? plum : rose;
        rect(c,x,y,1+Math.floor(rand()*(4+depth*14)));
      }
    }
    shape(sky,[[0,84],[28,87],[46,95],[72,99],[81,104],[0,104]]);
    for(let x=0;x<50;x+=3) pine(x,98,Math.round(5+(50-x)*rand()*.42),sky,rock);

    // Stepped banks and the bridge pylons reflected in the lake.
    for (const x of [70,194]) {
      for (let y=105;y<144;y++) {
        rect(plum,x-4+Math.floor(rand()*5),y,Math.floor(rand()*9)+1);
      }
    }
    for (const side of [0,1]) {
      const edge = x => side ? 264-x : x;
      for (let i=0;i<47;i++) {
        const x=edge(i);
        const y=89+Math.floor(i*i/98);
        rect(sky,x,y,1,144-y);
        rect(night,x,y+8+Math.floor(rand()*8),1,144-y);
        rect(snow,x,y,1,3);
      }
      for (let i=0;i<4;i++) pine(edge(5+i*8),90+i,48-i*8,plum,blush);
    }
    // Twin suspension towers and individual hangers.
    for (let x=20;x<=244;x++) {
      const d=Math.abs(x-132);
      const y=Math.round(d<=62 ? 75-40*(d/62)**2 : 35+(d-62)*1.04);
      rect(night,x,y,1,3);
      rect(snow,x,y);
      if ((x-4)%6===0) rect(sky,x,y+2,1,86-y);
    }
    for (const x of [70,194]) {
      rect(night,x-6,100,13,6);
      rect(blush,x-6,100,13,1);
      rect(night,x-4,32,9,69);
      rect(rock,x-3,32,3,68);
      rect(rose,x-3,32,1,68);
      rect(sky,x-6,31,13,4);
      rect(snow,x-6,30,13);
      rect(night,x,25,1,6);
      rect(light,x-1,25,3,2);
      for (let y=41;y<80;y+=12) rect(plum,x-1,y,3,7);
    }
    rect(night,0,88,264,6);
    for(let x=0;x<264;x+=6) {
      rect(rock,x,89,4,3);
      rect(blush,x,89,2);
    }
    rect(snow,0,87,264);
    rect(sky,0,85,264);
    for(let x=0;x<264;x+=8) rect(sky,x,85,1,3);
    for (const side of [0,1]) {
      const edge=x => side ? 264-x : x;
      shape(night,[[edge(0),96],[edge(31),110],[edge(48),132],[edge(84),144],[edge(0),144]]);
      shape(snow,[[edge(0),93],[edge(31),107],[edge(50),130],[edge(84),144],[edge(46),134],[edge(26),111],[edge(0),101]]);
      for (let i=0;i<6;i++) pine(edge(3+i*10),127+i*4,65-i*9,night,blush);
    }
  }
  const random = seededRandom(44);
  const ripples = Array.from({length: 38}, () => ({
    x: 104 + (random() - .5) * 42,
    y: 98 + Math.floor(random() * 44),
    phase: random() * Math.PI * 2,
    speed: .8 + random() * 1.6
  }));
  const flakes = Array.from({ length: 95 }, () => ({
    x: random() * width,
    y: random() * height,
    speed: 2 + random() * 8,
    phase: random() * 6,
    opacity: .25 + random() * .68,
    size: random() < .13 ? 2 : 1
  }));

  function drawSnow(time) {
    view.drawImage(coast, 0, 0);
    const x = Math.floor((time * 24 + 128) % 304) - 20;
    function car(color, dx, y, w, h) {
      view.fillStyle = color;
      view.fillRect(x + dx, y, w, h);
    }
    car("#331321", 0, 81, 18, 5);
    car("#331321", 4, 78, 9, 3);
    car("#ff977c", 1, 82, 17, 2);
    car("#ffdbad", 5, 79, 3, 2);
    car("#ffdbad", 9, 79, 3, 2);
    car("#ff604f", 0, 82, 2, 2);
    car("#fff2df", 16, 82, 3, 2);
    for (const wheel of [3,12]) {
      car("#23111a", wheel, 84, 3, 3);
      car("#ffcfaf", wheel+1, 85, 1, 1);
    }
    view.fillStyle = "#fff2df";

    for (const ripple of ripples) {
      const cycle = time * ripple.speed + ripple.phase;
      const glint = Math.max(0, Math.cos(cycle));
      view.globalAlpha = glint * .74;
      view.fillRect(Math.round(ripple.x + Math.sin(cycle) * 3), ripple.y, Math.round(glint * 5), 1);
    }

    for (const flake of flakes) {
      const drift = Math.sin(time * .46 + flake.phase) * 3 - time * flake.speed * .27;
      const x = ((flake.x + drift) % width + width) % width;
      const y = (flake.y + time * flake.speed) % height;
      view.globalAlpha = flake.opacity;
      view.fillRect(Math.floor(x), Math.floor(y), flake.size, flake.size);
    }

    view.globalAlpha = 1;
  }

  drawCoast();
  return { draw: drawSnow, fps: 24, repaint: drawCoast };
}, {
"https://k8i.xyz": function createScene(canvas, dark) {
  const context = canvas.getContext("2d");
  const { width, height } = canvas;
  const landscape = document.createElement("canvas");
  landscape.width = width;
  landscape.height = height;
  const ink = landscape.getContext("2d");


  function seededRandom(seed) {
    return () => {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  }

  function silhouette(color, points) {
    ink.fillStyle = color;
    ink.beginPath();
    ink.moveTo(...points[0]);
    for (const point of points.slice(1)) ink.lineTo(...point);
    ink.closePath();
    ink.fill();
  }

  function pine(x, ground, size, color, snowColor) {
    const tip = ground - size;
    ink.fillStyle = color;
    ink.fillRect(x, tip, 1, size + 1);
    for (let row = 2; row < size - 1; row++) {
      const branch = Math.floor(row / 4);
      const depth = row % 4;
      const reach = Math.max(0, Math.floor(branch * .75 + depth * .72));
      ink.fillStyle = color;
      ink.fillRect(x - reach, tip + row, reach * 2 + 1, 1);
      if (depth === 1 && reach > 1) {
        ink.fillStyle = snowColor;
        ink.fillRect(x - reach, tip + row, reach, 1);
      }
    }
  }

  function drawLandscape() {
    const random = seededRandom(103);
    const colors = dark.matches
      ? ["#35121b", "#572733", "#7f4850", "#b27375", "#edb2a2", "#ffddc1"]
      : ["#461922", "#6e333e", "#99535d", "#c68484", "#f0b8a9", "#ffdfbf"];
    const [sky, shadow, rock, ridge, snow, frost] = colors;

    ink.fillStyle = sky;
    ink.fillRect(0, 0, width, height);
    for (let y = 0; y < 104; y += 2) {
      for (let x = (y / 2) % 2; x < width; x += 2) {
        if (random() < .035 + (y / 117) ** 3 * .85) {
          ink.fillStyle = shadow;
          ink.fillRect(x, y, 1, 1);
        }
      }
    }

    // The ridge and its exposed faces share vertices, like layers of a small print.
    silhouette(rock, [[0, 101], [25, 92], [40, 78], [48, 78], [64, 65], [82, 76],
      [96, 76], [118, 62], [131, 55], [151, 35], [161, 30], [172, 43], [178, 43],
      [191, 61], [205, 65], [219, 75], [233, 76], [264, 93], [264, 144], [0, 144]]);
    silhouette(snow, [[69, 98], [99, 80], [118, 62], [131, 55], [151, 35], [161, 30],
      [158, 43], [149, 51], [153, 54], [147, 61], [134, 64], [121, 76], [125, 78],
      [108, 84], [97, 95]]);
    silhouette(ridge, [[162, 33], [172, 43], [178, 43], [191, 61], [205, 65],
      [219, 75], [204, 72], [187, 68], [176, 55], [168, 56], [162, 49]]);
    silhouette(ridge, [[24, 93], [47, 79], [64, 65], [82, 76], [90, 78], [72, 78],
      [64, 72], [60, 80], [48, 82]]);
    silhouette(frost, [[119, 67], [151, 35], [161, 30], [155, 39], [140, 50], [132, 60]]);
    silhouette(shadow, [[0, 111], [36, 101], [62, 103], [93, 99], [130, 89], [158, 90],
      [184, 96], [218, 93], [246, 80], [264, 77], [264, 144], [0, 144]]);
    silhouette(ridge, [[0, 124], [29, 119], [59, 123], [94, 116], [117, 106], [154, 102],
      [181, 106], [220, 110], [264, 100], [264, 144], [0, 144]]);
    silhouette(snow, [[0, 132], [46, 128], [72, 132], [97, 129], [134, 118], [160, 119],
      [183, 128], [223, 125], [264, 112], [264, 144], [0, 144]]);
    silhouette(frost, [[0, 139], [44, 137], [83, 140], [135, 126], [158, 126], [192, 138],
      [232, 136], [264, 129], [264, 144], [0, 144]]);

    for (let index = 0; index < 1600; index++) {
      const x = Math.floor(random() * width);
      const y = Math.floor(78 + random() * (height - 78));
      ink.fillStyle = random() > .48 ? frost : shadow;
      ink.globalAlpha = .12 + random() * .24;
      ink.fillRect(x, y, random() > .9 ? 3 : 1, 1);
    }
    ink.globalAlpha = 1;

    for (let x = 4; x < 98; x += 3 + Math.floor(random() * 5)) {
      const ground = Math.round(119 - x * .13 + random() * 4);
      pine(x, ground, 4 + Math.round(random() * 7), shadow, ridge);
    }

    const foreground = [[11, 140, 28], [23, 132, 22], [31, 136, 13], [43, 128, 16],
      [208, 136, 13], [219, 135, 18], [232, 132, 26], [242, 128, 31], [254, 135, 42]];
    for (const [x, ground, size] of foreground) pine(x, ground, size, sky, snow);
  }

  const random = seededRandom(44);
  const flakes = Array.from({ length: 95 }, () => ({
    x: random() * width,
    y: random() * height,
    speed: 2 + random() * 8,
    phase: random() * 6,
    opacity: .25 + random() * .68,
    size: random() < .13 ? 2 : 1
  }));

  function drawSnow(time) {
    context.drawImage(landscape, 0, 0);
    context.fillStyle = "#fff2df";

    for (const flake of flakes) {
      const drift = Math.sin(time * .46 + flake.phase) * 3 - time * flake.speed * .27;
      const x = ((flake.x + drift) % width + width) % width;
      const y = (flake.y + time * flake.speed) % height;
      context.globalAlpha = flake.opacity;
      context.fillRect(Math.floor(x), Math.floor(y), flake.size, flake.size);
    }

    context.globalAlpha = 1;
  }

  drawLandscape();
  return { draw: drawSnow, repaint: drawLandscape };
}
})
}
mountPortfolio()
