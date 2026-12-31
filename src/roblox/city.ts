import * as THREE from "three";
import { createBuildingTexture, createRoadTexture, createStudTexture } from "./textures";

export interface CityScrollRig {
  group: THREE.Group;
  segments: THREE.Group[];
  segmentLength: number;
  dustMesh: THREE.InstancedMesh;
  speedLines: THREE.InstancedMesh;
}

function createRobloxCar(colorHex: string, heading: number): THREE.Group {
  const car = new THREE.Group();
  const paintMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.28,
    metalness: 0.62,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: "#93c5fd",
    roughness: 0.08,
    metalness: 0.2,
    transparent: true,
    opacity: 0.68,
  });
  const tireMat = new THREE.MeshStandardMaterial({ color: "#111827", roughness: 0.9, metalness: 0.05 });
  const rimMat = new THREE.MeshStandardMaterial({ color: "#cbd5e1", roughness: 0.22, metalness: 0.9 });
  const headMat = new THREE.MeshBasicMaterial({ color: "#fef08a" });
  const tailMat = new THREE.MeshBasicMaterial({ color: "#ef4444" });

  // Lower chassis
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.86, 4.7), paintMat);
  chassis.position.y = 0.82;
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  car.add(chassis);

  // Cabin
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.78, 2.3), paintMat);
  cabin.position.set(0, 1.62, -0.25);
  cabin.castShadow = true;
  car.add(cabin);

  // Windshields
  const windF = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.56, 2.36), glassMat);
  windF.position.set(0, 1.62, -0.25);
  car.add(windF);

  // 4 wheels with alloy rims
  const wheelGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.36, 14);
  wheelGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.38, 10);
  rimGeo.rotateZ(Math.PI / 2);
  const wheelCoords: Array<[number, number]> = [
    [-1.18, 1.45],
    [1.18, 1.45],
    [-1.18, -1.45],
    [1.18, -1.45],
  ];
  for (const [wx, wz] of wheelCoords) {
    const tire = new THREE.Mesh(wheelGeo, tireMat);
    tire.position.set(wx, 0.46, wz);
    tire.castShadow = true;
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.position.set(wx, 0.46, wz);
    car.add(tire, rim);
  }

  // Lights
  const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.2, 0.08), headMat);
  hlL.position.set(-0.75, 0.88, 2.37);
  const hlR = hlL.clone();
  hlR.position.x = 0.75;
  const tlL = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.2, 0.08), tailMat);
  tlL.position.set(-0.75, 0.88, -2.37);
  const tlR = tlL.clone();
  tlR.position.x = 0.75;
  car.add(hlL, hlR, tlL, tlR);

  car.rotation.y = heading;
  return car;
}

function createStreetLamp(): THREE.Group {
  const lamp = new THREE.Group();
  const poleMat = new THREE.MeshStandardMaterial({ color: "#334155", roughness: 0.4, metalness: 0.8 });
  const bulbMat = new THREE.MeshBasicMaterial({ color: "#fde68a" });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.45, 8), poleMat);
  base.position.y = 0.22;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 7.6, 8), poleMat);
  pole.position.y = 3.9;
  pole.castShadow = true;
  const arm = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.16, 0.18), poleMat);
  arm.position.set(0.95, 7.55, 0);
  const hood = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.2, 0.42), poleMat);
  hood.position.set(1.75, 7.45, 0);
  const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.1, 0.3), bulbMat);
  bulb.position.set(1.75, 7.34, 0);

  lamp.add(base, pole, arm, hood, bulb);
  return lamp;
}

function createBlockyTree(): THREE.Group {
  const tree = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: "#6b4423", roughness: 0.92, metalness: 0.0 });
  const leafMatA = new THREE.MeshStandardMaterial({ color: "#15803d", roughness: 0.78, metalness: 0.0 });
  const leafMatB = new THREE.MeshStandardMaterial({ color: "#16a34a", roughness: 0.72, metalness: 0.0 });

  const planter = new THREE.Mesh(
    new THREE.BoxGeometry(1.9, 0.24, 1.9),
    new THREE.MeshStandardMaterial({ color: "#64748b", roughness: 0.85 })
  );
  planter.position.y = 0.12;
  const trunk = new THREE.Mesh(new THREE.BoxGeometry(0.55, 2.8, 0.55), trunkMat);
  trunk.position.y = 1.5;
  trunk.castShadow = true;
  const c1 = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.8, 2.3), leafMatA);
  c1.position.y = 3.5;
  c1.castShadow = true;
  const c2 = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.4, 1.7), leafMatB);
  c2.position.set(0.35, 4.7, -0.2);
  c2.castShadow = true;

  tree.add(planter, trunk, c1, c2);
  return tree;
}

