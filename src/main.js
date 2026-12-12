
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneModel } from 'three/addons/utils/SkeletonUtils.js';
import { LEADERS } from './roster.js';
import * as SFX from './audio.js';
import './style.css';
window.addEventListener('error', function(e){ console.error('ARENA_ERR:: ' + (e.error && e.error.stack ? e.error.stack : e.message)); });

const BASE_URL = import.meta.env.BASE_URL || './';
const DEMO = new URLSearchParams(location.search).has('demo');
const URLP = new URLSearchParams(location.search);
const DEMO_TARGET = parseInt(URLP.get('target') || '0', 10);
const TIME_SCALE = Math.min(6, Math.max(1, parseFloat(URLP.get('ts') || '1') || 1));
const TARGET_DEFAULT = 15;
const MODEL_YAW = Math.PI;
const WEAPON_RX = -Math.PI / 2;
const VIEW_POS = new THREE.Vector3(0.32, -0.29, -0.6);
const BOT_WEAPON_POS = new THREE.Vector3(0.0, -0.06, 0.02);
const GRAV = 20;
const EYE = 1.62;

const els = {};
['hud','menu','pause','end','play-btn','cards','killfeed','scoreboard','healthbar','shieldbar','healthnum','hud-leader','ammo-num','reload-hint','q-name','e-name','q-fill','e-fill','q-cd','e-cd','q-box','e-box','center-msg','damage-vignette','hitmarker','player-banner','winner-name','end-stats','lock-hint','resume-btn','mp-create','mp-join','mp-code','mp-status','change-btn','again-btn','end-change-btn'].forEach(function(id){ els[id] = document.getElementById(id); });

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
document.getElementById('scene').appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x8fb4d9);
scene.fog = new THREE.Fog(0x9db8d2, 55, 140);

const camera = new THREE.PerspectiveCamera(75, innerWidth / innerHeight, 0.05, 300);
camera.rotation.order = 'YXZ';
scene.add(camera);

const hemi = new THREE.HemisphereLight(0xcfe6ff, 0x5a5f52, 0.85);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff2d8, 2.2);
sun.position.set(35, 55, -25);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -55; sun.shadow.camera.right = 55;
sun.shadow.camera.top = 55; sun.shadow.camera.bottom = -55;
sun.shadow.camera.far = 160;
sun.shadow.bias = -0.0002;
sun.shadow.normalBias = 0.06;
scene.add(sun);

const raycaster = new THREE.Raycaster();
raycaster.far = 180;

let state = 'loading';
let paused = false;
let gameTime = 0;
let targetKills = TARGET_DEFAULT;
let mapGroup = null;
let mapData = { colliders: [], waypoints: [], spawns: [] };
let templates = {};
let agents = [];
let player = null;
let walls = [];
let hitMeshes = [];
let selectedLeader = 'trump';
let targetChoice = 15;
let textures = {};
let spawnIdx = 0;

const input = { fwd: false, back: false, left: false, right: false, sprint: false, mouseDown: false, ads: false, crouch: false };
const mousePos = { x: innerWidth / 2, y: innerHeight / 2 };
let yawCam = 0, pitchCam = 0, pitchKick = 0;
let bobT = 0;
let bobSm = 0, leanSm = 0, landDip = 0;

// ---------- utilidades ----------
function rand(a, b) { return a + Math.random() * (b - a); }
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function angDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}
function turnToward(cur, target, maxStep) {
  const d = angDiff(target, cur);
  return cur + clamp(d, -maxStep, maxStep);
}
function fxSet(a, k, mul, dur) { a.fx[k] = { mul: mul, until: gameTime + dur }; }
function fxMul(a, k) { const f = a.fx[k]; return f && gameTime < f.until ? f.mul : 1; }
function fxOn(a, k) { const f = a.fx[k]; return !!f && gameTime < f.until; }
function healAgent(a, amount) {
  if (!a.alive) return;
  a.hp = Math.min(a.maxHp, a.hp + amount);
  spawnBurst(a.group.position.clone().add(new THREE.Vector3(0, 1.1, 0)), 'circle', 0x59ff8a, 10, 1.6, 0.5, 0.5, -1);
}
function groundHeightAt(x, z, feetY) {
  let g = 0;
  const all = mapData.colliders.concat(walls.map(w => w.collider));
  for (const c of all) {
    if (x >= c.minX && x <= c.maxX && z >= c.minZ && z <= c.maxZ && c.top <= feetY + 0.55 && c.top > g) g = c.top;
  }
  return g;
}
function collideCircle(pos, radius, feetY) {
  const all = mapData.colliders.concat(walls.map(w => w.collider));
  for (const c of all) {
    if (feetY >= c.top - 0.3) continue;
    const cx = clamp(pos.x, c.minX, c.maxX);
    const cz = clamp(pos.z, c.minZ, c.maxZ);
    const dx = pos.x - cx, dz = pos.z - cz;
    const d2 = dx * dx + dz * dz;
    if (d2 < radius * radius) {
      if (d2 > 1e-8) {
        const d = Math.sqrt(d2);
        pos.x = cx + dx / d * radius;
        pos.z = cz + dz / d * radius;
      } else {
        const left = pos.x - c.minX, right = c.maxX - pos.x, top = pos.z - c.minZ, bot = c.maxZ - pos.z;
        const m = Math.min(left, right, top, bot);
        if (m === left) pos.x = c.minX - radius; else if (m === right) pos.x = c.maxX + radius;
        else if (m === top) pos.z = c.minZ - radius; else pos.z = c.maxZ + radius;
      }
    }
  }
  pos.x = clamp(pos.x, -29.5, 29.5);
  pos.z = clamp(pos.z, -29.5, 29.5);
}
function segHitsAABB(x1, z1, x2, z2, c) {
  let tmin = 0, tmax = 1;
  const dx = x2 - x1, dz = z2 - z1;
  if (Math.abs(dx) < 1e-9) { if (x1 < c.minX || x1 > c.maxX) return false; }
  else {
    let t1 = (c.minX - x1) / dx, t2 = (c.maxX - x1) / dx;
    if (t1 > t2) { const t = t1; t1 = t2; t2 = t; }
    tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
    if (tmin > tmax) return false;
  }
  if (Math.abs(dz) < 1e-9) { if (z1 < c.minZ || z1 > c.maxZ) return false; }
  else {
    let t1 = (c.minZ - z1) / dz, t2 = (c.maxZ - z1) / dz;
    if (t1 > t2) { const t = t1; t1 = t2; t2 = t; }
    tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
    if (tmin > tmax) return false;
  }
  return true;
}
function losBlocked(a, b) {
  for (const c of mapData.colliders) {
    if (c.top < 1.35) continue;
    if (segHitsAABB(a.x, a.z, b.x, b.z, c)) return true;
  }
  return false;
}
function showCenter(text, ms = 1800) {
  els['center-msg'].textContent = text;
  els['center-msg'].classList.add('show');
  clearTimeout(showCenter._t);
  showCenter._t = setTimeout(function(){ els['center-msg'].classList.remove('show'); }, ms);
}

