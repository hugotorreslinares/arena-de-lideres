
import http from 'node:http';
import fs from 'node:fs';
import { WebSocketServer } from 'ws';
import { LEADERS } from '../src/roster.js';

const PORT = process.env.PORT || 8787;
const TICK = 1 / 30;
const EYE = 1.62;
const GRAV = 20;
const mapData = JSON.parse(fs.readFileSync(new URL('../public/models/map-data.json', import.meta.url), 'utf8'));
const colliders = mapData.colliders;
const blockers3D = colliders.filter(function(c){ return c.top >= 1.35; }).map(function(c){ return { minX: c.minX, maxX: c.maxX, minZ: c.minZ, maxZ: c.maxZ, minY: 0, maxY: c.top }; });

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function rand(a, b) { return a + Math.random() * (b - a); }
function angDiff(a, b) { let d = a - b; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; }
function turnToward(cur, target, maxStep) { const d = angDiff(target, cur); return cur + clamp(d, -maxStep, maxStep); }
function fxSet(room, a, k, mul, dur) { a.fx[k] = { mul: mul, until: room.time + dur }; }
function fxMul(room, a, k) { const f = a.fx[k]; return f && room.time < f.until ? f.mul : 1; }
function fxOn(room, a, k) { const f = a.fx[k]; return !!f && room.time < f.until; }
function fwdOf(a) { return { x: Math.sin(a.yaw), z: Math.cos(a.yaw) }; }

