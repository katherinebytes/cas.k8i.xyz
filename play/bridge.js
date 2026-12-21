// Project illustrations use the same six inks as the homepage, plus a
// deeper foreground tone. Coordinates are pixels on the 264 × 144 canvas.
function winter(canvas, dark, seed, paint) {
  const { width, height } = canvas
  const view = canvas.getContext('2d')
  const sheet = () => {
    const layer = document.createElement('canvas')
    layer.width = width
    layer.height = height
    return layer
  }
  const back = sheet()
  let front, animate, ink

  function randomSource(n) {
    return () => {
      n = (Math.imul(1664525, n) + 1013904223) >>> 0
      return n / 4294967296
    }
  }

  function rect(color, x, y, w = 1, h = 1) {
    ink.fillStyle = color
    ink.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h))
  }

  // Fill one scanline at a time for crisp edges even on shallow slopes.
  function shape(color, ...points) {
    const ys = points.filter((_, i) => i % 2)
    const lower = Math.max(...ys)
    for (let y = Math.min(...ys); y < lower; y++) {
      const xs = []
      for (let i = 0, j = points.length - 2; i < points.length; j = i, i += 2) {
        const a = points[i + 1], b = points[j + 1]
        if ((a > y) !== (b > y)) {
          xs.push(Math.round(points[i] + (points[j] - points[i]) * (y - a) / (b - a)))
        }
      }
      xs.sort((a, b) => a - b)
      for (let i = 0; i < xs.length; i += 2) rect(color, xs[i], y, xs[i + 1] - xs[i])
    }
  }

  function line(color, x, y, endX, endY) {
    const length = Math.max(Math.abs(endX - x), Math.abs(endY - y))
    for (let i = 0; i <= length; i++) {
      const t = i / (length || 1)
      rect(color, x + (endX - x) * t, y + (endY - y) * t)
    }
  }

  function disc(color, x, y, radius) {
    for (let i = -radius; i <= radius; i++) {
      const r = Math.floor(Math.sqrt(radius * radius - i * i))
      rect(color, x - r, y + i, r * 2 + 1)
    }
  }

  function repaint() {
    const random = randomSource(seed)
    const [deep, sky, shade, rock, rose, snow, light] = dark.matches
      ? ['#210e18', '#35121b', '#572733', '#7f4850', '#b27375', '#edb2a2', '#ffddc1']
      : ['#2c101a', '#461922', '#6e333e', '#99535d', '#c68484', '#f0b8a9', '#ffdfbf']
    ink = back.getContext('2d')
    rect(sky, 0, 0, width, height)
    for (let y = 0; y < 110; y += 2) {
      for (let x = y / 2 % 2; x < width; x += 2) {
        if (random() < .03 + (y / 116) ** 3) rect(shade, x, y)
      }
    }

    function pine(x, base, h, color = sky, ice = rose) {
      const top = base - h
      rect(color, x, top, 1, h)
      for (let i = 2; i < h - 1; i++) {
        const span = i * .17 + (i % 4) * .65
        const left = Math.floor(span + random() - .65)
        const right = Math.floor(span + random() - .65)
        rect(color, x - left, top + i, left + right + 1)
        if (i % 4 === 2 && left > 1) rect(ice, x - left, top + i, Math.ceil(left * .7))
      }
    }

    function grain(top, bottom, count) {
      for (let i = 0; i < count; i++) {
        ink.globalAlpha = .12 + random() * .22
        rect(random() < .5 ? light : shade, random() * width, top + random() * (bottom - top), random() < .12 ? 3 : 1)
      }
      ink.globalAlpha = 1
    }

    // Cache occluding scenery separately from the distant landscape.
    function foreground() {
      front ??= sheet()
      ink = front.getContext('2d')
      ink.clearRect(0, 0, width, height)
    }

    animate = paint({ deep, sky, shade, rock, rose, snow, light,
      rect, shape, line, disc, pine, grain, random, foreground })
  }

  const random = randomSource(44)
  const flakes = Array.from({ length: 92 }, () => ({
    x: random() * width, y: random() * height, speed: 2 + random() * 8,
    phase: random() * 6, opacity: .25 + random() * .68, size: random() < .13 ? 2 : 1
  }))
  function draw(time) {
    view.drawImage(back, 0, 0)
    ink = view
    animate?.outside?.(time)
    view.fillStyle = '#fff2df'
    for (const f of flakes) {
      const drift = Math.sin(time * .46 + f.phase) * 3 - time * f.speed * .27
      const x = ((f.x + drift) % width + width) % width
      view.globalAlpha = f.opacity
      view.fillRect(Math.floor(x), Math.floor((f.y + time * f.speed) % height), f.size, f.size)
    }
    view.globalAlpha = 1
    if (front) view.drawImage(front, 0, 0)
    animate?.inside?.(time)
  }
  repaint()
  return { draw, repaint, fps: 24 }
}

