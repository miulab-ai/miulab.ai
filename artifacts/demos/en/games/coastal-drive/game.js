import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.174.0/build/three.module.min.js";

// ============================================================================
// Constants & Tuning
// ============================================================================
const STEP = 3.0;              // Longitudinal world grid step (m)
const SLICES = 86;             // 86 * 3m = 255m visible ribbon
const BEHIND_SLICES = 7;       // ~21m behind player
const ROAD_HALF_W = 6.7;       // Total asphalt width = 13.4m
const LANE_W = 3.8;            // 3 lanes: -3.8, 0, +3.8
const LANES = [-LANE_W, 0, LANE_W];
const PLAYER_MAX_X = 5.15;     // Stay cleanly inside guardrails

const STORAGE_BEST_KEY = "g6_sunset_coast_best_v1";
const STORAGE_MUTE_KEY = "g6_sunset_coast_mute_v1";
const STORAGE_NAME_KEY = "miu-name";

// ============================================================================
// Deterministic Hash & Road Spline
// ============================================================================
function hash1(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function hash2(a, b) {
  const s = Math.sin(a * 127.1 + b * 269.5 + 17.3) * 43758.5453123;
  return s - Math.floor(s);
}

function roadX(s) {
  return Math.sin(s * 0.0082) * 19.5 + Math.sin(s * 0.0185 + 1.15) * 9.0;
}

function roadXDeriv(s) {
  return Math.cos(s * 0.0082) * 19.5 * 0.0082 + Math.cos(s * 0.0185 + 1.15) * 9.0 * 0.0185;
}

function roadY(s) {
  return Math.sin(s * 0.0105) * 2.4 + Math.sin(s * 0.024 + 0.7) * 1.05;
}

function roadYDeriv(s) {
  return Math.cos(s * 0.0105) * 2.4 * 0.0105 + Math.cos(s * 0.024 + 0.7) * 1.05 * 0.024;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

// ============================================================================
// Procedural Web Audio Engine
// ============================================================================
class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    try {
      this.muted = localStorage.getItem(STORAGE_MUTE_KEY) === "1";
    } catch {}
    this.started = false;
    this.master = null;
    this.engineGain = null;
    this.engineOsc1 = null;
    this.engineOsc2 = null;
    this.engineFilter = null;
    this.nitroGain = null;
    this.nitroFilter = null;
    this.noiseBuffer = null;
  }

  unlock() {
    if (this.started) {
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      const ctx = new AC();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.7;
      master.connect(ctx.destination);
      this.master = master;

      // Shared white-noise buffer
      const bufLen = ctx.sampleRate * 1.5;
      const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < bufLen; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuffer = buf;

      // Smooth retro V8/GT engine synth
      const engineFilter = ctx.createBiquadFilter();
      engineFilter.type = "lowpass";
      engineFilter.frequency.value = 240;
      engineFilter.Q.value = 2.4;

      const engineGain = ctx.createGain();
      engineGain.gain.value = 0.0001;

      const osc1 = ctx.createOscillator();
      osc1.type = "sawtooth";
      osc1.frequency.value = 54;

      const osc2 = ctx.createOscillator();
      osc2.type = "triangle";
      osc2.frequency.value = 108.5;

      osc1.connect(engineFilter);
      osc2.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(master);

      osc1.start();
      osc2.start();

      this.engineOsc1 = osc1;
      this.engineOsc2 = osc2;
      this.engineFilter = engineFilter;
      this.engineGain = engineGain;

      // Nitro airy jet whoosh loop
      const nitroSrc = ctx.createBufferSource();
      nitroSrc.buffer = buf;
      nitroSrc.loop = true;

      const nitroFilter = ctx.createBiquadFilter();
      nitroFilter.type = "bandpass";
      nitroFilter.frequency.value = 460;
      nitroFilter.Q.value = 1.2;

      const nitroGain = ctx.createGain();
      nitroGain.gain.value = 0.0001;

      nitroSrc.connect(nitroFilter);
      nitroFilter.connect(nitroGain);
      nitroGain.connect(master);
      nitroSrc.start();

      this.nitroFilter = nitroFilter;
      this.nitroGain = nitroGain;

      this.started = true;
    } catch {}
  }

  setMuted(muted) {
    this.muted = !!muted;
    try {
      localStorage.setItem(STORAGE_MUTE_KEY, this.muted ? "1" : "0");
    } catch {}
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.7, this.ctx.currentTime, 0.04);
    }
  }

  updateEngine(speedKmh, boosting, active) {
    if (!this.started || !this.ctx) return;
    const t = this.ctx.currentTime;
    const norm = clamp((speedKmh - 100) / 240, 0, 1.2);
    const baseFreq = 48 + norm * 78 + (boosting ? 26 : 0);
    this.engineOsc1.frequency.setTargetAtTime(baseFreq, t, 0.06);
    this.engineOsc2.frequency.setTargetAtTime(baseFreq * 2.01, t, 0.06);
    this.engineFilter.frequency.setTargetAtTime(210 + norm * 420 + (boosting ? 320 : 0), t, 0.07);

    const targetGain = active ? (boosting ? 0.13 : 0.085) : 0.018;
    this.engineGain.gain.setTargetAtTime(targetGain, t, 0.08);

    const targetNitro = active && boosting ? 0.14 : 0.0001;
    this.nitroGain.gain.setTargetAtTime(targetNitro, t, 0.07);
    this.nitroFilter.frequency.setTargetAtTime(boosting ? 680 + norm * 320 : 380, t, 0.08);
  }

  playNearMiss(combo) {
    if (!this.started || !this.ctx || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;

    // 1. Doppler whoosh (bandpass noise sweep)
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filt = ctx.createBiquadFilter();
    filt.type = "bandpass";
    filt.Q.value = 2.6;
    filt.frequency.setValueAtTime(1150, t);
    filt.frequency.exponentialRampToValueAtTime(240, t + 0.24);

    const wg = ctx.createGain();
    wg.gain.setValueAtTime(0.001, t);
    wg.gain.linearRampToValueAtTime(0.28, t + 0.045);
    wg.gain.exponentialRampToValueAtTime(0.001, t + 0.26);

    src.connect(filt);
    filt.connect(wg);
    wg.connect(this.master);
    src.start(t);
    src.stop(t + 0.28);

    // 2. Ascending pentatonic chime based on combo
    const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];
    const freq = scale[Math.min(combo - 1, scale.length - 1)] || 523.25;

    const osc = ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.5, t + 0.14);

    const cg = ctx.createGain();
    cg.gain.setValueAtTime(0.001, t);
    cg.gain.linearRampToValueAtTime(0.18, t + 0.015);
    cg.gain.exponentialRampToValueAtTime(0.001, t + 0.28);

    osc.connect(cg);
    cg.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.3);
  }

  playRingPickup() {
    if (!this.started || !this.ctx || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const notes = [587.33, 880.0, 1174.66, 1479.98];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      const start = t + idx * 0.036;
      osc.frequency.setValueAtTime(freq, start);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(0.14, start + 0.012);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.24);
      osc.connect(g);
      g.connect(this.master);
      osc.start(start);
      osc.stop(start + 0.26);
    });
  }

  playCrash(fatal) {
    if (!this.started || !this.ctx || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;

    // Low thump
    const osc = ctx.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(fatal ? 135 : 165, t);
    osc.frequency.exponentialRampToValueAtTime(28, t + (fatal ? 0.55 : 0.28));

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.38, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + (fatal ? 0.6 : 0.32));

    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + (fatal ? 0.62 : 0.34));

    // Metallic crunch noise
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filt = ctx.createBiquadFilter();
    filt.type = "lowpass";
    filt.frequency.setValueAtTime(fatal ? 1900 : 1400, t);
    filt.frequency.exponentialRampToValueAtTime(180, t + (fatal ? 0.52 : 0.26));

    const ng = ctx.createGain();
    ng.gain.setValueAtTime(fatal ? 0.36 : 0.24, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + (fatal ? 0.55 : 0.28));

    src.connect(filt);
    filt.connect(ng);
    ng.connect(this.master);
    src.start(t);
    src.stop(t + (fatal ? 0.58 : 0.3));
  }
}

