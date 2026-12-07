package app.nexustv.player

import android.app.Dialog
import android.app.UiModeManager
import android.content.Context
import android.content.pm.ActivityInfo
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.graphics.Color
import android.os.Bundle
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.LinearLayout
import android.widget.TextView
import androidx.activity.OnBackPressedCallback
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat

class MainActivity : TauriActivity() {
  private var officialDialog: Dialog? = null
  private var mainWebView: WebView? = null
  private var immersiveActive: Boolean = false

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    WindowCompat.setDecorFitsSystemWindows(window, false)
    window.decorView.setBackgroundColor(Color.parseColor("#0B0D12"))
    WindowCompat.getInsetsController(window, window.decorView).apply {
      isAppearanceLightStatusBars = false
      isAppearanceLightNavigationBars = false
      systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
    }
    val contentView = findViewById<View>(android.R.id.content)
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

    onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
      override fun handleOnBackPressed() {
        val wv = mainWebView
        if (wv == null) {
          isEnabled = false
          onBackPressedDispatcher.onBackPressed()
          isEnabled = true
          return
        }
        wv.evaluateJavascript("Boolean(window.__nexusBack && window.__nexusBack())") { res ->
          if (res != "true") {
            isEnabled = false
            onBackPressedDispatcher.onBackPressed()
            isEnabled = true
          }
        }
      }
    })
  }

  override fun onDestroy() {
    officialDialog?.dismiss()
    officialDialog = null
    mainWebView = null
    super.onDestroy()
  }

  override fun onWebViewCreate(webView: WebView) {
    super.onWebViewCreate(webView)
    mainWebView = webView
    webView.addJavascriptInterface(NexusAndroidBridge(), "NexusAndroid")
  }

  inner class NexusAndroidBridge {
    @JavascriptInterface
    fun isTvDevice(): Boolean {
      val uiMode = getSystemService(Context.UI_MODE_SERVICE) as? UiModeManager
      return uiMode?.currentModeType == Configuration.UI_MODE_TYPE_TELEVISION ||
        packageManager.hasSystemFeature(PackageManager.FEATURE_LEANBACK)
    }

    @JavascriptInterface
    fun setOrientation(mode: String) {
      runOnUiThread {
        requestedOrientation = when (mode.lowercase()) {
          "landscape" -> ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
          "portrait" -> ActivityInfo.SCREEN_ORIENTATION_SENSOR_PORTRAIT
          else -> ActivityInfo.SCREEN_ORIENTATION_FULL_USER
        }
      }
    }

    @JavascriptInterface
    fun setImmersive(fullscreen: Boolean) {
      runOnUiThread {
        immersiveActive = fullscreen
        val controller = WindowCompat.getInsetsController(window, window.decorView)
        if (fullscreen) {
          window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
          controller.hide(WindowInsetsCompat.Type.systemBars())
        } else {
          window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
          controller.show(WindowInsetsCompat.Type.systemBars())
        }
        ViewCompat.requestApplyInsets(findViewById(android.R.id.content))
      }
    }

    @JavascriptInterface
    fun openOfficialLive(url: String, title: String) {
      val trimmed = url.trim()
      if (!trimmed.startsWith("https://") && !trimmed.startsWith("http://")) return
      runOnUiThread {
        officialDialog?.dismiss()
        var dialogLandscape = false
        val dialog = Dialog(this@MainActivity, android.R.style.Theme_Black_NoTitleBar_Fullscreen)
        val root = LinearLayout(this@MainActivity).apply {
          orientation = LinearLayout.VERTICAL
          setBackgroundColor(Color.parseColor("#0B0D12"))
        }
        val bar = LinearLayout(this@MainActivity).apply {
          orientation = LinearLayout.HORIZONTAL
          gravity = Gravity.CENTER_VERTICAL
          setPadding(32, 20, 32, 20)
          setBackgroundColor(Color.parseColor("#12151E"))
          addView(TextView(this@MainActivity).apply {
            text = title
            setTextColor(Color.WHITE)
            textSize = 14f
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
          })
          addView(TextView(this@MainActivity).apply {
            text = "⟳ 横/竖屏"
            setTextColor(Color.parseColor("#38BDF8"))
            textSize = 13f
            setPadding(20, 10, 20, 10)
            setOnClickListener {
              dialogLandscape = !dialogLandscape
              requestedOrientation = if (dialogLandscape) {
                ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
              } else {
                ActivityInfo.SCREEN_ORIENTATION_FULL_USER
              }
            }
          })
          addView(TextView(this@MainActivity).apply {
            text = "✕ 关闭"
            setTextColor(Color.parseColor("#60A5FA"))
            textSize = 14f
            setPadding(20, 10, 20, 10)
            setOnClickListener { dialog.dismiss() }
          })
        }
        val liveWebView = WebView(this@MainActivity).apply {
          layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f)
          setBackgroundColor(Color.BLACK)
          settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            mediaPlaybackRequiresUserGesture = false
            mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
            useWideViewPort = true
            loadWithOverviewMode = true
            userAgentString = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36 Edg/126.0.0.0"
          }
          webViewClient = WebViewClient()
          webChromeClient = WebChromeClient()
          loadUrl(trimmed)
        }
        root.addView(bar)
        root.addView(liveWebView)
        dialog.setContentView(root)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        dialog.setOnDismissListener {
          window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
          requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_FULL_USER
          liveWebView.destroy()
          if (officialDialog === dialog) officialDialog = null
        }
        officialDialog = dialog
        dialog.show()
      }
    }
  }
}
