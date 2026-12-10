import { createPixelAssembly } from './pixel-assembly';
import { initPortfolioTerminal } from './portfolio-terminal';
import { initWorkstationGame } from './workstation-game';

export function initWorkstation() {
  const desktop = document.querySelector<HTMLDialogElement>('#portfolio-desktop');
  const launcher = document.querySelector<HTMLAnchorElement>('.workstation-launcher');
  if (!desktop || !launcher || typeof desktop.showModal !== 'function') return;
  const panel = desktop.querySelector<HTMLElement>('.workstation-screen')!;
  const area = desktop.querySelector<HTMLElement>('.workstation-windows')!;
  const exit = desktop.querySelector<HTMLButtonElement>('[data-exit]')!;
  const windows = new Map<string, HTMLElement>();
  const tasks = new Map([...desktop.querySelectorAll<HTMLButtonElement>('[data-task]')].map(task => [task.dataset.task!, task]));
  const openers = new Map([...desktop.querySelectorAll<HTMLButtonElement>('[data-open]')].map(button => [button.dataset.open!, button]));
  const compact = matchMedia('(max-width: 800px), (max-height: 600px) and (pointer: coarse)');
  let stack: string[] = [];
  let game: ReturnType<typeof initWorkstationGame> | undefined;
  const syncGame = () => game?.setVisible(desktop.open && desktop.dataset.state === 'open'
    && !panel.inert && stack.at(-1) === 'game');

  const move = (window: HTMLElement, x: number, y: number) => {
    window.style.left = `${Math.max(0, Math.min(x, area.clientWidth - window.offsetWidth - 6))}px`;
    window.style.top = `${Math.max(0, Math.min(y, area.clientHeight - window.offsetHeight - 6))}px`;
  };
  const size = (window: HTMLElement, width: number, height: number, left = 0, top = 0) => {
    const maxWidth = Math.max(1, area.clientWidth - left - 6);
    const maxHeight = Math.max(1, area.clientHeight - top - 6);
    window.style.width = `${Math.min(maxWidth, Math.max(Math.min(250, maxWidth), width))}px`;
    window.style.height = `${Math.min(maxHeight, Math.max(Math.min(165, maxHeight), height))}px`;
  };
  const place = (window: HTMLElement) => {
    // Compact apps use CSS geometry. Never overwrite a saved desktop rectangle.
    if (compact.matches) return;
    if (window.style.width) size(window, window.offsetWidth, window.offsetHeight);
    if (!window.dataset.placed) {
      const offset = window.dataset.window === 'terminal' ? 0 : (stack.length % 4) * 22 - 44;
      move(window, (area.clientWidth - window.offsetWidth) / 2 + offset, (area.clientHeight - window.offsetHeight) / 2 + offset);
      window.dataset.placed = 'true';
    } else move(window, parseFloat(window.style.left) || 0, parseFloat(window.style.top) || 0);
  };
  const syncWindows = () => {
    const active = stack.at(-1);
    windows.forEach((window, id) => {
      const index = stack.indexOf(id);
      window.hidden = index < 0 || (compact.matches && id !== active);
      window.style.zIndex = String(index + 1);
      window.dataset.active = String(id === active);
      const task = tasks.get(id)!;
      task.hidden = index < 0;
      task.setAttribute('aria-pressed', String(id === active));
      const handle = window.querySelector<HTMLButtonElement>('.desk-handle')!;
      handle.setAttribute('aria-label', compact.matches ? `Focus ${task.textContent} app: ${handle.textContent!.trim()}` : handle.dataset.moveLabel!);
      handle.setAttribute('aria-describedby', compact.matches ? 'window-app-help' : 'window-move-help');
    });
    syncGame();
  };
  const raise = (id: string, focus = false) => {
    const window = windows.get(id);
    if (!window) return;
    const changed = stack.at(-1) !== id;
    stack = stack.filter(key => key !== id);
    stack.push(id);
    // Re-number instead of growing z-index indefinitely (particles stay above all windows).
    syncWindows();
    if (focus) {
      window.focus({ preventScroll: true });
      tasks.get(id)!.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
    if (id === 'terminal' && (changed || focus)) revealTerminal?.();
  };
  const close = (id: string) => {
    const window = windows.get(id);
    if (!window) return;
    if (id === 'terminal') openers.get(id)!.hidden = false;
    stack = stack.filter(key => key !== id);
    const next = stack.at(-1);
    if (next) raise(next, true);
    else {
      syncWindows();
      openers.get(id)?.focus({ preventScroll: true });
    }
  };
  const register = (window: HTMLElement) => {
    const id = window.dataset.window!;
    windows.set(id, window);
    const handle = window.querySelector<HTMLButtonElement>('.desk-handle')!;
    handle.dataset.moveLabel = handle.getAttribute('aria-label')!;
    const grip = window.querySelector<HTMLButtonElement>('.desk-resize')!;
    let resize: { pointer: number; x: number; y: number; w: number; h: number } | undefined;
    const resizeTo = (w: number, h: number) => size(window, w, h, window.offsetLeft, window.offsetTop);
    grip.addEventListener('pointerdown', event => {
      if (compact.matches || !event.isPrimary || event.button !== 0) return;
      event.preventDefault();
      grip.focus({ preventScroll: true });
      resize = { pointer: event.pointerId, x: event.clientX, y: event.clientY, w: window.offsetWidth, h: window.offsetHeight };
      grip.setPointerCapture(event.pointerId);
    });
    grip.addEventListener('pointermove', event => {
      if (!compact.matches && resize?.pointer === event.pointerId) resizeTo(resize.w + event.clientX - resize.x, resize.h + event.clientY - resize.y);
    });
    grip.addEventListener('lostpointercapture', () => { resize = undefined; });
    grip.addEventListener('keydown', event => {
      if (compact.matches) return;
      const step = event.shiftKey ? 40 : 12;
      const x = event.key === 'ArrowRight' ? step : event.key === 'ArrowLeft' ? -step : 0;
      const y = event.key === 'ArrowDown' ? step : event.key === 'ArrowUp' ? -step : 0;
      if (!x && !y) return;
      event.preventDefault();
      resizeTo(window.offsetWidth + x, window.offsetHeight + y);
    });
    window.querySelector('[data-close]')!.addEventListener('click', () => close(id));
    window.addEventListener('pointerdown', () => raise(id));
    window.addEventListener('focusin', () => raise(id));
    let drag: { pointer: number; x: number; y: number; left: number; top: number } | undefined;
    handle.addEventListener('pointerdown', event => {
      if (compact.matches || !event.isPrimary || event.button !== 0) return;
      event.preventDefault();
      handle.focus({ preventScroll: true });
      drag = { pointer: event.pointerId, x: event.clientX, y: event.clientY, left: parseFloat(window.style.left) || 0, top: parseFloat(window.style.top) || 0 };
      handle.setPointerCapture(event.pointerId);
    });
    handle.addEventListener('pointermove', event => {
      if (compact.matches || !drag || drag.pointer !== event.pointerId) return;
      move(window, drag.left + event.clientX - drag.x, drag.top + event.clientY - drag.y);
    });
    const release = () => { drag = undefined; };
    handle.addEventListener('pointerup', release);
    handle.addEventListener('pointercancel', release);
    handle.addEventListener('lostpointercapture', release);
    handle.addEventListener('keydown', event => {
      if (compact.matches) return;
      const delta: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
      if (!delta[event.key]) return;
      event.preventDefault();
      const [x, y] = delta[event.key];
      const step = event.shiftKey ? 40 : 10;
      move(window, (parseFloat(window.style.left) || 0) + x * step, (parseFloat(window.style.top) || 0) + y * step);
    });
  };
  const open = (id: string) => {
    let window = windows.get(id);
    if (!window) {
      const template = [...desktop.querySelectorAll<HTMLTemplateElement>('template[data-project], template[data-app]')]
        .find(template => (template.dataset.project || template.dataset.app) === id);
      if (!template) return;
      window = template.content.firstElementChild!.cloneNode(true) as HTMLElement;
      // Markdown/gallery IDs are local to a case study. Namespace the instantiated
      // copy so concurrently open files never steal each other's accessible labels.
      const ids = new Map([...window.querySelectorAll<HTMLElement>('[id]')].map(element => [element.id, `desktop-${id}-${element.id}`]));
      window.querySelectorAll<HTMLElement>('[id]').forEach(element => { element.id = ids.get(element.id)!; });
      [window, ...window.querySelectorAll<HTMLElement>('[aria-labelledby], [aria-describedby]')].forEach(element => {
        for (const attribute of ['aria-labelledby', 'aria-describedby']) {
          const value = element.getAttribute(attribute);
          if (value) element.setAttribute(attribute, value.split(' ').map(key => ids.get(key) || key).join(' '));
        }
      });
      window.querySelectorAll<HTMLAnchorElement>('a[href^="#"]').forEach(link => {
        const target = ids.get(link.hash.slice(1));
        if (target) link.hash = target;
      });
      // The first screenshot is below the fold of the inner scroller. Start
      // it as soon as this folder opens, without loading the whole gallery.
      const lead = window.querySelector<HTMLImageElement>('.screenshot img');
      if (lead) {
        lead.fetchPriority = 'high';
        lead.loading = 'eager';
      }
      area.append(window);
      register(window);
      if (id === 'game') game = initWorkstationGame(window);
    }
    window.hidden = false;
    if (id === 'terminal') openers.get(id)!.hidden = true;
    tasks.get(id)!.hidden = false;
    place(window);
    raise(id, true);
  };
  register(area.querySelector<HTMLElement>('[data-window="terminal"]')!);
  const revealTerminal = initPortfolioTerminal(desktop, open);
  const syncViewport = () => {
    if (!desktop.open || !compact.matches) {
      desktop.style.removeProperty('--workstation-viewport-height');
      desktop.style.removeProperty('--workstation-viewport-top');
      desktop.removeAttribute('data-short-viewport');
      return;
    }
    // iOS keyboards shrink/pan the visual viewport without resizing 100dvh.
    const height = window.visualViewport?.height || window.innerHeight;
    desktop.style.setProperty('--workstation-viewport-height', `${height}px`);
    desktop.style.setProperty('--workstation-viewport-top', `${window.visualViewport?.offsetTop || 0}px`);
    desktop.toggleAttribute('data-short-viewport', height <= 450);
    revealTerminal?.();
  };
  window.addEventListener('resize', syncViewport);
  window.visualViewport?.addEventListener('resize', syncViewport);
  window.visualViewport?.addEventListener('scroll', syncViewport);
  raise('terminal');
  openers.forEach((button, id) => button.addEventListener('click', () => open(id)));
  tasks.forEach((button, id) => button.addEventListener('click', () => raise(id, true)));
  compact.addEventListener('change', () => {
    const active = stack.at(-1);
    syncWindows();
    syncViewport();
    if (!desktop.open) return;
    stack.forEach(id => place(windows.get(id)!));
    const focused = document.activeElement;
    // Resize grips disappear at the breakpoint. Keep keyboard focus in an app.
    if (active && (!focused || focused === document.body || focused === desktop || !focused.getClientRects().length)) {
      windows.get(active)!.focus({ preventScroll: true });
    }
  });
  new ResizeObserver(() => {
    if (!desktop.open) return;
    windows.forEach(window => { if (!window.hidden) place(window); });
    revealTerminal?.();
  }).observe(area);

  const assembly = createPixelAssembly(desktop, panel, (expanded, state) => {
    desktop.dataset.state = state;
    launcher.setAttribute('aria-expanded', String(expanded));
    // Keep Escape targeted at the dialog while its contents become inert.
    if (!expanded && desktop.open && panel.contains(document.activeElement)) desktop.focus({ preventScroll: true });
    panel.inert = !expanded;
    if (expanded && !desktop.open) {
      desktop.showModal();
      syncViewport();
      windows.forEach(window => { if (!window.hidden) place(window); });
      exit.focus({ preventScroll: true });
    }
    if (state === 'closed' && desktop.open) {
      desktop.close();
      launcher.focus({ preventScroll: true });
    }
    syncGame();
  }, 'workstation-pixels');
  desktop.addEventListener('close', () => {
    // Native close can bypass the timeline; ignore queued events after a reopen.
    if (desktop.open) return;
    assembly.reset();
    launcher.focus({ preventScroll: true });
  });
  launcher.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    assembly.setExpanded(true);
  });
  launcher.addEventListener('keydown', event => { if (event.key === ' ') { event.preventDefault(); assembly.setExpanded(true); } });
  exit.addEventListener('click', () => assembly.setExpanded(false));
  desktop.addEventListener('cancel', event => {
    event.preventDefault();
    if (!assembly.expanded) return; // Closing pixels must not dismiss saved projects.
    const active = stack.at(-1);
    if (active && active !== 'terminal') close(active);
    else assembly.setExpanded(false);
  });
}
