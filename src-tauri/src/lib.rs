use flate2::read::GzDecoder;
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet, VecDeque};
use std::io::{Read, Write};
use std::net::{Ipv4Addr, SocketAddrV4, TcpListener, TcpStream, UdpSocket};
#[cfg(not(any(target_os = "android", target_os = "ios")))]
use std::process::{Child, Command};
#[cfg(any(target_os = "android", target_os = "ios"))]
use std::process::Child;
use std::sync::{atomic::{AtomicBool, Ordering}, Arc, Mutex, OnceLock};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Manager, Url};
#[cfg(not(any(target_os = "android", target_os = "ios")))]
use tauri::{webview::WebviewBuilder, LogicalPosition, LogicalSize, WebviewUrl};
use tokio::sync::Semaphore;
#[cfg(windows)]
use std::{fs::OpenOptions, os::windows::fs::OpenOptionsExt, path::PathBuf};

#[cfg(windows)]
static WV_DIR: OnceLock<PathBuf> = OnceLock::new();
#[cfg(windows)]
fn acquire_wv_dir(base: PathBuf) -> PathBuf {
    let prefix = if cfg!(debug_assertions) { "wv2-dev" } else { "wv2-prod" };
    for idx in 0..8 {
        let dir = base.join(if idx == 0 { prefix.to_string() } else { format!("{}-{}", prefix, idx) });
        if std::fs::create_dir_all(&dir).is_ok() {
            if let Ok(f) = OpenOptions::new().create(true).write(true).share_mode(0).open(dir.join(".instance.lock")) { Box::leak(Box::new(f)); return dir; }
        }
    }
    base.join(format!("{}-{}", prefix, std::process::id()))
}

static HTTP_POOL: OnceLock<reqwest::Client> = OnceLock::new();
fn client() -> &'static reqwest::Client {
    HTTP_POOL.get_or_init(|| reqwest::Client::builder().pool_max_idle_per_host(64).tcp_nodelay(true).connect_timeout(Duration::from_millis(2200)).timeout(Duration::from_secs(15)).user_agent("NexusTV/0.6.0").build().expect("http pool"))
}
#[derive(Default)]
struct ScriptProcessState(Mutex<HashMap<String, Child>>);
impl Drop for ScriptProcessState { fn drop(&mut self) { if let Ok(mut map) = self.0.lock() { for (_, mut c) in map.drain() { let _ = c.kill(); let _ = c.wait(); } } } }
#[derive(Default)]
struct DvrState(Mutex<HashMap<String, (Arc<AtomicBool>, DvrRecordInfo)>>);
#[derive(Serialize, Deserialize, Clone)]
pub struct DlnaDeviceInfo { pub id: String, pub location: String, pub friendly_name: String, pub host: String, pub control_url: String }
#[derive(Serialize, Deserialize, Clone)]
pub struct ProbeResult { pub ok: bool, pub status: u16, pub latency_ms: u64 }
#[derive(Serialize, Deserialize, Clone)]
pub struct GatewayInfo { pub port: u16, pub lan_ip: String, pub base_url: String, pub lan_url: String }
#[derive(Serialize, Deserialize, Clone)]
pub struct LanPushItem { pub kind: String, pub name: String, pub url: String }
#[derive(Serialize, Deserialize, Clone)]
pub struct DvrRecordInfo { pub id: String, pub title: String, pub path: String, pub size_bytes: u64, pub active: bool, pub started_at: u64 }
static GATEWAY: OnceLock<GatewayInfo> = OnceLock::new();
static LAN_QUEUE: OnceLock<Mutex<Vec<LanPushItem>>> = OnceLock::new();
const LAN_PUSH_HTML: &str = r#"<!doctype html><html lang="zh"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>NexusTV 扫码推源</title><style>body{font-family:system-ui,sans-serif;background:#0b101b;color:#e8eefc;padding:20px;max-width:460px;margin:0 auto}h2{font-size:18px;margin-bottom:12px}input{width:100%;box-sizing:border-box;padding:11px;margin-bottom:10px;border-radius:10px;border:1px solid #28385e;background:#131b2e;color:#fff}button{width:100%;padding:12px;border-radius:10px;border:0;font-weight:700;margin-bottom:8px;cursor:pointer}.p{background:#2563eb;color:#fff}.g{background:#059669;color:#fff}#m{font-size:13px;color:#6ee7b7;margin-top:8px}</style></head><body><h2>📱 NexusTV 局域网扫码推源</h2><input id="n" placeholder="频道或订阅源名称 (可选)"><input id="u" placeholder="粘贴 M3U/TXT 订阅链接 或 单条 m3u8/rtp 流地址"><button class="p" onclick="s('play')">▶ 立即在电视/电脑端起播</button><button class="g" onclick="s('source')">📥 推送添加为订阅源</button><div id="m"></div><script>async function s(k){const u=document.getElementById('u').value.trim(),n=document.getElementById('n').value.trim();if(!u)return;const r=await fetch('/push',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind:k,name:n||'手机扫码推送',url:u})});document.getElementById('m').textContent=r.ok?'✅ 已推送至 NexusTV！':'❌ 推送失败';}</script></body></html>"#;

