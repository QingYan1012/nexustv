export function moveSpatialFocus(dir: 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight') {
  const candidates = Array.from(
    document.querySelectorAll<HTMLElement>('[data-dpad-item], button:not([disabled]):not([tabindex="-1"]), a[href]:not([tabindex="-1"]), input:not([disabled]):not([tabindex="-1"])'),
  ).filter((el) => {
    const r = el.getBoundingClientRect();
    return r.width > 4 && r.height > 4 && window.getComputedStyle(el).visibility !== 'hidden';
  });
  if (!candidates.length) return;

  const active = document.activeElement as HTMLElement | null;
  if (!active || !candidates.includes(active)) {
    const preferred = document.querySelector<HTMLElement>('[data-dpad-default]') ?? candidates[0];
    preferred.focus();
    return;
  }

  const a = active.getBoundingClientRect();
  const [ax, ay] = [a.left + a.width / 2, a.top + a.height / 2];
  const horiz = dir === 'ArrowLeft' || dir === 'ArrowRight';
  let best: HTMLElement | null = null;
  let bestScore = Infinity;

  for (const el of candidates) {
    if (el === active || active.contains(el) || el.contains(active)) continue;
    const r = el.getBoundingClientRect();
    const [dx, dy] = [r.left + r.width / 2 - ax, r.top + r.height / 2 - ay];
    const ok = (dir === 'ArrowRight' && dx > 8) || (dir === 'ArrowLeft' && dx < -8) || (dir === 'ArrowDown' && dy > 8) || (dir === 'ArrowUp' && dy < -8);
    if (!ok) continue;
    const primary = horiz ? Math.abs(dx) : Math.abs(dy);
    const cross = horiz ? Math.abs(dy) : Math.abs(dx);
    const score = primary + cross * 2.6;
    if (score < bestScore) { bestScore = score; best = el; }
  }

  if (!best && !horiz) {
    const scroller = active.closest('.overflow-y-auto') as HTMLElement | null;
    if (scroller) scroller.scrollBy({ top: dir === 'ArrowDown' ? 180 : -180, behavior: 'auto' });
  } else if (best) {
    best.focus({ preventScroll: false });
    best.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
}
