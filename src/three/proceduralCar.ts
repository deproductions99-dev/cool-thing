import * as THREE from 'three';
import { CarBodyStyle, CarSpec } from '../types/game';
import { createContactShadowTexture } from './proceduralTextures';

export interface ProceduralCarRig {
  group: THREE.Group;
  bodyPaintMat: THREE.MeshPhysicalMaterial | null;
  wheelGroups: THREE.Group[]; // 4 wheels [FL, FR, RL, RR]
  frontSteeringPivots: THREE.Group[]; // [FL, FR]
  nitroFlames: THREE.Mesh[];
  brakeGlowMats: THREE.MeshStandardMaterial[];
  taillightMat: THREE.MeshStandardMaterial | null;
  isGlb?: boolean;
  applyPaintColor?: (hex: string) => void;
  resetPaint?: () => void;
  dispose: () => void;
}

let cachedContactTex: THREE.CanvasTexture | null = null;
function getContactTex(): THREE.CanvasTexture {
  if (!cachedContactTex) {
    cachedContactTex = createContactShadowTexture();
  }
  return cachedContactTex;
}

function getProfilePoints(style: CarBodyStyle): Array<[number, number]> {
  // Side silhouette in (Z, Y) coordinates: -Z = front, +Z = rear
  switch (style) {
    case 'lamborghini':
      return [
        [-2.35, 0.24],
        [-2.15, 0.42],
        [-1.35, 0.62],
        [-0.62, 0.98],
        [0.45, 1.02],
        [1.35, 0.84],
        [2.22, 0.72],
        [2.28, 0.28],
        [1.92, 0.2],
        [-2.05, 0.19],
      ];
    case 'ferrari':
      return [
        [-2.32, 0.25],
        [-2.0, 0.5],
        [-1.22, 0.68],
        [-0.5, 1.04],
        [0.42, 1.06],
        [1.22, 0.86],
        [2.16, 0.74],
        [2.24, 0.28],
        [1.92, 0.2],
        [-2.02, 0.2],
      ];
    case 'mclaren':
      return [
        [-2.3, 0.24],
        [-1.98, 0.48],
        [-1.25, 0.68],
        [-0.45, 1.05],
        [0.36, 1.04],
        [1.25, 0.82],
        [2.18, 0.72],
        [2.26, 0.28],
        [1.9, 0.2],
        [-1.98, 0.19],
      ];
    case 'bugatti':
      return [
        [-2.28, 0.26],
        [-1.95, 0.58],
        [-1.18, 0.76],
        [-0.38, 1.12],
        [0.52, 1.12],
        [1.35, 0.92],
        [2.14, 0.76],
        [2.22, 0.3],
        [1.86, 0.22],
        [-1.95, 0.2],
      ];
    case 'coupe_m4':
      return [
        [-2.22, 0.28],
        [-2.02, 0.66],
        [-1.12, 0.76],
        [-0.45, 1.2],
        [0.55, 1.18],
        [1.3, 0.9],
        [2.14, 0.84],
        [2.2, 0.32],
        [1.86, 0.22],
        [-1.9, 0.22],
      ];
    case 'gt_sport':
      return [
        [-2.24, 0.27],
        [-1.98, 0.58],
        [-1.18, 0.72],
        [-0.42, 1.14],
        [0.48, 1.13],
        [1.28, 0.88],
        [2.16, 0.78],
        [2.2, 0.3],
        [1.86, 0.21],
        [-1.92, 0.21],
      ];
    case 'starter_hatch':
    default:
      return [
        [-2.06, 0.3],
        [-1.88, 0.66],
        [-1.08, 0.78],
        [-0.48, 1.28],
        [0.95, 1.26],
        [1.72, 1.12],
        [1.98, 0.78],
        [2.02, 0.32],
        [1.7, 0.24],
        [-1.76, 0.24],
      ];
  }
}

