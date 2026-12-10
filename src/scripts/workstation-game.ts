type Phase = 'ready' | 'flying' | 'over';
type Pipe = { x: number; gap: number; passed: boolean };

// Original, local canvas game. The workstation owns whether this app may run.
export function initWorkstationGame(host: HTMLElement) {
  const canvas = host.querySelector<HTMLCanvasElement>('canvas')!;
  const context = canvas.getContext('2d');
  const status = host.querySelector<HTMLElement>('[data-game-status]')!;
  const scoreLabel = host.querySelector<HTMLElement>('[data-game-score]')!;
  if (!context) {
    status.textContent = 'Canvas is unavailable in this browser.';
    host.querySelectorAll<HTMLButtonElement>('[data-game-flap], [data-game-restart]').forEach(button => { button.disabled = true; });
    return { setVisible: (_visible: boolean) => {} };
  }
  const width = canvas.width;
  const ground = canvas.height - 20;
  const birdX = 52;
  const pipeWidth = 32;
  const gapHeight = 96;
  const step = 1 / 120;
  const sprite = [
    '0000011111100000',
    '0001100000011000',
    '0010000001000100',
    '0100000001100010',
    '1111100001100010',
    '1000010000000011',
    '1000001000011101',
    '0111110000011111',
    '0010000000000100',
    '0001100000011000',
    '0000011111100000',
  ];
  let phase: Phase = 'ready';
  let visible = false;
  let active = false;
  let birdY = 140;
  let velocity = 0;
  let score = 0;
  let pipes: Pipe[] = [];
  let frame: number | undefined;
  let previous: number | undefined;
  let accumulator = 0;

  const announce = () => {
    status.textContent = phase === 'over' ? 'Game over — Space / ↑ / tap to restart.'
      : phase === 'ready' ? 'Ready — Space / ↑ / tap to fly.'
      : active ? 'Flying' : 'Paused — return to this app to continue.';
  };
  const draw = () => {
    context.fillStyle = '#fff';
    context.fillRect(0, 0, width, canvas.height);
    context.fillStyle = '#000';
    for (const pipe of pipes) {
      const x = Math.round(pipe.x);
      const top = Math.round(pipe.gap - gapHeight / 2);
      const bottom = top + gapHeight;
      context.fillRect(x, 0, pipeWidth, top);
      context.fillRect(x, bottom, pipeWidth, ground - bottom);
      context.fillRect(x - 3, top - 8, pipeWidth + 6, 8);
      context.fillRect(x - 3, bottom, pipeWidth + 6, 8);
      context.fillStyle = '#fff';
      context.fillRect(x + 4, 0, 2, Math.max(0, top - 10));
      context.fillRect(x + 4, bottom + 10, 2, ground - bottom - 10);
      context.fillStyle = '#000';
    }
    const y = Math.round(birdY);
    sprite.forEach((row, dy) => {
      [...row].forEach((pixel, dx) => { if (pixel === '1') context.fillRect(birdX + dx, y + dy, 1, 1); });
    });
    context.fillRect(0, ground, width, 2);
    for (let x = 0; x < width; x += 8) context.fillRect(x, ground + 6, 4, 2);
    // A one-pixel border stays strictly black/white at the native resolution.
    context.fillRect(0, 0, width, 1);
    context.fillRect(0, 0, 1, canvas.height);
    context.fillRect(width - 1, 0, 1, canvas.height);
    context.fillRect(0, canvas.height - 1, width, 1);
  };
  const reset = () => {
    phase = 'ready';
    birdY = 140;
    velocity = 0;
    score = 0;
    pipes = [{ x: width + 20, gap: 140, passed: false }];
    accumulator = 0;
    previous = undefined;
    scoreLabel.textContent = '0';
    announce();
    draw();
  };
  const update = () => {
    velocity += 500 * step;
    birdY += velocity * step;
    for (const pipe of pipes) {
      pipe.x -= 75 * step;
      // Include the lip overhang, with a small inset on the bird's sprite.
      const overlap = birdX + 14 > pipe.x - 3 && birdX + 2 < pipe.x + pipeWidth + 3;
      if (overlap && (birdY + 1 < pipe.gap - gapHeight / 2 || birdY + 10 > pipe.gap + gapHeight / 2)) phase = 'over';
      if (!pipe.passed && pipe.x + pipeWidth + 3 < birdX) {
        pipe.passed = true;
        scoreLabel.textContent = String(++score);
      }
    }
    if (birdY < 1 || birdY + sprite.length >= ground) phase = 'over';
    const last = pipes.at(-1)!;
    if (last.x < width - 112) {
      pipes.push({ x: last.x + 148, gap: Math.max(85, Math.min(195, last.gap + Math.round((Math.random() - .5) * 80))), passed: false });
    }
    pipes = pipes.filter(pipe => pipe.x + pipeWidth + 3 >= 0);
    if (phase === 'over') announce();
  };
  const tick = (now: number) => {
    frame = undefined;
    if (!active || phase !== 'flying') return;
    // Fixed steps keep collisions consistent; never catch up hidden-tab time.
    accumulator += Math.min(.05, (now - (previous ?? now)) / 1000);
    previous = now;
    while (accumulator >= step && phase === 'flying') {
      update();
      accumulator -= step;
    }
    draw();
    if (phase === 'flying') frame = requestAnimationFrame(tick);
  };
  const schedule = () => {
    if (active && phase === 'flying' && frame === undefined) frame = requestAnimationFrame(tick);
  };
  const stop = () => {
    if (frame !== undefined) cancelAnimationFrame(frame);
    frame = undefined;
    previous = undefined;
    accumulator = 0;
  };
  const flap = () => {
    if (!active) return;
    if (phase !== 'flying') reset();
    phase = 'flying';
    velocity = -175;
    announce();
    schedule();
  };
  const syncVisibility = () => {
    const next = visible && !document.hidden;
    if (active === next) return;
    active = next;
    if (!active) stop();
    announce();
    schedule();
  };
  document.addEventListener('visibilitychange', syncVisibility);
  window.addEventListener('pagehide', () => { active = false; stop(); });
  window.addEventListener('pageshow', syncVisibility);
  host.addEventListener('keydown', event => {
    if (!active || event.isComposing || event.repeat || event.ctrlKey || event.metaKey || event.altKey
      || (event.key !== ' ' && event.key !== 'ArrowUp')) return;
    // Preserve native button activation and window move/resize keyboard controls.
    if ((event.target as HTMLElement).closest('button, a, input, textarea, select')) return;
    event.preventDefault();
    flap();
  });
  canvas.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || !active) return;
    event.preventDefault();
    canvas.focus({ preventScroll: true });
    flap();
  });
  host.querySelector('[data-game-flap]')!.addEventListener('click', flap);
  host.querySelector('[data-game-restart]')!.addEventListener('click', () => {
    if (!active) return;
    stop();
    reset();
    canvas.focus({ preventScroll: true });
  });
  reset();
  return { setVisible(next: boolean) { visible = next; syncVisibility(); } };
}
