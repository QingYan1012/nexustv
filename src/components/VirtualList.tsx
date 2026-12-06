import React, { useState } from 'react';

interface VirtualListProps<T> {
  items: T[];
  itemHeight: number;
  overscan?: number;
  className?: string;
  renderItem: (item: T, index: number) => React.ReactNode;
}

export function VirtualList<T>({ items, itemHeight, overscan = 6, className = '', renderItem }: VirtualListProps<T>) {
  const [vp, setVp] = useState({ top: 0, height: 720 });
  const startIdx = Math.max(0, Math.floor(vp.top / itemHeight) - overscan);
  const endIdx = Math.min(items.length, Math.ceil((vp.top + vp.height) / itemHeight) + overscan);

  return (
    <div onScroll={(e) => setVp({ top: e.currentTarget.scrollTop, height: e.currentTarget.clientHeight || 720 })} className={`overflow-y-auto ${className}`}>
      <div style={{ height: items.length * itemHeight, position: 'relative' }}>
        <div style={{ position: 'absolute', top: 0, left: 0, right: 0, transform: `translateY(${startIdx * itemHeight}px)` }}>
          {items.slice(startIdx, endIdx).map((item, i) => renderItem(item, startIdx + i))}
        </div>
      </div>
    </div>
  );
}