export function buildProceduralCar(spec: CarSpec, overrideColor?: string): ProceduralCarRig {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const paintColor = overrideColor || spec.defaultColor;
  const width =
    spec.style === 'bugatti'
      ? 2.06
      : spec.style === 'lamborghini' || spec.style === 'ferrari' || spec.style === 'mclaren'
      ? 2.0
      : 1.88;

  // Materials with strong PBR roughness/metalness contrast
  const bodyPaintMat = track(
    new THREE.MeshPhysicalMaterial({
      color: paintColor,
      metalness: 0.78,
      roughness: 0.24,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    })
  );

  const carbonMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x11151d,
      metalness: 0.45,
      roughness: 0.58,
    })
  );

  const glassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x0b1220,
      metalness: 0.15,
      roughness: 0.06,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      transparent: true,
      opacity: 0.86,
    })
  );

  const chromeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xdbeafe,
      metalness: 0.94,
      roughness: 0.14,
    })
  );

  const tireMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x121417,
      metalness: 0.05,
      roughness: 0.86,
    })
  );

  const caliperMat = track(
    new THREE.MeshStandardMaterial({
      color: spec.caliperColor,
      metalness: 0.35,
      roughness: 0.36,
    })
  );

  const headlightMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xe0f2fe,
      emissiveIntensity: 3.4,
      roughness: 0.1,
    })
  );

  const taillightMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xff2222,
      emissive: 0xff261b,
      emissiveIntensity: 3.0,
      roughness: 0.12,
    })
  );

  const brakeGlowMats: THREE.MeshStandardMaterial[] = [];

  // 1. Primary Chassis Extrude (oriented along -Z forward)
  const pts = getProfilePoints(spec.style);
  const shape = new THREE.Shape();
  // Shape X maps to +Z, Shape Y maps to +Y; after rotateY(-PI/2), shape +X goes to +Z
  shape.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    shape.lineTo(pts[i][0], pts[i][1]);
  }
  shape.closePath();

  const extrudeWidth = width - 0.18;
  const chassisGeo = track(
    new THREE.ExtrudeGeometry(shape, {
      depth: extrudeWidth,
      bevelEnabled: true,
      bevelThickness: 0.09,
      bevelSize: 0.07,
      bevelSegments: 3,
    })
  );
  chassisGeo.translate(0, 0, -extrudeWidth / 2);
  chassisGeo.rotateY(-Math.PI / 2);
  const chassis = new THREE.Mesh(chassisGeo, bodyPaintMat);
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  group.add(chassis);

  // 2. Sculpted side aero skirts & wide fenders
  const skirtGeo = track(new THREE.BoxGeometry(width + 0.06, 0.14, 2.35));
  const skirt = new THREE.Mesh(skirtGeo, carbonMat);
  skirt.position.set(0, 0.24, 0.04);
  skirt.castShadow = true;
  group.add(skirt);

  // Front splitter lip
  const splitterGeo = track(new THREE.BoxGeometry(width + 0.04, 0.08, 0.55));
  const splitter = new THREE.Mesh(splitterGeo, carbonMat);
  splitter.position.set(0, 0.19, -2.14);
  group.add(splitter);

  // Rear diffuser
  const diffuserGeo = track(new THREE.BoxGeometry(width - 0.04, 0.24, 0.42));
  const diffuser = new THREE.Mesh(diffuserGeo, carbonMat);
  diffuser.position.set(0, 0.28, 2.1);
  group.add(diffuser);

  // Bugatti signature horseshoe contrast stripe / center spine
  if (spec.style === 'bugatti') {
    const spineGeo = track(new THREE.BoxGeometry(0.18, 0.16, 2.1));
    const spine = new THREE.Mesh(spineGeo, carbonMat);
    spine.position.set(0, 1.07, 0.5);
    group.add(spine);
    const grilleGeo = track(new THREE.CylinderGeometry(0.28, 0.24, 0.12, 16));
    grilleGeo.rotateX(Math.PI / 2);
    const grille = new THREE.Mesh(grilleGeo, chromeMat);
    grille.position.set(0, 0.39, -2.28);
    group.add(grille);
  }

  // Side intakes for mid-engine supercars
  if (spec.style === 'lamborghini' || spec.style === 'ferrari' || spec.style === 'mclaren' || spec.style === 'bugatti') {
    const intakeGeo = track(new THREE.BoxGeometry(0.14, 0.32, 0.85));
    const intakeL = new THREE.Mesh(intakeGeo, carbonMat);
    intakeL.position.set(-width / 2 - 0.02, 0.56, 0.42);
    const intakeR = intakeL.clone();
    intakeR.position.x = width / 2 + 0.02;
    group.add(intakeL, intakeR);
  }

  // 3. Tinted Cockpit Canopy (windshield + roof glass)
  const canopyH = spec.style === 'starter_hatch' ? 0.42 : 0.34;
  const canopyLen = spec.style === 'starter_hatch' ? 2.1 : 1.78;
  const canopyGeo = track(new THREE.BoxGeometry(width * 0.78, canopyH, canopyLen));
  const canopy = new THREE.Mesh(canopyGeo, glassMat);
  canopy.position.set(0, spec.style === 'starter_hatch' ? 1.02 : 0.9, spec.style === 'starter_hatch' ? 0.18 : -0.02);
  group.add(canopy);

  // Slanted windshield pane
  const wsGeo = track(new THREE.BoxGeometry(width * 0.76, 0.05, 0.88));
  const ws = new THREE.Mesh(wsGeo, glassMat);
  ws.position.set(0, spec.style === 'starter_hatch' ? 0.99 : 0.87, -0.78);
  ws.rotation.x = 0.54;
  group.add(ws);

  // 4. Side Wing Mirrors
  const mirrorStemGeo = track(new THREE.BoxGeometry(0.24, 0.05, 0.08));
  const mirrorCapGeo = track(new THREE.BoxGeometry(0.18, 0.1, 0.14));
  [-1, 1].forEach((side) => {
    const stem = new THREE.Mesh(mirrorStemGeo, carbonMat);
    stem.position.set(side * (width / 2 + 0.04), 0.78, -0.68);
    const cap = new THREE.Mesh(mirrorCapGeo, side === -1 ? carbonMat : carbonMat);
    cap.position.set(side * (width / 2 + 0.14), 0.81, -0.66);
    group.add(stem, cap);
  });

  // 5. Rear Spoiler Wing (all performance tiers except starter hatch get GT wing)
  if (spec.style !== 'starter_hatch') {
    const wingW = width + (spec.style === 'lamborghini' || spec.style === 'mclaren' ? 0.16 : 0.02);
    const wingY = spec.style === 'coupe_m4' || spec.style === 'lamborghini' ? 1.08 : 0.98;
    const wingBladeGeo = track(new THREE.BoxGeometry(wingW, 0.06, 0.34));
    const wingBlade = new THREE.Mesh(wingBladeGeo, carbonMat);
    wingBlade.position.set(0, wingY, 2.02);
    wingBlade.rotation.x = 0.1;
    wingBlade.castShadow = true;
    group.add(wingBlade);

    const pylonGeo = track(new THREE.BoxGeometry(0.06, 0.32, 0.22));
    [-0.48, 0.48].forEach((px) => {
      const pylon = new THREE.Mesh(pylonGeo, carbonMat);
      pylon.position.set(px, wingY - 0.16, 1.98);
      group.add(pylon);
    });

    const endplateGeo = track(new THREE.BoxGeometry(0.04, 0.22, 0.38));
    [-wingW / 2, wingW / 2].forEach((ex) => {
      const endplate = new THREE.Mesh(endplateGeo, bodyPaintMat);
      endplate.position.set(ex, wingY + 0.02, 2.02);
      group.add(endplate);
    });
  } else {
    // Subtle roof lip spoiler
    const lipGeo = track(new THREE.BoxGeometry(width * 0.78, 0.07, 0.24));
    const lip = new THREE.Mesh(lipGeo, carbonMat);
    lip.position.set(0, 1.24, 1.66);
    group.add(lip);
  }

  // 6. Glowing LED Headlights & Taillights
  const hlGeo = track(new THREE.BoxGeometry(0.46, 0.1, 0.12));
  [-width * 0.34, width * 0.34].forEach((hx) => {
    const hl = new THREE.Mesh(hlGeo, headlightMat);
    hl.position.set(hx, 0.56, -2.22);
    group.add(hl);
  });

  // Wide full-width or twin taillights
  if (spec.style === 'bugatti' || spec.style === 'mclaren') {
    const tlBarGeo = track(new THREE.BoxGeometry(width * 0.84, 0.08, 0.08));
    const tlBar = new THREE.Mesh(tlBarGeo, taillightMat);
    tlBar.position.set(0, 0.64, 2.24);
    group.add(tlBar);
  } else {
    const tlGeo = track(new THREE.BoxGeometry(0.5, 0.1, 0.08));
    [-width * 0.32, width * 0.32].forEach((tx) => {
      const tl = new THREE.Mesh(tlGeo, taillightMat);
      tl.position.set(tx, 0.66, 2.2);
      group.add(tl);
    });
  }

  // 7. Quad / Dual Exhaust Pipes + Nitro Flame Cones
  const pipeGeo = track(new THREE.CylinderGeometry(0.08, 0.09, 0.18, 12));
  pipeGeo.rotateX(Math.PI / 2);
  const flameGeo = track(new THREE.ConeGeometry(0.11, 1.05, 10));
  flameGeo.rotateX(Math.PI / 2);
  flameGeo.translate(0, 0, 0.52);

  const flameMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );

  const nitroFlames: THREE.Mesh[] = [];
  [-0.44, -0.24, 0.24, 0.44].forEach((ex) => {
    const pipe = new THREE.Mesh(pipeGeo, chromeMat);
    pipe.position.set(ex, 0.28, 2.26);
    group.add(pipe);

    if (Math.abs(ex) < 0.35 || spec.carClass !== 'Beginner') {
      const flame = new THREE.Mesh(flameGeo, flameMat);
      flame.position.set(ex, 0.28, 2.3);
      flame.visible = false;
      group.add(flame);
      nitroFlames.push(flame);
    }
  });

  // 8. Multi-Part Wheels (Tire, Rim Barrel, 5 Spokes, Brake Disc, Caliper)
  const wheelRadius = 0.35;
  const wheelWidth = 0.3;
  const tireGeo = track(new THREE.CylinderGeometry(wheelRadius, wheelRadius, wheelWidth, 24));
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = track(new THREE.CylinderGeometry(wheelRadius * 0.72, wheelRadius * 0.72, wheelWidth + 0.02, 16));
  rimGeo.rotateZ(Math.PI / 2);
  const discGeo = track(new THREE.CylinderGeometry(wheelRadius * 0.56, wheelRadius * 0.56, 0.06, 16));
  discGeo.rotateZ(Math.PI / 2);
  const spokeGeo = track(new THREE.BoxGeometry(0.05, wheelRadius * 1.32, 0.055));
  const caliperGeo = track(new THREE.BoxGeometry(0.14, 0.22, 0.16));

  const wheelOffsets: Array<[number, number, number, boolean]> = [
    [-width / 2 - 0.01, wheelRadius, -1.42, true], // FL
    [width / 2 + 0.01, wheelRadius, -1.42, true], // FR
    [-width / 2 - 0.01, wheelRadius, 1.38, false], // RL
    [width / 2 + 0.01, wheelRadius, 1.38, false], // RR
  ];

  const wheelGroups: THREE.Group[] = [];
  const frontSteeringPivots: THREE.Group[] = [];

  wheelOffsets.forEach(([x, y, z, isFront]) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, z);

    const wGroup = new THREE.Group();
    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.castShadow = true;
    const rim = new THREE.Mesh(rimGeo, carbonMat);

    const discMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x94a3b8,
        metalness: 0.9,
        roughness: 0.28,
        emissive: 0xff4500,
        emissiveIntensity: 0,
      })
    );
    brakeGlowMats.push(discMat);
    const disc = new THREE.Mesh(discGeo, discMat);
    disc.position.x = x < 0 ? 0.04 : -0.04;

    // 5-spoke metallic star
    const sideSign = x < 0 ? -1 : 1;
    for (let s = 0; s < 5; s++) {
      const spoke = new THREE.Mesh(spokeGeo, chromeMat);
      spoke.position.x = sideSign * (wheelWidth * 0.44);
      spoke.rotation.x = (s * Math.PI * 2) / 5;
      wGroup.add(spoke);
    }

    const caliper = new THREE.Mesh(caliperGeo, caliperMat);
    caliper.position.set(sideSign * 0.02, 0.08, 0.14);
    pivot.add(caliper);

    wGroup.add(tire, rim, disc);
    pivot.add(wGroup);
    group.add(pivot);

    wheelGroups.push(wGroup);
    if (isFront) frontSteeringPivots.push(pivot);
  });

  // 9. Grounded Soft Contact Shadow Plane
  const shadowMat = track(
    new THREE.MeshBasicMaterial({
      map: getContactTex(),
      transparent: true,
      depthWrite: false,
      opacity: 0.65,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );
  const shadowPlane = new THREE.Mesh(track(new THREE.PlaneGeometry(width + 1.5, 5.8)), shadowMat);
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.025;
  group.add(shadowPlane);

  const factoryHex = spec.defaultColor;
  return {
    group,
    bodyPaintMat,
    wheelGroups,
    frontSteeringPivots,
    nitroFlames,
    brakeGlowMats,
    taillightMat,
    isGlb: false,
    applyPaintColor: (hex: string) => {
      bodyPaintMat.color.set(hex);
    },
    resetPaint: () => {
      bodyPaintMat.color.set(factoryHex);
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
