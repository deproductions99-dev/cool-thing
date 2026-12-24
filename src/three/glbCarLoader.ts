import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { CarSpec } from '../types/game';
import { ProceduralCarRig } from './proceduralCar';
import { createContactShadowTexture, detectSoftwareGl } from './proceduralTextures';

THREE.Cache.enabled = true;

interface CachedGlbTemplate {
  scene: THREE.Group;
  width: number;
  length: number;
  height: number;
  rearZ: number;
  meshCount: number;
  materialCount: number;
}

const GLB_MAGIC_GLTF = 0x46546c67; // ASCII "glTF" (little-endian)
const GLB_HEADER_BYTES = 12;

const templateCache = new Map<string, CachedGlbTemplate>();
const inflightLoads = new Map<string, Promise<CachedGlbTemplate>>();
const progressListeners = new Map<string, Set<(pct: number) => void>>();

let sharedLoader: GLTFLoader | null = null;
let sharedDraco: DRACOLoader | null = null;
let cachedShadowTex: THREE.CanvasTexture | null = null;

function isMobileDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
}

function getContactShadowTex(): THREE.CanvasTexture {
  if (!cachedShadowTex) {
    cachedShadowTex = createContactShadowTexture();
  }
  return cachedShadowTex;
}

function getGltfLoader(): GLTFLoader {
  if (sharedLoader) return sharedLoader;
  const loader = new GLTFLoader();
  try {
    const draco = new DRACOLoader();
    draco.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.6/');
    draco.preload();
    loader.setDRACOLoader(draco);
    sharedDraco = draco;
  } catch (err) {
    console.warn('[Beyond Limits GLB] DRACOLoader setup skipped:', err);
  }
  sharedLoader = loader;
  return loader;
}

function broadcastProgress(url: string, pct: number): void {
  const listeners = progressListeners.get(url);
  if (!listeners) return;
  const clamped = Math.max(0, Math.min(100, Math.round(pct)));
  listeners.forEach((cb) => cb(clamped));
}

function validateGlbBinary(buffer: ArrayBuffer, url: string): void {
  if (buffer.byteLength < GLB_HEADER_BYTES) {
    throw new Error(
      `Invalid GLB response from ${url}: only ${buffer.byteLength} bytes received (expected binary glTF 2.0 header).`
    );
  }

  const view = new DataView(buffer);
  const magic = view.getUint32(0, true);
  const version = view.getUint32(4, true);
  const declaredLength = view.getUint32(8, true);

  if (magic !== GLB_MAGIC_GLTF) {
    const asciiPreview = new TextDecoder().decode(new Uint8Array(buffer, 0, Math.min(64, buffer.byteLength)));
    throw new Error(
      `Response is not a valid binary GLB file (magic=0x${magic.toString(16)}, preview="${asciiPreview.trim()}").`
    );
  }
  if (version !== 2) {
    throw new Error(`Unsupported GLB binary version ${version} (expected glTF 2.0).`);
  }
  if (declaredLength > buffer.byteLength) {
    throw new Error(
      `GLB download is truncated (${buffer.byteLength} of ${declaredLength} bytes received).`
    );
  }
}

