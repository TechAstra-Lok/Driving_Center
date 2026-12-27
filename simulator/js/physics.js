// Deterministic SI-Unit Ackermann Vehicle Kinematics, Connected-Circuit Heightfield,
// Manual/Automatic Transmission + Clutch Stall Physics, 5 Parking Challenge Zones,
// Official PDF Obstacle Geometry Checks, Traffic Light State, and Station Progression.

export const MANUAL_GEAR_CAPS_KMH = {
  R: 12,
  N: 0,
  '1': 14,
  '2': 24,
  '3': 34,
  '4': 44,
  '5': 56,
};

export const MANUAL_GEAR_ACCEL_MULT = {
  R: 0.75,
  N: 0,
  '1': 1.25,
  '2': 1.0,
  '3': 0.82,
  '4': 0.68,
  '5': 0.56,
};

export const PARKING_ZONES = {
  parallel: {
    bayCenter: { x: 0, z: -3.2 },
    bayHeading: Math.PI / 2, // East/West parallel to road
    bayLength: 6.4,
    bayWidth: 2.4,
    holdSec: 2.0,
    spawn: { x: 6.5, z: 1.6, heading: Math.PI / 2 },
    obstacles: [
      { x: -7.2, z: -3.2, l: 4.1, w: 1.75, heading: Math.PI / 2, color: '#334155' },
      { x: 7.2, z: -3.2, l: 4.1, w: 1.75, heading: Math.PI / 2, color: '#475569' },
    ],
  },
  reverse: {
    bayCenter: { x: 0, z: -6.5 },
    bayHeading: 0, // North/South perpendicular
    bayLength: 5.6,
    bayWidth: 2.7,
    holdSec: 2.0,
    spawn: { x: 0, z: 4.5, heading: Math.PI }, // facing away so reverse straight or pull forward
    obstacles: [
      { x: -3.4, z: -6.5, l: 4.1, w: 1.75, heading: 0, color: '#1e3a8a' },
      { x: 3.4, z: -6.5, l: 4.1, w: 1.75, heading: 0, color: '#991b1b' },
    ],
  },
  garage: {
    bayCenter: { x: 0, z: -6.8 },
    bayHeading: 0,
    bayLength: 8.5,
    bayWidth: 3.0,
    holdSec: 2.0,
    spawn: { x: -7.5, z: 3.2, heading: -Math.PI / 2 },
    obstacles: [
      { x: -4.2, z: -6.8, l: 8.5, w: 0.4, heading: 0, color: '#facc15', isWall: true },
      { x: 4.2, z: -6.8, l: 8.5, w: 0.4, heading: 0, color: '#facc15', isWall: true },
    ],
  },
  obstacles: {
    bayCenter: { x: 0, z: -3.5 },
    bayHeading: Math.PI / 2,
    bayLength: 5.8,
    bayWidth: 2.5,
    holdSec: 2.0,
    spawn: { x: 9.0, z: 1.8, heading: Math.PI / 2 },
    obstacles: [
      { x: -5.9, z: -3.5, l: 4.3, w: 1.8, heading: Math.PI / 2, color: '#0f766e' },
      { x: 5.9, z: -3.5, l: 4.3, w: 1.8, heading: Math.PI / 2, color: '#b45309' },
      { x: 0, z: -7.2, l: 0.6, w: 14.0, heading: 0, color: '#facc15', isWall: true },
    ],
  },
  tight: {
    bayCenter: { x: 0, z: -5.5 },
    bayHeading: 0,
    bayLength: 5.2,
    bayWidth: 2.25,
    holdSec: 2.0,
    spawn: { x: 6.0, z: 3.2, heading: Math.PI / 2 },
    obstacles: [
      { x: -2.6, z: -5.5, l: 4.2, w: 1.75, heading: 0, color: '#475569' },
      { x: 2.6, z: -5.5, l: 4.2, w: 1.75, heading: 0, color: '#334155' },
    ],
  },
};