export function buildScrollingCity(maxAnisotropy: number): CityScrollRig {
  const group = new THREE.Group();
  const segmentLength = 32;
  const segmentCount = 5;
  const roadTex = createRoadTexture(maxAnisotropy);
  const sidewalkTex = createStudTexture("#94a3b8", maxAnisotropy, 3, 8);

  // Broad horizon baseplate far below so no void ever peeks past buildings
  const horizonGeo = new THREE.PlaneGeometry(260, 260);
  horizonGeo.rotateX(-Math.PI / 2);
  const horizonMat = new THREE.MeshStandardMaterial({
    color: "#1e293b",
    roughness: 0.92,
    metalness: 0.02,
  });
  const horizon = new THREE.Mesh(horizonGeo, horizonMat);
  horizon.position.y = -0.06;
  horizon.receiveShadow = true;
  group.add(horizon);

  const palettes = [
    { wall: "#cbd5e1", trim: "#64748b", warm: "#fde68a", awning: "#dc2626" },
    { wall: "#94a3b8", trim: "#475569", warm: "#fed7aa", awning: "#2563eb" },
    { wall: "#d6d3d1", trim: "#78716c", warm: "#fef08a", awning: "#0d9488" },
    { wall: "#bfdbfe", trim: "#3b82f6", warm: "#fef9c3", awning: "#ea580c" },
    { wall: "#334155", trim: "#1e293b", warm: "#fbbf24", awning: "#7c3aed" },
  ];
  const buildingTextures = palettes.map((p, i) =>
    createBuildingTexture(p.wall, p.trim, p.warm, maxAnisotropy, i + 1)
  );
  const carColors = ["#ef4444", "#f59e0b", "#3b82f6", "#10b981", "#f8fafc"];

  const segments: THREE.Group[] = [];

  for (let s = 0; s < segmentCount; s++) {
    const seg = new THREE.Group();
    seg.position.z = (s - 2) * segmentLength;

    // Road plane (width 14)
    const roadMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(14, segmentLength),
      new THREE.MeshStandardMaterial({
        map: roadTex,
        roughness: 0.86,
        metalness: 0.06,
      })
    );
    roadMesh.rotation.x = -Math.PI / 2;
    roadMesh.position.y = 0.0;
    roadMesh.receiveShadow = true;
    seg.add(roadMesh);

    // Sidewalks left & right (offset y >= 0.02 above road)
    const swGeo = new THREE.BoxGeometry(5.5, 0.34, segmentLength);
    const swMat = new THREE.MeshStandardMaterial({
      map: sidewalkTex,
      roughness: 0.68,
      metalness: 0.05,
    });
    const swL = new THREE.Mesh(swGeo, swMat);
    swL.position.set(-9.75, 0.17, 0);
    swL.receiveShadow = true;
    const swR = swL.clone();
    swR.position.x = 9.75;
    seg.add(swL, swR);

    // Streetlamps & trees along sidewalks
    for (const side of [-1, 1]) {
      const lamp = createStreetLamp();
      lamp.position.set(side * 7.6, 0.34, -8);
      if (side === 1) lamp.rotation.y = Math.PI;
      seg.add(lamp);

      const tree = createBlockyTree();
      tree.position.set(side * 10.2, 0.34, 7.5);
      seg.add(tree);
    }

    // Parked blocky Roblox car on curb edge (runners stay clear of curb edges)
    if (s % 2 === 0) {
      const car = createRobloxCar(carColors[s % carColors.length], s % 4 === 0 ? 0 : Math.PI);
      car.position.set(s % 4 === 0 ? -6.1 : 6.1, 0, -2 + (s % 3) * 3);
      seg.add(car);
    }

    // Two buildings per side for crisp Tokyo/Shibuya canyon feel
    for (let b = 0; b < 2; b++) {
      for (const side of [-1, 1]) {
        const idx = (s * 4 + b * 2 + (side > 0 ? 1 : 0)) % palettes.length;
        const pal = palettes[idx];
        const bHeight = 14 + ((s * 7 + b * 11 + (side > 0 ? 5 : 2)) % 18);
        const bDepth = 13.8;
        const bWidth = 11.5;

        const bMat = new THREE.MeshStandardMaterial({
          map: buildingTextures[idx],
          roughness: 0.72,
          metalness: 0.08,
        });
        const building = new THREE.Mesh(
          new THREE.BoxGeometry(bWidth, bHeight, bDepth),
          bMat
        );
        const bz = b === 0 ? -8 : 8;
        building.position.set(side * (12.5 + bWidth * 0.5), bHeight * 0.5, bz);
        building.castShadow = true;
        building.receiveShadow = true;
        seg.add(building);

        // Awning / storefront lip facing road
        const awning = new THREE.Mesh(
          new THREE.BoxGeometry(1.8, 0.45, bDepth - 1.6),
          new THREE.MeshStandardMaterial({ color: pal.awning, roughness: 0.55, metalness: 0.08 })
        );
        awning.position.set(side * 11.8, 3.6, bz);
        awning.rotation.z = side * 0.25;
        seg.add(awning);

        // Rooftop AC unit & parapet trim
        const roofCap = new THREE.Mesh(
          new THREE.BoxGeometry(bWidth + 0.5, 0.6, bDepth + 0.5),
          new THREE.MeshStandardMaterial({ color: pal.trim, roughness: 0.85 })
        );
        roofCap.position.set(side * (12.5 + bWidth * 0.5), bHeight + 0.3, bz);
        seg.add(roofCap);
      }
    }

    group.add(seg);
    segments.push(seg);
  }

  // Instanced dust puffs kicked up behind running Roblox avatars
  const dustCount = 48;
  const dustMesh = new THREE.InstancedMesh(
    new THREE.DodecahedronGeometry(0.32, 0),
    new THREE.MeshStandardMaterial({
      color: "#e2e8f0",
      roughness: 0.95,
      metalness: 0.0,
      transparent: true,
      opacity: 0.65,
    }),
    dustCount
  );
  dustMesh.frustumCulled = false;
  group.add(dustMesh);

  // Instanced anime speed lines zipping down the sides during high-energy chase
  const lineCount = 32;
  const speedLines = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.06, 0.06, 4.2),
    new THREE.MeshBasicMaterial({
      color: "#e0f2fe",
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
    }),
    lineCount
  );
  speedLines.frustumCulled = false;
  group.add(speedLines);

  return { group, segments, segmentLength, dustMesh, speedLines };
}

