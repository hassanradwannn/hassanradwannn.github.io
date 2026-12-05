type State = 'open' | 'closed' | 'opening' | 'closing';
type Tile = { x: number; y: number; width: number; height: number; start: number; dx: number; dy: number; ink: boolean };
type Assembly = { canvas: HTMLCanvasElement; context: CanvasRenderingContext2D; tiles: Tile[]; width: number; height: number; offsetX: number };

// One reversible timeline for the mobile disclosure and the full-screen desktop.
// The caller owns semantics/focus; landed cells expose its real, single DOM panel.
export function createPixelAssembly(host: HTMLElement, panel: HTMLElement, onState: (expanded: boolean, state: State) => void, canvasClass: string) {
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const duration = 410;
  const tileSize = 11;
  const fullScreen = host instanceof HTMLDialogElement;
  const flight = .23;
  let expanded = false;
  let position = 0;
  let previousTime: number | undefined;
  let frame: number | undefined;
  let assembly: Assembly | undefined;
  const settle = () => {
    if (frame !== undefined) cancelAnimationFrame(frame);
    frame = undefined;
    assembly?.canvas.remove();
    assembly = undefined;
    panel.style.removeProperty('clip-path');
    position = expanded ? duration : 0;
    onState(expanded, expanded ? 'open' : 'closed');
  };
  const prepare = () => {
    if (!CSS.supports('clip-path', 'path("M0 0H1V1H0Z")')) return false;
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    if (!context) return false;
    canvas.className = canvasClass;
    canvas.setAttribute('aria-hidden', 'true');
    const width = Math.ceil(panel.offsetWidth) + 4;
    const height = Math.ceil(panel.offsetHeight) + 4;
    canvas.style.height = `${height}px`;
    host.append(canvas);
    const bounds = canvas.getBoundingClientRect();
    const panelBounds = panel.getBoundingClientRect();
    const scale = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.ceil(bounds.width * scale);
    canvas.height = Math.ceil(height * scale);
    context.scale(scale, scale);
    // Seeded staggering, 11px offsets and four flight steps from option A.
    // Only empty square particles move; landed cells expose the real content.
    let seed = 3407;
    const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
    const tiles: Tile[] = [];
    for (let y = 0; y < height; y += tileSize) {
      for (let x = 0; x < width; x += tileSize) {
        tiles.push({
          x, y, width: Math.min(tileSize, width - x), height: Math.min(tileSize, height - y),
          start: .42 * y / height + .14 * (1 - x / width) + random() * .20,
          dx: (Math.floor(random() * 8) - 3) * tileSize,
          dy: (1 + Math.floor(random() * 4)) * tileSize,
          ink: (x / tileSize + y / tileSize) % 3 === 0 || x === 0 || y === 0,
        });
      }
    }
    if (fullScreen && tiles.length > 1) {
      // Use the whole timeline: equal margins around the first flight step
      // and last landing make the visible desktop motion symmetric in reverse.
      let first = 1;
      let last = 0;
      for (const tile of tiles) {
        first = Math.min(first, tile.start);
        last = Math.max(last, tile.start);
      }
      if (last > first) for (const tile of tiles) tile.start = (tile.start - first) / (last - first) * (1 - flight);
    }
    assembly = { canvas, context, tiles, width: bounds.width, height, offsetX: panelBounds.x - bounds.x };
    return true;
  };
  const draw = () => {
    if (!assembly) return;
    const { context, tiles, width, height, offsetX } = assembly;
    context.clearRect(0, 0, width, height);
    const cells: string[] = [];
    for (const tile of tiles) {
      const step = Math.min(1, Math.max(0, (position / duration - tile.start) / flight)) * 4;
      const progress = (fullScreen ? Math.round(step) : Math.floor(step)) / 4;
      if (progress === 1) {
        cells.push(`M${tile.x} ${tile.y}h${tile.width}v${tile.height}h-${tile.width}Z`);
      } else if (progress > 0) {
        const size = progress < .5 ? Math.max(3, Math.round(Math.min(tile.width, tile.height) * (.35 + progress))) : Math.min(tile.width, tile.height);
        context.fillStyle = tile.ink ? '#000' : '#fff';
        context.fillRect(offsetX + tile.x + Math.round(tile.dx * (1 - progress)), tile.y - Math.round(tile.dy * (1 - progress)), size, size);
      }
    }
    panel.style.clipPath = `path("${cells.join('') || 'M0 0H0V0Z'}")`;
  };
  const tick = (now: number) => {
    frame = undefined;
    position = Math.min(duration, Math.max(0, position + (expanded ? 1 : -1) * (now - (previousTime ?? now))));
    previousTime = now;
    if (position === (expanded ? duration : 0)) { settle(); return; }
    draw();
    frame = requestAnimationFrame(tick);
  };
  const setExpanded = (next: boolean) => {
    if (next === expanded) return;
    expanded = next;
    onState(expanded, expanded ? 'opening' : 'closing');
    if (motion.matches || (!assembly && !prepare())) { settle(); return; }
    // Reverse from the last painted position, not a new unpainted frame.
    // Give a fresh full-screen transition the same first painted frame both ways.
    previousTime = fullScreen && frame === undefined ? undefined : performance.now();
    draw();
    if (frame === undefined) frame = requestAnimationFrame(tick);
  };
  onState(false, 'closed');
  motion.addEventListener('change', () => { if (motion.matches) settle(); });
  window.addEventListener('resize', () => { if (assembly) settle(); });
  window.addEventListener('pagehide', settle);
  return {
    setExpanded,
    // A native dialog close has already hidden the panel: discard its timeline.
    reset() { expanded = false; settle(); },
    get expanded() { return expanded; },
  };
}
