// PITCH ZERO — sim (A2). Pure JS, no Three.js dependency, stepped
// deterministically from node (QA) and from the renderer.
// Coordinates: pitch length X (±22), width Z (±14), height Y. Centre (0,0,0).
// Blue attacks +X, Red attacks −X. 3v3 = GK + 2 outfield per side.

export const PITCH = { halfX: 22, halfZ: 14 };
export const GOAL = { halfWidth: 3.6, height: 2.6, depth: 1.8 };
export const PLAYER_R = 0.45;
export const BALL_R = 0.35;

export const TUNING = {
  dt: 1 / 60,
  walk: 7.0,
  sprint: 10.5,
  accel: 40,
  decel: 30,
  dribbleCap: 8.0,
  trapDist: 1.1,
  trapSpeed: 6,
  dribbleOffset: 0.65,
  gravity: -18,
  groundBounce: 0.35,
  rollingFriction: 0.35, // /s, grounded only
  wallRestitution: 0.55,
  wallStopSpeed: 1.5,
  postRestitution: 0.6,
  maxBallSpeed: 26,
  matchLength: 120,
  countdownLength: 2.4,
  goalFreeze: 2.5,
  kickoffPause: 0.8,
  kickoffShootLockout: 1.0,
  possessionGrace: 0.15,
  gkSpeed: 5,
  gkDiveSpeed: 9,
  gkSaveRadius: 1.6, // predicted-crossing distance from GK that triggers a dive
  gkCatchSpeed: 20, // ball slower than this is caught, faster is parried
  aiSpeed: 6.0,
  redSpeed: 6.5,
  // A2
  passSpeed: 14,
  passLead: 0.35,
  passCooldown: 0.35,
  passTrapBonus: 1.3,
  passReceiverWindow: 0.8,
  tackleLungeSpeed: 6, // added to current velocity toward carrier
  tackleLungeTime: 0.18,
  tackleRange: 1.4,
  tackleCooldown: 0.9,
  tackleWhiff: 0.45,
  tackleConeDeg: 120, // tackler must be inside this cone in FRONT of carrier
  switchLockout: 0.35,
  redReaction: 0.25,
  redShootRange: 14,
  redShootErrorMult: 1.2,
};

const PLAYER_DEFS = [
  { id: 'blue-GK', team: 'blue', role: 'GK', num: 1, homeX: -21.2, homeZ: 0, facing: 0 },
  { id: 'blue-DF', team: 'blue', role: 'DF', num: 4, homeX: -8, homeZ: -6, facing: 0 },
  { id: 'blue-FW', team: 'blue', role: 'FW', num: 9, homeX: -1.5, homeZ: 0, facing: 0 },
  { id: 'red-GK', team: 'red', role: 'GK', num: 1, homeX: 21.2, homeZ: 0, facing: Math.PI },
  { id: 'red-DF', team: 'red', role: 'DF', num: 4, homeX: 8, homeZ: 5, facing: Math.PI },
  { id: 'red-FW', team: 'red', role: 'FW', num: 10, homeX: 5, homeZ: -4, facing: Math.PI },
];

export function createMatch() {
  const m = {
    state: 'MENU', // MENU | COUNTDOWN | PLAY | GOAL | KICKOFF | FULLTIME | PAUSE
    prevState: null,
    clock: TUNING.matchLength,
    score: { blue: 0, red: 0 },
    countdownT: 0,
    goalT: 0,
    kickoffT: 0,
    stuckT: 0, // A3: how long a loose ball has (nearly) stopped
    grace: 0,
    time: 0,
    kickoffTeam: 'blue',
    passCooldown: 0,
    switchLockoutT: 0,
    shootLockoutT: 0,
    redDecisionT: 0,
    passTargetId: null,
    passReceiverId: null,
    passLead: null,
    passReceiverUntil: 0,
    players: PLAYER_DEFS.map((d) => ({
      ...d, x: d.homeX, z: d.homeZ, vx: 0, vz: 0, controlled: false, speed: 0,
      tackleCd: 0, lungeT: 0, lungeX: 0, lungeZ: 0, lungeConeOk: true, whiffT: 0,
      holdT: 0, gkMode: 'track', gkTimer: 0, gkDiveZ: 0,
    })),
    ball: { x: 0, y: BALL_R, z: 0, vx: 0, vy: 0, vz: 0, owner: null, shot: false, shotTeam: null },
    events: [],
  };
  m.players.find((p) => p.id === 'blue-FW').controlled = true;
  return m;
}

export function logEvent(m, type, detail) {
  m.events.push({ t: +m.time.toFixed(2), type, ...detail });
  if (m.events.length > 50) m.events.splice(0, m.events.length - 50);
}

export function playerById(m, id) {
  return m.players.find((p) => p.id === id) || null;
}

export function controlledPlayer(m) {
  return m.players.find((p) => p.controlled) || null;
}

export function ownerPlayer(m) {
  return m.ball.owner ? playerById(m, m.ball.owner) : null;
}

function teamOf(m, id) {
  const p = id ? playerById(m, id) : null;
  return p ? p.team : null;
}

