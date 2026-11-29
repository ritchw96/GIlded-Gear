import { exportSave, importSave, type GameState } from '../game/state';

/**
 * Moving a save between devices (phone, browser, desktop). A plain HTML overlay rather than a Phaser panel,
 * so copy, paste and file pickers work natively on every platform.
 */

const STYLE = `
.gg-xfer { position: fixed; inset: 0; z-index: 50; display: flex; align-items: center; justify-content: center;
  background: rgba(0,0,0,0.6); font-family: "EB Garamond", Georgia, serif; }
.gg-xfer .box { width: min(560px, calc(100vw - 32px)); max-height: calc(100vh - 32px); overflow: auto; box-sizing: border-box;
  background: #efe0bc; color: #2b1a0e; border: 6px solid #b8862e; border-radius: 12px; padding: 20px 22px;
  box-shadow: 0 10px 40px rgba(0,0,0,0.6); }
.gg-xfer h2 { font-family: Cinzel, serif; margin: 0 0 6px; color: #5a3610; font-size: 24px; text-align: center; }
.gg-xfer p { margin: 6px 0 10px; font-size: 17px; color: #5a4230; font-style: italic; }
.gg-xfer textarea { width: 100%; box-sizing: border-box; height: 120px; font: 12px/1.3 monospace; padding: 8px;
  border: 2px solid #8a6a40; border-radius: 6px; background: #f8efd8; color: #2b1a0e; resize: vertical; word-break: break-all; }
.gg-xfer .row { display: flex; flex-wrap: wrap; gap: 10px; justify-content: center; margin-top: 12px; }
.gg-xfer button, .gg-xfer label.file { font-family: Cinzel, serif; font-weight: 700; font-size: 15px; padding: 10px 16px;
  min-height: 44px; border-radius: 8px; border: 2px solid #6a4a18; background: linear-gradient(#f0d58a, #b8862e); color: #2b1708; cursor: pointer; }
.gg-xfer button.green { background: linear-gradient(#8ac46e, #3f7a2c); color: #f8ecd2; }
.gg-xfer .msg { min-height: 22px; text-align: center; font-weight: 600; margin-top: 8px; font-style: normal; }
.gg-xfer input[type=file] { display: none; }
`;

function overlay(): { root: HTMLDivElement; box: HTMLDivElement; close: () => void } {
  if (!document.getElementById('gg-xfer-style')) {
    const st = document.createElement('style');
    st.id = 'gg-xfer-style';
    st.textContent = STYLE;
    document.head.appendChild(st);
  }
  const root = document.createElement('div');
  root.className = 'gg-xfer';
  const box = document.createElement('div');
  box.className = 'box';
  root.appendChild(box);
  document.body.appendChild(root);
  const close = () => root.remove();
  root.addEventListener('pointerdown', (e) => {
    if (e.target === root) close();
  });
  return { root, box, close };
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, cls?: string): HTMLElementTagNameMap[K] {
  const e = Object.assign(document.createElement(tag), props);
  if (cls) e.className = cls;
  return e;
}

/** Shows the save code to copy (and offers it as a file). */
export function showExport(s: GameState): void {
  const { box, close } = overlay();
  const code = exportSave(s);
  box.append(
    el('h2', { textContent: 'Export Your Save' }),
    el('p', { textContent: `Day ${s.day}, ${s.gold}g, shop level progress and all. Copy this code (or save the file), then use Import on your other device.` }),
  );
  const ta = el('textarea', { value: code, readOnly: true });
  const msg = el('div', {}, 'msg');
  const copy = el('button', { textContent: 'Copy Code' }, 'green');
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(code);
      msg.textContent = 'Copied to the clipboard.';
    } catch {
      ta.select();
      msg.textContent = 'Select the text above and copy it.';
    }
  };
  const file = el('button', { textContent: 'Save as File' });
  file.onclick = () => {
    const a = el('a', { href: URL.createObjectURL(new Blob([code], { type: 'text/plain' })), download: `gilded-gear-day-${s.day}.ggsave` });
    document.body.appendChild(a);
    a.click();
    a.remove();
    msg.textContent = 'File saved (check your downloads).';
  };
  const done = el('button', { textContent: 'Close' });
  done.onclick = close;
  const row = el('div', {}, 'row');
  row.append(copy, file, done);
  box.append(ta, row, msg);
  ta.addEventListener('focus', () => ta.select());
}

/** Asks for a save code or file; calls onLoad with the imported game once the player confirms. */
export function showImport(onLoad: (s: GameState) => void): void {
  const { box, close } = overlay();
  box.append(
    el('h2', { textContent: 'Import a Save' }),
    el('p', { textContent: 'Paste a save code from another device, or choose a saved file. This replaces the game on this device.' }),
  );
  const ta = el('textarea', { placeholder: 'GG1.…' });
  const msg = el('div', {}, 'msg');
  let pending: GameState | null = null;
  const check = (text: string) => {
    pending = importSave(text);
    msg.style.color = pending ? '#2f5e24' : '#9a2a18';
    msg.textContent = pending
      ? `Found: ${pending.player.name}'s shop, day ${pending.day}, ${pending.gold}g. Press Load to switch to it.`
      : text.trim() ? "That doesn't look like a Gilded Gear save." : '';
  };
  ta.addEventListener('input', () => check(ta.value));
  const fileInput = el('input', { type: 'file', accept: '.ggsave,.txt,.json,text/plain,application/json' });
  fileInput.onchange = async () => {
    const f = fileInput.files?.[0];
    if (!f) return;
    ta.value = await f.text();
    check(ta.value);
  };
  const pick = el('label', { textContent: 'Choose File' }, 'file');
  pick.appendChild(fileInput);
  const load = el('button', { textContent: 'Load' }, 'green');
  load.onclick = () => {
    if (!pending) {
      check(ta.value);
      if (!pending) return;
    }
    close();
    onLoad(pending);
  };
  const cancel = el('button', { textContent: 'Cancel' });
  cancel.onclick = close;
  const row = el('div', {}, 'row');
  row.append(pick, load, cancel);
  box.append(ta, row, msg);
  ta.focus();
}
