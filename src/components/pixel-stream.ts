// C / Pixel Stream: the approved raster study's constants are CSS pixels.
const SCALE = 2;
const HEIGHT = 90 * SCALE;
const SPEED = 188;
const TILE = 3 * SCALE;
const SPREAD = 23 * SCALE;

interface Strip {
  image: HTMLCanvasElement;
  summedInk: Uint32Array;
  stride: number;
  period: number;
}

function makeStrip(rows: string[][][], width: number, font: string, color: string): Strip {
  const image = document.createElement('canvas');
  const ctx = image.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas unavailable');
  ctx.font = `${11.5 * SCALE}px ${font}`;
  // On narrow screens extend the strip, not the font or row count. Labels and
  // stacks can pass through the viewport without overlapping or wrapping.
  const panel = Math.ceil(Math.max(width, ...rows.flat().map(([label, stack]) =>
    (ctx.measureText(label).width + ctx.measureText(stack).width) / SCALE + 24))) * SCALE;
  image.width = panel * (rows.length + 1);
  image.height = HEIGHT;
  ctx.font = `${11.5 * SCALE}px ${font}`;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  for (let i = 0; i <= rows.length; i++) {
    rows[i % rows.length].forEach(([label, stack], row) => {
      const y = (27 + row * 45) * SCALE;
      ctx.textAlign = 'left';
      ctx.fillText(label, i * panel + 4 * SCALE, y);
      ctx.textAlign = 'right';
      ctx.fillText(stack, (i + 1) * panel - 4 * SCALE, y);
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
  return { image, summedInk, stride, period: panel * rows.length };
}

function hasInk(strip: Strip, x: number, y: number, w: number, h: number) {
  const { summedInk: ink, stride } = strip;
  return ink[(y + h) * stride + x + w] - ink[y * stride + x + w]
    - ink[(y + h) * stride + x] + ink[y * stride + x] > 0;
}

function paint(ctx: CanvasRenderingContext2D, strip: Strip, distance: number) {
  const width = ctx.canvas.width;
  const edge = Math.min(65 * SCALE, Math.floor(width / 3));
  const travel = Math.round(distance * SCALE);
  const offset = travel % strip.period;
  ctx.clearRect(0, 0, width, HEIGHT);
  // The center is an unmodified crop; neither rules nor unrelated confetti are
  // rasterized into it. Only occupied tiles of the moving glyph strip scatter.
  ctx.drawImage(strip.image, offset + edge, 0, width - 2 * edge, HEIGHT,
    edge, 0, width - 2 * edge, HEIGHT);
  for (const side of [0, 1]) {
    const start = side === 0 ? 0 : width - edge;
    for (let x = start; x < start + edge; x += TILE) {
      const w = Math.min(TILE, start + edge - x);
      const penetration = side === 0 ? (x + TILE / 2) / edge : (width - x - TILE / 2) / edge;
      const power = Math.max(0, Math.min(1, 1 - penetration)) ** 1.45;
      for (let y = 12 * SCALE; y < 86 * SCALE; y += TILE) {
        const h = Math.min(TILE, HEIGHT - y);
        if (!hasInk(strip, offset + x, y, w, h)) continue;
        const rnd = ((Math.floor((x + travel) / TILE) * 73856093 ^ Math.floor(y / TILE) * 19349663) & 1023) / 1023;
        if (rnd < Math.max(0, (power - .60) * .65)) continue;
        const dx = (side === 0 ? -1 : 1) * Math.round(power * SPREAD * (.35 + .65 * rnd));
        const dy = Math.round(power * SPREAD * .75 * ((side === 0 ? -.9 : .3) + rnd - .5));
        if (rnd < power * 1.55) {
          const square = Math.max(2, Math.min(TILE - 1, Math.round(TILE * (.63 + .25 * rnd))));
          ctx.fillRect(x + dx, y + dy, square, square);
        } else {
          ctx.drawImage(strip.image, offset + x, y, w, h, x + dx, y + dy, w, h);
        }
      }
    }
  }
}

export async function mountPixelStream(ticker: HTMLElement) {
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
  let distance = 53; // Same initial phase as the motion study (106 raster pixels).
  let lastTime = 0;
  let width = 0;
  let failed = false;
  let suspended = false;

  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
  }
  function draw(time: number) {
    distance += (time - lastTime) * SPEED / 1000;
    lastTime = time;
    paint(context, strip!, distance);
    frame = requestAnimationFrame(draw);
  }
  function refresh() {
    stop();
    if (failed || reduced.matches) {
      viewport.removeAttribute('data-animated');
      return;
    }
    if (!strip || suspended || document.hidden) return;
    paint(context, strip, distance);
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
      strip = makeStrip(rows, width, style.fontFamily, style.color);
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

  await document.fonts.ready;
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
