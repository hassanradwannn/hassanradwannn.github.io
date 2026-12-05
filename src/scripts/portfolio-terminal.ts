// This is a small in-memory portfolio command interface, never a system shell.
export function initPortfolioTerminal(desktop: HTMLElement, openProject: (id: string) => void) {
  const form = desktop.querySelector<HTMLFormElement>('[data-terminal-form]');
  const input = desktop.querySelector<HTMLInputElement>('#terminal-command');
  const output = desktop.querySelector<HTMLElement>('[data-terminal-output]');
  if (!form || !input || !output) return;
  const scroller = output.parentElement!;
  const compact = matchMedia('(max-width: 800px), (max-height: 600px) and (pointer: coarse)');
  let revealFrame = 0;
  const revealPrompt = () => {
    cancelAnimationFrame(revealFrame);
    revealFrame = requestAnimationFrame(() => {
      if (!compact.matches || !form.getClientRects().length) return;
      // Scroll only the terminal pane. Focusing/scrollIntoView here would open
      // the phone keyboard or pan the page when merely switching apps.
      scroller.scrollTop = scroller.scrollHeight;
    });
  };
  input.addEventListener('focus', revealPrompt);
  // The same rendered folder controls own both discovery and the open allowlist.
  const projects = [...desktop.querySelectorAll<HTMLButtonElement>('.workstation-folders [data-open]')]
    .map(button => button.dataset.open!);
  const home = '/home/hassan';
  let cwd = home;
  const history: string[] = [];
  let historyIndex = 0;
  let draft = '';
  const usage = new Map([
    ['help', 'help'], ['ls', 'ls [directory]'], ['pwd', 'pwd'], ['cd', 'cd [directory]'],
    ['cat', 'cat interests.txt'], ['whoami', 'whoami'], ['open', 'open <project>'], ['clear', 'clear'],
  ]);
  // Resolve names only against the two virtual directories below. This never
  // reads a path, executes a process, follows a URL or expands shell syntax.
  const resolve = (path: string) => {
    const expanded = path === '~' ? home : path.startsWith('~/') ? `${home}/${path.slice(2)}` : path;
    const parts: string[] = [];
    for (const part of (expanded.startsWith('/') ? expanded : `${cwd}/${expanded}`).split('/')) {
      if (part === '..') parts.pop();
      else if (part && part !== '.') parts.push(part);
    }
    return `/${parts.join('/')}`;
  };
  const print = (text: string) => {
    const line = document.createElement('p');
    line.textContent = text;
    output.append(line);
    while (output.childElementCount > 200) output.firstElementChild!.remove();
    scroller.scrollTop = scroller.scrollHeight;
  };

  input.addEventListener('keydown', event => {
    if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey || !history.length
      || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return;
    event.preventDefault();
    if (historyIndex === history.length) draft = input.value;
    historyIndex = Math.max(0, Math.min(history.length, historyIndex + (event.key === 'ArrowUp' ? -1 : 1)));
    input.value = historyIndex === history.length ? draft : history[historyIndex];
    input.setSelectionRange(input.value.length, input.value.length);
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    const source = input.value.slice(0, 512).trim();
    input.value = '';
    if (!source) return;
    history.push(source);
    if (history.length > 100) history.shift();
    historyIndex = history.length;
    draft = '';
    print(`hassan@workspace:${cwd.replace(home, '~')}$ ${source}`);
    const [command, ...args] = source.split(/\s+/);
    if (!usage.has(command)) print(`command not found: ${source}`);
    else if (args.length > 1 || (['cat', 'open'].includes(command) && !args.length)
      || (['help', 'pwd', 'whoami', 'clear'].includes(command) && args.length)) {
      print(`usage: ${usage.get(command)}`);
    } else {
      switch (command) {
        case 'help':
          print('help — show commands\nls [directory] — list projects or home\npwd — show directory\ncd [directory] — home (~) or projects/\ncat interests.txt — read interests\nwhoami — about me\nopen <project> — open its workspace window\nclear — clear output\nUse Up/Down for command history.');
          break;
        case 'ls': {
          const path = resolve(args[0] || '.');
          if (path === home) print(`interests.txt  projects/\nprojects/: ${projects.join('  ')}`);
          else if (path === `${home}/projects`) print(projects.join('  '));
          else print(`ls: no such directory: ${args[0]}`);
          break;
        }
        case 'pwd': print(cwd); break;
        case 'cd': {
          const path = resolve(args[0] || home);
          if (path === home || path === `${home}/projects`) cwd = path;
          else print(`cd: no such directory: ${args[0]}`);
          break;
        }
        case 'cat':
          print(resolve(args[0]) === `${home}/interests.txt`
            ? 'Software · real-world systems · racing simulation'
            : `cat: no such file: ${args[0]}`);
          break;
        case 'whoami': print('Hassan Radwan — Computer Engineering student.'); break;
        case 'open': {
          const id = projects.find(id => args[0] === id || resolve(args[0]) === `${home}/projects/${id}`);
          if (id) {
            print(`Opening ${id} in the workspace.`);
            openProject(id);
            return;
          }
          print(`open: unknown project: ${args[0]}`);
          break;
        }
        case 'clear': output.replaceChildren(); break;
      }
    }
    input.focus({ preventScroll: true });
  });
  return revealPrompt;
}
