import type { ChannelRoute, EpgProgram } from '../types/iptv';

/**
 * 解析 XMLTV 时间格式：20261201183000 +0800
 */
function parseXmltvTime(raw: string | null): number {
  if (!raw) return 0;
  const m = raw.trim().match(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(?:\s*([+-]\d{4}))?/);
  if (!m) return Date.parse(raw) || 0;
  const [, y, mo, d, h, mi, s, tz] = m;
  const isoTz = tz ? `${tz.slice(0, 3)}:${tz.slice(3)}` : 'Z';
  return Date.parse(`${y}-${mo}-${d}T${h}:${mi}:${s}${isoTz}`);
}

export function parseXmltv(xmlText: string): EpgProgram[] {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'text/xml');
  const nodes = Array.from(doc.querySelectorAll('programme'));
  const now = Date.now();
  const programs: EpgProgram[] = [];

  nodes.forEach((node, idx) => {
    const channelId = node.getAttribute('channel') || '';
    const start = parseXmltvTime(node.getAttribute('start'));
    const end = parseXmltvTime(node.getAttribute('stop'));
    if (!channelId || !start || !end) return;

    const title = node.querySelector('title')?.textContent?.trim() || '未知节目';
    const description = node.querySelector('desc')?.textContent?.trim();
    const category = node.querySelector('category')?.textContent?.trim();

    programs.push({
      id: `${channelId}-${start}-${idx}`,
      channelId,
      title,
      description,
      category,
      start,
      end,
      hasCatchup: end < now && now - start <= 7 * 24 * 3600 * 1000,
    });
  });

  return programs.sort((a, b) => a.start - b.start);
}

/**
 * 参照 StreamTV：支持 default / append / shift 三种 7 天回看 URL 拼装
 */
export function buildCatchupUrl(route: ChannelRoute, program: EpgProgram): string {
  if (!route.catchup || route.catchup === 'none') return route.url;
  const startSec = Math.floor(program.start / 1000);
  const endSec = Math.floor(program.end / 1000);
  const durationSec = Math.max(60, endSec - startSec);

  if (route.catchupSource) {
    return route.catchupSource
      .replace(/\$\{start\}/g, String(startSec))
      .replace(/\$\{end\}/g, String(endSec))
      .replace(/\$\{duration\}/g, String(durationSec));
  }

  const sep = route.url.includes('?') ? '&' : '?';
  if (route.catchup === 'append' || route.catchup === 'default') {
    return `${route.url}${sep}playseek=${startSec}-${endSec}`;
  }
  return `${route.url}${sep}timeshift=${startSec}`;
}

export function formatTimeHM(epochMs: number): string {
  const d = new Date(epochMs);
  return d.toLocaleTimeString('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}