fn strip_rtp_payload(pkt: &[u8]) -> &[u8] {
    if pkt.is_empty() || pkt[0] == 0x47 || pkt.len() < 16 || (pkt[0] >> 6) != 2 { return pkt; }
    let mut off = 12 + ((pkt[0] & 0x0F) as usize) * 4;
    if (pkt[0] & 0x10) != 0 && pkt.len() >= off + 4 { off += 4 + (u16::from_be_bytes([pkt[off + 2], pkt[off + 3]]) as usize) * 4; }
    if off < pkt.len() && pkt[off] == 0x47 { &pkt[off..] } else { pkt }
}

fn is_allowed_proxy_url(u: &Url) -> bool {
    let h = u.host_str().unwrap_or("").trim_matches(['[', ']']).to_ascii_lowercase();
    matches!(u.scheme(), "http" | "https") && !h.is_empty() && !matches!(h.as_str(), "localhost" | "0.0.0.0" | "::1") && !h.starts_with("127.") && !h.starts_with("169.254.")
}
fn wrap_proxy_url(raw: &str, base: &Url, gw: &str, ua: &str, rf: &str) -> String {
    let Ok(abs) = base.join(raw.trim()) else { return raw.to_string(); };
    if !is_allowed_proxy_url(&abs) { return raw.to_string(); }
    let Ok(mut u) = Url::parse(&format!("{}/proxy", gw)) else { return raw.to_string(); };
    { let mut qp = u.query_pairs_mut(); qp.append_pair("url", abs.as_str()); if !ua.is_empty() { qp.append_pair("ua", ua); } if !rf.is_empty() { qp.append_pair("ref", rf); } }
    u.to_string()
}
fn handle_gateway_conn(mut stream: TcpStream, port: u16) {
    let _ = (stream.set_nodelay(true), stream.set_read_timeout(Some(Duration::from_secs(3))), stream.set_write_timeout(Some(Duration::from_secs(10))));
    let (is_local, mut buf) = (stream.peer_addr().map(|a| a.ip().is_loopback()).unwrap_or(false), [0u8; 8192]);
    let Ok(n) = stream.read(&mut buf) else { return; };
    if n == 0 { return; }
    let req = String::from_utf8_lossy(&buf[..n]);
    let mut parts = req.lines().next().unwrap_or("").split_whitespace();
    let (method, path) = (parts.next().unwrap_or(""), parts.next().unwrap_or("/"));
    if method == "OPTIONS" {
        let _ = stream.write_all(b"HTTP/1.1 204 No Content\r\nAccess-Control-Allow-Origin: *\r\nAccess-Control-Allow-Headers: *\r\n\r\n");
    } else if method == "GET" && path.starts_with("/proxy?") {
        if !is_local { let _ = stream.write_all(b"HTTP/1.1 403 Forbidden\r\n\r\n"); return; }
        let Ok(pu) = Url::parse(&format!("http://127.0.0.1{}", path)) else { let _ = stream.write_all(b"HTTP/1.1 400 Bad Request\r\n\r\n"); return; };
        let (mut target, mut ua, mut rf) = (String::new(), String::from("NexusTV/0.6.0"), String::new());
        for (k, v) in pu.query_pairs() { match k.as_ref() { "url" => target = v.into_owned(), "ua" if !v.is_empty() => ua = v.into_owned(), "ref" => rf = v.into_owned(), _ => {} } }
        let Ok(tu) = Url::parse(&target) else { let _ = stream.write_all(b"HTTP/1.1 400 Bad Request\r\n\r\n"); return; };
        if !is_allowed_proxy_url(&tu) { let _ = stream.write_all(b"HTTP/1.1 403 Forbidden\r\n\r\n"); return; }
        let (range, gw) = (req.lines().find(|l| l.to_ascii_lowercase().starts_with("range:")).map(|l| l[6..].trim().to_string()), format!("http://127.0.0.1:{}", port));
        tauri::async_runtime::block_on(async move {
            let mut rb = client().get(tu).header("User-Agent", &ua).timeout(Duration::from_secs(3600));
            if !rf.is_empty() { rb = rb.header("Referer", &rf); }
            if let Some(ref rg) = range { rb = rb.header("Range", rg); }
            let Ok(mut resp) = rb.send().await else { let _ = stream.write_all(b"HTTP/1.1 502 Bad Gateway\r\nAccess-Control-Allow-Origin: *\r\n\r\n"); return; };
            if !is_allowed_proxy_url(resp.url()) { let _ = stream.write_all(b"HTTP/1.1 403 Forbidden\r\nAccess-Control-Allow-Origin: *\r\n\r\n"); return; }
            let (code, final_u, ct, cr) = (resp.status().as_u16(), resp.url().clone(), resp.headers().get("content-type").and_then(|v| v.to_str().ok()).unwrap_or("").to_string(), resp.headers().get("content-range").and_then(|v| v.to_str().ok()).map(str::to_string));
            let first = resp.chunk().await.ok().flatten().unwrap_or_default();
            let is_gz = first.len() >= 2 && first[0] == 0x1f && first[1] == 0x8b;
            if (200..300).contains(&code) && (first.strip_prefix(b"\xef\xbb\xbf").unwrap_or(&first).trim_ascii_start().starts_with(b"#EXTM3U") || (is_gz && final_u.path().to_ascii_lowercase().ends_with(".m3u8"))) {
                let (mut raw, mut txt) = (first.to_vec(), String::new());
                while let Ok(Some(c)) = resp.chunk().await { if raw.len() + c.len() > 2_097_152 { break; } raw.extend_from_slice(&c); }
                if is_gz { let _ = GzDecoder::new(&raw[..]).read_to_string(&mut txt); } else { txt = String::from_utf8_lossy(&raw).into_owned(); }
                let out = if txt.contains("#EXT-X-") || txt.contains("#EXTINF:") {
                    txt.lines().map(|line| {
                        let t = line.trim();
                        if t.is_empty() { String::new() } else if t.starts_with('#') {
                            if let Some(i) = line.find("URI=\"") { if let Some(j) = line[i + 5..].find('"') { return format!("{}URI=\"{}\"{}", &line[..i], wrap_proxy_url(&line[i + 5..i + 5 + j], &final_u, &gw, &ua, &rf), &line[i + 6 + j..]); } }
                            line.to_string()
                        } else { wrap_proxy_url(t, &final_u, &gw, &ua, &rf) }
                    }).collect::<Vec<_>>().join("\n")
                } else { txt };
                let _ = stream.write_all(format!("HTTP/1.1 200 OK\r\nContent-Type: application/vnd.apple.mpegurl\r\nAccess-Control-Allow-Origin: *\r\nCache-Control: no-store\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}", out.len(), out).as_bytes());
            } else {
                let (reason, ctype, cr_hdr) = (if code == 206 { "Partial Content" } else if (200..300).contains(&code) { "OK" } else { "Upstream Error" }, if ct.is_empty() { "video/mp2t" } else { &ct }, cr.map(|v| format!("Content-Range: {}\r\n", v)).unwrap_or_default());
                if stream.write_all(format!("HTTP/1.1 {} {}\r\nContent-Type: {}\r\n{}Access-Control-Allow-Origin: *\r\nAccess-Control-Expose-Headers: Content-Range\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n", code, reason, ctype, cr_hdr).as_bytes()).is_err() { return; }
                if !first.is_empty() && stream.write_all(&first).is_err() { return; }
                while let Ok(Some(c)) = resp.chunk().await { if stream.write_all(&c).is_err() { break; } }
            }
        });
    } else if method == "POST" && path.starts_with("/push") {
        if let Some(body) = req.split("\r\n\r\n").nth(1) {
            if let Ok(item) = serde_json::from_str::<LanPushItem>(body.trim_matches(char::from(0))) {
                if let Ok(mut q) = LAN_QUEUE.get_or_init(|| Mutex::new(Vec::new())).lock() { if q.len() < 32 { q.push(item); } }
            }
        }
        let _ = stream.write_all(b"HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nAccess-Control-Allow-Origin: *\r\n\r\n{\"ok\":true}");
    } else if let Some(addr_str) = path.strip_prefix("/udp/").or_else(|| path.strip_prefix("/rtp/")) {
        let clean = addr_str.trim_start_matches('@').split('?').next().unwrap_or("");
        let Ok(sa) = clean.parse::<SocketAddrV4>() else { let _ = stream.write_all(b"HTTP/1.1 400 Bad Request\r\n\r\n"); return; };
        if !sa.ip().is_multicast() { let _ = stream.write_all(b"HTTP/1.1 403 Forbidden\r\n\r\n"); return; }
        let Ok(udp) = UdpSocket::bind(SocketAddrV4::new(Ipv4Addr::UNSPECIFIED, sa.port())) else { let _ = stream.write_all(b"HTTP/1.1 502 Bad Gateway\r\n\r\n"); return; };
        let _ = udp.set_read_timeout(Some(Duration::from_millis(1500)));
        if udp.join_multicast_v4(sa.ip(), &Ipv4Addr::UNSPECIFIED).is_err() { return; }
        if stream.write_all(b"HTTP/1.1 200 OK\r\nContent-Type: video/mp2t\r\nAccess-Control-Allow-Origin: *\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n").is_err() { return; }
        let (mut rbuf, mut last_igmp, mut idle) = ([0u8; 2048], Instant::now(), 0u8);
        loop {
            if last_igmp.elapsed() >= Duration::from_secs(45) {
                let _ = udp.leave_multicast_v4(sa.ip(), &Ipv4Addr::UNSPECIFIED);
                let _ = udp.join_multicast_v4(sa.ip(), &Ipv4Addr::UNSPECIFIED);
                last_igmp = Instant::now();
            }
            match udp.recv(&mut rbuf) {
                Ok(sz) if sz > 0 => { idle = 0; if stream.write_all(strip_rtp_payload(&rbuf[..sz])).is_err() { break; } }
                _ => { idle += 1; if idle > 6 || stream.write_all(&[]).is_err() { break; } }
            }
        }
        let _ = udp.leave_multicast_v4(sa.ip(), &Ipv4Addr::UNSPECIFIED);
    } else {
        let resp = format!("HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\n\r\n{}", LAN_PUSH_HTML.len(), LAN_PUSH_HTML);
        let _ = stream.write_all(resp.as_bytes());
    }
}

