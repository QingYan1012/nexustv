import type { NetworkRegion } from '../types/iptv';

const PRIVATE_IP_RE =
  /^https?:\/\/(?:127\.|10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.|0\.0\.0\.0|localhost(?::|\/|$))/i;

const IPV6_LITERAL_RE = /^https?:\/\/\[[0-9a-f:]+\]/i;

const OVERSEAS_BLOCKED_IN_CN_HOSTS = [
  'youtube.com',
  'youtu.be',
  'twitch.tv',
  'pluto.tv',
  'samsungtvplus',
  'rakuten.tv',
  'xumo.tv',
  'tubi.tv',
];

const CN_ISP_INTRANET_HINTS = [
  'chinamobile',
  'cmvideo',
  'gitv.tv',
  'ysten',
  'bestv',
  'wasu',
  'ott.',
];

/**
 * 根据国内 / 海外网络环境决定 GitHub 镜像回退顺序：
 * - 国内 (cn): gcore -> fastly -> cdn.jsdelivr -> raw.githubusercontent.com
 * - 海外 (overseas): raw.githubusercontent.com -> cdn.jsdelivr -> gcore
 */
export function buildRegionMirrors(url: string, effectiveRegion: 'cn' | 'overseas'): string[] {
  const ghMatch = url.match(
    /^https?:\/\/raw\.githubusercontent\.com\/([^/]+)\/([^/]+)\/([^/]+)\/(.+)$/,
  );
  const jsdMatch = url.match(
    /^https?:\/\/(?:gcore|fastly|cdn)\.jsdelivr\.net\/gh\/([^/]+)\/([^@]+)@([^/]+)\/(.+)$/,
  );

  if (ghMatch || jsdMatch) {
    const [, owner, repo, branch, path] = (ghMatch ?? jsdMatch)!;
    const raw = `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${path}`;
    const gcore = `https://gcore.jsdelivr.net/gh/${owner}/${repo}@${branch}/${path}`;
    const fastly = `https://fastly.jsdelivr.net/gh/${owner}/${repo}@${branch}/${path}`;
    const cdn = `https://cdn.jsdelivr.net/gh/${owner}/${repo}@${branch}/${path}`;

    return effectiveRegion === 'cn'
      ? [gcore, fastly, cdn, raw]
      : [raw, cdn, gcore, fastly];
  }

  return [url];
}

/**
 * 静态初筛：剔除内网无效 IP（除非是本地代理服务）及明显与当前网络环境不兼容的域名
 */
export function isRouteCompatibleWithRegion(
  url: string,
  effectiveRegion: 'cn' | 'overseas',
  allowLocal = false,
): boolean {
  const lower = url.trim().toLowerCase();
  if (!allowLocal && PRIVATE_IP_RE.test(lower)) return false;

  if (effectiveRegion === 'cn') {
    if (OVERSEAS_BLOCKED_IN_CN_HOSTS.some((h) => lower.includes(h))) {
      return false;
    }
  } else {
    if (CN_ISP_INTRANET_HINTS.some((h) => lower.includes(h))) {
      return false;
    }
  }
  return true;
}

export function isIpv6Literal(url: string): boolean {
  return IPV6_LITERAL_RE.test(url.trim());
}

export function resolveEffectiveRegion(
  setting: NetworkRegion,
  detected: 'cn' | 'overseas',
): 'cn' | 'overseas' {
  return setting === 'auto' ? detected : setting;
}
