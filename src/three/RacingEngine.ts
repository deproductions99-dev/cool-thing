import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CarSpec, GameSettings, ModelLoadState, RaceTelemetry, TrackSpec } from '../types/game';
import { buildProceduralCar, ProceduralCarRig } from './proceduralCar';
import { buildCachedGlbCarRig, loadGlbCarRig } from './glbCarLoader';
import { buildTrack, BuiltTrack } from './trackBuilder';
import { createParticleTexture, detectSoftwareGl } from './proceduralTextures';
import { racingAudio } from '../utils/audio';

export interface RaceFinishSummary {
  position: number;
  totalRacers: number;
  finishTimeSec: number;
  bestDriftM: number;
  totalDriftM: number;
  nitroUsedSec: number;
  topSpeedMph: number;
  collisions: number;
}

export interface RaceControlsState {
  throttle: boolean;
  brake: boolean;
  left: boolean;
  right: boolean;
  drift: boolean;
  nitro: boolean;
}

interface AiRacer {
  rig: ProceduralCarRig;
  u: number; // 0..1 along loop
  lap: number;
  laneOffset: number;
  laneVel: number;
  baseLaneOffset: number;
  speedMps: number;
  targetBaseMps: number;
  heading: number;
  totalProgress: number;
  position: THREE.Vector3;
  name: string;
}

interface ParticleSlot {
  active: boolean;
  age: number;
  life: number;
  px: number;
  py: number;
  pz: number;
  vx: number;
  vy: number;
  vz: number;
  kind: 0 | 1 | 2; // 0 = smoke, 1 = spark, 2 = nitro mist
}

const MPH_TO_MPS = 0.44704;
// Pre-allocated scratch math helpers (zero GC in tick)
const _camTarget = new THREE.Vector3();
const _camPos = new THREE.Vector3();
const _lookAtPos = new THREE.Vector3();

