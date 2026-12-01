export interface OfficialLiveChannel {
  label: string;
  pid: string;
  category: '央视' | 'CGTN' | '卫视' | '其他';
}

export const OFFICIAL_LIVE_CATALOG: OfficialLiveChannel[] = [
  { label: 'CCTV-1 综合', pid: '600001859', category: '央视' },
  { label: 'CCTV-2 财经', pid: '600001800', category: '央视' },
  { label: 'CCTV-3 综艺', pid: '600001801', category: '央视' },
  { label: 'CCTV-4 中文国际（亚洲）', pid: '600001814', category: '央视' },
  { label: 'CCTV-5 体育', pid: '600001818', category: '央视' },
  { label: 'CCTV-5+ 体育赛事', pid: '600001817', category: '央视' },
  { label: 'CCTV-6 电影', pid: '600108442', category: '央视' },
  { label: 'CCTV-7 国防军事', pid: '600004092', category: '央视' },
  { label: 'CCTV-8 电视剧', pid: '600001803', category: '央视' },
  { label: 'CCTV-9 纪录', pid: '600004078', category: '央视' },
  { label: 'CCTV-10 科教', pid: '600001805', category: '央视' },
  { label: 'CCTV-11 戏曲', pid: '600001806', category: '央视' },
  { label: 'CCTV-12 社会与法', pid: '600001807', category: '央视' },
  { label: 'CCTV-13 新闻', pid: '600001811', category: '央视' },
  { label: 'CCTV-14 少儿', pid: '600001809', category: '央视' },
  { label: 'CCTV-15 音乐', pid: '600001815', category: '央视' },
  { label: 'CCTV-16 奥林匹克', pid: '600098637', category: '央视' },
  { label: 'CCTV-17 农业农村', pid: '600001810', category: '央视' },
  { label: 'CCTV-4K 超高清', pid: '600002264', category: '央视' },
  { label: 'CCTV-8K 超高清', pid: '600156816', category: '央视' },

  { label: 'CGTN', pid: '600014550', category: 'CGTN' },
  { label: 'CGTN 法语频道', pid: '600084704', category: 'CGTN' },
  { label: 'CGTN 俄语频道', pid: '600084758', category: 'CGTN' },
  { label: 'CGTN 阿拉伯语频道', pid: '600084782', category: 'CGTN' },
  { label: 'CGTN 西班牙语频道', pid: '600084744', category: 'CGTN' },
  { label: 'CGTN 外语纪录频道', pid: '600084781', category: 'CGTN' },

  { label: '北京卫视', pid: '600002309', category: '卫视' },
  { label: '江苏卫视', pid: '600002521', category: '卫视' },
  { label: '东方卫视', pid: '600002483', category: '卫视' },
  { label: '浙江卫视', pid: '600002520', category: '卫视' },
  { label: '湖南卫视', pid: '600002475', category: '卫视' },
  { label: '湖北卫视', pid: '600002508', category: '卫视' },
  { label: '广东卫视', pid: '600002485', category: '卫视' },
  { label: '广西卫视', pid: '600002509', category: '卫视' },
  { label: '黑龙江卫视', pid: '600002498', category: '卫视' },
  { label: '海南卫视', pid: '600002506', category: '卫视' },
  { label: '重庆卫视', pid: '600002531', category: '卫视' },
  { label: '深圳卫视', pid: '600002481', category: '卫视' },
  { label: '四川卫视', pid: '600002516', category: '卫视' },
  { label: '河南卫视', pid: '600002525', category: '卫视' },
  { label: '福建东南卫视', pid: '600002484', category: '卫视' },
  { label: '贵州卫视', pid: '600002490', category: '卫视' },
  { label: '江西卫视', pid: '600002503', category: '卫视' },
  { label: '辽宁卫视', pid: '600002505', category: '卫视' },
  { label: '安徽卫视', pid: '600002532', category: '卫视' },
  { label: '河北卫视', pid: '600002493', category: '卫视' },
  { label: '山东卫视', pid: '600002513', category: '卫视' },
  { label: '天津卫视', pid: '600152137', category: '卫视' },
  { label: '吉林卫视', pid: '600190405', category: '卫视' },
  { label: '陕西卫视', pid: '600190400', category: '卫视' },
  { label: '甘肃卫视', pid: '600190408', category: '卫视' },
  { label: '宁夏卫视', pid: '600190737', category: '卫视' },
  { label: '内蒙古卫视', pid: '600190401', category: '卫视' },
  { label: '云南卫视', pid: '600190402', category: '卫视' },
  { label: '山西卫视', pid: '600190407', category: '卫视' },
  { label: '青海卫视', pid: '600190406', category: '卫视' },
  { label: '西藏卫视', pid: '600190403', category: '卫视' },
  { label: '新疆卫视', pid: '600152138', category: '卫视' },

  { label: '中国教育电视台1频道', pid: '600171827', category: '其他' },
];

export function officialLiveUrl(pid: string): string {
  return `https://www.yangshipin.cn/tv/home?pid=${pid}`;
}
