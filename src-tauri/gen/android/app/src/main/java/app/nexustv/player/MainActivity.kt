package app.nexustv.player

import android.app.UiModeManager
import android.content.Context
import android.content.pm.ActivityInfo
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.graphics.Bitmap
import android.graphics.Color
import android.os.Bundle
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.activity.OnBackPressedCallback
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import kotlin.math.roundToInt

private const val YSP_DESKTOP_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36 Edg/126.0.0.0"

private const val YSP_INIT_JS =
  "(function(){if(window.__nexusYspInit)return;window.__nexusYspInit=true;if(typeof window.__nexusYspPure==='undefined')window.__nexusYspPure=true;var isYsp=location.hostname.indexOf('yangshipin')>=0,FB={'600001859':'cctv1','600001800':'cctv2','600001801':'cctv3','600001814':'cctv4','600001818':'cctv5','600001817':'cctv5plus','600108442':'cctv6','600004092':'cctv7','600001803':'cctv8','600004078':'cctv9','600001805':'cctv10','600001806':'cctv11','600001807':'cctv12','600001811':'cctv13','600001809':'cctv14','600001815':'cctv15','600098637':'cctv16','600001810':'cctv17'};function pidFb(p){return FB[p]?'https://tv.cctv.com/live/'+FB[p]+'/':'';}var initPid=(location.search.match(/[?&]pid=([^&]+)/)||[])[1]||'',qMode=window.__nyspQ||'',fbUrl=pidFb(initPid),lastT=-1,lastMove=Date.now(),armed=true;function bigV(){var b=null,a=0,vs=document.querySelectorAll('video');for(var i=0;i<vs.length;i++){var v=vs[i],s=(v.videoWidth||1)*(v.videoHeight||1)+v.clientWidth*v.clientHeight;if(s>a){a=s;b=v;}}return b;}function freeA(v){var ps=['transform','filter','perspective','contain','will-change','clip-path'];for(var e=v.parentElement;e&&e!==document.documentElement;e=e.parentElement){if(!e.hasAttribute('data-nysp-anc'))e.setAttribute('data-nysp-anc',e.getAttribute('style')||'');for(var i=0;i<ps.length;i++)e.style.setProperty(ps[i],'none','important');}}function findV(fn){var r=document.querySelector('#app');r=r&&r.__vue__;function w(c){if(fn(c))return c;var ch=c.\$children||[];for(var i=0;i<ch.length;i++){var x=w(ch[i]);if(x)return x;}return null;}return r?w(r):null;}function hookQ(){if(!isYsp)return null;var p=findV(function(c){return c.getLiveUrlsByVid;});if(p&&!p.__nyspHk){var raw=p.getLiveUrlsByVid;p.__nyspHk=true;p.getLiveUrlsByVid=function(pid,vid,defn,adj){return raw.call(this,pid,vid,qMode||defn||'fhd',adj===undefined?1:adj);};}return p;}function applyQ(){var p=hookQ();if(p&&qMode&&p.currDef!==qMode&&p.onChangeQuality)try{p.onChangeQuality({fn:qMode});}catch(e){}}function sync(){var s=document.getElementById('nexus-ysp-css');if(!window.__nexusYspPure){if(s)s.remove();document.querySelectorAll('video[data-nysp-live]').forEach(function(v){v.removeAttribute('data-nysp-live');});document.querySelectorAll('[data-nysp-anc]').forEach(function(e){e.setAttribute('style',e.getAttribute('data-nysp-anc')||'');e.removeAttribute('data-nysp-anc');});return;}if(!s){s=document.createElement('style');s.id='nexus-ysp-css';s.textContent='html,body{background:#000!important;overflow:hidden!important;margin:0!important}body *{visibility:hidden!important}video[data-nysp-live]{visibility:visible!important;position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;min-width:0!important;min-height:0!important;max-width:none!important;max-height:none!important;margin:0!important;padding:0!important;border:0!important;transform:none!important;z-index:2147483647!important;object-fit:contain!important;background:#000!important}';(document.head||document.documentElement).appendChild(s);}hookQ();var v=bigV();if(v){v.setAttribute('playsinline','true');v.setAttribute('webkit-playsinline','true');document.querySelectorAll('video[data-nysp-live]').forEach(function(x){if(x!==v)x.removeAttribute('data-nysp-live');});if(!v.hasAttribute('data-nysp-live'))v.setAttribute('data-nysp-live','1');freeA(v);if(v.paused)v.play().catch(function(){});if(v.videoWidth>0&&v.readyState>=2){if(armed){armed=false;v.muted=false;v.volume=1;applyQ();}if(v.currentTime!==lastT){lastT=v.currentTime;lastMove=Date.now();}}}if(isYsp&&window.__nexusYspPure&&fbUrl&&Date.now()-lastMove>16000){var t0=fbUrl;fbUrl='';lastMove=Date.now();location.replace(t0);}}window.__setNexusYspPure=function(p){window.__nexusYspPure=!!p;lastMove=Date.now();sync();};window.__nexusOfficial={setPure:window.__setNexusYspPure,setQuality:function(q){qMode=q||'';window.__nyspQ=qMode;applyQ();},tune:function(pid){fbUrl=pidFb(pid);lastMove=Date.now();armed=true;var t=isYsp?findV(function(c){return c.changeTV&&c.tabA;}):null,it=null,tb=0;if(t&&t.tabA&&t.tabB){var all=t.tabA.concat(t.tabB);for(var i=0;i<all.length;i++)if(String(all[i].pid)===String(pid)){it=all[i];tb=i<t.tabA.length?0:1;break;}}if(!it){location.replace('https://www.yangshipin.cn/tv/home?pid='+encodeURIComponent(pid));return;}hookQ();if(t.tvIndex&&String(t.tvIndex.pid)===String(pid))return;t.selectIndex=tb;t.changeTV(it);setTimeout(sync,150);}};document.addEventListener('playing',sync,true);document.addEventListener('DOMContentLoaded',sync);setInterval(sync,550);sync();})();"

