-keepattributes *Annotation*,JavascriptInterface,Signature,InnerClasses,EnclosingMethod,SourceFile,LineNumberTable
-keep class app.nexustv.player.** { *; }
-keep class app.tauri.** { *; }
-keep class com.fasterxml.jackson.** { *; }
-dontwarn com.fasterxml.jackson.**
-keep class kotlin.Metadata { *; }
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
