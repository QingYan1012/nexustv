use flate2::read::GzDecoder;
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::io::Read;
use std::net::UdpSocket;
#[cfg(not(any(target_os = "android", target_os = "ios")))]
use std::process::{Child, Command};
#[cfg(any(target_os = "android", target_os = "ios"))]
use std::process::Child;
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Url};
#[cfg(not(any(target_os = "android", target_os = "ios")))]
use tauri::{webview::WebviewBuilder, LogicalPosition, LogicalSize, Manager, WebviewUrl};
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
    HTTP_POOL.get_or_init(|| reqwest::Client::builder().pool_max_idle_per_host(64).tcp_nodelay(true).connect_timeout(Duration::from_millis(2200)).timeout(Duration::from_secs(15)).user_agent("NexusTV/0.5.0").build().expect("http pool"))
}

#[derive(Default)]
struct ScriptProcessState(Mutex<HashMap<String, Child>>);
impl Drop for ScriptProcessState {
    fn drop(&mut self) {
        if let Ok(mut map) = self.0.lock() { for (_, mut c) in map.drain() { let _ = c.kill(); let _ = c.wait(); } }
    }
}

#[derive(Serialize, Deserialize, Clone)]
pub struct DlnaDeviceInfo { pub id: String, pub location: String, pub friendly_name: String, pub host: String, pub control_url: String }
#[derive(Serialize, Deserialize, Clone)]
pub struct ProbeResult { pub ok: bool, pub status: u16, pub latency_ms: u64 }

fn escape_xml(s: &str) -> String { s.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;").replace('"', "&quot;").replace('\'', "&apos;") }

async fn probe_one(url: String, ua: String) -> ProbeResult {
    let t0 = Instant::now();
    let Ok(resp) = client().get(&url).header("User-Agent", &ua).header("Range", "bytes=0-8191").timeout(Duration::from_millis(3200)).send().await else {
        return ProbeResult { ok: false, status: 0, latency_ms: t0.elapsed().as_millis() as u64 };
    };
    let (status, final_url) = (resp.status().as_u16(), resp.url().clone());
    let mut ok = resp.status().is_success() || status == 206;
    if ok && url.to_ascii_lowercase().contains(".m3u8") {
        if let Ok(bytes) = resp.bytes().await {
            let text = String::from_utf8_lossy(&bytes[..bytes.len().min(8192)]);
            ok = text.contains("#EXTM3U") || text.contains("#EXT-X-");
            if ok {
                if let Some(hop2) = text.lines().map(str::trim).find(|l| !l.is_empty() && !l.starts_with('#')).and_then(|c| final_url.join(c).ok()) {
                    ok = client().get(hop2).header("User-Agent", &ua).header("Range", "bytes=0-2047").timeout(Duration::from_millis(2200)).send().await.map(|r| r.status().is_success() || r.status().as_u16() == 206).unwrap_or(false);
                }
            }
        } else { ok = false; }
    }
    ProbeResult { ok, status, latency_ms: t0.elapsed().as_millis() as u64 }
}

#[tauri::command]
async fn probe_url_native(url: String, ua: Option<String>) -> Result<ProbeResult, String> { Ok(probe_one(url, ua.unwrap_or_else(|| "NexusTV/0.5.0".into())).await) }

#[tauri::command]
async fn probe_urls_batch_native(urls: Vec<String>, ua: Option<String>, concurrency: Option<usize>) -> Result<Vec<ProbeResult>, String> {
    let (ua_str, sem) = (ua.unwrap_or_else(|| "NexusTV/0.5.0".into()), Arc::new(Semaphore::new(concurrency.unwrap_or(64).clamp(1, 128))));
    let tasks: Vec<_> = urls.into_iter().map(|u| { let (s, ua_c) = (sem.clone(), ua_str.clone()); tokio::spawn(async move { let _p = s.acquire().await; probe_one(u, ua_c).await }) }).collect();
    let mut out = Vec::with_capacity(tasks.len());
    for t in tasks { out.push(t.await.unwrap_or(ProbeResult { ok: false, status: 0, latency_ms: 3200 })); }
    Ok(out)
}

