import * as THREE from 'three';
import { CatalogItem, UserLoadout } from '../types/game';

export interface DinoRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  headGroup: THREE.Group;
  tailGroup: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  eyelids: THREE.Mesh[];
  auraGroup: THREE.Group;
  wings: THREE.Object3D[];
  dispose: () => void;
  updateAnimation: (t: number, dt: number, state: {
    mode: 'idle' | 'run' | 'jump' | 'duck' | 'crash';
    speed: number;
  }) => void;
}

const SPECIES_PRESETS: Record<string, { primary: string; belly: string; accent: string; metal?: number; rough?: number; emissive?: string; emissiveInt?: number }> = {
  species_classic_green: { primary: '#34d399', belly: '#fef3c7', accent: '#059669' },
  species_blue: { primary: '#38bdf8', belly: '#e0f2fe', accent: '#0284c7' },
  species_red: { primary: '#f87171', belly: '#ffedd5', accent: '#dc2626' },
  species_purple: { primary: '#a78bfa', belly: '#f3e8ff', accent: '#7c3aed' },
  species_ice: { primary: '#67e8f9', belly: '#f0fdfa', accent: '#0891b2', rough: 0.2, metal: 0.15, emissive: '#06b6d4', emissiveInt: 0.18 },
  species_fire: { primary: '#f97316', belly: '#fef08a', accent: '#b91c1c', rough: 0.45, emissive: '#ea580c', emissiveInt: 0.25 },
  species_robot: { primary: '#94a3b8', belly: '#334155', accent: '#22d3ee', metal: 0.85, rough: 0.22, emissive: '#0891b2', emissiveInt: 0.2 },
  species_gold: { primary: '#fbbf24', belly: '#fef3c7', accent: '#d97706', metal: 0.92, rough: 0.16, emissive: '#f59e0b', emissiveInt: 0.22 },
};

function makeToonMat(color: string, opts: { metal?: number; rough?: number; emissive?: string; emissiveInt?: number; transparent?: boolean; opacity?: number } = {}) {
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(color),
    roughness: opts.rough ?? 0.48,
    metalness: opts.metal ?? 0.06,
    emissive: opts.emissive ? new THREE.Color(opts.emissive) : new THREE.Color('#000000'),
    emissiveIntensity: opts.emissiveInt ?? 0,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1,
  });
}

function addHairAccessory(head: THREE.Group, id: string) {
  const g = new THREE.Group();
  if (id === 'hair_spiky') {
    const m = makeToonMat('#78350f', { rough: 0.65 });
    for (let i = -2; i <= 2; i++) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.42, 7), m);
      spike.position.set(i * 0.16, 0.56 - Math.abs(i) * 0.04, 0.05);
      spike.rotation.z = -i * 0.22;
      spike.rotation.x = -0.15;
      g.add(spike);
    }
  } else if (id === 'hair_mohawk') {
    const m = makeToonMat('#ec4899', { emissive: '#db2777', emissiveInt: 0.22 });
    for (let i = 0; i < 5; i++) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.42 - i * 0.03, 0.22), m);
      fin.position.set(0, 0.56 - i * 0.04, 0.2 - i * 0.2);
      fin.rotation.x = -0.25 * i;
      g.add(fin);
    }
  } else if (id === 'hair_afro') {
    const m = makeToonMat('#3f2e21', { rough: 0.9 });
    const main = new THREE.Mesh(new THREE.SphereGeometry(0.56, 16, 14), m);
    main.position.set(0, 0.55, -0.05);
    g.add(main);
    for (let i = 0; i < 6; i++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), m);
      const a = (i / 6) * Math.PI * 2;
      puff.position.set(Math.cos(a) * 0.38, 0.55 + (i % 2) * 0.1, Math.sin(a) * 0.34 - 0.05);
      g.add(puff);
    }
  } else if (id === 'hair_ponytail') {
    const m = makeToonMat('#eab308', { rough: 0.5 });
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.045, 8, 16), makeToonMat('#ec4899'));
    band.position.set(0, 0.48, -0.42);
    g.add(band);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.72, 10), m);
    tail.position.set(0, 0.28, -0.72);
    tail.rotation.x = -Math.PI * 0.62;
    g.add(tail);
  } else if (id === 'hair_rainbow') {
    const colors = ['#f43f5e', '#fb923c', '#facc15', '#4ade80', '#38bdf8', '#a855f7'];
    colors.forEach((c, i) => {
      const seg = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 10), makeToonMat(c, { emissive: c, emissiveInt: 0.18 }));
      seg.position.set(0, 0.58 - i * 0.12, 0.22 - i * 0.18);
      seg.scale.set(0.95, 1.1, 1.2);
      g.add(seg);
    });
  } else if (id === 'hair_flame') {
    const outer = makeToonMat('#f97316', { emissive: '#ef4444', emissiveInt: 0.65, rough: 0.3 });
    const inner = makeToonMat('#fef08a', { emissive: '#facc15', emissiveInt: 0.85, rough: 0.2 });
    for (let i = -2; i <= 2; i++) {
      const f = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.56 - Math.abs(i) * 0.07, 8), i % 2 === 0 ? outer : inner);
      f.position.set(i * 0.15, 0.62 - Math.abs(i) * 0.05, 0.02 - Math.abs(i) * 0.08);
      f.rotation.z = -i * 0.16;
      g.add(f);
    }
  }
  head.add(g);
}