// ---------- efectos ----------
const bursts = [];
const tracers = [];
const rings = [];
const flashes = [];
function spawnBurst(pos, texKey, color, count, speed, life, size, grav) {
  const tex = textures[texKey] || textures.circle;
  for (let i = 0; i < count; i++) {
    let s = bursts.find(b => !b.active);
    if (!s) {
      const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
      const spr = new THREE.Sprite(mat);
      spr.visible = false;
      scene.add(spr);
      s = { spr: spr, vel: new THREE.Vector3(), life: 0, maxLife: 1, grav: 0, active: false };
      bursts.push(s);
    }
    s.spr.material.map = tex;
    s.spr.material.color.setHex(color);
    s.spr.material.opacity = 1;
    s.spr.position.copy(pos);
    s.spr.scale.set(size, size, 1);
    s.spr.visible = true;
    const th = rand(0, Math.PI * 2), ph = rand(-0.6, 1.1), sp = rand(speed * 0.4, speed);
    s.vel.set(Math.cos(th) * Math.cos(ph), Math.sin(ph), Math.sin(th) * Math.cos(ph)).multiplyScalar(sp);
    s.life = s.maxLife = life * rand(0.6, 1.15);
    s.grav = grav;
    s.active = true;
  }
}
function spawnTracer(a, b) {
  let t = tracers.find(x => !x.active);
  if (!t) {
    const geo = new THREE.CylinderGeometry(0.008, 0.008, 1, 5, 1, true);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffd977, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.visible = false;
    scene.add(mesh);
    t = { mesh: mesh, life: 0, active: false };
    tracers.push(t);
  }
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  t.mesh.position.copy(a).addScaledVector(dir, 0.5);
  t.mesh.scale.set(1, len, 1);
  t.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  t.mesh.visible = true;
  t.life = 0.06; t.active = true;
}
function spawnRing(pos, color, maxR = 10) {
  let r = rings.find(x => !x.active);
  if (!r) {
    const geo = new THREE.RingGeometry(0.85, 1.0, 40);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.visible = false;
    scene.add(mesh);
    r = { mesh: mesh, life: 0, maxR: 10, active: false };
    rings.push(r);
  }
  r.mesh.material.color.setHex(color);
  r.mesh.position.copy(pos);
  r.mesh.position.y = Math.max(0.25, pos.y);
  r.mesh.scale.set(0.5, 0.5, 0.5);
  r.mesh.visible = true;
  r.life = 0.55; r.maxR = maxR; r.active = true;
}
function spawnFlash(muzzleObj) {
  let f = flashes.find(x => !x.active);
  if (!f) {
    const mat = new THREE.SpriteMaterial({ map: textures.flame, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const spr = new THREE.Sprite(mat);
    spr.visible = false;
    scene.add(spr);
    f = { spr: spr, life: 0, active: false };
    flashes.push(f);
  }
  muzzleObj.getWorldPosition(f.spr.position);
  const s = rand(0.35, 0.55);
  f.spr.scale.set(s, s, 1);
  f.spr.material.rotation = rand(0, Math.PI * 2);
  f.spr.visible = true;
  f.life = 0.05; f.active = true;
}
const dmgNums = [];
function spawnDamageNumber(pos, amount, head) {
  let d = dmgNums.find(function(x){ return !x.active; });
  if (!d) {
    if (dmgNums.length >= 14) return;
    const cv = document.createElement('canvas'); cv.width = 160; cv.height = 80;
    const tex = new THREE.CanvasTexture(cv);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
    const spr = new THREE.Sprite(mat); spr.scale.set(1.05, 0.52, 1); spr.visible = false;
    scene.add(spr);
    d = { spr: spr, cv: cv, tex: tex, life: 0, active: false };
    dmgNums.push(d);
  }
  const g = d.cv.getContext('2d');
  g.clearRect(0, 0, 160, 80);
  g.font = 'bold 46px Arial'; g.textAlign = 'center';
  g.shadowColor = 'rgba(0,0,0,0.85)'; g.shadowBlur = 6;
  g.fillStyle = head ? '#ff6b5b' : '#ffd23f';
  g.fillText(String(Math.round(amount)), 80, 56);
  d.tex.needsUpdate = true;
  d.spr.position.copy(pos);
  d.spr.position.x += rand(-0.25, 0.25);
  d.spr.position.y += rand(0, 0.25);
  d.spr.visible = true; d.life = 0.7; d.active = true;
}
function updateEffects(dt) {
  for (const b of bursts) {
    if (!b.active) continue;
    b.life -= dt;
    if (b.life <= 0) { b.active = false; b.spr.visible = false; continue; }
    b.vel.y += b.grav * dt;
    b.spr.position.addScaledVector(b.vel, dt);
    b.spr.material.opacity = b.life / b.maxLife;
  }
  for (const t of tracers) {
    if (!t.active) continue;
    t.life -= dt;
    if (t.life <= 0) { t.active = false; t.mesh.visible = false; continue; }
    t.mesh.material.opacity = Math.max(0, t.life / 0.06) * 0.85;
  }
  for (const r of rings) {
    if (!r.active) continue;
    r.life -= dt;
    if (r.life <= 0) { r.active = false; r.mesh.visible = false; continue; }
    const k = 1 - r.life / 0.55;
    const s = 0.5 + k * r.maxR;
    r.mesh.scale.set(s, s, s);
    r.mesh.material.opacity = 0.9 * (1 - k);
  }
  for (const f of flashes) {
    if (!f.active) continue;
    f.life -= dt;
    if (f.life <= 0) { f.active = false; f.spr.visible = false; }
  }
  for (const dn of dmgNums) {
    if (!dn.active) continue;
    dn.life -= dt;
    if (dn.life <= 0) { dn.active = false; dn.spr.visible = false; continue; }
    dn.spr.position.y += 1.15 * dt;
    dn.spr.material.opacity = clamp(dn.life / 0.7, 0, 1);
  }
  // muros temporales
  for (let i = walls.length - 1; i >= 0; i--) {
    const w = walls[i];
    if (gameTime > w.until) {
      scene.remove(w.mesh);
      walls.splice(i, 1);
    } else {
      w.mesh.material.opacity = 0.32 * clamp((w.until - gameTime) / 0.8, 0, 1);
    }
  }
}

// ---------- agentes ----------
function nameSprite(leader) {
  const cv = document.createElement('canvas');
  cv.width = 512; cv.height = 128;
  const g = cv.getContext('2d');
  g.font = 'bold 54px Arial';
  g.textAlign = 'center';
  g.shadowColor = 'rgba(0,0,0,0.9)'; g.shadowBlur = 10;
  g.fillStyle = leader.color;
  g.fillText(leader.name.toUpperCase(), 256, 62);
  g.font = 'bold 30px Arial';
  g.fillStyle = '#ffffff';
  g.fillText(leader.title.toUpperCase(), 256, 104);
  const tex = new THREE.CanvasTexture(cv);
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const spr = new THREE.Sprite(mat);
  spr.scale.set(2.6, 0.65, 1);
  spr.position.y = 2.25;
  return spr;
}

function makeWeaponRig(scale) {
  const outer = new THREE.Group();
  const inner = new THREE.Group();
  inner.rotation.x = WEAPON_RX;
  const model = cloneModel(templates.weapon.scene);
  model.scale.setScalar(scale);
  inner.add(model);
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0.72 * scale, 0);
  inner.add(muzzle);
  outer.add(inner);
  return { outer: outer, inner: inner, muzzle: muzzle };
}

function createAgent(leader) {
  const tpl = templates[leader.model];
  const model = cloneModel(tpl.scene);
  const group = new THREE.Group();
  group.add(model);
  group.scale.set(leader.bulk, leader.scale, leader.bulk);
  const agent = {
    leader: leader, isPlayerAgent: false, group: group, model: model,
    mixer: new THREE.AnimationMixer(model),
    actions: {}, curAnim: null,
    yaw: rand(0, Math.PI * 2), vy: 0, grounded: true,
    hp: leader.hp, maxHp: leader.hp, shield: 0,
    alive: true, kills: 0, deaths: 0, ult: 0, ultAnnounced: false, cdQ: 0,
    fx: {}, fireCd: 0, ammo: 30, reloadT: 0,
    shots: 0, hits: 0, muzzle: null, weaponRig: null,
    respawnT: 0, deathT: 0, stepAcc: 0, lastPos: new THREE.Vector3(), eyeH: EYE * leader.scale, hitProxy: null,
    ai: { thinkT: rand(0, 0.2), target: null, los: false, dist: 99, strafeDir: 1, strafeT: 0, burstLeft: 0, burstPause: 0, stuckT: 0, randWP: null, randWPT: 0, underFireT: -9, lastPos: new THREE.Vector3() }
  };
  tpl.clips.forEach(function(clip){
    const key = clip.name.toLowerCase();
    const act = agent.mixer.clipAction(clip);
    agent.actions[key] = act;
  });
  model.traverse(function(o){
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = false;
      o.userData.agent = agent;
      if (o.material) {
        o.material = Array.isArray(o.material) ? o.material.map(m => m.clone()) : o.material.clone();
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach(function(m){
          const nm = m.name || '';
          const doTint = leader.model === 'xbot' ? true : nm.indexOf('VanguardBody') >= 0;
          if (doTint && m.color) m.color.setHex(leader.tint);
        });
      }
      hitMeshes.push(o);
    }
  });
  const proxy = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.75, 10), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, transparent: true }));
  proxy.position.y = 0.9;
  proxy.userData.agent = agent;
  group.add(proxy);
  agent.hitProxy = proxy;
  hitMeshes.push(proxy);
  const rig = makeWeaponRig(0.8);
  agent.weaponRig = rig;
  agent.muzzle = rig.muzzle;
  let handBone = null;
  model.traverse(function(o){ if (!handBone && o.isBone && o.name.indexOf('RightHand') >= 0 && o.name.indexOf('Thumb') < 0 && o.name.indexOf('Index') < 0 && o.name.indexOf('Middle') < 0 && o.name.indexOf('Ring') < 0 && o.name.indexOf('Pinky') < 0) handBone = o; });
  if (handBone) {
    handBone.add(rig.outer);
    rig.outer.position.copy(BOT_WEAPON_POS);
  } else {
    rig.outer.position.set(0.3, 1.25, 0.2);
    group.add(rig.outer);
  }
  const spr = nameSprite(leader);
  group.add(spr);
  agent.nameSprite = spr;
  scene.add(group);
  setAnim(agent, 'idle', true);
  return agent;
}

function setAnim(a, name, instant) {
  const act = a.actions[name];
  if (!act || a.curAnim === name) return;
  const prev = a.actions[a.curAnim];
  act.reset();
  act.setEffectiveWeight(1);
  act.play();
  if (prev && !instant) act.crossFadeFrom(prev, 0.16, false);
  a.curAnim = name;
}

function eyePos(a) { return a.group.position.clone().add(new THREE.Vector3(0, a.eyeH || EYE * a.leader.scale, 0)); }
function chestPos(a) { return a.group.position.clone().add(new THREE.Vector3(0, Math.max(0.72, (a.eyeH || EYE * a.leader.scale) - 0.35), 0)); }
function fwdVec(a) { return new THREE.Vector3(Math.sin(a.yaw), 0, Math.cos(a.yaw)); }

