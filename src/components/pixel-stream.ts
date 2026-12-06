// C / Pixel Stream: the approved raster study's constants are CSS pixels.
const SCALE = 2;
const HEIGHT = 90 * SCALE;
const SPEED = 188;
const HOLD = 2000;
const TILE = 3 * SCALE;
const SPREAD = 23 * SCALE;

interface Strip {
  image: HTMLCanvasElement;
  summedInk: Uint32Array;
  stride: number;
  period: number;
  panel: number;
}

function makeStrip(rows: string[][][], width: number, font: string, color: string, strokeWidth: number): Strip {
  const image = document.createElement('canvas');
  const ctx = image.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas unavailable');
  const panel = Math.round(width * SCALE);
  image.width = panel * (rows.length + 1);
  image.height = HEIGHT;
  ctx.font = `${11.5 * SCALE}px ${font}`;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineWidth = strokeWidth * SCALE;
  for (let i = 0; i <= rows.length; i++) {
    rows[i % rows.length].forEach(([label, stack], row) => {
      const y = (27 + row * 45) * SCALE;
      const pad = 4 * SCALE;
      const gap = 8 * SCALE;
      const leftWidth = ctx.measureText(label).width;
      const rightWidth = ctx.measureText(stack).width;
      const available = Math.max(1, panel - pad * 2 - gap);
      const wrap = (text: string, max: number) => {
        const lines: string[] = [];
        for (const word of text.split(' ')) {
          const last = lines.at(-1);
          if (last && ctx.measureText(`${last} ${word}`).width <= max) lines[lines.length - 1] += ` ${word}`;
          else lines.push(word);
        }
        return lines;
      };
      const draw = (text: string, x: number, limit: number) => {
        const lines = wrap(text, limit);
        const leading = Math.min(13, 36 / lines.length) * SCALE;
        lines.forEach((line, index) => {
          const baseline = y + (index - (lines.length - 1) / 2) * leading;
          if (strokeWidth > 0) ctx.strokeText(line, x, baseline, limit);
          ctx.fillText(line, x, baseline, limit);
        });
      };
      const fits = leftWidth + rightWidth <= available;
      ctx.textAlign = 'left';
      draw(label, i * panel + pad, fits ? leftWidth + 1 : available * .46);
      ctx.textAlign = 'right';
      draw(stack, (i + 1) * panel - pad, fits ? rightWidth + 1 : available * .54);
    });
  }

  // One setup-only readback, then constant-time tile occupancy queries. The
  // repeated first panel also makes seam-crossing crops ordinary drawImage calls.
  const pixels = ctx.getImageData(0, 0, image.width, HEIGHT);
  const stride = image.width + 1;
  const summedInk = new Uint32Array(stride * (HEIGHT + 1));
  for (let y = 0; y < HEIGHT; y++) {
    let sum = 0;
    for (let x = 0; x < image.width; x++) {
      const alpha = (y * image.width + x) * 4 + 3;
      const ink = pixels.data[alpha] >= 128 ? 1 : 0;
      pixels.data[alpha] = ink * 255;
      sum += ink;
      summedInk[(y + 1) * stride + x + 1] = summedInk[y * stride + x + 1] + sum;
    }
  }
  ctx.putImageData(pixels, 0, 0);
  return { image, summedInk, stride, period: panel * rows.length, panel };
}

function hasInk(strip: Strip, x: number, y: number, w: number, h: number) {
  const { summedInk: ink, stride } = strip;
  return ink[(y + h) * stride + x + w] - ink[y * stride + x + w]
    - ink[(y + h) * stride + x] + ink[y * stride + x] > 0;
}