function addHatAccessory(head: THREE.Group, id: string) {
  const g = new THREE.Group();
  if (id === 'hat_cap') {
    const red = makeToonMat('#ef4444', { rough: 0.45 });
    const white = makeToonMat('#ffffff');
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.47, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58), red);
    dome.position.set(0, 0.24, -0.04);
    dome.scale.set(1, 0.82, 1.08);
    g.add(dome);
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.07, 0.52), red);
    brim.position.set(0, 0.26, 0.42);
    brim.rotation.x = 0.08;
    g.add(brim);
    const badge = new THREE.Mesh(new THREE.CircleGeometry(0.11, 12), white);
    badge.position.set(0, 0.44, 0.42);
    badge.rotation.x = -0.3;
    g.add(badge);
  } else if (id === 'hat_beanie') {
    const blue = makeToonMat('#3b82f6', { rough: 0.85 });
    const white = makeToonMat('#f8fafc', { rough: 0.9 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.48, 16, 14, 0, Math.PI * 2, 0, Math.PI * 0.62), blue);
    body.position.set(0, 0.24, -0.06);
    g.add(body);
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.09, 10, 22), white);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.set(0, 0.25, -0.06);
    g.add(cuff);
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 12), white);
    pom.position.set(0, 0.72, -0.08);
    g.add(pom);
  } else if (id === 'hat_cowboy') {
    const brown = makeToonMat('#92400e', { rough: 0.7 });
    const band = makeToonMat('#f59e0b', { metal: 0.4, rough: 0.4 });
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.82, 0.07, 22), brown);
    brim.position.set(0, 0.34, -0.04);
    brim.scale.set(1.06, 1, 1.12);
    g.add(brim);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 0.42, 18), brown);
    top.position.set(0, 0.56, -0.04);
    g.add(top);
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.045, 8, 20), band);
    strap.rotation.x = Math.PI / 2;
    strap.position.set(0, 0.4, -0.04);
    g.add(strap);
  } else if (id === 'hat_wizard') {
    const purple = makeToonMat('#4c1d95', { rough: 0.55, emissive: '#6d28d9', emissiveInt: 0.15 });
    const gold = makeToonMat('#fbbf24', { metal: 0.7, rough: 0.25, emissive: '#f59e0b', emissiveInt: 0.3 });
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.76, 0.06, 20), purple);
    brim.position.set(0, 0.34, -0.05);
    g.add(brim);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.4, 1.05, 16), purple);
    cone.position.set(0, 0.84, -0.08);
    cone.rotation.x = -0.14;
    g.add(cone);
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), gold);
    star.position.set(0.18, 0.68, 0.18);
    g.add(star);
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.045, 8, 20), gold);
    band.rotation.x = Math.PI / 2;
    band.position.set(0, 0.39, -0.05);
    g.add(band);
  } else if (id === 'hat_viking') {
    const steel = makeToonMat('#64748b', { metal: 0.78, rough: 0.32 });
    const hornMat = makeToonMat('#fef3c7', { rough: 0.45 });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.47, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58), steel);
    dome.position.set(0, 0.24, -0.06);
    g.add(dome);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.06, 8, 22), makeToonMat('#b45309', { metal: 0.5 }));
    rim.rotation.x = Math.PI / 2;
    rim.position.set(0, 0.26, -0.06);
    g.add(rim);
    [-1, 1].forEach((side) => {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.58, 10), hornMat);
      horn.position.set(side * 0.56, 0.48, -0.02);
      horn.rotation.z = -side * 0.9;
      g.add(horn);
    });
  } else if (id === 'hat_crown') {
    const gold = makeToonMat('#fbbf24', { metal: 0.92, rough: 0.18, emissive: '#d97706', emissiveInt: 0.25 });
    const ruby = makeToonMat('#ef4444', { emissive: '#dc2626', emissiveInt: 0.4, rough: 0.15 });
    const emerald = makeToonMat('#10b981', { emissive: '#059669', emissiveInt: 0.4, rough: 0.15 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.38, 0.24, 16), gold);
    base.position.set(0, 0.46, -0.04);
    g.add(base);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const point = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.28, 6), gold);
      point.position.set(Math.cos(a) * 0.34, 0.68, Math.sin(a) * 0.34 - 0.04);
      g.add(point);
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.065, 0), i % 2 === 0 ? ruby : emerald);
      gem.position.set(Math.cos(a) * 0.41, 0.47, Math.sin(a) * 0.41 - 0.04);
      g.add(gem);
    }
  }
  head.add(g);
}

