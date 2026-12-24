import * as THREE from 'three';
import { TrackSpec } from '../types/game';
import {
  createBuildingFacadeTexture,
  createCheckeredTexture,
  createWetAsphaltTexture,
} from './proceduralTextures';

export interface TrackSample {
  u: number;
  position: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
}

export interface BuiltTrack {
  group: THREE.Group;
  curve: THREE.CatmullRomCurve3;
  samples: TrackSample[];
  totalLength: number;
  roadHalfWidth: number;
  nearestSample: (
    x: number,
    z: number,
    hintIndex?: number
  ) => { index: number; sample: TrackSample; lateral: number; distSq: number };
  dispose: () => void;
}

const _up = new THREE.Vector3(0, 1, 0);

export function buildTrack(spec: TrackSpec, maxAnisotropy: number, highDetail: boolean): BuiltTrack {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const controlVecs = spec.controlPoints.map(([x, y, z]) => new THREE.Vector3(x, y, z));
  const curve = new THREE.CatmullRomCurve3(controlVecs, true, 'catmullrom', 0.5);
  const totalLength = curve.getLength();
  const sampleCount = 520;
  const roadHalfWidth = spec.roadWidth / 2;

  const samples: TrackSample[] = [];
  for (let i = 0; i < sampleCount; i++) {
    const u = i / sampleCount;
    const position = curve.getPointAt(u);
    position.y = 0;
    const tangent = curve.getTangentAt(u).setY(0).normalize();
    const right = new THREE.Vector3().crossVectors(tangent, _up).normalize();
    samples.push({ u, position, tangent, right });
  }

  // 1. Vast dark night ground plane extending into horizon fog (no floating island)
  const groundGeo = track(new THREE.PlaneGeometry(2400, 2400));
  groundGeo.rotateX(-Math.PI / 2);
  const groundMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x070a11,
      roughness: 0.92,
      metalness: 0.1,
    })
  );
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.position.y = -0.08;
  ground.receiveShadow = true;
  group.add(ground);

  // 2. Road ribbon geometry (closed loop)
  const { map: asphaltMap, roughnessMap: asphaltRough } = createWetAsphaltTexture(maxAnisotropy);
  track(asphaltMap);
  track(asphaltRough);

  const roadPositions: number[] = [];
  const roadNormals: number[] = [];
  const roadUvs: number[] = [];
  const roadIndices: number[] = [];

  let vAccum = 0;
  for (let i = 0; i <= sampleCount; i++) {
    const s = samples[i % sampleCount];
    if (i > 0) {
      const prev = samples[(i - 1) % sampleCount];
      vAccum += s.position.distanceTo(prev.position) / 14;
    }

    const leftX = s.position.x - s.right.x * roadHalfWidth;
    const leftZ = s.position.z - s.right.z * roadHalfWidth;
    const rightX = s.position.x + s.right.x * roadHalfWidth;
    const rightZ = s.position.z + s.right.z * roadHalfWidth;

    roadPositions.push(leftX, 0, leftZ, rightX, 0, rightZ);
    roadNormals.push(0, 1, 0, 0, 1, 0);
    roadUvs.push(0, vAccum, 1, vAccum);

    if (i < sampleCount) {
      const base = i * 2;
      roadIndices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    }
  }

  const roadGeo = track(new THREE.BufferGeometry());
  roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(roadPositions, 3));
  roadGeo.setAttribute('normal', new THREE.Float32BufferAttribute(roadNormals, 3));
  roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(roadUvs, 2));
  roadGeo.setIndex(roadIndices);

  const roadMat = track(
    new THREE.MeshStandardMaterial({
      map: asphaltMap,
      roughnessMap: asphaltRough,
      roughness: 0.48,
      metalness: 0.32,
      envMapIntensity: 1.35,
    })
  );
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.receiveShadow = true;
  group.add(roadMesh);

  // 3. Instanced Kerbs & Guardrail Barriers along both edges
  const kerbCount = sampleCount * 2;
  const kerbGeo = track(new THREE.BoxGeometry(0.95, 0.24, 2.75));
  const kerbMat = track(new THREE.MeshStandardMaterial({ roughness: 0.65, metalness: 0.1 }));
  const kerbs = new THREE.InstancedMesh(kerbGeo, kerbMat, kerbCount);

  const railGeo = track(new THREE.BoxGeometry(0.45, 0.95, 3.1));
  const railMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.42,
      metalness: 0.72,
    })
  );
  const rails = new THREE.InstancedMesh(railGeo, railMat, kerbCount);

  const stripGeo = track(new THREE.BoxGeometry(0.18, 0.16, 2.7));
  const stripMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: spec.accentLight,
      emissiveIntensity: 1.6,
      roughness: 0.3,
    })
  );
  const accentStrips = new THREE.InstancedMesh(stripGeo, stripMat, Math.floor(sampleCount / 2) * 2);

  const dummy = new THREE.Object3D();
  const colorRed = new THREE.Color('#dc2626');
  const colorWhite = new THREE.Color('#e2e8f0');
  let kIdx = 0;
  let sIdx = 0;

  for (let i = 0; i < sampleCount; i++) {
    const s = samples[i];
    const yaw = Math.atan2(-s.tangent.x, -s.tangent.z);

    [-1, 1].forEach((side) => {
      const kDist = roadHalfWidth + 0.35;
      dummy.position.set(s.position.x + s.right.x * kDist * side, 0.08, s.position.z + s.right.z * kDist * side);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      kerbs.setMatrixAt(kIdx, dummy.matrix);
      kerbs.setColorAt(kIdx, i % 2 === 0 ? colorRed : colorWhite);

      const rDist = roadHalfWidth + 1.05;
      dummy.position.set(s.position.x + s.right.x * rDist * side, 0.46, s.position.z + s.right.z * rDist * side);
      dummy.updateMatrix();
      rails.setMatrixAt(kIdx, dummy.matrix);
      kIdx++;

      if (i % 2 === 0 && sIdx < accentStrips.count) {
        dummy.position.set(
          s.position.x + s.right.x * (rDist - 0.28) * side,
          0.74,
          s.position.z + s.right.z * (rDist - 0.28) * side
        );
        dummy.updateMatrix();
        accentStrips.setMatrixAt(sIdx, dummy.matrix);
        sIdx++;
      }
    });
  }
  kerbs.instanceMatrix.needsUpdate = true;
  if (kerbs.instanceColor) kerbs.instanceColor.needsUpdate = true;
  kerbs.computeBoundingSphere();
  rails.instanceMatrix.needsUpdate = true;
  rails.computeBoundingSphere();
  accentStrips.instanceMatrix.needsUpdate = true;
  accentStrips.computeBoundingSphere();
  group.add(kerbs, rails, accentStrips);

  // 4. Start / Finish Line Decal & Gantry Arch + Checkpoint Arches
  const startSample = samples[0];
  const startYaw = Math.atan2(-startSample.tangent.x, -startSample.tangent.z);
  const checkTex = createCheckeredTexture(maxAnisotropy);
  track(checkTex);

  const finishLineGeo = track(new THREE.PlaneGeometry(spec.roadWidth - 0.6, 3.8));
  finishLineGeo.rotateX(-Math.PI / 2);
  const finishLineMat = track(
    new THREE.MeshBasicMaterial({
      map: checkTex,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    })
  );
  const finishLine = new THREE.Mesh(finishLineGeo, finishLineMat);
  finishLine.position.set(startSample.position.x, 0.03, startSample.position.z);
  finishLine.rotation.y = startYaw;
  group.add(finishLine);

  const gantryMat = track(
    new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.78, roughness: 0.32 })
  );
  const gantryGlowMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: spec.accentLight,
      emissiveIntensity: 2.8,
    })
  );
  const secondaryGlowMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: spec.secondaryLight,
      emissiveIntensity: 2.4,
    })
  );

  const addArch = (sample: TrackSample, isStart: boolean) => {
    const arch = new THREE.Group();
    const yaw = Math.atan2(-sample.tangent.x, -sample.tangent.z);
    arch.position.set(sample.position.x, 0, sample.position.z);
    arch.rotation.y = yaw;

    const pillarGeo = track(new THREE.BoxGeometry(1.1, 10.5, 1.4));
    const spanGeo = track(new THREE.BoxGeometry(spec.roadWidth + 4.4, isStart ? 2.2 : 1.1, 1.8));
    const stripGeoA = track(new THREE.BoxGeometry(spec.roadWidth + 2.8, 0.28, 1.92));

    const pL = new THREE.Mesh(pillarGeo, gantryMat);
    pL.position.set(-roadHalfWidth - 1.7, 5.25, 0);
    const pR = pL.clone();
    pR.position.x = roadHalfWidth + 1.7;

    const span = new THREE.Mesh(spanGeo, gantryMat);
    span.position.set(0, 9.8, 0);

    const glow = new THREE.Mesh(stripGeoA, isStart ? gantryGlowMat : secondaryGlowMat);
    glow.position.set(0, isStart ? 9.0 : 9.4, 0);

    arch.add(pL, pR, span, glow);
    group.add(arch);
  };

  addArch(startSample, true);
  addArch(samples[Math.floor(sampleCount * 0.33)], false);
  addArch(samples[Math.floor(sampleCount * 0.66)], false);

  // 5. Overhead Streetlights (instanced poles + emissive luminaires)
  const poleStep = highDetail ? 14 : 20;
  const poleEntries: Array<{ x: number; z: number; yaw: number; side: number }> = [];
  for (let i = 6; i < sampleCount - 6; i += poleStep) {
    const s = samples[i];
    const yaw = Math.atan2(-s.tangent.x, -s.tangent.z);
    const side = (Math.floor(i / poleStep) % 2 === 0) ? -1 : 1;
    poleEntries.push({
      x: s.position.x + s.right.x * (roadHalfWidth + 2.2) * side,
      z: s.position.z + s.right.z * (roadHalfWidth + 2.2) * side,
      yaw,
      side,
    });
  }

  const poleGeo = track(new THREE.CylinderGeometry(0.14, 0.22, 10.5, 8));
  const armGeo = track(new THREE.BoxGeometry(3.6, 0.16, 0.2));
  const bulbGeo = track(new THREE.BoxGeometry(1.6, 0.14, 0.32));
  const poleMat = track(new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.75, roughness: 0.4 }));
  const bulbMat = track(
    new THREE.MeshBasicMaterial({ color: 0xe0f2fe })
  );

  const poles = new THREE.InstancedMesh(poleGeo, poleMat, poleEntries.length);
  const arms = new THREE.InstancedMesh(armGeo, poleMat, poleEntries.length);
  const bulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, poleEntries.length);

  poleEntries.forEach((p, idx) => {
    dummy.position.set(p.x, 5.25, p.z);
    dummy.rotation.set(0, p.yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    poles.setMatrixAt(idx, dummy.matrix);

    const armOffsetX = -p.side * 1.6;
    const rx = Math.cos(p.yaw) * armOffsetX;
    const rz = -Math.sin(p.yaw) * armOffsetX;
    dummy.position.set(p.x + rx, 10.4, p.z + rz);
    dummy.updateMatrix();
    arms.setMatrixAt(idx, dummy.matrix);

    const bulbOffsetX = -p.side * 2.4;
    const bx = Math.cos(p.yaw) * bulbOffsetX;
    const bz = -Math.sin(p.yaw) * bulbOffsetX;
    dummy.position.set(p.x + bx, 10.28, p.z + bz);
    dummy.updateMatrix();
    bulbs.setMatrixAt(idx, dummy.matrix);
  });

  poles.instanceMatrix.needsUpdate = true;
  arms.instanceMatrix.needsUpdate = true;
  bulbs.instanceMatrix.needsUpdate = true;
  poles.computeBoundingSphere();
  arms.computeBoundingSphere();
  bulbs.computeBoundingSphere();
  group.add(poles, arms, bulbs);

  // 6. City Skyscrapers & Racing Arena Scenery (strictly clear of the road)
  const facadeTex = createBuildingFacadeTexture(maxAnisotropy, spec.accentLight);
  track(facadeTex);
  const bldgMat = track(
    new THREE.MeshStandardMaterial({
      map: facadeTex,
      emissiveMap: facadeTex,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.72,
      roughness: 0.55,
      metalness: 0.45,
    })
  );
  const bldgGeo = track(new THREE.BoxGeometry(1, 1, 1));
  const bldgPlacements: Array<{ x: number; z: number; sx: number; sy: number; sz: number; yaw: number }> = [];

  // Deterministic pseudo-random so tracks look consistent
  let seed = spec.id.split('').reduce((acc, ch) => acc + ch.charCodeAt(0) * 13, 42);
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  for (let i = 0; i < sampleCount; i += 10) {
    const s = samples[i];
    [-1, 1].forEach((side) => {
      const dist = roadHalfWidth + 18 + rand() * 44;
      const bx = s.position.x + s.right.x * dist * side;
      const bz = s.position.z + s.right.z * dist * side;

      // Verify building isn't overlapping any other part of the loop
      let clear = true;
      for (let j = 0; j < sampleCount; j += 8) {
        const sp = samples[j].position;
        const dx = bx - sp.x;
        const dz = bz - sp.z;
        if (dx * dx + dz * dz < (roadHalfWidth + 14) * (roadHalfWidth + 14)) {
          clear = false;
          break;
        }
      }
      if (!clear) return;

      const sx = 12 + rand() * 18;
      const sy = 22 + rand() * 72;
      const sz = 12 + rand() * 18;
      const yaw = Math.atan2(-s.tangent.x, -s.tangent.z);
      bldgPlacements.push({ x: bx, z: bz, sx, sy, sz, yaw });
    });
  }

  // Add distant skyline towers ring
  for (let i = 0; i < 42; i++) {
    const angle = (i / 42) * Math.PI * 2;
    const rad = 390 + rand() * 140;
    const bx = 95 + Math.cos(angle) * rad;
    const bz = -60 + Math.sin(angle) * rad;
    bldgPlacements.push({
      x: bx,
      z: bz,
      sx: 24 + rand() * 32,
      sy: 55 + rand() * 115,
      sz: 24 + rand() * 32,
      yaw: rand() * Math.PI,
    });
  }

  const buildings = new THREE.InstancedMesh(bldgGeo, bldgMat, bldgPlacements.length);
  bldgPlacements.forEach((b, idx) => {
    dummy.position.set(b.x, b.sy / 2 - 0.1, b.z);
    dummy.rotation.set(0, b.yaw, 0);
    dummy.scale.set(b.sx, b.sy, b.sz);
    dummy.updateMatrix();
    buildings.setMatrixAt(idx, dummy.matrix);
  });
  buildings.instanceMatrix.needsUpdate = true;
  buildings.computeBoundingSphere();
  group.add(buildings);

  const nearestSample = (x: number, z: number, hintIndex?: number) => {
    let bestIdx = 0;
    let bestDistSq = Infinity;

    const check = (idx: number) => {
      const wrapped = ((idx % sampleCount) + sampleCount) % sampleCount;
      const p = samples[wrapped].position;
      const dx = x - p.x;
      const dz = z - p.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestIdx = wrapped;
      }
    };

    if (hintIndex !== undefined) {
      for (let offset = -24; offset <= 24; offset++) {
        check(hintIndex + offset);
      }
    }

    if (bestDistSq > 45 * 45) {
      for (let i = 0; i < sampleCount; i++) {
        check(i);
      }
    }

    const sample = samples[bestIdx];
    const rx = x - sample.position.x;
    const rz = z - sample.position.z;
    const lateral = rx * sample.right.x + rz * sample.right.z;

    return { index: bestIdx, sample, lateral, distSq: bestDistSq };
  };

  return {
    group,
    curve,
    samples,
    totalLength,
    roadHalfWidth,
    nearestSample,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
