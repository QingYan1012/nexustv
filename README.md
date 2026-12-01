# NexusTV

跨平台 IPTV 播放器（Tauri v2 + React 19 + TypeScript + Tailwind CSS v4 + HLS.js），融合 **TiviMate**、**APTV**、**IPTVnator** 的 UI 与交互设计，并集成 **StreamTV (`streamtv-sources`)** 的多路合并、智能测活与开放索引自动历寻能力。

## 核心特性

- **多端统一体验**：桌面端可折叠侧栏 + `Ctrl/Cmd + K` 全局命令面板 + 悬浮迷你播放器 + TV 10-foot 方向键焦点漫游 + 移动端底部导航与触控手势。
- **TiviMate 风格指南与 OSD**：横向 XMLTV 时间轴（实时红线 + 7 天回看）、播放中 `←` 键呼出半透明频道抽屉、`E` 节目单、`S` 换源、`I` 媒体信息，支持失败等待 3–10s 重试 3 次后再自动换源。
- **同台多路合并与 2-hop 测活**：自动归一化台名并去重合并多路源（最多 12 路），支持启动自动并发测活与 2-hop HLS 媒体段核实。
- **国内 / 海外网络环境区分**：自动识别网络环境，智能调整 GitHub/jsDelivr 镜像回退顺序，抓取时自动过滤不兼容/失效线路。
- **全网自动历寻 & 网页抓链**：内置 `index_pages.txt` 开放索引列表，自动从 HTML 索引页提取 `.m3u/.m3u8/.txt` 链接并 2-hop 测活入库。
- **更多能力**：央视频页内直连播放、点播剧集海报墙（M/L/XL）、全局 HTTP 请求头、本地脚本服务管理、DLNA 投屏、扫码遥控器、SHA-256 PIN 应用锁与 JSON 配置备份。

## 开发与测试

```bash
npm install
npm run dev      # 启动本地开发预览 (http://localhost:5173)
npm test         # 运行核心逻辑单元测试
npm run build    # TypeScript 检查与生产构建
```
