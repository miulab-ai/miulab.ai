const $ = (id) => document.getElementById(id);
const sheet = $('sheet');
const primary = $('primary');
const ua = navigator.userAgent;
const mobile =
  /Android|iPhone|iPad|iPod|Mobile/i.test(ua) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const os = mobile
  ? 'phone'
  : /Macintosh|Mac OS X/.test(ua)
    ? 'mac'
    : /Windows NT/.test(ua)
      ? 'win'
      : /Linux/.test(ua) && !/CrOS/.test(ua)
        ? 'linux'
        : 'unknown';
const base = 'https://api.miulab.ai/dl/';
const shareURL = 'https://miulab.ai/install/';
const icons = {
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>',
  copy: '<rect x="8" y="8" width="13" height="13" rx="3"/><path d="M15 5V4a2 2 0 0 0-2-2H5a3 3 0 0 0-3 3v8a2 2 0 0 0 2 2h1"/>',
  share:
    '<path d="M12 15V2m-5 5 5-5 5 5M7 10H5a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2h-2"/>',
};
const icon = (name) => '<svg aria-hidden="true" viewBox="0 0 24 24">' + icons[name] + '</svg>';
const t = (cn, en) => document.documentElement.dataset.ui === 'zh' ? cn : en;
const packages = {
  mac: ['Miu-0.1.0-universal.dmg', 'macOS', 'macOS 14+ · Intel / Apple Silicon · 92 MB'],
  silicon: ['Miu-0.1.0-arm64.dmg', 'Mac · Apple Silicon', 'macOS 14+ · 48 MB'],
  win: ['Miu-Setup-0.1.0-x64.exe', 'Windows', 'Windows 10 / 11 · x64 · 111 MB'],
  x64: ['Miu-0.1.0-x86_64.AppImage', 'AppImage', 'x64 · 138 MB'],
  deb: ['Miu-0.1.0-amd64.deb', 'Ubuntu / Debian', 'amd64 · 117 MB'],
  arm: ['Miu-0.1.0-arm64.AppImage', 'AppImage', 'ARM64 · 137 MB'],
  armdeb: ['Miu-0.1.0-arm64.deb', 'Ubuntu / Debian', 'ARM64 · 111 MB'],
  bridge: ['miu-bridge/miu-bridge-latest.apk', 'Miu Bridge · Android', 'Android 11+ · v0.2.27 · APK · 6 MB'],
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
const linux = (label, keys, expanded) =>
  '<details ' +
  (expanded ? 'open' : '') +
  '><summary>Linux · ' +
  label +
  '</summary>' +
  keys.map(packageLink).join('') +
  '</details>';
const canShare = mobile && typeof navigator.share === 'function';
function translate() {
  document.title = t('安装 Miu', 'Get Miu') + ' · Miu Lab';
  document.querySelectorAll('[data-en]').forEach((el) => {
    el.dataset.zh ||= el.textContent;
    el.textContent = t(el.dataset.zh, el.dataset.en);
  });
  $('close').ariaLabel = t('关闭', 'Close');
  const direct = os === 'mac' || os === 'win';
  const label = mobile
    ? canShare
      ? t('分享安装链接', 'Share link')
      : t('复制安装链接', 'Copy link')
    : direct
      ? t(
          '下载 ' + (os === 'mac' ? 'Mac' : 'Windows') + ' 版',
          'Download for ' + (os === 'mac' ? 'Mac' : 'Windows'),
        )
      : os === 'linux'
        ? t('下载 Linux 版', 'Get Linux')
        : t('选择系统', 'Choose platform');
  primary.innerHTML =
    icon(mobile ? (canShare ? 'share' : 'copy') : 'download') + '<span>' + label + '</span>';
  primary.href = direct ? base + packages[os][0] : mobile ? shareURL : '#platforms';
  $('more').hidden = !direct && !mobile;
  $('more').textContent = mobile ? t('所有版本', 'All versions') : t('其他版本', 'Other platforms');
  $('detail').textContent = mobile
    ? t('把链接发给自己，在电脑上打开。', 'Send it to yourself and open it on your computer.')
    : direct
      ? packages[os][2]
      : os === 'linux'
        ? 'x64 / ARM64 · AppImage / deb'
        : 'macOS · Windows · Linux';
  const arm = /arm64|aarch64/i.test(ua);
  const android = /Android/i.test(ua);
  const desktopLinks = packageLink('mac') + packageLink('win');
  const bridgeLink = packageLink('bridge');
  const linuxLinks =
    linux('x64', ['x64', 'deb'], os === 'linux' && !arm) +
    linux('ARM64', ['arm', 'armdeb'], os === 'linux' && arm);
  $('systems').innerHTML =
    (android ? bridgeLink + desktopLinks + linuxLinks : (os === 'linux' ? linuxLinks + desktopLinks : desktopLinks + linuxLinks) + bridgeLink) +
    '<details><summary>' +
    t('仅限 Apple Silicon 的版本', 'Apple Silicon only') +
    '</summary>' +
    packageLink('silicon') +
    '</details>';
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
    message(id === 'address' ? t('已复制，发给自己即可', 'Link copied') : t('已复制', 'Copied'));
  } catch {
    if (id === 'address') showPanel('handoff');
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
primary.onclick = async (event) => {
  if (os === 'mac' || os === 'win') return;
  event.preventDefault();
  if (!mobile) return showPanel('platforms');
  if (canShare) {
    try {
      await navigator.share({ title: t('安装 Miu', 'Get Miu'), url: shareURL });
      return;
    } catch (error) {
      if (error.name === 'AbortError') return;
    }
  }
  await copy('address');
};
// site-nav.js owns language and theme selection.
new MutationObserver(translate).observe(document.documentElement, {
  attributes: true, attributeFilter: ['data-ui'],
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
const deepLink = () => showPanel(location.hash.slice(1));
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