fn ensure_gateway() -> GatewayInfo {
    GATEWAY.get_or_init(|| {
        let lan_ip = UdpSocket::bind("0.0.0.0:0").and_then(|s| { s.connect("223.5.5.5:53")?; s.local_addr() }).map(|a| a.ip().to_string()).unwrap_or_else(|_| "127.0.0.1".into());
        let listener = TcpListener::bind("0.0.0.0:0").expect("gateway bind");
        let port = listener.local_addr().map(|a| a.port()).unwrap_or(0);
        std::thread::spawn(move || { for conn in listener.incoming().flatten() { std::thread::spawn(move || handle_gateway_conn(conn, port)); } });
        GatewayInfo { port, lan_ip: lan_ip.clone(), base_url: format!("http://127.0.0.1:{}", port), lan_url: format!("http://{}:{}", lan_ip, port) }
    }).clone()
}

#[tauri::command]
fn get_gateway_info() -> Result<GatewayInfo, String> { Ok(ensure_gateway()) }
#[tauri::command]
fn poll_lan_pushes() -> Result<Vec<LanPushItem>, String> { Ok(std::mem::take(&mut *LAN_QUEUE.get_or_init(|| Mutex::new(Vec::new())).lock().map_err(|e| e.to_string())?)) }
#[tauri::command]
async fn start_dvr_recording(app: AppHandle, state: tauri::State<'_, DvrState>, id: String, title: String, url: String) -> Result<DvrRecordInfo, String> {
    let rec_dir = app.path().download_dir().or_else(|_| app.path().app_local_data_dir()).unwrap_or_else(|_| std::env::temp_dir()).join("NexusTV-Recordings");
    std::fs::create_dir_all(&rec_dir).map_err(|e| e.to_string())?;
    let safe: String = title.chars().map(|c| if c.is_alphanumeric() || c == '-' || c == '_' { c } else { '_' }).take(40).collect();
    let ts = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0);
    let out_path = rec_dir.join(format!("{}_{}.ts", if safe.is_empty() { "live" } else { &safe }, ts));
    let info = DvrRecordInfo { id: id.clone(), title, path: out_path.to_string_lossy().into_owned(), size_bytes: 0, active: true, started_at: ts };
    let flag = Arc::new(AtomicBool::new(true));
    if let Ok(mut m) = state.0.lock() { if let Some((old, _)) = m.remove(&id) { old.store(false, Ordering::Relaxed); } m.insert(id.clone(), (flag.clone(), info.clone())); }
    let (flag_c, path_c) = (flag, out_path);
    tokio::spawn(async move {
        let Ok(mut file) = std::fs::File::create(&path_c) else { return; };
        if url.to_ascii_lowercase().contains(".m3u8") {
            let mut seen = VecDeque::with_capacity(64);
            while flag_c.load(Ordering::Relaxed) {
                if let Ok(r) = client().get(&url).timeout(Duration::from_secs(6)).send().await {
                    let base = r.url().clone();
                    if let Ok(txt) = r.text().await {
                        for seg_u in txt.lines().map(str::trim).filter(|l| !l.is_empty() && !l.starts_with('#')).filter_map(|l| base.join(l).ok()).map(|u| u.to_string()) {
                            if !flag_c.load(Ordering::Relaxed) { break; }
                            if !seen.contains(&seg_u) {
                                if seen.len() >= 64 { seen.pop_front(); }
                                seen.push_back(seg_u.clone());
                                if let Ok(sr) = client().get(&seg_u).timeout(Duration::from_secs(8)).send().await { if let Ok(b) = sr.bytes().await { let _ = file.write_all(&b); } }
                            }
                        }
                    }
                }
                tokio::time::sleep(Duration::from_millis(1500)).await;
            }
        } else if let Ok(mut resp) = client().get(&url).timeout(Duration::from_secs(3600 * 6)).send().await {
            while flag_c.load(Ordering::Relaxed) {
                match resp.chunk().await { Ok(Some(c)) => { if file.write_all(&c).is_err() { break; } } _ => break }
            }
        }
    });
    Ok(info)
}