function prepareOriginalScene(
  rawScene: THREE.Group,
  targetLength: number,
  rotationOffsetY: number,
  maxAnisotropy: number
): CachedGlbTemplate {
  const isMobile = isMobileDevice();
  const isSoftGl = detectSoftwareGl();
  const targetAniso = Math.min(isMobile || isSoftGl ? 2 : 8, Math.max(1, maxAnisotropy));

  const wrapper = new THREE.Group();
  rawScene.updateMatrixWorld(true);

  const initialBox = new THREE.Box3().setFromObject(rawScene);
  const initialSize = initialBox.getSize(new THREE.Vector3());

  // Preserve original proportions: only orient along the Z axis (if wider on X) and apply uniform scaling
  if (initialSize.x > initialSize.z * 1.12) {
    rawScene.rotation.y += Math.PI / 2;
  }
  if (rotationOffsetY !== 0) {
    rawScene.rotation.y += rotationOffsetY;
  }
  rawScene.updateMatrixWorld(true);

  const rotatedBox = new THREE.Box3().setFromObject(rawScene);
  const rotatedSize = rotatedBox.getSize(new THREE.Vector3());
  const longestSpan = Math.max(rotatedSize.x, rotatedSize.z, 0.001);
  const scaleFactor = targetLength / longestSpan;
  rawScene.scale.multiplyScalar(scaleFactor);
  rawScene.updateMatrixWorld(true);

  const scaledBox = new THREE.Box3().setFromObject(rawScene);
  const center = scaledBox.getCenter(new THREE.Vector3());

  // Center horizontally and seat the lowest original tire/chassis vertex flush on y = 0
  rawScene.position.x -= center.x;
  rawScene.position.z -= center.z;
  rawScene.position.y -= scaledBox.min.y;
  wrapper.add(rawScene);
  wrapper.updateMatrixWorld(true);

  const finalBox = new THREE.Box3().setFromObject(wrapper);
  const finalSize = finalBox.getSize(new THREE.Vector3());

  // Verify original meshes & materials exist and preserve them faithfully (never replace colors/materials)
  let meshCount = 0;
  const uniqueMaterials = new Set<THREE.Material>();
  const allowShadows = !isMobile && !isSoftGl;

  wrapper.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      meshCount++;
      const mesh = obj as THREE.Mesh;
      mesh.frustumCulled = true;
      mesh.receiveShadow = allowShadows;
      mesh.castShadow = allowShadows;

      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mats.forEach((m) => {
        if (!m) return;
        uniqueMaterials.add(m);
        const std = m as THREE.MeshStandardMaterial;
        const textures = [
          std.map,
          std.normalMap,
          std.roughnessMap,
          std.metalnessMap,
          std.emissiveMap,
          std.aoMap,
        ];
        textures.forEach((tex) => {
          if (tex) tex.anisotropy = targetAniso;
        });
      });
    }
  });

  if (meshCount === 0) {
    throw new Error('GLB parsed successfully, but the scene contains zero 3D vehicle meshes.');
  }

  return {
    scene: wrapper,
    width: Math.max(1.5, finalSize.x),
    length: Math.max(3.5, finalSize.z),
    height: Math.max(0.8, finalSize.y),
    rearZ: finalBox.max.z,
    meshCount,
    materialCount: uniqueMaterials.size,
  };
}

function getBasePath(url: string): string {
  const idx = url.lastIndexOf('/');
  return idx >= 0 ? url.slice(0, idx + 1) : '';
}

async function fetchExactGlb(url: string, timeoutMs = 45000): Promise<ArrayBuffer> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  console.info('[Beyond Limits GLB] Fetching original GLB:', url);

  try {
    const res = await fetch(url, {
      method: 'GET',
      mode: 'cors',
      credentials: 'omit',
      cache: 'default',
      signal: controller.signal,
    });

    if (!res.ok) {
      const statusMsg =
        res.status === 404
          ? `HTTP 404 Not Found — "${url}" could not be accessed. Verify the repository is public and the branch/path/filename match exactly.`
          : `HTTP ${res.status} ${res.statusText || ''} while fetching "${url}".`;
      throw new Error(statusMsg.trim());
    }

    const totalHeader = res.headers.get('content-length');
    const totalBytes = totalHeader ? parseInt(totalHeader, 10) : 0;
    const contentType = res.headers.get('content-type') || 'unknown';
    console.info('[Beyond Limits GLB] HTTP OK:', {
      url,
      status: res.status,
      contentType,
      contentLength: totalBytes || 'unknown',
    });

    if (!res.body) {
      const buf = await res.arrayBuffer();
      validateGlbBinary(buf, url);
      broadcastProgress(url, 88);
      return buf;
    }

    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let received = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        received += value.byteLength;
        if (totalBytes > 0) {
          broadcastProgress(url, 5 + (received / totalBytes) * 80);
        } else {
          const pseudo = 5 + Math.min(78, Math.log10(1 + received / 65536) * 44);
          broadcastProgress(url, pseudo);
        }
      }
    }

    const merged = new Uint8Array(received);
    let offset = 0;
    for (const c of chunks) {
      merged.set(c, offset);
      offset += c.byteLength;
    }

    validateGlbBinary(merged.buffer, url);
    broadcastProgress(url, 88);
    return merged.buffer;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error(`GLB download timed out after ${Math.round(timeoutMs / 1000)}s: ${url}`);
    }
    throw err instanceof Error ? err : new Error(String(err));
  } finally {
    window.clearTimeout(timer);
  }
}

