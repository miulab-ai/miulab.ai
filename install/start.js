const $ = (id) => document.getElementById(id);
const sheet = $('sheet');
const primary = $('primary');
const ua = navigator.userAgent;
const isAndroid = /Android/i.test(ua);
const isIOS =
  /iPhone|iPad|iPod/i.test(ua) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const detectedOs = isAndroid
  ? 'android'
  : /Macintosh|Mac OS X/.test(ua) && !isIOS
    ? 'mac'
    : /Windows NT/.test(ua)
      ? 'win'
      : /Linux/.test(ua) && !/CrOS/.test(ua)
        ? 'linux'
        : isIOS
          ? 'mac'
          : 'mac';

const VALID_PLATS = ['mac', 'win', 'linux', 'android'];
const hashPlat = (location.hash || '').replace(/^#/, '').toLowerCase();
let selected = VALID_PLATS.includes(hashPlat) ? hashPlat : detectedOs;

const base = 'https://api.miulab.ai/dl/';
const androidUrl = '/download/android/';
const icons = {
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>',
  arrow: '<path d="M5 12h14m-6-6 6 6-6 6"/>',
};
const icon = (name) => '<svg aria-hidden="true" viewBox="0 0 24 24">' + icons[name] + '</svg>';
const t = (cn, en) => (document.documentElement.dataset.ui === 'zh' ? cn : en);

const packages = {
  mac: ['Miu-0.1.0-universal.dmg', 'Mac', 'macOS 14+ · Intel / Apple Silicon · 92 MB'],
  win: ['Miu-Setup-0.1.0-x64.exe', 'Windows', 'Windows 10 / 11 · x64 · 111 MB'],
  x64: ['Miu-0.1.0-x86_64.AppImage', 'AppImage · x64', '138 MB'],
  deb: ['Miu-0.1.0-amd64.deb', 'Ubuntu / Debian · x64', '117 MB'],
  arm: ['Miu-0.1.0-arm64.AppImage', 'AppImage · ARM64', '137 MB'],
  armdeb: ['Miu-0.1.0-arm64.deb', 'Ubuntu / Debian · ARM64', '111 MB'],
};

const packageLink = (key) => {
  const [file, label, info] = packages[key];
  return (
    '<a class="package" href="' +
    base +
    file +
    '"><span>' +
    label +
    '<small>' +
    info +
    '</small></span>' +
    icon('download') +
    '</a>'
  );
};

function renderPrimary() {
  const tabs = $('plat-tabs');
  if (tabs) {
    tabs.querySelectorAll('.plat-tab').forEach((btn) => {
      const active = btn.dataset.plat === selected;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }
  if (selected === 'mac') {
    primary.innerHTML = icon('download') + '<span>' + t('下载 Mac 版', 'Download for Mac') + '</span>';
    primary.href = base + packages.mac[0];
    $('detail').textContent = packages.mac[2];
  } else if (selected === 'win') {
    primary.innerHTML = icon('download') + '<span>' + t('下载 Windows 版', 'Download for Windows') + '</span>';
    primary.href = base + packages.win[0];
    $('detail').textContent = packages.win[2];
  } else if (selected === 'linux') {
    primary.innerHTML = icon('download') + '<span>' + t('选择 Linux 安装包', 'Get Linux') + '</span>';
    primary.href = '#platforms';
    $('detail').textContent = 'x64 / ARM64 · AppImage / deb';
  } else {
    primary.innerHTML = '<span>' + t('开始配置 Android 版', 'Set up on Android') + '</span>' + icon('arrow');
    primary.href = androidUrl;
    $('detail').textContent = t(
      '一台闲置安卓手机即可运行 · 无需电脑 · 3 步扫码开通',
      'Runs with a spare Android phone · no computer needed · 3-step setup',
    );
  }
}

function translate() {
  document.title = t('下载 Miu', 'Download Miu') + ' · Miu Lab';
  document.querySelectorAll('[data-en]').forEach((el) => {
    el.dataset.zh ||= el.textContent;
    el.textContent = t(el.dataset.zh, el.dataset.en);
  });
  $('close').ariaLabel = t('关闭', 'Close');
  $('more').hidden = false;
  $('more').textContent = t('查看全部版本', 'All platforms');

  renderPrimary();

  const linuxSection =
    '<details ' +
    (selected === 'linux' ? 'open' : '') +
    '><summary><span>Linux<small>x64 / ARM64 · AppImage / deb</small></span></summary>' +
    ['x64', 'deb', 'arm', 'armdeb'].map(packageLink).join('') +
    '</details>';
  const androidRow =
    '<a class="package" href="' +
    androidUrl +
    '"><span>Android<small>' +
    t('闲置安卓机 · 无需电脑 · 3 步开通', 'Spare Android phone · no computer · 3-step setup') +
    '</small></span>' +
    icon('arrow') +
    '</a>';

  $('systems').innerHTML =
    packageLink('mac') +
    packageLink('win') +
    linuxSection +
    androidRow;
}

function showPanel(id) {
  const panel = $(id);
  if (!panel || panel.tagName !== 'SECTION') return;
  for (const section of sheet.querySelectorAll('section')) section.hidden = section !== panel;
  const copyButton = panel.querySelector('[data-copy]');
  if (copyButton) copyButton.textContent = t(copyButton.dataset.zh, copyButton.dataset.en);
  $('heading').textContent = t(panel.dataset.title, panel.dataset.enTitle);
  if (!sheet.open) sheet.showModal();
  sheet.scrollTop = 0;
  $('close').focus({ preventScroll: true });
}

let timer;
function message(text) {
  clearTimeout(timer);
  $('toast').textContent = text;
  timer = setTimeout(() => ($('toast').textContent = ''), 3000);
}

async function copy(id) {
  const el = $(id);
  try {
    await navigator.clipboard.writeText(el.textContent);
    if (sheet.open) sheet.close();
    message(t('已复制', 'Copied'));
  } catch {
    const selection = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(el);
    selection.removeAllRanges();
    selection.addRange(range);
    sheet.querySelector('section:not([hidden]) [data-copy]').textContent = t(
      '已选中，请手动复制',
      'Selected. Copy manually.',
    );
  }
}

primary.onclick = (event) => {
  if (selected === 'linux') {
    event.preventDefault();
    translate();
    showPanel('platforms');
  }
};

const tabsEl = $('plat-tabs');
if (tabsEl) {
  tabsEl.querySelectorAll('.plat-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      selected = btn.dataset.plat;
      translate();
    });
  });
}