export function getParkingArena(level) {
  if (!level || level.mode !== 'parking') return null;
  const p = level.params || {};
  const parkType = p.parkType || 'parallel';
  const base = PARKING_ZONES[parkType] || PARKING_ZONES.parallel;
  return {
    parkType,
    bayCenter: { ...base.bayCenter },
    bayHeading: base.bayHeading,
    bayLength: Number(p.bayLength) || base.bayLength,
    bayWidth: Number(p.bayWidth) || base.bayWidth,
    holdSec: Number(p.holdSec) || base.holdSec,
    spawn: { ...base.spawn },
    obstacles: base.obstacles.map((o) => ({ ...o })),
  };
}

export function getSpawnForLevel(layout, level) {
  if (level?.mode === 'parking') {
    const arena = getParkingArena(level);
    return arena.spawn;
  }
  const cfg = layout?.config || {};
  if (level?.mode === 'obstacle') {
    const obs = level.params?.obstacle;
    if (obs === 'figure8' && cfg.figure8) {
      return { x: cfg.figure8.cx + cfg.figure8.outerRadius + 1.8, z: cfg.figure8.cz, heading: Math.PI / 2 };
    }
    if (obs === 'plank' && cfg.plank) {
      return { x: cfg.plank.x + cfg.plank.length * 0.5 + 2.5, z: cfg.plank.z, heading: Math.PI / 2 };
    }
    if (obs === 'ramp' && cfg.ramp) {
      const total = cfg.ramp.approach + cfg.ramp.flat + cfg.ramp.exit;
      return { x: cfg.ramp.x - total * 0.5 - 3.0, z: cfg.ramp.z, heading: -Math.PI / 2 };
    }
    if ((obs === 'hump' || obs === 'bumpy')) {
      const hm = cfg.hump || cfg.bumpy;
      if (hm) return { x: hm.x - hm.length * 0.5 - 2.6, z: hm.z, heading: -Math.PI / 2 };
    }
    if (obs === 'zebra' && cfg.zebra) {
      return { x: cfg.zebra.x - cfg.zebra.length * 0.5 - 3.2, z: cfg.zebra.z, heading: -Math.PI / 2 };
    }
  }
  return cfg.spawn || { x: 22.8, z: 3.8, heading: Math.PI / 2 };
}

