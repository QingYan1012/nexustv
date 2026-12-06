package app.nexustv.player

import android.app.Dialog
import android.graphics.Color
import android.os.Bundle
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.LinearLayout
import android.widget.TextView
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat

class MainActivity : TauriActivity() {
  private var officialDialog: Dialog? = null

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    window.decorView.setBackgroundColor(Color.parseColor("#0B0D12"))
    WindowCompat.getInsetsController(window, window.decorView).apply {
      isAppearanceLightStatusBars = false
      isAppearanceLightNavigationBars = false
    }
    val contentView = findViewById<View>(android.R.id.content)
    ViewCompat.setOnApplyWindowInsetsListener(contentView) { view, windowInsets ->
      val insets = windowInsets.getInsets(
        WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()
      )
      view.setPadding(insets.left, insets.top, insets.right, insets.bottom)
      WindowInsetsCompat.CONSUMED
    }
  }

  override fun onDestroy() {
    officialDialog?.dismiss()
    officialDialog = null
    super.onDestroy()
  }

  override fun onWebViewCreate(webView: WebView) {
    super.onWebViewCreate(webView)
    webView.addJavascriptInterface(NexusAndroidBridge(), "NexusAndroid")
  }

  inner class NexusAndroidBridge {
    @JavascriptInterface
    fun openOfficialLive(url: String, title: String) {
      val trimmed = url.trim()
      if (!trimmed.startsWith("https://") && !trimmed.startsWith("http://")) return
      runOnUiThread {
        officialDialog?.dismiss()
        val dialog = Dialog(this@MainActivity, android.R.style.Theme_Black_NoTitleBar_Fullscreen)
        val root = LinearLayout(this@MainActivity).apply {
          orientation = LinearLayout.VERTICAL
          setBackgroundColor(Color.parseColor("#0B0D12"))
        }
        val bar = LinearLayout(this@MainActivity).apply {
          orientation = LinearLayout.HORIZONTAL
          gravity = Gravity.CENTER_VERTICAL
          setPadding(36, 24, 36, 24)
          setBackgroundColor(Color.parseColor("#12151E"))
          addView(TextView(this@MainActivity).apply {
            text = title
            setTextColor(Color.WHITE)
            textSize = 15f
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
          })
          addView(TextView(this@MainActivity).apply {
            text = "✕ 关闭"
            setTextColor(Color.parseColor("#60A5FA"))
            textSize = 14f
            setPadding(24, 10, 24, 10)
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
        dialog.setOnDismissListener {
          liveWebView.destroy()
          if (officialDialog === dialog) officialDialog = null
        }
        officialDialog = dialog
        dialog.show()
      }
    }
  }
}