function placeAtSpawn(a, killer) {
  const spawns = mapData.spawns;
  let best = spawns[0], bestD = -1;
  for (const s of spawns) {
    let ok = true;
    for (const o of agents) {
      if (o !== a && o.alive) {
        const d = Math.hypot(o.group.position.x - s[0], o.group.position.z - s[1]);
        if (d < 3) { ok = false; break; }
      }
    }
    if (!ok) continue;
    let score = rand(0, 4);
    if (killer) score += Math.hypot(killer.group.position.x - s[0], killer.group.position.z - s[1]);
    if (score > bestD) { bestD = score; best = s; }
  }
  a.group.position.set(best[0], 0, best[1]);
  a.group.position.y = groundHeightAt(best[0], best[1], 0);
  a.yaw = Math.atan2(-best[0], -best[1]);
  a.vy = 0;
  a.lastPos.copy(a.group.position);
}

function respawn(a, killer) {
  a.hp = a.maxHp; a.shield = 0; a.fx = {};
  a.ammo = 30; a.reloadT = 0; a.fireCd = 0; a.cdQ = 0;
  a.alive = true; a.deathT = 0;
  a.group.rotation.set(0, a.yaw + MODEL_YAW, 0);
  a.group.visible = true;
  hitMeshes.forEach(function(m){ if (m.userData.agent === a) m.visible = true; });
  if (a.weaponRig) a.weaponRig.outer.visible = true;
  placeAtSpawn(a, killer);
  if (a.vel) a.vel.set(0, 0, 0);
  fxSet(a, 'invuln', 1, 1.6);
  setAnim(a, 'idle', true);
  if (a === player) { yawCam = a.yaw + Math.PI; pitchCam = 0; }
  spawnBurst(a.group.position.clone().add(new THREE.Vector3(0, 1, 0)), 'circle', 0xffffff, 12, 2.2, 0.5, 0.6, 0);
  if (a === player) { a.model.visible = false; if (a.nameSprite) a.nameSprite.visible = false; }
}

function addFeed(att, vic, head) {
  const div = document.createElement('div');
  div.className = 'kf';
  div.innerHTML = '<b style="color:' + att.leader.color + '">' + att.leader.name + '</b> eliminó a <b style="color:' + vic.leader.color + '">' + vic.leader.name + '</b>' + (head ? ' (headshot)' : '');
  els.killfeed.prepend(div);
  while (els.killfeed.children.length > 5) els.killfeed.lastChild.remove();
  setTimeout(function(){ div.remove(); }, 4600);
}

function damageAgent(target, amount, attacker, head) {
  if (!target.alive || state !== 'playing' || paused) return;
  if (fxOn(target, 'invuln')) {
    spawnBurst(chestPos(target), 'spark', 0x66ccff, 5, 2, 0.3, 0.35, 0);
    return;
  }
  amount *= fxMul(target, 'resist');
  if (target.shield > 0) {
    const absorbed = Math.min(target.shield, amount);
    target.shield -= absorbed; amount -= absorbed;
  }
  if (amount <= 0) return;
  target.hp -= amount;
  target.ai.underFireT = gameTime;
  if (attacker && attacker !== target) {
    const before = attacker.ult;
    attacker.ult = Math.min(100, attacker.ult + amount * 0.85);
    if (attacker === player && before < 100 && attacker.ult >= 100 && !attacker.ultAnnounced) {
      attacker.ultAnnounced = true;
      showCenter('Definitiva lista — pulsa E');
      SFX.sfxUltReady();
    }
  }
  if (attacker === player) {
    els.hitmarker.className = head ? 'show head' : 'show';
    els.hitmarker.id = 'hitmarker';
    clearTimeout(damageAgent._hm);
    damageAgent._hm = setTimeout(function(){ els.hitmarker.classList.remove('show'); }, 120);
    SFX.sfxHit(head);
  }
  if (target === player) {
    els['damage-vignette'].style.opacity = 1;
    clearTimeout(damageAgent._dv);
    damageAgent._dv = setTimeout(function(){ els['damage-vignette'].style.opacity = 0; }, 180);
    SFX.sfxHurt();
  }
  spawnBurst(chestPos(target), 'spark', head ? 0xff4040 : 0xffd23f, head ? 10 : 6, 2.4, 0.35, 0.4, -3);
  if (attacker === player) spawnDamageNumber(chestPos(target), amount, head);
  if (target.hp <= 0) killAgent(target, attacker, head);
}

function killAgent(victim, attacker, head) {
  victim.alive = false;
  victim.deaths++;
  victim.respawnT = 2.4;
  victim.deathT = 0;
  if (victim === player) {
    els['player-banner'].textContent = 'Eliminado por ' + (attacker ? attacker.leader.name : '—') + ' · reapareciendo…';
  }
  if (attacker && attacker !== victim) {
    attacker.kills++;
    attacker.ult = Math.min(100, attacker.ult + 25);
    if (attacker === player) {
      SFX.sfxKill();
      els['player-banner'].textContent = '';
    }
    addFeed(attacker, victim, head);
    renderScoreboard();
    if (attacker.kills >= targetKills) endMatch(attacker);
  }
  spawnBurst(chestPos(victim), 'flame', 0xff8c3a, 16, 3, 0.6, 0.6, -2);
}

// ---------- poderes ----------
function applySlowToEnemies(a, radius, mul, dur) {
  let n = 0;
  for (const e of agents) {
    if (e === a || !e.alive) continue;
    if (e.group.position.distanceTo(a.group.position) <= radius) {
      fxSet(e, 'slow', mul, dur);
      n++;
      spawnBurst(chestPos(e), 'circle', 0x66ccff, 6, 1.6, 0.5, 0.5, 0);
    }
  }
  return n;
}
function spawnWall(a) {
  const dir = fwdVec(a);
  const pos = a.group.position.clone().addScaledVector(dir, 1.9);
  pos.y = groundHeightAt(pos.x, pos.z, a.group.position.y) + 1.15;
  const yaw = a.yaw;
  const geo = new THREE.BoxGeometry(4.4, 2.3, 0.3);
  const mat = new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.32, depthWrite: false });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.copy(pos);
  mesh.rotation.y = yaw;
  mesh.userData.wall = true;
  scene.add(mesh);
  const ex = Math.abs(Math.cos(yaw)) * 2.2 + Math.abs(Math.sin(yaw)) * 0.2;
  const ez = Math.abs(Math.sin(yaw)) * 2.2 + Math.abs(Math.cos(yaw)) * 0.2;
  const collider = { minX: pos.x - ex, maxX: pos.x + ex, minZ: pos.z - ez, maxZ: pos.z + ez, top: pos.y + 1.15 };
  walls.push({ mesh: mesh, collider: collider, until: gameTime + 4.5 });
  spawnBurst(pos.clone(), 'spark', 0xffd23f, 14, 2.4, 0.5, 0.5, 0);
}
function teleportAgent(a, dirVec) {
  const dest = a.group.position.clone().addScaledVector(dirVec, 8);
  dest.x = clamp(dest.x, -28, 28); dest.z = clamp(dest.z, -28, 28);
  spawnBurst(a.group.position.clone().add(new THREE.Vector3(0, 1, 0)), 'circle', 0xb48cff, 14, 2, 0.5, 0.6, 0);
  let px = dest.x, pz = dest.z;
  const gy = groundHeightAt(px, pz, 0);
  a.group.position.set(px, gy, pz);
  collideCircle(a.group.position, 0.45, a.group.position.y);
  if (a.vel) a.vel.set(0, 0, 0);
  spawnBurst(a.group.position.clone().add(new THREE.Vector3(0, 1, 0)), 'circle', 0xb48cff, 14, 2, 0.5, 0.6, 0);
  spawnRing(a.group.position.clone().add(new THREE.Vector3(0, 0.3, 0)), 0xb48cff, 3);
}
function usePower(a, slot) {
  if (!a.alive || state !== 'playing') return false;
  const id = a.leader.id;
  if (slot === 'q') {
    if (a.cdQ > 0) { if (a === player) showCenter('Habilidad recargando…', 900); return false; }
    a.cdQ = a.leader.q.cd;
  } else {
    if (a.ult < 100) { if (a === player) showCenter('Definitiva al ' + Math.floor(a.ult) + '%', 900); return false; }
    a.ult = 0; a.ultAnnounced = false;
  }
  const L = a.leader;
  if (slot === 'q') {
    if (id === 'trump') { spawnWall(a); SFX.sfxPower('buff'); }
    else if (id === 'putin') {
      let dir = fwdVec(a);
      if (!a.isPlayerAgent && a.ai.target && a.ai.target.alive) dir = a.ai.target.group.position.clone().sub(a.group.position).setY(0).normalize();
      else if (a === player && !DEMO) dir = fwdVec(a);
      teleportAgent(a, dir); SFX.sfxPower('teleport');
    }
    else if (id === 'xi') { fxSet(a, 'speed', 1.35, 5); fxSet(a, 'resist', 0.75, 5); SFX.sfxPower('buff'); }
    else if (id === 'macron') {
      let n = 0;
      for (const e of agents) {
        if (e !== a && e.alive && e.group.position.distanceTo(a.group.position) <= 22) { fxSet(e, 'aimErr', 2.3, 4); fxSet(e, 'slow', 0.8, 4); n++; }
      }
      SFX.sfxPower('buff');
      if (a === player) showCenter('Oratoria: ' + n + ' rivales confundidos');
    }
    else if (id === 'lula') { healAgent(a, 35); fxSet(a, 'speed', 1.2, 4); SFX.sfxPower('heal'); }
    else if (id === 'sheinbaum') {
      let best = null, bd = 19;
      for (const e of agents) {
        if (e === a || !e.alive) continue;
        const d = e.group.position.distanceTo(a.group.position);
        if (d < bd) { bd = d; best = e; }
      }
      if (best) {
        fxSet(best, 'disarm', 1, 2.5);
        spawnBurst(chestPos(best), 'spark', 0x44ffee, 16, 3, 0.5, 0.5, 0);
        spawnRing(chestPos(best), 0x44ffee, 2.5);
        if (a === player) showCenter('Veto EMP: ' + best.leader.name + ' desarmado');
      } else if (a === player) showCenter('Veto EMP: sin objetivo cercano', 1200);
      SFX.sfxPower('emp');
    }
  } else {
    if (id === 'trump') { fxSet(a, 'invuln', 1, 4); healAgent(a, 40); SFX.sfxPower('buff'); }
    else if (id === 'putin') { const n = applySlowToEnemies(a, 13, 0.55, 4); spawnRing(a.group.position.clone().add(new THREE.Vector3(0, 0.3, 0)), 0x9fdcff, 13); SFX.sfxPower('emp'); if (a === player) showCenter('Escarcha: ' + n + ' rivales lentos'); }
    else if (id === 'xi') { fxSet(a, 'firerate', 2.0, 6); fxSet(a, 'dmgmul', 1.5, 6); SFX.sfxPower('buff'); }
    else if (id === 'macron') { let n = 0; for (const e of agents) { if (e !== a && e.alive) { fxSet(e, 'slow', 0.5, 4); fxSet(e, 'aimErr', 2.0, 4); n++; } } SFX.sfxPower('buff'); if (a === player) showCenter('Discurso: el enemigo se frena'); }
    else if (id === 'lula') { healAgent(a, 50); a.shield = Math.min(50, a.shield + 50); SFX.sfxPower('heal'); }
    else if (id === 'sheinbaum') {
      const origin = a.group.position.clone();
      spawnRing(origin.clone().add(new THREE.Vector3(0, 0.3, 0)), 0xffd23f, 10);
      spawnBurst(origin.clone().add(new THREE.Vector3(0, 1, 0)), 'flame', 0xffd23f, 24, 5, 0.6, 0.8, -1);
      for (const e of agents.slice()) {
        if (e !== a && e.alive && e.group.position.distanceTo(origin) <= 10) {
          fxSet(e, 'disarm', 1, 2);
          damageAgent(e, 45, a, false);
        }
      }
      SFX.sfxPower('emp');
    }
  }
  if (a === player && slot === 'e') showCenter(L.e.name + ' activada');
  return true;
}