export function sampleGroundHeight(x, z, layout, parkingArena = null) {
  if (parkingArena) {
    return { height: 0, surface: 'parking_pad', onPlank: false };
  }
  let h = 0;
  let onPlank = false;
  let surface = 'asphalt';
  const cfg = layout?.config || {};

  if (cfg.ramp) {
    const r = cfg.ramp;
    const total = r.approach + r.flat + r.exit;
    const halfW = r.width * 0.5;
    if (r.axis === 'x') {
      const startX = r.x - total * 0.5;
      const localX = x - startX;
      if (Math.abs(z - r.z) <= halfW && localX >= 0 && localX <= total) {
        surface = 'ramp';
        if (localX < r.approach) {
          h = Math.max(h, (localX / r.approach) * r.height);
        } else if (localX <= r.approach + r.flat) {
          h = Math.max(h, r.height);
        } else {
          const t = (localX - r.approach - r.flat) / r.exit;
          h = Math.max(h, (1 - t) * r.height);
        }
      }
    } else {
      const localZ = z - (r.z - total * 0.5);
      if (Math.abs(x - r.x) <= halfW && localZ >= 0 && localZ <= total) {
        surface = 'ramp';
        if (localZ < r.approach) h = Math.max(h, (localZ / r.approach) * r.height);
        else if (localZ <= r.approach + r.flat) h = Math.max(h, r.height);
        else h = Math.max(h, (1 - (localZ - r.approach - r.flat) / r.exit) * r.height);
      }
    }
  }

  if (cfg.hump) {
    const hm = cfg.hump;
    const halfL = hm.length * 0.5;
    const halfW = hm.width * 0.5;
    const along = hm.axis === 'x' ? x - hm.x : z - hm.z;
    const across = hm.axis === 'x' ? z - hm.z : x - hm.x;
    if (Math.abs(across) <= halfW && Math.abs(along) <= halfL) {
      surface = 'hump';
      const count = hm.bumpCount || 5;
      const spacing = hm.spacing || (hm.length / Math.max(1, count));
      const bw = hm.bumpWidth || 1.0;
      const bh = hm.bumpHeight || 0.10;
      for (let i = 0; i < count; i++) {
        const center = -((count - 1) * 0.5) * spacing + i * spacing;
        const d = Math.abs(along - center);
        if (d <= bw * 0.5) {
          h = Math.max(h, Math.cos((d / (bw * 0.5)) * (Math.PI * 0.5)) * bh);
        }
      }
    }
  }

  if (cfg.plank) {
    const pl = cfg.plank;
    const along = pl.axis === 'x' ? x - pl.x : z - pl.z;
    const across = pl.axis === 'x' ? z - pl.z : x - pl.x;
    const halfL = pl.length * 0.5;
    const rLen = pl.rampLen || 0.1;
    if (Math.abs(across) <= pl.width * 0.5 && Math.abs(along) <= halfL + rLen) {
      onPlank = Math.abs(along) <= halfL;
      surface = 'plank';
      if (Math.abs(along) <= halfL) {
        h = Math.max(h, pl.height || 0.05);
      } else {
        const t = 1 - (Math.abs(along) - halfL) / rLen;
        h = Math.max(h, Math.max(0, t) * (pl.height || 0.05));
      }
    }
  }

  if (cfg.bumpy) {
    const bp = cfg.bumpy;
    const halfL = bp.length * 0.5;
    const halfW = bp.width * 0.5;
    const along = bp.axis === 'x' ? x - bp.x : z - bp.z;
    const across = bp.axis === 'x' ? z - bp.z : x - bp.x;
    const platH = bp.platformHeight || 0.0;
    const rLen = bp.rampLen || 0.15;
    if (Math.abs(across) <= halfW && Math.abs(along) <= halfL + rLen) {
      surface = 'bumpy';
      let baseH = platH;
      if (Math.abs(along) > halfL) {
        baseH = platH * Math.max(0, 1 - (Math.abs(along) - halfL) / rLen);
      }
      let bumpH = 0;
      const count = bp.bumpCount || 6;
      const spacing = bp.spacing || (bp.length / Math.max(1, count));
      const bw = bp.bumpWidth || 0.30;
      const bh = bp.height || 0.05;
      for (let i = 0; i < count; i++) {
        const center = -((count - 1) * 0.5) * spacing + i * spacing;
        const d = Math.abs(along - center);
        if (d <= bw * 0.5) {
          bumpH = Math.max(bumpH, Math.cos((d / (bw * 0.5)) * (Math.PI * 0.5)) * bh);
        }
      }
      h = Math.max(h, baseH + bumpH);
    }
  }

  return { height: h, surface, onPlank };
}

export function getTrafficLightState(elapsedSec) {
  const cycle = 19.5;
  const t = ((elapsedSec % cycle) + cycle) % cycle;
  if (t < 7.0) return { color: 'red', remaining: Math.ceil(7.0 - t) };
  if (t < 17.0) return { color: 'green', remaining: Math.ceil(17.0 - t) };
  return { color: 'yellow', remaining: Math.ceil(cycle - t) };
}