// ============================================================================
// Procedural Textures (Asphalt, Guardrail, Glow Halo, Contact Shadow)
// ============================================================================
function createAsphaltTexture() {
  const w = 512;
  const h = 512;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");

  // Warm sunset-tinted slate asphalt gradient (bright enough to read clearly under golden hour)
  const bg = ctx.createLinearGradient(0, 0, w, 0);
  bg.addColorStop(0.0, "#3d3749");
  bg.addColorStop(0.5, "#453e52");
  bg.addColorStop(1.0, "#4f4354");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle tire wear tracks along the 3 lanes
  const laneCentersU = [0.216, 0.5, 0.784];
  laneCentersU.forEach((u) => {
    const cx = u * w;
    ctx.fillStyle = "rgba(24, 20, 34, 0.28)";
    ctx.fillRect(cx - 28, 0, 15, h);
    ctx.fillRect(cx + 13, 0, 15, h);
  });

  // Fine tactile asphalt grain
  for (let i = 0; i < 6500; i++) {
    const x = (hash1(i * 1.7) * w) | 0;
    const y = (hash1(i * 3.1 + 7) * h) | 0;
    const bright = hash1(i * 5.3 + 2) > 0.5;
    ctx.fillStyle = bright ? "rgba(255, 224, 198, 0.08)" : "rgba(14, 10, 22, 0.1)";
    ctx.fillRect(x, y, 2, 2);
  }

  // Outer coastal shoulder strips
  ctx.fillStyle = "rgba(224, 152, 106, 0.24)";
  ctx.fillRect(0, 0, 28, h);
  ctx.fillRect(w - 28, 0, 28, h);

  // Crisp solid outer edge lines (x = +-5.85m -> u = 0.0634, 0.9366)
  ctx.fillStyle = "#fff1dc";
  ctx.fillRect(Math.round(0.0634 * w) - 5, 0, 10, h);
  ctx.fillRect(Math.round(0.9366 * w) - 5, 0, 10, h);

  // Crisp amber-white dashed lane dividers (x = +-1.9m -> u = 0.3582, 0.6418)
  ctx.fillStyle = "#ffe5ad";
  const dashLeft = Math.round(0.3582 * w) - 5;
  const dashRight = Math.round(0.6418 * w) - 5;
  ctx.fillRect(dashLeft, 36, 10, 236);
  ctx.fillRect(dashRight, 36, 10, 236);

  // Subtle center rumble reflector dots
  ctx.fillStyle = "rgba(255, 200, 110, 0.72)";
  ctx.fillRect(dashLeft + 2, 376, 6, 22);
  ctx.fillRect(dashRight + 2, 376, 6, 22);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createGuardrailTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");

  // Alternating coastal red-white barrier stripes
  ctx.fillStyle = "#f5e8d8";
  ctx.fillRect(0, 0, 256, 64);

  ctx.fillStyle = "#df4a3d";
  ctx.fillRect(0, 0, 128, 44);

  // Lower metallic rail shadow
  ctx.fillStyle = "rgba(38, 24, 34, 0.34)";
  ctx.fillRect(0, 44, 256, 20);

  // Highlight lip
  ctx.fillStyle = "rgba(255, 245, 224, 0.45)";
  ctx.fillRect(0, 4, 256, 5);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createRadialGlowTexture(innerColor, midColor, outerColor) {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
  g.addColorStop(0, innerColor);
  g.addColorStop(0.35, midColor);
  g.addColorStop(1, outerColor);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ============================================================================
// Stylized Sky Dome Shader & Sunset Sun
// ============================================================================
function createSunsetSky() {
  const skyGroup = new THREE.Group();

  const sunDir = new THREE.Vector3(0.25, 0.145, -0.957).normalize();

  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uSunDir: { value: sunDir.clone() },
      uZenith: { value: new THREE.Color("#161d42") },
      uUpper: { value: new THREE.Color("#563262") },
      uMid: { value: new THREE.Color("#d96552") },
      uHorizon: { value: new THREE.Color("#ffc373") },
      uLower: { value: new THREE.Color("#2b2340") },
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uSunDir;
      uniform vec3 uZenith;
      uniform vec3 uUpper;
      uniform vec3 uMid;
      uniform vec3 uHorizon;
      uniform vec3 uLower;
      varying vec3 vWorldDir;

      void main() {
        vec3 d = normalize(vWorldDir);
        float h = d.y;

        vec3 col;
        if (h < 0.0) {
          col = mix(uHorizon, uLower, clamp(-h * 4.2, 0.0, 1.0));
        } else {
          float t1 = smoothstep(0.0, 0.11, h);
          float t2 = smoothstep(0.09, 0.34, h);
          float t3 = smoothstep(0.28, 0.78, h);
          col = mix(uHorizon, uMid, t1);
          col = mix(col, uUpper, t2);
          col = mix(col, uZenith, t3);
        }

        // Broad golden solar scattering glow
        float sunDot = max(dot(d, normalize(uSunDir)), 0.0);
        col += vec3(1.0, 0.72, 0.38) * pow(sunDot, 7.0) * 0.42;
        col += vec3(1.0, 0.89, 0.66) * pow(sunDot, 48.0) * 0.55;
        col += vec3(1.0, 0.96, 0.84) * smoothstep(0.9968, 0.9986, sunDot) * 1.15;

        // Subtle horizon band haze
        float horizonBand = exp(-abs(h - 0.015) * 18.0);
        col = mix(col, vec3(1.0, 0.78, 0.54), horizonBand * 0.22);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const dome = new THREE.Mesh(new THREE.SphereGeometry(340, 32, 24), skyMat);
  skyGroup.add(dome);

  // Additive soft solar halo billboard
  const haloTex = createRadialGlowTexture(
    "rgba(255, 246, 212, 0.95)",
    "rgba(255, 166, 92, 0.38)",
    "rgba(255, 120, 72, 0.0)"
  );
  const sunHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: haloTex,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    })
  );
  sunHalo.position.copy(sunDir).multiplyScalar(270);
  sunHalo.scale.set(112, 112, 1);
  skyGroup.add(sunHalo);

  // Stylized low-poly golden-hour cloud bands
  const cloudMat = new THREE.MeshBasicMaterial({
    color: "#f6a27e",
    transparent: true,
    opacity: 0.52,
    fog: false,
  });
  const cloudAccentMat = new THREE.MeshBasicMaterial({
    color: "#ffd79c",
    transparent: true,
    opacity: 0.44,
    fog: false,
  });

  const cloudData = [
    { a: -0.55, y: 46, r: 225, sx: 48, sy: 4.5, sz: 14 },
    { a: -0.15, y: 34, r: 235, sx: 62, sy: 5.0, sz: 16 },
    { a: 0.22, y: 42, r: 220, sx: 54, sy: 4.2, sz: 12 },
    { a: 0.62, y: 29, r: 230, sx: 68, sy: 5.2, sz: 16 },
    { a: 0.95, y: 50, r: 215, sx: 44, sy: 4.0, sz: 12 },
    { a: -0.92, y: 38, r: 225, sx: 52, sy: 4.4, sz: 13 },
  ];
  const cloudGeo = new THREE.DodecahedronGeometry(1, 0);
  cloudData.forEach((c, idx) => {
    const cg = new THREE.Group();
    const m1 = new THREE.Mesh(cloudGeo, idx % 2 === 0 ? cloudMat : cloudAccentMat);
    m1.scale.set(c.sx * 0.5, c.sy, c.sz * 0.5);
    cg.add(m1);
    const m2 = new THREE.Mesh(cloudGeo, cloudAccentMat);
    m2.position.set(c.sx * 0.22, -c.sy * 0.28, 2);
    m2.scale.set(c.sx * 0.34, c.sy * 0.65, c.sz * 0.4);
    cg.add(m2);
    cg.position.set(Math.sin(c.a) * c.r, c.y, -Math.cos(c.a) * c.r);
    cg.rotation.y = -c.a;
    skyGroup.add(cg);
  });

  return { skyGroup, sunDir };
}

// ============================================================================
// Low-Poly Retro Sports Car Builder (Player)
// ============================================================================
function createPlayerCar() {
  const root = new THREE.Group();
  const chassis = new THREE.Group();
  root.add(chassis);

  const bodyMat = new THREE.MeshStandardMaterial({
    color: "#f04944",
    roughness: 0.28,
    metalness: 0.38,
    flatShading: true,
  });
  const stripeMat = new THREE.MeshStandardMaterial({
    color: "#fff2dc",
    roughness: 0.35,
    metalness: 0.15,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: "#1e1d26",
    roughness: 0.72,
    metalness: 0.2,
    flatShading: true,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: "#182238",
    roughness: 0.08,
    metalness: 0.85,
  });
  const tailLightMat = new THREE.MeshStandardMaterial({
    color: "#ff2e38",
    emissive: "#ff1f2d",
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: "#fff5d6",
    emissive: "#ffdf99",
    emissiveIntensity: 1.8,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: "#e6dbc8",
    roughness: 0.2,
    metalness: 0.85,
  });

  // Lower splitter & chassis base
  const lower = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.3, 4.46), trimMat);
  lower.position.set(0, 0.44, 0);
  lower.castShadow = true;
  chassis.add(lower);

  // Main sculpted wedge body
  const mainBody = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.44, 4.26), bodyMat);
  mainBody.position.set(0, 0.74, 0.02);
  mainBody.castShadow = true;
  chassis.add(mainBody);

  // Tapered nose hood
  const nose = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.32, 1.35), bodyMat);
  nose.position.set(0, 0.68, -1.62);
  nose.rotation.x = 0.12;
  nose.castShadow = true;
  chassis.add(nose);

  // Wide rear fender haunches
  const rearHaunch = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.38, 1.56), bodyMat);
  rearHaunch.position.set(0, 0.82, 1.18);
  rearHaunch.castShadow = true;
  chassis.add(rearHaunch);

  // Cream racing stripe down hood & roof
  const hoodStripe = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.03, 1.75), stripeMat);
  hoodStripe.position.set(0, 0.96, -1.25);
  hoodStripe.rotation.x = 0.07;
  chassis.add(hoodStripe);

  // Cabin greenhouse
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.46, 1.88), glassMat);
  cabin.position.set(0, 1.16, 0.14);
  cabin.castShadow = true;
  chassis.add(cabin);

  // Roof cap
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.1, 1.24), bodyMat);
  roof.position.set(0, 1.4, 0.18);
  chassis.add(roof);

  const roofStripe = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.03, 1.25), stripeMat);
  roofStripe.position.set(0, 1.455, 0.18);
  chassis.add(roofStripe);

  // Rear fastback louvers
  const louver = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.24, 0.78), trimMat);
  louver.position.set(0, 1.09, 1.24);
  louver.rotation.x = 0.38;
  chassis.add(louver);

  // Iconic retro GT rear wing
  const wingBlade = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.08, 0.38), bodyMat);
  wingBlade.position.set(0, 1.24, 1.98);
  wingBlade.rotation.x = -0.08;
  wingBlade.castShadow = true;
  chassis.add(wingBlade);

  const strutGeo = new THREE.BoxGeometry(0.08, 0.28, 0.2);
  [-0.78, 0.78].forEach((sx) => {
    const strut = new THREE.Mesh(strutGeo, trimMat);
    strut.position.set(sx, 1.09, 1.96);
    chassis.add(strut);
  });

  // Side air intake accents
  const intakeGeo = new THREE.BoxGeometry(0.06, 0.24, 0.84);
  [-1.02, 1.02].forEach((sx) => {
    const intake = new THREE.Mesh(intakeGeo, trimMat);
    intake.position.set(sx, 0.74, 0.56);
    chassis.add(intake);
  });

  // Rear light bar panel + glowing red twin tail lights
  const rearPanel = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.32, 0.08), trimMat);
  rearPanel.position.set(0, 0.76, 2.15);
  chassis.add(rearPanel);

  const tailBar = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.12, 0.06), tailLightMat);
  tailBar.position.set(0, 0.78, 2.19);
  chassis.add(tailBar);

  // Front headlights
  const hlGeo = new THREE.BoxGeometry(0.42, 0.12, 0.08);
  [-0.66, 0.66].forEach((sx) => {
    const hl = new THREE.Mesh(hlGeo, headlightMat);
    hl.position.set(sx, 0.66, -2.23);
    chassis.add(hl);
  });

  // Twin chrome exhausts + Nitro flame cones
  const exhaustGeo = new THREE.CylinderGeometry(0.08, 0.09, 0.26, 8);
  exhaustGeo.rotateX(Math.PI / 2);
  const flameGeo = new THREE.ConeGeometry(0.115, 0.92, 7);
  flameGeo.rotateX(Math.PI / 2);
  flameGeo.translate(0, 0, 0.46);

  const flameOuterMat = new THREE.MeshBasicMaterial({
    color: "#ff9e4a",
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const flameInnerMat = new THREE.MeshBasicMaterial({
    color: "#76f2ff",
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const flames = [];
  [-0.48, 0.48].forEach((sx) => {
    const ex = new THREE.Mesh(exhaustGeo, chromeMat);
    ex.position.set(sx, 0.41, 2.24);
    chassis.add(ex);

    const flameGroup = new THREE.Group();
    flameGroup.position.set(sx, 0.41, 2.34);
    const outer = new THREE.Mesh(flameGeo, flameOuterMat);
    const inner = new THREE.Mesh(flameGeo, flameInnerMat);
    inner.scale.set(0.58, 0.58, 0.72);
    flameGroup.add(outer, inner);
    flameGroup.visible = false;
    chassis.add(flameGroup);
    flames.push(flameGroup);
  });

  // Dynamic rear tail-light / nitro glow light
  const rearLight = new THREE.PointLight("#ff453a", 1.2, 7.5);
  rearLight.position.set(0, 0.65, 2.6);
  chassis.add(rearLight);

  // Soft contact shadow underneath
  const shadowTex = createRadialGlowTexture(
    "rgba(12, 8, 22, 0.72)",
    "rgba(12, 8, 22, 0.42)",
    "rgba(12, 8, 22, 0.0)"
  );
  const contactShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.1, 5.5),
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
    })
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.set(0, 0.04, 0.05);
  root.add(contactShadow);

  // 4 Articulated Wheels
  const tireGeo = new THREE.CylinderGeometry(0.37, 0.37, 0.3, 12);
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.315, 6);
  rimGeo.rotateZ(Math.PI / 2);
  const tireMat = new THREE.MeshStandardMaterial({ color: "#191920", roughness: 0.85 });
  const rimMat = new THREE.MeshStandardMaterial({ color: "#e5d5bc", roughness: 0.28, metalness: 0.78 });

  const wheels = [];
  const frontSteerPivots = [];
  const wheelCoords = [
    { x: -1.03, y: 0.37, z: -1.38, front: true },
    { x: 1.03, y: 0.37, z: -1.38, front: true },
    { x: -1.06, y: 0.39, z: 1.32, front: false },
    { x: 1.06, y: 0.39, z: 1.32, front: false },
  ];

  wheelCoords.forEach((wc) => {
    const pivot = new THREE.Group();
    pivot.position.set(wc.x, wc.y, wc.z);
    const spinGroup = new THREE.Group();
    const tire = new THREE.Mesh(tireGeo, tireMat);
    const rim = new THREE.Mesh(rimGeo, rimMat);
    spinGroup.add(tire, rim);
    if (!wc.front) spinGroup.scale.set(1.12, 1.05, 1.05);
    pivot.add(spinGroup);
    root.add(pivot);
    wheels.push(spinGroup);
    if (wc.front) frontSteerPivots.push(pivot);
  });

  return {
    root,
    chassis,
    wheels,
    frontSteerPivots,
    flames,
    tailLightMat,
    rearLight,
  };
}

