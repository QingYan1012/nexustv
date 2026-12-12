#import <Foundation/Foundation.h>
#import <UIKit/UIKit.h>
#import <WebKit/WebKit.h>

static NSString *const kNexusYspUA = @"Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15";
static NSString *const kNexusYspJS = @"(function(){if(window.__nexusYspInit)return;window.__nexusYspInit=true;if(typeof window.__nexusYspPure==='undefined')window.__nexusYspPure=true;var isYsp=location.hostname.indexOf('yangshipin')>=0,FB={'600001859':'cctv1','600001800':'cctv2','600001801':'cctv3','600001814':'cctv4','600001818':'cctv5','600001817':'cctv5plus','600108442':'cctv6','600004092':'cctv7','600001803':'cctv8','600004078':'cctv9','600001805':'cctv10','600001806':'cctv11','600001807':'cctv12','600001811':'cctv13','600001809':'cctv14','600001815':'cctv15','600098637':'cctv16','600001810':'cctv17'};function pidFb(p){return FB[p]?'https://tv.cctv.com/live/'+FB[p]+'/':'';}var initPid=(location.search.match(/[?&]pid=([^&]+)/)||[])[1]||'',qMode=window.__nyspQ||'',fbUrl=pidFb(initPid),lastT=-1,lastMove=Date.now(),armed=true;function bigV(){var b=null,a=0,vs=document.querySelectorAll('video');for(var i=0;i<vs.length;i++){var v=vs[i],s=(v.videoWidth||1)*(v.videoHeight||1)+v.clientWidth*v.clientHeight;if(s>a){a=s;b=v;}}return b;}function freeA(v){var ps=['transform','filter','perspective','contain','will-change','clip-path'];for(var e=v.parentElement;e&&e!==document.documentElement;e=e.parentElement){if(!e.hasAttribute('data-nysp-anc'))e.setAttribute('data-nysp-anc',e.getAttribute('style')||'');for(var i=0;i<ps.length;i++)e.style.setProperty(ps[i],'none','important');}}function findV(fn){var r=document.querySelector('#app');r=r&&r.__vue__;function w(c){if(fn(c))return c;var ch=c.$children||[];for(var i=0;i<ch.length;i++){var x=w(ch[i]);if(x)return x;}return null;}return r?w(r):null;}function hookQ(){if(!isYsp)return null;var p=findV(function(c){return c.getLiveUrlsByVid;});if(p&&!p.__nyspHk){var raw=p.getLiveUrlsByVid;p.__nyspHk=true;p.getLiveUrlsByVid=function(pid,vid,defn,adj){return raw.call(this,pid,vid,qMode||defn||'fhd',adj===undefined?1:adj);};}return p;}function applyQ(){var p=hookQ();if(p&&qMode&&p.currDef!==qMode&&p.onChangeQuality)try{p.onChangeQuality({fn:qMode});}catch(e){}}function sync(){var s=document.getElementById('nexus-ysp-css');if(!window.__nexusYspPure){if(s)s.remove();document.querySelectorAll('video[data-nysp-live]').forEach(function(v){v.removeAttribute('data-nysp-live');});document.querySelectorAll('[data-nysp-anc]').forEach(function(e){e.setAttribute('style',e.getAttribute('data-nysp-anc')||'');e.removeAttribute('data-nysp-anc');});return;}if(!s){s=document.createElement('style');s.id='nexus-ysp-css';s.textContent='html,body{background:#000!important;overflow:hidden!important;margin:0!important}body *{visibility:hidden!important}video[data-nysp-live]{visibility:visible!important;position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;min-width:0!important;min-height:0!important;max-width:none!important;max-height:none!important;margin:0!important;padding:0!important;border:0!important;transform:none!important;z-index:2147483647!important;object-fit:contain!important;background:#000!important}';(document.head||document.documentElement).appendChild(s);}hookQ();var v=bigV();if(v){v.setAttribute('playsinline','true');v.setAttribute('webkit-playsinline','true');document.querySelectorAll('video[data-nysp-live]').forEach(function(x){if(x!==v)x.removeAttribute('data-nysp-live');});if(!v.hasAttribute('data-nysp-live'))v.setAttribute('data-nysp-live','1');freeA(v);if(v.paused)v.play().catch(function(){});if(v.videoWidth>0&&v.readyState>=2){if(armed){armed=false;v.muted=false;v.volume=1;applyQ();}if(v.currentTime!==lastT){lastT=v.currentTime;lastMove=Date.now();}}}if(isYsp&&window.__nexusYspPure&&fbUrl&&Date.now()-lastMove>16000){var t0=fbUrl;fbUrl='';lastMove=Date.now();location.replace(t0);}}window.__setNexusYspPure=function(p){window.__nexusYspPure=!!p;lastMove=Date.now();sync();};window.__nexusOfficial={setPure:window.__setNexusYspPure,setQuality:function(q){qMode=q||'';window.__nyspQ=qMode;applyQ();},tune:function(pid){fbUrl=pidFb(pid);lastMove=Date.now();armed=true;var t=isYsp?findV(function(c){return c.changeTV&&c.tabA;}):null,it=null,tb=0;if(t&&t.tabA&&t.tabB){var all=t.tabA.concat(t.tabB);for(var i=0;i<all.length;i++)if(String(all[i].pid)===String(pid)){it=all[i];tb=i<t.tabA.length?0:1;break;}}if(!it){location.replace('https://www.yangshipin.cn/tv/home?pid='+encodeURIComponent(pid));return;}hookQ();if(t.tvIndex&&String(t.tvIndex.pid)===String(pid))return;t.selectIndex=tb;t.changeTV(it);setTimeout(sync,150);}};document.addEventListener('playing',sync,true);document.addEventListener('DOMContentLoaded',sync);setInterval(sync,550);sync();})();";
static NSString *const kNexusBridgeJS = @"(function(){if(window.NexusIOS)return;var post=function(m){try{window.webkit.messageHandlers.nexusIOS.postMessage(m)}catch(e){}};window.NexusIOS={isTvDevice:function(){return false},setOrientation:function(mode){post({cmd:'orientation',mode:String(mode||'auto')})},setImmersive:function(full){post({cmd:'immersive',fullscreen:!!full})},controlOfficialEmbed:function(action,url,x,y,width,height,pureMode){post({cmd:'embed',action:String(action||'mount'),url:String(url||''),x:+x||0,y:+y||0,width:+width||0,height:+height||0,pureMode:pureMode!==false})},openOfficialLive:function(url){post({cmd:'embed',action:'mount',url:String(url||''),x:0,y:56,width:360,height:220,pureMode:true})}};})();";