function addMaskAccessory(head: THREE.Group, id: string) {
  const g = new THREE.Group();
  if (id === 'mask_bandana') {
    const m = makeToonMat('#dc2626', { rough: 0.7 });
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.3, 0.34, 12), m);
    cone.position.set(0, -0.1, 0.28);
    cone.rotation.x = 0.22;
    g.add(cone);
  } else if (id === 'mask_ninja') {
    const m = makeToonMat('#1e293b', { rough: 0.75 });
    const wrap = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.28, 0.56), m);
    wrap.position.set(0, -0.12, 0.34);
    g.add(wrap);
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.05, 8, 22), makeToonMat('#ef4444'));
    band.rotation.x = Math.PI / 2;
    band.position.set(0, 0.26, -0.02);
    g.add(band);
  } else if (id === 'mask_fox') {
    const white = makeToonMat('#f8fafc', { rough: 0.35 });
    const red = makeToonMat('#ef4444');
    const face = new THREE.Mesh(new THREE.SphereGeometry(0.44, 14, 12), white);
    face.scale.set(1.02, 0.84, 0.34);
    face.position.set(0, 0.02, 0.5);
    g.add(face);
    [-1, 1].forEach((side) => {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.28, 6), white);
      ear.position.set(side * 0.28, 0.38, 0.45);
      ear.rotation.z = -side * 0.25;
      g.add(ear);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.05), red);
      stripe.position.set(side * 0.2, 0.06, 0.63);
      stripe.rotation.z = side * 0.28;
      g.add(stripe);
    });
  } else if (id === 'mask_cyber') {
    const dark = makeToonMat('#0f172a', { metal: 0.8, rough: 0.25 });
    const neon = makeToonMat('#22d3ee', { emissive: '#06b6d4', emissiveInt: 0.85 });
    const muzzle = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.26, 0.36), dark);
    muzzle.position.set(0, -0.1, 0.46);
    g.add(muzzle);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.07, 0.06), neon);
    bar.position.set(0, -0.1, 0.65);
    g.add(bar);
  } else if (id === 'mask_dragon') {
    const gold = makeToonMat('#f59e0b', { metal: 0.88, rough: 0.2, emissive: '#b45309', emissiveInt: 0.2 });
    const red = makeToonMat('#ef4444', { emissive: '#dc2626', emissiveInt: 0.35 });
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.38, 0.26), gold);
    plate.position.set(0, 0.02, 0.52);
    g.add(plate);
    [-1, 1].forEach((side) => {
      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.28, 6), red);
      fang.position.set(side * 0.24, -0.22, 0.62);
      fang.rotation.x = Math.PI;
      g.add(fang);
      const crest = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.4, 6), gold);
      crest.position.set(side * 0.4, 0.26, 0.42);
      crest.rotation.z = -side * 0.65;
      g.add(crest);
    });
  }
  head.add(g);
}

function addGlassesAccessory(head: THREE.Group, id: string) {
  const g = new THREE.Group();
  const z = 0.49;
  const y = 0.14;
  if (id === 'glasses_round') {
    const frame = makeToonMat('#1e293b', { metal: 0.4, rough: 0.3 });
    const lens = makeToonMat('#bae6fd', { transparent: true, opacity: 0.45, rough: 0.1 });
    [-0.22, 0.22].forEach((x) => {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.03, 8, 18), frame);
      ring.position.set(x, y, z);
      g.add(ring);
      const glass = new THREE.Mesh(new THREE.CircleGeometry(0.14, 16), lens);
      glass.position.set(x, y, z);
      g.add(glass);
    });
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.035, 0.04), frame);
    bridge.position.set(0, y, z);
    g.add(bridge);
  } else if (id === 'glasses_sun') {
    const dark = makeToonMat('#0f172a', { metal: 0.65, rough: 0.15 });
    const shine = makeToonMat('#38bdf8', { emissive: '#0284c7', emissiveInt: 0.2 });
    [-0.22, 0.22].forEach((x) => {
      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.07), dark);
      lens.position.set(x, y, z);
      g.add(lens);
      const gl = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.04, 0.08), shine);
      gl.position.set(x - 0.05, y + 0.04, z + 0.01);
      g.add(gl);
    });
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.05, 0.07), dark);
    bridge.position.set(0, y + 0.07, z);
    g.add(bridge);
  } else if (id === 'glasses_heart') {
    const pink = makeToonMat('#ec4899', { emissive: '#be185d', emissiveInt: 0.2 });
    [-0.22, 0.22].forEach((x) => {
      const h1 = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 10), pink);
      h1.position.set(x - 0.055, y + 0.04, z);
      const h2 = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 10), pink);
      h2.position.set(x + 0.055, y + 0.04, z);
      const bot = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.18, 8), pink);
      bot.position.set(x, y - 0.05, z);
      bot.rotation.z = Math.PI;
      g.add(h1, h2, bot);
    });
  } else if (id === 'glasses_pixel') {
    const blk = makeToonMat('#09090b', { rough: 0.3 });
    const wht = makeToonMat('#f8fafc');
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.09, 0.08), blk);
    bar.position.set(0, y + 0.06, z);
    g.add(bar);
    [-0.22, 0.22].forEach((x) => {
      const mid = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.08), blk);
      mid.position.set(x, y - 0.02, z);
      const px = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.05, 0.09), wht);
      px.position.set(x - 0.05, y + 0.02, z + 0.01);
      g.add(mid, px);
    });
  } else if (id === 'glasses_laser') {
    const visor = makeToonMat('#ef4444', { emissive: '#ef4444', emissiveInt: 0.9, rough: 0.1 });
    const frame = makeToonMat('#1f2937', { metal: 0.8 });
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.16, 0.16), visor);
    bar.position.set(0, y + 0.01, z - 0.02);
    g.add(bar);
    const rim = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.05, 0.2), frame);
    rim.position.set(0, y + 0.1, z - 0.02);
    g.add(rim);
  }
  head.add(g);
}

