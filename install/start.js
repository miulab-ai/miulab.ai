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
        : 'mac';

const VALID_PLATS = ['mac', 'win', 'linux', 'android'];
const hashPlat = (location.hash || '').replace(/^#/, '').toLowerCase();
let selected = VALID_PLATS.includes(hashPlat) ? hashPlat : detectedOs;

const VER = '2026.12.26.1';
const MAC_VER = '2026.12.26.2';
const base = 'https://go.miulab.ai/dl/';
const androidApkUrl = base + 'Miu-' + VER + '-android.apk';
const icons = {
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>',
  qr: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zm4 4h3v3h-3zm-4 3h2m3-7h2"/>',
};
const icon = (name) => '<svg aria-hidden="true" viewBox="0 0 24 24">' + icons[name] + '</svg>';
const t = (cn, en) => (document.documentElement.dataset.ui === 'zh' ? cn : en);

const packages = {
  macArm: ['Miu-' + MAC_VER + '-arm64.dmg', 'Mac · Apple Silicon (M1–M4)', 'v' + MAC_VER + ' · macOS 14+ · 68 MB'],
  mac: ['Miu-' + MAC_VER + '-universal.dmg', 'Mac · Universal (Intel / Apple Silicon)', 'v' + MAC_VER + ' · macOS 14+ · 116 MB'],
  win: ['Miu-Setup-' + VER + '-x64.exe', 'Windows', 'v' + VER + ' · Windows 10 / 11 · x64 · 111 MB'],
  x64: ['Miu-' + VER + '-x86_64.AppImage', 'AppImage · x64', 'v' + VER + ' · 139 MB'],
  deb: ['Miu-' + VER + '-amd64.deb', 'Ubuntu / Debian · x64', 'v' + VER + ' · 118 MB'],
  arm: ['Miu-' + VER + '-arm64.AppImage', 'AppImage · ARM64', 'v' + VER + ' · 137 MB'],
  armdeb: ['Miu-' + VER + '-arm64.deb', 'Ubuntu / Debian · ARM64', 'v' + VER + ' · 112 MB'],
  android: ['Miu-' + VER + '-android.apk', 'Android', 'v' + VER + ' · Android 11+ · 32 MB'],
};
let preferMacArm = false;
if (navigator.userAgentData && navigator.userAgentData.getHighEntropyValues) {
  navigator.userAgentData.getHighEntropyValues(['architecture']).then((v) => {
    if (v && v.architecture === 'arm' && !preferMacArm) {
      preferMacArm = true;
      renderPrimary();
    }
  }).catch(() => {});
}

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

// Zero-dependency QR renderer (byte mode, level M, v1..10)
const QR_ECC = [10,16,26,18,24,16,18,22,22,26];
const QR_BLK = [1,1,1,2,2,4,4,4,5,5];
const QR_ALN = [[],[6,18],[6,22],[6,26],[6,30],[6,34],[6,22,38],[6,24,42],[6,26,46],[6,28,50]];
function qrRawMod(v){let r=(16*v+128)*v+64;if(v>=2){const n=Math.floor(v/7)+2;r-=(25*n-10)*n-55;if(v>=7)r-=36;}return r;}
function qrDataCw(v){return Math.floor(qrRawMod(v)/8)-QR_ECC[v-1]*QR_BLK[v-1];}
function qrMul(x,y){let z=0;for(let i=7;i>=0;i--){z=(z<<1)^((z>>>7)*0x11d);z^=((y>>>i)&1)*x;}return z;}
function qrDiv(deg){const r=new Array(deg).fill(0);r[deg-1]=1;let rt=1;for(let i=0;i<deg;i++){for(let j=0;j<r.length;j++){r[j]=qrMul(r[j],rt);if(j+1<r.length)r[j]^=r[j+1];}rt=qrMul(rt,2);}return r;}
function qrRem(dat,div){const r=div.map(()=>0);for(let k=0;k<dat.length;k++){const f=dat[k]^r.shift();r.push(0);for(let i=0;i<div.length;i++)r[i]^=qrMul(div[i],f);}return r;}
function renderQrSvg(text) {
  const bytes = Array.from(new TextEncoder().encode(String(text)));
  let v = 1;
  while (v <= 10 && 4 + (v < 10 ? 8 : 16) + bytes.length * 8 > qrDataCw(v) * 8) v++;
  if (v > 10) return '';
  const cap = qrDataCw(v) * 8, bits = [];
  const put = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
  put(4, 4); put(bytes.length, v < 10 ? 8 : 16);
  for (const b of bytes) put(b, 8);
  put(0, Math.min(4, cap - bits.length));
  put(0, (8 - (bits.length % 8)) % 8);
  for (let p = 0xec; bits.length < cap; p ^= 0xec ^ 0x11) put(p, 8);
  const data = [];
  for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  const nb = QR_BLK[v-1], ecl = QR_ECC[v-1], raw = Math.floor(qrRawMod(v)/8);
  const nShort = nb - (raw % nb), shortLen = Math.floor(raw / nb), div = qrDiv(ecl), blocks = [];
  for (let b = 0, k = 0; b < nb; b++) {
    const dat = data.slice(k, k + shortLen - ecl + (b < nShort ? 0 : 1)); k += dat.length;
    const ecc = qrRem(dat, div); if (b < nShort) dat.push(0); blocks.push(dat.concat(ecc));
  }
  const cw = [];
  for (let ci = 0; ci < blocks[0].length; ci++) for (let bj = 0; bj < blocks.length; bj++) if (ci !== shortLen - ecl || bj >= nShort) cw.push(blocks[bj][ci]);
  const sz = v * 4 + 17, m = [], fn = [];
  for (let y = 0; y < sz; y++) { m.push(new Array(sz).fill(false)); fn.push(new Array(sz).fill(false)); }
  const set = (x, y, dk) => { m[y][x] = dk; fn[y][x] = true; };
  for (let q = 0; q < sz; q++) { set(6, q, q % 2 === 0); set(q, 6, q % 2 === 0); }
  [[3,3],[sz-4,3],[3,sz-4]].forEach((c) => {
    for (let dy=-4;dy<=4;dy++) for (let dx=-4;dx<=4;dx++) {
      const d=Math.max(Math.abs(dx),Math.abs(dy)), x=c[0]+dx, y=c[1]+dy;
      if (x>=0 && x<sz && y>=0 && y<sz) set(x,y,d!==2&&d!==4);
    }
  });
  const al = QR_ALN[v-1], aln = al.length;
  for (let ai=0;ai<aln;ai++) for (let aj=0;aj<aln;aj++) {
    if ((ai===0&&aj===0)||(ai===0&&aj===aln-1)||(ai===aln-1&&aj===0)) continue;
    for (let dy=-2;dy<=2;dy++) for (let dx=-2;dx<=2;dx++) set(al[ai]+dx, al[aj]+dy, Math.max(Math.abs(dx),Math.abs(dy))!==1);
  }
  const fmt = (mask) => {
    let r = mask; for (let fi=0;fi<10;fi++) r = (r<<1)^((r>>>9)*0x537);
    const b = ((mask<<10)|r)^0x5412;
    for (let i=0;i<6;i++) set(i,8,((b>>>(14-i))&1)!==0);
    set(7,8,((b>>>8)&1)!==0); set(8,8,((b>>>7)&1)!==0); set(8,7,((b>>>6)&1)!==0);
    for (let i=0;i<6;i++) set(8,5-i,((b>>>(5-i))&1)!==0);
    for (let i=0;i<8;i++) set(sz-1-i,8,((b>>>i)&1)!==0);
    for (let i=8;i<15;i++) set(8,sz-15+i,((b>>>i)&1)!==0);
    set(8,sz-8,true);
  };
  fmt(0);
  if (v >= 7) {
    let vr = v; for (let vi=0;vi<12;vi++) vr=(vr<<1)^((vr>>>11)*0x1f25);
    const vb = (v<<12)|vr;
    for (let vi=0;vi<18;vi++) { const a=sz-11+(vi%3), c=Math.floor(vi/3), on=((vb>>>vi)&1)!==0; set(a,c,on); set(c,a,on); }
  }
  let idx = 0;
  for (let right=sz-1; right>=1; right-=2) {
    if (right===6) right=5;
    for (let vert=0; vert<sz; vert++) for (let j=0; j<2; j++) {
      const x=right-j, up=((right+1)&2)===0, y=up?sz-1-vert:vert;
      if (!fn[y][x] && idx < cw.length*8) { m[y][x] = ((cw[idx>>>3] >>> (7-(idx&7))) & 1) !== 0; idx++; }
    }
  }
  const masks = [
    (x,y)=>(x+y)%2===0, (x,y)=>y%2===0, (x)=>x%3===0, (x,y)=>(x+y)%3===0,
    (x,y)=>(Math.floor(x/3)+Math.floor(y/2))%2===0, (x,y)=>((x*y)%2)+((x*y)%3)===0,
    (x,y)=>(((x*y)%2)+((x*y)%3))%2===0, (x,y)=>(((x+y)%2)+((x*y)%3))%2===0,
  ];
  const applyM = (k) => { for(let y=0;y<sz;y++) for(let x=0;x<sz;x++) if(!fn[y][x]&&masks[k](x,y)) m[y][x]=!m[y][x]; };
  const pen = () => {
    let p=0, dk=0;
    for(let a=0;a<sz;a++) for(let row=0;row<2;row++){
      let run=1;
      for(let b=1;b<=sz;b++){
        const same=b<sz&&(row?m[a][b]===m[a][b-1]:m[b][a]===m[b-1][a]);
        if(same)run++; else{if(run>=5)p+=run-2;run=1;}
      }
    }
    for(let y=0;y<sz;y++) for(let x=0;x<sz;x++){
      if(m[y][x])dk++;
      if(x<sz-1&&y<sz-1&&m[y][x]===m[y][x+1]&&m[y][x]===m[y+1][x]&&m[y][x]===m[y+1][x+1])p+=3;
    }
    return p+Math.floor(Math.abs(dk*20-sz*sz*10)/(sz*sz))*10;
  };
  let best=0, bestP=Infinity;
  for(let k=0;k<8;k++){applyM(k);fmt(k);const pp=pen();if(pp<bestP){bestP=pp;best=k;}applyM(k);}
  applyM(best); fmt(best);
  const n = sz + 8; let d = '';
  for (let y=0;y<sz;y++) for (let x=0;x<sz;x++) if (m[y][x]) d += 'M'+(x+4)+' '+(y+4)+'h1v1h-1z';
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+n+' '+n+'" shape-rendering="crispEdges"><rect width="'+n+'" height="'+n+'" fill="#fff"/><path fill="#142247" d="'+d+'"/></svg>';
}

function renderPrimary() {
  const tabs = $('plat-tabs');
  if (tabs) {
    tabs.querySelectorAll('.plat-tab').forEach((btn) => {
      const active = btn.dataset.plat === selected;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }
  const androidQrBtn = $('android-qr-btn');
  if (androidQrBtn) androidQrBtn.hidden = selected !== 'android' || isAndroid;

  if (selected === 'mac') {
    const macPkg = preferMacArm ? packages.macArm : packages.mac;
    primary.innerHTML = icon('download') + '<span>' + t('下载 Mac 版', 'Download for Mac') + '</span>';
    primary.href = base + macPkg[0];
    $('detail').textContent = macPkg[2];
  } else if (selected === 'win') {
    primary.innerHTML = icon('download') + '<span>' + t('下载 Windows 版', 'Download for Windows') + '</span>';
    primary.href = base + packages.win[0];
    $('detail').textContent = packages.win[2];
  } else if (selected === 'linux') {
    primary.innerHTML = icon('download') + '<span>' + t('选择 Linux 安装包', 'Get Linux') + '</span>';
    primary.href = '#platforms';
    $('detail').textContent = 'v' + VER + ' · x64 / ARM64 · AppImage / deb';
  } else {
    primary.innerHTML = icon('download') + '<span>' + t('下载 Android 版', 'Download for Android') + '</span>';
    primary.href = androidApkUrl;
    $('detail').textContent = t(
      'v' + VER + ' · Android 11+ · 32 MB · 装好打开 Miu 即可完成配置，无需电脑',
      'v' + VER + ' · Android 11+ · 32 MB · Install and open Miu to complete setup in-app',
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
    '><summary><span>Linux<small>v' + VER + ' · x64 / ARM64 · AppImage / deb</small></span></summary>' +
    ['x64', 'deb', 'arm', 'armdeb'].map(packageLink).join('') +
    '</details>';

  $('systems').innerHTML =
    packageLink('macArm') +
    packageLink('mac') +
    packageLink('win') +
    linuxSection +
    packageLink('android');

  const qrEl = $('android-apk-qr');
  if (qrEl) qrEl.innerHTML = renderQrSvg(androidApkUrl);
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
    if (sheet.open) sheet.close();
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
