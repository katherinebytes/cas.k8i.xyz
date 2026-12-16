// The crossing. All coordinates are on the 264 × 144 pixel grid.
const canvas = document.querySelector("#winter-scene");
const { width, height } = canvas;
const view = canvas.getContext("2d");
const coast = document.createElement("canvas");
coast.width = width;
coast.height = height;
const ink = coast.getContext("2d");
const dark = matchMedia("(prefers-color-scheme: dark)");
const still = matchMedia("(prefers-reduced-motion: reduce)");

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

let frame;
let started, last;
function animate(timestamp) {
  started ??= timestamp;
  if (timestamp - last >= 1000 / 24) {
    drawSnow((timestamp - started) / 1000);
    last = timestamp;
  }
  frame = requestAnimationFrame(animate);
}

function updateMotion() {
  cancelAnimationFrame(frame);
  started = undefined;
  last = -Infinity;
  drawSnow(0);
  if (!still.matches && !document.hidden) frame = requestAnimationFrame(animate);
}

dark.addEventListener("change", () => {
  drawCoast();
  updateMotion();
});
still.addEventListener("change", updateMotion);
document.addEventListener("visibilitychange", updateMotion);

drawCoast();
updateMotion();
