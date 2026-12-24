// Mesin render Esa: matahari & langit/HDRI, lampu dari komponen, bayangan, ambient occlusion, bloom,
// white balance, supersampling, render pass (pencahayaan, AO, material ID, kedalaman, normal), ekspor PNG/EXR.
// Berjalan di GPU (WebGL) dan sepenuhnya offline.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { EXRLoader } from 'three/examples/jsm/loaders/EXRLoader.js';
import { EXRExporter } from 'three/examples/jsm/exporters/EXRExporter.js';

export const RENDER_DEFAULTS = {
  // pencahayaan
  langit: 'prosedural', // prosedural | hdri | polos
  warnaLatar: '#dfe6ee',
  hdriNama: '',
  hdriPutar: 0,
  hdriKuat: 1,
  matahari: true,
  azimut: 140,
  elevasi: 42,
  matahariKuat: 3,
  bayangan: true,
  lampu: true,
  lampuKuat: 1,
  eksposur: 0,
  suhu: 6500,
  // kamera
  kamera: 'layar', // layar | duaTitik
  fov: 35,
  // kualitas
  resolusi: '1920x1080',
  lebar: 1920,
  tinggi: 1080,
  sampel: 4,
  ao: true,
  aoRadius: 0.5,
  aoKuat: 1,
  denoise: true,
  garis: false,
  tanah: true,
  warnaTanah: '#c9c3b5',
  // pass
  pass: { cahaya: false, ao: false, materialId: false, kedalaman: false, normal: false },
  // pasca
  bloom: 0.25,
  bloomAmbang: 0.9,
  grading: { terang: 1, kontras: 1, saturasi: 1, vinyet: 0 },
};

// skala cahaya buatan: 200 lux ≈ intensitas matahari 3 di layar
const LUX_KE_LAYAR = 3 / 200;

export const PASS_NAMA = {
  beauty: 'Hasil akhir',
  cahaya: 'Pencahayaan',
  ao: 'Ambient occlusion',
  materialId: 'Material ID',
  kedalaman: 'Kedalaman (Z)',
  normal: 'Normal',
};

// warna cahaya dari suhu (Kelvin), pendekatan Tanner Helland, linear 0..1
export function kelvinRGB(k) {
  const t = Math.max(1000, Math.min(40000, k)) / 100;
  let r;
  let g;
  let b;
  if (t <= 66) {
    r = 255;
    g = 99.4708025861 * Math.log(t) - 161.1195681661;
    b = t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  } else {
    r = 329.698727446 * Math.pow(t - 60, -0.1332047592);
    g = 288.1221695283 * Math.pow(t - 60, -0.0755148492);
    b = 255;
  }
  const c = (v) => Math.max(0, Math.min(255, v)) / 255;
  return new THREE.Color().setRGB(c(r), c(g), c(b), THREE.SRGBColorSpace);
}

// koreksi white balance: kamera diseimbangkan untuk suhu k (k rendah = gambar lebih biru)
function wbGain(k) {
  const ref = kelvinRGB(6500);
  const c = kelvinRGB(k);
  const g = new THREE.Vector3(ref.r / c.r, ref.g / c.g, ref.b / c.b);
  return g.divideScalar((g.x * 0.2126 + g.y * 0.7152 + g.z * 0.0722) || 1);
}

const WBShader = {
  uniforms: { tDiffuse: { value: null }, gain: { value: new THREE.Vector3(1, 1, 1) } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: 'uniform sampler2D tDiffuse; uniform vec3 gain; varying vec2 vUv; void main(){ vec4 c = texture2D(tDiffuse, vUv); gl_FragColor = vec4(c.rgb * gain, c.a); }',
};

// kedalaman linear: putih = dekat
function depthMaterial(near, far) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { near: { value: near }, far: { value: far } },
    vertexShader: 'varying float vZ; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vZ = -mv.z; gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform float near; uniform float far; varying float vZ; void main(){ float d = clamp((vZ - near) / (far - near), 0.0, 1.0); gl_FragColor = vec4(vec3(1.0 - d), 1.0); }',
  });
}