// ============================================================================
// Low-Poly Traffic Car Factory (3 Coastal Silhouettes)
// ============================================================================
const TRAFFIC_PALETTE = [
  { type: "sedan", body: "#e8ad45", accent: "#fff1d4" },   // Mustard gold retro sedan
  { type: "hatch", body: "#3bb3a6", accent: "#e8f8f5" },   // Coastal mint hatch
  { type: "van",   body: "#2b8792", accent: "#f8ebd4" },   // Surf camper van
  { type: "sedan", body: "#efe5d5", accent: "#d96846" },   // Cream coastal coupe
  { type: "hatch", body: "#5486d6", accent: "#e8effc" },   // Azure hatch
  { type: "van",   body: "#d96b52", accent: "#fae8d0" },   // Terracotta camper van
];

function createTrafficCar(styleIndex) {
  const cfg = TRAFFIC_PALETTE[styleIndex % TRAFFIC_PALETTE.length];
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: cfg.body,
    roughness: 0.36,
    metalness: 0.25,
    flatShading: true,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: cfg.accent,
    roughness: 0.45,
    metalness: 0.1,
    flatShading: true,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: "#1b2438",
    roughness: 0.12,
    metalness: 0.72,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: "#212029", roughness: 0.8 });
  const tailMat = new THREE.MeshStandardMaterial({
    color: "#ff353d",
    emissive: "#ff1e29",
    emissiveIntensity: 1.7,
  });

  if (cfg.type === "van") {
    // Iconic two-tone coastal surf van + surfboard on roof!
    const lower = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.78, 4.45), bodyMat);
    lower.position.set(0, 0.76, 0);
    lower.castShadow = true;
    group.add(lower);

    const upper = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.66, 4.15), accentMat);
    upper.position.set(0, 1.44, 0.04);
    upper.castShadow = true;
    group.add(upper);

    const win = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.44, 3.65), glassMat);
    win.position.set(0, 1.4, -0.08);
    group.add(win);

    // Mini surfboard on roof
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.08, 2.35),
      new THREE.MeshStandardMaterial({ color: "#ff7e5f", roughness: 0.35 })
    );
    board.position.set(0.24, 1.84, 0.1);
    group.add(board);
  } else if (cfg.type === "hatch") {
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.56, 3.85), bodyMat);
    base.position.set(0, 0.66, 0);
    base.castShadow = true;
    group.add(base);

    const top = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.52, 2.1), glassMat);
    top.position.set(0, 1.16, 0.18);
    group.add(top);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.09, 1.65), accentMat);
    roof.position.set(0, 1.44, 0.22);
    group.add(roof);
  } else {
    // Boxy 80s coastal sedan
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.54, 4.3), bodyMat);
    base.position.set(0, 0.64, 0);
    base.castShadow = true;
    group.add(base);

    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.48, 2.05), glassMat);
    cab.position.set(0, 1.12, 0.05);
    group.add(cab);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.08, 1.45), bodyMat);
    roof.position.set(0, 1.38, 0.08);
    group.add(roof);
  }

  // Bumper & glowing tail lights (visible from behind as player approaches)
  const zBack = cfg.type === "hatch" ? 1.94 : 2.18;
  const bumper = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.22, 0.12), trimMat);
  bumper.position.set(0, 0.42, zBack);
  group.add(bumper);

  [-0.66, 0.66].forEach((tx) => {
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.08), tailMat);
    tl.position.set(tx, 0.72, zBack + 0.03);
    group.add(tl);
  });

  // Wheels
  const wheelGeo = new THREE.CylinderGeometry(0.35, 0.35, 0.26, 10);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheels = [];
  const zOff = cfg.type === "hatch" ? 1.22 : 1.38;
  [
    [-0.98, 0.35, -zOff],
    [0.98, 0.35, -zOff],
    [-0.98, 0.35, zOff],
    [0.98, 0.35, zOff],
  ].forEach(([wx, wy, wz]) => {
    const w = new THREE.Mesh(wheelGeo, trimMat);
    w.position.set(wx, wy, wz);
    group.add(w);
    wheels.push(w);
  });

  return { group, wheels };
}

// ============================================================================
// Golden Nitro Ring Builder
// ============================================================================
function createNitroRingMesh(glowTex) {
  const group = new THREE.Group();

  const ringMat = new THREE.MeshStandardMaterial({
    color: "#ffd966",
    emissive: "#ff9b2e",
    emissiveIntensity: 1.5,
    roughness: 0.22,
    metalness: 0.75,
    flatShading: true,
  });

  const outer = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.14, 7, 16), ringMat);
  outer.position.y = 1.48;
  group.add(outer);

  const coreMat = new THREE.MeshStandardMaterial({
    color: "#fff7cc",
    emissive: "#6eeeff",
    emissiveIntensity: 1.6,
    roughness: 0.15,
  });
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), coreMat);
  core.position.y = 1.48;
  group.add(core);

  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex,
      color: "#ffc86b",
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  halo.position.y = 1.48;
  halo.scale.set(3.8, 3.8, 1);
  group.add(halo);

  return { group, outer, core };
}

// ============================================================================
// Roadside Scenery Builders (Cypress/Pine Trees, Streetlamps, Sea Stacks)
// ============================================================================
function createCoastalTree(variant) {
  const g = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: "#6e4736", roughness: 0.92, flatShading: true });
  const leafColors = ["#3c5944", "#4d6b47", "#2e4b3f", "#5e7548"];
  const leafMat = new THREE.MeshStandardMaterial({
    color: leafColors[variant % leafColors.length],
    roughness: 0.88,
    flatShading: true,
  });

  if (variant % 2 === 0) {
    // Tall slender Mediterranean cypress
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 1.8, 6), trunkMat);
    trunk.position.y = 0.9;
    g.add(trunk);

    const c1 = new THREE.Mesh(new THREE.ConeGeometry(1.05, 4.6, 7), leafMat);
    c1.position.y = 3.8;
    g.add(c1);

    const c2 = new THREE.Mesh(new THREE.ConeGeometry(0.75, 3.2, 7), leafMat);
    c2.position.y = 5.4;
    g.add(c2);
  } else {
    // Tiered coastal umbrella pine
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 2.8, 6), trunkMat);
    trunk.position.y = 1.4;
    g.add(trunk);

    const t1 = new THREE.Mesh(new THREE.ConeGeometry(1.9, 2.0, 7), leafMat);
    t1.position.y = 3.4;
    g.add(t1);

    const t2 = new THREE.Mesh(new THREE.ConeGeometry(1.45, 1.8, 7), leafMat);
    t2.position.y = 4.6;
    g.add(t2);
  }
  return g;
}

function createStreetLamp(glowTex) {
  const g = new THREE.Group();
  const poleMat = new THREE.MeshStandardMaterial({ color: "#3d3345", roughness: 0.55, metalness: 0.55 });
  const bulbMat = new THREE.MeshBasicMaterial({ color: "#ffe7aa" });

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, 6.2, 6), poleMat);
  pole.position.y = 3.1;
  g.add(pole);

  const arm = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.1, 0.1), poleMat);
  arm.position.set(0.85, 6.1, 0);
  arm.rotation.z = 0.08;
  g.add(arm);

  const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.12, 0.24), bulbMat);
  bulb.position.set(1.66, 6.08, 0);
  g.add(bulb);

  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex,
      color: "#ffc97a",
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  halo.position.set(1.66, 6.0, 0);
  halo.scale.set(4.2, 4.2, 1);
  g.add(halo);

  return g;
}

function createMileMarker() {
  const g = new THREE.Group();
  const postMat = new THREE.MeshStandardMaterial({ color: "#f6ead9", roughness: 0.5 });
  const redMat = new THREE.MeshStandardMaterial({
    color: "#ff5c47",
    emissive: "#ff4433",
    emissiveIntensity: 0.65,
  });
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.05, 0.14), postMat);
  post.position.y = 0.52;
  g.add(post);

  const cap = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 0.16), redMat);
  cap.position.y = 0.92;
  g.add(cap);
  return g;
}

// ============================================================================
// Dynamic Ribbon Meshes (Road, Guardrails, Terracotta Cliffs, Shore, Ocean)
// ============================================================================
function buildRibbonGeometry(rows, cols) {
  const geo = new THREE.BufferGeometry();
  const vertCount = rows * cols;
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const colors = new Float32Array(vertCount * 3);

  const indices = [];
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < cols - 1; c++) {
      const a = r * cols + c;
      const b = r * cols + (c + 1);
      const d = (r + 1) * cols + c;
      const e = (r + 1) * cols + (c + 1);
      indices.push(a, b, d, b, e, d);
    }
  }

  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.setIndex(indices);
  return geo;
}

// Cliff terrain lateral cross-section (ordered left-to-right so +X x -Z = +Y upward normals!)
const CLIFF_OFFSETS = [-90.0, -61.0, -39.0, -24.0, -14.5, -8.8, -6.7];
const CLIFF_BASE_H  = [ 26.0,  33.0,  24.5,  14.2,   5.6,  0.8,  0.0];
const CLIFF_COLORS  = [
  new THREE.Color("#523b56"), // twilight ridge
  new THREE.Color("#63744d"), // Mediterranean sage bluff
  new THREE.Color("#cc6f4b"), // upper terracotta
  new THREE.Color("#e68d54"), // sunlit ochre ridge
  new THREE.Color("#c46144"), // terracotta cliff face
  new THREE.Color("#c87e58"), // warm verge rock
  new THREE.Color("#d4a474"), // sandy verge
];

// Right-side coastal embankment dropping down to water
const SHORE_OFFSETS = [6.7, 8.6, 13.5, 19.5];
const SHORE_COLORS  = [
  new THREE.Color("#be8d64"),
  new THREE.Color("#a85942"),
  new THREE.Color("#c98a5b"),
  new THREE.Color("#f0d0a8"), // sunlit shoreline foam edge
];

function cliffHeightAt(segId, col) {
  const lastCol = CLIFF_OFFSETS.length - 1;
  if (col === lastCol) return -0.02;
  const distFromRoad = lastCol - col; // 1 .. 6
  const base = CLIFF_BASE_H[col];
  const n1 = Math.sin(segId * 0.19 + distFromRoad * 1.4) * 0.5 + 0.5;
  const n2 = hash2(segId, distFromRoad * 7 + 3);
  const amp = distFromRoad === 1 ? 0.55 : distFromRoad * 2.15;
  return base + (n1 * 0.62 + n2 * 0.38 - 0.35) * amp;
}

// ============================================================================
// Main Game Controller
// ============================================================================
const canvas = document.getElementById("stage");
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: "high-performance",
  preserveDrawingBuffer: true,
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2("#d47358", 0.0053);

