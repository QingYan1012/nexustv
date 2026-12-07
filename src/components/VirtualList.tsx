import React, { useEffect, useRef, useState } from 'react';

interface VirtualListProps<T> {
  items: T[];
  itemHeight: number;
  overscan?: number;
  activeIndex?: number;
  className?: string;
  renderItem: (item: T, index: number) => React.ReactNode;
}

export function VirtualList<T>({ items, itemHeight, overscan = 6, activeIndex, className = '', renderItem }: VirtualListProps<T>) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [vp, setVp] = useState({ top: 0, height: 720 });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    setVp({ top: el.scrollTop, height: el.clientHeight || 720 });
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setVp({ top: el.scrollTop, height: el.clientHeight || 720 }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el || activeIndex === undefined || activeIndex < 0) return;
    const targetTop = activeIndex * itemHeight;
    if (targetTop < el.scrollTop || targetTop + itemHeight > el.scrollTop + el.clientHeight) {
      el.scrollTop = Math.max(0, targetTop - el.clientHeight / 2 + itemHeight / 2);
    }
  }, [activeIndex, itemHeight]);

  const startIdx = Math.max(0, Math.floor(vp.top / itemHeight) - overscan);
  const endIdx = Math.min(items.length, Math.ceil((vp.top + vp.height) / itemHeight) + overscan);

  return (
    <div ref={ref} onScroll={(e) => setVp({ top: e.currentTarget.scrollTop, height: e.currentTarget.clientHeight || 720 })} className={`overflow-y-auto ${className}`}>
      <div style={{ height: items.length * itemHeight, position: 'relative' }}>
        <div style={{ position: 'absolute', top: 0, left: 0, right: 0, transform: `translateY(${startIdx * itemHeight}px)` }}>
          {items.slice(startIdx, endIdx).map((item, i) => renderItem(item, startIdx + i))}
        </div>
      </div>
    </div>
  );
}
