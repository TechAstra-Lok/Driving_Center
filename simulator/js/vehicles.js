// EXACTLY 5 Fixed Realistic Nepali Driving Trial Vehicles (Composite Multi-Part PBR THREE.Group)
// K: Scooter | A: Honda Shine Motorcycle | B: Maruti Suzuki Alto 800 | F: Toyota Hiace | G: Bus
// Nose faces -Z; bottom-center pivot rests flush at y = 0.
// Exposes suspBody (suspension heave/pitch/roll) and steeringWheel (live wheel/handlebar rotation).

import * as THREE from 'three';

export const DEFAULT_VEHICLES = [
  {
    code: 'scooter',
    category_label: 'Category K',
    name_en: 'Category K — Scooter',
    name_ne: 'वर्ग K — स्कुटर',
    short_en: 'Scooter',
    short_ne: 'स्कुटर',
    length_m: 1.833, width_m: 0.697, height_m: 1.156, wheelbase_m: 1.260,
    turning_radius_m: 2.0, mass_kg: 106, max_speed_kmh: 28, max_steer_deg: 38,
    acceleration_ms2: 2.9, braking_ms2: 7.6, color_hex: '#e8edf2',
    default_layout_code: 'two_wheeler',
    hasClutch: false,
    wheelRadius: 0.225,
    camThird: { dist: 4.1, height: 2.0, lookY: 0.78 },
    camHood: { z: -0.58, y: 0.96 },
    camCockpit: { x: 0, z: -0.14, y: 1.24 },
  },
  {
    code: 'motorcycle',
    category_label: 'Category A',
    name_en: 'Category A — Honda Shine Motorcycle',
    name_ne: 'वर्ग A — होन्डा साइन मोटरसाइकल',
    short_en: 'Honda Shine Motorcycle',
    short_ne: 'होन्डा साइन मोटरसाइकल',
    length_m: 2.046, width_m: 0.737, height_m: 1.116, wheelbase_m: 1.285,
    turning_radius_m: 2.2, mass_kg: 114, max_speed_kmh: 32, max_steer_deg: 36,
    acceleration_ms2: 3.4, braking_ms2: 8.0, color_hex: '#a61b21',
    default_layout_code: 'two_wheeler',
    hasClutch: true,
    wheelRadius: 0.295,
    camThird: { dist: 4.5, height: 2.15, lookY: 0.85 },
    camHood: { z: -0.64, y: 1.04 },
    camCockpit: { x: 0, z: -0.12, y: 1.32 },
  },
  {
    code: 'car',
    category_label: 'Category B',
    name_en: 'Category B — Maruti Suzuki Alto 800',
    name_ne: 'वर्ग B — मारुती सुजुकी अल्टो ८००',
    short_en: 'Maruti Suzuki Alto 800',
    short_ne: 'मारुती सुजुकी अल्टो ८००',
    length_m: 3.445, width_m: 1.490, height_m: 1.475, wheelbase_m: 2.360,
    turning_radius_m: 4.6, mass_kg: 730, max_speed_kmh: 38, max_steer_deg: 35,
    acceleration_ms2: 2.6, braking_ms2: 7.4, color_hex: '#f1f5f9',
    default_layout_code: 'four_wheeler',
    hasClutch: true,
    wheelRadius: 0.275,
    camThird: { dist: 6.4, height: 2.75, lookY: 0.85 },
    camHood: { z: -1.12, y: 1.02 },
    camCockpit: { x: 0.34, z: -0.22, y: 1.08 }, // RHD Nepal
  },
  {
    code: 'minibus',
    category_label: 'Category F',
    name_en: 'Category F — Toyota Hiace',
    name_ne: 'वर्ग F — टोयोटा हाइस',
    short_en: 'Toyota Hiace',
    short_ne: 'टोयोटा हाइस',
    length_m: 5.380, width_m: 1.880, height_m: 2.285, wheelbase_m: 3.110,
    turning_radius_m: 6.0, mass_kg: 2050, max_speed_kmh: 32, max_steer_deg: 33,
    acceleration_ms2: 2.0, braking_ms2: 6.2, color_hex: '#f8fafc',
    default_layout_code: 'minibus',
    hasClutch: true,
    wheelRadius: 0.34,
    camThird: { dist: 9.8, height: 3.9, lookY: 1.25 },
    camHood: { z: -2.42, y: 1.42 },
    camCockpit: { x: 0.48, z: -1.62, y: 1.62 },
  },
  {
    code: 'bus',
    category_label: 'Category G',
    name_en: 'Category G — Bus',
    name_ne: 'वर्ग G — बस',
    short_en: 'Passenger Bus',
    short_ne: 'यात्रु बस',
    length_m: 9.400, width_m: 2.480, height_m: 3.100, wheelbase_m: 4.950,
    turning_radius_m: 10.2, mass_kg: 8200, max_speed_kmh: 26, max_steer_deg: 30,
    acceleration_ms2: 1.3, braking_ms2: 4.8, color_hex: '#1d4ed8',
    default_layout_code: 'bus',
    hasClutch: true,
    wheelRadius: 0.48,
    camThird: { dist: 15.0, height: 5.4, lookY: 1.6 },
    camHood: { z: -4.45, y: 1.68 },
    camCockpit: { x: 0.68, z: -3.55, y: 2.05 },
  },
];