const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.4, 420);

// Sunset lighting rig
const hemiLight = new THREE.HemisphereLight("#ffca96", "#3d2842", 1.05);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight("#ffb063", 2.25);
sunLight.position.set(36, 22, -48);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(1024, 1024);
sunLight.shadow.camera.near = 10;
sunLight.shadow.camera.far = 120;
sunLight.shadow.camera.left = -16;
sunLight.shadow.camera.right = 16;
sunLight.shadow.camera.top = 18;
sunLight.shadow.camera.bottom = -14;
sunLight.shadow.bias = -0.0012;
scene.add(sunLight);

// Subtle cool-rose fill from cliff side so shadow faces stay rich, never muddy black
const fillLight = new THREE.DirectionalLight("#a86a9e", 0.58);
fillLight.position.set(-28, 12, 18);
scene.add(fillLight);

// Sky & Sun
const { skyGroup, sunDir } = createSunsetSky();
scene.add(skyGroup);

const glowTex = createRadialGlowTexture(
  "rgba(255, 250, 224, 0.95)",
  "rgba(255, 190, 102, 0.45)",
  "rgba(255, 120, 72, 0.0)"
);

// 1. Road ribbon
const roadGeo = buildRibbonGeometry(SLICES, 2);
const asphaltTex = createAsphaltTexture();
const roadMat = new THREE.MeshStandardMaterial({
  map: asphaltTex,
  roughness: 0.78,
  metalness: 0.08,
});
const roadMesh = new THREE.Mesh(roadGeo, roadMat);
roadMesh.receiveShadow = true;
roadMesh.frustumCulled = false;
scene.add(roadMesh);

// 2. Right Coastal Red-White Guardrail Ribbon (2-row vertical strip)
const railGeo = buildRibbonGeometry(SLICES, 2);
const railMat = new THREE.MeshStandardMaterial({
  map: createGuardrailTexture(),
  roughness: 0.48,
  metalness: 0.22,
  side: THREE.DoubleSide,
});
const rightRailMesh = new THREE.Mesh(railGeo, railMat);
rightRailMesh.frustumCulled = false;
scene.add(rightRailMesh);

// Left sandstone retaining curb
const leftCurbGeo = buildRibbonGeometry(SLICES, 2);
const leftCurbMat = new THREE.MeshStandardMaterial({
  color: "#c98562",
  roughness: 0.86,
  side: THREE.DoubleSide,
});
const leftCurbMesh = new THREE.Mesh(leftCurbGeo, leftCurbMat);
leftCurbMesh.frustumCulled = false;
scene.add(leftCurbMesh);

// 3. Left Terracotta/Ochre Coastal Cliff Terrain
const cliffGeo = buildRibbonGeometry(SLICES, CLIFF_OFFSETS.length);
const cliffMat = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.92,
  metalness: 0.04,
  flatShading: true,
});
const cliffMesh = new THREE.Mesh(cliffGeo, cliffMat);
cliffMesh.frustumCulled = false;
scene.add(cliffMesh);

// 4. Right Coastal Embankment down to Waterline
const shoreGeo = buildRibbonGeometry(SLICES, SHORE_OFFSETS.length);
const shoreMat = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.9,
  metalness: 0.05,
  flatShading: true,
});
const shoreMesh = new THREE.Mesh(shoreGeo, shoreMat);
shoreMesh.frustumCulled = false;
scene.add(shoreMesh);

// 5. Shimmering Sunset Ocean Plane
const OCEAN_ROWS = 42;
const OCEAN_COLS = 30;
const oceanGeo = buildRibbonGeometry(OCEAN_ROWS, OCEAN_COLS);
const oceanMat = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.24,
  metalness: 0.45,
  flatShading: true,
});
const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
oceanMesh.frustumCulled = false;
scene.add(oceanMesh);

// 6. Distant Silhouetted Coastal Sea-Stacks / Islands
const seaStacks = [];
const islandMat = new THREE.MeshStandardMaterial({
  color: "#5d3b54",
  roughness: 0.92,
  flatShading: true,
});
for (let i = 0; i < 6; i++) {
  const g = new THREE.Group();
  const h = 11 + hash1(i * 11 + 2) * 18;
  const r = 10 + hash1(i * 7 + 5) * 14;
  const rock = new THREE.Mesh(new THREE.ConeGeometry(r, h, 6), islandMat);
  rock.position.y = h * 0.42;
  rock.scale.set(1.2, 1, 0.85);
  g.add(rock);
  const sub = new THREE.Mesh(new THREE.ConeGeometry(r * 0.65, h * 0.6, 5), islandMat);
  sub.position.set(r * 0.55, h * 0.24, 2);
  g.add(sub);
  scene.add(g);
  seaStacks.push({
    group: g,
    s: i * 165 + 90,
    xOff: 78 + hash1(i * 13 + 1) * 95,
  });
}

// 7. Pooled Roadside Props (Trees, Streetlamps, Mile Markers)
const TREE_SPACING = 11; // meters
const TREE_COUNT = 26;
const trees = [];
for (let i = 0; i < TREE_COUNT; i++) {
  const mesh = createCoastalTree(i);
  scene.add(mesh);
  trees.push(mesh);
}

const LAMP_SPACING = 30;
const LAMP_COUNT = 10;
const lamps = [];
for (let i = 0; i < LAMP_COUNT; i++) {
  const mesh = createStreetLamp(glowTex);
  scene.add(mesh);
  lamps.push(mesh);
}

const MARKER_SPACING = 15;
const MARKER_COUNT = 18;
const markers = [];
for (let i = 0; i < MARKER_COUNT; i++) {
  const mesh = createMileMarker();
  scene.add(mesh);
  markers.push(mesh);
}

// 8. Player Sports Car
const playerCar = createPlayerCar();
scene.add(playerCar.root);

// 9. Pooled Traffic Cars
const TRAFFIC_POOL_SIZE = 12;
const trafficPool = [];
for (let i = 0; i < TRAFFIC_POOL_SIZE; i++) {
  const built = createTrafficCar(i);
  built.group.visible = false;
  scene.add(built.group);
  trafficPool.push({
    ...built,
    active: false,
    s: 0,
    lane: 0,
    x: 0,
    speedMS: 20,
    nearMissed: false,
    collided: false,
  });
}

// 10. Pooled Golden Nitro Rings
const RING_POOL_SIZE = 8;
const ringPool = [];
for (let i = 0; i < RING_POOL_SIZE; i++) {
  const built = createNitroRingMesh(glowTex);
  built.group.visible = false;
  scene.add(built.group);
  ringPool.push({
    ...built,
    active: false,
    s: 0,
    x: 0,
    collected: false,
  });
}

