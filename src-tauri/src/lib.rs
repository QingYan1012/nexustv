use flate2::read::GzDecoder;
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::io::Read;
use std::net::UdpSocket;
use std::process::{Child, Command};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Url};
#[cfg(not(target_os = "android"))]
use tauri::{Manager, WebviewUrl, WebviewWindowBuilder};
use tokio::sync::Semaphore;

static HTTP_POOL: OnceLock<reqwest::Client> = OnceLock::new();

fn client() -> &'static reqwest::Client {
    HTTP_POOL.get_or_init(|| {
        reqwest::Client::builder()
            .pool_max_idle_per_host(64)
            .tcp_nodelay(true)
            .connect_timeout(Duration::from_millis(2200))
            .timeout(Duration::from_secs(15))
            .user_agent("NexusTV/0.3.0")
            .build()
            .expect("http pool")
    })
}

#[derive(Default)]
struct ScriptProcessState(Mutex<HashMap<String, Child>>);

impl Drop for ScriptProcessState {
    fn drop(&mut self) {
        if let Ok(mut map) = self.0.lock() {
            for (_, mut c) in map.drain() {
                let _ = c.kill();
                let _ = c.wait();
            }
        }
    }
}

#[derive(Serialize, Deserialize, Clone)]
pub struct DlnaDeviceInfo {
    pub id: String,
    pub location: String,
    pub friendly_name: String,
    pub host: String,
    pub control_url: String,
}

#[derive(Serialize, Deserialize, Clone)]
pub struct ProbeResult {
    pub ok: bool,
    pub status: u16,
    pub latency_ms: u64,
}

fn escape_xml(s: &str) -> String {
    s.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;").replace('"', "&quot;").replace('\'', "&apos;")
}

async fn probe_one(url: String, ua: String) -> ProbeResult {
    let t0 = Instant::now();
    let Ok(resp) = client().get(&url).header("User-Agent", &ua).header("Range", "bytes=0-8191").timeout(Duration::from_millis(3200)).send().await else {
        return ProbeResult { ok: false, status: 0, latency_ms: t0.elapsed().as_millis() as u64 };
    };
    let status = resp.status().as_u16();
    let final_url = resp.url().clone();
    let mut ok = resp.status().is_success() || status == 206;

    if ok && url.to_ascii_lowercase().contains(".m3u8") {
        if let Ok(bytes) = resp.bytes().await {
            let text = String::from_utf8_lossy(&bytes[..bytes.len().min(8192)]);
            ok = text.contains("#EXTM3U") || text.contains("#EXT-X-");
            if ok {
                if let Some(child) = text.lines().map(str::trim).find(|l| !l.is_empty() && !l.starts_with('#')) {
                    if let Ok(hop2) = final_url.join(child) {
                        ok = client()
                            .get(hop2)
                            .header("User-Agent", &ua)
                            .header("Range", "bytes=0-2047")
                            .timeout(Duration::from_millis(2200))
                            .send()
                            .await
                            .map(|r| r.status().is_success() || r.status().as_u16() == 206)
                            .unwrap_or(false);
                    }
                }
            }
        } else {
            ok = false;
        }
    }
    ProbeResult { ok, status, latency_ms: t0.elapsed().as_millis() as u64 }
}

#[tauri::command]
async fn probe_url_native(url: String, ua: Option<String>) -> Result<ProbeResult, String> {
    Ok(probe_one(url, ua.unwrap_or_else(|| "NexusTV/0.3.0".into())).await)
}

#[tauri::command]
async fn probe_urls_batch_native(urls: Vec<String>, ua: Option<String>, concurrency: Option<usize>) -> Result<Vec<ProbeResult>, String> {
    let ua_str = ua.unwrap_or_else(|| "NexusTV/0.3.0".into());
    let sem = Arc::new(Semaphore::new(concurrency.unwrap_or(64).clamp(1, 128)));
    let tasks: Vec<_> = urls.into_iter().map(|u| {
        let (s, ua_c) = (sem.clone(), ua_str.clone());
        tokio::spawn(async move {
            let _p = s.acquire().await;
            probe_one(u, ua_c).await
        })
    }).collect();
    let mut out = Vec::with_capacity(tasks.len());
    for t in tasks {
        out.push(t.await.unwrap_or(ProbeResult { ok: false, status: 0, latency_ms: 3200 }));
    }
    Ok(out)
}

