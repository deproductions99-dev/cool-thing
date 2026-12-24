import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { CarSpec, ModelLoadState } from '../types/game';
import { buildProceduralCar, ProceduralCarRig } from './proceduralCar';
import { buildCachedGlbCarRig, loadGlbCarRig } from './glbCarLoader';
import { createGarageFloorTexture, detectSoftwareGl } from './proceduralTextures';

export class ShowroomEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private carRig: ProceduralCarRig | null = null;
  private turntable: THREE.Group;
  private isSoftwareGl: boolean;
  private frameId = 0;
  private disposed = false;
  private lastTime = 0;
  private autoRotate = true;
  private pmremTex: THREE.Texture | null = null;
  private floorTex: THREE.CanvasTexture;
  private resizeHandler: () => void;
  private onModelLoadState?: (state: ModelLoadState) => void;
  private loadToken = 0;
  private currentSpec: CarSpec;
  private currentColor?: string;
  private maxAnisotropy = 4;

  constructor(options: {
    container: HTMLElement;
    initialCar: CarSpec;
    color?: string;
    autoRotate?: boolean;
    cameraPosition?: [number, number, number];
    interactive?: boolean;
    targetOffset?: [number, number, number];
    onModelLoadState?: (state: ModelLoadState) => void;
  }) {
    this.container = options.container;
    this.currentSpec = options.initialCar;
    this.currentColor = options.color;
    this.onModelLoadState = options.onModelLoadState;
    this.autoRotate = options.autoRotate ?? true;
    this.isSoftwareGl = detectSoftwareGl();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.22;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(this.container.clientWidth || window.innerWidth, this.container.clientHeight || window.innerHeight);

    this.container.innerHTML = '';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x060911);
    this.scene.fog = new THREE.FogExp2(0x060911, 0.032);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.pmremTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.pmremTex;
    pmrem.dispose();

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(40, w / Math.max(1, h), 0.1, 120);
    const camPos = options.cameraPosition ?? [5.4, 2.05, 5.2];
    this.camera.position.set(camPos[0], camPos[1], camPos[2]);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enabled = options.interactive ?? true;
    this.controls.enablePan = false;
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.06;
    this.controls.minDistance = 3.8;
    this.controls.maxDistance = 11.5;
    this.controls.minPolarAngle = 0.25;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.04;
    const target = options.targetOffset ?? [0, 0.62, 0];
    this.controls.target.set(target[0], target[1], target[2]);
    this.controls.autoRotate = this.autoRotate && !this.isSoftwareGl;
    this.controls.autoRotateSpeed = 0.8;
    this.controls.update();

    // Lighting rig: warm key + cool fill + orange rim + softboxes
    const hemi = new THREE.HemisphereLight(0x93c5fd, 0x11131a, 0.75);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff1dc, 2.3);
    key.position.set(6, 9, 6);
    key.castShadow = !this.isSoftwareGl;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = -7;
    key.shadow.camera.right = 7;
    key.shadow.camera.top = 7;
    key.shadow.camera.bottom = -7;
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = 0.02;
    this.scene.add(key);

    const rim = new THREE.DirectionalLight(0xff6b1a, 1.5);
    rim.position.set(-7, 3.5, -5);
    this.scene.add(rim);

    const coolRim = new THREE.DirectionalLight(0x38bdf8, 1.25);
    coolRim.position.set(6, 3, -6);
    this.scene.add(coolRim);

    if (!this.isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      const topBox = new THREE.RectAreaLight(0xe0f2fe, 4.5, 6.5, 2.2);
      topBox.position.set(0, 4.8, 0);
      topBox.lookAt(0, 0, 0);
      this.scene.add(topBox);
    }

    // Wet dark showroom floor + illuminated turntable ring
    this.maxAnisotropy = this.renderer.capabilities.getMaxAnisotropy();
    this.floorTex = createGarageFloorTexture(this.maxAnisotropy);
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(80, 80),
      new THREE.MeshStandardMaterial({
        map: this.floorTex,
        roughness: 0.28,
        metalness: 0.55,
        envMapIntensity: 1.2,
      })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    this.turntable = new THREE.Group();
    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(3.45, 3.65, 0.12, 64),
      new THREE.MeshStandardMaterial({ color: 0x0f141e, roughness: 0.22, metalness: 0.7 })
    );
    plinth.position.y = -0.05;
    plinth.receiveShadow = true;
    this.turntable.add(plinth);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(3.45, 0.032, 12, 72),
      new THREE.MeshStandardMaterial({
        color: 0xff6b1a,
        emissive: 0xff6b1a,
        emissiveIntensity: 2.2,
      })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.015;
    this.turntable.add(ring);

    // Overhead light arch in showroom
    const lightStripMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });
    const overhead1 = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.08, 0.22), lightStripMat);
    overhead1.position.set(0, 4.9, -1.2);
    const overhead2 = overhead1.clone();
    overhead2.position.z = 1.2;
    this.scene.add(overhead1, overhead2);

    this.scene.add(this.turntable);

    this.setCar(options.initialCar, options.color);

    this.resizeHandler = () => {
      if (this.disposed) return;
      const rw = this.container.clientWidth || window.innerWidth;
      const rh = this.container.clientHeight || window.innerHeight;
      this.camera.aspect = rw / Math.max(1, rh);
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(rw, rh);
    };
    window.addEventListener('resize', this.resizeHandler);

    this.lastTime = performance.now();
    this.scheduleNextTick();
  }

  private clearCarRig(): void {
    if (this.carRig) {
      this.turntable.remove(this.carRig.group);
      this.carRig.dispose();
      this.carRig = null;
    }
  }

  private mountRig(rig: ProceduralCarRig): void {
    this.clearCarRig();
    this.carRig = rig;
    this.carRig.group.position.set(0, 0.01, 0);
    this.turntable.add(this.carRig.group);
  }

  public setCar(spec: CarSpec, customColor?: string): void {
    this.currentSpec = spec;
    this.currentColor = customColor;
    const token = ++this.loadToken;

    if (!spec.modelUrl) {
      this.mountRig(buildProceduralCar(spec, customColor || spec.defaultColor));
      this.onModelLoadState?.({ status: 'idle', progress: 100, carId: spec.id });
      return;
    }

    // Use cached verified GLB immediately without showing a loading flash
    const cachedRig = buildCachedGlbCarRig(spec);
    if (cachedRig) {
      this.mountRig(cachedRig);
      this.onModelLoadState?.({ status: 'loaded', progress: 100, carId: spec.id });
      return;
    }

    // Keep turntable empty (no block/substitute placeholder) while fetching the exact GLB file
    this.clearCarRig();
    this.onModelLoadState?.({
      status: 'loading',
      progress: 4,
      message: `Loading original ${spec.name} GLB...`,
      carId: spec.id,
    });

    loadGlbCarRig(spec, {
      maxAnisotropy: this.maxAnisotropy,
      onProgress: (pct) => {
        if (this.disposed || token !== this.loadToken) return;
        this.onModelLoadState?.({
          status: 'loading',
          progress: pct,
          message: `Loading original ${spec.name} GLB...`,
          carId: spec.id,
        });
      },
    })
      .then((rig) => {
        if (this.disposed || token !== this.loadToken) {
          rig.dispose();
          return;
        }
        this.mountRig(rig);
        const box = new THREE.Box3().setFromObject(rig.group);
        const center = box.getCenter(new THREE.Vector3());
        this.controls.target.set(0, Math.max(0.45, center.y * 0.9), 0);
        this.controls.update();
        this.onModelLoadState?.({ status: 'loaded', progress: 100, carId: spec.id });
      })
      .catch((err) => {
        if (this.disposed || token !== this.loadToken) return;
        console.error('[Beyond Limits Garage] Failed to load original GLB model:', {
          carId: spec.id,
          url: spec.modelUrl,
          error: err,
        });
        const message =
          err instanceof Error ? err.message : 'Unable to load the original GLB model.';
        this.onModelLoadState?.({
          status: 'error',
          progress: 0,
          message,
          carId: spec.id,
        });
      });
  }

  public retryCurrentCar(): void {
    this.setCar(this.currentSpec, this.currentColor);
  }

  public setPaintColor(hex: string): void {
    if (!this.carRig || this.carRig.isGlb) return;
    this.currentColor = hex;
    if (this.carRig.applyPaintColor) {
      this.carRig.applyPaintColor(hex);
    } else if (this.carRig.bodyPaintMat) {
      this.carRig.bodyPaintMat.color.set(hex);
    }
  }

  public setAutoRotate(enabled: boolean): void {
    this.autoRotate = enabled;
    this.controls.autoRotate = enabled && !this.isSoftwareGl;
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
    if (!sync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private scheduleNextTick(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private tick(): void {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;

    if (this.isSoftwareGl && this.autoRotate) {
      this.turntable.rotation.y += dt * 0.28;
    }
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
    this.scheduleNextTick();
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('resize', this.resizeHandler);
    this.controls.dispose();
    this.carRig?.dispose();
    this.floorTex.dispose();
    this.pmremTex?.dispose();
    this.renderer.dispose();
  }
}