class MainActivity : TauriActivity() {
  private var mainWebView: WebView? = null
  private var embeddedOfficialWebView: WebView? = null
  private var currentOfficialUrl: String = ""
  private var officialPureMode: Boolean = true
  private var immersiveActive: Boolean = false

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    runCatching {
      WindowCompat.setDecorFitsSystemWindows(window, false)
      window.decorView.setBackgroundColor(Color.parseColor("#0B0D12"))
      WindowCompat.getInsetsController(window, window.decorView)?.apply {
        isAppearanceLightStatusBars = false
        isAppearanceLightNavigationBars = false
        systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
      }
      findViewById<View?>(android.R.id.content)?.let { contentView ->
        ViewCompat.setOnApplyWindowInsetsListener(contentView) { view, windowInsets ->
          if (immersiveActive) {
            view.setPadding(0, 0, 0, 0)
          } else {
            val insets = windowInsets.getInsets(
              WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()
            )
            view.setPadding(insets.left, insets.top, insets.right, insets.bottom)
          }
          WindowInsetsCompat.CONSUMED
        }
      }
    }

    runCatching {
      onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
        override fun handleOnBackPressed() {
          val wv = mainWebView
          if (wv == null) {
            isEnabled = false
            onBackPressedDispatcher.onBackPressed()
            isEnabled = true
            return
          }
          runCatching {
            wv.evaluateJavascript("Boolean(window.__nexusBack && window.__nexusBack())") { res ->
              if (res != "true") {
                isEnabled = false
                runCatching { onBackPressedDispatcher.onBackPressed() }
                isEnabled = true
              }
            }
          }.onFailure {
            isEnabled = false
            runCatching { onBackPressedDispatcher.onBackPressed() }
            isEnabled = true
          }
        }
      })
    }
  }

  override fun onDestroy() {
    runCatching {
      embeddedOfficialWebView?.let { wv ->
        (wv.parent as? ViewGroup)?.removeView(wv)
        wv.destroy()
      }
    }
    embeddedOfficialWebView = null
    mainWebView = null
    super.onDestroy()
  }

  override fun onWebViewCreate(webView: WebView) {
    super.onWebViewCreate(webView)
    mainWebView = webView
    runCatching {
      webView.setBackgroundColor(Color.parseColor("#0B0D12"))
      webView.addJavascriptInterface(NexusAndroidBridge(), "NexusAndroid")
    }
  }

  private fun applySafeOrientation(orientation: Int) {
    runCatching { requestedOrientation = orientation }
  }

  private fun ensureEmbeddedOfficialWebView(): WebView? {
    embeddedOfficialWebView?.let { return it }
    val root = findViewById<ViewGroup?>(android.R.id.content) ?: return null
    val wv = WebView(this).apply {
      setBackgroundColor(Color.BLACK)
      visibility = View.GONE
      settings.apply {
        javaScriptEnabled = true
        domStorageEnabled = true
        databaseEnabled = true
        allowFileAccess = false
        allowContentAccess = false
        mediaPlaybackRequiresUserGesture = false
        mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
        useWideViewPort = true
        loadWithOverviewMode = true
        javaScriptCanOpenWindowsAutomatically = false
        setSupportMultipleWindows(false)
        userAgentString = YSP_DESKTOP_UA
      }
      runCatching {
        CookieManager.getInstance().setAcceptCookie(true)
        CookieManager.getInstance().setAcceptThirdPartyCookies(this, true)
      }
      webViewClient = object : WebViewClient() {
        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
          val scheme = request.url?.scheme?.lowercase() ?: return true
          return scheme != "https" && scheme != "http"
        }

        override fun onPageStarted(view: WebView, url: String?, favicon: Bitmap?) {
          super.onPageStarted(view, url, favicon)
          injectPureScript(view)
        }

        override fun onPageFinished(view: WebView, url: String?) {
          super.onPageFinished(view, url)
          injectPureScript(view)
        }
      }
      webChromeClient = WebChromeClient()
    }
    root.addView(wv, FrameLayout.LayoutParams(1, 1))
    embeddedOfficialWebView = wv
    return wv
  }

  private fun injectPureScript(wv: WebView) {
    val flag = if (officialPureMode) "true" else "false"
    runCatching {
      wv.evaluateJavascript("window.__nexusYspPure=$flag;$YSP_INIT_JS;window.__setNexusYspPure&&window.__setNexusYspPure($flag);", null)
    }
  }

  private fun updateEmbeddedBounds(wv: WebView, x: Float, y: Float, width: Float, height: Float) {
    if (width < 20f || height < 20f) {
      wv.visibility = View.GONE
      return
    }
    val d = resources.displayMetrics.density
    val lp = (wv.layoutParams as? FrameLayout.LayoutParams) ?: FrameLayout.LayoutParams(1, 1)
    val nx = (x * d).roundToInt().coerceAtLeast(0)
    val ny = (y * d).roundToInt().coerceAtLeast(0)
    val nw = (width * d).roundToInt().coerceAtLeast(1)
    val nh = (height * d).roundToInt().coerceAtLeast(1)
    if (lp.leftMargin != nx || lp.topMargin != ny || lp.width != nw || lp.height != nh) {
      lp.leftMargin = nx
      lp.topMargin = ny
      lp.width = nw
      lp.height = nh
      wv.layoutParams = lp
    }
    if (wv.visibility != View.VISIBLE) wv.visibility = View.VISIBLE
  }

  inner class NexusAndroidBridge {
    @JavascriptInterface
    fun isTvDevice(): Boolean = runCatching {
      val uiMode = getSystemService(Context.UI_MODE_SERVICE) as? UiModeManager
      uiMode?.currentModeType == Configuration.UI_MODE_TYPE_TELEVISION ||
        packageManager.hasSystemFeature(PackageManager.FEATURE_LEANBACK)
    }.getOrDefault(false)

    @JavascriptInterface
    fun setOrientation(mode: String) {
      runOnUiThread {
        val target = when (mode.lowercase()) {
          "landscape" -> ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
          "portrait" -> ActivityInfo.SCREEN_ORIENTATION_SENSOR_PORTRAIT
          else -> ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
        }
        applySafeOrientation(target)
      }
    }

    @JavascriptInterface
    fun setImmersive(fullscreen: Boolean) {
      runOnUiThread {
        runCatching {
          immersiveActive = fullscreen
          val controller = WindowCompat.getInsetsController(window, window.decorView)
          if (fullscreen) {
            window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            controller?.hide(WindowInsetsCompat.Type.systemBars())
          } else {
            window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            controller?.show(WindowInsetsCompat.Type.systemBars())
          }
          findViewById<View?>(android.R.id.content)?.let { ViewCompat.requestApplyInsets(it) }
        }
      }
    }

    @JavascriptInterface
    fun controlOfficialEmbed(
      action: String,
      url: String,
      x: Float,
      y: Float,
      width: Float,
      height: Float,
      pureMode: Boolean
    ) {
      runOnUiThread {
        runCatching {
          officialPureMode = pureMode
          if (action == "close") {
            window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            embeddedOfficialWebView?.let { wv ->
              wv.evaluateJavascript("document.querySelectorAll('video').forEach(function(v){try{v.pause()}catch(e){}})", null)
              wv.visibility = View.GONE
            }
            return@runCatching
          }
          val wv = ensureEmbeddedOfficialWebView() ?: return@runCatching
          when (action) {
            "pure" -> injectPureScript(wv)
            "quality" -> {
              val q = if (url == "hd" || url == "sd") url else "fhd"
              wv.evaluateJavascript("window.__nexusOfficial&&window.__nexusOfficial.setQuality('$q')", null)
            }
            "reload" -> wv.reload()
            "bounds" -> updateEmbeddedBounds(wv, x, y, width, height)
            else -> {
              val trimmed = url.trim()
              if (trimmed.startsWith("https://") || trimmed.startsWith("http://")) {
                window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                updateEmbeddedBounds(wv, x, y, width, height)
                val yspPfx = "https://www.yangshipin.cn/tv/home?pid="
                if (currentOfficialUrl != trimmed) {
                  val wasYsp = currentOfficialUrl.startsWith(yspPfx) && (wv.url ?: "").contains("yangshipin.cn/tv/home")
                  currentOfficialUrl = trimmed
                  if (wasYsp && trimmed.startsWith(yspPfx)) {
                    val pid = trimmed.substringAfter("pid=").substringBefore("&").replace("'", "")
                    wv.evaluateJavascript("window.__nexusOfficial?window.__nexusOfficial.tune('$pid'):location.replace('$trimmed')", null)
                    injectPureScript(wv)
                  } else {
                    wv.loadUrl(trimmed)
                  }
                } else {
                  wv.evaluateJavascript("document.querySelectorAll('video').forEach(function(v){if(v.paused)v.play().catch(function(){})})", null)
                  injectPureScript(wv)
                }
              }
            }
          }
        }
      }
    }

    @JavascriptInterface
    fun openOfficialLive(url: String, title: String) {
      controlOfficialEmbed("mount", url, 0f, 56f, 360f, 220f, true)
    }
  }
}
