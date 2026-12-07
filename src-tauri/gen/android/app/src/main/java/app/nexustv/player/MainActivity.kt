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
  "(function(){if(window.__nexusYspInit)return;window.__nexusYspInit=true;if(typeof window.__nexusYspPure==='undefined')window.__nexusYspPure=true;function sync(){var s=document.getElementById('nexus-ysp-css');if(!window.__nexusYspPure){if(s)s.remove();document.querySelectorAll('[data-nysp-pin]').forEach(function(el){el.style.cssText='';el.removeAttribute('data-nysp-pin')});return;}if(!s){s=document.createElement('style');s.id='nexus-ysp-css';s.textContent='html,body{background:#000!important;overflow:hidden!important;margin:0!important}.header,.ysp-header,[class*=header-wrap],[class*=Header],[class*=login-mask],[class*=yspLogin],[class*=RightList],[class*=right-list],[class*=footer],.footer{display:none!important}';(document.head||document.documentElement).appendChild(s);}var v=document.querySelector('video');if(v){if(v.paused)v.play().catch(function(){});var p=v.closest('.video-player,#player,[class*=player-box],[class*=videoBox],[class*=VideoBox],[class*=tv-player]')||v.parentElement;if(p&&!p.hasAttribute('data-nysp-pin')){p.setAttribute('data-nysp-pin','1');p.style.cssText='position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;max-width:none!important;max-height:none!important;z-index:2147483000!important;background:#000!important;margin:0!important;padding:0!important';}}}window.__setNexusYspPure=function(p){window.__nexusYspPure=!!p;sync()};setInterval(sync,700);sync();})();"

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
            "reload" -> wv.reload()
            "bounds" -> updateEmbeddedBounds(wv, x, y, width, height)
            else -> {
              val trimmed = url.trim()
              if (trimmed.startsWith("https://") || trimmed.startsWith("http://")) {
                window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                updateEmbeddedBounds(wv, x, y, width, height)
                if (currentOfficialUrl != trimmed) {
                  currentOfficialUrl = trimmed
                  wv.loadUrl(trimmed)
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