// 11. Pooled Particle System (Sparks, Nitro Embers, Crash Burst)
const PARTICLE_COUNT = 110;
const particleGeo = new THREE.OctahedronGeometry(0.085, 0);
const particles = [];
for (let i = 0; i < PARTICLE_COUNT; i++) {
  const mat = new THREE.MeshBasicMaterial({
    color: "#ffd070",
    transparent: true,
    opacity: 1,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(particleGeo, mat);
  mesh.visible = false;
  scene.add(mesh);
  particles.push({
    mesh,
    mat,
    active: false,
    vx: 0,
    vy: 0,
    vz: 0,
    life: 0,
    maxLife: 0.5,
    scale: 1,
  });
}
let particleCursor = 0;

function spawnParticles(x, y, z, count, opts = {}) {
  const {
    color = "#ffcf6e",
    speed = 8,
    spreadX = 5,
    spreadY = 4,
    biasZ = 6,
    life = 0.45,
    scale = 1.0,
  } = opts;
  for (let i = 0; i < count; i++) {
    const p = particles[particleCursor];
    particleCursor = (particleCursor + 1) % PARTICLE_COUNT;
    p.active = true;
    p.mesh.visible = true;
    p.mesh.position.set(x, y, z);
    p.vx = (Math.random() - 0.5) * spreadX * 2;
    p.vy = Math.random() * spreadY + 1.2;
    p.vz = biasZ + (Math.random() - 0.5) * speed;
    p.life = life * (0.65 + Math.random() * 0.55);
    p.maxLife = p.life;
    p.scale = scale * (0.6 + Math.random() * 0.8);
    p.mat.color.set(color);
    p.mat.opacity = 1;
    p.mesh.scale.setScalar(p.scale);
  }
}

// ============================================================================
// Game State
// ============================================================================
const sound = new SoundEngine();

const state = {
  mode: "title",        // "title" | "playing" | "crashing" | "gameover"
  worldS: 0,            // Longitudinal meters traveled
  runDist: 0,           // Current run meters
  speedMS: 42,          // Current speed in m/s (1 m/s = 3.6 km/h)
  playerX: 0,           // Lateral offset on road
  playerVx: 0,
  steerInput: 0,        // -1 .. +1
  steerVisual: 0,
  carRoll: 0,
  carPitch: 0,
  carYawCrash: 0,
  carSpinVel: 0,
  shields: 3,
  invulnTimer: 0,
  nitro: 1.0,           // 0 .. 1
  boosting: false,
  nitroKeyHeld: false,
  nitroBtnHeld: false,
  score: 0,
  combo: 0,
  maxCombo: 0,
  comboTimer: 0,
  hitstopTimer: 0,
  crashTimer: 0,
  trauma: 0,
  fovBoost: 0,
  time: 0,
  nextTrafficS: 95,
  nextRingS: 135,
  bestLocal: loadLocalBest(),
  isNewBest: false,
  lastSavedRemoteBest: 0,
};

function loadLocalBest() {
  try {
    const raw = localStorage.getItem(STORAGE_BEST_KEY);
    if (!raw) return { score: 0, distance: 0, maxCombo: 0 };
    const parsed = JSON.parse(raw);
    return {
      score: Number(parsed.score) || 0,
      distance: Number(parsed.distance) || 0,
      maxCombo: Number(parsed.maxCombo) || 0,
    };
  } catch {
    return { score: 0, distance: 0, maxCombo: 0 };
  }
}

function saveLocalBest(record) {
  try {
    localStorage.setItem(STORAGE_BEST_KEY, JSON.stringify(record));
  } catch {}
}

// ============================================================================
// World Geometry Updater (Runs every frame with ZERO allocations)
// ============================================================================
const tmpColor = new THREE.Color();
const oceanDeep = new THREE.Color("#133659");
const oceanMid = new THREE.Color("#235d7a");
const oceanWarm = new THREE.Color("#e07a52");
const oceanGold = new THREE.Color("#ffe094");

let baseRoadX = 0;
let baseRoadY = 0;
let baseSlopeX = 0;

function sampleRoadPoint(s, latX = 0) {
  const ds = s - state.worldS;
  const cx = roadX(s) - baseRoadX - ds * baseSlopeX;
  const cy = roadY(s) - baseRoadY;
  const z = -ds;
  const yaw = -Math.atan(roadXDeriv(s) - baseSlopeX);
  return { x: cx + latX, y: cy, z, yaw };
}

function updateWorldRibbons(t) {
  baseRoadX = roadX(state.worldS);
  baseRoadY = roadY(state.worldS);
  baseSlopeX = roadXDeriv(state.worldS);

  // Rotate sky subtly with highway heading so the sunset sweeps gracefully across curves
  skyGroup.rotation.y = Math.atan(baseSlopeX) * 0.62;

  const baseIdx = Math.floor(state.worldS / STEP);

  const rPos = roadGeo.attributes.position.array;
  const rUv = roadGeo.attributes.uv.array;
  const rrPos = railGeo.attributes.position.array;
  const rrUv = railGeo.attributes.uv.array;
  const lcPos = leftCurbGeo.attributes.position.array;
  const cPos = cliffGeo.attributes.position.array;
  const cCol = cliffGeo.attributes.color.array;
  const sPos = shoreGeo.attributes.position.array;
  const sCol = shoreGeo.attributes.color.array;

  const oceanY = -7.2 - baseRoadY;
  const cliffCols = CLIFF_OFFSETS.length;
  const shoreCols = SHORE_OFFSETS.length;

  for (let i = 0; i < SLICES; i++) {
    const segId = baseIdx - BEHIND_SLICES + i;
    const s = segId * STEP;
    const ds = s - state.worldS;
    const cx = roadX(s) - baseRoadX - ds * baseSlopeX;
    const cy = roadY(s) - baseRoadY;
    const z = -ds;
    const vRoad = segId * 0.25; // 1 UV cycle = 12m

    // Road left & right vertices
    const ri = i * 2;
    rPos[ri * 3 + 0] = cx - ROAD_HALF_W;
    rPos[ri * 3 + 1] = cy;
    rPos[ri * 3 + 2] = z;
    rUv[ri * 2 + 0] = 0;
    rUv[ri * 2 + 1] = vRoad;

    rPos[(ri + 1) * 3 + 0] = cx + ROAD_HALF_W;
    rPos[(ri + 1) * 3 + 1] = cy;
    rPos[(ri + 1) * 3 + 2] = z;
    rUv[(ri + 1) * 2 + 0] = 1;
    rUv[(ri + 1) * 2 + 1] = vRoad;

    // Right red-white guardrail (vertical strip at +ROAD_HALF_W + 0.15)
    const railX = cx + ROAD_HALF_W + 0.14;
    rrPos[ri * 3 + 0] = railX;
    rrPos[ri * 3 + 1] = cy + 0.02;
    rrPos[ri * 3 + 2] = z;
    rrUv[ri * 2 + 0] = segId * 0.5;
    rrUv[ri * 2 + 1] = 0;

    rrPos[(ri + 1) * 3 + 0] = railX;
    rrPos[(ri + 1) * 3 + 1] = cy + 0.86;
    rrPos[(ri + 1) * 3 + 2] = z;
    rrUv[(ri + 1) * 2 + 0] = segId * 0.5;
    rrUv[(ri + 1) * 2 + 1] = 1;

    // Left cliff retaining curb
    const curbX = cx - ROAD_HALF_W - 0.06;
    lcPos[ri * 3 + 0] = curbX;
    lcPos[ri * 3 + 1] = cy + 0.56;
    lcPos[ri * 3 + 2] = z;

    lcPos[(ri + 1) * 3 + 0] = curbX;
    lcPos[(ri + 1) * 3 + 1] = cy - 0.05;
    lcPos[(ri + 1) * 3 + 2] = z;

    // Left Terracotta / Ochre Cliffs (ordered left-to-right for upward +Y normals)
    const lastCliffCol = cliffCols - 1;
    for (let c = 0; c < cliffCols; c++) {
      const idx = i * cliffCols + c;
      const distFromRoad = lastCliffCol - c;
      const jitterX = distFromRoad >= 2 ? (hash2(segId, distFromRoad * 19) - 0.5) * (distFromRoad * 1.35) : 0;
      const h = cliffHeightAt(segId, c);
      cPos[idx * 3 + 0] = cx + CLIFF_OFFSETS[c] + jitterX;
      cPos[idx * 3 + 1] = cy + h;
      cPos[idx * 3 + 2] = z;

      const baseCol = CLIFF_COLORS[c];
      const shade = 0.88 + hash2(segId + 11, distFromRoad * 5) * 0.24;
      cCol[idx * 3 + 0] = clamp(baseCol.r * shade, 0, 1);
      cCol[idx * 3 + 1] = clamp(baseCol.g * shade, 0, 1);
      cCol[idx * 3 + 2] = clamp(baseCol.b * shade, 0, 1);
    }

    // Right coastal slope down to ocean
    for (let c = 0; c < shoreCols; c++) {
      const idx = i * shoreCols + c;
      const frac = c / (shoreCols - 1);
      const dropY = lerp(cy - 0.04, oceanY - 0.45, Math.pow(frac, 1.15));
      const bump = c > 0 && c < shoreCols - 1 ? (hash2(segId + 43, c) - 0.5) * 0.9 : 0;
      sPos[idx * 3 + 0] = cx + SHORE_OFFSETS[c];
      sPos[idx * 3 + 1] = dropY + bump;
      sPos[idx * 3 + 2] = z;

      const sc = SHORE_COLORS[c];
      sCol[idx * 3 + 0] = sc.r;
      sCol[idx * 3 + 1] = sc.g;
      sCol[idx * 3 + 2] = sc.b;
    }
  }

  roadGeo.attributes.position.needsUpdate = true;
  roadGeo.attributes.uv.needsUpdate = true;
  roadGeo.computeVertexNormals();
  railGeo.attributes.position.needsUpdate = true;
  railGeo.attributes.uv.needsUpdate = true;
  railGeo.computeVertexNormals();
  leftCurbGeo.attributes.position.needsUpdate = true;
  leftCurbGeo.computeVertexNormals();
  cliffGeo.attributes.position.needsUpdate = true;
  cliffGeo.attributes.color.needsUpdate = true;
  cliffGeo.computeVertexNormals();
  shoreGeo.attributes.position.needsUpdate = true;
  shoreGeo.attributes.color.needsUpdate = true;
  shoreGeo.computeVertexNormals();

  // Animated shimmering sunset ocean
  const oPos = oceanGeo.attributes.position.array;
  const oCol = oceanGeo.attributes.color.array;
  const sunYaw = skyGroup.rotation.y;
  const sunAzX = Math.sin(Math.atan2(sunDir.x, -sunDir.z) - sunYaw);

  for (let r = 0; r < OCEAN_ROWS; r++) {
    const rf = r / (OCEAN_ROWS - 1);
    const z = lerp(34, -245, rf);
    const sApprox = state.worldS - z;
    const roadOffset = roadX(sApprox) - baseRoadX - (sApprox - state.worldS) * baseSlopeX;
    const startX = roadOffset + 13.5;

    for (let c = 0; c < OCEAN_COLS; c++) {
      const cf = c / (OCEAN_COLS - 1);
      const x = startX + Math.pow(cf, 1.65) * 285;

      const wx = x * 0.085;
      const wz = sApprox * 0.095;
      const wave =
        Math.sin(wx + t * 1.9 + Math.cos(wz * 0.7)) * 0.42 +
        Math.cos(wz * 1.4 - t * 2.4 + wx * 0.5) * 0.28;

      const idx = r * OCEAN_COLS + c;
      oPos[idx * 3 + 0] = x;
      oPos[idx * 3 + 1] = oceanY + wave * (0.4 + cf * 0.9);
      oPos[idx * 3 + 2] = z;

      // Color gradient + sun glitter reflection path across the waves!
      const waveCrest = clamp((wave + 0.7) / 1.4, 0, 1);
      tmpColor.copy(oceanDeep).lerp(oceanMid, waveCrest * 0.65);

      // Warm horizon reflection
      const distWarmth = Math.pow(rf, 1.35) * 0.72;
      tmpColor.lerp(oceanWarm, distWarmth);

      // Sun glitter corridor along sun azimuth
      const rayX = Math.max(0.01, -z) * sunAzX * 1.05 + 14;
      const glitterDist = Math.abs(x - rayX) / (18 + Math.max(0, -z) * 0.22);
      const glitterBand = Math.exp(-glitterDist * glitterDist * 2.2);
      const sparkle = Math.pow(waveCrest, 2.2) * glitterBand * (0.42 + rf * 0.85);
      tmpColor.lerp(oceanGold, clamp(sparkle, 0, 0.95));

      // Subtle shoreline foam near c=0
      if (c === 0) {
        tmpColor.lerp(oceanGold, 0.35);
      }

      oCol[idx * 3 + 0] = tmpColor.r;
      oCol[idx * 3 + 1] = tmpColor.g;
      oCol[idx * 3 + 2] = tmpColor.b;
    }
  }
  oceanGeo.attributes.position.needsUpdate = true;
  oceanGeo.attributes.color.needsUpdate = true;
  oceanGeo.computeVertexNormals();

  // Update distant coastal sea-stacks
  for (let i = 0; i < seaStacks.length; i++) {
    const st = seaStacks[i];
    if (st.s < state.worldS - 50) {
      st.s += seaStacks.length * 165;
    }
    const ds = st.s - state.worldS;
    const cx = roadX(st.s) - baseRoadX - ds * baseSlopeX;
    st.group.position.set(cx + st.xOff, oceanY - 0.5, -ds);
  }

  // Update pooled coastal trees (snapped to world grid)
  const firstTreeIdx = Math.floor((state.worldS - 18) / TREE_SPACING);
  for (let i = 0; i < TREE_COUNT; i++) {
    const tid = firstTreeIdx + i;
    const s = tid * TREE_SPACING;
    const hVal = hash1(tid * 3.7 + 1.2);
    const tree = trees[i];
    if (hVal < 0.22) {
      tree.visible = false;
      continue;
    }
    tree.visible = true;
    const lateral = -9.4 - hash1(tid * 7.1) * 14.0;
    const segApprox = Math.round(s / STEP);
    // Interpolate exact cliff surface height so every tree trunk is firmly planted in the hill!
    const tLat = clamp((-lateral - 8.8) / (24.0 - 8.8), 0, 1);
    const hNear = cliffHeightAt(segApprox, 5); // -8.8m
    const hMid = cliffHeightAt(segApprox, 4);  // -14.5m
    const hFar = cliffHeightAt(segApprox, 3);  // -24.0m
    const groundOffset = tLat < 0.4 ? lerp(hNear, hMid, tLat / 0.4) : lerp(hMid, hFar, (tLat - 0.4) / 0.6);
    const pt = sampleRoadPoint(s, lateral);
    tree.position.set(pt.x, pt.y + groundOffset - 0.45, pt.z);
    const sc = 0.85 + hash1(tid * 11.3) * 0.72;
    tree.scale.setScalar(sc);
    tree.rotation.y = hash1(tid * 17.9) * Math.PI * 2;
  }

  // Update pooled streetlamps along left road edge
  const firstLampIdx = Math.floor((state.worldS - 18) / LAMP_SPACING);
  for (let i = 0; i < LAMP_COUNT; i++) {
    const lid = firstLampIdx + i;
    const s = lid * LAMP_SPACING;
    const pt = sampleRoadPoint(s, -ROAD_HALF_W - 0.45);
    const lamp = lamps[i];
    lamp.position.set(pt.x, pt.y, pt.z);
    lamp.rotation.y = pt.yaw;
  }

  // Update pooled mile markers along right guardrail
  const firstMarkerIdx = Math.floor((state.worldS - 16) / MARKER_SPACING);
  for (let i = 0; i < MARKER_COUNT; i++) {
    const mid = firstMarkerIdx + i;
    const s = mid * MARKER_SPACING;
    const pt = sampleRoadPoint(s, ROAD_HALF_W + 0.4);
    const marker = markers[i];
    marker.position.set(pt.x, pt.y, pt.z);
    marker.rotation.y = pt.yaw;
  }
}

// ============================================================================
// Traffic & Nitro Ring Spawning
// ============================================================================
function spawnTrafficWave() {
  const free = trafficPool.filter((c) => !c.active);
  if (free.length === 0) return;

  const difficulty = clamp(state.runDist / 2600, 0, 1);
  const spawnTwo = free.length >= 2 && Math.random() < lerp(0.32, 0.62, difficulty);
  const lanes = [-1, 0, 1];
  // Shuffle lanes
  for (let i = lanes.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [lanes[i], lanes[j]] = [lanes[j], lanes[i]];
  }

  const count = spawnTwo ? 2 : 1; // Always guarantee at least 1 open lane!
  for (let i = 0; i < count; i++) {
    const car = free[i];
    const lane = lanes[i];
    car.active = true;
    car.lane = lane;
    car.x = lane * LANE_W;
    car.s = state.nextTrafficS + i * (6 + Math.random() * 14);
    car.speedMS = lerp(17, 27, Math.random()) + difficulty * 6;
    car.nearMissed = false;
    car.collided = false;
    car.group.visible = true;
  }

  const gap = lerp(52, 34, difficulty) + Math.random() * 20;
  state.nextTrafficS += gap;
}

function spawnNitroRing() {
  const ring = ringPool.find((r) => !r.active);
  if (!ring) return;
  const lane = Math.floor(Math.random() * 3) - 1;
  ring.active = true;
  ring.collected = false;
  ring.s = state.nextRingS;
  ring.x = lane * LANE_W;
  ring.group.visible = true;
  state.nextRingS += 85 + Math.random() * 55;
}

function clearEntities() {
  trafficPool.forEach((c) => {
    c.active = false;
    c.group.visible = false;
  });
  ringPool.forEach((r) => {
    r.active = false;
    r.group.visible = false;
  });
}

// ============================================================================
// UI Elements & Feedback Helpers
// ============================================================================
const ui = {
  scoreCard: document.getElementById("score-card"),
  scoreVal: document.getElementById("score-val"),
  distVal: document.getElementById("dist-val"),
  bestInline: document.getElementById("best-inline"),
  shieldsBar: document.getElementById("shields-bar"),
  shieldPips: Array.from(document.querySelectorAll(".shield-pip")),
  comboHud: document.getElementById("combo-hud"),
  comboBadge: document.getElementById("combo-badge"),
  comboBarFill: document.getElementById("combo-bar-fill"),
  calloutLayer: document.getElementById("callout-layer"),
  hudBottom: document.getElementById("hud-bottom"),
  speedVal: document.getElementById("speed-val"),
  nitroBtn: document.getElementById("nitro-btn"),
  nitroArc: document.getElementById("nitro-ring-arc"),
  nitroPct: document.getElementById("nitro-pct"),
  speedFlash: document.getElementById("speed-flash"),
  hitFlash: document.getElementById("hit-flash"),
  steerHint: document.getElementById("steer-hint"),
  titleOverlay: document.getElementById("title-overlay"),
  btnStart: document.getElementById("btn-start"),
  btnTitleLb: document.getElementById("btn-title-lb"),
  btnLb: document.getElementById("btn-lb"),
  btnMute: document.getElementById("btn-mute"),
  iconSoundOn: document.getElementById("icon-sound-on"),
  iconSoundOff: document.getElementById("icon-sound-off"),
  modalBackdrop: document.getElementById("modal-backdrop"),
  modalTitle: document.getElementById("modal-title"),
  newBestTag: document.getElementById("new-best-tag"),
  statsGrid: document.getElementById("stats-grid"),
  goScore: document.getElementById("go-score"),
  goDist: document.getElementById("go-dist"),
  goCombo: document.getElementById("go-combo"),
  nameInput: document.getElementById("name-input"),
  nameSave: document.getElementById("name-save"),
  lbStatus: document.getElementById("lb-status"),
  lbList: document.getElementById("lb-list"),
  btnRetry: document.getElementById("btn-retry"),
  btnCloseModal: document.getElementById("btn-close-modal"),
};

function spawnCallout(text, cls = "near-miss") {
  const el = document.createElement("div");
  el.className = `callout ${cls}`;
  el.textContent = text;
  const jitterX = (Math.random() - 0.5) * 14;
  el.style.left = `${50 + jitterX}%`;
  ui.calloutLayer.appendChild(el);
  setTimeout(() => el.remove(), 960);
}

function updateShieldUI() {
  ui.shieldPips.forEach((pip, idx) => {
    pip.classList.toggle("lost", idx >= state.shields);
  });
}

function updateMuteUI() {
  ui.iconSoundOn.style.display = sound.muted ? "none" : "block";
  ui.iconSoundOff.style.display = sound.muted ? "block" : "none";
}
updateMuteUI();

// ============================================================================
// Live Leaderboard Integration (miu.js with graceful offline fallback)
// ============================================================================
function getSavedNickname() {
  try {
    return localStorage.getItem(STORAGE_NAME_KEY) || "";
  } catch {
    return "";
  }
}

ui.nameInput.value = getSavedNickname();

function applyNickname(raw) {
  const clean = String(raw || "").trim().slice(0, 16);
  try {
    if (clean) localStorage.setItem(STORAGE_NAME_KEY, clean);
  } catch {}
  if (window.miu && typeof window.miu.setName === "function" && clean) {
    // Synchronous call — no .catch()!
    try {
      window.miu.setName(clean);
    } catch {}
  }
  return clean;
}

async function initMiuProfile() {
  if (!window.miu || typeof window.miu.me !== "function") return;
  try {
    const me = await window.miu.me();
    if (me && me.name && !ui.nameInput.value) {
      ui.nameInput.value = me.name;
    }
    const mine = await window.miu.db.mine("scores");
    if (mine && mine.data && typeof mine.data.score === "number") {
      state.lastSavedRemoteBest = mine.data.score;
      if (mine.data.score > state.bestLocal.score) {
        state.bestLocal = {
          score: mine.data.score,
          distance: Number(mine.data.distance) || 0,
          maxCombo: Number(mine.data.maxCombo) || 0,
        };
        saveLocalBest(state.bestLocal);
      }
    }
  } catch {}
}

async function submitScoreIfBest(score, distanceKm, maxCombo) {
  const roundedScore = Math.floor(score);
  const roundedDist = Number(distanceKm.toFixed(2));
  let isNew = false;

  if (roundedScore > state.bestLocal.score) {
    isNew = true;
    state.bestLocal = { score: roundedScore, distance: roundedDist, maxCombo };
    saveLocalBest(state.bestLocal);
  }
  state.isNewBest = isNew;

  if (!window.miu || !window.miu.db) return;
  try {
    const mine = await window.miu.db.mine("scores");
    const prev = mine && mine.data ? Number(mine.data.score) || 0 : 0;
    if (roundedScore > prev || !mine) {
      await window.miu.db.set("scores", {
        score: roundedScore,
        distance: roundedDist,
        maxCombo,
      });
      state.lastSavedRemoteBest = Math.max(prev, roundedScore);
    }
  } catch {}
}

async function refreshLeaderboard() {
  if (!window.miu || !window.miu.db) {
    ui.lbStatus.textContent = "Local Mode";
    renderLocalLeaderboard();
    return;
  }
  ui.lbStatus.textContent = "Syncing...";
  try {
    const rows = await window.miu.db.list("scores", { sort: "-score", limit: 8 });
    ui.lbStatus.textContent = rows.length ? `Live · ${rows.length} driver${rows.length === 1 ? "" : "s"}` : "Open Spot";
    renderLeaderboardRows(rows);
  } catch {
    ui.lbStatus.textContent = "Offline Mode";
    renderLocalLeaderboard();
  }
}

function renderLocalLeaderboard() {
  if (state.bestLocal.score <= 0) {
    ui.lbList.innerHTML = `<div class="lb-empty">Finish a run to save your personal best on this device</div>`;
    return;
  }
  const name = getSavedNickname() || "Coastal Driver";
  renderLeaderboardRows([
    {
      mine: true,
      name,
      data: state.bestLocal,
    },
  ]);
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderLeaderboardRows(rows) {
  if (!rows || rows.length === 0) {
    ui.lbList.innerHTML = `<div class="lb-empty">No drivers yet — set the first coastal record!</div>`;
    return;
  }
  ui.lbList.innerHTML = rows
    .map((r, i) => {
      const d = r.data || {};
      const name = escapeHtml(r.name || (r.mine ? "You" : "Anonymous"));
      const dist = typeof d.distance === "number" ? `${d.distance.toFixed(1)}km` : "";
      const combo = d.maxCombo ? `×${d.maxCombo}` : "";
      const sub = [dist, combo].filter(Boolean).join(" · ");
      const score = Math.floor(Number(d.score) || 0).toLocaleString();
      return `
        <div class="lb-row${r.mine ? " mine" : ""}">
          <span class="lb-rank">${i + 1}</span>
          <span class="lb-name">${name}</span>
          <span class="lb-sub">${sub}</span>
          <span class="lb-score">${score}</span>
        </div>
      `;
    })
    .join("");
}

function openModal(kind) {
  const isGameOver = kind === "gameover";
  ui.modalTitle.textContent = isGameOver ? "End of the Road" : "Coastal Leaderboard";
  ui.statsGrid.style.display = isGameOver ? "grid" : "none";
  ui.newBestTag.classList.toggle("show", isGameOver && state.isNewBest);
  ui.btnRetry.textContent = isGameOver ? "Drive Again" : state.mode === "playing" ? "Resume Drive" : "Hit the Road";
  ui.btnCloseModal.textContent = isGameOver ? "Enjoy the View" : "Close";

  if (isGameOver) {
    ui.goScore.textContent = Math.floor(state.score).toLocaleString();
    ui.goDist.textContent = `${(state.runDist / 1000).toFixed(2)} km`;
    ui.goCombo.textContent = `×${state.maxCombo}`;
  }

  ui.modalBackdrop.classList.add("open");
  refreshLeaderboard();
}

function closeModal() {
  ui.modalBackdrop.classList.remove("open");
}

// ============================================================================
// Game Flow (Start / Reset / Crash)
// ============================================================================
let steerHintTimeout = null;

function startGame() {
  sound.unlock();
  closeModal();

  state.mode = "playing";
  state.runDist = 0;
  state.speedMS = 40; // 144 km/h
  state.playerX = 0;
  state.playerVx = 0;
  state.steerInput = 0;
  state.steerVisual = 0;
  state.carRoll = 0;
  state.carPitch = 0;
  state.carYawCrash = 0;
  state.carSpinVel = 0;
  state.shields = 3;
  state.invulnTimer = 0;
  state.nitro = 1.0;
  state.boosting = false;
  state.score = 0;
  state.combo = 0;
  state.maxCombo = 0;
  state.comboTimer = 0;
  state.hitstopTimer = 0;
  state.crashTimer = 0;
  state.trauma = 0;
  state.fovBoost = 0;
  state.isNewBest = false;

  clearEntities();
  state.nextTrafficS = state.worldS + 85;
  state.nextRingS = state.worldS + 115;

  // Pre-seed two welcoming traffic waves & a golden ring ahead
  spawnTrafficWave();
  spawnTrafficWave();
  spawnNitroRing();

  ui.titleOverlay.classList.add("hidden");
  ui.scoreCard.classList.remove("hud-hidden");
  ui.shieldsBar.classList.remove("hud-hidden");
  ui.hudBottom.classList.remove("hud-hidden");
  ui.bestInline.textContent = `BEST ${state.bestLocal.score.toLocaleString()}`;
  updateShieldUI();

  ui.steerHint.classList.add("show");
  clearTimeout(steerHintTimeout);
  steerHintTimeout = setTimeout(() => ui.steerHint.classList.remove("show"), 3600);
}

function triggerHit(car) {
  car.collided = true;
  state.shields -= 1;
  updateShieldUI();
  state.combo = 0;
  state.comboTimer = 0;

  ui.hitFlash.style.opacity = "1";
  setTimeout(() => {
    ui.hitFlash.style.opacity = "0";
  }, 150);

  if (state.shields > 0) {
    // Non-fatal hull impact
    sound.playCrash(false);
    state.invulnTimer = 1.45;
    state.trauma = Math.min(1, state.trauma + 0.68);
    state.speedMS = Math.max(33, state.speedMS * 0.72);
    state.hitstopTimer = 0.045;
    spawnCallout("SHIELD HIT!", "hit");
    spawnParticles(state.playerX, 0.9, -0.5, 22, {
      color: "#ff7254",
      speed: 12,
      spreadX: 8,
      spreadY: 6,
      biasZ: 4,
      life: 0.55,
      scale: 1.25,
    });
  } else {
    // Dramatic slow-mo crash finale!
    sound.playCrash(true);
    state.mode = "crashing";
    state.crashTimer = 0.98;
    state.trauma = 1.0;
    state.carSpinVel = (state.playerX >= car.x ? 1 : -1) * 7.8;
    state.boosting = false;
    spawnParticles(state.playerX, 0.9, 0, 56, {
      color: "#ff9d47",
      speed: 18,
      spreadX: 12,
      spreadY: 9,
      biasZ: 2,
      life: 0.95,
      scale: 1.55,
    });
    spawnParticles(state.playerX, 1.1, 0, 26, {
      color: "#fff0b3",
      speed: 15,
      spreadX: 9,
      spreadY: 8,
      biasZ: 1,
      life: 0.72,
      scale: 1.1,
    });
  }
}

// ============================================================================
// Controls: 1-Thumb Drag Anywhere + Keyboard + Nitro Button
// ============================================================================
const keys = { left: false, right: false };
const drag = { active: false, pointerId: null, startX: 0, startPlayerX: 0, lastX: 0 };

window.addEventListener("keydown", (e) => {
  if (document.activeElement === ui.nameInput) return;
  if (e.code === "ArrowLeft" || e.code === "KeyA") {
    keys.left = true;
    e.preventDefault();
  } else if (e.code === "ArrowRight" || e.code === "KeyD") {
    keys.right = true;
    e.preventDefault();
  } else if (e.code === "Space" || e.code === "ArrowUp" || e.code === "KeyW") {
    if (state.mode === "title") {
      startGame();
    } else if (state.mode === "gameover" && ui.modalBackdrop.classList.contains("open")) {
      startGame();
    } else {
      state.nitroKeyHeld = true;
    }
    e.preventDefault();
  } else if (e.code === "Enter" && (state.mode === "title" || state.mode === "gameover")) {
    startGame();
  }
});

window.addEventListener("keyup", (e) => {
  if (e.code === "ArrowLeft" || e.code === "KeyA") keys.left = false;
  else if (e.code === "ArrowRight" || e.code === "KeyD") keys.right = false;
  else if (e.code === "Space" || e.code === "ArrowUp" || e.code === "KeyW") state.nitroKeyHeld = false;
});

canvas.addEventListener("pointerdown", (e) => {
  if (state.mode !== "playing") return;
  sound.unlock();
  drag.active = true;
  drag.pointerId = e.pointerId;
  drag.startX = e.clientX;
  drag.lastX = e.clientX;
  drag.startPlayerX = state.playerX;
  try {
    canvas.setPointerCapture(e.pointerId);
  } catch {}
});

canvas.addEventListener("pointermove", (e) => {
  if (!drag.active || e.pointerId !== drag.pointerId || state.mode !== "playing") return;
  const vw = Math.max(320, window.innerWidth);
  const sensitivity = 12.6 / Math.min(vw, 560); // Crisp 1-thumb reach across all 3 lanes
  const dx = e.clientX - drag.lastX;
  drag.lastX = e.clientX;
  const target = clamp(state.playerX + dx * sensitivity, -PLAYER_MAX_X, PLAYER_MAX_X);
  state.playerVx = (target - state.playerX) * 24;
  state.playerX = target;
  state.steerInput = clamp(dx * 0.085, -1, 1);
});

function endDrag(e) {
  if (drag.active && (e.pointerId === drag.pointerId || e.pointerId === undefined)) {
    drag.active = false;
    drag.pointerId = null;
  }
}
canvas.addEventListener("pointerup", endDrag);
canvas.addEventListener("pointercancel", endDrag);

// Nitro hold button
ui.nitroBtn.addEventListener("pointerdown", (e) => {
  e.stopPropagation();
  e.preventDefault();
  sound.unlock();
  state.nitroBtnHeld = true;
});
const releaseNitro = (e) => {
  e.stopPropagation();
  state.nitroBtnHeld = false;
};
ui.nitroBtn.addEventListener("pointerup", releaseNitro);
ui.nitroBtn.addEventListener("pointercancel", releaseNitro);
ui.nitroBtn.addEventListener("pointerleave", releaseNitro);

// Buttons & Modal hooks
ui.btnStart.addEventListener("click", startGame);
ui.btnRetry.addEventListener("click", () => {
  if (state.mode === "playing") {
    closeModal();
  } else {
    startGame();
  }
});
ui.btnTitleLb.addEventListener("click", () => openModal("leaderboard"));
ui.btnLb.addEventListener("click", () => openModal("leaderboard"));
ui.btnCloseModal.addEventListener("click", () => {
  closeModal();
  if (state.mode === "gameover") {
    state.mode = "title";
    ui.titleOverlay.classList.remove("hidden");
    ui.scoreCard.classList.add("hud-hidden");
    ui.shieldsBar.classList.add("hud-hidden");
    ui.hudBottom.classList.add("hud-hidden");
    state.carYawCrash = 0;
  }
});
ui.btnMute.addEventListener("click", () => {
  sound.unlock();
  sound.setMuted(!sound.muted);
  updateMuteUI();
});
ui.nameSave.addEventListener("click", async () => {
  const clean = applyNickname(ui.nameInput.value);
  if (!clean) return;
  ui.nameSave.textContent = "Saved";
  setTimeout(() => {
    ui.nameSave.textContent = "Save";
  }, 1200);
  if (window.miu && window.miu.db && state.bestLocal.score > 0) {
    try {
      await window.miu.db.set("scores", {
        score: state.bestLocal.score,
        distance: state.bestLocal.distance,
        maxCombo: state.bestLocal.maxCombo,
      });
    } catch {}
  }
  refreshLeaderboard();
});
ui.nameInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") ui.nameSave.click();
});

// ============================================================================
// Responsive Resize
// ============================================================================
function handleResize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener("resize", handleResize);
handleResize();

// ============================================================================
// Initial Attract World Seeding (So first frame looks alive immediately!)
// ============================================================================
state.nextTrafficS = 75;
state.nextRingS = 58;
spawnTrafficWave();
spawnTrafficWave();
spawnNitroRing();
spawnNitroRing();
initMiuProfile();

// ============================================================================
// Main Simulation & Render Loop
// ============================================================================
let lastTime = performance.now();

function stepParticles(dt) {
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    const p = particles[i];
    if (!p.active) continue;
    p.life -= dt;
    if (p.life <= 0) {
      p.active = false;
      p.mesh.visible = false;
      continue;
    }
    p.vy -= 14.0 * dt;
    p.mesh.position.x += p.vx * dt;
    p.mesh.position.y = Math.max(0.08, p.mesh.position.y + p.vy * dt);
    p.mesh.position.z += p.vz * dt;
    p.mesh.rotation.x += 7 * dt;
    p.mesh.rotation.y += 5 * dt;
    const ratio = p.life / p.maxLife;
    p.mat.opacity = ratio;
    p.mesh.scale.setScalar(p.scale * (0.4 + ratio * 0.6));
  }
}