// --- possession: trapBall / looseBall / passBall are the ONLY writers of
// ball.owner, except doGoal (goal event) and resetKickoff (kickoff event).
export function trapBall(m, p) {
  m.ball.owner = p.id;
  m.ball.vx = m.ball.vy = m.ball.vz = 0;
  m.ball.shot = false;
  m.grace = TUNING.possessionGrace;
  if (m.passReceiverId === p.id) { m.passReceiverId = null; m.passLead = null; }
  logEvent(m, 'possession', { by: p.id });
}
export function looseBall(m, vx = 0, vy = 0, vz = 0) {
  const prev = m.ball.owner;
  m.ball.owner = null;
  m.ball.vx = vx; m.ball.vy = vy; m.ball.vz = vz;
  m.ball.shot = false;
  m.grace = TUNING.possessionGrace;
  logEvent(m, 'loose', { from: prev });
}
// Ball leaves the foot without a new owner yet (pass / shot / parry).
function releaseBall(m, vx, vy, vz, isShot, team) {
  m.ball.owner = null;
  m.ball.vx = vx; m.ball.vy = vy; m.ball.vz = vz;
  m.ball.shot = !!isShot;
  m.ball.shotTeam = team || null;
  m.grace = TUNING.possessionGrace;
}

function resetPositions(m) {
  for (const p of m.players) {
    p.x = p.homeX; p.z = p.homeZ; p.vx = 0; p.vz = 0;
    p.facing = p.team === 'blue' ? 0 : Math.PI;
    p.tackleCd = 0; p.lungeT = 0; p.whiffT = 0; p.holdT = 0;
    p.gkMode = 'track'; p.gkTimer = 0;
  }
}

export function resetKickoff(m, kickingTeam) {
  resetPositions(m);
  m.kickoffTeam = kickingTeam;
  const taker = kickingTeam === 'blue'
    ? playerById(m, 'blue-FW') : playerById(m, 'red-FW');
  taker.x = kickingTeam === 'blue' ? -0.9 : 0.9;
  taker.z = 0;
  taker.facing = kickingTeam === 'blue' ? 0 : Math.PI;
  m.ball.x = 0; m.ball.y = BALL_R; m.ball.z = 0;
  m.ball.vx = m.ball.vy = m.ball.vz = 0;
  m.ball.owner = taker.id;
  m.ball.shot = false;
  m.grace = TUNING.possessionGrace;
  m.passTargetId = null; m.passReceiverId = null; m.passLead = null;
  logEvent(m, 'kickoff', { team: kickingTeam, taker: taker.id });
  // Control follows the kickoff taker when Blue kicks off; when Red kicks
  // off, control goes to the nearest Blue outfield player to the ball.
  if (kickingTeam === 'blue') setControl(m, taker, 'kickoff');
  else {
    const nearest = nearestOutfield(m, 'blue', m.ball.x, m.ball.z);
    if (nearest) setControl(m, nearest, 'kickoff');
  }
}

export function startMatch(m) {
  m.score.blue = 0; m.score.red = 0;
  m.clock = TUNING.matchLength;
  m.time = 0;
  m.events.length = 0;
  m.passCooldown = 0; m.switchLockoutT = 0; m.shootLockoutT = 0;
  resetKickoff(m, 'blue');
  m.state = 'COUNTDOWN';
  m.countdownT = TUNING.countdownLength;
  logEvent(m, 'state', { to: 'COUNTDOWN' });
}

// Goal = ball centre crosses goal-line plane (|x| >= 22) with |z| <= 3.6, y < 2.6.
// Pure segment test so a fast ball cannot tunnel the line.
export function goalOnSegment(prev, next) {
  for (const [lineX, team] of [[PITCH.halfX, 'blue'], [-PITCH.halfX, 'red']]) {
    const crossed = (prev.x - lineX) * (next.x - lineX) <= 0 && prev.x !== next.x;
    if (!crossed) continue;
    const t = (lineX - prev.x) / (next.x - prev.x);
    if (t < 0 || t > 1) continue;
    const z = prev.z + (next.z - prev.z) * t;
    const y = prev.y + (next.y - prev.y) * t;
    if (Math.abs(z) <= GOAL.halfWidth && y < GOAL.height) return team;
  }
  return null;
}

function doGoal(m, team) {
  m.score[team] += 1;
  logEvent(m, 'goal', { team, score: `${m.score.blue}-${m.score.red}` });
  m.ball.owner = null;
  m.ball.vx = m.ball.vy = m.ball.vz = 0;
  m.ball.shot = false;
  m.state = 'GOAL';
  m.goalT = TUNING.goalFreeze;
  m.kickoffTeam = team === 'blue' ? 'red' : 'blue'; // conceding team kicks off
}

export function forceGoal(m, team) {
  if (m.state !== 'PLAY') return false;
  doGoal(m, team);
  return true;
}

// --- passing ---
export function nearestOpponentDist(m, p) {
  let best = Infinity;
  for (const q of m.players) {
    if (q.team === p.team) continue;
    best = Math.min(best, Math.hypot(q.x - p.x, q.z - p.z));
  }
  return best;
}

// Target = best score: alignment with movement/aim (60%) + openness (40%).
export function computePassTarget(m, owner) {
  const mates = m.players.filter((p) => p.team === owner.team && p.role !== 'GK' && p.id !== owner.id);
  if (!mates.length) return null;
  // Aim/move direction: owner velocity if moving, else facing.
  let dx = Math.cos(owner.facing), dz = Math.sin(owner.facing);
  const sp = Math.hypot(owner.vx, owner.vz);
  if (sp > 0.5) { dx = owner.vx / sp; dz = owner.vz / sp; }
  let best = null, bestScore = -Infinity;
  for (const mate of mates) {
    const vx = mate.x - owner.x, vz = mate.z - owner.z;
    const d = Math.hypot(vx, vz) || 1;
    const align = (vx / d) * dx + (vz / d) * dz; // -1..1
    const alignN = (align + 1) / 2; // 0..1
    const openN = Math.min(1, nearestOpponentDist(m, mate) / 10);
    const score = 0.6 * alignN + 0.4 * openN;
    if (score > bestScore) { bestScore = score; best = mate; }
  }
  return best;
}

