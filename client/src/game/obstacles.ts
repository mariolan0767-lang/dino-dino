import * as THREE from 'three';

export type ObstacleKind = 'cactus_small' | 'cactus_cluster' | 'rock' | 'pit' | 'bird_low' | 'bird_high';

export interface ObstacleInstance {
  id: number;
  kind: ObstacleKind;
  z: number; // Position along track (moves toward player at z = 0)
  width: number;
  height: number;
  depth: number;
  yBase: number;
  passed: boolean;
  mesh: THREE.Group;
  wingL?: THREE.Mesh;
  wingR?: THREE.Mesh;
}

// Deterministic seeded PRNG so multiplayer players face the EXACT SAME obstacles!
export function createSeededRng(seed: number) {
  let state = (seed >>> 0) || 123456789;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const cactusMat = new THREE.MeshStandardMaterial({ color: '#16a34a', roughness: 0.72, metalness: 0.04 });
const cactusDarkMat = new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.78 });
const rockMat = new THREE.MeshStandardMaterial({ color: '#78716c', roughness: 0.88, flatShading: true });
const rockDarkMat = new THREE.MeshStandardMaterial({ color: '#57534e', roughness: 0.9, flatShading: true });
const pitMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 1.0 });
const pitRimMat = new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.9 });
const birdBodyMat = new THREE.MeshStandardMaterial({ color: '#e11d48', roughness: 0.55 });
const birdWingMat = new THREE.MeshStandardMaterial({ color: '#fb7185', roughness: 0.5 });
const birdBeakMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.4 });

function buildSingleCactus(scale = 1): THREE.Group {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24 * scale, 0.28 * scale, 1.55 * scale, 9), cactusMat);
  trunk.position.y = 0.78 * scale;
  trunk.castShadow = true;
  const top = new THREE.Mesh(new THREE.SphereGeometry(0.24 * scale, 9, 8), cactusMat);
  top.position.y = 1.55 * scale;
  const armL = new THREE.Mesh(new THREE.CylinderGeometry(0.14 * scale, 0.14 * scale, 0.6 * scale, 8), cactusDarkMat);
  armL.position.set(-0.34 * scale, 1.0 * scale, 0);
  armL.rotation.z = 0.55;
  const armR = new THREE.Mesh(new THREE.CylinderGeometry(0.14 * scale, 0.14 * scale, 0.55 * scale, 8), cactusDarkMat);
  armR.position.set(0.32 * scale, 0.88 * scale, 0);
  armR.rotation.z = -0.55;
  const tipL = new THREE.Mesh(new THREE.CylinderGeometry(0.14 * scale, 0.14 * scale, 0.42 * scale, 8), cactusMat);
  tipL.position.set(-0.52 * scale, 1.3 * scale, 0);
  const tipR = new THREE.Mesh(new THREE.CylinderGeometry(0.14 * scale, 0.14 * scale, 0.36 * scale, 8), cactusMat);
  tipR.position.set(0.49 * scale, 1.15 * scale, 0);
  g.add(trunk, top, armL, armR, tipL, tipR);
  return g;
}

export function createObstacleMesh(kind: ObstacleKind, id: number, z: number): ObstacleInstance {
  const group = new THREE.Group();
  let width = 1.1;
  let height = 1.5;
  let depth = 0.9;
  let yBase = 0;
  let wingL: THREE.Mesh | undefined;
  let wingR: THREE.Mesh | undefined;

  if (kind === 'cactus_small') {
    const c = buildSingleCactus(0.95);
    group.add(c);
    width = 1.1;
    height = 1.5;
    depth = 0.72;
  } else if (kind === 'cactus_cluster') {
    const c1 = buildSingleCactus(0.85);
    c1.position.set(-0.65, 0, 0);
    const c2 = buildSingleCactus(1.1);
    c2.position.set(0.05, 0, -0.05);
    const c3 = buildSingleCactus(0.75);
    c3.position.set(0.7, 0, 0.08);
    group.add(c1, c2, c3);
    width = 1.9;
    height = 1.72;
    depth = 0.95;
  } else if (kind === 'rock') {
    const main = new THREE.Mesh(new THREE.DodecahedronGeometry(0.78, 0), rockMat);
    main.position.y = 0.56;
    main.scale.set(1.25, 0.82, 0.92);
    main.castShadow = true;
    const sub = new THREE.Mesh(new THREE.DodecahedronGeometry(0.45, 0), rockDarkMat);
    sub.position.set(0.65, 0.34, 0.15);
    sub.castShadow = true;
    group.add(main, sub);
    width = 1.6;
    height = 1.18;
    depth = 1.05;
  } else if (kind === 'pit') {
    // Deep dark chasm across the running lane with amber warning rim
    const hole = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.16, 2.75), pitMat);
    hole.position.y = -0.02;
    const rimF = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.18, 0.28), pitRimMat);
    rimF.position.set(0, -0.01, -1.42);
    const rimB = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.18, 0.28), pitRimMat);
    rimB.position.set(0, -0.01, 1.42);
    group.add(hole, rimF, rimB);
    width = 4.5;
    height = 0.3;
    depth = 2.45;
    yBase = 0;
  } else {
    // Flying Pterodactyl! bird_low requires ducking OR big jump; bird_high rewards ducking cleanly
    yBase = kind === 'bird_low' ? 1.55 : 2.15;
    const body = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.2, 8), birdBodyMat);
    body.rotation.x = Math.PI / 2;
    body.castShadow = true;
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.72, 6), birdBeakMat);
    head.rotation.x = -Math.PI / 2;
    head.position.set(0, 0.08, -0.78);
    const crest = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.55, 6), birdBodyMat);
    crest.rotation.x = Math.PI * 0.4;
    crest.position.set(0, 0.25, -0.35);

    wingL = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.1, 0.55), birdWingMat);
    wingL.position.set(-0.68, 0.12, -0.08);
    wingL.castShadow = true;
    wingR = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.1, 0.55), birdWingMat);
    wingR.position.set(0.68, 0.12, -0.08);
    wingR.castShadow = true;

    group.add(body, head, crest, wingL, wingR);
    group.position.y = yBase;
    width = 1.9;
    height = 0.65;
    depth = 1.1;
  }

  group.position.z = z;
  return {
    id,
    kind,
    z,
    width,
    height,
    depth,
    yBase,
    passed: false,
    mesh: group,
    wingL,
    wingR,
  };
}