#[tauri::command]
async fn fetch_url_native(url: String) -> Result<String, String> {
    let resp = client().get(&url).send().await.map_err(|e| e.to_string())?;
    if !resp.status().is_success() { return Err(format!("HTTP {}", resp.status())); }
    let b = resp.bytes().await.map_err(|e| e.to_string())?;
    if b.len() >= 2 && b[0] == 0x1f && b[1] == 0x8b {
        let mut s = String::new();
        if GzDecoder::new(&b[..]).read_to_string(&mut s).is_ok() { return Ok(s); }
    }
    Ok(String::from_utf8_lossy(&b).into_owned())
}

#[tauri::command]
fn launch_mpv_player(#[allow(unused_variables)] url: String, #[allow(unused_variables)] title: String, #[allow(unused_variables)] user_agent: Option<String>, #[allow(unused_variables)] referrer: Option<String>) -> Result<(), String> {
    #[cfg(any(target_os = "android", target_os = "ios"))]
    { Err("移动端沙盒不支持唤起外部 MPV 进程".into()) }
    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    {
        let low = url.trim().to_ascii_lowercase();
        if !(low.starts_with("http://") || low.starts_with("https://") || low.starts_with("rtmp://") || low.starts_with("rtsp://")) { return Err("非法流地址协议".into()); }
        let ua = user_agent.filter(|s| !s.trim().is_empty());
        let rf = referrer.filter(|s| !s.trim().is_empty());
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
        let msg = "M-SEARCH * HTTP/1.1\r\nHOST: 239.255.255.250:1900\r\nMAN: \"ssdp:discover\"\r\nMX: 1\r\nST: urn:schemas-upnp-org:device:MediaRenderer:1\r\n\r\n";
        sock.send_to(msg.as_bytes(), "239.255.255.250:1900").map_err(|e| e.to_string())?;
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
    let soap_play = r#"<?xml version="1.0" encoding="utf-8"?><s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" s:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/"><s:Body><u:Play xmlns:u="urn:schemas-upnp-org:service:AVTransport:1"><InstanceID>0</InstanceID><Speed>1</Speed></u:Play></s:Body></s:Envelope>"#;
    let _ = client().post(&control_url).header("Content-Type", "text/xml; charset=\"utf-8\"").header("SOAPACTION", "\"urn:schemas-upnp-org:service:AVTransport:1#Play\"").timeout(Duration::from_secs(4)).body(soap_play).send().await;
    Ok(())
}

#[tauri::command]
fn start_script_service(#[allow(unused_variables)] state: tauri::State<'_, ScriptProcessState>, #[allow(unused_variables)] id: String, #[allow(unused_variables)] command: String, #[allow(unused_variables)] args: Vec<String>) -> Result<(), String> {
    #[cfg(any(target_os = "android", target_os = "ios"))]
    { Err("移动端沙盒不支持本地守护脚本".into()) }
    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    {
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
const YSP_INIT_JS: &str = r#"(function(){if(window.__nexusYspInit)return;window.__nexusYspInit=true;window.__nexusYspPure=true;function sync(){var s=document.getElementById('nexus-ysp-css');if(!window.__nexusYspPure){if(s)s.remove();document.querySelectorAll('[data-nysp-pin]').forEach(function(el){el.style.cssText='';el.removeAttribute('data-nysp-pin')});return;}if(!s){s=document.createElement('style');s.id='nexus-ysp-css';s.textContent='html,body{background:#000!important;overflow:hidden!important;margin:0!important}.header,.ysp-header,[class*=header-wrap],[class*=Header],[class*=login-mask],[class*=yspLogin],[class*=RightList],[class*=right-list],[class*=footer],.footer{display:none!important}';(document.head||document.documentElement).appendChild(s);}var v=document.querySelector('video');if(v){if(v.paused)v.play().catch(function(){});var p=v.closest('.video-player,#player,[class*=player-box],[class*=videoBox],[class*=VideoBox],[class*=tv-player]')||v.parentElement;if(p&&!p.hasAttribute('data-nysp-pin')){p.setAttribute('data-nysp-pin','1');p.style.cssText='position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;max-width:none!important;max-height:none!important;z-index:2147483000!important;background:#000!important;margin:0!important;padding:0!important';}}}window.__setNexusYspPure=function(p){window.__nexusYspPure=!!p;sync()};setInterval(sync,700);document.addEventListener('DOMContentLoaded',sync);})();"#;

#[tauri::command]
async fn control_official_embed(#[allow(unused_variables)] app: AppHandle, #[allow(unused_variables)] action: String, #[allow(unused_variables)] url: Option<String>, #[allow(unused_variables)] x: Option<f64>, #[allow(unused_variables)] y: Option<f64>, #[allow(unused_variables)] width: Option<f64>, #[allow(unused_variables)] height: Option<f64>, #[allow(unused_variables)] pure_mode: Option<bool>) -> Result<(), String> {
    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    {
        let (lx, ly, lw, lh, pure) = (x.unwrap_or(0.0), y.unwrap_or(0.0), width.unwrap_or(0.0), height.unwrap_or(0.0), pure_mode.unwrap_or(true));
        if let Some(wv) = app.get_webview("ysp-embed") {
            match action.as_str() {
                "close" => { let _ = wv.eval("document.querySelectorAll('video').forEach(v=>{try{v.pause()}catch(e){}})"); let _ = wv.hide(); return Ok(()); }
                "pure" => { let _ = wv.eval(format!("window.__setNexusYspPure&&window.__setNexusYspPure({})", pure)); return Ok(()); }
                "reload" => { let _ = wv.reload(); return Ok(()); }
                "bounds" => { if lw >= 20.0 && lh >= 20.0 { let _ = wv.set_position(LogicalPosition::new(lx, ly)); let _ = wv.set_size(LogicalSize::new(lw, lh)); let _ = wv.show(); } else { let _ = wv.hide(); } return Ok(()); }
                _ => {
                    let parsed: Url = url.unwrap_or_default().parse().map_err(|e| format!("无效地址: {}", e))?;
                    if parsed.scheme() != "https" && parsed.scheme() != "http" { return Err("仅支持 HTTP/HTTPS".into()); }
                    if lw >= 20.0 && lh >= 20.0 { let _ = wv.set_position(LogicalPosition::new(lx, ly)); let _ = wv.set_size(LogicalSize::new(lw, lh)); let _ = wv.show(); }
                    if wv.url().ok().as_ref() != Some(&parsed) { let _ = wv.navigate(parsed); }
                    let _ = wv.eval(format!("window.__setNexusYspPure&&window.__setNexusYspPure({})", pure));
                    return Ok(());
                }
            }
        }
        if matches!(action.as_str(), "close" | "pure" | "reload" | "bounds") { return Ok(()); }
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
        .setup(|_app| {
            #[cfg(windows)]
            if _app.get_webview_window("main").is_none() {
                let dir = WV_DIR.get_or_init(|| acquire_wv_dir(_app.path().app_local_data_dir().unwrap_or_else(|_| std::env::temp_dir().join("nexustv")))).clone();
                if let Some(cfg) = _app.config().app.windows.first() { tauri::WebviewWindowBuilder::from_config(_app, cfg)?.data_directory(dir).build()?; }
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![probe_url_native, probe_urls_batch_native, fetch_url_native, launch_mpv_player, discover_dlna_devices, cast_dlna_stream, start_script_service, stop_script_service, control_official_embed])
        .run(tauri::generate_context!())
        .expect("error while running NexusTV");
}
