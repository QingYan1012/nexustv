use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::net::UdpSocket;
use std::process::{Child, Command};
use std::sync::Mutex;
use std::time::Duration;
use tauri::AppHandle;
#[cfg(not(target_os = "android"))]
use tauri::{Manager, WebviewUrl, WebviewWindowBuilder};

#[derive(Default)]
struct ScriptProcessState {
    children: Mutex<HashMap<String, Child>>,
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

#[tauri::command]
async fn probe_url_native(url: String, ua: Option<String>) -> Result<ProbeResult, String> {
    let started = std::time::Instant::now();
    let client = reqwest::Client::builder()
        .timeout(Duration::from_millis(3500))
        .user_agent(ua.unwrap_or_else(|| "NexusTV/0.3.0".to_string()))
        .build()
        .map_err(|e| e.to_string())?;

    let resp = match client.get(&url).send().await {
        Ok(r) => r,
        Err(_) => {
            return Ok(ProbeResult {
                ok: false,
                status: 0,
                latency_ms: started.elapsed().as_millis() as u64,
            })
        }
    };

    let status = resp.status().as_u16();
    let mut ok = resp.status().is_success();
    if ok && url.to_ascii_lowercase().contains(".m3u8") {
        if let Ok(text) = resp.text().await {
            let trimmed = text.trim_start();
            ok = trimmed.contains("#EXTM3U") || trimmed.contains("#EXT-X-");
        }
    }

    Ok(ProbeResult {
        ok,
        status,
        latency_ms: started.elapsed().as_millis() as u64,
    })
}

#[tauri::command]
async fn fetch_url_native(url: String) -> Result<String, String> {
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(15))
        .user_agent("NexusTV/0.3.0")
        .build()
        .map_err(|e| e.to_string())?;
    let resp = client.get(&url).send().await.map_err(|e| e.to_string())?;
    if !resp.status().is_success() {
        return Err(format!("HTTP {}", resp.status()));
    }
    resp.text().await.map_err(|e| e.to_string())
}

#[tauri::command]
fn launch_mpv_player(
    url: String,
    title: String,
    user_agent: Option<String>,
    referrer: Option<String>,
) -> Result<(), String> {
    let mut cmd = Command::new("mpv");
    cmd.arg(&url).arg(format!("--force-media-title={}", title));
    if let Some(ua) = user_agent {
        if !ua.trim().is_empty() {
            cmd.arg(format!("--user-agent={}", ua));
        }
    }
    if let Some(ref_url) = referrer {
        if !ref_url.trim().is_empty() {
            cmd.arg(format!("--referrer={}", ref_url));
        }
    }
    cmd.spawn()
        .map(|_| ())
        .map_err(|e| format!("启动 mpv 失败（请确认已安装 mpv 或将其加入 PATH）: {}", e))
}

#[tauri::command]
async fn discover_dlna_devices() -> Result<Vec<DlnaDeviceInfo>, String> {
    let socket = UdpSocket::bind("0.0.0.0:0").map_err(|e| e.to_string())?;
    socket
        .set_read_timeout(Some(Duration::from_millis(1800)))
        .map_err(|e| e.to_string())?;

    let msg = "M-SEARCH * HTTP/1.1\r\n\
               HOST: 239.255.255.250:1900\r\n\
               MAN: \"ssdp:discover\"\r\n\
               MX: 2\r\n\
               ST: urn:schemas-upnp-org:device:MediaRenderer:1\r\n\r\n";

    socket
        .send_to(msg.as_bytes(), "239.255.255.250:1900")
        .map_err(|e| e.to_string())?;

    let mut devices = Vec::new();
    let mut seen_locations = std::collections::HashSet::new();
    let mut buf = [0u8; 2048];

    while let Ok((len, addr)) = socket.recv_from(&mut buf) {
        let text = String::from_utf8_lossy(&buf[..len]);
        let mut location = String::new();
        for line in text.lines() {
            if line.to_ascii_lowercase().starts_with("location:") {
                location = line[9..].trim().to_string();
                break;
            }
        }
        if !location.is_empty() && seen_locations.insert(location.clone()) {
            let host = addr.ip().to_string();
            devices.push(DlnaDeviceInfo {
                id: location.clone(),
                location: location.clone(),
                friendly_name: format!("DLNA 渲染器 ({})", host),
                host,
                control_url: location,
            });
        }
    }

    Ok(devices)
}