#[tauri::command]
async fn fetch_url_native(url: String) -> Result<String, String> {
    let resp = client().get(&url).send().await.map_err(|e| e.to_string())?;
    if !resp.status().is_success() {
        return Err(format!("HTTP {}", resp.status()));
    }
    let b = resp.bytes().await.map_err(|e| e.to_string())?;
    if b.len() >= 2 && b[0] == 0x1f && b[1] == 0x8b {
        let mut s = String::new();
        if GzDecoder::new(&b[..]).read_to_string(&mut s).is_ok() {
            return Ok(s);
        }
    }
    Ok(String::from_utf8_lossy(&b).into_owned())
}

#[tauri::command]
fn launch_mpv_player(url: String, title: String, user_agent: Option<String>, referrer: Option<String>) -> Result<(), String> {
    let low = url.trim().to_ascii_lowercase();
    if !(low.starts_with("http://") || low.starts_with("https://") || low.starts_with("rtmp://") || low.starts_with("rtsp://")) {
        return Err("非法流地址协议".into());
    }
    let mut cmd = Command::new("mpv");
    cmd.arg(format!("--force-media-title={}", title));
    if let Some(ua) = user_agent.filter(|s| !s.trim().is_empty()) { cmd.arg(format!("--user-agent={}", ua)); }
    if let Some(rf) = referrer.filter(|s| !s.trim().is_empty()) { cmd.arg(format!("--referrer={}", rf)); }
    cmd.arg("--").arg(&url).spawn().map(|_| ()).map_err(|e| format!("启动 mpv 失败: {}", e))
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
        let mut friendly_name = format!("DLNA 渲染器 ({})", host);
        let mut control_url = loc.clone();
        if let Ok(r) = client().get(&loc).timeout(Duration::from_millis(1500)).send().await {
            if let Ok(xml) = r.text().await {
                if let Some(n) = xml_tag(&xml, "friendlyName") { friendly_name = n; }
                if let Some(idx) = xml.find("AVTransport:") {
                    if let (Some(rel), Ok(base)) = (xml_tag(&xml[idx..], "controlURL"), Url::parse(&loc)) {
                        if let Ok(u) = base.join(&rel) { control_url = u.to_string(); }
                    }
                }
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
fn start_script_service(state: tauri::State<'_, ScriptProcessState>, id: String, command: String, args: Vec<String>) -> Result<(), String> {
    let mut map = state.0.lock().map_err(|e| e.to_string())?;
    if !map.contains_key(&id) {
        map.insert(id, Command::new(&command).args(&args).spawn().map_err(|e| format!("启动脚本失败: {}", e))?);
    }
    Ok(())
}

#[tauri::command]
fn stop_script_service(state: tauri::State<'_, ScriptProcessState>, id: String) -> Result<(), String> {
    if let Some(mut c) = state.0.lock().map_err(|e| e.to_string())?.remove(&id) {
        let _ = c.kill();
        let _ = c.wait();
    }
    Ok(())
}

#[tauri::command]
async fn open_official_webview(#[allow(unused_variables)] app: AppHandle, #[allow(unused_variables)] url: String, #[allow(unused_variables)] title: String) -> Result<(), String> {
    #[cfg(not(target_os = "android"))]
    {
        let parsed: Url = url.parse().map_err(|e| format!("无效地址: {}", e))?;
        if parsed.scheme() != "https" && parsed.scheme() != "http" { return Err("仅支持 HTTP/HTTPS".into()); }
        if let Some(w) = app.get_webview_window("official-live") {
            let _ = w.navigate(parsed);
            let _ = w.set_title(&title);
            let _ = w.set_focus();
            return Ok(());
        }
        WebviewWindowBuilder::new(&app, "official-live", WebviewUrl::External(parsed)).title(title).inner_size(1180.0, 720.0).build().map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(ScriptProcessState::default())
        .invoke_handler(tauri::generate_handler![
            probe_url_native, probe_urls_batch_native, fetch_url_native, launch_mpv_player,
            discover_dlna_devices, cast_dlna_stream, start_script_service, stop_script_service, open_official_webview
        ])
        .run(tauri::generate_context!())
        .expect("error while running NexusTV");
}