@interface NexusIOSBridge : NSObject <WKScriptMessageHandler, WKNavigationDelegate>
@property (nonatomic, weak) WKWebView *hostWebView;
@property (nonatomic, strong) WKWebView *officialWebView;
@property (nonatomic, copy) NSString *currentOfficialUrl;
@property (nonatomic, assign) BOOL pureMode;
+ (instancetype)shared;
@end

@implementation NexusIOSBridge

+ (instancetype)shared {
    static NexusIOSBridge *inst;
    static dispatch_once_t onceToken;
    dispatch_once(&onceToken, ^{ inst = [[NexusIOSBridge alloc] init]; inst.pureMode = YES; });
    return inst;
}

+ (void)load {
    [[NSNotificationCenter defaultCenter] addObserverForName:UIApplicationDidBecomeActiveNotification object:nil queue:[NSOperationQueue mainQueue] usingBlock:^(__unused NSNotification *note) {
        [[NexusIOSBridge shared] attachIfNeeded];
    }];
}

- (UIWindow *)activeKeyWindow {
    for (UIScene *scene in [UIApplication sharedApplication].connectedScenes) {
        if ([scene isKindOfClass:[UIWindowScene class]]) {
            for (UIWindow *win in ((UIWindowScene *)scene).windows) { if (win.isKeyWindow) return win; }
            UIWindow *first = ((UIWindowScene *)scene).windows.firstObject;
            if (first) return first;
        }
    }
    return nil;
}

- (WKWebView *)findWebViewInView:(UIView *)root {
    if ([root isKindOfClass:[WKWebView class]] && root != self.officialWebView) return (WKWebView *)root;
    for (UIView *sub in root.subviews) {
        WKWebView *hit = [self findWebViewInView:sub];
        if (hit) return hit;
    }
    return nil;
}

