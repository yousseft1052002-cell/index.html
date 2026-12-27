/* very old browsers can't run the app: say what to update instead of showing an empty page. Written the old way on purpose */
(function () {
  var ok = !!(window.CSS && CSS.supports && CSS.supports('aspect-ratio', '1') && String.prototype.replaceAll && Promise.any && window.crypto && window.IntersectionObserver); if (ok) return;
  var app = !!window.LaffaAndroid, d = document.createElement('div'), link = ' style="color:#FFC043"', view = '<a href="https://play.google.com/store/apps/details?id=com.google.android.webview"' + link + '>Android System WebView</a>';
  d.setAttribute('style', 'position:fixed;top:0;right:0;bottom:0;left:0;z-index:99;padding:15vh 28px 0;background:#2B1533;color:#FFF3E4;font:19px/1.6 sans-serif');
  d.innerHTML = '<b style="font-size:40px;line-height:1.2;display:block">Laffa لفّة</b><p>' + (app ? 'Update ' + view + ' on Google Play, then open Laffa again.' : 'This browser is too old for Laffa. Update it, or open this page in a new version of Chrome, Edge, Firefox or Safari.') + '</p><p dir="rtl" lang="ar">' + (app ? 'حدّث ' + view + ' من Google Play ثم افتح لفّة مرة أخرى.' : 'هذا المتصفح قديم. حدّثه أو افتح الصفحة في نسخة حديثة من Chrome أو Edge أو Firefox أو Safari.') + '</p>'; document.body.appendChild(d);
})();