export function doPass(m, passer) {
  if (m.state !== 'PLAY') return false;
  if (m.ball.owner !== passer.id) return false;
  if (m.passCooldown > 0) return false;
  const target = computePassTarget(m, passer);
  if (!target) return false;
  const leadX = target.x + target.vx * TUNING.passLead;
  const leadZ = target.z + target.vz * TUNING.passLead;
  const dx = leadX - m.ball.x, dz = leadZ - m.ball.z;
  const d = Math.hypot(dx, dz) || 1;
  releaseBall(m, (dx / d) * TUNING.passSpeed, 0, (dz / d) * TUNING.passSpeed, false, passer.team);
  m.passReceiverId = target.id;
  m.passLead = { x: leadX, z: leadZ };
  m.passReceiverUntil = m.time + TUNING.passReceiverWindow;
  m.passCooldown = TUNING.passCooldown;
  logEvent(m, 'pass', { from: passer.id, to: target.id });
  return true;
}

// --- shooting ---
// aim: { z } inside the goal mouth, or null for auto-aim. Returns shot speed or 0.
export function shotParams(m, shooter, sprinting, aimZ) {
  const goalX = shooter.team === 'blue' ? PITCH.halfX : -PITCH.halfX;
  const dist = Math.hypot(goalX - shooter.x, (aimZ ?? 0) - shooter.z);
  let speed;
  if (dist <= 6) speed = 16;
  else if (dist >= 18) speed = 24;
  else speed = 16 + ((dist - 6) / 12) * 8;
  // Shot from own half capped at 17 u/s.
  const ownHalf = shooter.team === 'blue' ? shooter.x < 0 : shooter.x > 0;
  if (ownHalf) speed = Math.min(speed, 17);
  let err;
  if (dist <= 8) err = 0.4;
  else if (dist >= 18) err = 1.2;
  else err = 0.4 + ((dist - 8) / 10) * 0.8;
  if (shooter.team === 'red') err *= TUNING.redShootErrorMult;
  if (sprinting) { speed *= 1.1; err *= 1.25; }
  speed = Math.min(speed, TUNING.maxBallSpeed);
  return { speed, err, dist, goalX };
}

export function doShoot(m, shooter, opts = {}) {
  if (m.state !== 'PLAY') return 0;
  if (m.ball.owner !== shooter.id) return 0; // no shot without possession
  if (m.shootLockoutT > 0 && shooter.id === playerById(m, m.kickoffTeam === 'blue' ? 'blue-FW' : 'red-FW')?.id) return 0;
  const sprinting = !!opts.sprint;
  // Aim: mouse aim (opts.aimZ, already clamped by caller) else auto-aim centre ± error.
  const { speed, err, goalX } = shotParams(m, shooter, sprinting, opts.aimZ);
  let aimZ;
  if (opts.aimZ !== undefined && opts.aimZ !== null) {
    aimZ = Math.max(-(GOAL.halfWidth - 0.4), Math.min(GOAL.halfWidth - 0.4, opts.aimZ));
  } else {
    aimZ = (Math.random() * 2 - 1) * err;
    aimZ = Math.max(-(GOAL.halfWidth - 0.4), Math.min(GOAL.halfWidth - 0.4, aimZ));
  }
  const dx = goalX - m.ball.x, dz = aimZ - m.ball.z;
  const d = Math.hypot(dx, dz) || 1;
  releaseBall(m, (dx / d) * speed, 2.5, (dz / d) * speed, true, shooter.team);
  logEvent(m, 'shot', { by: shooter.id, speed: +speed.toFixed(1), aimZ: +aimZ.toFixed(2) });
  return speed;
}

// --- tackling (human-controlled player only) ---
export function doTackle(m, tackler) {
  if (m.state !== 'PLAY') return false;
  if (tackler.tackleCd > 0 || tackler.lungeT > 0) return false;
  const carrier = ownerPlayer(m);
  if (!carrier) return false; // nothing to steal; loose ball is trapped, not tackled
  if (carrier.team === tackler.team) return false;
  const dx = carrier.x - tackler.x, dz = carrier.z - tackler.z;
  const d = Math.hypot(dx, dz) || 1;
  tackler.lungeT = TUNING.tackleLungeTime;
  tackler.lungeX = dx / d; tackler.lungeZ = dz / d;
  tackler.tackleCd = TUNING.tackleCooldown;
  // Cone is judged at initiation: a lunge that starts behind the carrier
  // cannot steal by running through the carrier's body to the front.
  const fx = Math.cos(carrier.facing), fz = Math.sin(carrier.facing);
  const dot0 = fx * ((tackler.x - carrier.x) / (d || 1)) + fz * ((tackler.z - carrier.z) / (d || 1));
  tackler.lungeConeOk = dot0 >= Math.cos((TUNING.tackleConeDeg / 2) * Math.PI / 180);
  logEvent(m, 'tackle-attempt', { by: tackler.id, target: carrier.id });
  return true;
}