function createProfiledWheel(radius, width, tireMat, rimMat, spokeCount = 5, dual = false) {
  const pivot = new THREE.Group();
  const spin = new THREE.Group();

  const buildOne = (xOff) => {
    // Lathe tire profile with rounded sidewalls
    const innerR = radius * 0.60;
    const hw = width * 0.5;
    const pts = [
      new THREE.Vector2(innerR, -hw * 0.85),
      new THREE.Vector2(radius * 0.82, -hw),
      new THREE.Vector2(radius * 0.96, -hw * 0.92),
      new THREE.Vector2(radius, -hw * 0.68),
      new THREE.Vector2(radius, hw * 0.68),
      new THREE.Vector2(radius * 0.96, hw * 0.92),
      new THREE.Vector2(radius * 0.82, hw),
      new THREE.Vector2(innerR, hw * 0.85),
    ];
    const tireGeo = new THREE.LatheGeometry(pts, 24);
    tireGeo.rotateZ(Math.PI / 2);
    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.position.x = xOff;
    tire.castShadow = true;
    spin.add(tire);

    const rimBarrel = new THREE.Mesh(
      new THREE.CylinderGeometry(innerR * 1.02, innerR * 1.02, width * 0.72, 18),
      rimMat,
    );
    rimBarrel.rotation.z = Math.PI / 2;
    rimBarrel.position.x = xOff;
    spin.add(rimBarrel);

    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(innerR * 0.28, innerR * 0.30, width * 0.86, 12),
      rimMat,
    );
    hub.rotation.z = Math.PI / 2;
    hub.position.x = xOff;
    spin.add(hub);

    for (let i = 0; i < spokeCount; i++) {
      const a = (i / spokeCount) * Math.PI * 2;
      const spoke = new THREE.Mesh(
        new THREE.BoxGeometry(width * 0.82, innerR * 0.14, innerR * 0.92),
        rimMat,
      );
      spoke.position.set(xOff, Math.sin(a) * innerR * 0.42, Math.cos(a) * innerR * 0.42);
      spoke.rotation.x = -a;
      spin.add(spoke);
    }
  };

  if (dual) {
    buildOne(-width * 0.56);
    buildOne(width * 0.56);
  } else {
    buildOne(0);
  }

  pivot.add(spin);
  return { pivot, spin };
}

function makeLightBeam(length = 8.0, radius = 1.6) {
  const geo = new THREE.ConeGeometry(radius, length, 16, 1, true);
  geo.rotateX(Math.PI / 2);
  geo.translate(0, 0, -length * 0.5);
  const mat = new THREE.MeshBasicMaterial({
    color: 0xfff5c0,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  return new THREE.Mesh(geo, mat);
}

// Extrude a 2D side silhouette (x = along vehicle length where +x is REAR, -x is FRONT; y = height above y=0)
// into a beveled 3D body shell oriented along Z (front = -Z, rear = +Z).
function extrudeSideProfile(points, width, bevel = 0.05) {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    shape.lineTo(points[i][0], points[i][1]);
  }
  shape.closePath();

  const innerW = Math.max(0.05, width - bevel * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: innerW,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 8,
  });
  // Center depth along Z then rotate Y so shape X maps to world +Z (rear) and -X to -Z (front)
  geo.translate(0, 0, -innerW * 0.5);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function buildCockpitDash(parent, x, y, z, width, trimMat, chromeMat, isBus = false) {
  const dash = new THREE.Group();
  dash.position.set(x, y, z);

  const cowl = new THREE.Mesh(new THREE.BoxGeometry(width, isBus ? 0.34 : 0.24, 0.38), trimMat);
  cowl.position.set(0, -0.14, -0.18);
  dash.add(cowl);

  const cluster = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.14, 0.12),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4, emissive: 0x1e3a8a, emissiveIntensity: 0.35 }),
  );
  cluster.position.set(0, -0.01, -0.22);
  dash.add(cluster);

  const wheelGroup = new THREE.Group();
  wheelGroup.position.set(0, -0.04, 0.04);
  wheelGroup.rotation.x = isBus ? -0.95 : -0.45;

  const r = isBus ? 0.23 : 0.175;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(r, 0.018, 10, 22), trimMat);
  wheelGroup.add(rim);

  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.03, 12), chromeMat);
  hub.rotation.x = Math.PI / 2;
  wheelGroup.add(hub);

  for (const ang of [0, Math.PI, Math.PI * 0.5]) {
    const sp = new THREE.Mesh(new THREE.BoxGeometry(0.025, r, 0.016), trimMat);
    sp.position.set(Math.sin(ang) * r * 0.46, -Math.cos(ang) * r * 0.46, 0);
    sp.rotation.z = ang;
    wheelGroup.add(sp);
  }
  dash.add(wheelGroup);
  parent.add(dash);
  return wheelGroup;
}

