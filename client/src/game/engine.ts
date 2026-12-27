import * as THREE from 'three';
import { CatalogItem, GraphicsQuality, RoomPlayer, UserLoadout } from '../types/game';
import { buildDinoModel, DinoRig } from './dinoModel';
import { buildWorld, GameWorld } from './world';
import { createObstacleMesh, createSeededRng, ObstacleInstance, ObstacleKind } from './obstacles';
import { sfx } from '../lib/sound';

export type EngineMode = 'lobby' | 'customize' | 'play';

export interface HudSnapshot {
  score: number;
  distance: number;
  speed: number;
  obstaclesPassed: number;
  streak: number;
  maxStreak: number;
  coinsEarnedPreview: number;
  alive: boolean;
}

export interface NameTagScreenPos {
  userId: number;
  username: string;
  x: number;
  y: number;
  score: number;
  alive: boolean;
  visible: boolean;
  isSelf: boolean;
}

interface Particle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

interface RivalState {
  rig: DinoRig;
  targetY: number;
  currentY: number;
  ducking: boolean;
  alive: boolean;
  score: number;
  username: string;
  laneX: number;
}

const GRAVITY = -36;
const JUMP_VELOCITY = 14.4;
const FAST_FALL_ACCEL = -48;
const BASE_SPEED = 15.5;
const MAX_SPEED = 36.0;