function createScene(canvas, dark) {
  return winter(canvas, dark, 513, ({
    deep, sky, shade, rock, rose, snow, light, rect, shape, line, pine, grain, random, foreground
  }) => {
    // Seen from below the road, looking up the valley.
    shape(rock, 0,57, 40,39, 51,43, 80,64, 97,67, 119,50, 126,49, 150,30,
      157,29, 167,18, 178,32, 185,34, 208,58, 218,61, 264,45, 264,144, 0,144)
    shape(rose, 0,57, 40,39, 51,43, 80,64, 52,51, 45,52, 39,45, 24,54)
    shape(snow, 82,79, 119,50, 126,49, 150,30, 157,29, 167,18, 161,38, 155,41,
      149,52, 134,50, 131,56, 118,61, 113,69)
    shape(light, 117,54, 150,30, 157,29, 167,18, 163,29, 153,34, 141,43, 136,42)
    shape(rose, 167,18, 178,32, 185,34, 208,58, 188,47, 178,36, 176,44)
    shape(shade, 0,50, 28,57, 50,62, 96,87, 132,90, 149,86, 194,74, 264,36, 264,144, 0,144)
    shape(rose, 0,63, 46,81, 125,104, 184,95, 264,68, 264,144, 0,144)
    shape(snow, 0,91, 89,100, 133,116, 192,102, 264,94, 264,144, 0,144)
    shape(light, 0,99, 113,120, 144,119, 190,108, 264,110, 264,144, 0,144)
    shape(rose, 144,116, 120,123, 122,126, 153,129, 157,133, 96,144, 69,144,
      147,132, 116,128, 115,123)
    grain(76, 144, 900)
    for (let x = 0; x < 264; x += 3) {
      const distance = Math.abs(136 - x)
      if (distance > 30) pine(x, 125 - Math.floor(distance * .17), Math.floor(distance * random() * .19) + 3, rock, rose)
    }

    // Five stone arches. Each span is an ellipse cut out from below,
    // with a thin band of voussoirs catching light on the upstream face.
    for (const cx of [4,68,132,196,260]) {
      for (let dx = -32; dx < 32; dx++) {
        const x = cx + dx
        const arch = r => Math.abs(dx) >= r ? 144 : Math.round(114 - Math.sqrt(r*r - dx*dx))
        const edge = arch(26)
        rect(sky, x, 77, 1, edge - 77)
        rect(shade, x, arch(29), 1, edge - arch(29))
        const inner = dx < 0 ? arch(27) : arch(23)
        if (inner > edge) rect(deep, x, edge, 1, inner - edge)
      }
      rect(deep, cx + 30, 83, 4, 61)
      rect(shade, cx + 26, 88, 2, 26)
      rect(deep, cx + 24, 112, 17, 3)
      rect(rock, cx + 24, 112, 13)
      for (let i = 0; i < 19; i++) rect(shade, cx - 30 + random() * 60, 81 + random() * 4, 2)
    }
    rect(deep, 0, 78, 264, 3)
    rect(rose, 0, 78, 264)
    rect(snow, 0, 77, 264)
    for (let x = 0; x < 264; x += 8) rect(sky, x, 73, 1, 4)
    rect(sky, 0, 73, 264)

    foreground()
    shape(deep, 0,69, 22,77, 46,81, 54,104, 72,113, 79,126, 110,144, 0,144)
    shape(rose, 0,69, 22,77, 46,81, 54,104, 42,88, 21,85)
    shape(snow, 0,107, 34,109, 50,119, 58,119, 79,126, 110,144, 76,144, 45,125)
    shape(deep, 159,144, 185,130, 196,110, 213,101, 219,83, 244,76, 264,66, 264,144)
    shape(snow, 219,83, 244,76, 264,66, 264,73, 238,81)
    shape(rock, 188,128, 196,110, 213,101, 219,83, 228,82, 219,105, 202,112)
    for (const [x,y,h] of [[4,113,81],[18,113,49],[30,119,43],[46,121,26],[62,135,31],[74,144,17],
      [188,144,19],[205,144,42],[216,139,29],[230,127,61],[245,108,62],[256,98,69]]) pine(x,y,h,deep,rose)
    line(snow, 185,134, 220,121)
    function animate(time) {
      const x = Math.floor((time * 17 + 131) % 292) - 20
      shape(deep, x,76, x,71, x+4,70, x+8,66, x+15,66, x+20,71, x+26,72, x+26,76)
      rect(rose, x+1, 72, 24, 3)
      rect(snow, x+6, 67, 10)
      rect(light, x+7, 69, 4, 2)
      shape(snow, x+13,68, x+15,68, x+19,71, x+13,71)
      rect(light, x+24, 72, 3, 2)
      rect(deep, x+4, 74, 4, 3)
      rect(deep, x+19, 74, 4, 3)
    }
    return { outside: animate }
  })
}