function hashColor(s) {
  let h = 2166136261;
  for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const hue = ((h >>> 0) % 360) / 360;
  return new THREE.Color().setHSL(hue, 0.65, 0.55);
}

export class RenderEngine {
  constructor(app) {
    this.app = app;
    this.viewer = app.viewer;
    this.hdri = null; // tekstur HDRI yang dimuat (tidak disimpan di berkas)
    this.pbrCache = new Map();
  }

  get renderer() {
    if (!this._r) {
      this._r = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, alpha: false });
      this._r.setPixelRatio(1);
      this._r.shadowMap.enabled = true;
      this._r.shadowMap.type = THREE.PCFSoftShadowMap;
      this._r.outputColorSpace = THREE.SRGBColorSpace;
    }
    return this._r;
  }

  maxSize() {
    return Math.min(this.renderer.capabilities.maxTextureSize || 4096, 8192);
  }

  async loadHDRI(name, bytes) {
    const ext = name.split('.').pop().toLowerCase();
    // diurai langsung dari isi berkas (tanpa URL), aman untuk kebijakan keamanan aplikasi
    const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    const loader = ext === 'exr' ? new EXRLoader() : new RGBELoader();
    loader.setDataType(THREE.HalfFloatType);
    const d = loader.parse(buf);
    if (!d || !d.data) throw new Error('isi berkas tidak dikenali');
    const tex = new THREE.DataTexture(d.data, d.width, d.height, d.format ?? THREE.RGBAFormat, d.type ?? THREE.HalfFloatType);
    tex.colorSpace = THREE.LinearSRGBColorSpace;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    tex.flipY = ext !== 'exr';
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.needsUpdate = true;
    this.hdri?.dispose();
    this.hdri = tex;
    return tex;
  }

  // material PBR (fisik) dari material tampilan
  pbr(src, s) {
    const key = src.uuid + ':' + s.lampuKuat;
    if (this.pbrCache.has(key)) return this.pbrCache.get(key);
    const info = src.userData?.info || {};
    const id = src.userData?.id || '';
    const m = new THREE.MeshStandardMaterial({
      color: src.color ? src.color.clone() : new THREE.Color(0xffffff),
      map: src.map || null,
      side: THREE.DoubleSide,
      transparent: !!src.transparent,
      opacity: src.opacity ?? 1,
      depthWrite: src.depthWrite !== false,
      polygonOffset: true,
      polygonOffsetFactor: src.polygonOffset ? src.polygonOffsetFactor : 1,
      polygonOffsetUnits: src.polygonOffset ? src.polygonOffsetUnits : 1,
      roughness: info.kilap ? 0.32 : 0.82,
      metalness: /logam/.test(id) ? 0.75 : /^rak-/.test(id) ? 0.3 : 0,
    });
    if (id === 'kaca') Object.assign(m, { roughness: 0.05, opacity: 0.3 });
    if (info.nyala) {
      m.emissive = new THREE.Color(info.warna);
      m.emissiveIntensity = 8 * (s.lampu ? s.lampuKuat : 0.15);
    }
    this.pbrCache.set(key, m);
    return m;
  }

  // statistik untuk "Persiapan scene"
  sceneStats() {
    const root = this.app.root;
    let tanpaMat = 0;
    const count = (m) => {
      for (const f of m.faces.values()) if (!f.mat) tanpaMat++;
    };
    count(root);
    const used = new Set();
    let hidden = 0;
    let lampu = 0;
    let orang = 0;
    for (const i of root.instances.values()) {
      used.add(i.defId);
      if (i.hidden) hidden++;
      const meta = root.defs.get(i.defId)?.meta;
      if (meta?.jenis === 'lampu' && !i.hidden) lampu++;
      if (meta?.jenis === 'orang') orang++;
      if (!i.mat) {
        const d = root.defs.get(i.defId);
        if (d) for (const f of d.model.faces.values()) if (!f.mat) tanpaMat++;
      }
    }
    const unused = [...root.defs.values()].filter((d) => !used.has(d.id)).length;
    return { tanpaMat, hidden, unused, lampu, orang, instances: root.instances.size, defs: used.size, faces: root.faces.size };
  }

  // kamera render: salinan kamera layar, dengan rasio & opsi perspektif dua titik
  makeCamera(W, H, s) {
    const v = this.viewer;
    v.syncOrtho();
    let cam;
    if (v.parallel) {
      cam = v.ortho.clone();
      const h = (cam.top - cam.bottom) / 2;
      cam.left = -h * (W / H);
      cam.right = h * (W / H);
    } else {
      cam = v.persp.clone();
      cam.aspect = W / H;
      cam.fov = s.fov || v.persp.fov;
      cam.near = 0.05;
      cam.far = 20000;
    }
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    if (!v.parallel && s.kamera === 'duaTitik') {
      // arah pandang dibuat datar sehingga garis tegak tetap tegak, lalu bingkai digeser (lens shift)
      const pos = cam.position.clone();
      const dir = v.target.clone().sub(pos);
      dir.z = 0;
      if (dir.lengthSq() > 1e-8) {
        cam.up.set(0, 0, 1);
        cam.lookAt(pos.clone().add(dir));
        cam.updateMatrixWorld();
        const t = v.target.clone().project(cam);
        cam.setViewOffset(W, H, 0, (-t.y * H) / 2, W, H);
        cam.updateProjectionMatrix();
      }
    }
    return cam;
  }

  // susun scene untuk render; kembalikan fungsi pemulih
  stage(s, opts = {}) {
    const v = this.viewer;
    const scene = v.scene;
    const restore = [];
    const hide = (o) => {
      if (o && o.visible) {
        o.visible = false;
        restore.push(() => (o.visible = true));
      }
    };
    hide(v.grid);
    hide(v.bgDome);
    hide(v.overlay);
    hide(v.guideGroup);
    for (const c of scene.children) if (c.isLight) hide(c);
    // garis tepi
    const meshes = [];
    for (const g of [v.modelGroup, v.instGroup]) {
      g.traverse((o) => {
        if (o.isLineSegments || o.isLine) {
          if (!s.garis || opts.noLines) hide(o);
        } else if (o.isMesh) meshes.push(o);
      });
    }
    // material fisik
    for (const m of meshes) {
      const orig = m.material;
      const conv = (x) => (opts.material ? opts.material(x) : this.pbr(x, s));
      m.material = Array.isArray(orig) ? orig.map(conv) : conv(orig);
      const cs = m.castShadow;
      const rs = m.receiveShadow;
      m.castShadow = true;
      m.receiveShadow = true;
      restore.push(() => {
        m.material = orig;
        m.castShadow = cs;
        m.receiveShadow = rs;
      });
    }
    // batas model untuk matahari & tanah
    const box = new THREE.Box3();
    for (const m of meshes) {
      if (m.isInstancedMesh) {
        m.computeBoundingBox();
        if (m.boundingBox) box.union(m.boundingBox.clone().applyMatrix4(m.matrixWorld));
        continue;
      }
      m.geometry.computeBoundingBox?.();
      if (m.geometry.boundingBox) box.union(m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld));
    }
    if (box.isEmpty()) box.set(new THREE.Vector3(-5, -5, 0), new THREE.Vector3(5, 5, 3));
    const sphere = box.getBoundingSphere(new THREE.Sphere());
    const R = Math.max(sphere.radius, 2);
    const extra = new THREE.Group();
    scene.add(extra);
    restore.push(() => {
      scene.remove(extra);
      extra.traverse((o) => {
        o.geometry?.dispose();
        if (o.material && o !== this.sky) o.material.dispose?.();
        if (o.shadow?.map) o.shadow.map.dispose();
      });
    });
    const bg = scene.background;
    const env = scene.environment;
    const envI = scene.environmentIntensity;
    const bgR = scene.backgroundRotation.clone();
    const envR = scene.environmentRotation.clone();
    restore.push(() => {
      scene.background = bg;
      scene.environment = env;
      scene.environmentIntensity = envI;
      scene.backgroundRotation.copy(bgR);
      scene.environmentRotation.copy(envR);
    });

    const plain = !!opts.plainBackground;
    // arah matahari
    const az = THREE.MathUtils.degToRad(s.azimut);
    const el = THREE.MathUtils.degToRad(Math.max(1, s.elevasi));
    const sunDir = new THREE.Vector3(Math.sin(az) * Math.cos(el), -Math.cos(az) * Math.cos(el), Math.sin(el));
    if (!plain) {
      if (s.langit === 'hdri' && this.hdri) {
        scene.background = this.hdri;
        scene.environment = this.hdri;
        scene.environmentIntensity = s.hdriKuat;
        // HDRI umumnya Y-atas: putar ke Z-atas, lalu putaran pengguna di sumbu tegak
        const rot = new THREE.Euler(Math.PI / 2, THREE.MathUtils.degToRad(s.hdriPutar), 0, 'XYZ');
        scene.backgroundRotation.copy(rot);
        scene.environmentRotation.copy(rot);
      } else if (s.langit === 'prosedural') {
        const sky = this.skyMesh();
        sky.material.uniforms.sunPosition.value.copy(sunDir);
        extra.add(sky);
        const pm = new THREE.PMREMGenerator(this.renderer);
        const skyScene = new THREE.Scene();
        const sky2 = new Sky();
        sky2.scale.setScalar(1000);
        Object.assign(sky2.material.uniforms.up.value, { x: 0, y: 0, z: 1 });
        for (const k of ['turbidity', 'rayleigh', 'mieCoefficient', 'mieDirectionalG']) sky2.material.uniforms[k].value = sky.material.uniforms[k].value;
        sky2.material.uniforms.sunPosition.value.copy(sunDir);
        skyScene.add(sky2);
        const rt = pm.fromScene(skyScene, 0, 0.1, 2000);
        scene.environment = rt.texture;
        scene.environmentIntensity = 0.55;
        scene.background = null;
        restore.push(() => {
          rt.dispose();
          pm.dispose();
          sky2.geometry.dispose();
          sky2.material.dispose();
        });
      } else {
        scene.background = new THREE.Color(s.warnaLatar);
        scene.environment = null;
        extra.add(new THREE.HemisphereLight(0xffffff, new THREE.Color(s.warnaTanah), 1.2));
      }
    } else {
      scene.background = new THREE.Color(opts.plainBackground);
      scene.environment = null;
    }
    if (!opts.noLights) {
      if (s.langit !== 'polos') extra.add(new THREE.HemisphereLight(0xffffff, new THREE.Color(s.warnaTanah), 0.25));
      if (s.matahari) {
        const sun = new THREE.DirectionalLight(kelvinRGB(5600 - (1 - Math.sin(el)) * 2200), s.matahariKuat);
        sun.position.copy(sphere.center).addScaledVector(sunDir, R * 2.5);
        sun.target.position.copy(sphere.center);
        extra.add(sun.target);
        if (s.bayangan) {
          sun.castShadow = true;
          const ms = opts.test ? 2048 : 4096;
          sun.shadow.mapSize.set(ms, ms);
          const c = sun.shadow.camera;
          c.left = -R;
          c.right = R;
          c.top = R;
          c.bottom = -R;
          c.near = 0.1;
          c.far = R * 5;
          sun.shadow.bias = -0.0003;
          sun.shadow.normalBias = Math.max(0.01, R / 2000);
          sun.shadow.radius = 2;
        }
        extra.add(sun);
      }
      if (s.lampu) for (const l of this.lampLights(s)) extra.add(l, l.target);
    }
    if (s.tanah) {
      const g = new THREE.Mesh(
        new THREE.CircleGeometry(Math.max(R * 20, 300), 48),
        opts.material ? opts.material(new THREE.MeshLambertMaterial({ color: s.warnaTanah })) : new THREE.MeshStandardMaterial({ color: s.warnaTanah, roughness: 0.95 }),
      );
      g.position.z = box.min.z - 0.003;
      g.receiveShadow = true;
      extra.add(g);
    }
    return { restore: () => restore.reverse().forEach((f) => f()), sphere, box };
  }

  skyMesh() {
    if (!this.sky) {
      const sky = new Sky();
      sky.scale.setScalar(9000);
      sky.material.uniforms.up.value.set(0, 0, 1);
      sky.material.uniforms.turbidity.value = 4;
      sky.material.uniforms.rayleigh.value = 1.4;
      sky.material.uniforms.mieCoefficient.value = 0.004;
      sky.material.uniforms.mieDirectionalG.value = 0.8;
      this.sky = sky;
    }
    return this.sky;
  }

  // lampu dari komponen "lampu"; bila lebih dari 16, dikelompokkan agar GPU tidak kelebihan beban
  lampLights(s) {
    const root = this.app.root;
    const pts = [];
    for (const i of root.instances.values()) {
      const d = root.defs.get(i.defId);
      if (i.hidden || d?.meta?.jenis !== 'lampu') continue;
      const p = new THREE.Vector3(...(d.meta.titik || [0, 0, d.meta.tinggi || 3])).applyMatrix4(new THREE.Matrix4().fromArray(i.m));
      pts.push({ p, lumen: d.meta.lumen || 3000, suhu: d.meta.suhu || 5000 });
    }
    let groups = pts.map((q) => ({ ...q, n: 1 }));
    const MAX = 16;
    if (groups.length > MAX) {
      // k-means sederhana
      let cs = groups.filter((_, i) => i % Math.ceil(groups.length / MAX) === 0).slice(0, MAX).map((g) => g.p.clone());
      let assign = [];
      for (let it = 0; it < 12; it++) {
        assign = pts.map((q) => {
          let best = 0;
          for (let k = 1; k < cs.length; k++) if (q.p.distanceToSquared(cs[k]) < q.p.distanceToSquared(cs[best])) best = k;
          return best;
        });
        cs = cs.map((c, k) => {
          const m = pts.filter((_, i) => assign[i] === k);
          return m.length ? m.reduce((a, q) => a.add(q.p), new THREE.Vector3()).divideScalar(m.length) : c;
        });
      }
      groups = cs.map((c, k) => {
        const m = pts.filter((_, i) => assign[i] === k);
        return { p: c, lumen: m.reduce((a, q) => a + q.lumen, 0), suhu: m.length ? m.reduce((a, q) => a + q.suhu, 0) / m.length : 5000, n: m.length };
      }).filter((g) => g.n);
    }
    return groups.map((g) => {
      // intensitas lampu sorot dalam candela ≈ lumen / sudut ruang kerucut, lalu diskalakan ke "eksposur kamera"
      // ruang dalam (±200 lux setara terang matahari di layar), seperti kamera sungguhan yang menyesuaikan diri
      const angle = Math.PI / 2.6;
      const solid = 2 * Math.PI * (1 - Math.cos(angle));
      const l = new THREE.SpotLight(kelvinRGB(g.suhu), (g.lumen / solid) * LUX_KE_LAYAR * s.lampuKuat, 0, angle, 0.75, 2);
      l.position.copy(g.p);
      l.target.position.copy(g.p).add(new THREE.Vector3(0, 0, -1));
      return l;
    });
  }

  // render satu gambar (sudah supersample) → kanvas W×H
  async renderPass(kind, s, W, H, ss, test) {
    const r = this.renderer;
    const w = Math.round(W * ss);
    const h = Math.round(H * ss);
    r.setSize(w, h, false);
    const cam = this.makeCamera(w, h, s);
    const opts = { test };
    let override = null;
    if (kind === 'materialId') {
      const cache = new Map();
      opts.material = (src) => {
        const id = src.userData?.id || 'bawaan:' + (src.color ? src.color.getHexString() : '');
        if (!cache.has(id)) cache.set(id, new THREE.MeshBasicMaterial({ color: hashColor(id), side: THREE.DoubleSide }));
        return cache.get(id);
      };
      Object.assign(opts, { plainBackground: '#000000', noLights: true, noLines: true });
    } else if (kind === 'kedalaman' || kind === 'normal') {
      Object.assign(opts, { plainBackground: '#000000', noLights: true, noLines: true });
    } else if (kind === 'cahaya') {
      const clay = new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.9, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
      opts.material = () => clay;
      opts.noLines = true;
    }
    const st = this.stage(s, opts);
    const scene = this.viewer.scene;
    this.viewer.updateFaceMe(cam);
    if (kind === 'kedalaman') {
      const d = cam.position.distanceTo(st.sphere.center);
      override = depthMaterial(Math.max(0.05, d - st.sphere.radius), d + st.sphere.radius);
    }
    if (kind === 'normal') override = new THREE.MeshNormalMaterial({ side: THREE.DoubleSide });
    try {
      if (kind === 'materialId' || kind === 'kedalaman' || kind === 'normal') {
        r.toneMapping = THREE.NoToneMapping;
        const prev = scene.overrideMaterial;
        scene.overrideMaterial = override;
        // MSAA lewat target dengan sampel
        const composer = new EffectComposer(r, new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4 }));
        composer.addPass(new RenderPass(scene, cam));
        composer.addPass(new OutputPass());
        composer.render();
        composer.dispose();
        scene.overrideMaterial = prev;
        override?.dispose();
      } else {
        r.toneMapping = THREE.ACESFilmicToneMapping;
        r.toneMappingExposure = Math.pow(2, s.eksposur);
        const composer = new EffectComposer(r, new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4 }));
        composer.addPass(new RenderPass(scene, cam));
        if (s.ao || kind === 'ao') {
          const ao = new GTAOPass(scene, cam, w, h);
          ao.blendIntensity = s.aoKuat;
          ao.updateGtaoMaterial({ radius: s.aoRadius, distanceExponent: 1, thickness: 1, scale: 1, samples: test ? 8 : 16 });
          if (!s.denoise) ao.updatePdMaterial({ radius: 0.0001 });
          if (kind === 'ao') ao.output = s.denoise ? GTAOPass.OUTPUT.Denoise : GTAOPass.OUTPUT.AO;
          composer.addPass(ao);
        }
        if (kind === 'beauty') {
          if (s.bloom > 0) composer.addPass(new UnrealBloomPass(new THREE.Vector2(w, h), s.bloom, 0.4, s.bloomAmbang));
          const wb = new ShaderPass(WBShader);
          wb.uniforms.gain.value.copy(wbGain(s.suhu));
          composer.addPass(wb);
        }
        if (kind !== 'ao') composer.addPass(new OutputPass());
        composer.render();
        composer.dispose();
      }
    } finally {
      st.restore();
      this.viewer.updateFaceMe();
    }
    return downscale(r.domElement, W, H);
  }

  // render semua yang diminta; onProgress(teks)
  async render(s, { test = false, onProgress } = {}) {
    const t0 = performance.now();
    let W = s.lebar;
    let H = s.tinggi;
    if (test) {
      const k = Math.min(1, 900 / W);
      W = Math.round(W * k);
      H = Math.round(H * k);
    }
    let ss = test ? 1 : Math.sqrt(s.sampel);
    const max = this.maxSize();
    if (W * ss > max || H * ss > max) ss = Math.max(1, Math.floor(Math.min(max / W, max / H) * 10) / 10);
    if (W > max || H > max) throw new Error(`Resolusi terlalu besar untuk kartu grafis ini (maks ${max} px).`);
    const out = {};
    const kinds = ['beauty', ...(test ? [] : Object.keys(s.pass).filter((k) => s.pass[k]))];
    for (const k of kinds) {
      onProgress?.(`Merender ${PASS_NAMA[k].toLowerCase()}…`);
      await new Promise((r) => setTimeout(r, 16));
      out[k] = await this.renderPass(k, s, W, H, k === 'beauty' ? ss : Math.min(ss, 2), test);
    }
    return { passes: out, W, H, ss, ms: performance.now() - t0 };
  }

  // EXR linear (HDR, tanpa tone mapping) pada resolusi akhir
  async renderEXR(s) {
    const r = this.renderer;
    const W = s.lebar;
    const H = s.tinggi;
    r.setSize(W, H, false);
    const cam = this.makeCamera(W, H, s);
    const st = this.stage(s, {});
    const scene = this.viewer.scene;
    this.viewer.updateFaceMe(cam);
    try {
      r.toneMapping = THREE.NoToneMapping;
      const rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4 });
      const composer = new EffectComposer(r, rt);
      composer.renderToScreen = false;
      composer.addPass(new RenderPass(scene, cam));
      if (s.ao) {
        const ao = new GTAOPass(scene, cam, W, H);
        ao.blendIntensity = s.aoKuat;
        ao.updateGtaoMaterial({ radius: s.aoRadius });
        composer.addPass(ao);
      }
      const wb = new ShaderPass(WBShader);
      wb.uniforms.gain.value.copy(wbGain(s.suhu)).multiplyScalar(Math.pow(2, s.eksposur));
      composer.addPass(wb);
      composer.render();
      // hasil ada di readBuffer; salin ke target tanpa MSAA agar bisa dibaca
      const plain = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType });
      const copy = new ShaderPass({ ...WBShader, uniforms: { tDiffuse: { value: null }, gain: { value: new THREE.Vector3(1, 1, 1) } } });
      copy.render(r, plain, composer.readBuffer);
      const data = await new EXRExporter().parse(r, plain, { type: THREE.HalfFloatType });
      plain.dispose();
      composer.dispose();
      return data;
    } finally {
      st.restore();
      this.viewer.updateFaceMe();
    }
  }
}