// site-nav.js owns language and theme selection.
new MutationObserver(translate).observe(document.documentElement, {
  attributes: true,
  attributeFilter: ['data-ui'],
});
document.querySelectorAll('[data-panel]').forEach((el) => (el.onclick = () => showPanel(el.dataset.panel)));
document.querySelectorAll('[data-copy]').forEach((el) => (el.onclick = () => copy(el.dataset.copy)));
$('close').onclick = () => sheet.close();
sheet.onclick = (e) => {
  if (e.target !== sheet) return;
  const r = sheet.getBoundingClientRect();
  if (e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right) sheet.close();
};
translate();
const deepLink = () => {
  const h = location.hash.slice(1).toLowerCase();
  if (VALID_PLATS.includes(h)) {
    selected = h;
    translate();
  } else if (h) {
    showPanel(h);
  }
};
deepLink();
window.addEventListener('hashchange', deepLink);

(function loadReleaseMeta() {
  var el = document.getElementById('release-meta-link');
  if (!el) return;
  var latest = null;
  var relDate = '';
  function paint() {
    var zh = document.documentElement.getAttribute('data-ui') === 'zh';
    if (latest) {
      el.textContent = zh
        ? ('最新版本 v' + latest + (relDate ? '（' + relDate + '）' : '') + ' · 查看更新日志 ↗')
        : ('Latest v' + latest + (relDate ? ' (' + relDate + ')' : '') + ' · Changelog ↗');
    } else {
      el.textContent = zh ? '查看更新日志 ↗' : 'View changelog ↗';
    }
  }
  paint();
  fetch('/changelog/releases.json', { cache: 'no-cache' })
    .then(function (r) { return r.json(); })
    .then(function (d) {
      if (d && d.latest) {
        latest = d.latest;
        relDate = (d.releases && d.releases[0] && d.releases[0].date) || '';
        paint();
      }
    })
    .catch(function () {});
  new MutationObserver(paint).observe(document.documentElement, { attributes: true, attributeFilter: ['data-ui'] });
})();