export function createInitialState(layout, level = null, transmission = 'auto') {
  const sp = getSpawnForLevel(layout, level);
  return {
    x: sp.x,
    y: 0,
    z: sp.z,
    heading: sp.heading !== undefined ? sp.heading : Math.PI / 2,
    speed: 0,
    steerAngle: 0,
    wheelSpin: 0,
    pitch: 0,
    suspY: 0,
    suspVel: 0,
    suspPitch: 0,
    suspRoll: 0,
    prevY: 0,
    surface: 'asphalt',
    onPlank: false,
    wasOnPlank: false,
    transmission, // 'auto' | 'manual'
    gear: transmission === 'manual' ? '1' : 'D',
    clutch: 0,
    engineStalled: false,
    rpm: 900,
    visitedZones: {
      fig8: false,
      mid: false,
      uturn: false,
      zebra: false,
      bumps: false,
      ramp: false,
      finish: false,
    },
    garageInsideTime: 0,
    rampStopped: false,
    rampStopTimer: 0,
    parkHoldTimer: 0,
    parkInside: false,
    parkAligned: false,
    parkCompleted: false,
    prevX: sp.x,
    prevZ: sp.z,
  };
}

function headingDiff(a, b) {
  let d = ((a - b) % Math.PI + Math.PI) % Math.PI;
  if (d > Math.PI * 0.5) d = Math.PI - d;
  return d;
}

function getObstacleBounds(obs) {
  const isRotated90 = Math.abs(Math.sin(obs.heading || 0)) > 0.7;
  const halfX = (isRotated90 ? obs.l : obs.w) * 0.5;
  const halfZ = (isRotated90 ? obs.w : obs.l) * 0.5;
  return { minX: obs.x - halfX, maxX: obs.x + halfX, minZ: obs.z - halfZ, maxZ: obs.z + halfZ };
}

