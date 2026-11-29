/** A small HTML number pad for typing an exact price (native keyboards work on phones). */
export function askNumber(current: number, max: number, done: (v: number) => void): void {
  document.querySelector('.gg-num')?.remove();
  const root = document.createElement('div');
  root.className = 'gg-num';
  Object.assign(root.style, {
    position: 'fixed', inset: '0', zIndex: '50', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.45)',
  });
  const box = document.createElement('form');
  Object.assign(box.style, {
    background: '#efe0bc', border: '5px solid #b8862e', borderRadius: '12px', padding: '16px 18px', display: 'flex', gap: '10px',
    alignItems: 'center', fontFamily: '"EB Garamond", Georgia, serif', boxShadow: '0 10px 40px rgba(0,0,0,0.6)',
  });
  const input = document.createElement('input');
  Object.assign(input, { type: 'number', inputMode: 'numeric', min: '1', step: '1', value: String(current) });
  if (Number.isFinite(max)) input.max = String(max);
  Object.assign(input.style, {
    width: '140px', fontSize: '26px', padding: '6px 10px', border: '2px solid #8a6a40', borderRadius: '8px', background: '#f8efd8', color: '#2b1a0e',
  });
  const g = document.createElement('span');
  g.textContent = 'g';
  Object.assign(g.style, { fontSize: '24px', color: '#5a4230', marginLeft: '-6px' });
  const ok = document.createElement('button');
  ok.type = 'submit';
  ok.textContent = 'OK';
  Object.assign(ok.style, {
    fontFamily: 'Cinzel, serif', fontWeight: '700', fontSize: '18px', minHeight: '48px', minWidth: '72px', borderRadius: '8px',
    border: '2px solid #2f5e24', background: 'linear-gradient(#8ac46e, #3f7a2c)', color: '#f8ecd2', cursor: 'pointer',
  });
  box.append(input, g, ok);
  root.appendChild(box);
  document.body.appendChild(root);
  const close = () => root.remove();
  root.addEventListener('pointerdown', (e) => { if (e.target === root) close(); });
  box.addEventListener('submit', (e) => {
    e.preventDefault();
    const v = Math.round(Number(input.value));
    if (Number.isFinite(v) && v > 0) done(Math.min(v, Number.isFinite(max) ? max : v));
    close();
  });
  input.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  setTimeout(() => { input.focus(); input.select(); }, 30);
}