function addNeckAccessory(body: THREE.Group, id: string) {
  const g = new THREE.Group();
  const y = 0.45;
  if (id === 'neck_scarf') {
    const red = makeToonMat('#ef4444', { rough: 0.78 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.1, 10, 22), red);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, y, 0.16);
    g.add(ring);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.65), red);
    tail.position.set(0.24, y - 0.08, -0.35);
    tail.rotation.y = 0.25;
    tail.rotation.x = -0.25;
    g.add(tail);
  } else if (id === 'neck_bowtie') {
    const dark = makeToonMat('#111827', { rough: 0.5 });
    const red = makeToonMat('#ef4444');
    const l = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.26, 6), dark);
    l.rotation.z = -Math.PI / 2;
    l.position.set(-0.14, y - 0.02, 0.58);
    const r = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.26, 6), dark);
    r.rotation.z = Math.PI / 2;
    r.position.set(0.14, y - 0.02, 0.58);
    const c = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 10), red);
    c.position.set(0, y - 0.02, 0.59);
    g.add(l, r, c);
  } else if (id === 'neck_medal') {
    const gold = makeToonMat('#fbbf24', { metal: 0.9, rough: 0.2, emissive: '#d97706', emissiveInt: 0.2 });
    const rib = makeToonMat('#2563eb');
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.04, 8, 20), rib);
    ring.rotation.x = Math.PI / 2 + 0.35;
    ring.position.set(0, y - 0.05, 0.18);
    g.add(ring);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.05, 16), gold);
    disc.rotation.x = Math.PI / 2;
    disc.position.set(0, y - 0.24, 0.56);
    g.add(disc);
  } else if (id === 'neck_chain') {
    const gold = makeToonMat('#fbbf24', { metal: 0.95, rough: 0.16 });
    const gem = makeToonMat('#67e8f9', { emissive: '#22d3ee', emissiveInt: 0.65, rough: 0.1 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.055, 8, 20), gold);
    ring.rotation.x = Math.PI / 2 + 0.38;
    ring.position.set(0, y - 0.05, 0.18);
    g.add(ring);
    const diamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), gem);
    diamond.position.set(0, y - 0.26, 0.58);
    g.add(diamond);
  } else if (id === 'neck_bell') {
    const strap = makeToonMat('#f43f5e');
    const bell = makeToonMat('#fbbf24', { metal: 0.85, rough: 0.2 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.39, 0.055, 8, 22), strap);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, y, 0.15);
    g.add(ring);
    const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 12), bell);
    sphere.position.set(0, y - 0.14, 0.52);
    g.add(sphere);
  }
  body.add(g);
}

