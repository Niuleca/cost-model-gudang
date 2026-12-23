// Mesin tampilan: satu renderer, dua kamera (tampak atas 2D dan 3D), grid, dan pengubah
// koordinat layar <-> dunia. Tidak tahu apa-apa soal React maupun alat gambar.
// Sumbu: X-Y lantai, Z tinggi. Satuan milimeter.
import * as THREE from 'three';
import type { Rect, Vec2 } from '../core/geometry';
import type { Project, SceneObject } from '../core/model';
import { type BuildOptions, type SceneBuild, buildScene } from './buildScene';
import { COLOR, hex } from './palette';

THREE.Object3D.DEFAULT_UP = new THREE.Vector3(0, 0, 1);

export type ViewMode = '2d' | '3d';

const MIN_VIEW_MM = 500; // zoom paling dekat: layar menampilkan 0,5 m
const MAX_VIEW_MM = 2_000_000; // zoom paling jauh: 2 km
/** Titik lantai terjauh di tampak 3D, sebagai kelipatan jarak kamera ke target. */
const MAX_REACH = 3;
const GROUND = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);

/**
 * Kubah langit: bola besar yang digambar dari dalam. Warnanya ditentukan arah pandang —
 * biru di atas, pucat di garis cakrawala, abu-abu tanah di bawah. Kubah ini selalu
 * mengikuti kamera supaya terasa tak berujung.
 */
function buildSky(): THREE.Mesh {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color(hex(COLOR.skyTop)) },
      horizonColor: { value: new THREE.Color(hex(COLOR.skyHorizon)) },
      groundColor: { value: new THREE.Color(hex(COLOR.ground)) },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 horizonColor;
      uniform vec3 groundColor;
      varying vec3 vDir;
      void main() {
        float z = vDir.z;
        vec3 c = z >= 0.0
          ? mix(horizonColor, topColor, pow(clamp(z, 0.0, 1.0), 0.55))
          : mix(horizonColor, groundColor, pow(clamp(-z, 0.0, 1.0), 0.30));
        gl_FragColor = vec4(c, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(3_000_000, 32, 16), material);
  mesh.renderOrder = -2;
  mesh.frustumCulled = false;
  return mesh;
}

/** Bidang tanah abu-abu di bawah gudang, sampai garis cakrawala. */
function buildGround(): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(5_000_000, 5_000_000),
    new THREE.MeshBasicMaterial({ color: hex(COLOR.ground) }),
  );
  mesh.position.z = -30;
  mesh.renderOrder = -1;
  return mesh;
}

/**
 * Grid lantai: garis tiap 1 m, garis tebal tiap 10 m, plus sumbu X dan Y.
 * Warna tiap titik dilunturkan ke warna tanah makin jauh dari pusat, supaya tepi grid
 * tidak terlihat sebagai garis batas yang tegas.
 */
function buildGrid(extentMm: number): THREE.Group {
  const group = new THREE.Group();
  const minor: number[] = [];
  const major: number[] = [];
  const step = 1000;
  const majorEvery = 10;
  const n = Math.floor(extentMm / step);
  // Tiap garis dipecah jadi beberapa ruas. Warna hanya dihitung di ujung ruas, jadi tanpa
  // pemecahan ini seluruh garis akan ikut warna ujungnya yang jauh.
  const PIECES = 24;
  const pushLine = (target: number[], horizontal: boolean, v: number): void => {
    for (let k = 0; k < PIECES; k++) {
      const a = -extentMm + (2 * extentMm * k) / PIECES;
      const b = -extentMm + (2 * extentMm * (k + 1)) / PIECES;
      if (horizontal) target.push(a, v, 0, b, v, 0);
      else target.push(v, a, 0, v, b, 0);
    }
  };
  for (let i = -n; i <= n; i++) {
    const v = i * step;
    if (i === 0) continue; // sumbu digambar terpisah
    const target = i % majorEvery === 0 ? major : minor;
    pushLine(target, true, v);
    pushLine(target, false, v);
  }
  const axisX: number[] = [];
  const axisY: number[] = [];
  pushLine(axisX, true, 0);
  pushLine(axisY, false, 0);

  const groundColor = new THREE.Color(hex(COLOR.ground));
  const make = (coords: number[], color: string, strength: number): THREE.LineSegments => {
    const base = new THREE.Color(hex(color));
    const colors: number[] = [];
    const c = new THREE.Color();
    for (let i = 0; i < coords.length; i += 3) {
      const d = Math.hypot(coords[i]!, coords[i + 1]!) / extentMm;
      // Pangkat 2,2: grid tetap jelas di dekat pusat, lalu cepat melebur di kejauhan.
      c.copy(base).lerp(groundColor, Math.min(1, d ** 2.2));
      c.lerp(groundColor, 1 - strength);
      colors.push(c.r, c.g, c.b);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(coords, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    return new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true }));
  };

  group.add(make(minor, COLOR.grid, 0.8));
  group.add(make(major, COLOR.gridMajor, 1));
  group.add(make(axisX, COLOR.axisX, 1));
  group.add(make(axisY, COLOR.axisY, 1));
  return group;
}

