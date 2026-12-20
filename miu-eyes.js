/* Miu living-eyes controller: tracks pointer/touch, wanders gently when idle, and blinks naturally. */
(function () {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  function initCat(svg) {
    if (!svg || svg.dataset.miuEyesInit === '1') return;
    var pupils = svg.querySelector('.miu-pupils');
    if (!pupils) return;
    svg.dataset.miuEyesInit = '1';
    var glints = svg.querySelector('.miu-glints');
    var iris = svg.querySelector('.miu-eyes-group');

    pupils.style.transition = 'transform 220ms cubic-bezier(.22, 1, .36, 1)';
    if (glints) glints.style.transition = 'transform 200ms cubic-bezier(.22, 1, .36, 1)';

    var lastMove = 0;
    var maxX = parseFloat(svg.dataset.miuMaxX || '16.5');
    var maxY = parseFloat(svg.dataset.miuMaxY || '15.5');

    function setGaze(nx, ny) {
      var len = Math.hypot(nx, ny);
      if (len > 1) { nx /= len; ny /= len; }
      pupils.style.transform = 'translate(' + (nx * maxX).toFixed(1) + 'px,' + (ny * maxY).toFixed(1) + 'px)';
      if (glints) {
        glints.style.transform = 'translate(' + (nx * (maxX * 0.33)).toFixed(1) + 'px,' + (ny * (maxY * 0.32)).toFixed(1) + 'px)';
      }
    }

    function lookAt(x, y, radius) {
      var r = svg.getBoundingClientRect();
      if (!r.width || !r.height) return;
      var cx = r.left + r.width * 0.56;
      var cy = r.top + r.height * 0.54;
      setGaze((x - cx) / radius, (y - cy) / radius);
    }

    document.addEventListener('pointermove', function (e) {
      if (e.pointerType === 'touch') return;
      lastMove = Date.now();
      lookAt(e.clientX, e.clientY, 210);
    }, { passive: true });

    document.addEventListener('touchstart', function (e) {
      if (!e.touches || !e.touches[0]) return;
      lastMove = Date.now();
      lookAt(e.touches[0].clientX, e.touches[0].clientY, 120);
    }, { passive: true });

    document.addEventListener('touchmove', function (e) {
      if (!e.touches || !e.touches[0]) return;
      lastMove = Date.now();
      lookAt(e.touches[0].clientX, e.touches[0].clientY, 120);
    }, { passive: true });

    var poses = [[-0.9, -0.5], [0.85, -0.45], [-0.8, 0.5], [0.0, 0.0], [0.75, 0.45], [-0.55, -0.65]];
    var poseIdx = 0;
    setInterval(function () {
      if (document.hidden || Date.now() - lastMove < 2000) return;
      var pt = poses[poseIdx];
      poseIdx = (poseIdx + 1) % poses.length;
      setGaze(pt[0], pt[1]);
    }, 2000);

    // Subtle natural blink every 3.6 - 6.2s
    if (iris) {
      iris.style.transformBox = 'fill-box';
      iris.style.transformOrigin = 'center';
      iris.style.transition = 'transform 95ms ease-in-out';
      (function scheduleBlink() {
        setTimeout(function () {
          if (!document.hidden) {
            iris.style.transform = 'scaleY(0.08)';
            setTimeout(function () {
              iris.style.transform = 'scaleY(1)';
            }, 125);
          }
          scheduleBlink();
        }, 3600 + Math.random() * 2600);
      })();
    }
  }

  function boot() {
    document.querySelectorAll('svg[data-miu-eyes]').forEach(initCat);
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();
