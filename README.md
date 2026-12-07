# NexusTV

跨平台超轻量 IPTV 与官方直播聚合客户端（**Tauri v2 + Rust + React 19 + TypeScript + Tailwind CSS v4 + HLS.js**），全面覆盖 **Windows 桌面端**、**Android 手机端（横屏 / 竖屏自适应）** 与 **Android TV 电视 / 机顶盒大屏端（32 位 `armeabi-v7a` & 64 位 `arm64-v8a` 通用）**。

客户端默认深度联动全自动 7×24h 直播源与电子节目单源仓库 👉 **[QingYan1012/streamtv-sources](https://github.com/QingYan1012/streamtv-sources)**，开箱即享 **24,000+ 条 2-Hop 测活直播线路** 与 **39 路全网聚合 EPG 电子节目单（110,000+ 条节目预告）**。

## 📥 编译成品一键下载（GitHub Releases）

- 🚀 **最新发布页（`v0.4.0`）**：https://github.com/QingYan1012/nexustv/releases/latest
- 🪟 **Windows 10/11 64 位独立免安装单文件版 (`.exe`)**：https://github.com/QingYan1012/nexustv/releases/download/v0.4.0/NexusTV-Windows-x64-Portable.exe
- 🤖 **Android 全架构通用签名版 (`.apk`，手机横竖屏 + 32/64 位智能电视/机顶盒 + 模拟器)**：https://github.com/QingYan1012/nexustv/releases/download/v0.4.0/NexusTV-Android-Universal-Signed.apk

---

## 一、配套自动化直播源与 EPG 源仓库

- 📦 **源仓库主页**：https://github.com/QingYan1012/streamtv-sources
- ⏱️ **自动更新机制**：每 **2 小时** 全网搜寻 GitHub / GitLab / Codeberg / Gist / TVBox / 公开索引页直播源与 XMLTV 电子节目单，择优保留前 **300 个高产公开源**，经异步 **2-Hop 真实媒体分片测活**后分流打包并自动刷新 CDN。
- 📊 **实时状态元数据 (`status.json`)**：`https://gcore.jsdelivr.net/gh/QingYan1012/streamtv-sources@main/status.json`

### 1. 直播订阅源直链汇总（支持 M3U & TXT 格式）

| 分类名称 | 国内加速推荐（jsDelivr GCore CDN） | 海外 / GitHub Raw 直连 | 说明 |
| :--- | :--- | :--- | :--- |
| 🌐 **正常频道总表** | `https://gcore.jsdelivr.net/gh/QingYan1012/streamtv-sources@main/live.m3u` | `https://raw.githubusercontent.com/QingYan1012/streamtv-sources/main/live.m3u` | 全量去重频道（高码优先，已过滤 18+，另有 `live.txt`） |
| 🇨🇳 **国内高码率精选** | `https://gcore.jsdelivr.net/gh/QingYan1012/streamtv-sources@main/playlists/cn_hq.m3u` | `https://raw.githubusercontent.com/QingYan1012/streamtv-sources/main/playlists/cn_hq.m3u` | 4K / 1080P / 50fps / ≥2.5Mbps 央视与卫视高码源 |
| 🇨🇳 **国内纯 IPv4 源** | `https://gcore.jsdelivr.net/gh/QingYan1012/streamtv-sources@main/playlists/cn_ipv4.m3u` | `https://raw.githubusercontent.com/QingYan1012/streamtv-sources/main/playlists/cn_ipv4.m3u` | 剔除纯 IPv6 与海外受限域名，纯 IPv4 网络专享 |
| 🇨🇳 **国内央视频道** | `https://gcore.jsdelivr.net/gh/QingYan1012/streamtv-sources@main/playlists/cn_cctv.m3u` | `https://raw.githubusercontent.com/QingYan1012/streamtv-sources/main/playlists/cn_cctv.m3u` | CCTV-1～17 + 4K/8K + CGTN 全套高码置顶 |
| 🇨🇳 **国内地方电视** | `https://gcore.jsdelivr.net/gh/QingYan1012/streamtv-sources@main/playlists/cn_local.m3u` | `https://raw.githubusercontent.com/QingYan1012/streamtv-sources/main/playlists/cn_local.m3u` | 各省卫视 + 省市地方台 |
| 🇨🇳 **国内汇整源** | `https://gcore.jsdelivr.net/gh/QingYan1012/streamtv-sources@main/playlists/cn.m3u` | `https://raw.githubusercontent.com/QingYan1012/streamtv-sources/main/playlists/cn.m3u` | 央视 + 卫视 + 地方 + 国内三方 |
| 🇨🇳 **中文频道总汇** | `https://gcore.jsdelivr.net/gh/QingYan1012/streamtv-sources@main/playlists/zh.m3u` | `https://raw.githubusercontent.com/QingYan1012/streamtv-sources/main/playlists/zh.m3u` | 全中文频道汇总 |
| 🇨🇳 **国内三方源** | `https://gcore.jsdelivr.net/gh/QingYan1012/streamtv-sources@main/playlists/cn_third.m3u` | `https://raw.githubusercontent.com/QingYan1012/streamtv-sources/main/playlists/cn_third.m3u` | 港澳台 / 影视轮播 / 音乐 / 数字台 |
| 🇺🇸 **英语频道** | `https://gcore.jsdelivr.net/gh/QingYan1012/streamtv-sources@main/playlists/en.m3u` | `https://raw.githubusercontent.com/QingYan1012/streamtv-sources/main/playlists/en.m3u` | 海外英语频道 |
| 🇯🇵 **日语频道** | `https://gcore.jsdelivr.net/gh/QingYan1012/streamtv-sources@main/playlists/ja.m3u` | `https://raw.githubusercontent.com/QingYan1012/streamtv-sources/main/playlists/ja.m3u` | 日本语频道 |
| 🇰🇷 **韩语频道** | `https://gcore.jsdelivr.net/gh/QingYan1012/streamtv-sources@main/playlists/ko.m3u` | `https://raw.githubusercontent.com/QingYan1012/streamtv-sources/main/playlists/ko.m3u` | 韩国语频道 |
| 🌐 **其他多语种** | `https://gcore.jsdelivr.net/gh/QingYan1012/streamtv-sources@main/playlists/multi.m3u` | `https://raw.githubusercontent.com/QingYan1012/streamtv-sources/main/playlists/multi.m3u` | 多语种及国际综合频道 |

> 注：以上所有 `.m3u` 地址将后缀替换为 `.txt` 即可作为 TVBox / 影视仓 `,#genre#` 格式订阅源使用；另有备用镜像域名 `fastly.jsdelivr.net` 与 `cdn.jsdelivr.net`。

### 2. 全网聚合 EPG 电子节目单与上游清单

- 📅 **仓库全网聚合 EPG 总表（推荐）**：`https://gcore.jsdelivr.net/gh/QingYan1012/streamtv-sources@main/epg.xml.gz`
- 📅 **GitHub Raw EPG 镜像**：`https://raw.githubusercontent.com/QingYan1012/streamtv-sources/main/epg.xml.gz`
- 📋 **自动发掘公开 EPG 源清单**：`https://gcore.jsdelivr.net/gh/QingYan1012/streamtv-sources@main/epg_upstream.txt`
- 📋 **自动发掘高产直播源清单（Top 300）**：`https://gcore.jsdelivr.net/gh/QingYan1012/streamtv-sources@main/upstream.txt`

---

## 二、客户端核心特性

- **频道优先 & 单台 20 路优选聚合**：启动直达直播频道列表，同名频道自动清洗归并并按画质/延迟优选保留最高 **20 条备用线路**，播放失败自动无感切换下一路，顶栏支持 **「更新源/EPG」** 一键全量同步。
- **央视频客户端内嵌直连**：PC 端（Tauri 多视口子窗口）与 Android 端（原生内嵌 WebView 视频层）均支持在客户端界面内直接观看 **59 个央视 / CGTN / 卫视官方高清流**，突破 `CSP frame-ancestors` 限制，支持 **「纯净画面 / 原版扫码登录（解锁 4K/8K）」** 一键切换及直播频道页一键联动直达。
- **全平台深度交互优化**：
  - **Windows 桌面端**：独立单文件免安装 `.exe`（~4.2 MB），分组栏支持**鼠标滚轮横向直滑、按住拖拽平移、左右翻页按钮与一键多行展开**，内置多实例 WebView2 目录自动互斥分流、快捷键 `/` 秒搜与外部 `mpv` 播放器联动。
  - **Android 手机端（横屏 + 竖屏）**：竖屏单手即点即播 + 20 路底部抽屉（央视频页面视频置顶悬浮选台），横屏自动切换 60px 精简侧栏 + 左右双栏实时预览座舱，支持左半屏亮度/右半屏音量/上下划台触控手势与一键横竖屏切换。
  - **Android TV / 机顶盒端**：自动识别 Leanback TV 设备进入 10-foot 遥控器空间焦点模式，支持遥控器 **上下键极速换台、左右键循环秒切 20 条线路、数字键 `0–9` 频道号直达**，同时打包 `arm64-v8a` / `armeabi-v7a` / `x86_64` 三架构原生库。
- **列式压缩 EPG 引擎与扩展能力**：CSR TypedArray 列式内存索引 + 二分查找毫秒级匹配 11 万条节目单，支持 7 天时移回看（`default` / `append` / `shift` / `flussonic`）、DLNA 局域网投屏、SHA-256 PIN 应用锁与 JSON 配置备份导入导出。

---

## 三、本地开发与多端打包

### 1. 环境准备与开发测试

```bash
npm install
npm run dev      # 启动 Web 预览 (http://localhost:5173)
npm run lint     # 运行 oxlint 零警告静态检查
npm test         # 运行核心解析、EPG 性能/内存门禁与安全测试套件
```

### 2. Windows 桌面端启动与独立 `.exe` 打包

```powershell
# 启动桌面端热重载开发窗口
pwsh -ExecutionPolicy Bypass -File scripts/start-pc.ps1

# 编译打包独立单文件正式版 Windows 客户端 (输出至 src-tauri/target/release/nexustv.exe)
pwsh -ExecutionPolicy Bypass -File scripts/build-pc.ps1
```

### 3. Android 通用签名 APK 打包（支持手机 + 32/64 位电视 + 模拟器）

```powershell
# 编译打包 arm64-v8a + armeabi-v7a + x86_64 三架构 16KB 对齐签名包
# 输出至 src-tauri/gen/android/app/build/outputs/apk/universal/release/nexustv-universal-signed.apk
pwsh -ExecutionPolicy Bypass -File scripts/build-android.ps1
```

---

## 免责声明与开源协议

- 本项目为开源跨平台播放器客户端，不存储、不托管任何音视频流媒体文件；内置默认订阅链接来自公开自动化聚合仓库 [streamtv-sources](https://github.com/QingYan1012/streamtv-sources)，仅供个人学习交流与技术研究使用。
- 本仓库基于 **MIT License** 开源。