#[tauri::command]
fn stop_dvr_recording(state: tauri::State<'_, DvrState>, id: String) -> Result<Option<DvrRecordInfo>, String> {
    Ok(state.0.lock().map_err(|e| e.to_string())?.remove(&id).map(|(flag, mut info)| {
        flag.store(false, Ordering::Relaxed); info.active = false; info.size_bytes = std::fs::metadata(&info.path).map(|md| md.len()).unwrap_or(0); info
    }))
}
#[tauri::command]
fn list_dvr_recordings(app: AppHandle) -> Result<Vec<DvrRecordInfo>, String> {
    let (rec_dir, mut out) = (app.path().download_dir().or_else(|_| app.path().app_local_data_dir()).unwrap_or_else(|_| std::env::temp_dir()).join("NexusTV-Recordings"), Vec::new());
    if let Ok(rd) = std::fs::read_dir(rec_dir) {
        for ent in rd.flatten() {
            let p = ent.path();
            if p.extension().and_then(|s| s.to_str()) == Some("ts") {
                let nm = p.file_stem().and_then(|s| s.to_str()).unwrap_or("rec").to_string();
                out.push(DvrRecordInfo { id: nm.clone(), title: nm, path: p.to_string_lossy().into_owned(), size_bytes: ent.metadata().ok().map(|m| m.len()).unwrap_or(0), active: false, started_at: 0 });
            }
        }
    }
    out.sort_by(|a, b| b.path.cmp(&a.path));
    Ok(out)
}
fn escape_xml(s: &str) -> String { s.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;").replace('"', "&quot;").replace('\'', "&apos;") }
async fn probe_one(url: String, ua: String) -> ProbeResult {
    let (t0, is_hls) = (Instant::now(), url.to_ascii_lowercase().contains(".m3u8"));
    let mut rb = client().get(&url).header("User-Agent", &ua).timeout(Duration::from_millis(3200));
    if !is_hls { rb = rb.header("Range", "bytes=0-8191"); }
    let Ok(resp) = rb.send().await else { return ProbeResult { ok: false, status: 0, latency_ms: t0.elapsed().as_millis() as u64 }; };
    let (status, final_url, mut ok) = (resp.status().as_u16(), resp.url().clone(), resp.status().is_success() || resp.status().as_u16() == 206);
    if ok && is_hls {
        if let Ok(bytes) = resp.bytes().await {
            let text = String::from_utf8_lossy(&bytes[..bytes.len().min(16384)]);
            ok = text.contains("#EXTM3U") || text.contains("#EXT-X-");
            let pick = if text.contains("#EXT-X-STREAM-INF") { text.lines().map(str::trim).find(|l| !l.is_empty() && !l.starts_with('#')) } else { text.lines().rev().map(str::trim).find(|l| !l.is_empty() && !l.starts_with('#')) };
            if ok { if let Some(hop2) = pick.and_then(|c| final_url.join(c).ok()) { ok = client().get(hop2).header("User-Agent", &ua).header("Range", "bytes=0-2047").timeout(Duration::from_millis(2400)).send().await.map(|r| r.status().is_success() || matches!(r.status().as_u16(), 206 | 416)).unwrap_or(false); } }
        } else { ok = false; }
    }
    ProbeResult { ok, status, latency_ms: t0.elapsed().as_millis() as u64 }
}
#[tauri::command]
async fn probe_url_native(url: String, ua: Option<String>) -> Result<ProbeResult, String> { Ok(probe_one(url, ua.unwrap_or_else(|| "NexusTV/0.6.0".into())).await) }
#[tauri::command]
async fn probe_urls_batch_native(urls: Vec<String>, ua: Option<String>, concurrency: Option<usize>) -> Result<Vec<ProbeResult>, String> {
    let (ua_str, sem, mut hsems) = (ua.unwrap_or_else(|| "NexusTV/0.6.0".into()), Arc::new(Semaphore::new(concurrency.unwrap_or(48).clamp(1, 96))), HashMap::<String, Arc<Semaphore>>::new());
    let tasks: Vec<_> = urls.into_iter().map(|u| {
        let hs = hsems.entry(Url::parse(&u).ok().and_then(|p| p.host_str().map(str::to_ascii_lowercase)).unwrap_or_default()).or_insert_with(|| Arc::new(Semaphore::new(2))).clone();
        let (s, ua_c) = (sem.clone(), ua_str.clone());
        tokio::spawn(async move { let (_g, _hg) = (s.acquire().await, hs.acquire().await); probe_one(u, ua_c).await })
    }).collect();
    let mut out = Vec::with_capacity(tasks.len());
    for t in tasks { out.push(t.await.unwrap_or(ProbeResult { ok: false, status: 0, latency_ms: 3200 })); }
    Ok(out)
}
#[tauri::command]
async fn fetch_url_native(url: String) -> Result<String, String> {
    let resp = client().get(&url).send().await.map_err(|e| e.to_string())?;
    if !resp.status().is_success() { return Err(format!("HTTP {}", resp.status())); }
    let b = resp.bytes().await.map_err(|e| e.to_string())?;
    if b.len() >= 2 && b[0] == 0x1f && b[1] == 0x8b { let mut s = String::new(); if GzDecoder::new(&b[..]).read_to_string(&mut s).is_ok() { return Ok(s); } }
    Ok(String::from_utf8_lossy(&b).into_owned())
}

