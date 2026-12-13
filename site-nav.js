(function () {
  if (window.__miuNavMounted) return;
  window.__miuNavMounted = true;

  var css = [
    'header.miu-site-nav{display:flex;justify-content:space-between;align-items:center;gap:12px;margin:0 0 44px;padding:0;min-height:44px;font-family:"Outfit","PingFang SC","Hiragino Sans GB","Microsoft YaHei",-apple-system,BlinkMacSystemFont,system-ui,sans-serif;}',
    'header.miu-site-nav.miu-top{margin:0;padding:calc(18px + env(safe-area-inset-top,0px)) 0 22px;}',
    '@media (min-width:720px){header.miu-site-nav.miu-top{padding:36px 0 30px;}}',
    'header.miu-site-nav a{text-decoration:none;border:0;}',
    'header.miu-site-nav .miu-brand{display:inline-flex;align-items:center;gap:9px;color:var(--ink,#142247);min-height:44px;white-space:nowrap;}',
    'header.miu-site-nav svg.miu-wm{height:17px;width:auto;display:block;fill:currentColor;stroke:none;}',
    'header.miu-site-nav .miu-lab{font-size:15px;font-weight:500;color:var(--mute,#55607D);}',
    'header.miu-site-nav .miu-tag{display:none;font-size:13.5px;color:var(--faint,var(--mute,#7E879E));padding-left:12px;border-left:1px solid var(--line,rgba(20,34,71,.12));}',
    '@media (min-width:600px){header.miu-site-nav .miu-tag{display:inline;}}',
    'header.miu-site-nav .miu-right{display:flex;align-items:center;gap:2px;margin-left:auto;}',
    'header.miu-site-nav .miu-link{color:var(--mute,#55607D);font-size:14px;font-weight:500;line-height:1;min-height:44px;padding:0 8px;display:inline-flex;align-items:center;white-space:nowrap;transition:color .14s ease;}',
    'header.miu-site-nav .miu-link:hover,header.miu-site-nav .miu-link.is-active{color:var(--ink,#142247);}',
    'header.miu-site-nav .miu-link.miu-desktop{display:none;}',
    '@media (min-width:600px){header.miu-site-nav .miu-link.miu-desktop{display:inline-flex;}}',
    'header.miu-site-nav .miu-cta{display:inline-flex;align-items:center;justify-content:center;height:32px;padding:0 11px;margin:0 2px 0 4px;border-radius:5px;background:#EAFE67;color:#142247;border:1px solid rgba(20,34,71,.14);font-size:13px;font-weight:600;line-height:1;white-space:nowrap;transition:filter .14s ease,transform .14s ease;}',
    'header.miu-site-nav .miu-cta:hover{filter:brightness(.95);transform:translateY(-1px);}',
    'header.miu-site-nav .switches{display:inline-flex;align-items:center;white-space:nowrap;}',
    'header.miu-site-nav button{color:var(--ink,#142247);background:none;border:0;min-width:34px;min-height:44px;padding:0 5px;margin:0;cursor:pointer;opacity:.72;display:inline-flex;align-items:center;justify-content:center;line-height:0;}',
    'header.miu-site-nav button:hover{opacity:1;}',
    'header.miu-site-nav svg.miu-ico{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round;}',
    'header.miu-site-nav .sun,:root[data-shown-theme="dark"] header.miu-site-nav .moon{display:none;}',
    ':root[data-shown-theme="dark"] header.miu-site-nav .sun{display:inline;}',
    'header.miu-site-nav [data-nav-l="zh"],:root[data-ui="zh"] header.miu-site-nav [data-nav-l="en"]{display:none;}',
    ':root[data-ui="zh"] header.miu-site-nav [data-nav-l="zh"]{display:inline;}'
  ].join('');

  var style = document.createElement('style');
  style.id = 'miu-site-nav-style';
  style.textContent = css;
  document.head.appendChild(style);

  var p = (location.pathname || '/').replace(/\/+$/, '') || '/';
  var isHome = p === '/';
  var isBench = p.indexOf('/lifebench') === 0;
  var isBlog = p.indexOf('/blog') === 0 || p.indexOf('/artifacts') === 0 || p.indexOf('/principles') === 0;
  var isInstall = p.indexOf('/install') === 0;

  var html =
    '<a href="/" class="miu-brand" aria-label="Miu Lab">' +
      '<svg class="miu-wm" viewBox="158 123 312 125" aria-hidden="true">' +
        '<path d="M 159 231.1 L 159 140.1 C 159 125.5 177.8 119.45 186.28 131.2 L 221.1 178.7 L 255.92 131.2 C 264.4 119.45 283.2 125.5 283.2 140.1 L 283.2 231.1 C 283.2 251.24 253 251.24 253 231.1 L 253 185.7 L 233.28 213.05 C 227.25 221.25 214.95 221.25 208.92 213.05 L 189.2 185.7 L 189.2 231.1 C 189.2 251.24 159 251.24 159 231.1 Z"/>' +
        '<path d="M 307.55 140.1 C 307.55 119.3 338.65 119.3 338.65 140.1 L 338.65 231.1 C 338.65 251.9 307.55 251.9 307.55 231.1 Z"/>' +
        '<path d="M 363 140.1 C 363 119.97 393.2 119.97 393.2 140.1 L 393.2 192.1 C 393.2 225.1 438 225.1 438 192.1 L 438 140.1 C 438 119.97 468.2 119.97 468.2 140.1 L 468.2 192.1 C 468.2 265.35 363 265.35 363 192.1 Z"/>' +
      '</svg>' +
      '<span class="miu-lab">Lab</span>' +
      (isHome ? '<span class="miu-tag">A one-cat neolab.</span>' : '') +
    '</a>' +
    '<div class="miu-right">' +
      '<a href="/lifebench/" class="miu-link miu-desktop' + (isBench ? ' is-active' : '') + '">LifeBench</a>' +
      '<a href="/blog/" class="miu-link' + (isBlog ? ' is-active' : '') + '">Blog</a>' +
      '<a href="/install/" class="miu-link miu-desktop' + (isInstall ? ' is-active' : '') + '"><span data-nav-l="en">Install</span><span data-nav-l="zh" lang="zh">安装</span></a>' +
      '<a href="/waitlist/" class="miu-cta"><span data-nav-l="en">Join Waitlist</span><span data-nav-l="zh" lang="zh">申请内测</span></a>' +
      '<span class="switches">' +
        '<button type="button" id="lang-switch" aria-label="Switch language"><svg class="miu-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 8 6 6M4 14l6-6 2-3M2 5h12M7 2h1M22 22l-5-10-5 10M14 18h6"/></svg></button>' +
        '<button type="button" id="theme-switch" aria-label="Switch theme"><svg class="miu-ico moon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg><svg class="miu-ico sun" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3 7 7M17 17l1.7 1.7M18.7 5.3 17 7M7 17l-1.7 1.7"/></svg></button>' +
      '</span>' +
    '</div>';

  function mount() {
    var existing = document.querySelector('main > header') || document.querySelector('header');
    var nav = document.createElement('header');
    nav.className = 'miu-site-nav' + (existing && existing.hasAttribute('data-nav-top') ? ' miu-top' : '');
    nav.innerHTML = html;
    if (existing && existing.parentNode) {
      existing.parentNode.replaceChild(nav, existing);
    } else {
      var main = document.querySelector('main') || document.body;
      main.insertBefore(nav, main.firstChild);
    }
  }

  // Mount synchronously if header already parsed (script placed after header or at end of head/body)
  if (document.querySelector('main > header') || document.querySelector('header')) {
    mount();
  } else {
    document.addEventListener('DOMContentLoaded', mount);
  }

  // Fallback wiring for pages that do not bind #lang-switch / #theme-switch themselves
  document.addEventListener('DOMContentLoaded', function () {
    var d = document.documentElement;
    var langBtn = document.getElementById('lang-switch');
    var themeBtn = document.getElementById('theme-switch');
    var metaTheme = document.querySelector('meta[name="theme-color"]');
    function curTheme() {
      return d.getAttribute('data-theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    }
    function syncState() {
      var zh = d.getAttribute('data-ui') === 'zh';
      var dark = curTheme() === 'dark';
      d.setAttribute('data-shown-theme', dark ? 'dark' : 'light');
      if (metaTheme) metaTheme.setAttribute('content', dark ? '#0E1833' : '#FAF8F4');
      if (langBtn) {
        var l = zh ? 'Switch to English' : '切换到中文';
        langBtn.title = l; langBtn.setAttribute('aria-label', l);
      }
      if (themeBtn) {
        var t = dark ? (zh ? '切换到浅色' : 'Switch to light') : (zh ? '切换到深色' : 'Switch to dark');
        themeBtn.title = t; themeBtn.setAttribute('aria-label', t);
      }
    }
    function save(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
    if (langBtn && !langBtn.onclick) {
      langBtn.onclick = function () {
        var next = d.getAttribute('data-ui') === 'zh' ? 'en' : 'zh';
        d.setAttribute('data-ui', next); d.lang = next === 'zh' ? 'zh' : 'en'; save('ui-lang', next); syncState();
      };
    }
    if (themeBtn && !themeBtn.onclick) {
      themeBtn.onclick = function () {
        var next = curTheme() === 'dark' ? 'light' : 'dark';
        d.setAttribute('data-theme', next); save('theme', next); syncState();
      };
    }
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', syncState);
    syncState();
  });
})();