function addRiderAndHelmet(parent, seatY, seatZ, jacketColor, helmetColor) {
  const skinMat = new THREE.MeshStandardMaterial({ color: 0x8d5524, roughness: 0.72 });
  const pantMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.88 });
  const jacketMat = new THREE.MeshStandardMaterial({ color: jacketColor, roughness: 0.82 });
  const helmetMat = new THREE.MeshPhysicalMaterial({ color: helmetColor, roughness: 0.2, clearcoat: 0.8 });
  const visorMat = new THREE.MeshPhysicalMaterial({ color: 0x0f172a, roughness: 0.08, metalness: 0.2 });

  const hips = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.22), pantMat);
  hips.position.set(0, seatY + 0.09, seatZ);
  hips.castShadow = true;
  parent.add(hips);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.44, 0.20), jacketMat);
  torso.position.set(0, seatY + 0.34, seatZ - 0.05);
  torso.rotation.x = -0.14;
  torso.castShadow = true;
  parent.add(torso);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.08, 10), skinMat);
  neck.position.set(0, seatY + 0.56, seatZ - 0.08);
  parent.add(neck);

  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.135, 16, 12), helmetMat);
  helmet.position.set(0, seatY + 0.69, seatZ - 0.09);
  helmet.scale.set(0.95, 1.0, 1.08);
  helmet.castShadow = true;
  parent.add(helmet);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.07, 0.08), visorMat);
  visor.position.set(0, seatY + 0.69, seatZ - 0.21);
  parent.add(visor);

  for (const sx of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.36, 0.11), pantMat);
    leg.position.set(sx * 0.14, seatY - 0.12, seatZ - 0.16);
    leg.rotation.x = 0.25;
    parent.add(leg);

    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.034, 0.38, 8), jacketMat);
    arm.position.set(sx * 0.20, seatY + 0.36, seatZ - 0.22);
    arm.rotation.x = 1.1;
    arm.rotation.z = sx * -0.18;
    parent.add(arm);
  }
}