// ---------- disparo ----------
function coneDir(baseDir, spread) {
  const up = Math.abs(baseDir.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  const right = new THREE.Vector3().crossVectors(baseDir, up).normalize();
  const trueUp = new THREE.Vector3().crossVectors(right, baseDir).normalize();
  const a = rand(0, Math.PI * 2), r = spread * Math.sqrt(Math.random());
  return baseDir.clone()
    .addScaledVector(right, Math.cos(a) * r)
    .addScaledVector(trueUp, Math.sin(a) * r)
    .normalize();
}

function fireDir(shooter, origin, dir, muzzleObj) {
  const muzzlePos = new THREE.Vector3();
  if (muzzleObj) muzzleObj.getWorldPosition(muzzlePos); else muzzlePos.copy(origin);
  spawnFlash(muzzleObj || shooter.muzzle);
  raycaster.set(origin, dir);
  const wallMeshes = walls.map(w => w.mesh);
  const hitsA = raycaster.intersectObjects(hitMeshes.filter(m => m.visible && m.userData.agent && m.userData.agent.alive && m.userData.agent !== shooter), false);
  const hitsB = raycaster.intersectObjects(wallMeshes, false);
  const hitsC = mapGroup ? raycaster.intersectObject(mapGroup, true) : [];
  let all = hitsA.concat(hitsB, hitsC).sort(function(x, y){ return x.distance - y.distance; });
  let end = origin.clone().addScaledVector(dir, 130);
  let hitAgent = null, head = false;
  if (all.length > 0 && all[0].distance < 150) {
    const h = all[0];
    end = h.point.clone();
    if (h.object.userData.wall) {
      spawnBurst(h.point, 'spark', 0xffd23f, 6, 2, 0.3, 0.35, -2);
    } else if (h.object.userData.agent && h.object.userData.agent !== shooter && h.object.userData.agent.alive) {
      hitAgent = h.object.userData.agent;
      head = (h.point.y - hitAgent.group.position.y) > 1.42 * hitAgent.leader.scale;
      spawnBurst(h.point, 'spark', 0xff5040, 5, 2, 0.3, 0.35, -2);
    } else {
      spawnBurst(h.point, 'spark', 0xcccccc, 4, 1.6, 0.3, 0.3, -2);
    }
  }
  spawnTracer(muzzlePos, end);
  const distToCam = camera.position.distanceTo(shooter.group.position);
  SFX.sfxShot(shooter === player ? 0 : distToCam);
  if (hitAgent) {
    if (shooter === player) player.hits++;
    let dmg = (shooter === player ? 25 : 13) * fxMul(shooter, 'dmgmul');
    const d = origin.distanceTo(hitAgent.group.position);
    if (d > 30) dmg *= 0.72;
    if (head) dmg *= 2;
    damageAgent(hitAgent, dmg, shooter, head);
  }
  return hitAgent;
}

function startReload(a) {
  if (a.reloadT > 0 || a.ammo >= 30 || !a.alive) return;
  a.reloadT = 1.35;
  if (a === player) { SFX.sfxReload(); els['reload-hint'].classList.add('show'); }
}
function tryFireBot(a, target) {
  if (a.reloadT > 0 || fxOn(a, 'disarm')) return;
  if (a.ammo <= 0) { a.reloadT = 1.5; a.ammo = 30; return; }
  a.ammo--;
  a.fireCd = 0.13 / fxMul(a, 'firerate');
  const eye = eyePos(a);
  const goal = chestPos(target).add(new THREE.Vector3(rand(-0.15, 0.15), rand(-0.05, 0.2), rand(-0.15, 0.15)));
  let dir = goal.sub(eye).normalize();
  const dist = eye.distanceTo(goal);
  let err = (0.022 + dist * 0.0011) * fxMul(target, 'aimerr') * fxMul(target, 'slow') ;
  if (fxMul(target, 'slow') < 1) err *= 1.4;
  dir = coneDir(dir, err);
  fireDir(a, eye, dir, a.muzzle);
}

// ---------- IA ----------
function botThink(a, dt) {
  const ai = a.ai;
  ai.thinkT -= dt;
  if (ai.thinkT <= 0) {
    ai.thinkT = 0.18;
    let best = null, bestScore = 1e9, nearest = null, nd = 1e9;
    const myEye = eyePos(a);
    for (const e of agents) {
      if (e === a || !e.alive) continue;
      const d = e.group.position.distanceTo(a.group.position);
      if (d < nd) { nd = d; nearest = e; }
      if (d < 46 && !losBlocked(myEye, eyePos(e))) { if (d < bestScore) { bestScore = d; best = e; } }
    }
    ai.target = best || nearest;
    ai.los = !!best;
    ai.dist = ai.target ? ai.target.group.position.distanceTo(a.group.position) : 99;
    // poderes IA
    const id = a.leader.id;
    const lowHp = a.hp < a.maxHp * 0.45;
    if (a.cdQ <= 0) {
      if (id === 'trump' && (ai.los || lowHp)) usePower(a, 'q');
      else if (id === 'putin' && !ai.los && ai.dist > 14) usePower(a, 'q');
      else if (id === 'xi' && ai.los) usePower(a, 'q');
      else if (id === 'macron' && ai.los) usePower(a, 'q');
      else if (id === 'lula' && a.hp < a.maxHp * 0.62) usePower(a, 'q');
      else if (id === 'sheinbaum' && ai.los && ai.dist < 18) usePower(a, 'q');
    }
    if (a.ult >= 100) {
      let use = false;
      if (id === 'trump') use = lowHp || ai.los;
      else if (id === 'putin') use = ai.los && ai.dist < 14;
      else if (id === 'xi') use = ai.los;
      else if (id === 'macron') use = ai.los || lowHp;
      else if (id === 'lula') use = a.hp < a.maxHp * 0.55;
      else if (id === 'sheinbaum') use = ai.dist < 11 || lowHp;
      if (use) usePower(a, 'e');
    }
  }
}

function updateBot(a, dt, isDemoPlayer) {
  botThink(a, dt);
  const ai = a.ai;
  const pos = a.group.position;
  let moveDir = new THREE.Vector3();
  let wantFace = null;
  ai.strafeT -= dt;
  if (ai.strafeT <= 0) { ai.strafeT = rand(1.1, 2.4); if (Math.random() < 0.45) ai.strafeDir *= -1; }
  if (ai.target && ai.target.alive) {
    const tp = ai.target.group.position;
    const toT = tp.clone().sub(pos).setY(0);
    const dist = toT.length();
    const dirT = dist > 0.01 ? toT.normalize() : fwdVec(a);
    if (ai.los) {
      wantFace = dirT.clone();
      const perp = new THREE.Vector3(-dirT.z, 0, dirT.x).multiplyScalar(ai.strafeDir);
      if (dist > 17) moveDir.copy(dirT).multiplyScalar(0.9).addScaledVector(perp, 0.45);
      else if (dist < 6.5) moveDir.copy(dirT).multiplyScalar(-0.8).addScaledVector(perp, 0.5);
      else moveDir.copy(perp).multiplyScalar(0.72);
    } else {
      ai.randWPT -= dt;
      let wp = null;
      if (ai.randWP && ai.randWPT > 0) wp = ai.randWP;
      else {
        let bs = 1e9;
        for (const w of mapData.waypoints) {
          const s = Math.hypot(w[0] - tp.x, w[1] - tp.z) + Math.hypot(w[0] - pos.x, w[1] - pos.z) * 0.4;
          if (s < bs) { bs = s; wp = w; }
        }
      }
      if (wp) moveDir.set(wp[0] - pos.x, 0, wp[1] - pos.z).normalize();
      if (moveDir.lengthSq() > 0) wantFace = null;
    }
    // disparo
    const firingPos = ai.los && dist < 36;
    if (firingPos) {
      const face = fwdVec(a);
      const ang = Math.abs(angDiff(Math.atan2(dirT.x, dirT.z), a.yaw));
      if (ang < 0.55) {
        if (ai.burstPause > 0) ai.burstPause -= dt;
        else {
          if (ai.burstLeft <= 0) ai.burstLeft = Math.floor(rand(3, 7));
          if (a.fireCd <= 0 && a.reloadT <= 0 && !fxOn(a, 'disarm')) {
            tryFireBot(a, ai.target);
            ai.burstLeft--;
            if (ai.burstLeft <= 0) ai.burstPause = rand(0.6, 1.3);
          }
        }
      }
      if (isDemoPlayer) {
        const eye = eyePos(a);
        const dy = (chestPos(ai.target).y - eye.y);
        const wantPitch = Math.atan2(dy, Math.max(1, dist));
        pitchCam += clamp(wantPitch - pitchCam, -dt * 3, dt * 3);
      }
    }
  }
  // atascamiento: waypoint aleatorio temporal
  const moved = pos.distanceTo(ai.lastPos);
  if (moveDir.lengthSq() > 0.01 && moved < dt * 1.2) {
    ai.stuckT += dt;
    if (ai.stuckT > 0.8) {
      ai.stuckT = 0;
      const w = mapData.waypoints[Math.floor(Math.random() * mapData.waypoints.length)];
      ai.randWP = w; ai.randWPT = 2.2;
      ai.strafeDir *= -1;
    }
  } else ai.stuckT = Math.max(0, ai.stuckT - dt);
  ai.lastPos.copy(pos);

  const speedBase = a.leader.speed * fxMul(a, 'speed') * fxMul(a, 'slow');
  if (moveDir.lengthSq() > 0.001) {
    moveDir.normalize();
    moveAgent(a, moveDir, speedBase, dt);
    if (!wantFace) wantFace = moveDir.clone();
  } else {
    moveAgent(a, moveDir, 0, dt);
  }
  if (wantFace) {
    const desYaw = Math.atan2(wantFace.x, wantFace.z);
    a.yaw = turnToward(a.yaw, desYaw, dt * 7);
  }
  a.group.rotation.y = a.yaw + MODEL_YAW;
  if (isDemoPlayer) {
    const desCamYaw = Math.atan2(-Math.sin(a.yaw), -Math.cos(a.yaw));
    yawCam += clamp(angDiff(desCamYaw, yawCam), -dt * 7, dt * 7);
  }
}

// ---------- movimiento y física ----------
function stepPhysics(a, dt) {
  const pos = a.group.position;
  const g = groundHeightAt(pos.x, pos.z, pos.y);
  if (pos.y <= g + 0.02 && a.vy <= 0) { pos.y = g; a.vy = 0; a.grounded = true; }
  else {
    a.vy -= GRAV * dt;
    pos.y += a.vy * dt;
    a.grounded = false;
    if (pos.y < g) { pos.y = g; a.vy = 0; a.grounded = true; }
  }
}
function moveAgent(a, dir, speed, dt) {
  const pos = a.group.position;
  if (!a.vel) a.vel = new THREE.Vector3();
  const rate = a.grounded ? 10 : 2.2;
  const k = 1 - Math.exp(-rate * dt);
  a.vel.x += (dir.x * speed - a.vel.x) * k;
  a.vel.z += (dir.z * speed - a.vel.z) * k;
  pos.x += a.vel.x * dt;
  pos.z += a.vel.z * dt;
  collideCircle(pos, 0.45, pos.y);
  stepPhysics(a, dt);
}
function updateAgentAnim(a, dt) {
  if (!a.alive) {
    a.deathT += dt;
    const k = clamp(a.deathT / 0.4, 0, 1);
    a.group.rotation.x = -Math.PI / 2 * k;
    if (a.deathT > 1.9) a.group.visible = false;
    return;
  }
  a.group.rotation.x = 0;
  const sp = a.group.position.distanceTo(a.lastPos) / Math.max(dt, 0.001);
  a._speed = sp;
  const st = sp < 0.5 ? 'idle' : (sp < 4.4 ? 'walk' : 'run');
  setAnim(a, st, false);
  const act = a.actions[a.curAnim];
  if (act) act.timeScale = st === 'walk' ? clamp(sp / 2.3, 0.7, 1.5) : (st === 'run' ? clamp(sp / 3.3, 0.8, 1.45) : 1);
  if (a === player && a.alive && state === 'playing' && sp > 0.8 && a.grounded) {
    a.stepAcc += sp * dt;
    if (a.stepAcc > 2.4) { a.stepAcc = 0; SFX.sfxStep(input.sprint ? 0.15 : 0.09); }
  }
}

// ---------- jugador ----------
function updatePlayer(dt) {
  const a = player;
  if (!a.alive) return;
  if (a.reloadT > 0) {
    a.reloadT -= dt;
    if (a.reloadT <= 0) { a.ammo = 30; els['reload-hint'].classList.remove('show'); }
  }
  a.fireCd -= dt;
  if (DEMO) {
    updateBot(a, dt, true);
    if (input.mouseDown === false) { /* fuego por IA */ }
    const eye = eyePos(a);
    bobT += (a._speed || 0) * dt * 1.6;
    camera.position.set(a.group.position.x, a.group.position.y + a.eyeH + Math.sin(bobT) * 0.03, a.group.position.z);
    camera.rotation.set(pitchCam + pitchKick, yawCam, 0);
    return;
  }
  const crouchTarget = input.crouch ? 1.02 : EYE * a.leader.scale;
  a.eyeH += (crouchTarget - a.eyeH) * Math.min(1, dt * 12);
  if (a.hitProxy) a.hitProxy.scale.y = a.eyeH / (EYE * a.leader.scale);
  const crouching = a.eyeH < EYE * a.leader.scale - 0.12;
  if (!document.pointerLockElement) {
    const ox = (mousePos.x / Math.max(1, innerWidth) - 0.5) * 2;
    const oy = (mousePos.y / Math.max(1, innerHeight) - 0.5) * 2;
    const DZ = 0.07;
    if (Math.abs(ox) > DZ) yawCam -= (ox - Math.sign(ox) * DZ) * 2.4 * dt;
    if (Math.abs(oy) > DZ) pitchCam = clamp(pitchCam - (oy - Math.sign(oy) * DZ) * 1.7 * dt, -1.45, 1.45);
  }
  const fwd = new THREE.Vector3(-Math.sin(yawCam), 0, -Math.cos(yawCam));
  const right = new THREE.Vector3(Math.cos(yawCam), 0, -Math.sin(yawCam));
  const wish = new THREE.Vector3();
  if (input.fwd) wish.add(fwd);
  if (input.back) wish.sub(fwd);
  if (input.right) wish.add(right);
  if (input.left) wish.sub(right);
  const sprinting = input.sprint && input.fwd && !input.ads;
  let speed = (sprinting ? 7.4 : 5.2) * fxMul(a, 'speed') * fxMul(a, 'slow');
  if (input.ads) speed *= 0.55;
  if (crouching) speed *= 0.52;
  if (wish.lengthSq() > 0) wish.normalize();
  const wasGround = a.grounded;
  const vyBefore = a.vy;
  const prev = a.group.position.clone();
  moveAgent(a, wish, speed, dt);
  a._movedDist = prev.distanceTo(a.group.position);
  if (a.grounded && !wasGround && vyBefore < -2.5) landDip = Math.min(0.22, -vyBefore * 0.022);
  const strafeIn = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  leanSm += (strafeIn - leanSm) * Math.min(1, dt * 8);
  a.yaw = Math.atan2(fwd.x, fwd.z);
  a.group.rotation.y = a.yaw + MODEL_YAW;
  // disparo
  if (input.mouseDown && !paused && state === 'playing') {
    if (a.fireCd <= 0 && a.reloadT <= 0 && !fxOn(a, 'disarm')) {
      if (a.ammo <= 0) { if (!MP.active) startReload(a); }
      else {
        a.ammo--;
        a.shots++;
        a.fireCd = 0.105 / fxMul(a, 'firerate');
        const dir0 = new THREE.Vector3();
        camera.getWorldDirection(dir0);
        const moving = (a._movedDist || 0) > 0.01;
        let spread = input.ads ? 0.002 : (moving ? 0.012 : 0.009);
        if (crouching) spread *= 0.55;
        const dir = coneDir(dir0, spread);
        if (MP.active) { spawnFlash(playerViewMuzzle); } else { fireDir(a, camera.position.clone(), dir, playerViewMuzzle); }
        pitchKick += input.ads ? 0.004 : 0.009;
        viewKick = Math.min(viewKick + 0.045, 0.09);
        if (a.ammo === 0) startReload(a);
      }
    }
  }
  // cámara
  const sp = a._movedDist ? a._movedDist / Math.max(dt, 0.001) : 0;
  bobT += sp * dt * 1.7;
  landDip *= Math.exp(-7 * dt);
  bobSm += ((a.grounded && sp > 0.8 ? clamp(sp / 6, 0, 1) : 0) - bobSm) * Math.min(1, dt * 6);
  const bobY = Math.sin(bobT * 2) * 0.02 * bobSm;
  const bobX = Math.sin(bobT) * 0.012 * bobSm;
  pitchKick *= Math.pow(0.0001, dt);
  if (Math.abs(pitchKick) < 0.0004) pitchKick = 0;
  camera.position.set(a.group.position.x + Math.cos(yawCam) * bobX, a.group.position.y + a.eyeH + bobY - landDip, a.group.position.z - Math.sin(yawCam) * bobX);
  camera.rotation.set(pitchCam + pitchKick, yawCam, -leanSm * 0.02 + Math.sin(bobT) * 0.004 * bobSm);
  const fovTarget = input.ads ? 50 : (sprinting && sp > 6 ? 82 : 75);
  camera.fov += (fovTarget - camera.fov) * Math.min(1, dt * 10);
  camera.updateProjectionMatrix();
}

let playerViewRig = null;
let playerViewMuzzle = null;
let viewKick = 0;
function buildViewmodel() {
  playerViewRig = makeWeaponRig(0.58);
  playerViewMuzzle = playerViewRig.muzzle;
  playerViewRig.outer.position.copy(VIEW_POS);
  camera.add(playerViewRig.outer);
  playerViewRig.outer.visible = false;
}

// ---------- timers de agentes ----------
function updateAgentTimers(a, dt) {
  if (MP.active) { if (a.cdQ > 0) a.cdQ -= dt; if (a.fireCd > 0) a.fireCd -= dt; return; }
  if (a.cdQ > 0) a.cdQ -= dt;
  if (a.fireCd > 0) a.fireCd -= dt;
  if (!a.alive) {
    a.respawnT -= dt;
    if (a.respawnT <= 0) respawn(a, null);
    return;
  }
  if (!a.isPlayerAgent && a.reloadT > 0) {
    a.reloadT -= dt;
    if (a.reloadT <= 0) a.ammo = 30;
  }
  if (a.shield > 0 && gameTime > (a._shieldDecay || 0)) { /* escudo se mantiene hasta consumir */ }
}

// ---------- HUD ----------
function renderScoreboard() {
  const sorted = agents.slice().sort(function(x, y){ return y.kills - x.kills || x.deaths - y.deaths; });
  let html = '<div class="sb-title">Marcador · objetivo ' + targetKills + '</div>';
  for (const a of sorted) {
    html += '<div class="row' + (a === player ? ' me' : '') + (a.alive ? '' : ' dead') + '"><span style="color:' + a.leader.color + '">' + a.leader.name + '</span><span>' + a.kills + ' · ' + a.deaths + '</span></div>';
  }
  els.scoreboard.innerHTML = html;
}
let hudCache = {};
function setText(id, val) { if (hudCache[id] !== val) { hudCache[id] = val; els[id].textContent = val; } }
function updateHUD() {
  if (!player) return;
  const a = player;
  const hpPct = clamp((a.hp / a.maxHp) * 100, 0, 100);
  els.healthbar.style.width = hpPct + '%';
  els.healthbar.className = hpPct < 32 ? 'low' : '';
  els.healthbar.id = 'healthbar';
  els.shieldbar.style.width = clamp(a.shield / a.maxHp * 100, 0, 100) + '%';
  setText('healthnum', String(Math.max(0, Math.ceil(a.hp))));
  setText('hud-leader', a.leader.name + ' · ' + a.leader.title);
  setText('ammo-num', String(a.ammo));
  els['ammo-num'].className = a.ammo <= 6 ? 'low' : '';
  els['ammo-num'].id = 'ammo-num';
  if (a.reloadT > 0) els['reload-hint'].classList.add('show'); else if (a.ammo > 0) els['reload-hint'].classList.remove('show');
  setText('q-name', a.leader.q.name);
  setText('e-name', a.leader.e.name);
  const qcd = a.leader.q.cd;
  const qleft = Math.max(0, a.cdQ);
  els['q-fill'].style.width = (qleft <= 0 ? 100 : (1 - qleft / qcd) * 100) + '%';
  setText('q-cd', qleft > 0 ? Math.ceil(qleft) + 's' : 'LISTO');
  els['q-box'].classList.toggle('ready', qleft <= 0);
  els['e-fill'].style.width = a.ult + '%';
  setText('e-cd', a.ult >= 100 ? 'Listo' : Math.floor(a.ult) + '%');
  els['e-box'].classList.toggle('ready', a.ult >= 100);
  if (fxOn(a, 'disarm')) setText('hud-leader', a.leader.name + ' · desarmado');
}

// ---------- flujo de partida ----------
function resetMatch(leaderId) {
  targetKills = DEMO_TARGET > 0 ? DEMO_TARGET : targetChoice;
  agents.forEach(function(a){
    a.isPlayerAgent = a.leader.id === leaderId;
    a.kills = 0; a.deaths = 0; a.ult = 0; a.ultAnnounced = false; a.cdQ = 0;
    a.hp = a.maxHp; a.shield = 0; a.fx = {}; a.ammo = 30; a.reloadT = 0; a.fireCd = 0;
    a.alive = true; a.shots = 0; a.hits = 0;
    a.ai.target = null; a.ai.burstLeft = 0; a.ai.burstPause = 0;
    a.group.rotation.set(0, a.yaw + MODEL_YAW, 0);
    a.group.visible = true;
    if (a.weaponRig) a.weaponRig.outer.visible = true;
  });
  // limpiar muros
  walls.forEach(function(w){ scene.remove(w.mesh); });
  walls = [];
  els.killfeed.innerHTML = '';
  els['player-banner'].textContent = '';
  player = agents.find(function(a){ return a.leader.id === leaderId; });
  spawnIdx = 0;
  agents.forEach(function(a){ placeAtSpawn(a, null); });
  if (player) {
    yawCam = player.yaw + Math.PI;
    pitchCam = 0;
    fxSet(player, 'invuln', 1, 0.5);
  }
  renderScoreboard();
}

function tryLock() {
  if (DEMO) return;
  try { const p = renderer.domElement.requestPointerLock(); if (p && p.catch) p.catch(function(){}); } catch (e) {}
}
function resumeGame() {
  paused = false;
  els.pause.classList.add('hidden');
  tryLock();
}
const MP = { active: false, ws: null, myId: null, code: null, acc: 0, byServerId: new Map(), wantQ: false, wantE: false, wantReload: false, wantJump: false };
function mpStatus(t) { if (els['mp-status']) els['mp-status'].textContent = t || ''; }
function mpByLeader(leaderId) { return agents.find(function(a){ return a.leader.id === leaderId; }); }
function mpShowHit(head) {
  els.hitmarker.className = head ? 'show head' : 'show';
  els.hitmarker.id = 'hitmarker';
  clearTimeout(mpShowHit._t);
  mpShowHit._t = setTimeout(function(){ els.hitmarker.classList.remove('show'); }, 120);
  SFX.sfxHit(head);
}
function mpWallFromEvent(ev) {
  const geo = new THREE.BoxGeometry(4.4, 2.3, 0.3);
  const mat = new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.32, depthWrite: false });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(ev.x, ev.y, ev.z);
  mesh.rotation.y = ev.yaw;
  mesh.userData.wall = true;
  scene.add(mesh);
  walls.push({ mesh: mesh, collider: { minX: ev.minX, maxX: ev.maxX, minZ: ev.minZ, maxZ: ev.maxZ, top: ev.top }, until: gameTime + 4.5 });
}
function mpHandleEvent(ev) {
  if (ev.kind === 'shot') {
    const from = new THREE.Vector3(ev.from[0], ev.from[1], ev.from[2]);
    const to = new THREE.Vector3(ev.to[0], ev.to[1], ev.to[2]);
    spawnTracer(from, to);
    if (ev.shooterId !== MP.myId) spawnBurst(from, 'flame', 0xffb84d, 3, 1.2, 0.12, 0.4, 0);
  } else if (ev.kind === 'wall') mpWallFromEvent(ev);
  else if (ev.kind === 'teleport') spawnBurst(new THREE.Vector3(ev.x, ev.y, ev.z), 'circle', 0xb48cff, 14, 2, 0.5, 0.6, 0);
  else if (ev.kind === 'ring') spawnRing(new THREE.Vector3(ev.x, ev.y, ev.z), ev.color, ev.radius);
  else if (ev.kind === 'burst') spawnBurst(new THREE.Vector3(ev.x, ev.y, ev.z), ev.tex || 'spark', ev.color, ev.count || 10, 2.4, 0.45, 0.55, -1);
  else if (ev.kind === 'feed') {
    const att = MP.byServerId.get(ev.attId), vic = MP.byServerId.get(ev.vicId);
    if (att && vic) addFeed(att, vic, ev.head);
  } else if (ev.kind === 'end') {
    const w = MP.byServerId.get(ev.winnerId);
    if (w) endMatch(w);
  }
}
function mpApplySnapshot(snap) {
  for (const d of snap.agents) {
    const a = MP.byServerId.get(d.id);
    if (!a) continue;
    const wasAlive = a.alive;
    a.hp = d.hp; a.maxHp = d.maxHp; a.shield = d.shield; a.kills = d.kills; a.deaths = d.deaths;
    a.ult = d.ult; a.cdQ = d.cdQ; a.ammo = d.ammo;
    if (a === player) {
      const sp = new THREE.Vector3(d.x, d.y, d.z);
      if (!wasAlive && d.alive) {
        a.alive = true; a.deathT = 0;
        a.group.rotation.set(0, a.yaw + MODEL_YAW, 0);
        a.group.visible = true;
        a.model.visible = false;
        if (a.nameSprite) a.nameSprite.visible = false;
        a.group.position.copy(sp);
        setAnim(a, 'idle', true);
        els['player-banner'].textContent = '';
      } else if (d.alive) {
        if (a.group.position.distanceTo(sp) > 2) a.group.position.copy(sp); else a.group.position.lerp(sp, 0.25);
      }
      if (wasAlive && !d.alive) {
        a.alive = false; a.deathT = 0;
        els['player-banner'].textContent = 'Eliminado · reapareciendo…';
      }
    } else {
      a._netPos = new THREE.Vector3(d.x, d.y, d.z);
      a._netYaw = d.yaw;
      a.crouch = d.crouch;
      a.eyeH = d.crouch ? 1.02 : EYE * a.leader.scale;
      if (a.hitProxy) a.hitProxy.scale.y = a.eyeH / (EYE * a.leader.scale);
      if (!wasAlive && d.alive) {
        a.alive = true; a.deathT = 0;
        a.group.rotation.set(0, a.yaw + MODEL_YAW, 0);
        a.group.visible = true;
        a.group.position.copy(a._netPos);
        setAnim(a, 'idle', true);
      } else if (wasAlive && !d.alive) { a.alive = false; a.deathT = 0; }
    }
  }
  renderScoreboard();
  if (snap.events) snap.events.forEach(mpHandleEvent);
}
function mpSendInput() {
  if (!MP.ws || MP.ws.readyState !== 1) return;
  const mx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const mz = (input.fwd ? 1 : 0) - (input.back ? 1 : 0);
  MP.ws.send(JSON.stringify({ t: 'in', yaw: yawCam + Math.PI, pitch: pitchCam, mx: mx, mz: mz, sprint: input.sprint, crouch: input.crouch, ads: input.ads, jump: MP.wantJump, fire: input.mouseDown, reload: MP.wantReload, q: MP.wantQ, e: MP.wantE }));
  MP.wantJump = false; MP.wantReload = false; MP.wantQ = false; MP.wantE = false;
}
function mpConnect(mode, code) {
  const url = import.meta.env.VITE_WS_URL || 'ws://127.0.0.1:8787';
  mpStatus('Conectando…');
  let ws;
  try { ws = new WebSocket(url); } catch (e) { mpStatus('URL de servidor inválida'); return; }
  MP.ws = ws;
  ws.onopen = function() {
    mpStatus('Conectado, entrando en sala…');
    ws.send(JSON.stringify({ t: mode, code: code || '', leaderId: selectedLeader, target: targetChoice }));
  };
  ws.onmessage = function(ev) {
    let m;
    try { m = JSON.parse(ev.data); } catch (e) { return; }
    if (m.type === 'welcome') {
      MP.active = true; MP.myId = m.id; MP.code = m.code;
      MP.byServerId.clear();
      targetChoice = m.target || targetChoice;
      mpStatus('Sala ' + m.code + ' · comparte el código con tu amigo');
      selectedLeader = m.leaderId;
      document.querySelectorAll('.card').forEach(function(c){ c.classList.toggle('selected', c.dataset.id === m.leaderId); });
      startMatch(m.leaderId);
    } else if (m.type === 'snap') {
      if (!MP.byServerId.size && m.agents) {
        for (const d of m.agents) { const ca = mpByLeader(d.leaderId); if (ca) MP.byServerId.set(d.id, ca); }
      }
      mpApplySnapshot(m);
    } else if (m.type === 'event') {
      if (m.kind === 'hit') {
        mpShowHit(m.head);
        const t = MP.byServerId.get(m.targetId);
        if (t) spawnDamageNumber(chestPos(t), m.amount, m.head);
      } else if (m.kind === 'hurt') {
        els['damage-vignette'].style.opacity = 1;
        clearTimeout(mpApplySnapshot._dv);
        mpApplySnapshot._dv = setTimeout(function(){ els['damage-vignette'].style.opacity = 0; }, 180);
        SFX.sfxHurt();
      }
    } else if (m.type === 'error') {
      mpStatus(m.message || 'Error de sala');
      showCenter(m.message || 'Error de sala', 2400);
    }
  };
  ws.onclose = function() {
    if (MP.active) { MP.active = false; mpStatus('Conexión cerrada'); if (state === 'playing') toMenu(); }
  };
  ws.onerror = function() { mpStatus('No se pudo conectar al servidor'); };
}
function startMatch(leaderId) {
  SFX.initAudio();
  selectedLeader = leaderId;
  els.menu.classList.add('hidden');
  els.end.classList.add('hidden');
  els.pause.classList.add('hidden');
  els.hud.classList.remove('hidden');
  resetMatch(leaderId);
  gameTime = 0;
  state = 'playing';
  paused = false;
  if (playerViewRig) playerViewRig.outer.visible = true;
  if (player) { player.model.visible = false; if (player.nameSprite) player.nameSprite.visible = false; if (player.weaponRig) player.weaponRig.outer.visible = false; }
  showCenter('A por las ' + targetKills + ' bajas', 2200);
  tryLock();
}

