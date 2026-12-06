import { isPublicHttpUrl } from './networkEnv.ts';

export function extractPlaylistLinksFromHtml(html: string, baseUrl: string): string[] {
  const found = new Set<string>();
  const re = /(?:href|src)=["']([^"']+\.(?:m3u8?|txt)(?:\?[^"']*)?)["']|(https?:\/\/[^\s"'<>]+\.(?:m3u8?|txt)(?:\?[^\s"'<>]*)?)/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) {
    const raw = (m[1] ?? m[2] ?? '').trim();
    if (!raw || raw.startsWith('data:') || raw.startsWith('javascript:')) continue;
    try {
      const abs = new URL(raw, baseUrl).toString();
      if (isPublicHttpUrl(abs)) found.add(abs);
    } catch {
      // ignore invalid URL
    }
  }
  return Array.from(found);
}