- (void)attachIfNeeded {
    UIWindow *win = [self activeKeyWindow];
    if (!win) return;
    WKWebView *wv = [self findWebViewInView:win];
    if (!wv) {
        dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (int64_t)(250 * NSEC_PER_MSEC)), dispatch_get_main_queue(), ^{ [self attachIfNeeded]; });
        return;
    }
    if (self.hostWebView == wv) { [wv evaluateJavaScript:kNexusBridgeJS completionHandler:nil]; return; }
    self.hostWebView = wv;
    wv.scrollView.contentInsetAdjustmentBehavior = UIScrollViewContentInsetAdjustmentNever;
    wv.backgroundColor = [UIColor colorWithRed:11.0/255.0 green:13.0/255.0 blue:18.0/255.0 alpha:1.0];
    wv.opaque = YES;
    WKUserContentController *ucc = wv.configuration.userContentController;
    [ucc removeScriptMessageHandlerForName:@"nexusIOS"];
    [ucc addScriptMessageHandler:self name:@"nexusIOS"];
    [ucc addUserScript:[[WKUserScript alloc] initWithSource:kNexusBridgeJS injectionTime:WKUserScriptInjectionTimeAtDocumentStart forMainFrameOnly:YES]];
    [wv evaluateJavaScript:kNexusBridgeJS completionHandler:nil];
}

- (WKWebView *)ensureOfficialWebView {
    if (self.officialWebView) return self.officialWebView;
    UIWindow *win = [self activeKeyWindow];
    if (!win) return nil;
    WKWebViewConfiguration *cfg = [[WKWebViewConfiguration alloc] init];
    cfg.allowsInlineMediaPlayback = YES;
    cfg.allowsAirPlayForMediaPlayback = YES;
    cfg.allowsPictureInPictureMediaPlayback = YES;
    cfg.mediaTypesRequiringUserActionForPlayback = WKAudiovisualMediaTypeNone;
    WKUserContentController *ucc = [[WKUserContentController alloc] init];
    [ucc addUserScript:[[WKUserScript alloc] initWithSource:kNexusYspJS injectionTime:WKUserScriptInjectionTimeAtDocumentStart forMainFrameOnly:NO]];
    cfg.userContentController = ucc;
    WKWebView *wv = [[WKWebView alloc] initWithFrame:CGRectMake(0, 0, 1, 1) configuration:cfg];
    wv.customUserAgent = kNexusYspUA;
    wv.backgroundColor = [UIColor blackColor];
    wv.opaque = YES;
    wv.hidden = YES;
    wv.navigationDelegate = self;
    wv.scrollView.contentInsetAdjustmentBehavior = UIScrollViewContentInsetAdjustmentNever;
    [win addSubview:wv];
    self.officialWebView = wv;
    return wv;
}

- (void)syncPureScript:(WKWebView *)wv {
    NSString *flag = self.pureMode ? @"true" : @"false";
    NSString *js = [NSString stringWithFormat:@"window.__nexusYspPure=%@;%@;window.__setNexusYspPure&&window.__setNexusYspPure(%@);", flag, kNexusYspJS, flag];
    [wv evaluateJavaScript:js completionHandler:nil];
}

- (void)webView:(WKWebView *)webView didFinishNavigation:(__unused WKNavigation *)navigation { [self syncPureScript:webView]; }
- (void)webView:(WKWebView *)webView decidePolicyForNavigationAction:(WKNavigationAction *)action decisionHandler:(void (^)(WKNavigationActionPolicy))decisionHandler {
    NSString *sc = action.request.URL.scheme.lowercaseString;
    decisionHandler(([sc isEqualToString:@"https"] || [sc isEqualToString:@"http"] || [sc isEqualToString:@"about"]) ? WKNavigationActionPolicyAllow : WKNavigationActionPolicyCancel);
}

- (void)applyOrientation:(NSString *)mode {
    UIInterfaceOrientationMask mask = UIInterfaceOrientationMaskAllButUpsideDown;
    if ([mode isEqualToString:@"landscape"]) mask = UIInterfaceOrientationMaskLandscape;
    else if ([mode isEqualToString:@"portrait"]) mask = UIInterfaceOrientationMaskPortrait;
    if (@available(iOS 16.0, *)) {
        UIWindowScene *scene = (UIWindowScene *)[self activeKeyWindow].windowScene;
        if (scene) {
            UIWindowSceneGeometryPreferencesIOS *prefs = [[UIWindowSceneGeometryPreferencesIOS alloc] initWithInterfaceOrientations:mask];
            [scene requestGeometryUpdateWithPreferences:prefs errorHandler:nil];
        }
    }
}

