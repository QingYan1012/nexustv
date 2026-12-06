export function moveSpatialFocus(dir: 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight') {
  const candidates = Array.from(
    document.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], input:not([disabled]), [tabindex]:not([tabindex="-1"])'),
  ).filter((el) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  });
  if (!candidates.length) return;

  const active = document.activeElement as HTMLElement | null;
  if (!active || !candidates.includes(active)) return candidates[0].focus();

  const a = active.getBoundingClientRect();
  const [ax, ay] = [a.left + a.width / 2, a.top + a.height / 2];
  const horiz = dir === 'ArrowLeft' || dir === 'ArrowRight';
  let best: HTMLElement | null = null;
  let bestScore = Infinity;

  for (const el of candidates) {
    if (el === active) continue;
    const r = el.getBoundingClientRect();
    const [dx, dy] = [r.left + r.width / 2 - ax, r.top + r.height / 2 - ay];
    const ok = (dir === 'ArrowRight' && dx > 12) || (dir === 'ArrowLeft' && dx < -12) || (dir === 'ArrowDown' && dy > 12) || (dir === 'ArrowUp' && dy < -12);
    if (!ok) continue;
    const score = (horiz ? Math.abs(dx) : Math.abs(dy)) + (horiz ? Math.abs(dy) : Math.abs(dx)) * 2.2;
    if (score < bestScore) {
      bestScore = score;
      best = el;
    }
  }
  best?.focus({ preventScroll: false });
  best?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
}