function endMatch(winner) {
  if (state === 'ended') return;
  state = 'ended';
  if (document.pointerLockElement) document.exitPointerLock();
  if (playerViewRig) playerViewRig.outer.visible = false;
  els['winner-name'].textContent = winner.leader.name + ' gana';
  els['winner-name'].style.color = winner.leader.color;
  const acc = player && player.shots > 0 ? Math.round(player.hits / player.shots * 100) : 0;
  els['end-stats'].textContent = [
    'Tu líder: ' + (player ? player.leader.name : '—'),
    'Bajas: ' + (player ? player.kills : 0),
    'Precisión: ' + acc + '%',
    (winner === player ? 'Has dominado la plaza' : 'Ganador: ' + winner.leader.name)
  ].join(String.fromCharCode(10));
  els.end.classList.remove('hidden');
}

function toMenu() {
  if (MP.ws) { try { MP.ws.close(); } catch (e) {} MP.ws = null; }
  MP.active = false; MP.myId = null; MP.byServerId.clear();
  state = 'menu';
  paused = false;
  els.hud.classList.add('hidden');
  els.pause.classList.add('hidden');
  els.end.classList.add('hidden');
  els.menu.classList.remove('hidden');
  if (playerViewRig) playerViewRig.outer.visible = false;
  agents.forEach(function(a){
    a.model.visible = true;
    if (a.nameSprite) a.nameSprite.visible = true;
    if (a.weaponRig) a.weaponRig.outer.visible = true;
    if (!a.alive) respawn(a, null);
    setAnim(a, 'idle', true);
  });
  if (document.pointerLockElement) document.exitPointerLock();
}