export function buildVehicleModel(spec) {
  const group = new THREE.Group();
  const suspBody = new THREE.Group();
  group.add(suspBody);

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(spec.color_hex || '#f1f5f9'),
    roughness: 0.24,
    metalness: 0.18,
    clearcoat: 0.82,
    clearcoatRoughness: 0.16,
  });
  const darkTrim = new THREE.MeshStandardMaterial({ color: 0x1b2028, roughness: 0.82, metalness: 0.08 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x181a1e, roughness: 0.94, metalness: 0.02 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xd0d7e2, roughness: 0.24, metalness: 0.82 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.14, metalness: 0.92 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.42, metalness: 0.72 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x162233, roughness: 0.08, metalness: 0.12, transparent: true, opacity: 0.76,
    clearcoat: 0.9,
  });
  const headMat = new THREE.MeshStandardMaterial({ color: 0xfff8dc, emissive: 0xffe49e, emissiveIntensity: 0.55, roughness: 0.12 });
  const brakeMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, emissive: 0xb91c1c, emissiveIntensity: 0.22, roughness: 0.22 });
  const makeIndMat = () => new THREE.MeshStandardMaterial({ color: 0x92400e, emissive: 0xf59e0b, emissiveIntensity: 0.08, roughness: 0.25 });
  const plateMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.45 }); // Nepal red private/learner plate

  const frontPivots = [];
  const spinMeshes = [];
  const brakeLights = [];
  const headLamps = [];
  const headBeams = [];
  const leftIndicators = [];
  const rightIndicators = [];
  let steeringWheel = null;

  // ==================== 1. CATEGORY K — REALISTIC SCOOTER ====================
  if (spec.code === 'scooter') {
    const r = 0.225;
    const halfWB = spec.wheelbase_m * 0.5;
    const fw = createProfiledWheel(r, 0.09, tireMat, rimMat, 5);
    fw.pivot.position.set(0, r, -halfWB);
    group.add(fw.pivot);
    frontPivots.push(fw.pivot);
    spinMeshes.push(fw.spin);

    const rw = createProfiledWheel(r, 0.10, tireMat, rimMat, 5);
    rw.pivot.position.set(0, r, halfWB);
    group.add(rw.pivot);
    spinMeshes.push(rw.spin);

    // Step-through flat floorboard
    const floor = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.09, 0.56), darkTrim);
    floor.position.set(0, 0.24, -0.04);
    floor.castShadow = true;
    suspBody.add(floor);

    // Sculpted rear body panel (under-seat storage shell)
    const rearShellPts = [
      [-0.22, 0.24], [0.58, 0.34], [0.76, 0.56], [0.70, 0.72],
      [-0.14, 0.68], [-0.24, 0.44],
    ];
    const rearShell = new THREE.Mesh(extrudeSideProfile(rearShellPts, 0.42, 0.055), bodyMat);
    rearShell.castShadow = true;
    suspBody.add(rearShell);

    // Wide stepped flat seat
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.11, 0.68), tireMat);
    seat.position.set(0, 0.73, 0.28);
    seat.castShadow = true;
    suspBody.add(seat);

    // Rear chrome grab rail
    const grab = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.018, 8, 16, Math.PI), chromeMat);
    grab.rotation.x = Math.PI / 2;
    grab.position.set(0, 0.78, 0.60);
    suspBody.add(grab);

    // CVT transmission case & exhaust
    const cvt = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.18, 0.42), steelMat);
    cvt.position.set(-0.19, 0.26, 0.44);
    suspBody.add(cvt);
    const muff = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.44, 12), chromeMat);
    muff.rotation.x = Math.PI / 2 + 0.14;
    muff.position.set(0.20, 0.28, 0.46);
    suspBody.add(muff);

    // Front apron & fender
    const apronPts = [
      [-0.68, 0.46], [-0.36, 0.30], [-0.28, 0.78], [-0.46, 0.96], [-0.66, 0.76],
    ];
    const apron = new THREE.Mesh(extrudeSideProfile(apronPts, 0.38, 0.045), bodyMat);
    apron.castShadow = true;
    suspBody.add(apron);

    const fFender = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.38), bodyMat);
    fFender.position.set(0, r + 0.22, -halfWB - 0.02);
    fFender.rotation.x = 0.18;
    suspBody.add(fFender);

    // Steering column + handlebar assembly (rotates!)
    steeringWheel = new THREE.Group();
    steeringWheel.position.set(0, 0.98, -0.44);
    const cowl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.15, 0.16), bodyMat);
    steeringWheel.add(cowl);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.66, 10), darkTrim);
    bar.rotation.z = Math.PI / 2;
    steeringWheel.add(bar);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.10, 0.05), headMat.clone());
    head.position.set(0, 0.0, -0.08);
    steeringWheel.add(head);
    headLamps.push(head);
    const beam = makeLightBeam(6.2, 1.2);
    beam.position.set(0, -0.06, -0.10);
    beam.rotation.x = -0.06;
    steeringWheel.add(beam);
    headBeams.push(beam);

    for (const sx of [-1, 1]) {
      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.15, 6), chromeMat);
      stalk.position.set(sx * 0.25, 0.10, 0);
      stalk.rotation.z = sx * -0.25;
      steeringWheel.add(stalk);
      const mir = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.065, 0.025), darkTrim);
      mir.position.set(sx * 0.28, 0.18, 0);
      steeringWheel.add(mir);
    }
    suspBody.add(steeringWheel);

    // Taillight & indicators
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.06), brakeMat.clone());
    tail.position.set(0, 0.66, 0.74);
    suspBody.add(tail);
    brakeLights.push(tail);
    for (const sx of [-1, 1]) {
      const fi = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.05, 0.05), makeIndMat());
      fi.position.set(sx * 0.16, 0.80, -0.66);
      suspBody.add(fi);
      const ri = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.05, 0.05), makeIndMat());
      ri.position.set(sx * 0.14, 0.66, 0.73);
      suspBody.add(ri);
      if (sx < 0) leftIndicators.push(fi, ri);
      else rightIndicators.push(fi, ri);
    }

    addRiderAndHelmet(suspBody, 0.72, 0.22, 0x1e3a8a, 0x334155);
    return { group, suspBody, steeringWheel, frontPivots, spinMeshes, brakeLights, headLamps, headBeams, leftIndicators, rightIndicators, wheelRadius: r };
  }

  // ==================== 2. CATEGORY A — HONDA SHINE MOTORCYCLE ====================
  if (spec.code === 'motorcycle') {
    const r = 0.295;
    const halfWB = spec.wheelbase_m * 0.5;
    const fw = createProfiledWheel(r, 0.095, tireMat, rimMat, 6);
    fw.pivot.position.set(0, r, -halfWB);
    group.add(fw.pivot);
    frontPivots.push(fw.pivot);
    spinMeshes.push(fw.spin);

    const rw = createProfiledWheel(r, 0.115, tireMat, rimMat, 6);
    rw.pivot.position.set(0, r, halfWB);
    group.add(rw.pivot);
    spinMeshes.push(rw.spin);

    const accentMat = new THREE.MeshPhysicalMaterial({ color: 0xa61b21, roughness: 0.24, metalness: 0.35, clearcoat: 0.85 });

    // Engine block & crankcases
    const engine = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.32, 0.42), darkTrim);
    engine.position.set(0, 0.42, -0.02);
    engine.castShadow = true;
    suspBody.add(engine);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.16, 0.22), steelMat);
    fin.position.set(0, 0.48, -0.10);
    suspBody.add(fin);

    // Chrome heat-shielded long exhaust pipe (signature Honda Shine detail)
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.045, 0.92, 12), darkTrim);
    pipe.rotation.x = Math.PI / 2 + 0.06;
    pipe.position.set(0.18, 0.30, 0.26);
    suspBody.add(pipe);
    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.08, 0.56), chromeMat);
    shield.position.set(0.22, 0.32, 0.38);
    shield.rotation.x = 0.06;
    suspBody.add(shield);

    // Twin rear shock springs
    for (const sx of [-1, 1]) {
      const shock = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.36, 8), chromeMat);
      shock.position.set(sx * 0.14, 0.48, 0.50);
      shock.rotation.x = 0.32;
      suspBody.add(shock);
    }

    // Sculpted fuel tank
    const tankPts = [
      [-0.42, 0.68], [-0.04, 0.64], [0.02, 0.78], [-0.14, 0.90], [-0.40, 0.86],
    ];
    const tank = new THREE.Mesh(extrudeSideProfile(tankPts, 0.30, 0.05), accentMat);
    tank.castShadow = true;
    suspBody.add(tank);

    // Long contoured commuter seat + rear tail cowl
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.11, 0.74), tireMat);
    seat.position.set(0, 0.73, 0.35);
    seat.castShadow = true;
    suspBody.add(seat);

    const sidePanel = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.48), accentMat);
    sidePanel.position.set(0, 0.60, 0.32);
    suspBody.add(sidePanel);

    const rearFender = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.07, 0.42), darkTrim);
    rearFender.position.set(0, 0.62, 0.76);
    rearFender.rotation.x = -0.35;
    suspBody.add(rearFender);

    // Steering forks, bikini visor headlamp, mirrors
    steeringWheel = new THREE.Group();
    steeringWheel.position.set(0, 0.88, -0.44);
    for (const sx of [-1, 1]) {
      const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.020, 0.64, 10), chromeMat);
      fork.position.set(sx * 0.095, -0.26, -0.09);
      fork.rotation.x = 0.28;
      steeringWheel.add(fork);
    }
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.72, 10), chromeMat);
    bar.position.set(0, 0.10, 0.03);
    bar.rotation.z = Math.PI / 2;
    steeringWheel.add(bar);

    const bikini = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.16), darkTrim);
    bikini.position.set(0, 0.02, -0.14);
    steeringWheel.add(bikini);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.11, 0.05), headMat.clone());
    head.position.set(0, -0.01, -0.22);
    steeringWheel.add(head);
    headLamps.push(head);
    const beam = makeLightBeam(7.0, 1.3);
    beam.position.set(0, -0.06, -0.24);
    beam.rotation.x = -0.06;
    steeringWheel.add(beam);
    headBeams.push(beam);

    for (const sx of [-1, 1]) {
      const mir = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.065, 0.025), darkTrim);
      mir.position.set(sx * 0.30, 0.24, 0.02);
      steeringWheel.add(mir);
    }
    suspBody.add(steeringWheel);

    // Front fender
    const fFend = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.07, 0.42), accentMat);
    fFend.position.set(0, r + 0.31, -halfWB);
    suspBody.add(fFend);

    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.07, 0.06), brakeMat.clone());
    tail.position.set(0, 0.70, 0.80);
    suspBody.add(tail);
    brakeLights.push(tail);
    for (const sx of [-1, 1]) {
      const fi = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.045, 0.05), makeIndMat());
      fi.position.set(sx * 0.20, 0.82, -0.58);
      suspBody.add(fi);
      const ri = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.045, 0.05), makeIndMat());
      ri.position.set(sx * 0.16, 0.68, 0.78);
      suspBody.add(ri);
      if (sx < 0) leftIndicators.push(fi, ri);
      else rightIndicators.push(fi, ri);
    }

    addRiderAndHelmet(suspBody, 0.74, 0.26, 0x0f172a, 0x1e293b);
    return { group, suspBody, steeringWheel, frontPivots, spinMeshes, brakeLights, headLamps, headBeams, leftIndicators, rightIndicators, wheelRadius: r };
  }

  // ==================== 3. CATEGORY B — MARUTI SUZUKI ALTO 800 ====================
  if (spec.code === 'car') {
    const L = spec.length_m; // 3.445m
    const W = spec.width_m;  // 1.490m
    const wheelR = 0.275;
    const halfWB = spec.wheelbase_m * 0.5; // 1.18m
    const trackHalf = W * 0.44;

    // Authentic Alto 800 tall-boy hatchback profile (+x = rear, -x = front)
    const profilePts = [
      [-1.68, 0.22], [1.68, 0.22], [1.71, 0.56], [1.56, 1.38],
      [1.22, 1.46], [-0.28, 1.46], [-0.90, 0.88], [-1.52, 0.78], [-1.72, 0.52],
    ];
    const shell = new THREE.Mesh(extrudeSideProfile(profilePts, W * 0.96, 0.06), bodyMat);
    shell.castShadow = true;
    shell.receiveShadow = true;
    suspBody.add(shell);

    // Lower front/rear bumpers & smiling Alto 800 intake grille
    const fBump = new THREE.Mesh(new THREE.BoxGeometry(W, 0.22, 0.14), bodyMat);
    fBump.position.set(0, 0.34, -L * 0.49);
    suspBody.add(fBump);
    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.20, 0.05), darkTrim);
    grille.position.set(0, 0.36, -L * 0.505);
    suspBody.add(grille);
    const upperGrille = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.055, 0.05), chromeMat);
    upperGrille.position.set(0, 0.62, -L * 0.495);
    suspBody.add(upperGrille);
    const rBump = new THREE.Mesh(new THREE.BoxGeometry(W, 0.22, 0.14), bodyMat);
    rBump.position.set(0, 0.35, L * 0.49);
    suspBody.add(rBump);

    // Swept front windshield & rear hatch glass
    const fGlass = new THREE.Mesh(new THREE.BoxGeometry(W * 0.82, 0.58, 0.04), glassMat);
    fGlass.position.set(0, 1.15, -0.60);
    fGlass.rotation.x = 0.74;
    suspBody.add(fGlass);

    const rGlass = new THREE.Mesh(new THREE.BoxGeometry(W * 0.76, 0.46, 0.04), glassMat);
    rGlass.position.set(0, 1.12, 1.56);
    rGlass.rotation.x = -0.22;
    suspBody.add(rGlass);

    // Side windows with black B-pillar trim
    const sGlass = new THREE.Mesh(new THREE.BoxGeometry(W * 0.99, 0.42, 1.66), glassMat);
    sGlass.position.set(0, 1.14, 0.42);
    suspBody.add(sGlass);
    const bPillar = new THREE.Mesh(new THREE.BoxGeometry(W * 1.005, 0.46, 0.08), darkTrim);
    bPillar.position.set(0, 1.14, 0.36);
    suspBody.add(bPillar);

    // Door handles, side mirrors, license plates, learner roof plate
    for (const sx of [-1, 1]) {
      const h1 = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.14), darkTrim);
      h1.position.set(sx * (W * 0.49), 0.82, 0.20);
      suspBody.add(h1);
      const h2 = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.14), darkTrim);
      h2.position.set(sx * (W * 0.49), 0.82, 0.92);
      suspBody.add(h2);
      const mir = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.10, 0.10), darkTrim);
      mir.position.set(sx * (W * 0.52), 0.96, -0.46);
      suspBody.add(mir);
    }

    const fPlate = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.10, 0.03), plateMat);
    fPlate.position.set(0, 0.36, -L * 0.515);
    suspBody.add(fPlate);
    const rPlate = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.10, 0.03), plateMat);
    rPlate.position.set(0, 0.48, L * 0.515);
    suspBody.add(rPlate);

    const lPlate = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.04), new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.4 }));
    lPlate.position.set(0.32, 1.56, -0.18);
    suspBody.add(lPlate);

    // Interior RHD dashboard & rotating steering wheel (visible from cockpit cam)
    steeringWheel = buildCockpitDash(suspBody, 0.34, 0.84, -0.44, 0.92, darkTrim, chromeMat, false);

    // Lights
    for (const sx of [-1, 1]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.06), headMat.clone());
      hl.position.set(sx * 0.54, 0.62, -1.66);
      suspBody.add(hl);
      headLamps.push(hl);
      const beam = makeLightBeam(8.2, 1.4);
      beam.position.set(sx * 0.54, 0.56, -1.72);
      beam.rotation.x = -0.07;
      suspBody.add(beam);
      headBeams.push(beam);

      const bl = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.24, 0.06), brakeMat.clone());
      bl.position.set(sx * 0.60, 0.72, 1.70);
      suspBody.add(bl);
      brakeLights.push(bl);

      const fi = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.06), makeIndMat());
      fi.position.set(sx * 0.68, 0.59, -1.64);
      suspBody.add(fi);
      const ri = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.10, 0.06), makeIndMat());
      ri.position.set(sx * 0.68, 0.60, 1.70);
      suspBody.add(ri);
      if (sx < 0) leftIndicators.push(fi, ri);
      else rightIndicators.push(fi, ri);
    }

    // Wheels (12" compact steel-style rims)
    for (const pos of [
      { x: -trackHalf, z: -halfWB, front: true },
      { x: trackHalf, z: -halfWB, front: true },
      { x: -trackHalf, z: halfWB, front: false },
      { x: trackHalf, z: halfWB, front: false },
    ]) {
      const w = createProfiledWheel(wheelR, 0.155, tireMat, rimMat, 6);
      w.pivot.position.set(pos.x, wheelR, pos.z);
      group.add(w.pivot);
      if (pos.front) frontPivots.push(w.pivot);
      spinMeshes.push(w.spin);
    }

    return { group, suspBody, steeringWheel, frontPivots, spinMeshes, brakeLights, headLamps, headBeams, leftIndicators, rightIndicators, wheelRadius: wheelR };
  }

  // ==================== 4. CATEGORY F — TOYOTA HIACE ====================
  if (spec.code === 'minibus') {
    const L = spec.length_m; // 5.38m
    const W = spec.width_m;  // 1.88m
    const wheelR = 0.34;
    const halfWB = spec.wheelbase_m * 0.5;
    const trackHalf = W * 0.44;

    // Iconic flat-nose boxy forward-cab Toyota Hiace silhouette
    const hiacePts = [
      [-2.62, 0.28], [2.62, 0.28], [2.68, 0.72], [2.56, 2.22],
      [2.28, 2.28], [-1.92, 2.28], [-2.52, 1.38], [-2.68, 0.85],
    ];
    const shell = new THREE.Mesh(extrudeSideProfile(hiacePts, W * 0.96, 0.06), bodyMat);
    shell.castShadow = true;
    shell.receiveShadow = true;
    suspBody.add(shell);

    // Subtle grey lower body cladding & side sliding door track
    const cladding = new THREE.Mesh(new THREE.BoxGeometry(W * 0.99, 0.18, L * 0.94), steelMat);
    cladding.position.set(0, 0.38, 0);
    suspBody.add(cladding);
    const doorTrack = new THREE.Mesh(new THREE.BoxGeometry(W * 0.995, 0.04, 1.45), darkTrim);
    doorTrack.position.set(0, 1.18, 0.92);
    suspBody.add(doorTrack);

    // Steep front windshield
    const fGlass = new THREE.Mesh(new THREE.BoxGeometry(W * 0.88, 0.82, 0.04), glassMat);
    fGlass.position.set(0, 1.72, -2.26);
    fGlass.rotation.x = 0.56;
    suspBody.add(fGlass);

    // Wide rear hatch glass
    const rGlass = new THREE.Mesh(new THREE.BoxGeometry(W * 0.84, 0.76, 0.04), glassMat);
    rGlass.position.set(0, 1.66, 2.64);
    rGlass.rotation.x = -0.06;
    suspBody.add(rGlass);

    // Continuous dark passenger window band + vertical dividers
    const sGlass = new THREE.Mesh(new THREE.BoxGeometry(W * 0.99, 0.68, 4.10), glassMat);
    sGlass.position.set(0, 1.66, 0.28);
    suspBody.add(sGlass);
    for (const pz of [-1.05, 0.20, 1.45]) {
      const pil = new THREE.Mesh(new THREE.BoxGeometry(W * 1.005, 0.72, 0.10), darkTrim);
      pil.position.set(0, 1.66, pz);
      suspBody.add(pil);
    }

    // Bumpers & horizontal Hiace grille
    const fBump = new THREE.Mesh(new THREE.BoxGeometry(W + 0.04, 0.26, 0.18), darkTrim);
    fBump.position.set(0, 0.42, -L * 0.49);
    suspBody.add(fBump);
    const rBump = new THREE.Mesh(new THREE.BoxGeometry(W + 0.04, 0.26, 0.18), darkTrim);
    rBump.position.set(0, 0.42, L * 0.49);
    suspBody.add(rBump);
    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.24, 0.05), chromeMat);
    grille.position.set(0, 0.84, -L * 0.498);
    suspBody.add(grille);

    for (const sx of [-1, 1]) {
      const mir = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.28, 0.14), darkTrim);
      mir.position.set(sx * (W * 0.54), 1.42, -2.02);
      suspBody.add(mir);
    }

    steeringWheel = buildCockpitDash(suspBody, 0.48, 1.38, -1.85, 1.24, darkTrim, chromeMat, false);

    for (const sx of [-1, 1]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.06), headMat.clone());
      hl.position.set(sx * 0.68, 0.84, -L * 0.50);
      suspBody.add(hl);
      headLamps.push(hl);
      const beam = makeLightBeam(9.2, 1.6);
      beam.position.set(sx * 0.68, 0.76, -L * 0.52);
      beam.rotation.x = -0.07;
      suspBody.add(beam);
      headBeams.push(beam);

      const bl = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.46, 0.06), brakeMat.clone());
      bl.position.set(sx * 0.82, 0.96, L * 0.50);
      suspBody.add(bl);
      brakeLights.push(bl);

      const fi = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.06), makeIndMat());
      fi.position.set(sx * 0.84, 0.84, -L * 0.495);
      suspBody.add(fi);
      const ri = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.06), makeIndMat());
      ri.position.set(sx * 0.82, 0.68, L * 0.50);
      suspBody.add(ri);
      if (sx < 0) leftIndicators.push(fi, ri);
      else rightIndicators.push(fi, ri);
    }

    for (const pos of [
      { x: -trackHalf, z: -halfWB, front: true },
      { x: trackHalf, z: -halfWB, front: true },
      { x: -trackHalf, z: halfWB, front: false },
      { x: trackHalf, z: halfWB, front: false },
    ]) {
      const w = createProfiledWheel(wheelR, 0.21, tireMat, rimMat, 6);
      w.pivot.position.set(pos.x, wheelR, pos.z);
      group.add(w.pivot);
      if (pos.front) frontPivots.push(w.pivot);
      spinMeshes.push(w.spin);
    }

    return { group, suspBody, steeringWheel, frontPivots, spinMeshes, brakeLights, headLamps, headBeams, leftIndicators, rightIndicators, wheelRadius: wheelR };
  }

  // ==================== 5. CATEGORY G — REALISTIC FULL-SIZE PASSENGER BUS ====================
  const L = spec.length_m; // 9.40m
  const W = spec.width_m;  // 2.48m
  const H = spec.height_m; // 3.10m
  const wheelR = 0.48;
  const halfWB = spec.wheelbase_m * 0.5;
  const trackHalf = W * 0.43;

  const whiteMat = new THREE.MeshPhysicalMaterial({ color: 0xf1f5f9, roughness: 0.26, clearcoat: 0.72 });
  const busPts = [
    [-4.65, 0.42], [4.62, 0.42], [4.68, 2.95], [4.45, 3.06],
    [-4.35, 3.06], [-4.65, 2.86],
  ];
  const busShell = new THREE.Mesh(extrudeSideProfile(busPts, W * 0.96, 0.08), whiteMat);
  busShell.castShadow = true;
  busShell.receiveShadow = true;
  suspBody.add(busShell);

  // Authentic Nepali blue livery stripes along lower flank
  const blueBand = new THREE.Mesh(new THREE.BoxGeometry(W * 0.985, 0.52, L * 0.99), bodyMat);
  blueBand.position.set(0, 0.88, 0);
  suspBody.add(blueBand);
  const thinBand = new THREE.Mesh(new THREE.BoxGeometry(W * 0.988, 0.10, L * 0.99), new THREE.MeshStandardMaterial({ color: 0xdc143c, roughness: 0.45 }));
  thinBand.position.set(0, 1.24, 0);
  suspBody.add(thinBand);

  // Large panoramic split front windshield & destination header
  const fGlass = new THREE.Mesh(new THREE.BoxGeometry(W * 0.90, 1.18, 0.05), glassMat);
  fGlass.position.set(0, 2.12, -4.64);
  suspBody.add(fGlass);
  const centerMullion = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.20, 0.07), darkTrim);
  centerMullion.position.set(0, 2.12, -4.66);
  suspBody.add(centerMullion);
  const destBoard = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.24, 0.08), darkTrim);
  destBoard.position.set(0, 2.86, -4.63);
  suspBody.add(destBoard);

  // Framed row of tinted passenger side windows
  const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(W * 0.99, 0.96, L * 0.86), glassMat);
  sideGlass.position.set(0, 2.08, 0.15);
  suspBody.add(sideGlass);
  for (let z = -3.4; z <= 3.6; z += 1.4) {
    const pil = new THREE.Mesh(new THREE.BoxGeometry(W * 1.005, 1.02, 0.12), whiteMat);
    pil.position.set(0, 2.08, z);
    suspBody.add(pil);
  }

  // Twin folding passenger doors on left side (RHD Nepal curb side)
  for (const dz of [-3.3, 3.0]) {
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.08, 0.88), darkTrim);
    door.position.set(-W * 0.495, 1.54, dz);
    suspBody.add(door);
  }

  // Roof luggage rack & AC condenser pod
  const rack = new THREE.Mesh(new THREE.BoxGeometry(W * 0.72, 0.18, 4.6), steelMat);
  rack.position.set(0, H + 0.08, 0.6);
  rack.castShadow = true;
  suspBody.add(rack);
  const acUnit = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.26, 2.1), whiteMat);
  acUnit.position.set(0, H + 0.12, -1.9);
  suspBody.add(acUnit);

  // Heavy bumpers, front grille, tall wing mirrors
  const fBump = new THREE.Mesh(new THREE.BoxGeometry(W + 0.06, 0.28, 0.24), darkTrim);
  fBump.position.set(0, 0.56, -L * 0.50);
  suspBody.add(fBump);
  const rBump = new THREE.Mesh(new THREE.BoxGeometry(W + 0.06, 0.28, 0.24), darkTrim);
  rBump.position.set(0, 0.56, L * 0.50);
  suspBody.add(rBump);
  const busGrille = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.44, 0.06), darkTrim);
  busGrille.position.set(0, 0.98, -L * 0.502);
  suspBody.add(busGrille);
  for (const sx of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 0.04), darkTrim);
    arm.position.set(sx * (W * 0.56), 2.16, -4.55);
    suspBody.add(arm);
    const mir = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.42, 0.12), darkTrim);
    mir.position.set(sx * (W * 0.62), 1.98, -4.55);
    suspBody.add(mir);
  }

  steeringWheel = buildCockpitDash(suspBody, 0.68, 1.72, -3.95, 1.65, darkTrim, chromeMat, true);

  for (const sx of [-1, 1]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.20, 0.06), headMat.clone());
    hl.position.set(sx * 0.92, 0.88, -L * 0.504);
    suspBody.add(hl);
    headLamps.push(hl);
    const beam = makeLightBeam(11.5, 2.1);
    beam.position.set(sx * 0.92, 0.78, -L * 0.52);
    beam.rotation.x = -0.07;
    suspBody.add(beam);
    headBeams.push(beam);

    const bl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 0.06), brakeMat.clone());
    bl.position.set(sx * 0.96, 1.02, L * 0.504);
    suspBody.add(bl);
    brakeLights.push(bl);

    const fi = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.06), makeIndMat());
    fi.position.set(sx * 1.12, 0.88, -L * 0.504);
    suspBody.add(fi);
    const ri = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.06), makeIndMat());
    ri.position.set(sx * 1.12, 0.78, L * 0.504);
    suspBody.add(ri);
    if (sx < 0) leftIndicators.push(fi, ri);
    else rightIndicators.push(fi, ri);
  }

  // Front single wheels + Dual rear heavy-duty wheels
  for (const pos of [
    { x: -trackHalf, z: -halfWB, front: true, dual: false },
    { x: trackHalf, z: -halfWB, front: true, dual: false },
    { x: -trackHalf + 0.08, z: halfWB, front: false, dual: true },
    { x: trackHalf - 0.08, z: halfWB, front: false, dual: true },
  ]) {
    const w = createProfiledWheel(wheelR, 0.24, tireMat, rimMat, 8, pos.dual);
    w.pivot.position.set(pos.x, wheelR, pos.z);
    group.add(w.pivot);
    if (pos.front) frontPivots.push(w.pivot);
    spinMeshes.push(w.spin);
  }

  return { group, suspBody, steeringWheel, frontPivots, spinMeshes, brakeLights, headLamps, headBeams, leftIndicators, rightIndicators, wheelRadius: wheelR };
}
