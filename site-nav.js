(function () {
  if (window.__miuNavMounted) return;
  window.__miuNavMounted = true;

  var css = [
    'header.miu-site-nav{display:flex;justify-content:space-between;align-items:center;gap:4px;margin:0 0 44px;padding:0;min-height:44px;font-family:"Outfit","PingFang SC","Hiragino Sans GB","Microsoft YaHei",-apple-system,BlinkMacSystemFont,system-ui,sans-serif;}',
    'header.miu-site-nav.miu-top{margin:0;padding:calc(18px + env(safe-area-inset-top,0px)) 0 22px;}',
    '@media (min-width:720px){header.miu-site-nav.miu-top{padding:36px 0 30px;}}',
    'header.miu-site-nav a{text-decoration:none;border:0 !important;}',
    'header.miu-site-nav .miu-brand{display:inline-flex;align-items:center;gap:6px;color:var(--ink,#142247);min-height:44px;white-space:nowrap;}',
    'header.miu-site-nav svg.miu-mark{width:22px;height:22px;display:block;flex:0 0 auto;border-radius:5px;}',
    'header.miu-site-nav .miu-name{font-size:15px;font-weight:600;letter-spacing:-.015em;color:var(--ink,#142247);line-height:1;}',
    'header.miu-site-nav .miu-right{display:flex;align-items:center;gap:0;margin-left:auto;}',
    'header.miu-site-nav .miu-link{color:var(--mute,#55607D);font-size:13px;font-weight:500;line-height:1;min-height:44px;padding:0 5px;display:inline-flex;align-items:center;white-space:nowrap;transition:color .14s ease;}',
    'header.miu-site-nav .miu-link:hover,header.miu-site-nav .miu-link.is-active{color:var(--ink,#142247);}',
    'header.miu-site-nav .miu-link.miu-desktop{display:none;}',
    '@media (min-width:600px){header.miu-site-nav .miu-link.miu-desktop{display:inline-flex;}}',
    'header.miu-site-nav .switches{display:inline-flex;align-items:center;white-space:nowrap;}',
    'header.miu-site-nav button{color:var(--ink,#142247);background:none;border:0 !important;min-width:28px;min-height:44px;padding:0 3px;margin:0;cursor:pointer;opacity:.72;display:inline-flex;align-items:center;justify-content:center;line-height:0;}',
    'header.miu-site-nav button:hover{opacity:1;}',
    'header.miu-site-nav svg.miu-ico{width:17px;height:17px;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round;}',
    'header.miu-site-nav .miu-cta{display:inline-flex;align-items:center;justify-content:center;height:32px;padding:0 10px;margin-left:4px;border-radius:7px;background:#EAFE67;color:#142247;border:0 !important;box-shadow:none !important;outline:none;font-size:13px;font-weight:600;line-height:1;white-space:nowrap;transition:filter .14s ease,transform .14s ease;}',
    'header.miu-site-nav .miu-cta:hover{filter:brightness(.95);transform:translateY(-1px);}',
    '@media (min-width:520px){header.miu-site-nav{gap:8px;}header.miu-site-nav .miu-brand{gap:8px;}header.miu-site-nav svg.miu-mark{width:26px;height:26px;border-radius:6px;}header.miu-site-nav .miu-name{font-size:16px;}header.miu-site-nav .miu-right{gap:2px;}header.miu-site-nav .miu-link{font-size:14px;padding:0 7px;}header.miu-site-nav button{min-width:32px;padding:0 5px;}header.miu-site-nav svg.miu-ico{width:18px;height:18px;}header.miu-site-nav .miu-cta{height:34px;padding:0 12px;margin-left:6px;font-size:13.5px;}}',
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
  var isProjects = p.indexOf('/projects') === 0 || p.indexOf('/lifebench') === 0;
  var isBlog = p.indexOf('/blog') === 0 || p.indexOf('/artifacts') === 0 || p.indexOf('/principles') === 0;

  var html =
    '<a href="/" class="miu-brand" aria-label="Miu Lab">' +
      '<svg class="miu-mark" viewBox="0 0 1024 1024" aria-hidden="true">' +
        '<rect width="1024" height="1024" fill="#142247"/>' +
        '<path fill="#E8DCC8" d="M 620 1024 C 599.93 978.57 585.01 928.63 565.5 874.5 C 447.62 892.12 341.74 872.46 304.0 763.0 C 283.11 696.28 297.91 641.36 301.5 595.0 C 231.35 499.72 181.77 377.73 204.5 351.5 C 222.51 330.71 332.14 365.66 411.0 397.5 C 470.29 347.29 548.04 311.35 622.5 296.0 C 647.71 219.42 688.04 108.6 719.2 108.6 C 751.66 108.6 811.49 216.28 845.2 337.0 C 895.27 373.99 962.05 401.02 993.5 489.0 C 1013.99 547.97 992.4 608.52 950.5 662.0 C 976.82 682.46 998.74 695.72 1024.0 709.0 L 1024 1024 Z"/>' +
        '<path fill="#EAFE67" d="M 397.005 609.125 C 397.005 562.115 435.115 524.005 482.125 524.005 C 529.135 524.005 567.245 562.115 567.245 609.125 C 567.245 656.135 529.135 694.245 482.125 694.245 C 435.115 694.245 397.005 656.135 397.005 609.125 Z"/>' +
        '<path fill="#142247" d="M 413.250 604.125 C 413.250 568.019 442.519 538.750 478.625 538.750 C 514.731 538.750 544.000 568.019 544.000 604.125 C 544.000 640.231 514.731 669.500 478.625 669.500 C 442.519 669.500 413.250 640.231 413.250 604.125 Z"/>' +
        '<path fill="#FFFFFF" d="M 439.375 577.375 C 439.375 567.158 447.658 558.875 457.875 558.875 C 468.092 558.875 476.375 567.158 476.375 577.375 C 476.375 587.592 468.092 595.875 457.875 595.875 C 447.658 595.875 439.375 587.592 439.375 577.375 Z"/>' +
        '<path fill="#FFFFFF" d="M 500.500 629.625 C 500.500 625.690 503.690 622.500 507.625 622.500 C 511.560 622.500 514.750 625.690 514.750 629.625 C 514.750 633.560 511.560 636.750 507.625 636.750 C 503.690 636.750 500.500 633.560 500.500 629.625 Z"/>' +
        '<path fill="#EAFE67" d="M 658.005 487.125 C 658.005 440.115 696.115 402.005 743.125 402.005 C 790.135 402.005 828.245 440.115 828.245 487.125 C 828.245 534.135 790.135 572.245 743.125 572.245 C 696.115 572.245 658.005 534.135 658.005 487.125 Z"/>' +
        '<path fill="#142247" d="M 674.250 482.125 C 674.250 446.019 703.519 416.750 739.625 416.750 C 775.731 416.750 805.000 446.019 805.000 482.125 C 805.000 518.231 775.731 547.500 739.625 547.500 C 703.519 547.500 674.250 518.231 674.250 482.125 Z"/>' +
        '<path fill="#FFFFFF" d="M 700.375 455.375 C 700.375 445.158 708.658 436.875 718.875 436.875 C 729.092 436.875 737.375 445.158 737.375 455.375 C 737.375 465.592 729.092 473.875 718.875 473.875 C 708.658 473.875 700.375 465.592 700.375 455.375 Z"/>' +
        '<path fill="#FFFFFF" d="M 761.500 507.625 C 761.500 503.690 764.690 500.500 768.625 500.500 C 772.560 500.500 775.750 503.690 775.750 507.625 C 775.750 511.560 772.560 514.750 768.625 514.750 C 764.690 514.750 761.500 511.560 761.500 507.625 Z"/>' +
        '<path fill="#142247" d="M 637.243 587.370 C 663.526 575.114 667.813 581.942 658.261 604.050 C 654.392 614.681 647.141 618.062 636.510 614.193 C 613.435 607.299 610.960 599.626 637.243 587.370 Z"/>' +
        '<path fill="#142247" d="M 642.854 611.234 C 652.997 632.986 634.749 645.908 617.595 635.150 C 611.434 631.403 605.813 640.644 612.880 643.969 C 631.363 655.211 651.724 646.820 655.415 626.341 C 673.476 636.677 692.992 626.473 696.260 605.088 C 698.256 597.537 687.564 595.903 686.474 603.031 C 683.689 623.087 662.060 628.759 651.917 607.008 Z"/>' +
        '<path fill="#EAFE67" d="M 204.1 82 L 422.1 82 C 478.48 82 524.2 127.72 524.2 184.1 L 524.2 187.1 C 524.2 243.48 478.48 289.2 422.1 289.2 L 204.1 289.2 C 147.72 289.2 102 243.48 102 187.1 L 102 184.1 C 102 127.72 147.72 82 204.1 82 Z"/>' +
        '<path fill="#EAFE67" d="M 357 279 C 378 304 418 322 451 322 C 459 322 463 316 458 310 C 447 298 443 275 444 257 L 373 243 Z"/>' +
        '<path fill="#142247" d="M 159 231.1 L 159 140.1 C 159 125.5 177.8 119.45 186.28 131.2 L 221.1 178.7 L 255.92 131.2 C 264.4 119.45 283.2 125.5 283.2 140.1 L 283.2 231.1 C 283.2 251.24 253 251.24 253 231.1 L 253 185.7 L 233.28 213.05 C 227.25 221.25 214.95 221.25 208.92 213.05 L 189.2 185.7 L 189.2 231.1 C 189.2 251.24 159 251.24 159 231.1 Z"/>' +
        '<path fill="#142247" d="M 307.55 140.1 C 307.55 119.3 338.65 119.3 338.65 140.1 L 338.65 231.1 C 338.65 251.9 307.55 251.9 307.55 231.1 Z"/>' +
        '<path fill="#142247" d="M 363 140.1 C 363 119.97 393.2 119.97 393.2 140.1 L 393.2 192.1 C 393.2 225.1 438 225.1 438 192.1 L 438 140.1 C 438 119.97 468.2 119.97 468.2 140.1 L 468.2 192.1 C 468.2 265.35 363 265.35 363 192.1 Z"/>' +
      '</svg>' +
      '<span class="miu-name">Miu Lab</span>' +
    '</a>' +
    '<div class="miu-right">' +
      '<a href="/projects/" class="miu-link' + (isProjects ? ' is-active' : '') + '"><span data-nav-l="en">Projects</span><span data-nav-l="zh" lang="zh">开源</span></a>' +
      '<a href="/blog/" class="miu-link' + (isBlog ? ' is-active' : '') + '">Blog</a>' +
      '<span class="switches">' +
        '<button type="button" id="lang-switch" aria-label="Switch language"><svg class="miu-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 8 6 6M4 14l6-6 2-3M2 5h12M7 2h1M22 22l-5-10-5 10M14 18h6"/></svg></button>' +
        '<button type="button" id="theme-switch" aria-label="Switch theme"><svg class="miu-ico moon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg><svg class="miu-ico sun" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3 7 7M17 17l1.7 1.7M18.7 5.3 17 7M7 17l-1.7 1.7"/></svg></button>' +
      '</span>' +
      '<a href="/waitlist/" class="miu-cta"><span data-nav-l="en">Join Waitlist</span><span data-nav-l="zh" lang="zh">申请内测</span></a>' +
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

  if (document.querySelector('main > header') || document.querySelector('header')) {
    mount();
  } else {
    document.addEventListener('DOMContentLoaded', mount);
  }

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

    // Capture share-badge attribution (?src=share&ref_share=<shareId>) across miulab.ai pages & outbound app links
    (function captureRef() {
      var RE_SRC = /^[A-Za-z0-9_-]{1,24}$/;
      var RE_SID = /^[A-Za-z0-9_-]{1,48}$/;
      var src = '', sid = '';
      try {
        var sp = new URLSearchParams(location.search || '');
        var qSrc = (sp.get('src') || '').trim();
        var qSid = (sp.get('ref_share') || '').trim();
        if (RE_SRC.test(qSrc)) { sessionStorage.setItem('miu_ref_src', qSrc); src = qSrc; }
        else { src = sessionStorage.getItem('miu_ref_src') || ''; }
        if (RE_SID.test(qSid)) { sessionStorage.setItem('miu_ref_share', qSid); sid = qSid; }
        else { sid = sessionStorage.getItem('miu_ref_share') || ''; }
      } catch (e) {}
      if (!RE_SRC.test(src)) src = '';
      if (!RE_SID.test(sid)) sid = '';
      window.__miuRef = function () { return { src: src, ref_share: sid }; };
      if (!sid && !src) return;
      document.querySelectorAll('a[href]').forEach(function (a) {
        try {
          var u = new URL(a.href, location.href);
          if (u.hostname === 'app.miulab.ai') {
            if (src && !u.searchParams.has('src')) u.searchParams.set('src', src);
            if (sid && !u.searchParams.has('ref_share')) u.searchParams.set('ref_share', sid);
            a.href = u.toString();
          }
        } catch (e) {}
      });
    })();
  });
})();
