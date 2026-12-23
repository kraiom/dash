export function triangleField(canvas, beatMs, rate) {
  const context = canvas.getContext('2d');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const rowHeight = Math.sqrt(3) / 2;
  const scene = document.querySelector('.play-scene');
  let width, height, side;
  let time = 0;
  let last;
  let timer;

  new ResizeObserver(([entry]) => {
    if (!context) return;
    width = entry.contentRect.width;
    height = entry.contentRect.height;
    side = Math.max(84, Math.min(180, Math.min(innerWidth, innerHeight) * .17));
    const density = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.ceil(width * density));
    canvas.height = Math.max(1, Math.ceil(height * density));
    context.setTransform(density, 0, 0, density, 0, 0);
    paint();
  }).observe(canvas.parentElement);

  function paint() {
    if (!context || !width || !height) return;
    const transform = getComputedStyle(scene).transform;
    const m = transform === 'none' ? new DOMMatrix() : new DOMMatrix(transform);
    const cx = scene.offsetLeft + scene.offsetWidth / 2, cy = scene.offsetTop + scene.offsetHeight / 2;
    const bounds = [[0, 0], [width, 0], [width, height], [0, height]].map(([x, y]) => {
      const u = x - cx, v = y - cy;
      const a = m.m11 - u * m.m14, b = m.m21 - u * m.m24;
      const c = m.m12 - v * m.m14, d = m.m22 - v * m.m24;
      const det = (a * d - b * c) * side;
      return [(u * d - v * b) / det, (v * a - u * c) / det];
    });
    const project = (x, y) => {
      const w = 1 / (1 / side + m.m14 * x + m.m24 * y);
      return [cx + (m.m11 * x + m.m21 * y) * w, cy + (m.m12 * x + m.m22 * y) * w];
    };
    context.clearRect(0, 0, width, height);
    const ys = bounds.map(p => p[1]);
    for (let row = Math.floor(Math.min(...ys) / rowHeight); row < Math.max(...ys) / rowHeight; row++) {
      const y = row * rowHeight, next = y + rowHeight, xs = [];
      for (let i = 0; i < 4; i++) {
        const [x1, y1] = bounds[i], [x2, y2] = bounds[(i + 1) % 4];
        if (y1 >= y && y1 <= next) xs.push(x1);
        for (const edge of [y, next]) {
          if ((y1 < edge) !== (y2 < edge)) xs.push(x1 + (x2 - x1) * (edge - y1) / (y2 - y1));
        }
      }
      for (let col = Math.floor(Math.min(...xs) * 2) - 1; col < Math.max(...xs) * 2; col++) {
        const x = col / 2, up = (row + col) % 2 === 0;
        const seed = Math.sin(row * 127.1 + col * 311.7) * 43758.5453;
        const phase = (seed - Math.floor(seed)) * 2 * Math.PI;
        const speed = Math.PI / (1.8 + .18 * Math.sin(row * 78.2 + col * 15.7));
        const base = up ? 12 : -12;
        const light = reduced.matches ? base * 2 : base + 78 * Math.sin(phase + speed * time);
        context.fillStyle = light >= 0 ? '#fff' : '#000';
        context.globalAlpha = Math.abs(light) / 255;
        context.beginPath();
        context.moveTo(...project(x, up ? next : y));
        context.lineTo(...project(x + .5, up ? y : next));
        context.lineTo(...project(x + 1, up ? next : y));
        context.fill();
      }
    }
  }

  function update() {
    clearInterval(timer);
    if (!context || document.hidden || !document.documentElement.classList.contains('in-run')) return;
    paint();
    if (reduced.matches) return;
    last = performance.now();
    timer = setInterval(() => {
      const now = performance.now();
      time += (now - last) * rate() / beatMs;
      last = now;
      paint();
    }, 1000 / 30);
  }
  reduced.addEventListener('change', update);
  document.addEventListener('visibilitychange', update);
  return update;
}