function addBackAccessory(body: THREE.Group, id: string, wingsArr: THREE.Object3D[]) {
  const g = new THREE.Group();
  if (id === 'back_backpack') {
    const brown = makeToonMat('#d97706', { rough: 0.72 });
    const pouch = makeToonMat('#fef3c7', { rough: 0.6 });
    const bag = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.68, 0.36), brown);
    bag.position.set(0, 0.05, -0.58);
    const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.32, 0.12), pouch);
    pocket.position.set(0, -0.08, -0.78);
    g.add(bag, pocket);
  } else if (id === 'back_cape') {
    const red = makeToonMat('#dc2626', { rough: 0.65 });
    const cape = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.95, 0.07), red);
    cape.position.set(0, 0.0, -0.68);
    cape.rotation.x = 0.42;
    g.add(cape);
  } else if (id === 'back_jetpack') {
    const metal = makeToonMat('#cbd5e1', { metal: 0.85, rough: 0.25 });
    const flame = makeToonMat('#f97316', { emissive: '#ef4444', emissiveInt: 0.85 });
    [-0.22, 0.22].forEach((x) => {
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.66, 14), metal);
      tank.position.set(x, 0.08, -0.58);
      const fire = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.34, 10), flame);
      fire.position.set(x, -0.38, -0.58);
      fire.rotation.x = Math.PI;
      g.add(tank, fire);
    });
  } else if (id === 'back_wings_angel') {
    const white = makeToonMat('#f8fafc', { emissive: '#fef3c7', emissiveInt: 0.18, rough: 0.35 });
    [-1, 1].forEach((side) => {
      const wingPivot = new THREE.Group();
      wingPivot.position.set(side * 0.35, 0.18, -0.42);
      const f1 = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.32, 0.08), white);
      f1.position.set(side * 0.46, 0.14, 0);
      f1.rotation.z = side * 0.25;
      const f2 = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.22, 0.07), white);
      f2.position.set(side * 0.34, -0.06, -0.02);
      f2.rotation.z = side * 0.1;
      wingPivot.add(f1, f2);
      g.add(wingPivot);
      wingsArr.push(wingPivot);
    });
  } else if (id === 'back_wings_dragon') {
    const crimson = makeToonMat('#991b1b', { rough: 0.45, emissive: '#7f1d1d', emissiveInt: 0.25 });
    const bone = makeToonMat('#fbbf24', { metal: 0.4 });
    [-1, 1].forEach((side) => {
      const wingPivot = new THREE.Group();
      wingPivot.position.set(side * 0.36, 0.22, -0.42);
      const main = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.05, 4), crimson);
      main.position.set(side * 0.48, 0.2, 0);
      main.rotation.z = -side * 1.15;
      main.scale.set(1, 1, 0.22);
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.08, 0.1), bone);
      rib.position.set(side * 0.46, 0.34, 0.02);
      rib.rotation.z = side * 0.32;
      wingPivot.add(main, rib);
      g.add(wingPivot);
      wingsArr.push(wingPivot);
    });
  }
  body.add(g);
}

function addCostumeAccessory(body: THREE.Group, id: string) {
  const g = new THREE.Group();
  if (id === 'costume_explorer') {
    const khaki = makeToonMat('#a16207', { rough: 0.8 });
    const vest = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.62, 0.72, 16), khaki);
    vest.position.set(0, -0.02, 0);
    vest.scale.set(1.04, 1, 1.08);
    g.add(vest);
  } else if (id === 'costume_astro') {
    const white = makeToonMat('#f1f5f9', { metal: 0.2, rough: 0.32 });
    const orange = makeToonMat('#f97316');
    const suit = new THREE.Mesh(new THREE.CylinderGeometry(0.57, 0.63, 0.74, 16), white);
    suit.position.set(0, -0.02, 0);
    suit.scale.set(1.05, 1, 1.1);
    const belt = new THREE.Mesh(new THREE.TorusGeometry(0.61, 0.06, 8, 20), orange);
    belt.rotation.x = Math.PI / 2;
    belt.position.set(0, -0.22, 0);
    g.add(suit, belt);
  } else if (id === 'costume_knight') {
    const steel = makeToonMat('#94a3b8', { metal: 0.86, rough: 0.25 });
    const gold = makeToonMat('#fbbf24', { metal: 0.88, rough: 0.22 });
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.64, 0.74, 16), steel);
    plate.position.set(0, -0.02, 0);
    plate.scale.set(1.06, 1, 1.12);
    g.add(plate);
    [-0.58, 0.58].forEach((x) => {
      const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 10), gold);
      pauldron.position.set(x, 0.28, 0.04);
      g.add(pauldron);
    });
  } else if (id === 'costume_samurai') {
    const red = makeToonMat('#b91c1c', { metal: 0.35, rough: 0.3 });
    const gold = makeToonMat('#fbbf24', { metal: 0.9, rough: 0.2 });
    const armor = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.65, 0.76, 12), red);
    armor.position.set(0, -0.02, 0);
    armor.scale.set(1.06, 1, 1.12);
    g.add(armor);
    [-0.56, 0.56].forEach((x) => {
      const sh = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.34, 0.48), gold);
      sh.position.set(x, 0.26, 0);
      sh.rotation.z = x > 0 ? -0.35 : 0.35;
      g.add(sh);
    });
  }
  body.add(g);
}