export class DinoGameEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private world: GameWorld;
  private heroDino: DinoRig;
  private catalogMap = new Map<string, CatalogItem>();

  private mode: EngineMode = 'lobby';
  private paused = false;
  private rafId: number | null = null;
  private lastFrameTime = 0;
  private elapsedTime = 0;

  // Runner physics state
  private running = false;
  private alive = true;
  private y = 0;
  private vy = 0;
  private ducking = false;
  private jumpBufferTimer = 0;
  private coyoteTimer = 0;
  private speed = BASE_SPEED;
  private distance = 0;
  private runElapsedSec = 0;
  private score = 0;
  private lastMilestone = 0;
  private obstaclesPassed = 0;
  private streak = 0;
  private maxStreak = 0;
  private jumpCount = 0;
  private dustTimer = 0;
  private screenShake = 0;

  // Seeded obstacles
  private rng = createSeededRng(42);
  private obstacles: ObstacleInstance[] = [];
  private nextObstacleId = 1;
  private spawnTimer = 0;

  // Particles
  private particles: Particle[] = [];
  private particleGeo = new THREE.SphereGeometry(0.12, 6, 6);

  // Multiplayer rivals
  private rivals = new Map<number, RivalState>();
  private selfUserId = 0;
  private selfUsername = '';

  // Customize orbit drag
  private orbitAngle = 0.42;
  private isDragging = false;
  private lastDragX = 0;

  // Throttling callbacks
  private lastHudPush = 0;
  private lastNetPush = 0;
  private resizeObserver: ResizeObserver;

  // Callbacks
  public onHudUpdate?: (snap: HudSnapshot) => void;
  public onMilestone?: (coins: number) => void;
  public onCrash?: (finalSnap: HudSnapshot & { jumpCount: number }) => void;
  public onNetState?: (state: {
    y: number;
    ducking: boolean;
    score: number;
    distance: number;
    obstaclesPassed: number;
    maxStreak: number;
    speed: number;
  }) => void;
  public onNameTags?: (tags: NameTagScreenPos[]) => void;

  constructor(container: HTMLElement, quality: GraphicsQuality = 'high') {
    this.container = container;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#7dd3fc');
    this.scene.fog = new THREE.Fog('#bae6fd', 42, 132);

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(52, w / h, 0.1, 220);

    this.renderer = new THREE.WebGLRenderer({
      antialias: quality !== 'low',
      powerPreference: 'high-performance',
    });
    this.applyQuality(quality);
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = quality !== 'low';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    container.appendChild(this.renderer.domElement);

    // Rich sunlit 3-point lighting
    const hemi = new THREE.HemisphereLight('#e0f2fe', '#f59e0b', 0.95);
    this.scene.add(hemi);

    const sunLight = new THREE.DirectionalLight('#fffbeb', 1.45);
    sunLight.position.set(16, 26, -12);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(1024, 1024);
    sunLight.shadow.camera.near = 2;
    sunLight.shadow.camera.far = 90;
    const d = 18;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0005;
    this.scene.add(sunLight);

    const rim = new THREE.DirectionalLight('#38bdf8', 0.45);
    rim.position.set(-14, 10, 22);
    this.scene.add(rim);

    // Build world & default hero dino
    this.world = buildWorld();
    this.scene.add(this.world.group);

    this.heroDino = buildDinoModel(null, this.catalogMap);
    this.scene.add(this.heroDino.root);

    // Pointer drag rotation for customize mode
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);

    this.lastFrameTime = performance.now();
    this.loop(this.lastFrameTime);
  }

  public applyQuality(quality: GraphicsQuality) {
    const dpr = window.devicePixelRatio || 1;
    if (quality === 'low') {
      this.renderer.setPixelRatio(Math.min(dpr, 1));
      this.renderer.shadowMap.enabled = false;
    } else if (quality === 'medium') {
      this.renderer.setPixelRatio(Math.min(dpr, 1.5));
      this.renderer.shadowMap.enabled = true;
    } else {
      this.renderer.setPixelRatio(Math.min(dpr, 2));
      this.renderer.shadowMap.enabled = true;
    }
  }

  public setCatalog(items: CatalogItem[]) {
    this.catalogMap = new Map(items.map((i) => [i.id, i]));
  }

  public setSelfIdentity(userId: number, username: string) {
    this.selfUserId = userId;
    this.selfUsername = username;
  }

  public updateHeroLoadout(loadout: Partial<UserLoadout> | null | undefined) {
    const prevPos = this.heroDino.root.position.clone();
    const prevRot = this.heroDino.root.rotation.clone();
    this.scene.remove(this.heroDino.root);
    this.heroDino.dispose();

    this.heroDino = buildDinoModel(loadout, this.catalogMap);
    this.heroDino.root.position.copy(prevPos);
    this.heroDino.root.rotation.copy(prevRot);
    this.scene.add(this.heroDino.root);
  }

  public setMode(mode: EngineMode) {
    this.mode = mode;
    if (mode !== 'play') {
      this.running = false;
      this.paused = false;
      this.clearObstacles();
      this.y = 0;
      this.vy = 0;
      this.ducking = false;
      this.heroDino.root.position.set(0, 0, 0);
      this.heroDino.bodyPivot.rotation.z = 0;
      if (mode === 'lobby') {
        this.clearRivals();
        this.orbitAngle = 0.35;
      }
    }
  }

  public setPaused(paused: boolean) {
    this.paused = paused;
  }

  public startRun(seed: number, rivalsList: RoomPlayer[] = []) {
    this.mode = 'play';
    this.paused = false;
    this.running = true;
    this.alive = true;
    this.y = 0;
    this.vy = 0;
    this.ducking = false;
    this.jumpBufferTimer = 0;
    this.coyoteTimer = 0;
    this.speed = BASE_SPEED;
    this.distance = 0;
    this.runElapsedSec = 0;
    this.score = 0;
    this.lastMilestone = 0;
    this.obstaclesPassed = 0;
    this.streak = 0;
    this.maxStreak = 0;
    this.jumpCount = 0;
    this.screenShake = 0;

    this.rng = createSeededRng(seed);
    this.clearObstacles();
    this.spawnTimer = 1.45;

    this.heroDino.root.position.set(0, 0, 0);
    this.heroDino.root.rotation.set(0, 0, 0);
    this.heroDino.bodyPivot.rotation.z = 0;

    this.syncRivals(rivalsList);
    this.pushHud(true);
  }

  public syncRivals(players: RoomPlayer[]) {
    const others = players.filter((p) => p.userId !== this.selfUserId);
    const activeIds = new Set(others.map((p) => p.userId));

    // Remove departed rivals
    for (const [uid, st] of this.rivals.entries()) {
      if (!activeIds.has(uid)) {
        this.scene.remove(st.rig.root);
        st.rig.dispose();
        this.rivals.delete(uid);
      }
    }

    // Lane offsets symmetrically flanking the hero so you can see everyone cleanly!
    const offsets = [-1.85, 1.85, -2.75, 2.75, -0.95, 0.95, -3.1];
    others.forEach((p, idx) => {
      if (!this.rivals.has(p.userId)) {
        const rig = buildDinoModel(p.loadout, this.catalogMap);
        // Slightly translucent ghosts so player's own dino stays crystal clear
        rig.root.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const mat = (obj as THREE.Mesh).material as THREE.MeshStandardMaterial;
            if (mat) {
              mat.transparent = true;
              mat.opacity = 0.72;
            }
          }
        });
        const laneX = offsets[idx % offsets.length];
        rig.root.position.set(laneX, p.y || 0, -0.6 - (idx % 3) * 0.45);
        this.scene.add(rig.root);
        this.rivals.set(p.userId, {
          rig,
          targetY: p.y || 0,
          currentY: p.y || 0,
          ducking: p.ducking,
          alive: p.alive,
          score: p.score || 0,
          username: p.username,
          laneX,
        });
      } else {
        const st = this.rivals.get(p.userId)!;
        st.targetY = p.y || 0;
        st.ducking = p.ducking;
        st.alive = p.alive;
        st.score = p.score || 0;
        st.username = p.username;
      }
    });
  }

  public updateRivalState(data: { userId: number; y: number; ducking: boolean; score: number; alive: boolean }) {
    const st = this.rivals.get(data.userId);
    if (!st) return;
    st.targetY = data.y;
    st.ducking = data.ducking;
    st.score = data.score;
    st.alive = data.alive;
  }

  public clearRivals() {
    for (const st of this.rivals.values()) {
      this.scene.remove(st.rig.root);
      st.rig.dispose();
    }
    this.rivals.clear();
  }

  public clearObstacles() {
    for (const ob of this.obstacles) {
      this.scene.remove(ob.mesh);
    }
    this.obstacles = [];
  }

  public triggerJump() {
    if (this.mode !== 'play' || !this.running || !this.alive || this.paused) return;
    this.jumpBufferTimer = 0.14;
  }

  public setDucking(active: boolean) {
    if (this.mode !== 'play' || !this.running || !this.alive) {
      this.ducking = false;
      return;
    }
    if (active && !this.ducking) {
      sfx.duck();
    }
    this.ducking = active;
  }

  private spawnParticles(pos: THREE.Vector3, color: string, count: number, spread = 4, speedUp = 4) {
    const mat = new THREE.MeshBasicMaterial({ color });
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(this.particleGeo, mat);
      mesh.position.copy(pos);
      const scale = 0.5 + Math.random() * 1.1;
      mesh.scale.setScalar(scale);
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * spread,
          Math.random() * speedUp + 1.2,
          (Math.random() - 0.5) * spread
        ),
        life: 0,
        maxLife: 0.4 + Math.random() * 0.35,
      });
    }
  }

  private pickObstacleKind(): ObstacleKind {
    const r = this.rng();
    // Gradually introduce trickier obstacles as speed/score grows
    const allowBirds = this.runElapsedSec >= 8;
    const allowPits = this.runElapsedSec >= 5;
    if (allowBirds && r > 0.78) {
      return this.rng() > 0.45 ? 'bird_low' : 'bird_high';
    }
    if (allowPits && r > 0.62 && r <= 0.78) {
      return 'pit';
    }
    if (r > 0.42) return 'rock';
    if (r > 0.22 && this.runElapsedSec >= 4) return 'cactus_cluster';
    return 'cactus_small';
  }

  private spawnObstacle() {
    const kind = this.pickObstacleKind();
    const ob = createObstacleMesh(kind, this.nextObstacleId++, 76);
    this.scene.add(ob.mesh);
    this.obstacles.push(ob);
  }

  private checkCollision(ob: ObstacleInstance): boolean {
    // Player hitbox (forgiving for fun arcade feel!)
    const pHalfX = 0.36;
    const pHalfZ = 0.36;
    const pBottom = this.y + 0.08;
    const pTop = this.y + (this.ducking ? 0.96 : 1.72);

    const oHalfX = ob.width * 0.42;
    const oHalfZ = ob.depth * 0.42;

    const overlapZ = Math.abs(ob.z) < pHalfZ + oHalfZ;
    if (!overlapZ) return false;

    if (ob.kind === 'pit') {
      // Fall into pit if player isn't jumping high enough over the gap
      return this.y < 0.24 && Math.abs(ob.z) < ob.depth * 0.38;
    }

    const overlapX = Math.abs(0) < pHalfX + oHalfX;
    if (!overlapX) return false;

    const oBottom = ob.yBase;
    const oTop = ob.yBase + ob.height * 0.88;
    return pTop > oBottom && pBottom < oTop;
  }

  private pushHud(force = false) {
    const now = performance.now();
    if (!force && now - this.lastHudPush < 80) return;
    this.lastHudPush = now;
    this.onHudUpdate?.({
      score: Math.floor(this.score),
      distance: Math.floor(this.distance),
      speed: Math.round(this.speed * 10) / 10,
      obstaclesPassed: this.obstaclesPassed,
      streak: this.streak,
      maxStreak: this.maxStreak,
      coinsEarnedPreview: Math.floor(Math.floor(this.score) / 50) * 50,
      alive: this.alive,
    });
  }

  private updateCamera(dt: number) {
    if (this.mode === 'lobby') {
      const targetPos = new THREE.Vector3(Math.sin(this.elapsedTime * 0.16) * 2.2 + 2.1, 2.7, -5.6);
      this.camera.position.lerp(targetPos, Math.min(1, dt * 3));
      this.camera.lookAt(0, 1.3, 0);
    } else if (this.mode === 'customize') {
      const dist = 4.6;
      const targetPos = new THREE.Vector3(Math.sin(this.orbitAngle) * dist, 2.1, -Math.cos(this.orbitAngle) * dist);
      this.camera.position.lerp(targetPos, Math.min(1, dt * 8));
      this.camera.lookAt(0, 1.25, 0);
    } else {
      // Dynamic chase camera showing the track ahead clearly (slightly angled 3D runner view!)
      const shakeX = this.screenShake > 0 ? (Math.random() - 0.5) * this.screenShake * 0.6 : 0;
      const shakeY = this.screenShake > 0 ? (Math.random() - 0.5) * this.screenShake * 0.6 : 0;
      this.screenShake = Math.max(0, this.screenShake - dt * 2.8);

      const targetPos = new THREE.Vector3(3.15 + shakeX, 4.15 + this.y * 0.18 + shakeY, -7.2);
      this.camera.position.lerp(targetPos, Math.min(1, dt * 7));
      this.camera.lookAt(0.0, 1.15 + this.y * 0.1, 7.8);
    }
  }

  private projectNameTags() {
    if (!this.onNameTags || this.mode !== 'play' || this.rivals.size === 0) {
      if (this.onNameTags && this.rivals.size === 0) this.onNameTags([]);
      return;
    }
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    const tags: NameTagScreenPos[] = [];
    const proj = new THREE.Vector3();

    const pushTag = (userId: number, username: string, root: THREE.Group, score: number, alive: boolean, isSelf: boolean) => {
      proj.copy(root.position);
      proj.y += 2.65;
      proj.project(this.camera);
      const visible = proj.z > 0 && proj.z < 1;
      tags.push({
        userId,
        username,
        x: (proj.x * 0.5 + 0.5) * width,
        y: (-proj.y * 0.5 + 0.5) * height,
        score: Math.floor(score),
        alive,
        visible,
        isSelf,
      });
    };

    if (this.selfUserId) {
      pushTag(this.selfUserId, this.selfUsername, this.heroDino.root, this.score, this.alive, true);
    }
    for (const [uid, st] of this.rivals.entries()) {
      pushTag(uid, st.username, st.rig.root, st.score, st.alive, false);
    }
    this.onNameTags(tags);
  }

  private loop = (now: number) => {
    this.rafId = requestAnimationFrame(this.loop);
    const rawDt = (now - this.lastFrameTime) / 1000;
    this.lastFrameTime = now;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));

    if (!this.paused) {
      this.elapsedTime += dt;
      this.update(dt, now);
    }

    this.renderer.render(this.scene, this.camera);
  };

  private update(dt: number, now: number) {
    if (this.mode === 'lobby' || this.mode === 'customize') {
      this.world.update(dt, 4.5, this.elapsedTime);
      this.heroDino.root.position.set(0, 0, 0);
      this.heroDino.root.rotation.y = this.mode === 'lobby' ? Math.PI + Math.sin(this.elapsedTime * 0.4) * 0.25 : Math.PI;
      this.heroDino.updateAnimation(this.elapsedTime, dt, { mode: 'idle', speed: 0 });
      this.updateCamera(dt);
      this.updateParticles(dt);
      return;
    }

    // Active play mode
    if (this.running && this.alive) {
      this.runElapsedSec += dt;
      // Economy Rule: 1 point per second survived!
      this.score = this.runElapsedSec;

      // Coin milestone burst every 50 points (+50 COIN visual notification)
      const currentMilestone = Math.floor(Math.floor(this.score) / 50) * 50;
      if (currentMilestone >= 50 && currentMilestone > this.lastMilestone) {
        this.lastMilestone = currentMilestone;
        sfx.coinMilestone();
        this.spawnParticles(new THREE.Vector3(0, 2.2, 0), '#fbbf24', 18, 6, 7);
        this.onMilestone?.(50);
      }

      // Smooth progressive speed ramp
      this.speed = Math.min(MAX_SPEED, BASE_SPEED + this.runElapsedSec * 0.22);
      this.distance += this.speed * dt;

      // World scroll
      this.world.update(dt, this.speed, this.elapsedTime);

      // Jump buffering & coyote time for ultra-responsive controls
      if (this.y <= 0.001) {
        this.coyoteTimer = 0.09;
      } else {
        this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
      }

      if (this.jumpBufferTimer > 0) {
        this.jumpBufferTimer -= dt;
        if (this.coyoteTimer > 0) {
          this.vy = JUMP_VELOCITY;
          this.coyoteTimer = 0;
          this.jumpBufferTimer = 0;
          this.jumpCount += 1;
          sfx.jump();
          this.spawnParticles(new THREE.Vector3(0, 0.1, -0.2), '#fde68a', 6, 2.8, 2.5);
        }
      }

      // Vertical physics
      const gravity = this.ducking && this.y > 0 ? GRAVITY + FAST_FALL_ACCEL : GRAVITY;
      this.vy += gravity * dt;
      this.y += this.vy * dt;
      if (this.y <= 0) {
        if (this.vy < -10) {
          this.spawnParticles(new THREE.Vector3(0, 0.1, 0), '#f59e0b', 5, 2.4, 1.8);
        }
        this.y = 0;
        this.vy = 0;
      }

      // Running dust trail
      if (this.y === 0) {
        this.dustTimer -= dt;
        if (this.dustTimer <= 0) {
          this.dustTimer = 0.1;
          this.spawnParticles(new THREE.Vector3((Math.random() - 0.5) * 0.4, 0.08, -0.5), '#fde68a', 1, 1.2, 1.2);
        }
      }

      this.heroDino.root.position.set(0, this.y, 0);
      this.heroDino.root.rotation.y = 0;
      const animMode = this.y > 0.05 ? 'jump' : this.ducking ? 'duck' : 'run';
      this.heroDino.updateAnimation(this.elapsedTime, dt, { mode: animMode, speed: this.speed });

      // Spawn obstacles
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this.spawnObstacle();
        // Fair minimum reaction gap that scales smoothly with speed
        const baseGap = Math.max(0.78, 1.68 - this.runElapsedSec * 0.012);
        this.spawnTimer = baseGap + this.rng() * 0.72;
      }

      // Move & test obstacles
      for (let i = this.obstacles.length - 1; i >= 0; i--) {
        const ob = this.obstacles[i];
        ob.z -= this.speed * dt;
        ob.mesh.position.z = ob.z;

        // Animate pterodactyl flapping wings
        if (ob.wingL && ob.wingR) {
          const flap = Math.sin(this.elapsedTime * 15 + ob.id) * 0.48;
          ob.wingL.rotation.z = flap;
          ob.wingR.rotation.z = -flap;
        }

        if (this.checkCollision(ob)) {
          this.handleCrash();
          break;
        }

        if (!ob.passed && ob.z < -0.95) {
          ob.passed = true;
          this.obstaclesPassed += 1;
          this.streak += 1;
          if (this.streak > this.maxStreak) this.maxStreak = this.streak;
          sfx.obstaclePass();
        }

        if (ob.z < -18) {
          this.scene.remove(ob.mesh);
          this.obstacles.splice(i, 1);
        }
      }

      // Network state broadcast (~15 Hz)
      if (this.onNetState && now - this.lastNetPush >= 66) {
        this.lastNetPush = now;
        this.onNetState({
          y: Math.round(this.y * 100) / 100,
          ducking: this.ducking,
          score: Math.floor(this.score),
          distance: Math.floor(this.distance),
          obstaclesPassed: this.obstaclesPassed,
          maxStreak: this.maxStreak,
          speed: Math.round(this.speed * 10) / 10,
        });
      }

      this.pushHud(false);
    } else if (!this.alive) {
      this.heroDino.updateAnimation(this.elapsedTime, dt, { mode: 'crash', speed: 0 });
      this.world.update(dt, 0, this.elapsedTime);
    }

    // Animate multiplayer rivals smoothly
    for (const st of this.rivals.values()) {
      st.currentY += (st.targetY - st.currentY) * Math.min(1, dt * 14);
      st.rig.root.position.y = st.currentY;
      st.rig.root.position.x = st.laneX;
      st.rig.root.rotation.y = 0;
      const mode = !st.alive ? 'crash' : st.currentY > 0.08 ? 'jump' : st.ducking ? 'duck' : 'run';
      st.rig.updateAnimation(this.elapsedTime, dt, { mode, speed: this.speed });
      if (!st.alive) {
        st.rig.root.position.z = Math.max(-12, st.rig.root.position.z - dt * 6);
      }
    }

    this.updateParticles(dt);
    this.updateCamera(dt);
    this.projectNameTags();
  }

  private handleCrash() {
    this.alive = false;
    this.running = false;
    this.screenShake = 1.0;
    sfx.crash();
    this.spawnParticles(new THREE.Vector3(0, this.y + 1.0, 0.2), '#ef4444', 22, 8, 7);
    this.spawnParticles(new THREE.Vector3(0, this.y + 0.8, 0.2), '#fde047', 12, 6, 5);
    const snap: HudSnapshot & { jumpCount: number } = {
      score: Math.floor(this.score),
      distance: Math.floor(this.distance),
      speed: Math.round(this.speed * 10) / 10,
      obstaclesPassed: this.obstaclesPassed,
      streak: this.streak,
      maxStreak: this.maxStreak,
      coinsEarnedPreview: Math.floor(Math.floor(this.score) / 50) * 50,
      alive: false,
      jumpCount: this.jumpCount,
    };
    this.pushHud(true);
    this.onCrash?.(snap);
  }

  private updateParticles(dt: number) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.scene.remove(p.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      p.vel.y -= 14 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      const t = 1 - p.life / p.maxLife;
      p.mesh.scale.setScalar(t);
    }
  }

  private handlePointerDown = (e: PointerEvent) => {
    if (this.mode !== 'customize') return;
    this.isDragging = true;
    this.lastDragX = e.clientX;
  };

  private handlePointerMove = (e: PointerEvent) => {
    if (!this.isDragging || this.mode !== 'customize') return;
    const dx = e.clientX - this.lastDragX;
    this.lastDragX = e.clientX;
    this.orbitAngle -= dx * 0.012;
  };

  private handlePointerUp = () => {
    this.isDragging = false;
  };

  public resize() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  public dispose() {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    this.clearObstacles();
    this.clearRivals();
    this.heroDino.dispose();
    this.world.dispose();
    this.particleGeo.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