function loadOrGetTemplate(
  spec: CarSpec,
  maxAnisotropy: number,
  onProgress?: (pct: number) => void
): Promise<CachedGlbTemplate> {
  const url = spec.modelUrl;
  if (!url) {
    return Promise.reject(new Error(`Vehicle "${spec.name}" does not have a modelUrl configured.`));
  }

  const cached = templateCache.get(url);
  if (cached) {
    onProgress?.(100);
    return Promise.resolve(cached);
  }

  if (onProgress) {
    let set = progressListeners.get(url);
    if (!set) {
      set = new Set();
      progressListeners.set(url, set);
    }
    set.add(onProgress);
  }

  const existing = inflightLoads.get(url);
  if (existing) {
    return existing.finally(() => {
      if (onProgress) progressListeners.get(url)?.delete(onProgress);
    });
  }

  const promise = (async (): Promise<CachedGlbTemplate> => {
    broadcastProgress(url, 4);
    const buffer = await fetchExactGlb(url);
    const loader = getGltfLoader();

    const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) => {
      loader.parse(
        buffer,
        getBasePath(url),
        (parsed) => resolve(parsed),
        (parseErr) => {
          reject(
            new Error(
              parseErr instanceof Error
                ? `GLTFLoader failed to parse "${url}": ${parseErr.message}`
                : `GLTFLoader failed to parse "${url}": ${String(parseErr)}`
            )
          );
        }
      );
    });

    broadcastProgress(url, 95);
    const prepared = prepareOriginalScene(
      gltf.scene,
      spec.modelTargetLength ?? 4.82,
      spec.modelRotationY ?? 0,
      maxAnisotropy
    );

    console.info('[Beyond Limits GLB] Verified original model:', {
      url,
      meshCount: prepared.meshCount,
      materialCount: prepared.materialCount,
      dimensionsM: {
        width: Number(prepared.width.toFixed(2)),
        height: Number(prepared.height.toFixed(2)),
        length: Number(prepared.length.toFixed(2)),
      },
    });

    templateCache.set(url, prepared);
    broadcastProgress(url, 100);
    return prepared;
  })().catch((err) => {
    console.error('[Beyond Limits GLB] Load error:', { url, error: err });
    throw err;
  });

  inflightLoads.set(url, promise);
  return promise.finally(() => {
    inflightLoads.delete(url);
    if (onProgress) {
      progressListeners.get(url)?.delete(onProgress);
    }
  });
}

