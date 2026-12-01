/**
 * 参照 streamtv-sources/sync.py：从非 GitHub 网页索引页中自动提取 .m3u / .m3u8 / .txt 订阅链接
 */
export function extractPlaylistLinksFromHtml(html: string, baseUrl: string): string[] {
  const found = new Set<string>();
  const linkRegex = /(?:href|src)=["']([^"']+\.(?:m3u8?|txt)(?:\?[^"']*)?)["']|(https?:\/\/[^\s"'<>]+\.(?:m3u8?|txt)(?:\?[^\s"'<>]*)?)/gi;

  let match: RegExpExecArray | null;
  while ((match = linkRegex.exec(html)) !== null) {
    const raw = (match[1] ?? match[2] ?? '').trim();
    if (!raw || raw.startsWith('data:') || raw.startsWith('javascript:')) continue;
    try {
      const abs = new URL(raw, baseUrl).toString();
      if (/^https?:\/\//i.test(abs)) {
        found.add(abs);
      }
    } catch {
      // ignore invalid URL
    }
  }
  return Array.from(found);
}