// ---------- entrada ----------
document.addEventListener('keydown', function(e){
  if (e.repeat) return;
  const k = e.code;
  if (state !== 'playing' || paused) return;
  if (k === 'KeyW' || k === 'ArrowUp') input.fwd = true;
  if (k === 'KeyS' || k === 'ArrowDown') input.back = true;
  if (k === 'KeyA' || k === 'ArrowLeft') input.left = true;
  if (k === 'KeyD' || k === 'ArrowRight') input.right = true;
  if (k === 'ShiftLeft' || k === 'ShiftRight') input.sprint = true;
  if (k === 'KeyC') input.crouch = true;
  if (k === 'Space') {
    e.preventDefault();
    if (player && player.alive && !DEMO) { if (MP.active) MP.wantJump = true; else if (player.grounded) { player.vy = 5.4; player.grounded = false; } }
  }
  if (k === 'KeyR' && player) { if (MP.active) { MP.wantReload = true; SFX.sfxReload(); } else startReload(player); }
  if (k === 'KeyQ' && player) { if (MP.active) { if (player.cdQ <= 0) { MP.wantQ = true; player.cdQ = player.leader.q.cd; } } else usePower(player, 'q'); }
  if (k === 'KeyE' && player) { if (MP.active) { if (player.ult >= 100) { MP.wantE = true; player.ult = 0; player.ultAnnounced = false; } } else usePower(player, 'e'); }
});
document.addEventListener('keyup', function(e){
  const k = e.code;
  if (k === 'KeyW' || k === 'ArrowUp') input.fwd = false;
  if (k === 'KeyS' || k === 'ArrowDown') input.back = false;
  if (k === 'KeyA' || k === 'ArrowLeft') input.left = false;
  if (k === 'KeyD' || k === 'ArrowRight') input.right = false;
  if (k === 'ShiftLeft' || k === 'ShiftRight') input.sprint = false;
  if (k === 'KeyC') input.crouch = false;
});
document.addEventListener('mousemove', function(e){
  mousePos.x = e.clientX; mousePos.y = e.clientY;
  if (DEMO || paused || state !== 'playing') return;
  const lockedMouse = !!document.pointerLockElement;
  if (!lockedMouse && e.buttons === 0) return;
  yawCam -= e.movementX * 0.0021;
  pitchCam -= e.movementY * 0.0021;
  pitchCam = clamp(pitchCam, -1.45, 1.45);
});
document.addEventListener('mouseleave', function(){ mousePos.x = innerWidth / 2; mousePos.y = innerHeight / 2; });
document.addEventListener('mousedown', function(e){
  if (DEMO || state !== 'playing' || paused) return;
  if (e.button === 0) input.mouseDown = true;
  if (e.button === 2) input.ads = true;
});
document.addEventListener('mouseup', function(e){
  if (e.button === 0) input.mouseDown = false;
  if (e.button === 2) input.ads = false;
});
document.addEventListener('contextmenu', function(e){ e.preventDefault(); });
document.addEventListener('pointerlockchange', function(){
  const locked = !!document.pointerLockElement;
  if (!locked && state === 'playing' && !DEMO) {
    paused = true;
    input.mouseDown = false; input.ads = false;
    els.pause.classList.remove('hidden');
  } else if (locked) {
    paused = false;
    els.pause.classList.add('hidden');
  }
});
window.addEventListener('resize', function(){
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

els['resume-btn'].addEventListener('click', function(){ resumeGame(); });
renderer.domElement.addEventListener('click', function(){ if (state === 'playing' && !document.pointerLockElement) tryLock(); });
els.pause.addEventListener('click', function(e){ if (e.target === els.pause) resumeGame(); });
els['change-btn'].addEventListener('click', toMenu);
els['end-change-btn'].addEventListener('click', toMenu);
els['again-btn'].addEventListener('click', function(){ if (MP.active) toMenu(); else startMatch(selectedLeader); });

// ---------- menú ----------
function buildCards() {
  LEADERS.forEach(function(L){
    const b = document.createElement('button');
    b.className = 'card' + (L.id === selectedLeader ? ' selected' : '');
    b.dataset.id = L.id;
    b.innerHTML = '<div class="swatch" style="background:' + L.color + '"></div>' +
      '<h3>' + L.name + '</h3><div class="title">' + L.title + '</div>' +
      '<div class="pow"><b>Q · ' + L.q.name + '.</b> ' + L.q.desc + '<br><b>E · ' + L.e.name + '.</b> ' + L.e.desc + '</div>' +
      '<div class="quote">' + L.quote + '</div>';
    b.addEventListener('click', function(){
      selectedLeader = L.id;
      document.querySelectorAll('.card').forEach(function(c){ c.classList.toggle('selected', c.dataset.id === L.id); });
    });
    els.cards.appendChild(b);
  });
}
els['play-btn'].addEventListener('click', function(){ startMatch(selectedLeader); });
els['mp-create'].addEventListener('click', function(){ mpConnect('create', ''); });
els['mp-join'].addEventListener('click', function(){ const c = (els['mp-code'].value || '').trim().toUpperCase(); if (c.length !== 4) { mpStatus('Código de 4 letras'); return; } mpConnect('join', c); });
document.querySelectorAll('.target-btn').forEach(function(btn){
  btn.addEventListener('click', function(){
    targetChoice = parseInt(btn.dataset.val || '15', 10);
    document.querySelectorAll('.target-btn').forEach(function(b){ b.classList.toggle('selected', b === btn); });
  });
});

// ---------- carga ----------
async function init() {
  buildCards();
  const loader = new GLTFLoader();
  const loadTex = function(name){
    return new Promise(function(res){
      new THREE.TextureLoader().load(BASE_URL + 'textures/' + name, function(t){ res(t); }, undefined, function(){ res(null); });
    });
  };
  const texList = await Promise.all([loadTex('spark_03.png'), loadTex('flame_03.png'), loadTex('circle_03.png'), loadTex('star_02.png')]);
  textures = { spark: texList[0], flame: texList[1], circle: texList[2], star: texList[3] };
  const results = await Promise.all([
    loader.loadAsync(BASE_URL + 'models/soldier.glb'),
    loader.loadAsync(BASE_URL + 'models/xbot.glb'),
    loader.loadAsync(BASE_URL + 'models/weapon.glb'),
    loader.loadAsync(BASE_URL + 'models/map.glb'),
    fetch(BASE_URL + 'models/map-data.json').then(function(r){ return r.json(); })
  ]);
  templates.soldier = { scene: results[0].scene, clips: results[0].animations };
  templates.xbot = { scene: results[1].scene, clips: results[1].animations };
  templates.weapon = { scene: results[2].scene };
  mapGroup = results[3].scene;
  mapData = results[4];
  mapGroup.traverse(function(o){
    if (o.isMesh) { o.receiveShadow = true; o.castShadow = true; }
  });
  scene.add(mapGroup);
  buildViewmodel();
  LEADERS.forEach(function(L){ agents.push(createAgent(L)); });
  agents.forEach(function(a){ placeAtSpawn(a, null); setAnim(a, 'idle', true); });
  agents.forEach(function(a){ a.lastPos.copy(a.group.position); });
  player = agents[0];
  els['play-btn'].disabled = false;
  els['play-btn'].textContent = 'Jugar';
  state = 'menu';
  renderScoreboard();
  if (DEMO) startMatch('trump');
  if (URLP.get('mpauto') === 'create') mpConnect('create', '');
}

const clock = new THREE.Clock();
let orbitT = 0;
function loop() {
  requestAnimationFrame(loop);
  const dt = Math.min(clock.getDelta(), 0.05) * TIME_SCALE;
  if (state === 'menu' || state === 'loading') {
    orbitT += dt * 0.07;
    camera.position.set(Math.sin(orbitT) * 30, 10 + Math.sin(orbitT * 0.7) * 2, Math.cos(orbitT) * 30);
    camera.lookAt(0, 2, 0);
    agents.forEach(function(a){ a.mixer.update(dt); });
    updateEffects(dt);
    renderer.render(scene, camera);
    return;
  }
  if (state === 'playing' && !paused) {
    gameTime += dt;
    // jugador
    const pl = player;
    updatePlayer(dt);
    if (MP.active) { MP.acc += dt; if (MP.acc >= 0.05) { MP.acc = 0; mpSendInput(); } }
    if (pl) updateAgentTimers(pl, dt);
    for (const a of agents) {
      if (a === player && DEMO) { updateAgentTimers(a, 0); continue; }
      if (state !== 'playing') break;
      if (a === player) continue;
      updateAgentTimers(a, dt);
      if (a.alive && !MP.active) updateBot(a, dt, false);
    }
    if (MP.active) {
      for (const a of agents) {
        if (a !== player && a._netPos && a.alive) {
          a.group.position.lerp(a._netPos, Math.min(1, dt * 14));
          a.yaw = turnToward(a.yaw, a._netYaw || 0, dt * 7);
          a.group.rotation.y = a.yaw + MODEL_YAW;
        }
      }
    }
    for (const a of agents) {
      if (a.alive && !(MP.active && a !== player)) stepPhysics(a, dt);
      updateAgentAnim(a, dt);
      a.mixer.update(dt);
      a.lastPos.copy(a.group.position);
    }
    updateEffects(dt);
    updateHUD();
    const showHint = !DEMO && !document.pointerLockElement;
    if (showHint !== loop._hint) { loop._hint = showHint; els['lock-hint'].classList.toggle('hidden', !showHint); }
    // vista arma: retroceso
    if (playerViewRig && !DEMO) {
      viewKick *= Math.pow(0.001, dt);
      playerViewRig.outer.position.set(VIEW_POS.x, VIEW_POS.y + (input.ads ? 0.045 : 0), VIEW_POS.z + viewKick);
      if (input.ads) playerViewRig.outer.position.x = VIEW_POS.x * 0.4;
    }
  } else if (state === 'ended') {
    agents.forEach(function(a){ a.mixer.update(dt); });
    updateEffects(dt);
  }
  renderer.render(scene, camera);
}

init().catch(function(err){
  console.error(err);
  els['play-btn'].textContent = 'Error cargando modelos';
});
loop();