/**
 * Menacing crimson Malevolent Shrine torii gate framing Sukuna's boss arena.
 */
export function createShrineLandmark(): THREE.Group {
  const shrine = new THREE.Group();
  const crimsonMat = new THREE.MeshStandardMaterial({
    color: "#991b1b",
    roughness: 0.45,
    metalness: 0.25,
    emissive: "#7f1d1d",
    emissiveIntensity: 0.35,
  });
  const darkRoofMat = new THREE.MeshStandardMaterial({ color: "#111827", roughness: 0.72, metalness: 0.2 });
  const glowMat = new THREE.MeshBasicMaterial({ color: "#ef4444", transparent: true, opacity: 0.32, depthWrite: false });

  // Twin tall pillars
  const pGeo = new THREE.CylinderGeometry(0.8, 1.05, 16, 12);
  const leftP = new THREE.Mesh(pGeo, crimsonMat);
  leftP.position.set(-7.5, 8, 0);
  const rightP = leftP.clone();
  rightP.position.x = 7.5;
  shrine.add(leftP, rightP);

  // Lower crossbeam
  const lowerBeam = new THREE.Mesh(new THREE.BoxGeometry(19, 1.1, 1.5), crimsonMat);
  lowerBeam.position.set(0, 12.2, 0);
  shrine.add(lowerBeam);

  // Sweeping upper roof beam
  const topBeam = new THREE.Mesh(new THREE.BoxGeometry(23, 1.7, 2.2), darkRoofMat);
  topBeam.position.set(0, 16.0, 0);
  shrine.add(topBeam);

  const capL = new THREE.Mesh(new THREE.BoxGeometry(4.5, 1.0, 2.3), crimsonMat);
  capL.position.set(-12.2, 16.8, 0);
  capL.rotation.z = -0.35;
  const capR = capL.clone();
  capR.position.x = 12.2;
  capR.rotation.z = 0.35;
  shrine.add(capL, capR);

  // Crimson portal backdrop halo
  const halo = new THREE.Mesh(new THREE.CircleGeometry(10.5, 32), glowMat);
  halo.position.set(0, 9.5, -1.2);
  shrine.add(halo);

  return shrine;
}