export class Viewport {
  readonly renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private ortho: THREE.OrthographicCamera;
  private persp: THREE.PerspectiveCamera;
  private mode: ViewMode = '2d';
  private width = 1;
  private height = 1;

  /** Tampak atas: pusat pandangan dan tinggi area yang terlihat, dalam mm. */
  private center: Vec2 = { x: 0, y: 0 };
  private viewHeightMm = 60_000;

  /** Tampak 3D: orbit mengelilingi target. */
  private target = new THREE.Vector3(0, 0, 0);
  private distance = 80_000;
  private azimuth = -45; // derajat, 0 = dari arah +X
  // Sudut rendah supaya garis cakrawala dan langit ikut terlihat; untuk melihat
  // tata letak dari atas, pakai tampak atas 2D.
  private elevation = 20; // derajat di atas bidang lantai

  private content: SceneBuild | null = null;
  /** Bahan untuk membangun isi scene; dibangun paling banyak sekali per gambar. */
  private source: { project: Project; opts: Omit<BuildOptions, 'flat'> } | null = null;
  private contentDirty = false;
  /** Bagian yang sedang diseret: dibangun sekali, lalu hanya digeser posisinya. */
  private dragBuild: SceneBuild | null = null;
  private dragIds: readonly string[] | null = null;
  private dragDelta: Vec2 = { x: 0, y: 0 };
  /** Dipanggil saat GPU melepas (true) atau memulihkan (false) konteks gambar. */
  onContextChange: ((lost: boolean) => void) | null = null;
  private ghost: SceneBuild | null = null;
  private grid: THREE.Group;
  private sky: THREE.Mesh;
  private ground: THREE.Mesh;
  private raycaster = new THREE.Raycaster();
  private needsRender = true;
  private frame = 0;
  private disposed = false;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      // Ekspor PNG menggambar lalu langsung membaca, jadi buffer tidak perlu disimpan
      // (preserveDrawingBuffer memboroskan memori GPU ponsel).
    });
    this.renderer.setClearColor(hex(COLOR.bgView), 1);
    canvas.addEventListener('webglcontextlost', this.handleLost);
    canvas.addEventListener('webglcontextrestored', this.handleRestored);
    this.scene.background = new THREE.Color(hex(COLOR.bgView));

    this.ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 1_000_000);
    this.ortho.up.set(0, 1, 0); // tampak atas: "atas layar" = sumbu Y
    this.persp = new THREE.PerspectiveCamera(50, 1, 100, 4_000_000);
    this.persp.up.set(0, 0, 1);

    // Cahaya langit dari atas dan pantulan tanah dari bawah, supaya sisi bawah objek
    // tidak jadi gelap pekat.
    this.scene.add(new THREE.HemisphereLight(hex(COLOR.skyHorizon), hex(COLOR.ground), 2.2));
    const sun = new THREE.DirectionalLight(0xffffff, 1.3);
    sun.position.set(40_000, -30_000, 80_000);
    this.scene.add(sun);

    this.sky = buildSky();
    this.ground = buildGround();
    this.scene.add(this.sky, this.ground);

    this.grid = buildGrid(300_000);
    this.scene.add(this.grid);

    this.loop();
  }

  // ---- Ukuran dan mode ----

  setSize(width: number, height: number, dpr = 1): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.renderer.setPixelRatio(Math.min(dpr, 2));
    this.renderer.setSize(this.width, this.height, false);
    this.persp.aspect = this.width / this.height;
    this.persp.updateProjectionMatrix();
    this.updateOrtho();
    this.requestRender();
  }

  setMode(mode: ViewMode): void {
    if (this.mode === mode) return;
    // Pindah mode mempertahankan titik yang sedang dilihat.
    if (mode === '3d') {
      this.target.set(this.center.x, this.center.y, 0);
      this.distance = Math.max(this.viewHeightMm * 1.4, MIN_VIEW_MM);
    } else {
      this.center = { x: this.target.x, y: this.target.y };
      this.viewHeightMm = Math.max(this.distance / 1.4, MIN_VIEW_MM);
      this.updateOrtho();
    }
    this.mode = mode;
    this.contentDirty = true; // material 2D dan 3D berbeda
    this.grid.visible = true;
    this.requestRender();
  }

  get currentMode(): ViewMode {
    return this.mode;
  }

  private updateOrtho(): void {
    const halfH = this.viewHeightMm / 2;
    const halfW = (halfH * this.width) / this.height;
    this.ortho.left = -halfW;
    this.ortho.right = halfW;
    this.ortho.top = halfH;
    this.ortho.bottom = -halfH;
    this.ortho.position.set(this.center.x, this.center.y, 500_000);
    this.ortho.lookAt(this.center.x, this.center.y, 0);
    this.ortho.updateProjectionMatrix();
  }

  private updatePersp(): void {
    const az = (this.azimuth * Math.PI) / 180;
    const el = (this.elevation * Math.PI) / 180;
    const r = this.distance;
    this.persp.position.set(
      this.target.x + r * Math.cos(el) * Math.cos(az),
      this.target.y + r * Math.cos(el) * Math.sin(az),
      this.target.z + r * Math.sin(el),
    );
    this.persp.lookAt(this.target);
    this.persp.updateProjectionMatrix();
  }

  get camera(): THREE.Camera {
    return this.mode === '2d' ? this.ortho : this.persp;
  }

  // ---- Isi scene ----

  setContent(project: Project, opts: Omit<BuildOptions, 'flat'>): void {
    this.source = { project, opts };
    this.dragIds = null;
    this.invalidateContent();
  }

  /**
   * Menggeser objek sementara tanpa membangun ulang isinya: ribuan pallet cukup
   * dikirim ke GPU sekali, setelah itu hanya posisi grupnya yang berubah.
   */
  setDrag(ids: readonly string[], delta: Vec2): void {
    if (!this.dragIds) {
      this.dragIds = [...ids];
      this.contentDirty = true;
    }
    this.dragDelta = delta;
    this.requestRender();
  }

  /** Selesai atau batal menyeret: isi digambar lagi dari proyek. */
  endDrag(): void {
    if (!this.dragIds) return;
    this.dragIds = null;
    this.invalidateContent();
  }

  private invalidateContent(): void {
    this.contentDirty = true;
    this.requestRender();
  }

  private rebuildContent(): void {
    this.contentDirty = false;
    for (const b of [this.content, this.dragBuild]) {
      if (!b) continue;
      this.scene.remove(b.group);
      b.dispose();
    }
    this.content = null;
    this.dragBuild = null;
    if (!this.source) return;
    const { project } = this.source;
    const opts = { ...this.source.opts, flat: this.mode === '2d' };
    if (this.dragIds) {
      const moving = new Set(this.dragIds);
      const part = (keep: boolean): Project => ({
        ...project,
        order: project.order.filter((id) => moving.has(id) === keep),
      });
      this.content = buildScene(part(false), opts);
      this.dragBuild = buildScene(part(true), opts);
      this.scene.add(this.content.group, this.dragBuild.group);
    } else {
      this.content = buildScene(project, opts);
      this.scene.add(this.content.group);
    }
  }

  // ---- Pemulihan GPU ----

  private handleLost = (e: Event): void => {
    // Tanpa preventDefault, browser tidak akan pernah memulihkan konteksnya.
    e.preventDefault();
    this.onContextChange?.(true);
  };

  private handleRestored = (): void => {
    this.invalidateContent();
    this.onContextChange?.(false);
  };

  /** Objek sementara saat menggambar (belum masuk model). */
  setGhost(objects: readonly SceneObject[] | null, project: Project): void {
    this.ghost?.dispose();
    if (this.ghost) this.scene.remove(this.ghost.group);
    this.ghost = null;
    if (objects && objects.length > 0) {
      const temp: Project = {
        ...project,
        objects: Object.fromEntries(objects.map((o) => [o.id, o])),
        order: objects.map((o) => o.id),
      };
      this.ghost = buildScene(temp, {
        showPallets: false,
        selection: new Set(objects.map((o) => o.id)),
        flat: this.mode === '2d',
      });
      this.scene.add(this.ghost.group);
    }
    this.requestRender();
  }

  // ---- Koordinat ----

  /** Titik di lantai (z = 0) yang berada di bawah kursor. */
  screenToWorld(px: number, py: number): Vec2 {
    const ndc = new THREE.Vector2((px / this.width) * 2 - 1, -(py / this.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const hit = new THREE.Vector3();
    const { origin, direction } = this.raycaster.ray;
    const ok = this.raycaster.ray.intersectPlane(GROUND, hit);
    if (this.mode === '2d') return ok ? { x: hit.x, y: hit.y } : { ...this.center };
    // Di dekat cakrawala, geseran satu piksel bisa berarti ratusan meter, dan di langit
    // tidak ada titik lantai sama sekali. Jaraknya dibatasi supaya objek tidak terlempar.
    const reach = this.distance * MAX_REACH;
    if (ok && Math.hypot(hit.x - origin.x, hit.y - origin.y) <= reach) return { x: hit.x, y: hit.y };
    const len = Math.hypot(direction.x, direction.y) || 1;
    return { x: origin.x + (direction.x / len) * reach, y: origin.y + (direction.y / len) * reach };
  }

  worldToScreen(v: Vec2, z = 0): { x: number; y: number } {
    const p = new THREE.Vector3(v.x, v.y, z).project(this.camera);
    return { x: ((p.x + 1) / 2) * this.width, y: ((1 - p.y) / 2) * this.height };
  }

  /** Berapa piksel untuk 1 mm pada tampilan saat ini (dipakai untuk toleransi klik). */
  pixelsPerMm(): number {
    if (this.mode === '2d') return this.height / this.viewHeightMm;
    const a = this.worldToScreen({ x: this.target.x, y: this.target.y });
    const b = this.worldToScreen({ x: this.target.x + 1000, y: this.target.y });
    return Math.max(Math.hypot(b.x - a.x, b.y - a.y) / 1000, 1e-6);
  }

  // ---- Navigasi ----

  pan(dxPx: number, dyPx: number): void {
    const perPx = this.mode === '2d' ? this.viewHeightMm / this.height : (this.distance * 0.0016) / 1;
    if (this.mode === '2d') {
      this.center = { x: this.center.x - dxPx * perPx, y: this.center.y + dyPx * perPx };
      this.updateOrtho();
    } else {
      // Geser sejajar bidang layar.
      const right = new THREE.Vector3().subVectors(this.persp.position, this.target).cross(this.persp.up).normalize();
      const up = new THREE.Vector3().crossVectors(right, new THREE.Vector3().subVectors(this.persp.position, this.target)).normalize();
      this.target.addScaledVector(right, -dxPx * perPx);
      this.target.addScaledVector(up, dyPx * perPx);
      this.updatePersp();
    }
    this.requestRender();
  }

  /** Zoom pada posisi kursor: titik di bawah kursor tetap di tempat. */
  zoomAt(px: number, py: number, factor: number): void {
    if (this.mode === '2d') {
      const before = this.screenToWorld(px, py);
      this.viewHeightMm = Math.min(MAX_VIEW_MM, Math.max(MIN_VIEW_MM, this.viewHeightMm * factor));
      this.updateOrtho();
      const after = this.screenToWorld(px, py);
      this.center = { x: this.center.x + (before.x - after.x), y: this.center.y + (before.y - after.y) };
      this.updateOrtho();
    } else {
      this.distance = Math.min(MAX_VIEW_MM, Math.max(MIN_VIEW_MM, this.distance * factor));
      this.updatePersp();
    }
    this.requestRender();
  }

  orbit(dxPx: number, dyPx: number): void {
    if (this.mode !== '3d') return;
    this.azimuth += dxPx * 0.35;
    this.elevation = Math.min(89, Math.max(2, this.elevation - dyPx * 0.3));
    this.updatePersp();
    this.requestRender();
  }

  /** Mengepaskan tampilan ke kotak batas objek; null berarti kembali ke tampilan awal. */
  zoomToFit(bounds: Rect | null): void {
    if (!bounds) {
      this.center = { x: 0, y: 0 };
      this.viewHeightMm = 60_000;
      this.target.set(0, 0, 0);
      this.distance = 80_000;
    } else {
      const w = Math.max(bounds.max.x - bounds.min.x, 1000);
      const h = Math.max(bounds.max.y - bounds.min.y, 1000);
      const cx = (bounds.min.x + bounds.max.x) / 2;
      const cy = (bounds.min.y + bounds.max.y) / 2;
      const aspect = this.width / this.height;
      const needed = Math.max(h, w / aspect) * 1.2;
      this.center = { x: cx, y: cy };
      this.viewHeightMm = Math.min(MAX_VIEW_MM, Math.max(MIN_VIEW_MM, needed));
      this.target.set(cx, cy, 0);
      this.distance = Math.min(MAX_VIEW_MM, Math.max(MIN_VIEW_MM, needed * 1.4));
    }
    this.updateOrtho();
    this.updatePersp();
    this.requestRender();
  }

  // ---- Render ----

  requestRender(): void {
    this.needsRender = true;
  }

  /** Menyiapkan kamera dan memindahkan kubah langit mengikuti kamera. */
  private prepareFrame(): void {
    if (this.contentDirty) this.rebuildContent();
    this.dragBuild?.group.position.set(this.dragDelta.x, this.dragDelta.y, 0);
    if (this.mode === '2d') this.updateOrtho();
    else this.updatePersp();
    const cam = this.camera as THREE.Camera & { position: THREE.Vector3 };
    this.sky.position.copy(cam.position);
    // Tanah ikut bergeser mendatar supaya tepinya tidak pernah terlihat saat menjauh.
    this.ground.position.x = this.mode === '2d' ? this.center.x : this.target.x;
    this.ground.position.y = this.mode === '2d' ? this.center.y : this.target.y;
  }

  private loop = (): void => {
    if (this.disposed) return;
    this.frame = requestAnimationFrame(this.loop);
    if (!this.needsRender) return;
    this.needsRender = false;
    this.prepareFrame();
    this.renderer.render(this.scene, this.camera);
  };

  /** Render langsung lalu ambil isi kanvas sebagai PNG (untuk ekspor gambar). */
  captureDataUrl(): string {
    this.prepareFrame();
    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement.toDataURL('image/png');
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frame);
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('webglcontextlost', this.handleLost);
    canvas.removeEventListener('webglcontextrestored', this.handleRestored);
    this.content?.dispose();
    this.dragBuild?.dispose();
    this.ghost?.dispose();
    this.grid.traverse((o) => {
      if (o instanceof THREE.LineSegments) {
        o.geometry.dispose();
        (o.material as THREE.Material).dispose();
      }
    });
    for (const m of [this.sky, this.ground]) {
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
    this.renderer.dispose();
  }
}