#[tauri::command]
async fn cast_dlna_stream(control_url: String, stream_url: String, title: String) -> Result<(), String> {
    let soap_set = format!(
        r#"<?xml version="1.0" encoding="utf-8"?>
<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" s:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/">
  <s:Body>
    <u:SetAVTransportURI xmlns:u="urn:schemas-upnp-org:service:AVTransport:1">
      <InstanceID>0</InstanceID>
      <CurrentURI>{}</CurrentURI>
      <CurrentURIMetaData>&lt;DIDL-Lite xmlns="urn:schemas-upnp-org:metadata-1-0/DIDL-Lite/"&gt;&lt;item&gt;&lt;dc:title xmlns:dc="http://purl.org/dc/elements/1.1/"&gt;{}&lt;/dc:title&gt;&lt;/item&gt;&lt;/DIDL-Lite&gt;</CurrentURIMetaData>
    </u:SetAVTransportURI>
  </s:Body>
</s:Envelope>"#,
        stream_url, title
    );

    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(8))
        .build()
        .map_err(|e| e.to_string())?;

    client
        .post(&control_url)
        .header("Content-Type", "text/xml; charset=\"utf-8\"")
        .header(
            "SOAPACTION",
            "\"urn:schemas-upnp-org:service:AVTransport:1#SetAVTransportURI\"",
        )
        .body(soap_set)
        .send()
        .await
        .map_err(|e| e.to_string())?;

    Ok(())
}

#[tauri::command]
fn start_script_service(
    state: tauri::State<'_, ScriptProcessState>,
    id: String,
    command: String,
    args: Vec<String>,
) -> Result<(), String> {
    let mut map = state.children.lock().map_err(|e| e.to_string())?;
    if map.contains_key(&id) {
        return Ok(());
    }
    let child = Command::new(&command)
        .args(&args)
        .spawn()
        .map_err(|e| format!("启动脚本失败: {}", e))?;
    map.insert(id, child);
    Ok(())
}

#[tauri::command]
fn stop_script_service(state: tauri::State<'_, ScriptProcessState>, id: String) -> Result<(), String> {
    let mut map = state.children.lock().map_err(|e| e.to_string())?;
    if let Some(mut child) = map.remove(&id) {
        let _ = child.kill();
        let _ = child.wait();
    }
    Ok(())
}

#[tauri::command]
async fn open_official_webview(
    #[allow(unused_variables)] app: AppHandle,
    #[allow(unused_variables)] url: String,
    #[allow(unused_variables)] title: String,
) -> Result<(), String> {
    #[cfg(not(target_os = "android"))]
    {
        if let Some(existing) = app.get_webview_window("official-live") {
            let _ = existing.set_focus();
            return Ok(());
        }
        let parsed: tauri::Url = url.parse().map_err(|e| format!("无效地址: {}", e))?;
        WebviewWindowBuilder::new(&app, "official-live", WebviewUrl::External(parsed))
            .title(title)
            .inner_size(1180.0, 720.0)
            .build()
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(ScriptProcessState::default())
        .invoke_handler(tauri::generate_handler![
            probe_url_native,
            fetch_url_native,
            launch_mpv_player,
            discover_dlna_devices,
            cast_dlna_stream,
            start_script_service,
            stop_script_service,
            open_official_webview
        ])
        .run(tauri::generate_context!())
        .expect("error while running NexusTV Tauri application");
}