// perkecil bertahap (anti-alias dari supersampling)
export function downscale(src, W, H) {
  let cur = src;
  let w = src.width;
  let h = src.height;
  while (w / 2 >= W && h / 2 >= H && w > W * 1.01) {
    const c = document.createElement('canvas');
    c.width = Math.round(w / 2);
    c.height = Math.round(h / 2);
    const g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(cur, 0, 0, c.width, c.height);
    cur = c;
    w = c.width;
    h = c.height;
  }
  const out = document.createElement('canvas');
  out.width = W;
  out.height = H;
  const g = out.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(cur, 0, 0, W, H);
  return out;
}

// koreksi warna akhir (kecerahan, kontras, saturasi, vinyet)
export function gradeCanvas(src, gr) {
  const c = document.createElement('canvas');
  c.width = src.width;
  c.height = src.height;
  const g = c.getContext('2d');
  g.filter = `brightness(${gr.terang}) contrast(${gr.kontras}) saturate(${gr.saturasi})`;
  g.drawImage(src, 0, 0);
  g.filter = 'none';
  if (gr.vinyet > 0) {
    const r = Math.hypot(c.width, c.height) / 2;
    const grad = g.createRadialGradient(c.width / 2, c.height / 2, r * 0.45, c.width / 2, c.height / 2, r);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, `rgba(0,0,0,${gr.vinyet})`);
    g.fillStyle = grad;
    g.fillRect(0, 0, c.width, c.height);
  }
  return c;
}

export function gradeCSS(gr) {
  return `brightness(${gr.terang}) contrast(${gr.kontras}) saturate(${gr.saturasi})`;
}