export function stepVehiclePhysics(state, input, spec, layout, dt, lightColor = 'green', parkingArena = null) {
  const clampedDt = Math.min(Math.max(dt, 0.001), 0.05);
  state.prevX = state.x;
  state.prevZ = state.z;

  const events = [];
  const maxSpeedMs = (spec.max_speed_kmh || 35) / 3.6;
  const maxReverseMs = maxSpeedMs * 0.38;
  const maxSteerRad = ((spec.max_steer_deg || 34) * Math.PI) / 180;

  const sens = Math.max(0.5, Math.min(1.8, input.steeringSensitivity || 1.0));
  const targetSteer = Math.max(-1, Math.min(1, input.steer * sens)) * maxSteerRad;
  const steerRate = 3.4;
  const steerDiff = targetSteer - state.steerAngle;
  state.steerAngle += Math.sign(steerDiff) * Math.min(Math.abs(steerDiff), steerRate * clampedDt);

  const accelBase = spec.acceleration_ms2 || 2.6;
  const brake = spec.braking_ms2 || 6.8;
  state.clutch = Math.max(0, Math.min(1, input.clutch || 0));

  const fwdX = -Math.sin(state.heading);
  const fwdZ = -Math.cos(state.heading);
  const probeDist = Math.max(0.85, (spec.wheelbase_m || 2.4) * 0.5);
  const hFront = sampleGroundHeight(state.x + fwdX * probeDist, state.z + fwdZ * probeDist, layout, parkingArena).height;
  const hBack = sampleGroundHeight(state.x - fwdX * probeDist, state.z - fwdZ * probeDist, layout, parkingArena).height;
  const slopeSin = Math.max(-0.35, Math.min(0.35, (hFront - hBack) / (probeDist * 2)));

  // Automatic vs Manual Transmission Physics
  if (state.transmission === 'manual') {
    const g = state.gear || '1';
    const gCapMs = Math.min(maxSpeedMs * 1.15, (MANUAL_GEAR_CAPS_KMH[g] || 0) / 3.6);
    const gMult = MANUAL_GEAR_ACCEL_MULT[g] || 0;
    const isClutchDisengaged = state.clutch > 0.6;
    const isNeutral = g === 'N';

    if (state.engineStalled) {
      // Allow smooth engine recovery when user presses clutch + throttle or uses restart
      state.rpm = 0;
      const drag = 2.0 * clampedDt;
      state.speed = Math.abs(state.speed) <= drag ? 0 : state.speed - Math.sign(state.speed) * drag;
    } else if (input.handbrake) {
      const dec = brake * 1.45 * clampedDt;
      state.speed = Math.abs(state.speed) <= dec ? 0 : state.speed - Math.sign(state.speed) * dec;
    } else if (input.brake > 0) {
      if (Math.abs(state.speed) > 0.08) {
        const dec = brake * input.brake * clampedDt;
        state.speed = Math.abs(state.speed) <= dec ? 0 : state.speed - Math.sign(state.speed) * dec;
      } else if (g === 'R' && !isClutchDisengaged) {
        state.speed = Math.max(-gCapMs, state.speed - accelBase * gMult * input.brake * clampedDt);
      }
      // Realistic stall when braking to full stop in gear without clutch
      if (Math.abs(state.speed) < 0.05 && !isNeutral && !isClutchDisengaged && input.brake > 0.8) {
        state.engineStalled = true;
        events.push({ kind: 'stall', label_en: 'Engine stalled! Hold Clutch (Shift) or tap Restart Engine (I)', label_ne: 'इन्जिन बन्द भयो! क्लच (Shift) थिच्नुहोस् वा (I) दबाएर स्टार्ट गर्नुहोस्' });
      }
    } else if (input.throttle > 0) {
      if (isNeutral || isClutchDisengaged) {
        // Free revving without power delivery
        const drag = 1.1 * clampedDt;
        state.speed = Math.abs(state.speed) <= drag ? 0 : state.speed - Math.sign(state.speed) * drag;
      } else if (g === 'R') {
        state.speed = Math.max(-gCapMs, state.speed - accelBase * gMult * input.throttle * clampedDt);
      } else {
        // Stall warning if launching from near-standstill in gear 3/4/5
        const gearNum = parseInt(g, 10);
        if (Math.abs(state.speed) < 0.7 && gearNum >= 3) {
          state.engineStalled = true;
          events.push({ kind: 'stall', label_en: `Stalled launching in Gear ${g}! Shift down to Gear 1.`, label_ne: `गियर ${g} मा सिधै उठाउँदा इन्जिन बन्द भयो! गियर 1 मा झार्नुहोस्।` });
        } else {
          // Gentle launch in gear 2 allowed with warning
          if (Math.abs(state.speed) < 0.5 && gearNum === 2) {
            events.push({ kind: 'clutch_warn', label_en: 'Low torque launch in Gear 2 — use Gear 1 or feather Clutch', label_ne: 'गियर 2 मा उठाउन गाह्रो हुन्छ — गियर 1 प्रयोग गर्नुहोस्' });
          }
          state.speed = Math.min(gCapMs, state.speed + accelBase * gMult * input.throttle * clampedDt);
        }
      }
    } else {
      const drag = isNeutral || isClutchDisengaged ? 1.0 * clampedDt : 1.75 * clampedDt;
      state.speed = Math.abs(state.speed) <= drag ? 0 : state.speed - Math.sign(state.speed) * drag;
    }

    if (!state.engineStalled) {
      const targetRpm = isNeutral || isClutchDisengaged
        ? 900 + input.throttle * 3400
        : Math.min(5800, 950 + (Math.abs(state.speed) / Math.max(2, gCapMs)) * 3600 + input.throttle * 650);
      state.rpm += (targetRpm - state.rpm) * Math.min(1, clampedDt * 8);
    }
  } else {
    // Automatic transmission (P / R / N / D)
    state.engineStalled = false;
    if (input.handbrake || state.gear === 'P') {
      const dec = brake * 1.45 * clampedDt;
      state.speed = Math.abs(state.speed) <= dec ? 0 : state.speed - Math.sign(state.speed) * dec;
    } else if (input.throttle > 0) {
      if (state.gear === 'N') {
        const drag = 1.1 * clampedDt;
        state.speed = Math.abs(state.speed) <= drag ? 0 : state.speed - Math.sign(state.speed) * drag;
      } else if (state.speed < 0) {
        state.speed = Math.min(0, state.speed + brake * clampedDt);
        if (state.speed >= 0) state.gear = 'D';
      } else {
        state.gear = 'D';
        state.speed = Math.min(maxSpeedMs, state.speed + accelBase * input.throttle * clampedDt);
      }
    } else if (input.brake > 0) {
      if (state.speed > 0.15) {
        state.speed = Math.max(0, state.speed - brake * input.brake * clampedDt);
      } else {
        state.gear = 'R';
        state.speed = Math.max(-maxReverseMs, state.speed - accelBase * 0.65 * input.brake * clampedDt);
      }
    } else {
      const drag = 1.65 * clampedDt;
      state.speed = Math.abs(state.speed) <= drag ? 0 : state.speed - Math.sign(state.speed) * drag;
      if (Math.abs(state.speed) < 0.08 && state.gear !== 'P') state.gear = 'N';
    }
    state.rpm = 900 + Math.min(4200, Math.abs(state.speed) * 320 + input.throttle * 1100);
  }

  // Slope gravity contribution (authentic ramp rollback physics)
  if (!input.handbrake && state.gear !== 'P') {
    state.speed -= 4.2 * slopeSin * clampedDt;
  }

  // Ackermann bicycle kinematics
  const wb = Math.max(1.0, spec.wheelbase_m || 2.4);
  state.heading += (state.speed / wb) * Math.tan(state.steerAngle) * clampedDt;

  const newFwdX = -Math.sin(state.heading);
  const newFwdZ = -Math.cos(state.heading);
  state.x += newFwdX * state.speed * clampedDt;
  state.z += newFwdZ * state.speed * clampedDt;

  // Ground boundary containment
  const gw = (parkingArena ? 28 : (layout?.config?.groundWidth || 72)) * 0.5 - 1.2;
  const gl = (parkingArena ? 24 : (layout?.config?.groundLength || 52)) * 0.5 - 1.2;
  let hitBoundary = false;
  if (Math.abs(state.x) > gw) {
    state.x = Math.sign(state.x) * gw;
    state.speed *= -0.15;
    hitBoundary = true;
  }
  if (Math.abs(state.z) > gl) {
    state.z = Math.sign(state.z) * gl;
    state.speed *= -0.15;
    hitBoundary = true;
  }

  // Footprint-aware obstacle collision detection (in parking challenges)
  let hitObstacle = false;
  if (parkingArena && parkingArena.obstacles) {
    const isVehEW = Math.abs(Math.sin(state.heading)) > 0.7;
    const halfL = (spec.length_m || 3.45) * 0.48;
    const halfW = (spec.width_m || 1.49) * 0.48;
    const padX = isVehEW ? halfL : halfW;
    const padZ = isVehEW ? halfW : halfL;
    for (const obs of parkingArena.obstacles) {
      const b = getObstacleBounds(obs);
      if (state.x + padX > b.minX && state.x - padX < b.maxX && state.z + padZ > b.minZ && state.z - padZ < b.maxZ) {
        state.x = state.prevX;
        state.z = state.prevZ;
        state.speed *= -0.25;
        hitObstacle = true;
        break;
      }
    }
  }

  const after = sampleGroundHeight(state.x, state.z, layout, parkingArena);
  const deltaY = after.height - (state.prevY || 0);
  state.prevY = after.height;
  state.y = after.height;
  state.surface = after.surface;
  state.wasOnPlank = state.onPlank;
  state.onPlank = after.onPlank;
  state.pitch = Math.asin(Math.max(-0.35, Math.min(0.35, slopeSin)));

  // Spring-damper suspension feel (bumps, braking dive, accel squat, cornering roll)
  const suspProfile = spec.code === 'bus'
    ? { k: 54, d: 8.5, roll: 0.048, dive: 0.022 }
    : (spec.code === 'minibus'
      ? { k: 66, d: 9.5, roll: 0.042, dive: 0.024 }
      : (spec.code === 'car'
        ? { k: 78, d: 10.2, roll: 0.036, dive: 0.026 }
        : { k: 96, d: 12.0, roll: 0.22, dive: 0.030 })); // 2-wheelers lean naturally into turns!

  state.suspVel += (-deltaY * 18.0 - state.suspY * suspProfile.k - state.suspVel * suspProfile.d) * clampedDt;
  state.suspY = Math.max(-0.14, Math.min(0.14, state.suspY + state.suspVel * clampedDt));

  const targetPitch = (input.throttle > 0 && state.speed >= 0 ? -0.018 : 0) + (input.brake > 0 && state.speed > 0.2 ? suspProfile.dive : 0);
  state.suspPitch += (targetPitch - state.suspPitch) * Math.min(1, clampedDt * 8.5);

  const isTwoWheeler = spec.code === 'scooter' || spec.code === 'motorcycle';
  const lateralAccel = (state.speed * state.speed / Math.max(1.0, spec.wheelbase_m || 2.4)) * Math.tan(state.steerAngle);
  const targetRoll = Math.max(-0.28, Math.min(0.28, (isTwoWheeler ? -lateralAccel * 0.038 : lateralAccel * 0.012 * (suspProfile.roll / 0.036))));
  state.suspRoll += (targetRoll - state.suspRoll) * Math.min(1, clampedDt * 7.0);

  const wheelRadii = { scooter: 0.225, motorcycle: 0.295, car: 0.275, minibus: 0.34, bus: 0.48 };
  const wheelR = spec.wheelRadius || wheelRadii[spec.code] || 0.275;
  state.wheelSpin += (state.speed / wheelR) * clampedDt;

  if (hitBoundary) {
    events.push({ kind: 'boundary', label_en: 'Outer boundary wall touched', label_ne: 'बाहिरी सीमामा छोइयो' });
  }
  if (hitObstacle) {
    events.push({ kind: 'collision', label_en: 'Collision with parked obstacle / curb!', label_ne: 'रोकिएको अवरोध वा बारमा ठोक्कियो!' });
  }

  // Parking Challenge Evaluation
  if (parkingArena) {
    const dx = state.x - parkingArena.bayCenter.x;
    const dz = state.z - parkingArena.bayCenter.z;
    const isEastWest = Math.abs(Math.sin(parkingArena.bayHeading)) > 0.7;
    const bayHalfX = (isEastWest ? parkingArena.bayLength : parkingArena.bayWidth) * 0.5;
    const bayHalfZ = (isEastWest ? parkingArena.bayWidth : parkingArena.bayLength) * 0.5;
    const inside = Math.abs(dx) <= Math.max(0.4, bayHalfX - 0.15) && Math.abs(dz) <= Math.max(0.4, bayHalfZ - 0.15);
    const aligned = headingDiff(state.heading, parkingArena.bayHeading) <= 0.32; // ~18 deg
    state.parkInside = inside;
    state.parkAligned = aligned;

    if (inside && aligned && Math.abs(state.speed) < 0.25) {
      state.parkHoldTimer += clampedDt;
      if (state.parkHoldTimer >= parkingArena.holdSec && !state.parkCompleted) {
        state.parkCompleted = true;
        state.visitedZones.finish = true;
      }
    } else {
      state.parkHoldTimer = Math.max(0, state.parkHoldTimer - clampedDt * 0.5);
    }
    return events;
  }

  // Standard Connected-Circuit Station Checks
  const cfg = layout?.config || {};

  if (cfg.figure8) {
    const f = cfg.figure8;
    const d1 = Math.hypot(state.x - (f.cx - f.centerOffset), state.z - f.cz);
    const d2 = Math.hypot(state.x - (f.cx + f.centerOffset), state.z - f.cz);
    if ((d1 >= f.innerRadius && d1 <= f.outerRadius) || (d2 >= f.innerRadius && d2 <= f.outerRadius)) {
      state.visitedZones.fig8 = true;
    }
    if (d1 < f.innerRadius - 0.15 || d2 < f.innerRadius - 0.15) {
      events.push({ kind: 'line_touch', label_en: 'Figure-8 inner curb crossed', label_ne: 'आठ (Figure-8) को भित्री घेरा छोइयो' });
    }
  }

  if (cfg.plank) {
    const pl = cfg.plank;
    if (after.surface === 'plank') state.visitedZones.mid = true;
    if (state.wasOnPlank && !state.onPlank) {
      const along = pl.axis === 'x' ? state.x - pl.x : state.z - pl.z;
      const across = pl.axis === 'x' ? state.z - pl.z : state.x - pl.x;
      if (Math.abs(along) < pl.length * 0.45 && Math.abs(across) > pl.width * 0.5) {
        events.push({ kind: 'plank_drop', label_en: 'Dropped off narrow plank', label_ne: 'साँघुरो फल्याकबाट तल झर्यो' });
      }
    }
  }

  if (cfg.garage) {
    const g = cfg.garage;
    const halfOpen = g.opening * 0.5;
    const bayCenterZ = g.z + (g.mainWidth * 0.5) + g.depth * 0.5;
    const inX = Math.abs(state.x - g.x) <= Math.max(0.5, halfOpen - (spec.width_m || 1.7) * 0.25);
    const inZ = state.z >= g.z + g.mainWidth * 0.5 && state.z <= bayCenterZ + g.depth * 0.5;
    if (inX && inZ && Math.abs(state.speed) < 0.35) {
      state.garageInsideTime += clampedDt;
      if (state.garageInsideTime >= 0.8) state.visitedZones.mid = true;
    } else {
      state.garageInsideTime = 0;
    }
  }

  if (cfg.uTurnCenterX !== undefined && state.x < cfg.uTurnCenterX - 1.0) {
    state.visitedZones.uturn = true;
  }

  if (cfg.zebra) {
    const zb = cfg.zebra;
    const inZebra = Math.abs(state.x - zb.x) <= zb.length * 0.5 && Math.abs(state.z - zb.z) <= zb.width * 0.5;
    if (inZebra) {
      state.visitedZones.zebra = true;
      if (lightColor === 'red' && Math.abs(state.speed) > 0.4) {
        events.push({ kind: 'red_light', label_en: 'Crossed zebra on RED light!', label_ne: 'रातो बत्तीमा जेब्रा क्रसिङ पार गरियो!' });
      }
    }
  }

  if (after.surface === 'hump' || after.surface === 'bumpy') {
    state.visitedZones.bumps = true;
  }

  if (after.surface === 'ramp') {
    state.visitedZones.ramp = true;
    if (Math.abs(state.speed) < 0.22) {
      state.rampStopTimer += clampedDt;
      if (state.rampStopTimer >= 0.5) state.rampStopped = true;
    }
    if (slopeSin > 0.05 && state.speed < -0.45) {
      events.push({ kind: 'rollback', label_en: 'Rollback on ramp slope!', label_ne: 'उकालोमा गाडी पछाडि सर्यो!' });
    }
  }

  if (cfg.exitX !== undefined && cfg.laneZTop !== undefined) {
    if (state.x >= cfg.exitX - 1.5 && Math.abs(state.z - cfg.laneZTop) <= (cfg.laneWidth || 3.0)) {
      if (state.visitedZones.ramp || state.visitedZones.uturn) {
        state.visitedZones.finish = true;
      }
    }
  }

  return events;
}