function groundHeightAt(x, z, feetY, extra) {
  let g = 0;
  const all = extra ? colliders.concat(extra) : colliders;
  for (const c of all) {
    if (x >= c.minX && x <= c.maxX && z >= c.minZ && z <= c.maxZ && c.top <= feetY + 0.55 && c.top > g) g = c.top;
  }
  return g;
}
function collideCircle(pos, radius, feetY, extra) {
  const all = extra ? colliders.concat(extra) : colliders;
  for (const c of all) {
    if (feetY >= c.top - 0.3) continue;
    const cx = clamp(pos.x, c.minX, c.maxX), cz = clamp(pos.z, c.minZ, c.maxZ);
    const dx = pos.x - cx, dz = pos.z - cz;
    const d2 = dx * dx + dz * dz;
    if (d2 < radius * radius) {
      if (d2 > 1e-8) { const d = Math.sqrt(d2); pos.x = cx + dx / d * radius; pos.z = cz + dz / d * radius; }
      else {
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
function segAABB2D(x1, z1, x2, z2, c) {
  let tmin = 0, tmax = 1;
  const dx = x2 - x1, dz = z2 - z1;
  if (Math.abs(dx) < 1e-9) { if (x1 < c.minX || x1 > c.maxX) return false; }
  else { let t1 = (c.minX - x1) / dx, t2 = (c.maxX - x1) / dx; if (t1 > t2) { const t = t1; t1 = t2; t2 = t; } tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2); if (tmin > tmax) return false; }
  if (Math.abs(dz) < 1e-9) { if (z1 < c.minZ || z1 > c.maxZ) return false; }
  else { let t1 = (c.minZ - z1) / dz, t2 = (c.maxZ - z1) / dz; if (t1 > t2) { const t = t1; t1 = t2; t2 = t; } tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2); if (tmin > tmax) return false; }
  return true;
}
function losBlocked(room, a, b) {
  for (const c of colliders) { if (c.top >= 1.35 && segAABB2D(a.x, a.z, b.x, b.z, c)) return true; }
  for (const w of room.walls) { if (segAABB2D(a.x, a.z, b.x, b.z, w)) return true; }
  return false;
}
function rayBox(o, d, box) {
  let tmin = 0, tmax = 200;
  const axes = [['x', box.minX, box.maxX], ['y', box.minY, box.maxY], ['z', box.minZ, box.maxZ]];
  for (const ax of axes) {
    const o1 = o[ax[0]], d1 = d[ax[0]];
    if (Math.abs(d1) < 1e-9) { if (o1 < ax[1] || o1 > ax[2]) return -1; }
    else {
      let t1 = (ax[1] - o1) / d1, t2 = (ax[2] - o1) / d1;
      if (t1 > t2) { const t = t1; t1 = t2; t2 = t; }
      tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
      if (tmin > tmax) return -1;
    }
  }
  return tmin;
}
function coneDir(dir, spread) {
  const up = Math.abs(dir.y) > 0.9 ? { x: 1, y: 0, z: 0 } : { x: 0, y: 1, z: 0 };
  let rx = dir.y * up.z - dir.z * up.y, ry = dir.z * up.x - dir.x * up.z, rz = dir.x * up.y - dir.y * up.x;
  let rl = Math.hypot(rx, ry, rz) || 1; rx /= rl; ry /= rl; rz /= rl;
  const ux = ry * dir.z - rz * dir.y, uy = rz * dir.x - rx * dir.z, uz = rx * dir.y - ry * dir.x;
  const a = rand(0, Math.PI * 2), r = spread * Math.sqrt(Math.random());
  const ox = dir.x + rx * Math.cos(a) * r + ux * Math.sin(a) * r;
  const oy = dir.y + ry * Math.cos(a) * r + uy * Math.sin(a) * r;
  const oz = dir.z + rz * Math.cos(a) * r + uz * Math.sin(a) * r;
  const l = Math.hypot(ox, oy, oz) || 1;
  return { x: ox / l, y: oy / l, z: oz / l };
}
function eyeOf(a) { return { x: a.pos.x, y: a.pos.y + a.eyeH, z: a.pos.z }; }
function chestOf(a) { return { x: a.pos.x, y: a.pos.y + Math.max(0.72, a.eyeH - 0.35), z: a.pos.z }; }
function wallColliders(room) { return room.walls; }

let nextId = 1;
function makeAgent(room, leader, isBot, ws) {
  const a = {
    id: nextId++, leader: leader, isBot: isBot, ws: ws || null,
    pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, z: 0 }, vy: 0, grounded: true,
    yaw: rand(0, Math.PI * 2), pitch: 0, eyeH: EYE * leader.scale,
    hp: leader.hp, maxHp: leader.hp, shield: 0, alive: true,
    kills: 0, deaths: 0, ult: 0, cdQ: 0, fx: {}, ammo: 30, reloadT: 0, fireCd: 0,
    respawnT: 0, input: null, crouch: false,
    ai: { thinkT: rand(0, 0.2), target: null, los: false, dist: 99, strafeDir: 1, strafeT: 0, burstLeft: 0, burstPause: 0, stuckT: 0, randWP: null, randWPT: 0, lastX: 0, lastZ: 0 }
  };
  placeSpawn(room, a, null);
  fxSet(room, a, 'invuln', 1, 1.6);
  return a;
}
function placeSpawn(room, a, killer) {
  let best = mapData.spawns[0], bestScore = -1;
  for (const s of mapData.spawns) {
    let ok = true;
    for (const o of room.agents) {
      if (o !== a && o.alive && Math.hypot(o.pos.x - s[0], o.pos.z - s[1]) < 3) { ok = false; break; }
    }
    if (!ok) continue;
    let score = rand(0, 4) + (killer ? Math.hypot(killer.pos.x - s[0], killer.pos.z - s[1]) : 0);
    if (score > bestScore) { bestScore = score; best = s; }
  }
  a.pos.x = best[0]; a.pos.z = best[1];
  a.pos.y = groundHeightAt(best[0], best[1], 0, wallColliders(room));
  a.yaw = Math.atan2(-best[0], -best[1]);
  a.vy = 0; a.vel.x = 0; a.vel.z = 0;
  a.ai.lastX = a.pos.x; a.ai.lastZ = a.pos.z;
}
function respawnServe(room, a) {
  a.hp = a.maxHp; a.shield = 0; a.fx = {}; a.ammo = 30; a.reloadT = 0; a.fireCd = 0; a.cdQ = 0;
  a.alive = true;
  placeSpawn(room, a, null);
  fxSet(room, a, 'invuln', 1, 1.6);
}
function sendTo(a, obj) { if (a.ws && a.ws.readyState === 1) { try { a.ws.send(JSON.stringify(obj)); } catch (e) {} } }
function healServe(room, a, amount) {
  if (!a.alive) return;
  a.hp = Math.min(a.maxHp, a.hp + amount);
  room.pending.push({ kind: 'ring', x: a.pos.x, y: a.pos.y + 0.4, z: a.pos.z, color: 0x59ff8a, radius: 2 });
}

function damageServe(room, target, amount, attacker, head) {
  if (!target.alive || room.over) return;
  if (fxOn(room, target, 'invuln')) return;
  amount *= fxMul(room, target, 'resist');
  if (target.shield > 0) { const ab = Math.min(target.shield, amount); target.shield -= ab; amount -= ab; }
  if (amount <= 0) return;
  target.hp -= amount;
  room.pending.push({ kind: 'burst', tex: 'spark', color: head ? 0xff4040 : 0xffd23f, x: target.pos.x, y: target.pos.y + 1.2, z: target.pos.z, count: head ? 10 : 6 });
  if (attacker && attacker !== target) {
    attacker.ult = Math.min(100, attacker.ult + amount * 0.85);
    if (!attacker.isBot) sendTo(attacker, { type: 'event', kind: 'hit', amount: Math.round(amount), head: head, targetId: target.id });
  }
  if (!target.isBot) sendTo(target, { type: 'event', kind: 'hurt' });
  if (target.hp <= 0) {
    target.alive = false; target.deaths++; target.respawnT = 2.4;
    room.pending.push({ kind: 'burst', tex: 'flame', color: 0xff8c3a, x: target.pos.x, y: target.pos.y + 1.1, z: target.pos.z, count: 16 });
    if (attacker && attacker !== target) {
      attacker.kills++;
      attacker.ult = Math.min(100, attacker.ult + 25);
      room.pending.push({ kind: 'feed', attId: attacker.id, vicId: target.id, head: head });
      if (attacker.kills >= room.targetKills) {
        room.over = true;
        room.winnerId = attacker.id;
        room.pending.push({ kind: 'end', winnerId: attacker.id });
      }
    }
  }
}

function serverFire(room, shooter, dir, spread) {
  const eye = eyeOf(shooter);
  const d = coneDir(dir, spread);
  let bestT = 150, hitAgent = null, hitHead = false;
  for (const b of blockers3D) { const t = rayBox(eye, d, b); if (t >= 0 && t < bestT) { bestT = t; hitAgent = null; } }
  for (const w of room.walls) { const t = rayBox(eye, d, { minX: w.minX, maxX: w.maxX, minZ: w.minZ, maxZ: w.maxZ, minY: 0, maxY: w.top }); if (t >= 0 && t < bestT) { bestT = t; hitAgent = null; } }
  for (const e of room.agents) {
    if (e === shooter || !e.alive) continue;
    const r = 0.42 * e.leader.bulk;
    const ox = eye.x - e.pos.x, oz = eye.z - e.pos.z;
    const a2 = d.x * d.x + d.z * d.z;
    if (a2 < 1e-9) continue;
    const b2 = 2 * (ox * d.x + oz * d.z);
    const c2 = ox * ox + oz * oz - r * r;
    const disc = b2 * b2 - 4 * a2 * c2;
    if (disc < 0) continue;
    const sq = Math.sqrt(disc);
    let t = (-b2 - sq) / (2 * a2);
    if (t < 0) t = (-b2 + sq) / (2 * a2);
    if (t < 0 || t >= bestT) continue;
    const y = eye.y + d.y * t;
    if (y < e.pos.y - 0.05 || y > e.pos.y + 1.78 * e.leader.scale) continue;
    bestT = t; hitAgent = e;
    hitHead = (y - e.pos.y) > 1.42 * e.leader.scale;
  }
  const fwd = fwdOf(shooter);
  const from = { x: eye.x + fwd.x * 0.45 - Math.cos(shooter.yaw) * 0.15, y: eye.y - 0.12, z: eye.z + fwd.z * 0.45 + Math.sin(shooter.yaw) * 0.15 };
  const to = { x: eye.x + d.x * bestT, y: eye.y + d.y * bestT, z: eye.z + d.z * bestT };
  room.pending.push({ kind: 'shot', shooterId: shooter.id, from: [from.x, from.y, from.z], to: [to.x, to.y, to.z] });
  if (hitAgent) {
    let dmg = (shooter.isBot ? 13 : 25) * fxMul(room, shooter, 'dmgmul');
    if (bestT > 30) dmg *= 0.72;
    if (hitHead) dmg *= 2;
    damageServe(room, hitAgent, dmg, shooter, hitHead);
  }
}

function usePowerServe(room, a, slot) {
  if (!a.alive || room.over) return false;
  const id = a.leader.id;
  if (slot === 'q') { if (a.cdQ > 0) return false; a.cdQ = a.leader.q.cd; }
  else { if (a.ult < 100) return false; a.ult = 0; }
  if (slot === 'q') {
    if (id === 'trump') {
      const f = fwdOf(a);
      const px = a.pos.x + f.x * 1.9, pz = a.pos.z + f.z * 1.9;
      const py = groundHeightAt(px, pz, a.pos.y, wallColliders(room)) + 1.15;
      const ex = Math.abs(Math.cos(a.yaw)) * 2.2 + Math.abs(Math.sin(a.yaw)) * 0.2;
      const ez = Math.abs(Math.sin(a.yaw)) * 2.2 + Math.abs(Math.cos(a.yaw)) * 0.2;
      const wall = { id: room.nextWallId++, x: px, y: py, z: pz, yaw: a.yaw, minX: px - ex, maxX: px + ex, minZ: pz - ez, maxZ: pz + ez, top: py + 1.15, until: room.time + 4.5 };
      room.walls.push(wall);
      room.pending.push({ kind: 'wall', id: wall.id, x: wall.x, y: wall.y, z: wall.z, yaw: wall.yaw, minX: wall.minX, maxX: wall.maxX, minZ: wall.minZ, maxZ: wall.maxZ, top: wall.top });
    } else if (id === 'putin') {
      let dx = Math.sin(a.yaw), dz = Math.cos(a.yaw);
      if (a.isBot && a.ai.target && a.ai.target.alive) { const vx = a.ai.target.pos.x - a.pos.x, vz = a.ai.target.pos.z - a.pos.z; const l = Math.hypot(vx, vz) || 1; dx = vx / l; dz = vz / l; }
      const ox = a.pos.x, oy = a.pos.y, oz = a.pos.z;
      a.pos.x = clamp(a.pos.x + dx * 8, -28, 28); a.pos.z = clamp(a.pos.z + dz * 8, -28, 28);
      a.pos.y = groundHeightAt(a.pos.x, a.pos.z, 0, wallColliders(room));
      collideCircle(a.pos, 0.45, a.pos.y, wallColliders(room));
      a.vel.x = 0; a.vel.z = 0;
      room.pending.push({ kind: 'teleport', agentId: a.id, x: ox, y: oy + 1, z: oz });
      room.pending.push({ kind: 'ring', x: a.pos.x, y: a.pos.y + 0.3, z: a.pos.z, color: 0xb48cff, radius: 3 });
    } else if (id === 'xi') { fxSet(room, a, 'speed', 1.35, 5); fxSet(room, a, 'resist', 0.75, 5); }
    else if (id === 'macron') {
      for (const e of room.agents) { if (e !== a && e.alive && Math.hypot(e.pos.x - a.pos.x, e.pos.z - a.pos.z) <= 22) { fxSet(room, e, 'aimerr', 2.3, 4); fxSet(room, e, 'slow', 0.8, 4); } }
      room.pending.push({ kind: 'ring', x: a.pos.x, y: a.pos.y + 0.4, z: a.pos.z, color: 0x9fdcff, radius: 6 });
    } else if (id === 'lula') { healServe(room, a, 35); fxSet(room, a, 'speed', 1.2, 4); }
    else if (id === 'sheinbaum') {
      let best = null, bd = 19;
      for (const e of room.agents) { if (e !== a && e.alive) { const d = Math.hypot(e.pos.x - a.pos.x, e.pos.z - a.pos.z); if (d < bd) { bd = d; best = e; } } }
      if (best) { fxSet(room, best, 'disarm', 1, 2.5); room.pending.push({ kind: 'ring', x: best.pos.x, y: best.pos.y + 1, z: best.pos.z, color: 0x44ffee, radius: 2.5 }); }
    }
  } else {
    if (id === 'trump') { fxSet(room, a, 'invuln', 1, 4); healServe(room, a, 40); }
    else if (id === 'putin') {
      for (const e of room.agents) { if (e !== a && e.alive && Math.hypot(e.pos.x - a.pos.x, e.pos.z - a.pos.z) <= 13) fxSet(room, e, 'slow', 0.55, 4); }
      room.pending.push({ kind: 'ring', x: a.pos.x, y: a.pos.y + 0.3, z: a.pos.z, color: 0x9fdcff, radius: 13 });
    } else if (id === 'xi') { fxSet(room, a, 'firerate', 2.0, 6); fxSet(room, a, 'dmgmul', 1.5, 6); }
    else if (id === 'macron') { for (const e of room.agents) { if (e !== a && e.alive) { fxSet(room, e, 'slow', 0.5, 4); fxSet(room, e, 'aimerr', 2.0, 4); } } }
    else if (id === 'lula') { healServe(room, a, 50); a.shield = Math.min(50, a.shield + 50); }
    else if (id === 'sheinbaum') {
      room.pending.push({ kind: 'ring', x: a.pos.x, y: a.pos.y + 0.3, z: a.pos.z, color: 0xffd23f, radius: 10 });
      room.pending.push({ kind: 'burst', tex: 'flame', color: 0xffd23f, x: a.pos.x, y: a.pos.y + 1, z: a.pos.z, count: 24 });
      for (const e of room.agents.slice()) {
        if (e !== a && e.alive && Math.hypot(e.pos.x - a.pos.x, e.pos.z - a.pos.z) <= 10) { fxSet(room, e, 'disarm', 1, 2); damageServe(room, e, 45, a, false); }
      }
    }
  }
  return true;
}

function stepPhysics(room, a, dt) {
  const g = groundHeightAt(a.pos.x, a.pos.z, a.pos.y, wallColliders(room));
  if (a.pos.y <= g + 0.02 && a.vy <= 0) { a.pos.y = g; a.vy = 0; a.grounded = true; }
  else {
    a.vy -= GRAV * dt;
    a.pos.y += a.vy * dt;
    a.grounded = false;
    if (a.pos.y < g) { a.pos.y = g; a.vy = 0; a.grounded = true; }
  }
}
function moveServe(room, a, dirX, dirZ, speed, dt) {
  const rate = a.grounded ? 10 : 2.2;
  const k = 1 - Math.exp(-rate * dt);
  a.vel.x += (dirX * speed - a.vel.x) * k;
  a.vel.z += (dirZ * speed - a.vel.z) * k;
  a.pos.x += a.vel.x * dt;
  a.pos.z += a.vel.z * dt;
  collideCircle(a.pos, 0.45, a.pos.y, wallColliders(room));
  stepPhysics(room, a, dt);
}
function tryFireBot(room, a, target) {
  if (a.reloadT > 0 || fxOn(room, a, 'disarm')) return;
  if (a.ammo <= 0) { a.reloadT = 1.5; a.ammo = 30; return; }
  a.ammo--;
  a.fireCd = 0.13 / fxMul(room, a, 'firerate');
  const eye = eyeOf(a);
  const goal = chestOf(target);
  goal.x += rand(-0.15, 0.15); goal.y += rand(-0.05, 0.2); goal.z += rand(-0.15, 0.15);
  let dx = goal.x - eye.x, dy = goal.y - eye.y, dz = goal.z - eye.z;
  const dist = Math.hypot(dx, dy, dz) || 1;
  dx /= dist; dy /= dist; dz /= dist;
  let err = (0.022 + dist * 0.0011) * fxMul(room, target, 'aimerr') * fxMul(room, target, 'slow');
  if (fxMul(room, target, 'slow') < 1) err *= 1.4;
  serverFire(room, a, { x: dx, y: dy, z: dz }, err);
}
function botThinkServe(room, a, dt) {
  const ai = a.ai;
  ai.thinkT -= dt;
  if (ai.thinkT > 0) return;
  ai.thinkT = 0.18;
  let best = null, bestScore = 1e9, nearest = null, nd = 1e9;
  for (const e of room.agents) {
    if (e === a || !e.alive) continue;
    const d = Math.hypot(e.pos.x - a.pos.x, e.pos.z - a.pos.z);
    if (d < nd) { nd = d; nearest = e; }
    if (d < 46 && !losBlocked(room, a.pos, e.pos) && d < bestScore) { bestScore = d; best = e; }
  }
  ai.target = best || nearest;
  ai.los = !!best;
  ai.dist = ai.target ? Math.hypot(ai.target.pos.x - a.pos.x, ai.target.pos.z - a.pos.z) : 99;
  const id = a.leader.id;
  const lowHp = a.hp < a.maxHp * 0.45;
  if (a.cdQ <= 0) {
    if (id === 'trump' && (ai.los || lowHp)) usePowerServe(room, a, 'q');
    else if (id === 'putin' && !ai.los && ai.dist > 14) usePowerServe(room, a, 'q');
    else if (id === 'xi' && ai.los) usePowerServe(room, a, 'q');
    else if (id === 'macron' && ai.los) usePowerServe(room, a, 'q');
    else if (id === 'lula' && a.hp < a.maxHp * 0.62) usePowerServe(room, a, 'q');
    else if (id === 'sheinbaum' && ai.los && ai.dist < 18) usePowerServe(room, a, 'q');
  }
  if (a.ult >= 100) {
    let use = false;
    if (id === 'trump') use = lowHp || ai.los;
    else if (id === 'putin') use = ai.los && ai.dist < 14;
    else if (id === 'xi') use = ai.los;
    else if (id === 'macron') use = ai.los || lowHp;
    else if (id === 'lula') use = a.hp < a.maxHp * 0.55;
    else if (id === 'sheinbaum') use = ai.dist < 11 || lowHp;
    if (use) usePowerServe(room, a, 'e');
  }
}
function botUpdateServe(room, a, dt) {
  botThinkServe(room, a, dt);
  const ai = a.ai;
  let mx = 0, mz = 0, has = false, faceX = null, faceZ = null;
  ai.strafeT -= dt;
  if (ai.strafeT <= 0) { ai.strafeT = rand(1.1, 2.4); if (Math.random() < 0.45) ai.strafeDir *= -1; }
  if (ai.target && ai.target.alive) {
    const tp = ai.target.pos;
    let vx = tp.x - a.pos.x, vz = tp.z - a.pos.z;
    const dist = Math.hypot(vx, vz);
    const tl = dist || 1; vx /= tl; vz /= tl;
    if (ai.los) {
      faceX = vx; faceZ = vz;
      const px = -vz * ai.strafeDir, pz = vx * ai.strafeDir;
      if (dist > 17) { mx = vx * 0.9 + px * 0.45; mz = vz * 0.9 + pz * 0.45; }
      else if (dist < 6.5) { mx = -vx * 0.8 + px * 0.5; mz = -vz * 0.8 + pz * 0.5; }
      else { mx = px * 0.72; mz = pz * 0.72; }
      has = true;
      if (dist < 36) {
        const ang = Math.abs(angDiff(Math.atan2(vx, vz), a.yaw));
        if (ang < 0.55) {
          if (ai.burstPause > 0) ai.burstPause -= dt;
          else {
            if (ai.burstLeft <= 0) ai.burstLeft = Math.floor(rand(3, 7));
            if (a.fireCd <= 0 && a.reloadT <= 0 && !fxOn(room, a, 'disarm')) {
              tryFireBot(room, a, ai.target);
              ai.burstLeft--;
              if (ai.burstLeft <= 0) ai.burstPause = rand(0.6, 1.3);
            }
          }
        }
      }
    } else {
      ai.randWPT -= dt;
      let wp = null;
      if (ai.randWP && ai.randWPT > 0) wp = ai.randWP;
      else {
        let bs = 1e9;
        for (const w of mapData.waypoints) {
          const s = Math.hypot(w[0] - tp.x, w[1] - tp.z) + Math.hypot(w[0] - a.pos.x, w[1] - a.pos.z) * 0.4;
          if (s < bs) { bs = s; wp = w; }
        }
      }
      if (wp) { mx = wp[0] - a.pos.x; mz = wp[1] - a.pos.z; const l = Math.hypot(mx, mz) || 1; mx /= l; mz /= l; has = true; }
    }
  }
  const moved = Math.hypot(a.pos.x - ai.lastX, a.pos.z - ai.lastZ);
  if (has && moved < dt * 1.2) {
    ai.stuckT += dt;
    if (ai.stuckT > 0.8) {
      ai.stuckT = 0;
      ai.randWP = mapData.waypoints[Math.floor(Math.random() * mapData.waypoints.length)];
      ai.randWPT = 2.2;
      ai.strafeDir *= -1;
    }
  } else ai.stuckT = Math.max(0, ai.stuckT - dt);
  ai.lastX = a.pos.x; ai.lastZ = a.pos.z;
  const speed = a.leader.speed * fxMul(room, a, 'speed') * fxMul(room, a, 'slow');
  if (has) {
    const l = Math.hypot(mx, mz) || 1;
    moveServe(room, a, mx / l, mz / l, speed, dt);
    if (faceX === null) { faceX = mx / l; faceZ = mz / l; }
  } else moveServe(room, a, 0, 0, 0, dt);
  if (faceX !== null) a.yaw = turnToward(a.yaw, Math.atan2(faceX, faceZ), dt * 7);
}
function humanUpdateServe(room, a, dt) {
  const inp = a.input;
  if (!inp) { moveServe(room, a, 0, 0, 0, dt); return; }
  a.yaw = inp.yaw; a.pitch = clamp(inp.pitch || 0, -1.45, 1.45);
  const crouchT = inp.crouch ? 1.02 : EYE * a.leader.scale;
  a.eyeH += (crouchT - a.eyeH) * Math.min(1, dt * 12);
  a.crouch = !!inp.crouch;
  const f = fwdOf(a);
  const rx = -Math.cos(a.yaw), rz = Math.sin(a.yaw);
  let wx = f.x * inp.mz + rx * inp.mx;
  let wz = f.z * inp.mz + rz * inp.mx;
  const wl = Math.hypot(wx, wz);
  let speed = (inp.sprint && inp.mz > 0 ? 7.4 : 5.2) * fxMul(room, a, 'speed') * fxMul(room, a, 'slow');
  if (inp.ads) speed *= 0.55;
  if (inp.crouch) speed *= 0.52;
  if (wl > 0.001) { wx /= wl; wz /= wl; moveServe(room, a, wx, wz, speed, dt); }
  else moveServe(room, a, 0, 0, 0, dt);
  if (inp.jump && a.grounded) { a.vy = 5.4; a.grounded = false; }
  if (inp.reload && a.reloadT <= 0 && a.ammo < 30) a.reloadT = 1.35;
  if (inp.q) usePowerServe(room, a, 'q');
  if (inp.e) usePowerServe(room, a, 'e');
  if (inp.fire && a.fireCd <= 0 && a.reloadT <= 0 && !fxOn(room, a, 'disarm')) {
    if (a.ammo <= 0) a.reloadT = 1.35;
    else {
      a.ammo--;
      a.fireCd = 0.105 / fxMul(room, a, 'firerate');
      const cp = Math.cos(a.pitch);
      const dir = { x: Math.sin(a.yaw) * cp, y: Math.sin(a.pitch), z: Math.cos(a.yaw) * cp };
      const spd = Math.hypot(a.vel.x, a.vel.z);
      let spread = inp.ads ? 0.002 : (spd > 0.5 ? 0.012 : 0.009);
      if (inp.crouch) spread *= 0.55;
      serverFire(room, a, dir, spread);
    }
  }
}
function agentTimers(room, a, dt) {
  if (a.cdQ > 0) a.cdQ -= dt;
  if (a.fireCd > 0) a.fireCd -= dt;
  if (!a.alive) {
    a.respawnT -= dt;
    if (a.respawnT <= 0 && !room.over) respawnServe(room, a);
    return;
  }
  if (a.reloadT > 0) { a.reloadT -= dt; if (a.reloadT <= 0) a.ammo = 30; }
}
function roomTick(room, dt) {
  if (room.over) return;
  room.time += dt;
  room.walls = room.walls.filter(function(w){ return room.time < w.until; });
  for (const a of room.agents) {
    agentTimers(room, a, dt);
    if (!a.alive) continue;
    if (a.isBot) botUpdateServe(room, a, dt);
    else humanUpdateServe(room, a, dt);
    if (room.over) break;
  }
}
function snapshotOf(room) {
  return room.agents.map(function(a){
    return { id: a.id, leaderId: a.leader.id, isBot: a.isBot, x: +a.pos.x.toFixed(2), y: +a.pos.y.toFixed(2), z: +a.pos.z.toFixed(2), yaw: +a.yaw.toFixed(3), hp: Math.max(0, Math.ceil(a.hp)), maxHp: a.maxHp, shield: Math.round(a.shield), alive: a.alive, kills: a.kills, deaths: a.deaths, ammo: a.ammo, ult: Math.floor(a.ult), cdQ: +Math.max(0, a.cdQ).toFixed(1), crouch: !!a.crouch && !a.isBot };
  });
}
function sendSnapshots(room) {
  const evs = room.pending;
  room.pending = [];
  const snap = { type: 'snap', tick: room.tick, agents: snapshotOf(room), events: evs, over: room.over, winnerId: room.winnerId || null };
  const txt = JSON.stringify(snap);
  for (const a of room.agents) { if (!a.isBot && a.ws && a.ws.readyState === 1) { try { a.ws.send(txt); } catch (e) {} } }
}

const rooms = new Map();
function genCode() {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  let code = '';
  for (let i = 0; i < 4; i++) code += letters[Math.floor(Math.random() * letters.length)];
  return code;
}
function createRoom(hostWs, leaderId, target) {
  let code = genCode();
  while (rooms.has(code)) code = genCode();
  const room = { code: code, agents: [], walls: [], pending: [], time: 0, tick: 0, over: false, winnerId: null, targetKills: target || 15, nextWallId: 1 };
  const taken = new Set();
  let hostLeader = LEADERS.find(function(l){ return l.id === leaderId; }) || LEADERS[0];
  taken.add(hostLeader.id);
  const host = makeAgent(room, hostLeader, false, hostWs);
  room.agents.push(host);
  for (const L of LEADERS) {
    if (taken.has(L.id)) continue;
    room.agents.push(makeAgent(room, L, true, null));
  }
  rooms.set(code, room);
  return { room: room, host: host };
}

const httpServer = http.createServer(function(req, res) {
  if (req.url === '/health') { res.writeHead(200, { 'Content-Type': 'text/plain' }); res.end('ok'); }
  else { res.writeHead(404); res.end('not found'); }
});
const wss = new WebSocketServer({ server: httpServer });
wss.on('connection', function(ws) {
  console.log('cliente WS conectado');
  let myAgent = null, myRoom = null;
  ws.on('message', function(raw) {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch (e) { return; }
    if (msg.t === 'create') {
      if (myAgent) return;
      const made = createRoom(ws, String(msg.leaderId || 'trump'), parseInt(msg.target || '15', 10) || 15);
      myRoom = made.room; myAgent = made.host;
      ws.send(JSON.stringify({ type: 'welcome', id: myAgent.id, code: myRoom.code, leaderId: myAgent.leader.id, target: myRoom.targetKills }));
      return;
    }
    if (msg.t === 'join') {
      if (myAgent) return;
      const code = String(msg.code || '').toUpperCase().trim();
      const room = rooms.get(code);
      if (!room) { ws.send(JSON.stringify({ type: 'error', message: 'Sala no encontrada' })); return; }
      const bot = room.agents.find(function(a){ return a.isBot; });
      if (!bot) { ws.send(JSON.stringify({ type: 'error', message: 'Sala llena' })); return; }
      bot.isBot = false; bot.ws = ws;
      myRoom = room; myAgent = bot;
      ws.send(JSON.stringify({ type: 'welcome', id: bot.id, code: room.code, leaderId: bot.leader.id, target: room.targetKills }));
      return;
    }
    if (msg.t === 'in' && myAgent) {
      myAgent.input = {
        yaw: +msg.yaw || 0, pitch: clamp(+msg.pitch || 0, -1.45, 1.45),
        mx: clamp(+msg.mx || 0, -1, 1), mz: clamp(+msg.mz || 0, -1, 1),
        sprint: !!msg.sprint, crouch: !!msg.crouch, ads: !!msg.ads,
        jump: !!msg.jump, fire: !!msg.fire, reload: !!msg.reload, q: !!msg.q, e: !!msg.e
      };
    }
  });
  ws.on('close', function() {
    if (myAgent) { myAgent.ws = null; myAgent.isBot = true; myAgent.input = null; }
  });
});

let snapAcc = 0;
setInterval(function() {
  for (const room of rooms.values()) {
    room.tick++;
    roomTick(room, TICK);
  }
}, TICK * 1000);
setInterval(function() {
  for (const room of rooms.values()) sendSnapshots(room);
}, 66);

httpServer.listen(PORT, function() { console.log('Arena MP server escuchando en puerto ' + PORT); });