// Called during a lunge; returns true on a successful steal.
function tackleCheck(m, tackler) {
  const carrier = ownerPlayer(m);
  if (!carrier || carrier.team === tackler.team) return false;
  if (!tackler.lungeConeOk) return false; // judged at lunge initiation
  const d = Math.hypot(carrier.x - tackler.x, carrier.z - tackler.z);
  if (d > TUNING.tackleRange) return false;
  // Ball pops loose 3 u/s away from the tackler.
  const ax = carrier.x - tackler.x, az = carrier.z - tackler.z;
  const ad = Math.hypot(ax, az) || 1;
  looseBall(m, (ax / ad) * 3, 0, (az / ad) * 3);
  logEvent(m, 'tackle', { by: tackler.id, target: carrier.id });
  return true;
}

// --- switching ---
export function setControl(m, p, reason) {
  if (p.role === 'GK') return null; // GK is never selectable (GDD 3.6)
  const cur = controlledPlayer(m);
  if (cur === p) return p;
  if (cur) cur.controlled = false;
  p.controlled = true;
  logEvent(m, 'switch', { to: p.id, reason: reason || 'manual' });
  return p;
}

export function nearestOutfield(m, team, x, z) {
  let best = null, bestD = Infinity;
  for (const p of m.players) {
    if (p.team !== team || p.role === 'GK') continue;
    const d = Math.hypot(p.x - x, p.z - z);
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}

// Q/Tab: manual switch, 0.35 s lockout.
export function switchControl(m) {
  if (m.switchLockoutT > 0) return null;
  const blues = m.players.filter((p) => p.team === 'blue' && p.role !== 'GK');
  const cur = controlledPlayer(m);
  const next = blues.find((p) => p !== cur) || blues[0];
  m.switchLockoutT = TUNING.switchLockout;
  return setControl(m, next, 'manual');
}

// Auto-switch ONLY on possession change, never while Blue owns the ball.
function autoSwitchOnPossession(m, prevOwnerId) {
  const newOwner = m.ball.owner;
  if (newOwner === prevOwnerId) return;
  if (newOwner) {
    const owner = playerById(m, newOwner);
    if (!owner) return;
    if (owner.team === 'blue' && owner.role !== 'GK') setControl(m, owner, 'auto-possession');
    else {
      // Red gains the ball, ball goes loose, or the Blue GK has it (GK is
      // never controlled) → nearest Blue outfield player.
      const nearest = nearestOutfield(m, 'blue', m.ball.x, m.ball.z);
      if (nearest) setControl(m, nearest, owner.team === 'blue' ? 'auto-gk' : 'auto-defend');
    }
  } else {
    const nearest = nearestOutfield(m, 'blue', m.ball.x, m.ball.z);
    if (nearest) setControl(m, nearest, 'auto-loose');
  }
}

function moveToward(p, tx, tz, speed, dt) {
  const dx = tx - p.x, dz = tz - p.z;
  const d = Math.hypot(dx, dz);
  if (d < 0.05) { p.vx = 0; p.vz = 0; return; }
  const s = Math.min(speed, d / dt);
  p.vx = (dx / d) * s; p.vz = (dz / d) * s;
  p.x += p.vx * dt; p.z += p.vz * dt;
  p.facing = Math.atan2(p.vz, p.vx);
}

function clampPlayer(p) {
  p.x = Math.max(-21.5, Math.min(21.5, p.x));
  p.z = Math.max(-13.5, Math.min(13.5, p.z));
}

// Swept post (vertical cylinder) + crossbar (horizontal cylinder along Z).
function collidePost(b, prev, postX, postZ) {
  const ax = b.x - prev.x, az = b.z - prev.z;
  const len2 = ax * ax + az * az;
  let t = 0;
  if (len2 > 1e-9) {
    t = Math.max(0, Math.min(1, ((postX - prev.x) * ax + (postZ - prev.z) * az) / len2));
  }
  const cx = prev.x + ax * t, cz = prev.z + az * t;
  const cy = prev.y + (b.y - prev.y) * t;
  const dx = cx - postX, dz = cz - postZ;
  const d = Math.hypot(dx, dz);
  const minD = BALL_R + 0.12;
  if (d >= minD || cy < 0 || cy > GOAL.height + BALL_R) return false;
  const nx = d > 1e-6 ? dx / d : 1, nz = d > 1e-6 ? dz / d : 0;
  const vn = b.vx * nx + b.vz * nz;
  if (vn >= 0) return false;
  b.vx -= (1 + TUNING.postRestitution) * vn * nx;
  b.vz -= (1 + TUNING.postRestitution) * vn * nz;
  b.x = postX + nx * minD; b.z = postZ + nz * minD;
  return true;
}

function collideCrossbar(b, prev, barX) {
  if (Math.abs(b.z) > GOAL.halfWidth) return false;
  const ax = b.x - prev.x, ay = b.y - prev.y;
  const len2 = ax * ax + ay * ay;
  let t = 0;
  if (len2 > 1e-9) {
    t = Math.max(0, Math.min(1, ((barX - prev.x) * ax + (GOAL.height - prev.y) * ay) / len2));
  }
  const cx = prev.x + ax * t, cy = prev.y + ay * t;
  const dx = cx - barX, dy = cy - GOAL.height;
  const d = Math.hypot(dx, dy);
  const minD = BALL_R + 0.12;
  if (d >= minD) return false;
  const nx = d > 1e-6 ? dx / d : 1, ny = d > 1e-6 ? dy / d : 0;
  const vn = b.vx * nx + b.vy * ny;
  if (vn >= 0) return false;
  b.vx -= (1 + TUNING.postRestitution) * vn * nx;
  b.vy -= (1 + TUNING.postRestitution) * vn * ny;
  b.x = barX + nx * minD; b.y = GOAL.height + ny * minD;
  return true;
}

// GK save contact: called after the ball moves. Returns true if saved.
function gkSaveCheck(m, gk) {
  const b = m.ball;
  if (b.owner || !b.shot) return false;
  const d = Math.hypot(gk.x - b.x, gk.z - b.z);
  if (d > 0.95 || b.y > 1.6) return false;
  const speed = Math.hypot(b.vx, b.vy, b.vz);
  if (speed < TUNING.gkCatchSpeed) {
    trapBall(m, gk);
    gk.gkMode = 'distribute';
    gk.gkTimer = 0.6;
    logEvent(m, 'save-catch', { by: gk.id });
  } else {
    // Parry sideways at ×0.4 speed. Deflection is 120° off the incoming
    // direction (back-and-sideways) so a parry can never itself cross the
    // goal line behind the GK.
    const sp = speed * 0.4;
    const ang = Math.atan2(b.vz, b.vx) + (2 * Math.PI / 3) * (b.z >= 0 ? 1 : -1);
    looseBall(m, Math.cos(ang) * sp, 1.5, Math.sin(ang) * sp);
    logEvent(m, 'save-parry', { by: gk.id });
  }
  return true;
}

function stepBall(m, dt) {
  const b = m.ball;
  if (b.owner) {
    const o = playerById(m, b.owner);
    if (!o) { b.owner = null; return; }
    b.x = o.x + Math.cos(o.facing) * TUNING.dribbleOffset;
    b.z = o.z + Math.sin(o.facing) * TUNING.dribbleOffset;
    b.y = BALL_R;
    b.vx = o.vx; b.vz = o.vz; b.vy = 0;
    const scorer = goalOnSegment({ x: b.x - b.vx * dt, y: b.y, z: b.z - b.vz * dt }, b);
    if (scorer) doGoal(m, scorer);
    return;
  }

  const prev = { x: b.x, y: b.y, z: b.z };
  b.vy += TUNING.gravity * dt;
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  b.z += b.vz * dt;

  const sp = Math.hypot(b.vx, b.vy, b.vz);
  if (sp > TUNING.maxBallSpeed) {
    const k = TUNING.maxBallSpeed / sp;
    b.vx *= k; b.vy *= k; b.vz *= k;
  }

  // Goal check on the segment BEFORE trapping / walls.
  const scorer = goalOnSegment(prev, b);
  if (scorer) { doGoal(m, scorer); return; }

  // GK save contact (shots only) — before trapping so a fast shot cannot
  // be trapped by an outfielder standing on the line.
  for (const gk of m.players.filter((p) => p.role === 'GK')) {
    if (gkSaveCheck(m, gk)) return;
  }

  if (b.y < BALL_R) {
    b.y = BALL_R;
    if (Math.abs(b.vy) > 0.5) b.vy = -b.vy * TUNING.groundBounce;
    else b.vy = 0;
    const f = Math.max(0, 1 - TUNING.rollingFriction * dt);
    b.vx *= f; b.vz *= f;
  }

  const bx = PITCH.halfX - BALL_R, bz = PITCH.halfZ - BALL_R;
  for (const s of [1, -1]) {
    if (s * b.x > bx) {
      const inMouth = Math.abs(b.z) <= GOAL.halfWidth && b.y < GOAL.height;
      if (!inMouth) {
        b.x = s * bx;
        b.vx = -b.vx * TUNING.wallRestitution;
        if (Math.abs(b.vx) < TUNING.wallStopSpeed) b.vx = 0;
      }
    }
  }
  for (const s of [1, -1]) {
    if (s * b.z > bz) {
      b.z = s * bz;
      b.vz = -b.vz * TUNING.wallRestitution;
      if (Math.abs(b.vz) < TUNING.wallStopSpeed) b.vz = 0;
    }
  }

  for (const gx of [PITCH.halfX, -PITCH.halfX]) {
    for (const gz of [GOAL.halfWidth, -GOAL.halfWidth]) collidePost(b, prev, gx, gz);
    collideCrossbar(b, prev, gx);
  }

  // Trapping (goal already checked above). Intended receiver gets a 1.3×
  // trap radius for 0.8 s after a pass — and can trap a pass at pass speed:
  // a 14 u/s pass would otherwise never slow below the 6 u/s trap limit
  // before rolling past the receiver. Other players keep the 6 u/s limit,
  // so interceptions still require the ball to have slowed.
  if (m.grace <= 0 && b.y < 0.8) {
    const speed = Math.hypot(b.vx, b.vy, b.vz);
    let best = null, bestD = 0;
    for (const p of m.players) {
      const d = Math.hypot(p.x - b.x, p.z - b.z);
      const isReceiver = m.passReceiverId === p.id && m.time < m.passReceiverUntil;
      const reach = isReceiver ? TUNING.trapDist * TUNING.passTrapBonus : TUNING.trapDist;
      const trapSpeed = isReceiver ? TUNING.passSpeed : TUNING.trapSpeed;
      if (speed < trapSpeed && d < reach && (best === null || d / reach < bestD)) {
        best = p; bestD = d / reach;
      }
    }
    if (best) trapBall(m, best);
  }
}

// --- AI helpers ---
function shiftedHome(m, p) {
  return {
    x: p.homeX + m.ball.x * 0.4,
    z: p.homeZ + m.ball.z * 0.3,
  };
}

// Outfield AI brain shared by Blue teammates and Red (mirrored).
// Returns nothing; moves p directly. Red carrier decisions are separate.
function outfieldBrain(m, p, dt) {
  const b = m.ball;
  const owner = ownerPlayer(m);
  const ctrl = controlledPlayer(m);
  const speed = p.team === 'red' ? TUNING.redSpeed : TUNING.aiSpeed;
  // (1) I am the pass receiver → run to the lead point.
  if (m.passReceiverId === p.id && m.passLead) {
    moveToward(p, m.passLead.x, m.passLead.z, speed, dt);
    return;
  }
  // (2) Nearest of my team to a loose ball and (for Blue) the human is >4 u away → chase.
  if (!owner) {
    const nearest = nearestOutfield(m, p.team, b.x, b.z);
    if (nearest === p) {
      if (p.team === 'red') { moveToward(p, b.x, b.z, speed, dt); return; }
      const humanD = ctrl ? Math.hypot(ctrl.x - b.x, ctrl.z - b.z) : Infinity;
      if (humanD > 4) { moveToward(p, b.x, b.z, speed, dt); return; }
    }
  }
  // (3) Opponent owns the ball and I am nearest outfield → press to 1.8 u, hold.
  if (owner && owner.team !== p.team) {
    const nearest = nearestOutfield(m, p.team, owner.x, owner.z);
    if (nearest === p) {
      const d = Math.hypot(owner.x - p.x, owner.z - p.z);
      if (d > 1.8) moveToward(p, owner.x, owner.z, speed, dt);
      else { p.vx = 0; p.vz = 0; p.facing = Math.atan2(owner.z - p.z, owner.x - p.x); }
      return;
    }
  }
  // (4) Hold shifted home.
  const h = shiftedHome(m, p);
  moveToward(p, h.x, h.z, speed, dt);
}

// Red carrier decision, every 0.25 s reaction tick.
function redCarrierDecision(m, carrier) {
  const goalX = -PITCH.halfX; // Blue goal
  const distGoal = Math.hypot(goalX - carrier.x, 0 - carrier.z);
  const bluesNear = m.players.filter((p) => p.team === 'blue'
    && Math.hypot(p.x - carrier.x, p.z - carrier.z) < 3).length;
  // (1) SHOOT if ≤14 u and the lane (±12° cone) is clear of a Blue player within 2.5 u.
  if (distGoal <= TUNING.redShootRange) {
    let blocked = false;
    for (const p of m.players) {
      if (p.team !== 'blue') continue;
      const dBlue = Math.hypot(p.x - carrier.x, p.z - carrier.z);
      if (dBlue > 2.5) continue;
      const toGoal = Math.atan2(0 - carrier.z, goalX - carrier.x);
      const toBlue = Math.atan2(p.z - carrier.z, p.x - carrier.x);
      let diff = Math.abs(toGoal - toBlue);
      if (diff > Math.PI) diff = 2 * Math.PI - diff;
      if (diff < (12 * Math.PI / 180)) { blocked = true; break; }
    }
    if (!blocked) {
      // Aim: 15% far-post (away from the Blue GK's side), else centre ± error.
      // Centre-only aim would be saved by the GK nearly every time.
      const gk = playerById(m, 'blue-GK');
      const aimZ = Math.random() < 0.15
        ? (gk && gk.z >= 0 ? -2.7 : 2.7) : undefined;
      doShoot(m, carrier, aimZ !== undefined ? { aimZ } : {});
      return;
    }
  }
  // (2) PASS if 2+ Blue within 3 u or held ball >4 s.
  if (bluesNear >= 2 || carrier.holdT > 4) {
    if (doPass(m, carrier)) return;
  }
  // (3) Otherwise dribble toward goal (steering handled in redCarrierMove).
}

function redCarrierMove(m, carrier, dt) {
  const goalX = -PITCH.halfX;
  // Steer 2 u to the side of the nearest defender.
  let tz = 0;
  let nearest = null, bestD = Infinity;
  for (const p of m.players) {
    if (p.team !== 'blue') continue;
    const d = Math.hypot(p.x - carrier.x, p.z - carrier.z);
    if (d < bestD) { bestD = d; nearest = p; }
  }
  if (nearest && bestD < 6) {
    // Side away from the defender, relative to the goal direction.
    tz = nearest.z > carrier.z ? carrier.z - 2 : carrier.z + 2;
    tz = Math.max(-12, Math.min(12, tz));
  }
  moveToward(carrier, goalX, tz, TUNING.redSpeed, dt);
}

// Goalkeeper brain (both sides).
function gkBrain(m, gk, dt) {
  const b = m.ball;
  const goalX = gk.team === 'blue' ? -PITCH.halfX : PITCH.halfX;
  const owner = ownerPlayer(m);
  // GK never dribbles: any time the GK owns the ball, distribute after 0.6 s.
  if (b.owner === gk.id && gk.gkMode !== 'distribute') {
    gk.gkMode = 'distribute';
    gk.gkTimer = 0.6;
  }
  // Distribute: 0.6 s after a catch, ground pass 12 u/s to the more open outfielder.
  if (gk.gkMode === 'distribute') {
    gk.vx = 0; gk.vz = 0;
    gk.gkTimer -= dt;
    if (gk.gkTimer <= 0) {
      const mates = m.players.filter((p) => p.team === gk.team && p.role !== 'GK');
      let target = mates[0], bestOpen = -1;
      for (const mate of mates) {
        const open = nearestOpponentDist(m, mate);
        if (open > bestOpen) { bestOpen = open; target = mate; }
      }
      if (target && b.owner === gk.id) {
        const dx = target.x - b.x, dz = target.z - b.z;
        const d = Math.hypot(dx, dz) || 1;
        releaseBall(m, (dx / d) * 12, 0, (dz / d) * 12, false, gk.team);
        logEvent(m, 'gk-distribute', { by: gk.id, to: target.id });
      }
      gk.gkMode = 'track';
    }
    return;
  }
  // Dive: a shot heading at this goal whose predicted crossing point is
  // within 1.6 u of the goal CENTRE, ball speed >12 u/s → lunge 9 u/s toward
  // it. (Gate is on the crossing point, not on the GK's current position:
  // a GK tracking a wide shooter sits off-centre, and a shot back across
  // him to the centre is still saveable — he covers 9 u/s. A well-aimed
  // far-post shot beats him by geometry: no dive, no save.)
  if (!b.owner && b.shot && b.shotTeam !== gk.team) {
    const vx = b.vx;
    const toward = (goalX - b.x) * vx > 0;
    const speed = Math.hypot(b.vx, b.vy, b.vz);
    if (toward && speed > 12 && Math.abs(vx) > 0.5) {
      const t = (goalX - b.x) / vx;
      if (t >= 0 && t < 2) {
        const crossZ = b.z + b.vz * t;
        const crossY = b.y + b.vy * t - 9 * t * t; // approx gravity drop
        if (Math.abs(crossZ) <= GOAL.halfWidth && crossY < GOAL.height
          && Math.abs(crossZ) <= TUNING.gkSaveRadius && gk.gkMode !== 'dive') {
          gk.gkMode = 'dive';
          gk.gkDiveZ = crossZ;
          logEvent(m, 'gk-dive', { by: gk.id, crossZ: +crossZ.toFixed(2) });
        }
      }
    }
  }
  if (gk.gkMode === 'dive') {
    // Dive laterally along the line only: the GK stays at homeX so the ball
    // at his feet (dribble offset 0.65) can never sit beyond the goal line
    // and turn a later distribute / step back into an own goal.
    moveToward(gk, gk.homeX, gk.gkDiveZ, TUNING.gkDiveSpeed, dt);
    // Dive ends when the ball is gone / saved / past, or GK reaches the point.
    if (b.owner || Math.abs(b.x) > PITCH.halfX + 2 || Math.abs(gk.z - gk.gkDiveZ) < 0.3) {
      gk.gkMode = 'track';
    }
    return;
  }
  // Rush: loose ball / carrier within 8 u of the goal and moving toward it
  // → advance to 3 u off the line. Never leaves the box (x clamp below).
  const threatX = b.x, threatZ = b.z;
  const distGoal = Math.hypot(goalX - threatX, threatZ);
  const movingToward = owner
    ? (goalX - owner.x) * owner.vx > 0
    : (goalX - b.x) * b.vx > 0;
  if (distGoal < 8 && movingToward) {
    const rushX = goalX + (gk.team === 'blue' ? 3 : -3);
    moveToward(gk, rushX, Math.max(-2.6, Math.min(2.6, b.z * 0.55)), TUNING.gkSpeed, dt);
    // Hard box clamp: GK never leaves the box (|x| >= 16 from centre line side).
    gk.x = gk.team === 'blue'
      ? Math.max(-PITCH.halfX, Math.min(-16, gk.x))
      : Math.min(PITCH.halfX, Math.max(16, gk.x));
    return;
  }
  // Track: shuffle on the line.
  const tz = Math.max(-2.6, Math.min(2.6, b.z * 0.55));
  moveToward(gk, gk.homeX, tz, TUNING.gkSpeed, dt);
}

// input: { mx, mz } move dir, sprint bool. Actions (pass/shoot/tackle/switch)
// are separate exported calls, made by the renderer / QA harness.
export function stepMatch(m, input, dt = TUNING.dt) {
  m.time += dt;
  if (m.grace > 0) m.grace -= dt;
  if (m.passCooldown > 0) m.passCooldown -= dt;
  if (m.switchLockoutT > 0) m.switchLockoutT -= dt;
  if (m.shootLockoutT > 0) m.shootLockoutT -= dt;
  for (const p of m.players) {
    if (p.tackleCd > 0) p.tackleCd -= dt;
    if (p.whiffT > 0) p.whiffT -= dt;
  }

  if (m.state === 'COUNTDOWN') {
    m.countdownT -= dt;
    if (m.countdownT <= 0) {
      m.state = 'PLAY';
      m.shootLockoutT = TUNING.kickoffShootLockout;
      logEvent(m, 'state', { to: 'PLAY' });
    }
    return;
  }
  if (m.state === 'GOAL') {
    m.goalT -= dt;
    if (m.goalT <= 0) {
      resetKickoff(m, m.kickoffTeam);
      m.state = 'KICKOFF';
      m.kickoffT = TUNING.kickoffPause;
      logEvent(m, 'state', { to: 'KICKOFF' });
    }
    return;
  }
  if (m.state === 'KICKOFF') {
    m.kickoffT -= dt;
    if (m.kickoffT <= 0) {
      m.state = 'PLAY';
      m.shootLockoutT = TUNING.kickoffShootLockout;
      logEvent(m, 'state', { to: 'PLAY' });
    }
    return;
  }
  if (m.state !== 'PLAY') return;

  // Clock ticks only in PLAY. Goal is checked BEFORE clock expiry: run the
  // step, then expire only if no goal intervened.
  const clockWillExpire = m.clock - dt <= 0;
  m.clock = Math.max(0, m.clock - dt);

  const prevOwner = m.ball.owner;
  const ctrl = controlledPlayer(m);
  const hasBall = m.ball.owner === (ctrl && ctrl.id);

  // Live pass target while Blue owns the ball (drives the highlight ring).
  const blueOwner = ownerPlayer(m);
  m.passTargetId = (blueOwner && blueOwner.team === 'blue')
    ? (computePassTarget(m, blueOwner)?.id || null) : null;

  // Red reaction tick.
  m.redDecisionT -= dt;
  const redCarrier = blueOwner && blueOwner.team === 'red' ? blueOwner : null;
  if (redCarrier && m.redDecisionT <= 0) {
    m.redDecisionT = TUNING.redReaction;
    redCarrierDecision(m, redCarrier);
    // A decision may have released the ball (pass/shot); re-read owner.
  }

  for (const p of m.players) {
    // Hold timer: how long the current carrier has held the ball.
    p.holdT = (m.ball.owner === p.id) ? p.holdT + dt : 0;
    if (p === ctrl) {
      // Human movement. Lunge overrides normal movement.
      if (p.lungeT > 0) {
        p.lungeT -= dt;
        p.vx = p.lungeX * (TUNING.walk + TUNING.tackleLungeSpeed);
        p.vz = p.lungeZ * (TUNING.walk + TUNING.tackleLungeSpeed);
        p.x += p.vx * dt; p.z += p.vz * dt;
        if (tackleCheck(m, p)) { p.lungeT = 0; }
        else if (p.lungeT <= 0) { p.whiffT = TUNING.tackleWhiff; }
      } else {
        let mx = input.mx || 0, mz = input.mz || 0;
        const len = Math.hypot(mx, mz);
        if (len > 1) { mx /= len; mz /= len; }
        let speed = input.sprint ? TUNING.sprint : TUNING.walk;
        if (hasBall && input.sprint) speed = Math.min(speed, TUNING.dribbleCap);
        if (p.whiffT > 0) speed *= 0.45; // whiff recovery: reduced control
        const tx = mx * speed, tz = mz * speed;
        const rate = (len > 0.01) ? TUNING.accel : TUNING.decel;
        p.vx = approach(p.vx, tx, rate * dt);
        p.vz = approach(p.vz, tz, rate * dt);
        p.x += p.vx * dt; p.z += p.vz * dt;
        if (Math.hypot(p.vx, p.vz) > 0.5) p.facing = Math.atan2(p.vz, p.vx);
      }
    } else if (p.role === 'GK') {
      gkBrain(m, p, dt);
    } else if (p.team === 'red' && m.ball.owner === p.id) {
      redCarrierMove(m, p, dt); // Red carrier dribbles toward the Blue goal
    } else if (p.team === 'red' && m.ball.owner && teamOf(m, m.ball.owner) === 'red') {
      // Off-ball Red: far-post run when Red owns the ball.
      const farZ = m.ball.z >= 0 ? -3.0 : 3.0;
      moveToward(p, -19.5, farZ, TUNING.redSpeed, dt);
    } else {
      outfieldBrain(m, p, dt);
    }
    p.speed = Math.hypot(p.vx, p.vz);
    clampPlayer(p);
  }

  const preBallOwner = m.ball.owner;
  stepBall(m, dt);
  void preBallOwner;

  // A3 stuck-ball nudge: a loose ball that has (nearly) stopped for 3 s
  // gets a gentle 4 u/s roll toward the centre so play never stalls.
  const bs = Math.hypot(m.ball.vx, m.ball.vz);
  if (!m.ball.owner && bs < 0.3) {
    m.stuckT += dt;
    if (m.stuckT > 3) {
      const d = Math.hypot(m.ball.x, m.ball.z) || 1;
      m.ball.vx = (-m.ball.x / d) * 4; m.ball.vz = (-m.ball.z / d) * 4;
      m.stuckT = 0;
      logEvent(m, 'nudge', { x: +m.ball.x.toFixed(1), z: +m.ball.z.toFixed(1) });
    }
  } else m.stuckT = 0;

  // Auto-switch only on possession change (never while Blue owns the ball).
  if (m.state === 'PLAY') autoSwitchOnPossession(m, prevOwner);

  // Expire the clock only if no goal was scored on this step.
  if (clockWillExpire && m.state === 'PLAY') {
    m.clock = 0;
    m.state = 'FULLTIME';
    logEvent(m, 'state', { to: 'FULLTIME' });
  }
}

function approach(v, target, maxDelta) {
  if (v < target) return Math.min(target, v + maxDelta);
  return Math.max(target, v - maxDelta);
}

// Q/Tab: switch control between the two Blue outfielders.
export function pauseMatch(m) {
  if (m.state === 'PLAY') { m.prevState = 'PLAY'; m.state = 'PAUSE'; logEvent(m, 'state', { to: 'PAUSE' }); }
}
export function resumeMatch(m) {
  if (m.state === 'PAUSE') { m.state = 'PLAY'; logEvent(m, 'state', { to: 'PLAY' }); }
}
export function toMenu(m) {
  m.state = 'MENU';
  resetKickoff(m, 'blue');
  logEvent(m, 'state', { to: 'MENU' });
}
export function setClock(m, s) {
  m.clock = Math.max(0, Math.min(TUNING.matchLength, s));
}
