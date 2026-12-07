export interface OfficialLiveChannel { label: string; pid: string; category: '央视' | 'CGTN' | '卫视' | '其他'; }

const RAW_OFFICIAL: Record<OfficialLiveChannel['category'], string> = {
  央视: 'CCTV-1 综合:600001859|CCTV-2 财经:600001800|CCTV-3 综艺:600001801|CCTV-4 中文国际（亚洲）:600001814|CCTV-5 体育:600001818|CCTV-5+ 体育赛事:600001817|CCTV-6 电影:600108442|CCTV-7 国防军事:600004092|CCTV-8 电视剧:600001803|CCTV-9 纪录:600004078|CCTV-10 科教:600001805|CCTV-11 戏曲:600001806|CCTV-12 社会与法:600001807|CCTV-13 新闻:600001811|CCTV-14 少儿:600001809|CCTV-15 音乐:600001815|CCTV-16 奥林匹克:600098637|CCTV-17 农业农村:600001810|CCTV-4K 超高清:600002264|CCTV-8K 超高清:600156816',
  CGTN: 'CGTN:600014550|CGTN 法语频道:600084704|CGTN 俄语频道:600084758|CGTN 阿拉伯语频道:600084782|CGTN 西班牙语频道:600084744|CGTN 外语纪录频道:600084781',
  卫视: '北京卫视:600002309|江苏卫视:600002521|东方卫视:600002483|浙江卫视:600002520|湖南卫视:600002475|湖北卫视:600002508|广东卫视:600002485|广西卫视:600002509|黑龙江卫视:600002498|海南卫视:600002506|重庆卫视:600002531|深圳卫视:600002481|四川卫视:600002516|河南卫视:600002525|福建东南卫视:600002484|贵州卫视:600002490|江西卫视:600002503|辽宁卫视:600002505|安徽卫视:600002532|河北卫视:600002493|山东卫视:600002513|天津卫视:600152137|吉林卫视:600190405|陕西卫视:600190400|甘肃卫视:600190408|宁夏卫视:600190737|内蒙古卫视:600190401|云南卫视:600190402|山西卫视:600190407|青海卫视:600190406|西藏卫视:600190403|新疆卫视:600152138',
  其他: '中国教育电视台1频道:600171827',
};

export const OFFICIAL_LIVE_CATALOG: OfficialLiveChannel[] = (Object.entries(RAW_OFFICIAL) as Array<[OfficialLiveChannel['category'], string]>)
  .flatMap(([category, row]) => row.split('|').map((item) => { const [label, pid] = item.split(':'); return { label, pid, category }; }));

const normOfficialKey = (s: string): string => s.toUpperCase().replace(/\s+/g, '').replace(/^CCTV-(\d+\+?|[48]K).*$/, 'CCTV$1').replace(/^CCTV(\d+\+?|[48]K).*$/, 'CCTV$1').replace(/卫视.*$/, '卫视').replace(/^东南卫视$/, '福建东南卫视');
const OFFICIAL_BY_KEY = new Map(OFFICIAL_LIVE_CATALOG.map((c) => [normOfficialKey(c.label), c]));
export const findOfficialChannel = (name: string): OfficialLiveChannel | undefined => OFFICIAL_BY_KEY.get(normOfficialKey(name));
export const officialLiveUrl = (pid: string): string => `https://www.yangshipin.cn/tv/home?pid=${encodeURIComponent(pid)}`;