function addLegendaryAura(aura: THREE.Group, id: string) {
  if (id === 'leg_halo') {
    const mat = makeToonMat('#fbbf24', { emissive: '#fde047', emissiveInt: 0.85, metal: 0.8, rough: 0.15 });
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.06, 10, 28), mat);
    halo.rotation.x = Math.PI / 2;
    halo.position.set(0, 2.55, 0.18);
    aura.add(halo);
  } else if (id === 'leg_stars') {
    const colors = ['#38bdf8', '#fde047', '#f472b6', '#4ade80'];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const star = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.14, 0),
        makeToonMat(colors[i % colors.length], { emissive: colors[i % colors.length], emissiveInt: 0.85 })
      );
      star.position.set(Math.cos(a) * 1.15, 1.2 + Math.sin(i) * 0.25, Math.sin(a) * 1.15);
      aura.add(star);
    }
  } else if (id === 'leg_lightning') {
    const mat = makeToonMat('#22d3ee', { emissive: '#22d3ee', emissiveInt: 0.95, transparent: true, opacity: 0.85 });
    const r1 = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.04, 8, 28), mat);
    r1.rotation.x = Math.PI / 2 + 0.35;
    r1.position.y = 1.05;
    const r2 = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.035, 8, 28), makeToonMat('#fef08a', { emissive: '#facc15', emissiveInt: 0.9 }));
    r2.rotation.x = Math.PI / 2 - 0.35;
    r2.rotation.y = 0.5;
    r2.position.y = 1.15;
    aura.add(r1, r2);
  } else if (id === 'leg_phoenix') {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.0, 0.06, 8, 28),
      makeToonMat('#ef4444', { emissive: '#f97316', emissiveInt: 0.95 })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.3;
    aura.add(ring);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const ember = new THREE.Mesh(
        new THREE.ConeGeometry(0.11, 0.36, 6),
        makeToonMat(i % 2 === 0 ? '#f97316' : '#fef08a', { emissive: '#ef4444', emissiveInt: 0.85 })
      );
      ember.position.set(Math.cos(a) * 1.05, 0.7 + (i % 3) * 0.35, Math.sin(a) * 1.05);
      aura.add(ember);
    }
  } else if (id === 'leg_cosmic') {
    const r1 = new THREE.Mesh(
      new THREE.TorusGeometry(1.18, 0.055, 10, 32),
      makeToonMat('#a855f7', { emissive: '#a855f7', emissiveInt: 0.9 })
    );
    r1.rotation.x = Math.PI / 2 + 0.25;
    r1.position.y = 1.1;
    const r2 = new THREE.Mesh(
      new THREE.TorusGeometry(1.32, 0.04, 10, 32),
      makeToonMat('#06b6d4', { emissive: '#06b6d4', emissiveInt: 0.9 })
    );
    r2.rotation.x = Math.PI / 2 - 0.35;
    r2.position.y = 1.15;
    aura.add(r1, r2);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const orb = new THREE.Mesh(
        new THREE.SphereGeometry(0.11, 10, 10),
        makeToonMat('#fbbf24', { emissive: '#fbbf24', emissiveInt: 0.95 })
      );
      orb.position.set(Math.cos(a) * 1.25, 1.35 + (i % 2) * 0.4, Math.sin(a) * 1.25);
      aura.add(orb);
    }
  }
}