function paint(ctx: CanvasRenderingContext2D, strip: Strip, offset: number, moving: boolean) {
  const width = ctx.canvas.width;
  const edge = Math.min(65 * SCALE, Math.floor(width / 3));
  ctx.clearRect(0, 0, width, HEIGHT);
  if (!moving) {
    ctx.drawImage(strip.image, offset, 0, width, HEIGHT, 0, 0, width, HEIGHT);
    return;
  }
  // The seam separates the outgoing pair from the next pair, even when
  // the incoming text reaches the left edge near the end of the slide.
  const seam = strip.panel - offset % strip.panel;
  const outgoingEdge = Math.min(edge, seam);
  const incomingEdge = Math.max(width - edge, seam);
  const center = incomingEdge - outgoingEdge;
  ctx.drawImage(strip.image, offset + outgoingEdge, 0, center, HEIGHT,
    outgoingEdge, 0, center, HEIGHT);
  if (incomingEdge < width) {
    for (let x = incomingEdge; x < width;) {
      // Anchor the tile grid to the source so the same piece travels with
      // its letter. Its offset shrinks inward and vanishes before the hold.
      const w = Math.min(TILE - (offset + x) % TILE, width - x);
      const distance = Math.min(x - (width - edge), seam) / edge;
      const power = distance * distance * (3 - 2 * distance);
      for (let y = 0; y < HEIGHT; y += TILE) {
        const h = Math.min(TILE, HEIGHT - y);
        if (!hasInk(strip, offset + x, y, w, h)) continue;
        const seed = (Math.floor((offset + x) / TILE) * 73856093 ^ (y / TILE) * 19349663) & 1023;
        const dx = Math.round(power * SPREAD * (.25 + .75 * seed / 1023));
        const dy = Math.round(power * SPREAD * (.2 + .55 * seed / 1023));
        ctx.drawImage(strip.image, offset + x, y, w, h, x + dx, y + dy, w, h);
      }
      x += w;
    }
  }
  for (let x = 0; x < outgoingEdge; x += TILE) {
    const w = Math.min(TILE, outgoingEdge - x);
    const power = Math.max(0, 1 - (x + w / 2) / edge) ** 1.45;
    for (let y = 12 * SCALE; y < 86 * SCALE; y += TILE) {
      const h = Math.min(TILE, HEIGHT - y);
      if (!hasInk(strip, offset + x, y, w, h)) continue;
      const rnd = ((Math.floor((x + offset) / TILE) * 73856093 ^ Math.floor(y / TILE) * 19349663) & 1023) / 1023;
      if (rnd < Math.max(0, (power - .60) * .65)) continue;
      const dx = -Math.round(power * SPREAD * (.35 + .65 * rnd));
      const dy = Math.round(power * SPREAD * .75 * (rnd - 1.4));
      if (rnd < power * 1.55) {
        const square = Math.min(w, Math.max(2, Math.min(TILE - 1, Math.round(TILE * (.63 + .25 * rnd)))));
        ctx.fillRect(x + dx, y + dy, square, square);
      } else {
        ctx.drawImage(strip.image, offset + x, y, w, h, x + dx, y + dy, w, h);
      }
    }
  }
}

export function mountPixelStream(ticker: HTMLElement) {
  const viewport = ticker.querySelector<HTMLElement>('.ticker-viewport')!;
  const canvas = ticker.querySelector<HTMLCanvasElement>('.ticker-ink')!;
  const rows = [...ticker.querySelectorAll('ul')].map(list => [...list.querySelectorAll('li')]
    .map(row => [...row.querySelectorAll('span')].map(span => span.textContent ?? '')));
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let ctx: CanvasRenderingContext2D | null;
  try { ctx = canvas.getContext('2d'); } catch { return; }
  if (!ctx) return; // Native text remains usable without canvas or JavaScript.
  const context = ctx;
  let strip: Strip | undefined;
  let frame = 0;
  let elapsed = 0;
  let lastOffset = -1;
  let wasMoving = false;
  let lastTime = 0;
  let width = 0;
  let failed = false;
  let suspended = false;

  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
  }
  function render() {
    if (!strip) return;
    const slide = strip.panel / SCALE / SPEED * 1000;
    const interval = HOLD + slide;
    const cycle = elapsed % (interval * rows.length);
    const within = cycle % interval;
    const travel = Math.round(Math.max(0, within - HOLD) * SPEED * SCALE / 1000);
    const moving = travel > 0 && travel < strip.panel;
    const offset = (Math.floor(cycle / interval) * strip.panel + travel) % strip.period;
    if (offset === lastOffset && moving === wasMoving) return;
    paint(context, strip, offset, moving);
    lastOffset = offset;
    wasMoving = moving;
  }
  function draw(time: number) {
    elapsed += Math.max(0, time - lastTime);
    lastTime = time;
    render();
    frame = requestAnimationFrame(draw);
  }
  function refresh() {
    stop();
    if (failed || reduced.matches) {
      viewport.removeAttribute('data-animated');
      return;
    }
    if (!strip || suspended || document.hidden) return;
    lastOffset = -1;
    render();
    viewport.setAttribute('data-animated', '');
    lastTime = performance.now();
    frame = requestAnimationFrame(draw);
  }
  function rebuild(nextWidth: number) {
    width = nextWidth;
    stop();
    if (reduced.matches || width < 1) {
      strip = undefined;
      viewport.removeAttribute('data-animated');
      return;
    }
    try {
      const style = getComputedStyle(ticker);
      strip = makeStrip(rows, width, style.fontFamily, style.color, parseFloat(style.webkitTextStrokeWidth));
      elapsed = 0;
      canvas.width = Math.round(width * SCALE);
      canvas.height = HEIGHT;
      context.fillStyle = style.color;
      context.imageSmoothingEnabled = false;
      failed = false;
      refresh();
    } catch {
      failed = true;
      strip = undefined;
      viewport.removeAttribute('data-animated');
    }
  }

  // This ticker uses the workstation's local monospace stack, not the
  // downloadable site fonts. Start its reading hold without waiting for them.
  rebuild(viewport.getBoundingClientRect().width);
  const observer = new ResizeObserver(entries => {
    const nextWidth = entries[0].contentRect.width;
    if (Math.round(nextWidth * SCALE) !== Math.round(width * SCALE)) rebuild(nextWidth);
  });
  observer.observe(viewport);
  reduced.addEventListener('change', () => {
    if (!reduced.matches && !strip) rebuild(width);
    else refresh();
  });
  document.addEventListener('visibilitychange', refresh);
  window.addEventListener('pagehide', () => { suspended = true; stop(); });
  window.addEventListener('pageshow', () => { suspended = false; refresh(); });
}