function instantiateGlbRig(template: CachedGlbTemplate): ProceduralCarRig {
  const group = new THREE.Group();
  const instanceExtras: Array<{ dispose: () => void }> = [];
  const trackExtra = <T extends { dispose: () => void }>(item: T): T => {
    instanceExtras.push(item);
    return item;
  };

  // Clone hierarchy while preserving 100% original geometry, textures, and PBR materials untouched
  const carModel = template.scene.clone(true);
  group.add(carModel);

  const wheelGroups: THREE.Group[] = [];
  const seenWheelNodes = new Set<THREE.Object3D>();
  carModel.traverse((obj) => {
    const nodeName = (obj.name || '').toLowerCase();
    if (
      obj !== carModel &&
      !seenWheelNodes.has(obj) &&
      /(^|[^a-z])(wheel|tyre|tire)([^a-z]|$)/i.test(nodeName) &&
      !/arch|well|caliper|hub|steering|steer|cover|blur|brake|disc/i.test(nodeName)
    ) {
      const box = new THREE.Box3().setFromObject(obj);
      const sz = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      if (Math.abs(center.x) > 0.45 && sz.y < 1.1 && sz.z < 1.1 && sz.y > 0.25) {
        let parentHasWheel = false;
        let p = obj.parent;
        while (p && p !== carModel) {
          if (seenWheelNodes.has(p)) {
            parentHasWheel = true;
            break;
          }
          p = p.parent;
        }
        if (!parentHasWheel && obj instanceof THREE.Group) {
          // Verify node geometry is centered near its own local origin so rotation doesn't orbit off-axis
          const localBox = new THREE.Box3();
          obj.traverse((child) => {
            if ((child as THREE.Mesh).isMesh && (child as THREE.Mesh).geometry) {
              const g = (child as THREE.Mesh).geometry;
              if (!g.boundingBox) g.computeBoundingBox();
              if (g.boundingBox) localBox.union(g.boundingBox);
            }
          });
          if (!localBox.isEmpty()) {
            const lc = localBox.getCenter(new THREE.Vector3());
            const ls = localBox.getSize(new THREE.Vector3());
            const maxDim = Math.max(ls.x, ls.y, ls.z, 0.001);
            if (lc.length() < maxDim * 0.25) {
              seenWheelNodes.add(obj);
              wheelGroups.push(obj);
            }
          }
        }
      }
    }
  });

  // Grounded soft contact shadow plane sized to the real GLB footprint
  const shadowGeo = trackExtra(
    new THREE.PlaneGeometry(template.width + 1.35, template.length + 1.0)
  );
  const shadowMat = trackExtra(
    new THREE.MeshBasicMaterial({
      map: getContactShadowTex(),
      transparent: true,
      depthWrite: false,
      opacity: 0.65,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );
  const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.02;
  group.add(shadowPlane);

  // Twin cyan nitro exhaust flame cones positioned behind the original rear bumper (hidden unless Nitro is active)
  const flameGeo = trackExtra(new THREE.ConeGeometry(0.1, 1.0, 10));
  flameGeo.rotateX(Math.PI / 2);
  flameGeo.translate(0, 0, 0.5);

  const flameMat = trackExtra(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );

  const nitroFlames: THREE.Mesh[] = [];
  [-0.2, 0.2].forEach((ex) => {
    const flame = new THREE.Mesh(flameGeo, flameMat);
    flame.position.set(ex, 0.28, Math.max(2.15, template.rearZ - 0.04));
    flame.visible = false;
    group.add(flame);
    nitroFlames.push(flame);
  });

  return {
    group,
    bodyPaintMat: null,
    wheelGroups,
    frontSteeringPivots: [],
    nitroFlames,
    brakeGlowMats: [],
    taillightMat: null,
    isGlb: true,
    // Do not overwrite original GLB materials with basic colors
    applyPaintColor: undefined,
    resetPaint: undefined,
    dispose: () => {
      instanceExtras.forEach((d) => d.dispose());
    },
  };
}

export function isGlbModelCached(url?: string): boolean {
  return Boolean(url && templateCache.has(url));
}

export function buildCachedGlbCarRig(spec: CarSpec): ProceduralCarRig | null {
  if (!spec.modelUrl) return null;
  const cached = templateCache.get(spec.modelUrl);
  if (!cached) return null;
  return instantiateGlbRig(cached);
}

export async function loadGlbCarRig(
  spec: CarSpec,
  options: {
    maxAnisotropy?: number;
    onProgress?: (pct: number) => void;
  } = {}
): Promise<ProceduralCarRig> {
  const template = await loadOrGetTemplate(
    spec,
    options.maxAnisotropy ?? 4,
    options.onProgress
  );
  return instantiateGlbRig(template);
}

export function disposeSharedGlbResources(): void {
  sharedDraco?.dispose();
  sharedDraco = null;
  sharedLoader = null;
}