export class RacingEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private keyLight: THREE.DirectionalLight;
  private track: BuiltTrack;
  private trackSpec: TrackSpec;
  private carSpec: CarSpec;
  private settings: GameSettings;

  private playerRig: ProceduralCarRig;
  private aiRacers: AiRacer[] = [];

  // Particle system (pooled)
  private particleCount = 180;
  private particles: ParticleSlot[] = [];
  private particlePositions: Float32Array;
  private particleColors: Float32Array;
  private particlePoints: THREE.Points;
  private particleCursor = 0;

  // Player physics state
  private px = 0;
  private pz = 0;
  private vx = 0;
  private vz = 0;
  private heading = 0;
  private steerAngle = 0;
  private sampleIndex = 0;
  private lastU = 0;
  private lap = 1;
  private maxUInLap = 0;
  private playerTotalProgress = 0;
  private nitro = 0.72; // Start with generous boost ready
  private nitroUsedSec = 0;
  private isDrifting = false;
  private currentDriftM = 0;
  private totalDriftM = 0;
  private bestSingleDriftM = 0;
  private driftCalloutSeq = 0;
  private lastDriftCallout: { label: string; distanceM: number; seq: number } | null = null;
  private topSpeedMph = 0;
  private collisions = 0;
  private collisionFlash = 0;
  private wallCooldown = 0;
  private carLife = 100;
  private wrongWay = false;

  // Timing & lifecycle
  private frameId = 0;
  private disposed = false;
  private paused = false;
  private awaitingGlb = false;
  private maxAniso = 4;
  private lastFrameTime = 0;
  private countdownTimer = 3.2; // 3..2..1..GO
  private lastBeepInt = 4;
  private elapsedSec = 0;
  private finished = false;
  private telemetryAccum = 0;
  private cameraInitialized = false;

  // Input
  public controls: RaceControlsState = {
    throttle: false,
    brake: false,
    left: false,
    right: false,
    drift: false,
    nitro: false,
  };

  private onTelemetry: (t: RaceTelemetry) => void;
  private onFinish: (summary: RaceFinishSummary) => void;
  private onModelLoadState?: (state: ModelLoadState) => void;
  private playerHeadlight: THREE.PointLight;
  private resizeHandler: () => void;
  private keyDownHandler: (e: KeyboardEvent) => void;
  private keyUpHandler: (e: KeyboardEvent) => void;
  private contextLostHandler: (e: Event) => void;
  private pmremTex: THREE.Texture | null = null;

  constructor(options: {
    container: HTMLElement;
    trackSpec: TrackSpec;
    carSpec: CarSpec;
    carColor?: string;
    rivalCars: Array<{ spec: CarSpec; name: string; color?: string }>;
    aiSpeedScale: number;
    settings: GameSettings;
    onTelemetry: (t: RaceTelemetry) => void;
    onFinish: (summary: RaceFinishSummary) => void;
    onModelLoadState?: (state: ModelLoadState) => void;
  }) {
    this.container = options.container;
    this.trackSpec = options.trackSpec;
    this.carSpec = options.carSpec;
    this.settings = options.settings;
    this.onTelemetry = options.onTelemetry;
    this.onFinish = options.onFinish;
    this.onModelLoadState = options.onModelLoadState;

    this.isSoftwareGl = detectSoftwareGl();
    const highQuality = options.settings.graphicsQuality === 'High' && !this.isSoftwareGl;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    const dpr = this.isSoftwareGl
      ? 1
      : options.settings.graphicsQuality === 'Low'
      ? 1
      : Math.min(window.devicePixelRatio, 2);
    this.renderer.setPixelRatio(dpr);
    this.renderer.shadowMap.enabled = highQuality;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(this.container.clientWidth || window.innerWidth, this.container.clientHeight || window.innerHeight);

    this.container.innerHTML = '';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(options.trackSpec.skyColor);
    this.scene.fog = new THREE.FogExp2(options.trackSpec.fogColor, options.trackSpec.fogDensity);

    // Mandatory studio environment map for PBR reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.pmremTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.pmremTex;
    pmrem.dispose();

    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(62, width / Math.max(1, height), 0.25, 900);

    // 3-Point Warm/Cool Rig
    const hemi = new THREE.HemisphereLight(0x8ec5ff, 0x1b1525, 0.95);
    this.scene.add(hemi);

    this.keyLight = new THREE.DirectionalLight(0xffdfb0, 2.2);
    this.keyLight.position.set(35, 55, 25);
    this.keyLight.castShadow = highQuality;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.left = -42;
    this.keyLight.shadow.camera.right = 42;
    this.keyLight.shadow.camera.top = 42;
    this.keyLight.shadow.camera.bottom = -42;
    this.keyLight.shadow.camera.near = 10;
    this.keyLight.shadow.camera.far = 140;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    const rimLight = new THREE.DirectionalLight(options.trackSpec.secondaryLight, 1.1);
    rimLight.position.set(-40, 25, -45);
    this.scene.add(rimLight);

    // Track
    this.maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.track = buildTrack(options.trackSpec, this.maxAniso, options.settings.graphicsQuality !== 'Low');
    this.scene.add(this.track.group);

    // Player Car at grid slot 4
    // For GLB vehicles, NEVER substitute a block/procedural car — wait cleanly for the verified original GLB.
    const cachedPlayerRig = options.carSpec.modelUrl
      ? buildCachedGlbCarRig(options.carSpec)
      : null;

    this.playerRig = options.carSpec.modelUrl
      ? cachedPlayerRig ?? this.createEmptyAnchorRig()
      : buildProceduralCar(options.carSpec, options.carColor || options.carSpec.defaultColor);

    const startSample = this.track.samples[0];
    this.heading = Math.atan2(-startSample.tangent.x, -startSample.tangent.z);
    // Start slightly behind start line
    this.px = startSample.position.x - startSample.tangent.x * 11 + startSample.right.x * 2.8;
    this.pz = startSample.position.z - startSample.tangent.z * 11 + startSample.right.z * 2.8;
    this.playerRig.group.position.set(this.px, 0, this.pz);
    this.playerRig.group.rotation.y = this.heading;
    this.scene.add(this.playerRig.group);

    // Dynamic twin headlight beams (cheap PointLight ahead of player)
    this.playerHeadlight = new THREE.PointLight(0xe0f2fe, 14, 34, 1.6);
    this.playerHeadlight.position.set(0, 1.2, -5.2);
    this.playerRig.group.add(this.playerHeadlight);

    if (options.carSpec.modelUrl && !cachedPlayerRig) {
      this.awaitingGlb = true;
      this.fetchAndMountPlayerGlb();
    } else if (cachedPlayerRig) {
      this.onModelLoadState?.({
        status: 'loaded',
        progress: 100,
        carId: options.carSpec.id,
      });
    }

    const nearestStart = this.track.nearestSample(this.px, this.pz, 0);
    this.sampleIndex = nearestStart.index;
    this.lastU = 0.99;

    // AI Rivals staggered ahead on the starting grid
    const gridOffsets = [
      { back: 2, lane: -3.2, pace: 0.95 },
      { back: 5, lane: 3.0, pace: 0.9 },
      { back: 8, lane: -2.8, pace: 0.85 },
    ];
    options.rivalCars.slice(0, 3).forEach((rival, idx) => {
      const go = gridOffsets[idx] ?? gridOffsets[0];
      const rig = buildProceduralCar(rival.spec, rival.color);
      const startU = (1 - go.back / this.track.totalLength) % 1;
      const posVec = this.track.curve.getPointAt(startU).setY(0);
      const tanVec = this.track.curve.getTangentAt(startU).setY(0).normalize();
      const rightVec = new THREE.Vector3().crossVectors(tanVec, new THREE.Vector3(0, 1, 0)).normalize();
      posVec.addScaledVector(rightVec, go.lane);
      const yaw = Math.atan2(-tanVec.x, -tanVec.z);

      rig.group.position.copy(posVec);
      rig.group.rotation.y = yaw;
      this.scene.add(rig.group);

      const baseMps = (rival.spec.topSpeedMph * MPH_TO_MPS) * 0.78 * options.aiSpeedScale * go.pace;
      this.aiRacers.push({
        rig,
        u: startU,
        lap: 0, // crosses finish line immediately at race start
        laneOffset: go.lane,
        laneVel: 0,
        baseLaneOffset: go.lane,
        speedMps: 0,
        targetBaseMps: Math.max(36, Math.min(98, baseMps)),
        heading: yaw,
        totalProgress: startU - 1,
        position: posVec,
        name: rival.name,
      });
    });

    // Pooled particle system for tire smoke, wall sparks & nitro mist
    this.particlePositions = new Float32Array(this.particleCount * 3);
    this.particleColors = new Float32Array(this.particleCount * 3);
    for (let i = 0; i < this.particleCount; i++) {
      this.particles.push({
        active: false,
        age: 0,
        life: 0.6,
        px: 0,
        py: -100,
        pz: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        kind: 0,
      });
      this.particlePositions[i * 3 + 1] = -100;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(this.particlePositions, 3));
    pGeo.setAttribute('color', new THREE.BufferAttribute(this.particleColors, 3));
    const pMat = new THREE.PointsMaterial({
      size: 1.5,
      map: createParticleTexture(),
      vertexColors: true,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.particlePoints = new THREE.Points(pGeo, pMat);
    this.particlePoints.frustumCulled = false;
    this.scene.add(this.particlePoints);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Input listeners
    this.keyDownHandler = (e) => this.handleKey(e, true);
    this.keyUpHandler = (e) => this.handleKey(e, false);
    this.resizeHandler = () => this.handleResize();
    this.contextLostHandler = (e) => {
      e.preventDefault();
    };

    window.addEventListener('keydown', this.keyDownHandler);
    window.addEventListener('keyup', this.keyUpHandler);
    window.addEventListener('resize', this.resizeHandler);
    this.renderer.domElement.addEventListener('webglcontextlost', this.contextLostHandler);

    racingAudio.startRaceEngine();
    this.lastFrameTime = performance.now();
    this.updateCamera(1);
    this.emitTelemetry();
    this.scheduleNextTick();
  }

  private handleKey(e: KeyboardEvent, down: boolean): void {
    const code = e.code;
    if (
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'Space'
    ) {
      e.preventDefault();
    }
    if (code === 'KeyW' || code === 'ArrowUp') this.controls.throttle = down;
    if (code === 'KeyS' || code === 'ArrowDown') this.controls.brake = down;
    if (code === 'KeyA' || code === 'ArrowLeft') this.controls.left = down;
    if (code === 'KeyD' || code === 'ArrowRight') this.controls.right = down;
    if (code === 'Space') this.controls.drift = down;
    if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyN') this.controls.nitro = down;
  }

  private handleResize(): void {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private createEmptyAnchorRig(): ProceduralCarRig {
    return {
      group: new THREE.Group(),
      bodyPaintMat: null,
      wheelGroups: [],
      frontSteeringPivots: [],
      nitroFlames: [],
      brakeGlowMats: [],
      taillightMat: null,
      isGlb: true,
      dispose: () => {},
    };
  }

  private fetchAndMountPlayerGlb(): void {
    const spec = this.carSpec;
    if (!spec.modelUrl) return;
    this.awaitingGlb = true;
    this.onModelLoadState?.({
      status: 'loading',
      progress: 4,
      message: `Loading original ${spec.name} GLB...`,
      carId: spec.id,
    });

    loadGlbCarRig(spec, {
      maxAnisotropy: this.maxAniso,
      onProgress: (pct) => {
        if (this.disposed) return;
        this.onModelLoadState?.({
          status: 'loading',
          progress: pct,
          message: `Loading original ${spec.name} GLB...`,
          carId: spec.id,
        });
      },
    })
      .then((glbRig) => {
        if (this.disposed) {
          glbRig.dispose();
          return;
        }
        const oldRig = this.playerRig;
        glbRig.group.position.copy(oldRig.group.position);
        glbRig.group.rotation.copy(oldRig.group.rotation);
        oldRig.group.remove(this.playerHeadlight);
        glbRig.group.add(this.playerHeadlight);
        this.scene.remove(oldRig.group);
        this.scene.add(glbRig.group);
        oldRig.dispose();
        this.playerRig = glbRig;
        this.awaitingGlb = false;
        this.lastFrameTime = performance.now();
        this.onModelLoadState?.({
          status: 'loaded',
          progress: 100,
          carId: spec.id,
        });
      })
      .catch((err) => {
        if (this.disposed) return;
        console.error('[Beyond Limits Race] Failed to load original GLB model:', {
          carId: spec.id,
          url: spec.modelUrl,
          error: err,
        });
        this.awaitingGlb = true;
        this.onModelLoadState?.({
          status: 'error',
          progress: 0,
          message:
            err instanceof Error
              ? err.message
              : 'Failed to download the original GLB file.',
          carId: spec.id,
        });
      });
  }

  public retryPlayerModel(): void {
    this.fetchAndMountPlayerGlb();
  }

  public setPaused(p: boolean): void {
    this.paused = p;
    if (!p) {
      this.lastFrameTime = performance.now();
    } else {
      racingAudio.updateRaceEngine(1200, 0, false, false);
    }
  }

  public updateSettings(s: GameSettings): void {
    this.settings = s;
    racingAudio.configure(s.masterVolume, s.sfxEnabled);
  }

  private spawnParticle(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, kind: 0 | 1 | 2): void {
    const slot = this.particles[this.particleCursor];
    this.particleCursor = (this.particleCursor + 1) % this.particleCount;
    slot.active = true;
    slot.age = 0;
    slot.life = life;
    slot.px = x;
    slot.py = y;
    slot.pz = z;
    slot.vx = vx;
    slot.vy = vy;
    slot.vz = vz;
    slot.kind = kind;
  }

  private updateParticles(dt: number): void {
    for (let i = 0; i < this.particleCount; i++) {
      const p = this.particles[i];
      const idx = i * 3;
      if (!p.active) {
        this.particlePositions[idx + 1] = -100;
        continue;
      }
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        this.particlePositions[idx + 1] = -100;
        continue;
      }
      p.px += p.vx * dt;
      p.py += p.vy * dt;
      p.pz += p.vz * dt;
      if (p.kind === 1) {
        p.vy -= 14 * dt; // gravity on sparks
      } else {
        p.vy += 1.2 * dt; // rising tire smoke
      }
      const fade = 1 - p.age / p.life;
      this.particlePositions[idx] = p.px;
      this.particlePositions[idx + 1] = p.py;
      this.particlePositions[idx + 2] = p.pz;

      if (p.kind === 0) {
        // smoke (soft cool gray)
        this.particleColors[idx] = 0.52 * fade;
        this.particleColors[idx + 1] = 0.58 * fade;
        this.particleColors[idx + 2] = 0.68 * fade;
      } else if (p.kind === 1) {
        // spark (fiery orange-white)
        this.particleColors[idx] = 1.0 * fade;
        this.particleColors[idx + 1] = 0.62 * fade;
        this.particleColors[idx + 2] = 0.16 * fade;
      } else {
        // nitro trail (cyan-white)
        this.particleColors[idx] = 0.28 * fade;
        this.particleColors[idx + 1] = 0.78 * fade;
        this.particleColors[idx + 2] = 1.0 * fade;
      }
    }
    this.particlePoints.geometry.attributes.position.needsUpdate = true;
    this.particlePoints.geometry.attributes.color.needsUpdate = true;
  }

  private getDriftLabel(distM: number): string {
    if (distM >= 80) return 'LEGENDARY DRIFT';
    if (distM >= 45) return 'GREAT DRIFT';
    return 'GOOD DRIFT';
  }

  private stepPhysics(dt: number): void {
    const c = this.carSpec;
    this.collisionFlash = Math.max(0, this.collisionFlash - dt * 3.5);
    this.wallCooldown = Math.max(0, this.wallCooldown - dt);

    // Handle countdown
    if (this.countdownTimer > -0.8) {
      this.countdownTimer -= dt;
      const ceilSec = Math.ceil(this.countdownTimer);
      if (ceilSec < this.lastBeepInt && ceilSec >= 0) {
        this.lastBeepInt = ceilSec;
        if (ceilSec > 0 && ceilSec <= 3) racingAudio.playCountdownBeep(false);
        else if (ceilSec === 0) racingAudio.playCountdownBeep(true);
      }
      if (this.countdownTimer > 0) {
        // Idle revving sound during countdown
        const revRpm = this.controls.throttle ? 6400 + Math.sin(performance.now() * 0.03) * 800 : 1400;
        racingAudio.updateRaceEngine(revRpm, 0, false, false);
        return;
      }
    }

    if (!this.finished) {
      this.elapsedSec += dt;
    }

    // Forward & Right basis from heading
    const fx = -Math.sin(this.heading);
    const fz = -Math.cos(this.heading);
    const rx = Math.cos(this.heading);
    const rz = -Math.sin(this.heading);

    let forwardSpeed = this.vx * fx + this.vz * fz;
    let lateralSpeed = this.vx * rx + this.vz * rz;

    // Input values (disable player control slightly after finish so car cruises gracefully)
    const throttle = this.finished ? 0 : this.controls.throttle ? 1 : 0;
    const brake = this.finished ? 0.5 : this.controls.brake ? 1 : 0;
    const steerInput = this.finished ? 0 : (this.controls.left ? 1 : 0) - (this.controls.right ? 1 : 0);
    const wantDrift = !this.finished && this.controls.drift && Math.abs(forwardSpeed) > 14;
    const nitroActive = !this.finished && this.controls.nitro && this.nitro > 0.01 && forwardSpeed >= -1.0;

    // Nitro drain / recharge
    if (nitroActive) {
      this.nitro = Math.max(0, this.nitro - dt / (c.nitroCapacity * 1.15));
      this.nitroUsedSec += dt;
    } else if (this.isDrifting) {
      // Drifting rapidly charges boost gauge!
      this.nitro = Math.min(1, this.nitro + dt * 0.19);
    } else {
      // Gentle passive trickle
      this.nitro = Math.min(1, this.nitro + dt * 0.03);
    }

    // Acceleration / Braking / Reverse / Nitro surge
    const naturalTopMps = c.topSpeedMph * MPH_TO_MPS;
    const nitroTopMps = (c.topSpeedMph + c.nitroBonusMph * 1.45) * MPH_TO_MPS;
    const maxForwardMps = nitroActive ? nitroTopMps : naturalTopMps;
    const accelPower = nitroActive ? c.acceleration * 2.55 : c.acceleration;

    if (nitroActive) {
      // Pressing Nitro ALWAYS surges forward hard (even if Gas isn't held simultaneously)
      if (forwardSpeed < 0) {
        forwardSpeed = Math.min(0, forwardSpeed + c.braking * 1.4 * dt);
      }
      forwardSpeed += accelPower * dt;
      // Add an extra crisp surge when igniting from low/mid speed
      if (forwardSpeed < naturalTopMps * 0.85) {
        forwardSpeed += 9.5 * dt;
      }
    } else if (throttle > 0) {
      forwardSpeed += accelPower * dt;
    } else if (brake > 0) {
      if (forwardSpeed > 2) {
        forwardSpeed -= c.braking * dt;
      } else {
        forwardSpeed -= c.acceleration * 0.55 * dt; // reverse
      }
    } else {
      // Rolling drag only when neither Gas nor Nitro is pressed
      forwardSpeed *= Math.max(0, 1 - dt * 0.42);
    }

    if (wantDrift && throttle > 0 && !nitroActive) {
      forwardSpeed *= Math.max(0, 1 - dt * 0.18);
    }

    // Smoothly coast back down from nitro over-speed instead of hard-clamping abruptly
    if (!nitroActive && forwardSpeed > naturalTopMps) {
      forwardSpeed = Math.max(naturalTopMps, forwardSpeed - dt * 14);
    } else {
      forwardSpeed = Math.max(-24, Math.min(maxForwardMps, forwardSpeed));
    }

    // Steering with smooth response & speed scaling
    const speedFactor = Math.min(1, Math.abs(forwardSpeed) / 16);
    const reverseSign = forwardSpeed >= -1 ? 1 : -1;
    const targetSteer = steerInput * 0.52;
    this.steerAngle = THREE.MathUtils.damp(this.steerAngle, targetSteer, 12, dt);

    const driftTurnBoost = wantDrift ? 1.38 : 1.0;
    const highSpeedDamp = 1 - Math.min(0.32, Math.abs(forwardSpeed) / 145);
    this.heading += steerInput * c.handling * driftTurnBoost * highSpeedDamp * speedFactor * reverseSign * dt;

    // Recompute basis after yaw
    const nfx = -Math.sin(this.heading);
    const nfz = -Math.cos(this.heading);
    const nrx = Math.cos(this.heading);
    const nrz = -Math.sin(this.heading);

    // Lateral tire grip (drifting lets rear slide wide gracefully)
    const grip = wantDrift ? 1.65 * c.driftFactor : 7.8;
    lateralSpeed *= Math.max(0, 1 - Math.min(0.95, grip * dt));
    if (wantDrift && Math.abs(steerInput) > 0.1) {
      lateralSpeed += -steerInput * Math.abs(forwardSpeed) * 0.11 * dt;
    }

    this.vx = nfx * forwardSpeed + nrx * lateralSpeed;
    this.vz = nfz * forwardSpeed + nrz * lateralSpeed;

    // Advance position
    this.px += this.vx * dt;
    this.pz += this.vz * dt;

    // Drift detection & distance accumulation
    const speedMph = Math.hypot(this.vx, this.vz) / MPH_TO_MPS;
    const slipAngle = Math.abs(lateralSpeed) / Math.max(10, Math.abs(forwardSpeed));
    const currentlyDrifting = !this.finished && speedMph > 26 && (slipAngle > 0.14 || (wantDrift && Math.abs(steerInput) > 0.1));

    if (currentlyDrifting) {
      this.isDrifting = true;
      const deltaM = Math.hypot(this.vx, this.vz) * dt * 0.48;
      this.currentDriftM += deltaM;
      this.totalDriftM += deltaM;
      if (this.currentDriftM > this.bestSingleDriftM) {
        this.bestSingleDriftM = this.currentDriftM;
      }
      // Emit tire smoke behind rear wheels
      if (Math.random() < 0.72) {
        const rearX = this.px - nfx * 1.45;
        const rearZ = this.pz - nfz * 1.45;
        this.spawnParticle(
          rearX + nrx * 0.85,
          0.22,
          rearZ + nrz * 0.85,
          (Math.random() - 0.5) * 1.8,
          0.8 + Math.random() * 1.1,
          (Math.random() - 0.5) * 1.8,
          0.65,
          0
        );
        this.spawnParticle(
          rearX - nrx * 0.85,
          0.22,
          rearZ - nrz * 0.85,
          (Math.random() - 0.5) * 1.8,
          0.8 + Math.random() * 1.1,
          (Math.random() - 0.5) * 1.8,
          0.65,
          0
        );
      }
    } else if (this.isDrifting) {
      if (this.currentDriftM >= 6) {
        this.driftCalloutSeq++;
        this.lastDriftCallout = {
          label: this.getDriftLabel(this.currentDriftM),
          distanceM: Math.round(this.currentDriftM),
          seq: this.driftCalloutSeq,
        };
      }
      this.isDrifting = false;
      this.currentDriftM = 0;
    }

    // Track projection & guardrail barrier collision
    const near = this.track.nearestSample(this.px, this.pz, this.sampleIndex);
    this.sampleIndex = near.index;
    const maxLat = this.track.roadHalfWidth - 1.35;

    if (Math.abs(near.lateral) > maxLat) {
      const sign = Math.sign(near.lateral);
      const clampedLat = sign * maxLat;
      this.px = near.sample.position.x + near.sample.right.x * clampedLat;
      this.pz = near.sample.position.z + near.sample.right.z * clampedLat;

      // Remove outward velocity component so car slides along the barrier cleanly
      const outward = this.vx * near.sample.right.x * sign + this.vz * near.sample.right.z * sign;
      if (outward > 0) {
        this.vx -= near.sample.right.x * sign * outward * 1.35;
        this.vz -= near.sample.right.z * sign * outward * 1.35;
        this.vx *= 0.88;
        this.vz *= 0.88;

        if (this.wallCooldown <= 0 && outward > 4) {
          this.collisions++;
          this.collisionFlash = Math.min(1, outward / 28);
          this.wallCooldown = 0.28;
          const wallDmg = Math.min(14, Math.max(2, Math.round(outward * 0.42)));
          this.carLife = Math.max(0, this.carLife - wallDmg);
          racingAudio.playCollision(Math.min(1, outward / 30));
          for (let s = 0; s < 10; s++) {
            this.spawnParticle(
              this.px + near.sample.right.x * sign * 0.9,
              0.45,
              this.pz + near.sample.right.z * sign * 0.9,
              (Math.random() - 0.5) * 9,
              2 + Math.random() * 6,
              (Math.random() - 0.5) * 9,
              0.42,
              1
            );
          }
        }
      }
    }

    // Wrong-way check
    const dirDot = nfx * near.sample.tangent.x + nfz * near.sample.tangent.z;
    this.wrongWay = speedMph > 12 && dirDot < -0.35;

    // Lap & progress tracking (anti-cheat checkpoint progression)
    const u = near.sample.u;
    if (u > this.maxUInLap && u - this.lastU < 0.35) {
      this.maxUInLap = u;
    }
    if (this.lastU > 0.85 && u < 0.15) {
      if (this.maxUInLap > 0.72) {
        this.lap++;
        this.maxUInLap = u;
        if (this.lap > this.trackSpec.laps && !this.finished) {
          this.lap = this.trackSpec.laps;
          this.finished = true;
          this.triggerFinish();
        }
      } else if (this.playerTotalProgress < 0) {
        // Crossing line right after race launch
        this.lap = 1;
      }
    }
    this.lastU = u;
    this.playerTotalProgress = this.finished
      ? this.trackSpec.laps
      : (this.lap - 1) + (u > 0.85 && this.maxUInLap < 0.25 ? u - 1 : u);

    if (speedMph > this.topSpeedMph) this.topSpeedMph = speedMph;

    // Nitro exhaust trail particles & mesh flames
    this.playerRig.nitroFlames.forEach((f) => {
      f.visible = nitroActive;
      if (nitroActive) {
        f.scale.set(1, 0.8 + Math.random() * 0.55, 1 + Math.random() * 0.45);
      }
    });
    if (nitroActive && Math.random() < 0.85) {
      const exX = this.px - nfx * 2.3;
      const exZ = this.pz - nfz * 2.3;
      this.spawnParticle(
        exX + (Math.random() - 0.5) * 0.6,
        0.3,
        exZ + (Math.random() - 0.5) * 0.6,
        (Math.random() - 0.5) * 1.4,
        0.3,
        (Math.random() - 0.5) * 1.4,
        0.24,
        2
      );
    }

    // Update car visual transform & wheel rotation + brake lights
    this.playerRig.group.position.set(this.px, 0, this.pz);
    this.playerRig.group.rotation.y = this.heading;
    // Subtle chassis pitch/roll feel
    this.playerRig.group.rotation.z = THREE.MathUtils.damp(
      this.playerRig.group.rotation.z,
      -steerInput * Math.min(0.045, speedMph / 4000),
      8,
      dt
    );
    this.playerRig.group.rotation.x = THREE.MathUtils.damp(
      this.playerRig.group.rotation.x,
      nitroActive ? -0.025 : brake > 0 && forwardSpeed > 4 ? 0.025 : 0,
      8,
      dt
    );

    const spinDelta = (forwardSpeed / 0.35) * dt;
    this.playerRig.wheelGroups.forEach((wg) => {
      wg.rotation.x -= spinDelta;
    });
    this.playerRig.frontSteeringPivots.forEach((piv) => {
      piv.rotation.y = this.steerAngle;
    });
    if (this.playerRig.taillightMat) {
      this.playerRig.taillightMat.emissiveIntensity = brake > 0 ? 5.8 : 2.6;
    }
    this.playerRig.brakeGlowMats.forEach((m) => {
      m.emissiveIntensity = brake > 0 && forwardSpeed > 15 ? 2.8 : Math.max(0, m.emissiveIntensity - dt * 2.5);
    });

    // Update AI rivals
    const playerSpeedMps = Math.hypot(this.vx, this.vz);
    const maxAiLane = this.track.roadHalfWidth - 2.0;

    this.aiRacers.forEach((ai) => {
      const gap = this.playerTotalProgress - ai.totalProgress;
      // Gentle rubber-banding so races stay exciting & fair
      const rubberBand = THREE.MathUtils.clamp(1 + gap * 0.16, 0.82, 1.18);
      const targetSpd = ai.targetBaseMps * rubberBand;
      ai.speedMps = THREE.MathUtils.lerp(ai.speedMps, targetSpd, Math.min(1, dt * 1.4));

      // Recover lateral lane offset smoothly after being shoved sideways
      ai.laneOffset += ai.laneVel * dt;
      ai.laneVel *= Math.max(0, 1 - dt * 3.8);
      ai.laneOffset = THREE.MathUtils.damp(ai.laneOffset, ai.baseLaneOffset, 0.9, dt);
      ai.laneOffset = THREE.MathUtils.clamp(ai.laneOffset, -maxAiLane, maxAiLane);

      const du = (ai.speedMps * dt) / this.track.totalLength;
      const prevU = ai.u;
      ai.u = (ai.u + du) % 1;
      if (prevU > 0.85 && ai.u < 0.15) {
        ai.lap++;
      }
      ai.totalProgress = ai.lap + ai.u;

      const pos = this.track.curve.getPointAt(ai.u).setY(0);
      const tan = this.track.curve.getTangentAt(ai.u).setY(0).normalize();
      const rt = new THREE.Vector3().crossVectors(tan, new THREE.Vector3(0, 1, 0)).normalize();
      pos.addScaledVector(rt, ai.laneOffset + Math.sin(ai.u * Math.PI * 10) * 1.4);

      ai.position.copy(pos);
      ai.heading = Math.atan2(-tan.x, -tan.z);
      ai.rig.group.position.copy(pos);
      ai.rig.group.rotation.y = ai.heading;
      ai.rig.wheelGroups.forEach((wg) => {
        wg.rotation.x -= (ai.speedMps / 0.35) * dt;
      });

      // Speed-based car-to-car collision: the faster racer shoves the slower one sideways!
      const dx = this.px - pos.x;
      const dz = this.pz - pos.z;
      const distSq = dx * dx + dz * dz;
      const minDist = 3.25;
      if (distSq < minDist * minDist && distSq > 0.01) {
        const dist = Math.sqrt(distSq);
        const nx = dx / dist;
        const nz = dz / dist;
        const overlap = minDist - dist;
        const speedDiff = playerSpeedMps - ai.speedMps; // > 0 means player is faster
        const latSide = (this.px - pos.x) * rt.x + (this.pz - pos.z) * rt.z >= 0 ? 1 : -1;

        if (speedDiff >= 0) {
          // Player is faster -> shove the AI rival strongly to the side
          const shoveScale = 1 + Math.min(1.8, speedDiff / 16);
          ai.laneVel += -latSide * (11.5 * shoveScale);
          ai.speedMps *= 0.92;
          // Minor recoil on player
          this.px += nx * overlap * 0.25;
          this.pz += nz * overlap * 0.25;
          this.vx += nx * 1.6;
          this.vz += nz * 1.6;
        } else {
          // AI is faster -> shove the player car strongly to the side
          const shoveScale = 1 + Math.min(1.8, Math.abs(speedDiff) / 16);
          this.px += nx * overlap * 0.85;
          this.pz += nz * overlap * 0.85;
          this.vx += rt.x * latSide * (10.5 * shoveScale) + nx * 4.5;
          this.vz += rt.z * latSide * (10.5 * shoveScale) + nz * 4.5;
        }

        if (this.wallCooldown <= 0) {
          this.collisions++;
          const hitDmg = speedDiff >= 0 ? Math.min(6, Math.max(2, Math.round(speedDiff * 0.14))) : Math.min(15, Math.max(6, Math.round(Math.abs(speedDiff) * 0.38)));
          this.carLife = Math.max(0, this.carLife - hitDmg);
          this.collisionFlash = speedDiff >= 0 ? 0.32 : 0.72;
          this.wallCooldown = 0.35;
          racingAudio.playCollision(Math.min(1, 0.45 + Math.abs(speedDiff) / 40));

          for (let s = 0; s < 12; s++) {
            this.spawnParticle(
              (this.px + pos.x) * 0.5,
              0.55,
              (this.pz + pos.z) * 0.5,
              (Math.random() - 0.5) * 11,
              2.5 + Math.random() * 6,
              (Math.random() - 0.5) * 11,
              0.42,
              1
            );
          }
        }
      }
    });

    // AI-to-AI speed-based shove collisions
    for (let i = 0; i < this.aiRacers.length; i++) {
      for (let j = i + 1; j < this.aiRacers.length; j++) {
        const a = this.aiRacers[i];
        const b = this.aiRacers[j];
        const dSq = a.position.distanceToSquared(b.position);
        if (dSq < 9.6 && dSq > 0.01) {
          const pushDir = a.laneOffset >= b.laneOffset ? 1 : -1;
          if (a.speedMps >= b.speedMps) {
            b.laneVel += -pushDir * 7.5;
            b.speedMps *= 0.96;
          } else {
            a.laneVel += pushDir * 7.5;
            a.speedMps *= 0.96;
          }
        }
      }
    }

    // Follow key light shadow frustum tightly around player
    this.keyLight.position.set(this.px + 28, 48, this.pz + 20);
    this.keyLight.target.position.set(this.px, 0, this.pz);

    // Update audio engine
    const { rpm } = this.computeGearRpm(speedMph);
    racingAudio.updateRaceEngine(rpm, speedMph, this.isDrifting, nitroActive);
  }

  private computeGearRpm(speedMph: number): { gear: number; rpm: number } {
    const top = this.carSpec.topSpeedMph + this.carSpec.nitroBonusMph;
    if (speedMph < 1) return { gear: 1, rpm: 1200 };
    const ratio = Math.min(1, speedMph / top);
    const gears = 7;
    const gFloat = ratio * gears;
    const gear = Math.min(gears, Math.max(1, Math.floor(gFloat) + 1));
    const inGear = gFloat - Math.floor(gFloat);
    const rpm = Math.round(2800 + inGear * 6600 + (ratio > 0.96 ? 450 : 0));
    return { gear, rpm: Math.min(9900, rpm) };
  }

  private getCurrentPosition(): number {
    let rank = 1;
    for (const ai of this.aiRacers) {
      if (ai.totalProgress > this.playerTotalProgress) rank++;
    }
    return rank;
  }

  private triggerFinish(): void {
    const pos = this.getCurrentPosition();
    racingAudio.playFinishFanfare(pos === 1);
    this.onFinish({
      position: pos,
      totalRacers: this.aiRacers.length + 1,
      finishTimeSec: this.elapsedSec,
      bestDriftM: Math.round(this.bestSingleDriftM),
      totalDriftM: Math.round(this.totalDriftM),
      nitroUsedSec: this.nitroUsedSec,
      topSpeedMph: Math.round(this.topSpeedMph),
      collisions: this.collisions,
    });
  }

  private updateCamera(dt: number): void {
    const fx = -Math.sin(this.heading);
    const fz = -Math.cos(this.heading);
    const speedMph = Math.hypot(this.vx, this.vz) / MPH_TO_MPS;
    const nitroBoost = this.controls.nitro && this.nitro > 0.02;

    if (this.settings.cameraMode === 'Hood') {
      _camPos.set(this.px + fx * 0.4, 1.38, this.pz + fz * 0.4);
      _lookAtPos.set(this.px + fx * 22, 1.15, this.pz + fz * 22);
    } else if (this.settings.cameraMode === 'Far') {
      const dist = 10.6 + (nitroBoost ? 1.4 : 0);
      _camPos.set(this.px - fx * dist, 4.4, this.pz - fz * dist);
      _lookAtPos.set(this.px + fx * 10, 1.3, this.pz + fz * 10);
    } else {
      const dist = 7.8 + (nitroBoost ? 1.2 : 0);
      _camPos.set(this.px - fx * dist, 3.05, this.pz - fz * dist);
      _lookAtPos.set(this.px + fx * 9, 1.2, this.pz + fz * 9);
    }

    if (!this.cameraInitialized) {
      this.camera.position.copy(_camPos);
      _camTarget.copy(_lookAtPos);
      this.cameraInitialized = true;
    } else {
      const lambda = this.settings.cameraMode === 'Hood' ? 28 : 9.5;
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camPos.x, lambda, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camPos.y, lambda, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camPos.z, lambda, dt);
      _camTarget.x = THREE.MathUtils.damp(_camTarget.x, _lookAtPos.x, 14, dt);
      _camTarget.y = THREE.MathUtils.damp(_camTarget.y, _lookAtPos.y, 14, dt);
      _camTarget.z = THREE.MathUtils.damp(_camTarget.z, _lookAtPos.z, 14, dt);
    }

    const targetFov = 60 + Math.min(18, speedMph * 0.065) + (nitroBoost ? 13 : 0);
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 7, dt);
    this.camera.updateProjectionMatrix();
    this.camera.lookAt(_camTarget);
  }

  private emitTelemetry(): void {
    const speedMph = Math.hypot(this.vx, this.vz) / MPH_TO_MPS;
    const { gear, rpm } = this.computeGearRpm(speedMph);
    const pctRaw = Math.max(0, Math.min(1, this.playerTotalProgress / this.trackSpec.laps));

    let bestProgress = this.playerTotalProgress;
    for (const ai of this.aiRacers) {
      if (ai.totalProgress > bestProgress) bestProgress = ai.totalProgress;
    }
    const aiWorldDots = this.aiRacers.map((ai) => ({
      x: ai.position.x,
      z: ai.position.z,
      isLeader: ai.totalProgress >= bestProgress - 0.0001 && ai.totalProgress > this.playerTotalProgress,
    }));

    this.onTelemetry({
      speedMph,
      rpm,
      gear: this.controls.brake && speedMph < 10 ? -1 : gear,
      nitro: this.nitro,
      isNitroActive: !this.finished && this.controls.nitro && this.nitro > 0.01 && speedMph > 2,
      isDrifting: this.isDrifting,
      currentDriftM: Math.round(this.currentDriftM),
      lastDriftCallout: this.lastDriftCallout,
      progressPct: Math.round(pctRaw * 100),
      lap: Math.min(this.trackSpec.laps, Math.max(1, this.lap)),
      totalLaps: this.trackSpec.laps,
      position: this.getCurrentPosition(),
      totalRacers: this.aiRacers.length + 1,
      elapsedSec: this.elapsedSec,
      countdown: this.countdownTimer > 0 ? Math.ceil(this.countdownTimer) : this.countdownTimer > -0.7 ? 0 : -1,
      finished: this.finished,
      wrongWay: this.wrongWay,
      collisionFlash: this.collisionFlash,
      playerWorldX: this.px,
      playerWorldZ: this.pz,
      playerHeading: this.heading,
      playerU: this.lastU,
      carLife: Math.round(this.carLife),
      aiWorldDots,
    });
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
    const dt = Math.min(0.05, Math.max(0.004, (now - this.lastFrameTime) / 1000));
    this.lastFrameTime = now;

    if (!this.paused && !this.awaitingGlb) {
      this.stepPhysics(dt);
      this.updateParticles(dt);
      this.updateCamera(dt);
      this.telemetryAccum += dt;
      if (this.telemetryAccum >= 0.045) {
        this.telemetryAccum = 0;
        this.emitTelemetry();
      }
    }

    this.renderer.render(this.scene, this.camera);
    this.scheduleNextTick();
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('keydown', this.keyDownHandler);
    window.removeEventListener('keyup', this.keyUpHandler);
    window.removeEventListener('resize', this.resizeHandler);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.contextLostHandler);
    racingAudio.stopRaceEngine();
    this.playerRig.dispose();
    this.aiRacers.forEach((a) => a.rig.dispose());
    this.track.dispose();
    this.particlePoints.geometry.dispose();
    (this.particlePoints.material as THREE.Material).dispose();
    this.pmremTex?.dispose();
    this.renderer.dispose();
  }
}
