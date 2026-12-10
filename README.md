# NexusTV

跨平台超轻量 IPTV 与官方直播聚合客户端（**Tauri v2 + Rust + React 19 + TypeScript + Tailwind CSS v4 + HLS.js**），全面覆盖 **Windows 桌面端**、**Linux 桌面端（x64 自签 `.AppImage` / `.deb` / `.rpm`）**、**iOS 移动端（iPhone / iPad 真机 `arm64` 自签 `.ipa` & 巨魔 `.tipa`）**、**Android 手机端（横屏 / 竖屏自适应）** 与 **Android TV 电视 / 机顶盒大屏端（32 位 `armeabi-v7a` & 64 位 `arm64-v8a` 通用）**。

客户端默认深度联动全自动 7×24h 直播源与电子节目单源仓库 👉 **[QingYan1012/streamtv-sources](https://github.com/QingYan1012/streamtv-sources)**，开箱即享 **27,000+ 条 2-Hop 测活直播线路** 与 **全网聚合 EPG 电子节目单（110,000+ 条节目预告）**。

## 📥 编译成品一键下载（GitHub Releases · 全端自签版）

- 🚀 **最新发布页（`v0.6.0`）**：https://github.com/QingYan1012/nexustv/releases/latest
- 🐧 **Linux 64 位免安装通用自签版 (`.AppImage`)**：https://github.com/QingYan1012/nexustv/releases/download/v0.6.0/NexusTV-Linux-x64-SelfSigned.AppImage
- 🐧 **Linux Ubuntu / Debian / Mint / Deepin / UOS 内嵌 GPG 自签版 (`.deb`)**：https://github.com/QingYan1012/nexustv/releases/download/v0.6.0/NexusTV-Linux-x64-SelfSigned.deb
- 🐧 **Linux Fedora / RHEL / Rocky / openSUSE 内嵌 GPG 自签版 (`.rpm`)**：https://github.com/QingYan1012/nexustv/releases/download/v0.6.0/NexusTV-Linux-x64-SelfSigned.rpm
- 🍎 **iOS (iPhone / iPad `arm64`) 通用自签版 (`.ipa`，支持 AltStore / SideStore / Sideloadly / 爱思助手 / 越狱直装)**：https://github.com/QingYan1012/nexustv/releases/download/v0.6.0/NexusTV-iOS-arm64-SelfSigned.ipa
- 🍎 **iOS TrollStore 2（巨魔商店）免签永久直装版 (`.tipa`)**：https://github.com/QingYan1012/nexustv/releases/download/v0.6.0/NexusTV-iOS-TrollStore-SelfSigned.tipa
- 🪟 **Windows 10/11 64 位独立免安装单文件版 (`.exe`)**：https://github.com/QingYan1012/nexustv/releases/download/v0.6.0/NexusTV-Windows-x64-Portable.exe
- 🤖 **Android 全架构通用签名版 (`.apk`，手机横竖屏 + 32/64 位智能电视/机顶盒 + 模拟器)**：https://github.com/QingYan1012/nexustv/releases/download/v0.6.0/NexusTV-Android-Universal-Signed.apk

---

## 一、配套自动化直播源与 EPG 源仓库

- 📦 **源仓库主页**：https://github.com/QingYan1012/streamtv-sources
- 🖥️ **在线频道监控 · 31 省分省源 · 扫码推源 · M3U ⇄ TXT 工具门户**：https://qingyan1012.github.io/streamtv-sources/
- ⏱️ **自动更新机制**：每 **6 小时** 全网搜寻 GitHub / GitLab / Codeberg / Gist / TVBox / 公开索引页直播源与 XMLTV 电子节目单，择优保留前 **300 个高产公开源**，经异步 **2-Hop 真实媒体分片测活**后分流打包并自动刷新 CDN。
- 📊 **实时状态元数据 (`status.json`)**：`https://gcore.jsdelivr.net/gh/QingYan1012/streamtv-sources@main/status.json`

### 1. 直播订阅源直链汇总（支持 M3U & TXT 格式）

| 分类名称 | 国内加速推荐（jsDelivr GCore CDN） | 海外 / GitHub Raw 直连 | 说明 |
| :--- | :--- | :--- | :--- |
| 🌐 **正常频道总表** | `https://gcore.jsdelivr.net/gh/QingYan1012/streamtv-sources@main/live.m3u` | `https://raw.githubusercontent.com/QingYan1012/streamtv-sources/main/live.m3u` | 全量去重频道（高码优先，已过滤 18+，另有 `live.txt`） |
| ⚡ **电视盒子秒开精选** | `https://gcore.jsdelivr.net/gh/QingYan1012/streamtv-sources@main/playlists/cn_lite.m3u` | `https://raw.githubusercontent.com/QingYan1012/streamtv-sources/main/playlists/cn_lite.m3u` | 央视 + 34 省卫视 + 精选港澳台模板定序，零杂台秒加载 |
| 🇨🇳 **国内高码率精选** | `https://gcore.jsdelivr.net/gh/QingYan1012/streamtv-sources@main/playlists/cn_hq.m3u` | `https://raw.githubusercontent.com/QingYan1012/streamtv-sources/main/playlists/cn_hq.m3u` | SPS 比特流校验 4K / 1080P / 50fps / ≥2.5Mbps 高码源 |
| 🇨🇳 **国内纯 IPv4 源** | `https://gcore.jsdelivr.net/gh/QingYan1012/streamtv-sources@main/playlists/cn_ipv4.m3u` | `https://raw.githubusercontent.com/QingYan1012/streamtv-sources/main/playlists/cn_ipv4.m3u` | 剔除纯 IPv6 与海外受限域名，纯 IPv4 网络专享 |
| 🚀 **国内纯 IPv6 高速源** | `https://gcore.jsdelivr.net/gh/QingYan1012/streamtv-sources@main/playlists/cn_ipv6.m3u` | `https://raw.githubusercontent.com/QingYan1012/streamtv-sources/main/playlists/cn_ipv6.m3u` | 家庭宽带 / 5G / 教育网原生 IPv6 骨干直连专享 |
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

- **三层互补源架构 & 内置 Rust 组播转单播网关 (`v0.6.0`)**：支持将订阅源分级为 **Tier 1 内网白名单置顶 > Tier 2 主力源 > Tier 3 应急兜底**（在家优先锁死内网零卡顿组播/单播，出门离家自动毫秒级滑落公网源）；Rust 内核自带 **`udp://` / `rtp://` 组播转 HTTP 单播网关**（自动剥离 RTP 头 + 45s 周期补发 IGMP 防 Snooping 断流），亦可自定义外部软路由 `udpxy` / `rtp2httpd` 地址。
- **多画面同屏 · FSR 超分去隔行 · 本地 DVR 录像 (`v0.6.0`)**：全屏播放器内置 **2 分屏 / 4 分屏同屏看球**（点击画面秒切音频焦点）、**FSR 1.0 边缘自适应超分 & 去隔行增强开关**、**零转码即时 TS/HLS 录像**，横向时间轴电子节目单支持点击未开播节目 **一键预约 DVR 录像**；桌面端支持**直接拖入 `.m3u/.txt` 文件或 `Ctrl+V` 粘贴流地址即刻起播**，以及**局域网手机扫码推源**。
- **频道优先 & 单台 20 路优选聚合**：启动直达直播频道列表，同名频道自动清洗归并并按画质/延迟优选保留最高 **20 条备用线路**，播放失败自动无感切换下一路，顶栏支持 **「更新源/EPG」** 一键全量同步。
- **央视频客户端内嵌直连**：PC 端（Tauri 多视口子窗口）与 Android 端（原生内嵌 WebView 视频层）均支持在客户端界面内直接观看 **59 个央视 / CGTN / 卫视官方高清流**，突破 `CSP frame-ancestors` 限制，支持 **「纯净画面 / 原版扫码登录（解锁 4K/8K）」** 一键切换及直播频道页一键联动直达。
- **全平台深度交互优化**：
  - **Windows 桌面端**：独立单文件免安装 `.exe`（~4.2 MB），分组栏支持**鼠标滚轮横向直滑、按住拖拽平移、左右翻页按钮与一键多行展开**，内置多实例 WebView2 目录自动互斥分流、快捷键 `/` 秒搜与外部 `mpv` 播放器联动。
  - **Linux 桌面端（GPG + X.509 自签）**：提供 `.AppImage` / `.deb`（内嵌 `_gpgorigin` 自签）/ `.rpm`（内嵌 `rpmsign` 自签），自动检测 Wayland / NVIDIA 驱动注入 WebKitGTK DMABUF 防黑屏保护，内置 `mpv` / `celluloid` / `vlc` 多后端自动发现与 GStreamer 全格式解码依赖声明。
  - **iOS 移动端（iPhone / iPad 真机自签）**：采用 Apple 原生硬件加速 HLS 解码 + Objective-C 原生双 `WKWebView` 桥接层（客户端内直连 59 路央视频 + 扫码登录 4K/8K），全面支持 **AirPlay 隔空播放、WebKit 画中画 (PiP)、防自动锁屏、灵动岛/横竖屏安全区、系统文件分享面板备份导出、HTTP 明文直播流 ATS 放行与局域网 DLNA 投屏**，提供 `ldid` + X.509 自签 `.ipa` 与巨魔 `.tipa` 双格式。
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

### 4. Linux 桌面端打包与密码学自签（`.deb` / `.rpm` / `.AppImage`）

```bash
# 一键安装依赖、编译打包并生成 RSA-4096 GPG + X.509 自签包（输出至 release-artifacts/linux/）
bash scripts/build-linux.sh --install-deps

# 客户端验签示例
gpg --import nexustv-linux-selfsign-pubkey.asc
gpg --verify SHA256SUMS-Linux.txt.asc SHA256SUMS-Linux.txt
```

### 5. iOS 真机打包与自签（`.ipa` / 巨魔 `.tipa`）

```bash
# macOS + Xcode 环境免付费开发者账号一键编译 arm64 真机包并完成 ldid + X.509 自签（输出至 release-artifacts/ios/）
bash scripts/build-ios.sh

# 也支持对已有 .app / .ipa 使用个人/企业 .p12 + .mobileprovision 自定义重签
IOS_P12_BASE64="..." IOS_P12_PASSWORD="..." IOS_MOBILEPROVISION_BASE64="..." \
  bash scripts/sign-ios.sh release-artifacts/ios/NexusTV-iOS-arm64-SelfSigned.ipa
```
- **iOS 安装方式**：
  - **TrollStore 2（巨魔商店）**：下载 `NexusTV-iOS-TrollStore-SelfSigned.tipa`，分享至 TrollStore 一键免签永久安装。
  - **未越狱普通设备（AltStore / SideStore / Sideloadly / 爱思助手）**：导入 `NexusTV-iOS-arm64-SelfSigned.ipa`，使用个人免费 Apple ID 自动重签安装（首次打开前往「设置 → 通用 → VPN 与设备管理」信任证书即可）。

---

## 免责声明与开源协议

- 本项目为开源跨平台播放器客户端，不存储、不托管任何音视频流媒体文件；内置默认订阅链接来自公开自动化聚合仓库 [streamtv-sources](https://github.com/QingYan1012/streamtv-sources)，仅供个人学习交流与技术研究使用。
- 本仓库基于 **MIT License** 开源。