#[tauri::command]
fn launch_mpv_player(#[allow(unused_variables)] url: String, #[allow(unused_variables)] title: String, #[allow(unused_variables)] user_agent: Option<String>, #[allow(unused_variables)] referrer: Option<String>) -> Result<(), String> {
    #[cfg(any(target_os = "android", target_os = "ios"))] { Err("移动端沙盒不支持唤起外部 MPV 进程".into()) }
    #[cfg(not(any(target_os = "android", target_os = "ios")))] {
        let low = url.trim().to_ascii_lowercase();
        if !["http://", "https://", "rtmp://", "rtsp://", "udp://", "rtp://"].iter().any(|p| low.starts_with(p)) { return Err("非法流地址协议".into()); }
        let (ua, rf) = (user_agent.filter(|s| !s.trim().is_empty()), referrer.filter(|s| !s.trim().is_empty()));
        for bin in ["mpv", "celluloid", "vlc"] {
            let mut cmd = Command::new(bin);
            if bin == "mpv" {
                cmd.arg(format!("--force-media-title={}", title));
                if let Some(ref u) = ua { cmd.arg(format!("--user-agent={}", u)); }
                if let Some(ref r) = rf { cmd.arg(format!("--referrer={}", r)); }
                cmd.arg("--").arg(&url);
            } else if bin == "vlc" {
                cmd.arg(format!("--meta-title={}", title));
                if let Some(ref u) = ua { cmd.arg(format!(":http-user-agent={}", u)); }
                if let Some(ref r) = rf { cmd.arg(format!(":http-referrer={}", r)); }
                cmd.arg(&url);
            } else { cmd.arg(&url); }
            if cmd.spawn().is_ok() { return Ok(()); }
        }
        Err("未检测到 mpv / celluloid / vlc 外部播放器".into())
    }
}
fn xml_tag(xml: &str, tag: &str) -> Option<String> {
    let (o, c) = (format!("<{}>", tag), format!("</{}>", tag));
    let i = xml.find(&o)? + o.len();
    Some(xml[i..xml[i..].find(&c)? + i].trim().to_string())
}
#[tauri::command]
async fn discover_dlna_devices() -> Result<Vec<DlnaDeviceInfo>, String> {
    let locs = tokio::task::spawn_blocking(|| -> Result<Vec<(String, String)>, String> {
        let sock = UdpSocket::bind("0.0.0.0:0").map_err(|e| e.to_string())?;
        sock.set_read_timeout(Some(Duration::from_millis(1400))).map_err(|e| e.to_string())?;
        sock.send_to(b"M-SEARCH * HTTP/1.1\r\nHOST: 239.255.255.250:1900\r\nMAN: \"ssdp:discover\"\r\nMX: 1\r\nST: urn:schemas-upnp-org:device:MediaRenderer:1\r\n\r\n", "239.255.255.250:1900").map_err(|e| e.to_string())?;
        let (mut seen, mut out, mut buf) = (HashSet::new(), Vec::new(), [0u8; 2048]);
        while let Ok((n, addr)) = sock.recv_from(&mut buf) {
            if let Some(loc) = String::from_utf8_lossy(&buf[..n]).lines().find(|l| l.to_ascii_lowercase().starts_with("location:")).map(|l| l[9..].trim().to_string()) {
                if !loc.is_empty() && seen.insert(loc.clone()) { out.push((loc, addr.ip().to_string())); }
            }
        }
        Ok(out)
    }).await.map_err(|e| e.to_string())??;
    let mut devs = Vec::new();
    for (loc, host) in locs {
        let (mut friendly_name, mut control_url) = (format!("DLNA 渲染器 ({})", host), loc.clone());
        if let Ok(r) = client().get(&loc).timeout(Duration::from_millis(1500)).send().await {
            if let Ok(xml) = r.text().await {
                if let Some(n) = xml_tag(&xml, "friendlyName") { friendly_name = n; }
                if let Some(u) = xml.find("AVTransport:").and_then(|idx| xml_tag(&xml[idx..], "controlURL")).and_then(|rel| Url::parse(&loc).ok()?.join(&rel).ok()) { control_url = u.to_string(); }
            }
        }
        devs.push(DlnaDeviceInfo { id: loc.clone(), location: loc, friendly_name, host, control_url });
    }
    Ok(devs)
}
#[tauri::command]
async fn cast_dlna_stream(control_url: String, stream_url: String, title: String) -> Result<(), String> {
    let didl = escape_xml(&format!(r#"<DIDL-Lite xmlns="urn:schemas-upnp-org:metadata-1-0/DIDL-Lite/"><item id="0" parentID="-1" restricted="1"><dc:title xmlns:dc="http://purl.org/dc/elements/1.1/">{}</dc:title></item></DIDL-Lite>"#, escape_xml(&title)));
    let soap_set = format!(r#"<?xml version="1.0" encoding="utf-8"?><s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" s:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/"><s:Body><u:SetAVTransportURI xmlns:u="urn:schemas-upnp-org:service:AVTransport:1"><InstanceID>0</InstanceID><CurrentURI>{}</CurrentURI><CurrentURIMetaData>{}</CurrentURIMetaData></u:SetAVTransportURI></s:Body></s:Envelope>"#, escape_xml(&stream_url), didl);
    client().post(&control_url).header("Content-Type", "text/xml; charset=\"utf-8\"").header("SOAPACTION", "\"urn:schemas-upnp-org:service:AVTransport:1#SetAVTransportURI\"").timeout(Duration::from_secs(6)).body(soap_set).send().await.map_err(|e| e.to_string())?;
    let _ = client().post(&control_url).header("Content-Type", "text/xml; charset=\"utf-8\"").header("SOAPACTION", "\"urn:schemas-upnp-org:service:AVTransport:1#Play\"").timeout(Duration::from_secs(4)).body(r#"<?xml version="1.0" encoding="utf-8"?><s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" s:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/"><s:Body><u:Play xmlns:u="urn:schemas-upnp-org:service:AVTransport:1"><InstanceID>0</InstanceID><Speed>1</Speed></u:Play></s:Body></s:Envelope>"#).send().await;
    Ok(())
}
#[tauri::command]
fn start_script_service(#[allow(unused_variables)] state: tauri::State<'_, ScriptProcessState>, #[allow(unused_variables)] id: String, #[allow(unused_variables)] command: String, #[allow(unused_variables)] args: Vec<String>) -> Result<(), String> {
    #[cfg(any(target_os = "android", target_os = "ios"))] { Err("移动端沙盒不支持本地守护脚本".into()) }
    #[cfg(not(any(target_os = "android", target_os = "ios")))] {
        let mut map = state.0.lock().map_err(|e| e.to_string())?;
        if !map.contains_key(&id) { map.insert(id, Command::new(&command).args(&args).spawn().map_err(|e| format!("启动脚本失败: {}", e))?); }
        Ok(())
    }
}
#[tauri::command]
fn stop_script_service(state: tauri::State<'_, ScriptProcessState>, id: String) -> Result<(), String> {
    if let Some(mut c) = state.0.lock().map_err(|e| e.to_string())?.remove(&id) { let _ = c.kill(); let _ = c.wait(); }
    Ok(())
}

#[cfg(not(any(target_os = "android", target_os = "ios")))]
const YSP_UA: &str = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36 Edg/126.0.0.0";
#[cfg(not(any(target_os = "android", target_os = "ios")))]
const YSP_INIT_JS: &str = r#"(function(){if(window.__nexusYspInit)return;window.__nexusYspInit=true;if(typeof window.__nexusYspPure==='undefined')window.__nexusYspPure=true;var isYsp=location.hostname.indexOf('yangshipin')>=0,FB={'600001859':'cctv1','600001800':'cctv2','600001801':'cctv3','600001814':'cctv4','600001818':'cctv5','600001817':'cctv5plus','600108442':'cctv6','600004092':'cctv7','600001803':'cctv8','600004078':'cctv9','600001805':'cctv10','600001806':'cctv11','600001807':'cctv12','600001811':'cctv13','600001809':'cctv14','600001815':'cctv15','600098637':'cctv16','600001810':'cctv17'};function pidFb(p){return FB[p]?'https://tv.cctv.com/live/'+FB[p]+'/':'';}var initPid=(location.search.match(/[?&]pid=([^&]+)/)||[])[1]||'',qMode=window.__nyspQ||'',fbUrl=pidFb(initPid),lastT=-1,lastMove=Date.now(),armed=true;function bigV(){var b=null,a=0,vs=document.querySelectorAll('video');for(var i=0;i<vs.length;i++){var v=vs[i],s=(v.videoWidth||1)*(v.videoHeight||1)+v.clientWidth*v.clientHeight;if(s>a){a=s;b=v;}}return b;}function freeA(v){var ps=['transform','filter','perspective','contain','will-change','clip-path'];for(var e=v.parentElement;e&&e!==document.documentElement;e=e.parentElement){if(!e.hasAttribute('data-nysp-anc'))e.setAttribute('data-nysp-anc',e.getAttribute('style')||'');for(var i=0;i<ps.length;i++)e.style.setProperty(ps[i],'none','important');}}function findV(fn){var r=document.querySelector('#app');r=r&&r.__vue__;function w(c){if(fn(c))return c;var ch=c.$children||[];for(var i=0;i<ch.length;i++){var x=w(ch[i]);if(x)return x;}return null;}return r?w(r):null;}function hookQ(){if(!isYsp)return null;var p=findV(function(c){return c.getLiveUrlsByVid;});if(p&&!p.__nyspHk){var raw=p.getLiveUrlsByVid;p.__nyspHk=true;p.getLiveUrlsByVid=function(pid,vid,defn,adj){return raw.call(this,pid,vid,qMode||defn||'fhd',adj===undefined?1:adj);};}return p;}function applyQ(){var p=hookQ();if(p&&qMode&&p.currDef!==qMode&&p.onChangeQuality)try{p.onChangeQuality({fn:qMode});}catch(e){}}function sync(){var s=document.getElementById('nexus-ysp-css');if(!window.__nexusYspPure){if(s)s.remove();document.querySelectorAll('video[data-nysp-live]').forEach(function(v){v.removeAttribute('data-nysp-live');});document.querySelectorAll('[data-nysp-anc]').forEach(function(e){e.setAttribute('style',e.getAttribute('data-nysp-anc')||'');e.removeAttribute('data-nysp-anc');});return;}if(!s){s=document.createElement('style');s.id='nexus-ysp-css';s.textContent='html,body{background:#000!important;overflow:hidden!important;margin:0!important}body *{visibility:hidden!important}video[data-nysp-live]{visibility:visible!important;position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;min-width:0!important;min-height:0!important;max-width:none!important;max-height:none!important;margin:0!important;padding:0!important;border:0!important;transform:none!important;z-index:2147483647!important;object-fit:contain!important;background:#000!important}';(document.head||document.documentElement).appendChild(s);}hookQ();var v=bigV();if(v){v.setAttribute('playsinline','true');v.setAttribute('webkit-playsinline','true');document.querySelectorAll('video[data-nysp-live]').forEach(function(x){if(x!==v)x.removeAttribute('data-nysp-live');});if(!v.hasAttribute('data-nysp-live'))v.setAttribute('data-nysp-live','1');freeA(v);if(v.paused)v.play().catch(function(){});if(v.videoWidth>0&&v.readyState>=2){if(armed){armed=false;v.muted=false;v.volume=1;applyQ();}if(v.currentTime!==lastT){lastT=v.currentTime;lastMove=Date.now();}}}if(isYsp&&window.__nexusYspPure&&fbUrl&&Date.now()-lastMove>16000){var t0=fbUrl;fbUrl='';lastMove=Date.now();location.replace(t0);}}window.__setNexusYspPure=function(p){window.__nexusYspPure=!!p;lastMove=Date.now();sync();};window.__nexusOfficial={setPure:window.__setNexusYspPure,setQuality:function(q){qMode=q||'';window.__nyspQ=qMode;applyQ();},tune:function(pid){fbUrl=pidFb(pid);lastMove=Date.now();armed=true;var t=isYsp?findV(function(c){return c.changeTV&&c.tabA;}):null,it=null,tb=0;if(t&&t.tabA&&t.tabB){var all=t.tabA.concat(t.tabB);for(var i=0;i<all.length;i++)if(String(all[i].pid)===String(pid)){it=all[i];tb=i<t.tabA.length?0:1;break;}}if(!it){location.replace('https://www.yangshipin.cn/tv/home?pid='+encodeURIComponent(pid));return;}hookQ();if(t.tvIndex&&String(t.tvIndex.pid)===String(pid))return;t.selectIndex=tb;t.changeTV(it);setTimeout(sync,150);}};document.addEventListener('playing',sync,true);document.addEventListener('DOMContentLoaded',sync);setInterval(sync,550);sync();})();"#;

#[tauri::command]
async fn control_official_embed(#[allow(unused_variables)] app: AppHandle, #[allow(unused_variables)] action: String, #[allow(unused_variables)] url: Option<String>, #[allow(unused_variables)] x: Option<f64>, #[allow(unused_variables)] y: Option<f64>, #[allow(unused_variables)] width: Option<f64>, #[allow(unused_variables)] height: Option<f64>, #[allow(unused_variables)] pure_mode: Option<bool>) -> Result<(), String> {
    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    {
        let (lx, ly, lw, lh, pure) = (x.unwrap_or(0.0), y.unwrap_or(0.0), width.unwrap_or(0.0), height.unwrap_or(0.0), pure_mode.unwrap_or(true));
        if let Some(wv) = app.get_webview("ysp-embed") {
            match action.as_str() {
                "close" => { let _ = wv.eval("document.querySelectorAll('video').forEach(v=>{try{v.pause()}catch(e){}})"); let _ = wv.hide(); return Ok(()); }
                "pure" => { let _ = wv.eval(format!("window.__setNexusYspPure&&window.__setNexusYspPure({})", pure)); return Ok(()); }
                "quality" => { let q = match url.as_deref() { Some("hd") => "hd", Some("sd") => "sd", _ => "fhd" }; let _ = wv.eval(format!("window.__nexusOfficial&&window.__nexusOfficial.setQuality('{}')", q)); return Ok(()); }
                "reload" => { let _ = wv.reload(); return Ok(()); }
                "bounds" => { if lw >= 20.0 && lh >= 20.0 { let _ = wv.set_position(LogicalPosition::new(lx, ly)); let _ = wv.set_size(LogicalSize::new(lw, lh)); let _ = wv.show(); } else { let _ = wv.hide(); } return Ok(()); }
                _ => {
                    let parsed: Url = url.unwrap_or_default().parse().map_err(|e| format!("无效地址: {}", e))?;
                    if parsed.scheme() != "https" && parsed.scheme() != "http" { return Err("仅支持 HTTP/HTTPS".into()); }
                    if lw >= 20.0 && lh >= 20.0 { let _ = wv.set_position(LogicalPosition::new(lx, ly)); let _ = wv.set_size(LogicalSize::new(lw, lh)); let _ = wv.show(); }
                    let cur_u = wv.url().ok();
                    let new_pid = if parsed.host_str() == Some("www.yangshipin.cn") && parsed.path() == "/tv/home" { parsed.query_pairs().find(|(k, _)| k == "pid").map(|(_, v)| v.into_owned()) } else { None };
                    if cur_u.as_ref().map(|u| u.host_str() == Some("www.yangshipin.cn") && u.path() == "/tv/home").unwrap_or(false) && new_pid.is_some() {
                        if cur_u.as_ref() != Some(&parsed) { let pid = new_pid.unwrap().replace('\'', ""); let _ = wv.eval(format!("window.__nexusOfficial?window.__nexusOfficial.tune('{}'):location.replace('{}')", pid, parsed)); }
                    } else if cur_u.as_ref() != Some(&parsed) { let _ = wv.navigate(parsed); }
                    let _ = wv.eval(format!("window.__setNexusYspPure&&window.__setNexusYspPure({})", pure));
                    return Ok(());
                }
            }
        }
        if matches!(action.as_str(), "close" | "pure" | "quality" | "reload" | "bounds") { return Ok(()); }
        let parsed: Url = url.unwrap_or_default().parse().map_err(|e| format!("无效地址: {}", e))?;
        if parsed.scheme() != "https" && parsed.scheme() != "http" { return Err("仅支持 HTTP/HTTPS".into()); }
        let main_win = app.get_window("main").ok_or_else(|| "主窗口未就绪".to_string())?;
        let builder = WebviewBuilder::new("ysp-embed", WebviewUrl::External(parsed)).user_agent(YSP_UA).initialization_script(YSP_INIT_JS).on_navigation(|u| matches!(u.scheme(), "https" | "http" | "about"));
        #[cfg(windows)]
        let builder = if let Some(d) = WV_DIR.get() { builder.data_directory(d.clone()) } else { builder };
        let wv = main_win.add_child(builder, LogicalPosition::new(lx, ly), LogicalSize::new(lw.max(100.0), lh.max(100.0))).map_err(|e| e.to_string())?;
        if lw < 20.0 || lh < 20.0 { let _ = wv.hide(); }
        let _ = wv.eval(format!("window.__setNexusYspPure&&window.__setNexusYspPure({})", pure));
    }
    Ok(())
}

#[cfg_attr(any(target_os = "android", target_os = "ios"), tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(ScriptProcessState::default())
        .manage(DvrState::default())
        .setup(|_app| {
            let _ = ensure_gateway();
            #[cfg(windows)]
            if _app.get_webview_window("main").is_none() {
                let dir = WV_DIR.get_or_init(|| acquire_wv_dir(_app.path().app_local_data_dir().unwrap_or_else(|_| std::env::temp_dir().join("nexustv")))).clone();
                if let Some(cfg) = _app.config().app.windows.first() { tauri::WebviewWindowBuilder::from_config(_app, cfg)?.data_directory(dir).build()?; }
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![probe_url_native, probe_urls_batch_native, fetch_url_native, launch_mpv_player, discover_dlna_devices, cast_dlna_stream, start_script_service, stop_script_service, control_official_embed, get_gateway_info, poll_lan_pushes, start_dvr_recording, stop_dvr_recording, list_dvr_recordings])
        .run(tauri::generate_context!())
        .expect("error while running NexusTV");
}