function update(rawDt) {
  const dtClamped = Math.min(rawDt, 0.05);
  state.time += dtClamped;

  // Micro-hitstop & crash slow-motion time scaling
  let timeScale = 1.0;
  if (state.hitstopTimer > 0) {
    state.hitstopTimer -= dtClamped;
    timeScale = 0.34;
  } else if (state.mode === "crashing") {
    timeScale = 0.28;
  }
  const dt = dtClamped * timeScale;

  // Determine speed & steering by mode
  if (state.mode === "title") {
    // Live sunset cruise autopilot!
    state.speedMS = lerp(state.speedMS, 38, dt * 2.5);
    state.worldS += state.speedMS * dt;

    // Gentle autopilot lane choice to avoid traffic smoothly
    let desiredX = Math.sin(state.time * 0.45) * 2.2;
    for (const car of trafficPool) {
      if (!car.active) continue;
      const ahead = car.s - state.worldS;
      if (ahead > 4 && ahead < 48 && Math.abs(car.x - desiredX) < 2.8) {
        desiredX = car.x > 0 ? -LANE_W : car.x < 0 ? LANE_W : LANE_W;
      }
    }
    const prevX = state.playerX;
    state.playerX = lerp(state.playerX, desiredX, dt * 2.8);
    state.playerVx = (state.playerX - prevX) / Math.max(dt, 0.001);
    state.steerVisual = lerp(state.steerVisual, clamp(state.playerVx * 0.08, -1, 1), dt * 8);
    state.boosting = false;
  } else if (state.mode === "playing") {
    // Progressive base cruise speed (144 km/h -> 255 km/h)
    const difficulty = clamp(state.runDist / 2800, 0, 1);
    const cruiseMS = lerp(40.0, 71.0, difficulty);

    const wantsNitro = (state.nitroKeyHeld || state.nitroBtnHeld) && state.nitro > 0.02;
    if (wantsNitro) {
      state.boosting = true;
      state.nitro = Math.max(0, state.nitro - dt * 0.34);
      if (state.nitro <= 0.005) state.boosting = false;
    } else {
      state.boosting = false;
      state.nitro = Math.min(1, state.nitro + dt * 0.055);
    }

    const targetSpeed = cruiseMS + (state.boosting ? 24.5 : 0);
    state.speedMS = lerp(state.speedMS, targetSpeed, dt * (state.boosting ? 5.2 : 2.6));
    const stepS = state.speedMS * dt;
    state.worldS += stepS;
    state.runDist += stepS;

    // Keyboard analog steering
    const keyDir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    if (!drag.active) {
      if (keyDir !== 0) {
        state.steerInput = lerp(state.steerInput, keyDir, dt * 13);
        const latSpeed = 13.8 * (0.9 + difficulty * 0.25);
        state.playerVx = state.steerInput * latSpeed;
        state.playerX = clamp(state.playerX + state.playerVx * dt, -PLAYER_MAX_X, PLAYER_MAX_X);
      } else {
        state.steerInput = lerp(state.steerInput, 0, dt * 11);
        state.playerVx = lerp(state.playerVx, 0, dt * 10);
      }
    } else {
      state.steerInput = lerp(state.steerInput, 0, dt * 7);
    }

    state.steerVisual = lerp(state.steerVisual, clamp(state.playerVx * 0.095, -1, 1), dt * 12);

    // Distance scoring (higher multiplier at high speed & nitro)
    const speedKmh = state.speedMS * 3.6;
    state.score += stepS * (1.2 + (speedKmh / 140) * 0.45) * (state.boosting ? 1.45 : 1.0);

    // Combo decay timer
    if (state.combo > 0) {
      state.comboTimer -= dtClamped;
      if (state.comboTimer <= 0) {
        state.combo = 0;
        state.comboTimer = 0;
      }
    }

    if (state.invulnTimer > 0) {
      state.invulnTimer = Math.max(0, state.invulnTimer - dtClamped);
    }

    // Nitro exhaust sparks
    if (state.boosting && Math.random() < 0.72) {
      spawnParticles(state.playerX + (Math.random() - 0.5) * 0.9, 0.42, 2.45, 2, {
        color: Math.random() < 0.5 ? "#5ce6ff" : "#ffd27a",
        speed: 4,
        spreadX: 1.1,
        spreadY: 1.0,
        biasZ: 18,
        life: 0.26,
        scale: 0.95,
      });
    }
  } else if (state.mode === "crashing") {
    state.speedMS = lerp(state.speedMS, 6, dt * 2.2);
    state.worldS += state.speedMS * dt;
    state.carYawCrash += state.carSpinVel * dt;
    state.carSpinVel *= Math.pow(0.28, dt);
    state.crashTimer -= dtClamped;
    if (state.crashTimer <= 0) {
      state.mode = "gameover";
      submitScoreIfBest(state.score, state.runDist / 1000, state.maxCombo).then(() => {
        openModal("gameover");
      });
    }
  } else if (state.mode === "gameover") {
    // Gentle coasting camera drift in background behind modal
    state.speedMS = lerp(state.speedMS, 0, dt * 2);
  }

  // Spawn upcoming traffic & golden nitro rings
  while (state.nextTrafficS < state.worldS + 235) {
    spawnTrafficWave();
  }
  while (state.nextRingS < state.worldS + 235) {
    spawnNitroRing();
  }

  // Update world geometry ribbons
  updateWorldRibbons(state.time);

  // Update Traffic Cars & Check Collisions / Near-Misses
  for (const car of trafficPool) {
    if (!car.active) continue;
    car.s += car.speedMS * dt;
    const ds = car.s - state.worldS;

    if (ds < -24) {
      car.active = false;
      car.group.visible = false;
      continue;
    }

    const pt = sampleRoadPoint(car.s, car.x);
    car.group.position.set(pt.x, pt.y, pt.z);
    car.group.rotation.y = pt.yaw;
    for (const w of car.wheels) w.rotation.x -= car.speedMS * dt * 2.6;

    if (state.mode === "playing" && !car.collided) {
      const dx = Math.abs(state.playerX - car.x);
      // Collision check (generous lateral fairness so tight near-misses shine)
      if (Math.abs(ds) < 3.65 && dx < 1.82) {
        if (state.invulnTimer <= 0) {
          triggerHit(car);
        }
      } else if (!car.nearMissed && ds < 1.6 && ds > -4.5 && dx >= 1.82 && dx < 3.25 && state.speedMS >= 32) {
        // NEAR-MISS DRIFT COMBO!
        car.nearMissed = true;
        state.combo += 1;
        if (state.combo > state.maxCombo) state.maxCombo = state.combo;
        state.comboTimer = 4.2;
        const pts = 150 * state.combo;
        state.score += pts;
        state.nitro = Math.min(1, state.nitro + 0.14);
        state.hitstopTimer = 0.036;
        state.fovBoost = Math.min(14, state.fovBoost + 7.5);
        state.trauma = Math.min(1, state.trauma + 0.34);

        sound.playNearMiss(state.combo);
        spawnCallout(`NEAR MISS +${pts} ×${state.combo}`, "near-miss");

        const side = state.playerX < car.x ? 1.05 : -1.05;
        spawnParticles(state.playerX + side, 0.72, 0.2, 18, {
          color: "#ffe082",
          speed: 9,
          spreadX: 4.5,
          spreadY: 4.0,
          biasZ: 12,
          life: 0.44,
          scale: 1.15,
        });
      }
    }
  }

  // Update Golden Nitro Rings & Pickups
  for (const ring of ringPool) {
    if (!ring.active) continue;
    const ds = ring.s - state.worldS;
    if (ds < -18) {
      ring.active = false;
      ring.group.visible = false;
      continue;
    }
    const pt = sampleRoadPoint(ring.s, ring.x);
    ring.group.position.set(pt.x, pt.y + Math.sin(state.time * 3.4 + ring.s * 0.1) * 0.18, pt.z);
    ring.group.rotation.y = pt.yaw;
    ring.outer.rotation.z = state.time * 2.1;
    ring.core.rotation.y = state.time * 3.8;
    ring.core.rotation.x = state.time * 2.2;

    if (state.mode === "playing" && !ring.collected && Math.abs(ds) < 3.2 && Math.abs(state.playerX - ring.x) < 2.2) {
      ring.collected = true;
      ring.active = false;
      ring.group.visible = false;

      const mult = Math.max(1, state.combo);
      const pts = 250 * mult;
      state.score += pts;
      state.nitro = Math.min(1, state.nitro + 0.3);
      state.fovBoost = Math.min(14, state.fovBoost + 5.5);
      sound.playRingPickup();
      spawnCallout(`NITRO RING +${pts}`, "ring");
      spawnParticles(state.playerX, 1.3, -0.5, 22, {
        color: "#76f2ff",
        speed: 10,
        spreadX: 6.5,
        spreadY: 5.5,
        biasZ: 8,
        life: 0.52,
        scale: 1.2,
      });
    }
  }

  // Update Player Car Physics, Lean, Wheels, Flames & Blink
  const roadSlopePitch = Math.atan(roadYDeriv(state.worldS)) * 0.65;
  const targetRoll = -state.steerVisual * 0.14;
  const targetPitch = roadSlopePitch + (state.boosting ? 0.045 : 0);
  state.carRoll = lerp(state.carRoll, targetRoll, dtClamped * 10);
  state.carPitch = lerp(state.carPitch, targetPitch, dtClamped * 8);

  const vibY = state.mode === "playing" ? Math.sin(state.time * 42) * 0.012 : 0;
  playerCar.root.position.set(state.playerX, vibY, 0);
  playerCar.root.rotation.y = -state.steerVisual * 0.13 + state.carYawCrash;
  playerCar.chassis.rotation.z = state.carRoll;
  playerCar.chassis.rotation.x = state.carPitch;

  // Spin wheels & steer front wheels
  const wheelSpin = state.speedMS * dt * 2.75;
  for (const w of playerCar.wheels) w.rotation.x -= wheelSpin;
  for (const fp of playerCar.frontSteerPivots) fp.rotation.y = -state.steerVisual * 0.34;

  // Tail light glow & Nitro exhaust flames
  const hardTurn = Math.abs(state.steerVisual) > 0.45;
  playerCar.tailLightMat.emissiveIntensity = state.boosting ? 3.4 : hardTurn ? 2.8 : 1.9;
  playerCar.rearLight.color.set(state.boosting ? "#5ce6ff" : "#ff3b30");
  playerCar.rearLight.intensity = state.boosting ? 3.2 : 1.1;

  for (const flame of playerCar.flames) {
    flame.visible = state.boosting && state.mode === "playing";
    if (flame.visible) {
      const flick = 0.85 + Math.random() * 0.48;
      flame.scale.set(0.95 + Math.random() * 0.2, 0.95 + Math.random() * 0.2, flick * 1.35);
    }
  }

  // Brief blink during post-hit invulnerability
  playerCar.root.visible = state.invulnTimer <= 0 || Math.floor(state.invulnTimer * 18) % 2 === 0;

  // Keep shadow frustum anchored on car
  sunLight.position.set(state.playerX + 36, 22, -48);
  sunLight.target.position.set(state.playerX, 0, -4);
  sunLight.target.updateMatrixWorld();

  // Particles
  stepParticles(dt);

  // Camera Framing (Adaptive Portrait & Landscape + Dynamic FOV + Trauma Shake)
  const isPortrait = camera.aspect < 1.0;
  const baseFov = isPortrait ? 66 : 56;
  const speedFov = clamp((state.speedMS - 38) / 52, 0, 1) * 7.5 + (state.boosting ? 6.5 : 0);
  state.fovBoost = lerp(state.fovBoost, 0, dtClamped * 5.2);
  const targetFov = clamp(baseFov + speedFov + state.fovBoost, 52, 80);
  camera.fov = lerp(camera.fov, targetFov, dtClamped * 7.5);
  camera.updateProjectionMatrix();

  state.trauma = Math.max(0, state.trauma - dtClamped * 1.9);
  const shake = state.trauma * state.trauma;
  const shakeX = (Math.random() - 0.5) * 0.95 * shake;
  const shakeY = (Math.random() - 0.5) * 0.72 * shake;
  const shakeRoll = (Math.random() - 0.5) * 0.08 * shake;

  if (state.mode === "title") {
    // Cinematic golden-hour coast framing (car sits cleanly above the Start CTA, full sun & ocean visible!)
    const sway = Math.sin(state.time * 0.38) * 0.9;
    const camZ = isPortrait ? 10.4 : 8.8;
    const camY = isPortrait ? 3.55 : 3.2;
    camera.position.set(state.playerX * 0.6 - 0.8 + sway, camY, camZ);
    camera.lookAt(state.playerX * 0.42 + 1.1, 0.75, -24);
  } else {
    const camZ = (isPortrait ? 8.2 : 6.7) + (state.boosting ? 0.55 : 0);
    const camY = (isPortrait ? 3.4 : 2.85) - (state.boosting ? 0.14 : 0);
    const camX = state.playerX * 0.76 + shakeX;
    camera.position.set(camX, camY + shakeY, camZ);
    camera.lookAt(state.playerX * 0.52 + state.steerVisual * 0.85, 1.35 + shakeY * 0.3, -24);
    camera.rotation.z += -state.steerVisual * 0.032 + shakeRoll;
  }

  // Update Audio
  const speedKmh = Math.round(state.speedMS * 3.6);
  sound.updateEngine(speedKmh, state.boosting, state.mode === "playing");

  // Update HUD
  if (state.mode === "playing" || state.mode === "crashing") {
    ui.scoreVal.textContent = Math.floor(state.score).toLocaleString();
    ui.distVal.textContent = `${(state.runDist / 1000).toFixed(2)} km`;
    ui.speedVal.textContent = String(speedKmh);

    const circumference = 213.6;
    ui.nitroArc.style.strokeDashoffset = String(circumference * (1 - state.nitro));
    ui.nitroPct.textContent = `${Math.round(state.nitro * 100)}%`;
    ui.nitroBtn.classList.toggle("ready", state.nitro >= 0.25 && !state.boosting);
    ui.nitroBtn.classList.toggle("boosting", state.boosting);
    ui.speedFlash.style.opacity = state.boosting ? "0.95" : speedKmh > 235 ? "0.38" : "0";

    if (state.combo > 0) {
      ui.comboHud.classList.add("active");
      ui.comboBadge.textContent = `COMBO ×${state.combo}`;
      ui.comboBarFill.style.transform = `scaleX(${clamp(state.comboTimer / 4.2, 0, 1)})`;
    } else {
      ui.comboHud.classList.remove("active");
    }
  } else {
    ui.comboHud.classList.remove("active");
    ui.speedFlash.style.opacity = "0";
  }

  renderer.render(scene, camera);
}

function animate(now) {
  requestAnimationFrame(animate);
  const dt = (now - lastTime) / 1000;
  lastTime = now;
  update(dt);
}

// Render first frame synchronously before animation loop so headless shots are instant & lush
update(0.016);
requestAnimationFrame(animate);