- (void)userContentController:(__unused WKUserContentController *)ucc didReceiveScriptMessage:(WKScriptMessage *)message {
    if (![message.body isKindOfClass:[NSDictionary class]]) return;
    NSDictionary *d = (NSDictionary *)message.body;
    NSString *cmd = d[@"cmd"];
    if ([cmd isEqualToString:@"immersive"]) {
        BOOL full = [d[@"fullscreen"] boolValue];
        [UIApplication sharedApplication].idleTimerDisabled = full;
    } else if ([cmd isEqualToString:@"orientation"]) {
        [self applyOrientation:[d[@"mode"] description] ?: @"auto"];
    } else if ([cmd isEqualToString:@"embed"]) {
        NSString *act = [d[@"action"] description] ?: @"mount";
        self.pureMode = d[@"pureMode"] ? [d[@"pureMode"] boolValue] : YES;
        if ([act isEqualToString:@"close"]) {
            [UIApplication sharedApplication].idleTimerDisabled = NO;
            if (self.officialWebView) {
                [self.officialWebView evaluateJavaScript:@"document.querySelectorAll('video').forEach(function(v){try{v.pause()}catch(e){}})" completionHandler:nil];
                self.officialWebView.hidden = YES;
            }
            return;
        }
        WKWebView *wv = [self ensureOfficialWebView];
        if (!wv) return;
        CGFloat x = [d[@"x"] doubleValue], y = [d[@"y"] doubleValue], w = [d[@"width"] doubleValue], h = [d[@"height"] doubleValue];
        if ([act isEqualToString:@"pure"]) { [self syncPureScript:wv]; return; }
        if ([act isEqualToString:@"quality"]) {
            NSString *rawQ = [[d[@"url"] description] lowercaseString];
            NSString *q = ([rawQ isEqualToString:@"hd"] || [rawQ isEqualToString:@"sd"]) ? rawQ : @"fhd";
            [wv evaluateJavaScript:[NSString stringWithFormat:@"window.__nexusOfficial&&window.__nexusOfficial.setQuality('%@')", q] completionHandler:nil];
            return;
        }
        if ([act isEqualToString:@"reload"]) { [wv reload]; return; }
        if (w < 20.0 || h < 20.0) { wv.hidden = YES; if ([act isEqualToString:@"bounds"]) return; }
        else { wv.frame = CGRectMake(MAX(0, x), MAX(0, y), MAX(1, w), MAX(1, h)); wv.hidden = NO; [[wv superview] bringSubviewToFront:wv]; }
        if ([act isEqualToString:@"bounds"]) return;
        NSString *urlStr = [[d[@"url"] description] stringByTrimmingCharactersInSet:[NSCharacterSet whitespaceAndNewlineCharacterSet]];
        if ([urlStr hasPrefix:@"https://"] || [urlStr hasPrefix:@"http://"]) {
            [UIApplication sharedApplication].idleTimerDisabled = YES;
            NSString *yspPfx = @"https://www.yangshipin.cn/tv/home?pid=";
            if (![self.currentOfficialUrl isEqualToString:urlStr]) {
                BOOL wasYsp = [self.currentOfficialUrl hasPrefix:yspPfx] && [wv.URL.absoluteString containsString:@"yangshipin.cn/tv/home"];
                self.currentOfficialUrl = urlStr;
                if (wasYsp && [urlStr hasPrefix:yspPfx]) {
                    NSString *pid = [[[urlStr substringFromIndex:yspPfx.length] componentsSeparatedByString:@"&"].firstObject stringByReplacingOccurrencesOfString:@"'" withString:@""];
                    [wv evaluateJavaScript:[NSString stringWithFormat:@"window.__nexusOfficial?window.__nexusOfficial.tune('%@'):location.replace('%@')", pid, urlStr] completionHandler:nil];
                    [self syncPureScript:wv];
                } else {
                    NSURL *nsu = [NSURL URLWithString:urlStr];
                    if (nsu) [wv loadRequest:[NSURLRequest requestWithURL:nsu]];
                }
            } else {
                [wv evaluateJavaScript:@"document.querySelectorAll('video').forEach(function(v){if(v.paused)v.play().catch(function(){})})" completionHandler:nil];
                [self syncPureScript:wv];
            }
        }
    }
}

@end