export function buildDinoModel(
  loadout: Partial<UserLoadout> | null | undefined,
  catalogMap?: Map<string, CatalogItem>
): DinoRig {
  const speciesId = loadout?.species_id || 'species_classic_green';
  const preset = SPECIES_PRESETS[speciesId] || SPECIES_PRESETS.species_classic_green;

  // Color priority: explicit custom colors > color palette preset > species default
  const colorPreset = loadout?.color_preset_id && catalogMap?.get(loadout.color_preset_id);
  const primaryHex = loadout?.custom_primary || (colorPreset ? colorPreset.primary_color : null) || preset.primary;
  const bellyHex = loadout?.custom_belly || (colorPreset ? colorPreset.secondary_color : null) || preset.belly;
  const accentHex = loadout?.custom_accent || (colorPreset ? colorPreset.accent_color : null) || preset.accent;

  const bodyMat = makeToonMat(primaryHex, preset);
  const bellyMat = makeToonMat(bellyHex, { rough: 0.55, metal: preset.metal ? preset.metal * 0.4 : 0.04 });
  const accentMat = makeToonMat(accentHex, {
    rough: preset.rough ?? 0.35,
    metal: preset.metal ?? 0.1,
    emissive: preset.emissive,
    emissiveInt: preset.emissiveInt,
  });

  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  bodyPivot.position.y = 0.85;
  root.add(bodyPivot);

  // Cute rounded torso
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.58, 18, 16), bodyMat);
  torso.scale.set(0.96, 1.05, 1.12);
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyPivot.add(torso);

  // Soft cream belly patch
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.45, 14, 14), bellyMat);
  belly.position.set(0, -0.06, 0.28);
  belly.scale.set(0.88, 0.96, 0.72);
  bodyPivot.add(belly);

  // Dorsal spine spikes (cute triangles down the back)
  for (let i = 0; i < 4; i++) {
    const spike = new THREE.Mesh(
      speciesId === 'species_ice' ? new THREE.OctahedronGeometry(0.14, 0) : new THREE.ConeGeometry(0.12, 0.28, 7),
      accentMat
    );
    spike.position.set(0, 0.48 - i * 0.22, -0.32 - i * 0.18);
    spike.rotation.x = -0.95;
    spike.castShadow = true;
    bodyPivot.add(spike);
  }

  // Head group
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.78, 0.26);
  bodyPivot.add(headGroup);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.46, 18, 16), bodyMat);
  cranium.scale.set(0.98, 0.94, 1.06);
  cranium.castShadow = true;
  headGroup.add(cranium);

  // Rounded snout
  const snout = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.34, 0.52), bodyMat);
  snout.position.set(0, -0.08, 0.4);
  snout.castShadow = true;
  headGroup.add(snout);

  // Snout rounded tip
  const snoutTip = new THREE.Mesh(new THREE.SphereGeometry(0.31, 14, 12), bodyMat);
  snoutTip.scale.set(1, 0.56, 0.65);
  snoutTip.position.set(0, -0.08, 0.62);
  headGroup.add(snoutTip);

  // Cute nostrils
  const darkMat = makeToonMat('#0f172a', { rough: 0.4 });
  [-0.12, 0.12].forEach((x) => {
    const n = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), darkMat);
    n.position.set(x, 0.02, 0.74);
    headGroup.add(n);
  });

  // Big glossy expressive eyes
  const eyeWhiteMat = makeToonMat('#ffffff', { rough: 0.15 });
  const pupilColor = speciesId === 'species_robot' ? '#22d3ee' : '#111827';
  const pupilMat = makeToonMat(pupilColor, {
    rough: 0.1,
    emissive: speciesId === 'species_robot' ? '#06b6d4' : undefined,
    emissiveInt: speciesId === 'species_robot' ? 0.9 : 0,
  });
  const eyelids: THREE.Mesh[] = [];
  [-0.24, 0.24].forEach((x) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 12), eyeWhiteMat);
    eye.position.set(x, 0.14, 0.38);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 10), pupilMat);
    pupil.position.set(x * 1.04, 0.14, 0.48);
    const shine = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), eyeWhiteMat);
    shine.position.set(x * 1.04 + 0.03, 0.17, 0.55);
    const lid = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), bodyMat);
    lid.position.set(x, 0.14, 0.39);
    lid.scale.set(1, 0.05, 1);
    headGroup.add(eye, pupil, shine, lid);
    eyelids.push(lid);
  });

  // Cute rosy cheeks
  const cheekMat = makeToonMat('#fb7185', { transparent: true, opacity: 0.45, rough: 0.6 });
  [-0.32, 0.32].forEach((x) => {
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 10), cheekMat);
    cheek.scale.set(1, 0.65, 0.4);
    cheek.position.set(x, -0.02, 0.42);
    headGroup.add(cheek);
  });

  // Tail
  const tailGroup = new THREE.Group();
  tailGroup.position.set(0, -0.1, -0.5);
  bodyPivot.add(tailGroup);
  const tail1 = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.92, 12), bodyMat);
  tail1.rotation.x = -Math.PI * 0.55;
  tail1.position.set(0, 0.02, -0.35);
  tail1.castShadow = true;
  tailGroup.add(tail1);

  // Legs
  const makeLeg = (side: number) => {
    const lg = new THREE.Group();
    lg.position.set(side * 0.32, -0.32, 0.02);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.14, 0.46, 12), bodyMat);
    thigh.position.y = -0.18;
    thigh.castShadow = true;
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.42), accentMat);
    foot.position.set(0, -0.45, 0.08);
    foot.castShadow = true;
    lg.add(thigh, foot);
    return lg;
  };
  const legL = makeLeg(-1);
  const legR = makeLeg(1);
  bodyPivot.add(legL, legR);

  // Tiny adorable arms
  const makeArm = (side: number) => {
    const ag = new THREE.Group();
    ag.position.set(side * 0.48, 0.14, 0.25);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.36), bodyMat);
    arm.position.set(0, -0.04, 0.14);
    arm.castShadow = true;
    ag.add(arm);
    return ag;
  };
  const armL = makeArm(-1);
  const armR = makeArm(1);
  bodyPivot.add(armL, armR);

  // Attach equipped accessories!
  const wings: THREE.Object3D[] = [];
  const auraGroup = new THREE.Group();
  root.add(auraGroup);

  if (loadout?.hair_id) addHairAccessory(headGroup, loadout.hair_id);
  if (loadout?.hat_id) addHatAccessory(headGroup, loadout.hat_id);
  if (loadout?.mask_id) addMaskAccessory(headGroup, loadout.mask_id);
  if (loadout?.glasses_id) addGlassesAccessory(headGroup, loadout.glasses_id);
  if (loadout?.neck_id) addNeckAccessory(bodyPivot, loadout.neck_id);
  if (loadout?.back_id) addBackAccessory(bodyPivot, loadout.back_id, wings);
  if (loadout?.costume_id) addCostumeAccessory(bodyPivot, loadout.costume_id);
  if (loadout?.legendary_id) addLegendaryAura(auraGroup, loadout.legendary_id);

  let blinkTimer = 1.6 + Math.random() * 2.5;
  let blinking = 0;

  const updateAnimation: DinoRig['updateAnimation'] = (t, dt, { mode, speed }) => {
    // Blinking
    blinkTimer -= dt;
    if (blinkTimer <= 0) {
      blinking = 0.14;
      blinkTimer = 2.0 + Math.random() * 3.2;
    }
    if (blinking > 0) {
      blinking -= dt;
      eyelids.forEach((l) => (l.scale.y = 1.08));
    } else {
      eyelids.forEach((l) => (l.scale.y = 0.04));
    }

    // Orbit aura
    if (auraGroup.children.length > 0) {
      auraGroup.rotation.y += dt * 1.4;
      auraGroup.position.y = Math.sin(t * 2.8) * 0.08;
    }

    if (mode === 'idle') {
      bodyPivot.position.y = 0.85 + Math.sin(t * 2.6) * 0.06;
      bodyPivot.rotation.x = Math.sin(t * 1.3) * 0.03;
      bodyPivot.scale.set(1, 1, 1);
      headGroup.rotation.y = Math.sin(t * 1.1) * 0.18;
      headGroup.rotation.x = Math.sin(t * 2.0) * 0.05;
      tailGroup.rotation.y = Math.sin(t * 3.2) * 0.25;
      legL.rotation.x = 0;
      legR.rotation.x = 0;
      armL.rotation.x = Math.sin(t * 2.6) * 0.16;
      armR.rotation.x = -Math.sin(t * 2.6) * 0.16;
      wings.forEach((w, i) => {
        w.rotation.y = (i === 0 ? -1 : 1) * (0.18 + Math.sin(t * 3.5) * 0.15);
      });
    } else if (mode === 'run') {
      const freq = Math.min(20, 8.5 + speed * 0.35);
      const stride = Math.sin(t * freq);
      bodyPivot.position.y = 0.85 + Math.abs(stride) * 0.14;
      bodyPivot.rotation.x = 0.12;
      bodyPivot.scale.set(1, 1, 1);
      headGroup.rotation.y = 0;
      headGroup.rotation.x = -0.05 + Math.sin(t * freq * 2) * 0.04;
      tailGroup.rotation.y = Math.sin(t * freq * 0.5) * 0.2;
      legL.rotation.x = stride * 0.9;
      legR.rotation.x = -stride * 0.9;
      armL.rotation.x = -stride * 0.4;
      armR.rotation.x = stride * 0.4;
      wings.forEach((w, i) => {
        w.rotation.y = (i === 0 ? -1 : 1) * (0.25 + Math.sin(t * 12) * 0.3);
      });
    } else if (mode === 'jump') {
      bodyPivot.position.y = 0.88;
      bodyPivot.rotation.x = -0.14;
      bodyPivot.scale.set(0.95, 1.07, 0.95);
      headGroup.rotation.x = -0.12;
      tailGroup.rotation.y = 0;
      legL.rotation.x = 0.45;
      legR.rotation.x = -0.35;
      armL.rotation.x = -0.5;
      armR.rotation.x = -0.5;
      wings.forEach((w, i) => {
        w.rotation.y = (i === 0 ? -1 : 1) * (0.1 + Math.sin(t * 18) * 0.45);
      });
    } else if (mode === 'duck') {
      bodyPivot.position.y = 0.52;
      bodyPivot.rotation.x = 0.45;
      bodyPivot.scale.set(1.12, 0.72, 1.12);
      headGroup.rotation.x = -0.25;
      const stride = Math.sin(t * 16);
      legL.rotation.x = stride * 0.65;
      legR.rotation.x = -stride * 0.65;
      armL.rotation.x = 0.4;
      armR.rotation.x = 0.4;
    } else if (mode === 'crash') {
      bodyPivot.position.y = 0.72;
      bodyPivot.rotation.x = -0.55;
      bodyPivot.rotation.z = 0.32;
      headGroup.rotation.x = -0.35;
      legL.rotation.x = -0.5;
      legR.rotation.x = 0.6;
    }
  };

  const dispose = () => {
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
      const mat = (obj as THREE.Mesh).material;
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
      else if (mat) mat.dispose();
    });
  };

  return { root, bodyPivot, headGroup, tailGroup, legL, legR, armL, armR, eyelids, auraGroup, wings, dispose, updateAnimation };
}
