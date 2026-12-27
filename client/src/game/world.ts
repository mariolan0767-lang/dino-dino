import * as THREE from 'three';

export interface GameWorld {
  group: THREE.Group;
  clouds: THREE.Group[];
  scenery: THREE.Group[];
  trackStripes: THREE.Mesh[];
  update: (dt: number, speed: number, time: number) => void;
  dispose: () => void;
}

export function buildWorld(): GameWorld {
  const group = new THREE.Group();

  // Warm stylized sunlit ground plane extending far into horizon
  const desertFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(180, 260),
    new THREE.MeshStandardMaterial({ color: '#f3c77f', roughness: 0.92, metalness: 0.02 })
  );
  desertFloor.rotation.x = -Math.PI / 2;
  desertFloor.position.set(0, -0.08, 60);
  desertFloor.receiveShadow = true;
  group.add(desertFloor);

  // Main running track path
  const track = new THREE.Mesh(
    new THREE.BoxGeometry(6.8, 0.14, 220),
    new THREE.MeshStandardMaterial({ color: '#fde68a', roughness: 0.88 })
  );
  track.position.set(0, -0.09, 60);
  track.receiveShadow = true;
  group.add(track);

  // Track wooden/sand borders
  const borderMat = new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.85 });
  [-3.55, 3.55].forEach((x) => {
    const border = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.24, 220), borderMat);
    border.position.set(x, -0.03, 60);
    border.receiveShadow = true;
    group.add(border);
  });

  // Track speed stripes for crisp sense of motion
  const trackStripes: THREE.Mesh[] = [];
  const stripeMat = new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.9, transparent: true, opacity: 0.45 });
  for (let i = 0; i < 18; i++) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.02, 2.2), stripeMat);
    s.position.set(0, -0.01, -15 + i * 9);
    group.add(s);
    trackStripes.push(s);
  }

  // Stylized glowing sun disc in distance
  const sun = new THREE.Mesh(
    new THREE.SphereGeometry(9, 24, 24),
    new THREE.MeshBasicMaterial({ color: '#fef08a' })
  );
  sun.position.set(22, 28, 120);
  group.add(sun);

  const sunHalo = new THREE.Mesh(
    new THREE.SphereGeometry(12.5, 24, 24),
    new THREE.MeshBasicMaterial({ color: '#fde68a', transparent: true, opacity: 0.22 })
  );
  sunHalo.position.copy(sun.position);
  group.add(sunHalo);

  // Fluffy stylized clouds
  const clouds: THREE.Group[] = [];
  const cloudMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95, emissive: '#e0f2fe', emissiveInt: 0.15 } as THREE.MeshStandardMaterialParameters);
  for (let i = 0; i < 12; i++) {
    const c = new THREE.Group();
    const puffs = 3 + (i % 2);
    for (let p = 0; p < puffs; p++) {
      const r = 1.6 + Math.random() * 1.4;
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), cloudMat);
      m.position.set((p - 1) * 1.9, (p % 2) * 0.55, 0);
      m.scale.set(1.25, 0.78, 0.95);
      c.add(m);
    }
    c.position.set((Math.random() - 0.5) * 90, 14 + Math.random() * 12, -10 + i * 11);
    group.add(c);
    clouds.push(c);
  }

  // Layered canyon mesas, oasis palms, bushes, and decorative boulders flanking the track
  const scenery: THREE.Group[] = [];
  const mesaColors = ['#e07a5f', '#d97757', '#c26546', '#ea9d6f'];
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.88 });
  const leafMat = new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.65 });
  const bushMat = new THREE.MeshStandardMaterial({ color: '#4ade80', roughness: 0.75 });
  const pebbleMat = new THREE.MeshStandardMaterial({ color: '#a8a29e', roughness: 0.9, flatShading: true });

  for (let i = 0; i < 32; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const item = new THREE.Group();
    const z = -14 + i * 5.2;

    if (i % 4 === 0) {
      // Stylized canyon mesa
      const h = 4 + (i % 5) * 1.8;
      const w = 3.8 + (i % 3) * 1.5;
      const mesa = new THREE.Mesh(
        new THREE.CylinderGeometry(w * 0.68, w, h, 7),
        new THREE.MeshStandardMaterial({ color: mesaColors[i % mesaColors.length], roughness: 0.85, flatShading: true })
      );
      mesa.position.y = h / 2 - 0.1;
      mesa.castShadow = true;
      mesa.receiveShadow = true;
      item.add(mesa);
      item.position.set(side * (12 + (i % 3) * 5.5), 0, z);
    } else if (i % 3 === 0) {
      // Stylized palm tree
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.3, 3.8, 8), trunkMat);
      trunk.position.y = 1.9;
      trunk.rotation.z = -side * 0.12;
      trunk.castShadow = true;
      item.add(trunk);
      for (let f = 0; f < 5; f++) {
        const frond = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.12, 0.48), leafMat);
        const a = (f / 5) * Math.PI * 2;
        frond.position.set(side * 0.22 + Math.cos(a) * 0.75, 3.7, Math.sin(a) * 0.75);
        frond.rotation.y = -a;
        frond.rotation.z = -0.35;
        item.add(frond);
      }
      item.position.set(side * (5.6 + (i % 4) * 1.4), 0, z);
    } else {
      // Oasis bush & stone cluster
      const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.65, 10, 8), bushMat);
      b1.position.y = 0.42;
      b1.scale.set(1.2, 0.8, 1);
      const r1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42, 0), pebbleMat);
      r1.position.set(0.65 * side, 0.25, 0.35);
      item.add(b1, r1);
      item.position.set(side * (5.0 + (i % 5) * 1.2), 0, z);
    }

    group.add(item);
    scenery.push(item);
  }

  // Hero pedestal for Lobby / Customize preview (glowing stone island disk)
  const update = (dt: number, speed: number, _time: number) => {
    for (const s of trackStripes) {
      s.position.z -= speed * dt;
      if (s.position.z < -20) {
        s.position.z += 18 * 9;
      }
    }

    for (const item of scenery) {
      item.position.z -= speed * dt;
      if (item.position.z < -20) {
        item.position.z += 32 * 5.2;
      }
    }

    for (const c of clouds) {
      c.position.z -= speed * 0.14 * dt;
      if (c.position.z < -25) {
        c.position.z += 135;
      }
    }
  };

  const dispose = () => {
    group.traverse((obj) => {
      if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
      const mat = (obj as THREE.Mesh).material;
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
      else if (mat) mat.dispose();
    });
  };

  return { group, clouds, scenery, trackStripes, update, dispose };
}
