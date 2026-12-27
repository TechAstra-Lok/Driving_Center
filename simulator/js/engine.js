// Three.js Virtual Trial Simulator Engine — Official Nepal DoTM Connected Circuit
// + 5 Parking Challenges, Manual/Automatic Transmission, Clutch Stall, Turn Indicators,
// Headlights, Rear-View Mirror PiP, Tilt/Wheel/Touch/Keyboard/Gamepad, and 4 Training Modes.

import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SimulatorAudio } from './audio.js';
import { createInitialState, getParkingArena, getTrafficLightState, stepVehiclePhysics } from './physics.js';
import {
  createAsphaltPBR,
  createConcretePBR,
  createCurbTexture,
  createGrassPBR,
  createHumpStripeTexture,
  createSkyDomeTexture,
  createStopDecalTexture,
  createWoodPlankPBR,
} from './textures.js';
import { buildVehicleModel } from './vehicles.js';

const _vec3 = new THREE.Vector3();
const _targetVec = new THREE.Vector3();

function detectSoftwareGl() {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function makeTextPlate(text, { w = 512, h = 256, bg = 'transparent', fg = '#facc15', font = 'bold 148px sans-serif', rotateDeg = 0 } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (bg !== 'transparent') {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.rotate((rotateDeg * Math.PI) / 180);
  ctx.fillStyle = fg;
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 0, 0);
  ctx.restore();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class TrialSimulatorEngine {
  constructor(mountEl, callbacks = {}) {
    this.mountEl = mountEl;
    this.cb = callbacks;
    this.isSoftwareGl = detectSoftwareGl();
    this.audio = new SimulatorAudio();
    this.frameId = 0;
    this.running = false;
    this.paused = false;
    this.cameraMode = 'third'; // 'third' | 'top' | 'hood' | 'cockpit'
    this.showMirror = true;
    this.camDistScale = 1.0;
    this.camPos = new THREE.Vector3(0, 6, 12);
    this.camLook = new THREE.Vector3(0, 1, 0);
    this.clock = new THREE.Clock();

    this.input = { throttle: 0, brake: 0, steer: 0, handbrake: false, clutch: 0, steeringSensitivity: 1.0 };
    this.keys = new Set();
    this.touchInput = { throttle: 0, brake: 0, steer: 0, handbrake: false, clutch: 0 };
    this.wheelSteer = 0;
    this.tiltSteer = 0;
    this.controlMode = 'touch'; // 'touch' | 'wheel' | 'tilt' | 'keyboard' | 'gamepad'
    this.steeringSensitivity = 1.0;
    this.transmission = 'auto';

    this.indicatorLeft = false;
    this.indicatorRight = false;
    this.headlights = false;

    this.spec = null;
    this.layout = null;
    this.level = null;
    this.parkingArena = null;
    this.bayHighlightMat = null;
    this.scoring = {
      starting_score: 100,
      pass_threshold: 70,
      line_touch_penalty: 10,
      cone_hit_penalty: 10,
      rollback_penalty: 10,
      plank_drop_penalty: 25,
      garage_outside_penalty: 20,
    };
    this.mode = 'guided'; // 'guided' | 'free' | 'exam' | 'level'
    this.difficulty = 'standard';
    this.score = 100;
    this.mistakes = [];
    this.elapsedSec = 0;
    this.lastEventCooldown = {};
    this.trafficLightLamps = null;
    this.lightColor = 'green';
    this.lightRemaining = 10;
    this._finishFired = false;
    this.previewMode = false;
    this.previewAngle = 0.62;

    this.initRenderer();
    this.initScene();
    this.bindEvents();
  }

  getRecommendedGraphicsProfile() {
    if (this.isSoftwareGl) return 'low';
    const isMobile = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent || '') || window.innerWidth < 768;
    if (isMobile) return 'medium';
    const maxTex = this.renderer.capabilities.maxTextureSize || 2048;
    return maxTex >= 8192 ? 'high' : 'medium';
  }

  initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(this.mountEl.clientWidth || window.innerWidth, this.mountEl.clientHeight || window.innerHeight);
    this.mountEl.appendChild(this.renderer.domElement);

    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.cb.onNotice?.('WebGL context paused — trying to restore.');
    });
  }

  initScene() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xc4dcf0);
    this.scene.fog = new THREE.FogExp2(0xd1e1ea, 0.0036);

    // Authentic morning daylight sky dome gradient + wispy clouds
    const skyTex = createSkyDomeTexture();
    const skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(360, 28, 16),
      new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, depthWrite: false }),
    );
    this.scene.add(skyDome);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const w = this.mountEl.clientWidth || window.innerWidth;
    const h = this.mountEl.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(52, w / h, 0.1, 480);
    this.mirrorCamera = new THREE.PerspectiveCamera(62, 220 / 76, 0.2, 180);

    const hemi = new THREE.HemisphereLight(0xdff0ff, 0x4b6a38, 0.95);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff1d6, 1.75);
    sun.position.set(44, 62, 34);
    sun.castShadow = !this.isSoftwareGl;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -72;
    sun.shadow.camera.right = 72;
    sun.shadow.camera.top = 72;
    sun.shadow.camera.bottom = -72;
    sun.shadow.camera.near = 10;
    sun.shadow.camera.far = 190;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.024;
    this.scene.add(sun);

    const rim = new THREE.DirectionalLight(0xb7d5f6, 0.45);
    rim.position.set(-46, 26, -40);
    this.scene.add(rim);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const texRes = this.isSoftwareGl ? 256 : 512;
    this.textures = {
      asphalt: createAsphaltPBR(maxAniso, texRes, 10, 4),
      grass: createGrassPBR(maxAniso, texRes, 28, 28),
      concrete: createConcretePBR(maxAniso, 256, 3, 2),
      wood: createWoodPlankPBR(maxAniso, 256),
      stripedBump: createHumpStripeTexture(maxAniso),
      curb: createCurbTexture(maxAniso),
      stopDecal: createStopDecalTexture('STOP', maxAniso),
    };

    const terrain = new THREE.Mesh(
      new THREE.PlaneGeometry(540, 540),
      new THREE.MeshStandardMaterial({
        map: this.textures.grass.map,
        normalMap: this.textures.grass.normalMap,
        normalScale: new THREE.Vector2(0.55, 0.55),
        roughness: 0.94,
        metalness: 0,
      }),
    );
    terrain.rotation.x = -Math.PI / 2;
    terrain.position.y = -0.03;
    terrain.receiveShadow = true;
    this.scene.add(terrain);

    // Realistic layered eastern Nepal foothills ridge (continuous rolling profile, no toy cones)
    const buildRidgeRing = (radius, baseH, amp1, amp2, color, yOff = -2) => {
      const segs = 96;
      const geo = new THREE.CylinderGeometry(radius, radius * 1.12, 1, segs, 1, true);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i);
        if (y > 0) {
          const x = pos.getX(i);
          const z = pos.getZ(i);
          const a = Math.atan2(z, x);
          const h = baseH + Math.sin(a * 5 + 0.4) * amp1 + Math.cos(a * 11 - 1.1) * amp2 + Math.sin(a * 19) * (amp2 * 0.42);
          pos.setY(i, Math.max(4, h));
        } else {
          pos.setY(i, yOff);
        }
      }
      geo.computeVertexNormals();
      const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.98, metalness: 0, side: THREE.BackSide });
      this.scene.add(new THREE.Mesh(geo, mat));
    };
    buildRidgeRing(195, 22, 9, 5, 0x456343, -2); // Near lush green foothills (Siwalik/Ilam)
    buildRidgeRing(265, 42, 16, 8, 0x6f8fa2, -2); // Far misty Mahabharat ridge

    this.groundGroup = new THREE.Group();
    this.scene.add(this.groundGroup);
    this.vehicleHolder = new THREE.Group();
    this.scene.add(this.vehicleHolder);
  }

  setGraphicsProfile(profile) {
    if (this.isSoftwareGl) return;
    if (profile === 'low') {
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
    } else if (profile === 'medium') {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
      this.renderer.shadowMap.enabled = true;
    } else if (profile === 'ultra') {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.renderer.shadowMap.enabled = true;
    } else {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
      this.renderer.shadowMap.enabled = true;
    }
  }

  clearGround() {
    while (this.groundGroup.children.length) {
      const child = this.groundGroup.children.pop();
      child.traverse?.((node) => {
        if (node.geometry) node.geometry.dispose();
        if (node.material && !Array.isArray(node.material) && node.material !== this.bayHighlightMat) {
          node.material.dispose?.();
        }
      });
    }
    this.trafficLightLamps = null;
    this.bayHighlightMat = null;
  }

  clearVehicleHolder() {
    while (this.vehicleHolder.children.length) {
      const child = this.vehicleHolder.children.pop();
      child.traverse?.((node) => {
        if (node.geometry) node.geometry.dispose();
      });
    }
    this.vehicleRig = null;
  }

  buildParkingArena(arena) {
    this.clearGround();
    const asphaltMat = new THREE.MeshStandardMaterial({
      map: this.textures.asphalt.map,
      normalMap: this.textures.asphalt.normalMap,
      roughnessMap: this.textures.asphalt.roughnessMap,
      roughness: 0.92,
      metalness: 0.02,
    });
    const yellowMat = new THREE.MeshStandardMaterial({ map: this.textures.curb, roughness: 0.62 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.65, polygonOffset: true, polygonOffsetFactor: -1 });

    // Large paved yard
    const pad = new THREE.Mesh(new THREE.BoxGeometry(30, 0.04, 26), asphaltMat);
    pad.position.set(0, 0, 0);
    pad.receiveShadow = true;
    this.groundGroup.add(pad);

    // Outer perimeter yellow curbs
    for (const sx of [-1, 1]) {
      const c = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.22, 26), yellowMat);
      c.position.set(sx * 14.8, 0.11, 0);
      this.groundGroup.add(c);
    }
    for (const sz of [-1, 1]) {
      const c = new THREE.Mesh(new THREE.BoxGeometry(30, 0.22, 0.35), yellowMat);
      c.position.set(0, 0.11, sz * 12.8);
      this.groundGroup.add(c);
    }

    // Center dashed lane divider
    for (let x = -12; x <= 12; x += 3) {
      const dash = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.03, 0.14), whiteMat);
      dash.position.set(x, 0.02, 2.2);
      this.groundGroup.add(dash);
    }

    // Target Parking Bay
    const isEastWest = Math.abs(Math.sin(arena.bayHeading)) > 0.7;
    const bwX = isEastWest ? arena.bayLength : arena.bayWidth;
    const bwZ = isEastWest ? arena.bayWidth : arena.bayLength;
    this.bayHighlightMat = new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.28, depthWrite: false });
    const bayFill = new THREE.Mesh(new THREE.PlaneGeometry(bwX, bwZ), this.bayHighlightMat);
    bayFill.rotation.x = -Math.PI / 2;
    bayFill.position.set(arena.bayCenter.x, 0.032, arena.bayCenter.z);
    this.groundGroup.add(bayFill);

    // Bay yellow boundary strips
    const strips = [
      [bwX, 0.18, arena.bayCenter.x, arena.bayCenter.z - bwZ * 0.5],
      [bwX, 0.18, arena.bayCenter.x, arena.bayCenter.z + bwZ * 0.5],
      [0.18, bwZ, arena.bayCenter.x - bwX * 0.5, arena.bayCenter.z],
      [0.18, bwZ, arena.bayCenter.x + bwX * 0.5, arena.bayCenter.z],
    ];
    for (const [sx, sz, px, pz] of strips) {
      const s = new THREE.Mesh(new THREE.BoxGeometry(sx, 0.04, sz), yellowMat);
      s.position.set(px, 0.025, pz);
      this.groundGroup.add(s);
    }

    // Painted "P" ground label
    const pTex = makeTextPlate('P', { w: 256, h: 256, fg: '#f8fafc', font: 'bold 170px sans-serif' });
    const pPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(Math.min(bwX, bwZ) * 0.7, Math.min(bwX, bwZ) * 0.7),
      new THREE.MeshBasicMaterial({ map: pTex, transparent: true, depthWrite: false }),
    );
    pPlane.rotation.x = -Math.PI / 2;
    pPlane.position.set(arena.bayCenter.x, 0.04, arena.bayCenter.z);
    this.groundGroup.add(pPlane);

    // Parked obstacle vehicles & walls
    const coneGeo = new THREE.ConeGeometry(0.16, 0.5, 10);
    const coneMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.42 });
    const corners = [
      [arena.bayCenter.x - bwX * 0.5 - 0.18, arena.bayCenter.z - bwZ * 0.5 - 0.18],
      [arena.bayCenter.x + bwX * 0.5 + 0.18, arena.bayCenter.z - bwZ * 0.5 - 0.18],
      [arena.bayCenter.x - bwX * 0.5 - 0.18, arena.bayCenter.z + bwZ * 0.5 + 0.18],
      [arena.bayCenter.x + bwX * 0.5 + 0.18, arena.bayCenter.z + bwZ * 0.5 + 0.18],
    ];
    for (const [cx, cz] of corners) {
      const cone = new THREE.Mesh(coneGeo, coneMat);
      cone.position.set(cx, 0.25, cz);
      cone.castShadow = !this.isSoftwareGl;
      this.groundGroup.add(cone);
    }

    for (const obs of arena.obstacles) {
      const isRot = Math.abs(Math.sin(obs.heading || 0)) > 0.7;
      const ox = isRot ? obs.l : obs.w;
      const oz = isRot ? obs.w : obs.l;
      if (obs.isWall) {
        const wall = new THREE.Mesh(
          new THREE.BoxGeometry(ox, 0.55, oz),
          new THREE.MeshStandardMaterial({ color: obs.color || '#facc15', roughness: 0.6 }),
        );
        wall.position.set(obs.x, 0.275, obs.z);
        wall.castShadow = !this.isSoftwareGl;
        wall.receiveShadow = true;
        this.groundGroup.add(wall);
      } else {
        const carGroup = new THREE.Group();
        const body = new THREE.Mesh(
          new THREE.BoxGeometry(ox, 0.72, oz),
          new THREE.MeshStandardMaterial({ color: obs.color || '#475569', roughness: 0.4, metalness: 0.25 }),
        );
        body.position.y = 0.6;
        body.castShadow = !this.isSoftwareGl;
        carGroup.add(body);
        const roof = new THREE.Mesh(
          new THREE.BoxGeometry(isRot ? ox * 0.56 : ox * 0.88, 0.52, isRot ? oz * 0.88 : oz * 0.56),
          new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.3 }),
        );
        roof.position.y = 1.2;
        carGroup.add(roof);
        carGroup.position.set(obs.x, 0, obs.z);
        this.groundGroup.add(carGroup);
      }
    }
  }

  buildGround(layout) {
    this.clearGround();
    const cfg = layout.config || {};
    const W = cfg.groundWidth || 62;
    const L = cfg.groundLength || 28;
    const asphaltMat = new THREE.MeshStandardMaterial({
      map: this.textures.asphalt.map,
      normalMap: this.textures.asphalt.normalMap,
      roughnessMap: this.textures.asphalt.roughnessMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: 0.92,
      metalness: 0.03,
    });
    const concreteMat = new THREE.MeshStandardMaterial({
      map: this.textures.concrete.map,
      normalMap: this.textures.concrete.normalMap,
      roughnessMap: this.textures.concrete.roughnessMap,
      roughness: 0.88,
      metalness: 0.02,
    });
    const yellowCurbMat = new THREE.MeshStandardMaterial({ map: this.textures.curb, roughness: 0.64, metalness: 0.04 });
    const whiteLineMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.62, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    const curbH = 0.14;
    const curbW = cfg.curbWidth || 0.24;
    const conePositions = [];

    const addRoadStrip = (lenX, widthZ, cx, cz, curbTop = true, curbBottom = true) => {
      const road = new THREE.Mesh(new THREE.BoxGeometry(lenX, 0.04, widthZ), asphaltMat);
      road.position.set(cx, 0, cz);
      road.receiveShadow = true;
      this.groundGroup.add(road);
      if (curbTop) {
        const c = new THREE.Mesh(new THREE.BoxGeometry(lenX, curbH, curbW), yellowCurbMat);
        c.position.set(cx, curbH * 0.5, cz - widthZ * 0.5 - curbW * 0.5);
        c.castShadow = true;
        c.receiveShadow = true;
        this.groundGroup.add(c);
      }
      if (curbBottom) {
        const c = new THREE.Mesh(new THREE.BoxGeometry(lenX, curbH, curbW), yellowCurbMat);
        c.position.set(cx, curbH * 0.5, cz + widthZ * 0.5 + curbW * 0.5);
        c.castShadow = true;
        c.receiveShadow = true;
        this.groundGroup.add(c);
      }
    };

    const addGroundLabel = (text, x, z, y, w, h, opts = {}) => {
      const tex = makeTextPlate(text, { w: 512, h: 256, fg: opts.fg || '#facc15', font: opts.font || 'bold 165px sans-serif', rotateDeg: opts.rotateDeg || 0 });
      const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
      plane.rotation.x = -Math.PI / 2;
      if (opts.tiltZ) plane.rotation.z = opts.tiltZ;
      plane.position.set(x, y, z);
      this.groundGroup.add(plane);
    };

    if (cfg.circuitStyle === 'connected_loop') {
      const zBot = cfg.laneZBottom;
      const zTop = cfg.laneZTop;
      const uX = cfg.uTurnCenterX;
      const laneW = cfg.laneWidth || 2.0;
      const halfSpanZ = Math.abs(zBot - zTop) * 0.5;
      const uLaneW = cfg.uTurnLaneWidth || laneW;
      const uInnerR = Math.max(1.2, halfSpanZ - uLaneW * 0.5);
      const uOuterR = halfSpanZ + uLaneW * 0.5;

      const botLeft = uX;
      const botRight = cfg.entryX + 3.5;
      addRoadStrip(botRight - botLeft, laneW, (botLeft + botRight) * 0.5, zBot, true, true);

      const topLeft = uX;
      const topRight = cfg.exitX + 3.5;
      addRoadStrip(topRight - topLeft, cfg.hump ? cfg.hump.width : laneW, (topLeft + topRight) * 0.5, zTop, true, true);

      const uShape = new THREE.Shape();
      uShape.absarc(0, 0, uOuterR, Math.PI * 0.5, Math.PI * 1.5, false);
      uShape.lineTo(0, -uInnerR);
      uShape.absarc(0, 0, uInnerR, Math.PI * 1.5, Math.PI * 0.5, true);
      uShape.closePath();
      const uMesh = new THREE.Mesh(new THREE.ExtrudeGeometry(uShape, { depth: 0.04, bevelEnabled: false }), asphaltMat);
      uMesh.rotation.x = Math.PI / 2;
      uMesh.position.set(uX, 0.02, 0);
      uMesh.receiveShadow = true;
      this.groundGroup.add(uMesh);

      for (const rad of [uInnerR, uOuterR]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(rad, curbW * 0.55, 8, 40, Math.PI), yellowCurbMat);
        ring.rotation.x = Math.PI / 2;
        ring.rotation.z = Math.PI / 2;
        ring.position.set(uX, curbH * 0.5, 0);
        ring.castShadow = true;
        this.groundGroup.add(ring);
      }
      for (let i = 0; i <= 8; i++) {
        const ang = Math.PI * 0.5 + (i / 8) * Math.PI;
        conePositions.push([uX + Math.cos(ang) * (uOuterR + 0.12), Math.sin(ang) * (uOuterR + 0.12)]);
        if (i % 2 === 0) conePositions.push([uX + Math.cos(ang) * Math.max(0.8, uInnerR - 0.12), Math.sin(ang) * Math.max(0.8, uInnerR - 0.12)]);
      }

      if (cfg.figure8) {
        const f = cfg.figure8;
        for (const side of [-1, 1]) {
          const cx = f.cx + side * f.centerOffset;
          const ringMesh = new THREE.Mesh(new THREE.RingGeometry(f.innerRadius, f.outerRadius, 56), asphaltMat);
          ringMesh.rotation.x = -Math.PI / 2;
          ringMesh.position.set(cx, 0.025, f.cz);
          ringMesh.receiveShadow = true;
          this.groundGroup.add(ringMesh);

          const outerCurb = new THREE.Mesh(new THREE.TorusGeometry(f.outerRadius + curbW * 0.3, curbW * 0.55, 8, 56), yellowCurbMat);
          outerCurb.rotation.x = Math.PI / 2;
          outerCurb.position.set(cx, curbH * 0.5, f.cz);
          outerCurb.castShadow = true;
          this.groundGroup.add(outerCurb);

          const innerCurb = new THREE.Mesh(new THREE.TorusGeometry(f.innerRadius, curbW * 0.55, 8, 48), yellowCurbMat);
          innerCurb.rotation.x = Math.PI / 2;
          innerCurb.position.set(cx, curbH * 0.5, f.cz);
          innerCurb.castShadow = true;
          this.groundGroup.add(innerCurb);

          const island = new THREE.Mesh(new THREE.CircleGeometry(f.innerRadius - 0.05, 40), new THREE.MeshStandardMaterial({ color: 0x35962c, roughness: 0.94 }));
          island.rotation.x = -Math.PI / 2;
          island.position.set(cx, 0.03, f.cz);
          this.groundGroup.add(island);

          for (let i = 0; i < 10; i++) {
            const ang = (i / 10) * Math.PI * 2;
            const ox = cx + Math.cos(ang) * (f.outerRadius + curbW * 0.35);
            const oz = f.cz + Math.sin(ang) * (f.outerRadius + curbW * 0.35);
            const otherCx = f.cx - side * f.centerOffset;
            if (Math.hypot(ox - otherCx, oz - f.cz) > f.outerRadius + 0.1) conePositions.push([ox, oz]);
          }
          for (let i = 0; i < 6; i++) {
            const ang = (i / 6) * Math.PI * 2;
            conePositions.push([cx + Math.cos(ang) * (f.innerRadius - 0.05), f.cz + Math.sin(ang) * (f.innerRadius - 0.05)]);
          }
        }
      }

      if (cfg.plank) {
        const pl = cfg.plank;
        const pH = pl.height || 0.05;
        const rLen = pl.rampLen || 0.10;
        const plankMat = new THREE.MeshStandardMaterial({
          map: this.textures.wood.map,
          normalMap: this.textures.wood.normalMap,
          color: 0xd9a84e,
          roughness: 0.72,
          metalness: 0.04,
        });
        // Extruded longitudinal profile with real 0.10m sloped entry/exit ramps (Annex-2 PDF Figure 2)
        const pShape = new THREE.Shape();
        const halfL = pl.length * 0.5;
        pShape.moveTo(-(halfL + rLen), 0);
        pShape.lineTo(-halfL, pH + 0.015);
        pShape.lineTo(halfL, pH + 0.015);
        pShape.lineTo(halfL + rLen, 0);
        pShape.closePath();
        const plankMesh = new THREE.Mesh(
          new THREE.ExtrudeGeometry(pShape, { depth: pl.width, bevelEnabled: false }),
          plankMat,
        );
        plankMesh.position.set(pl.x, 0.015, pl.z - pl.width * 0.5);
        plankMesh.castShadow = true;
        plankMesh.receiveShadow = true;
        this.groundGroup.add(plankMesh);
        for (const ox of [-pl.length * 0.5, 0, pl.length * 0.5]) {
          conePositions.push([pl.x + ox, pl.z - laneW * 0.5 - 0.15]);
          conePositions.push([pl.x + ox, pl.z + laneW * 0.5 + 0.15]);
        }
      }

      if (cfg.garage) {
        const g = cfg.garage;
        const bayW = g.opening;
        const bayD = g.depth;
        const filR = Math.min(g.turningRadius || 1.5, 2.2);
        const mainEdgeZ = g.z + g.mainWidth * 0.5;
        const bayZCenter = mainEdgeZ + bayD * 0.5;

        // Real R=1.5m curved corner fillet asphalt apron (Annex-3 PDF Figure 11)
        const apronShape = new THREE.Shape();
        const hw = bayW * 0.5;
        apronShape.moveTo(-(hw + filR), 0);
        apronShape.absarc(-(hw + filR), filR, filR, -Math.PI * 0.5, 0, false);
        apronShape.lineTo(-hw, bayD);
        apronShape.lineTo(hw, bayD);
        apronShape.lineTo(hw, filR);
        apronShape.absarc(hw + filR, filR, filR, Math.PI, Math.PI * 1.5, false);
        apronShape.closePath();
        const bayMesh = new THREE.Mesh(new THREE.ExtrudeGeometry(apronShape, { depth: 0.04, bevelEnabled: false }), asphaltMat);
        bayMesh.rotation.x = Math.PI / 2;
        bayMesh.position.set(g.x, 0.02, mainEdgeZ);
        bayMesh.receiveShadow = true;
        this.groundGroup.add(bayMesh);

        // Curved R=1.5m corner yellow curbs
        for (const sx of [-1, 1]) {
          const arcCurb = new THREE.Mesh(new THREE.TorusGeometry(filR + curbW * 0.5, curbW * 0.5, 8, 16, Math.PI * 0.5), yellowCurbMat);
          arcCurb.rotation.x = Math.PI / 2;
          arcCurb.rotation.z = sx < 0 ? Math.PI * 1.5 : Math.PI;
          arcCurb.position.set(g.x + sx * (hw + filR), curbH * 0.5, mainEdgeZ + filR);
          arcCurb.castShadow = true;
          this.groundGroup.add(arcCurb);

          const wall = new THREE.Mesh(new THREE.BoxGeometry(curbW, curbH * 1.4, Math.max(1, bayD - filR)), yellowCurbMat);
          wall.position.set(g.x + sx * (hw + curbW * 0.5), curbH * 0.7, mainEdgeZ + filR + (bayD - filR) * 0.5);
          wall.castShadow = true;
          this.groundGroup.add(wall);
          conePositions.push([g.x + sx * (hw + 0.22), mainEdgeZ + filR * 0.4]);
          conePositions.push([g.x + sx * (hw + 0.22), bayZCenter]);
          conePositions.push([g.x + sx * (hw + 0.22), mainEdgeZ + bayD - 0.1]);
        }
        const back = new THREE.Mesh(new THREE.BoxGeometry(bayW + curbW * 2, curbH * 2.1, curbW), yellowCurbMat);
        back.position.set(g.x, curbH * 1.05, mainEdgeZ + bayD + curbW * 0.5);
        back.castShadow = true;
        this.groundGroup.add(back);
        addGroundLabel('T-BAY', g.x, bayZCenter, 0.036, Math.min(2.6, bayW * 0.85), 1.3, { fg: '#f8fafc', font: 'bold 120px sans-serif' });
      }

      if (cfg.zebra) {
        const zb = cfg.zebra;
        const stripes = zb.stripes || 5;
        const stripeW = (zb.width * 0.85) / (stripes * 2 - 1);
        for (let i = 0; i < stripes; i++) {
          const sz = zb.z - (zb.width * 0.425) + i * stripeW * 2 + stripeW * 0.5;
          const bar = new THREE.Mesh(new THREE.BoxGeometry(zb.length, 0.025, stripeW), whiteLineMat);
          bar.position.set(zb.x, 0.022, sz);
          bar.receiveShadow = true;
          this.groundGroup.add(bar);
        }
        const lx = zb.lightX !== undefined ? zb.lightX : zb.x + zb.length * 0.65;
        const lz = zb.z - zb.width * 0.5 - 0.85;
        const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.65, roughness: 0.35 });
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 3.6, 10), poleMat);
        pole.position.set(lx, 1.8, lz);
        pole.castShadow = true;
        this.groundGroup.add(pole);

        const box = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.15, 0.42), new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.4 }));
        box.position.set(lx, 3.4, lz);
        box.castShadow = true;
        this.groundGroup.add(box);

        const lampRed = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 12), new THREE.MeshStandardMaterial({ color: 0x7f1d1d, emissive: 0xef4444, emissiveIntensity: 0.1 }));
        const lampYel = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 12), new THREE.MeshStandardMaterial({ color: 0x78350f, emissive: 0xfacc15, emissiveIntensity: 0.1 }));
        const lampGrn = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 12), new THREE.MeshStandardMaterial({ color: 0x14532d, emissive: 0x22c55e, emissiveIntensity: 1.8 }));
        lampRed.position.set(lx - 0.18, 3.74, lz);
        lampYel.position.set(lx - 0.18, 3.40, lz);
        lampGrn.position.set(lx - 0.18, 3.06, lz);
        this.groundGroup.add(lampRed, lampYel, lampGrn);
        this.trafficLightLamps = { red: lampRed, yellow: lampYel, green: lampGrn };
      }

      if (cfg.bumpy) {
        const bp = cfg.bumpy;
        const pH = bp.platformHeight || 0.10;
        const rLen = bp.rampLen || 0.15;
        const bShape = new THREE.Shape();
        const halfL = bp.length * 0.5;
        bShape.moveTo(-(halfL + rLen), 0);
        bShape.lineTo(-halfL, pH);
        bShape.lineTo(halfL, pH);
        bShape.lineTo(halfL + rLen, 0);
        bShape.closePath();
        const plat = new THREE.Mesh(new THREE.ExtrudeGeometry(bShape, { depth: bp.width, bevelEnabled: false }), concreteMat);
        plat.position.set(bp.x, 0, bp.z - bp.width * 0.5);
        plat.receiveShadow = true;
        plat.castShadow = true;
        this.groundGroup.add(plat);

        const count = bp.bumpCount || 6;
        const spacing = bp.spacing || 1.0;
        const bumpMat = new THREE.MeshStandardMaterial({ map: this.textures.stripedBump, roughness: 0.68 });
        const bw = bp.bumpWidth || 0.30;
        const bh = bp.height || 0.05;
        for (let i = 0; i < count; i++) {
          const bx = bp.x - ((count - 1) * 0.5) * spacing + i * spacing;
          const bar = new THREE.Mesh(new THREE.CylinderGeometry(bh, bh, bp.width, 12, 1, false, 0, Math.PI), bumpMat);
          bar.rotation.x = Math.PI / 2;
          bar.scale.set(bw / (bh * 2), 1, 1);
          bar.position.set(bx, pH, bp.z);
          bar.castShadow = true;
          this.groundGroup.add(bar);
        }
      }

      if (cfg.hump) {
        const hm = cfg.hump;
        const count = hm.bumpCount || 5;
        const spacing = hm.spacing || 4.0;
        const bumpMat = new THREE.MeshStandardMaterial({ map: this.textures.stripedBump, roughness: 0.65 });
        for (let i = 0; i < count; i++) {
          const bx = hm.x - ((count - 1) * 0.5) * spacing + i * spacing;
          const bh = hm.bumpHeight || 0.10;
          const bw = hm.bumpWidth || 1.0;
          const bar = new THREE.Mesh(new THREE.CylinderGeometry(bh, bh, hm.width, 16, 1, false, 0, Math.PI), bumpMat);
          bar.rotation.x = Math.PI / 2;
          bar.position.set(bx, 0.015, hm.z);
          bar.scale.set(bw / (bh * 2), 1, 1);
          bar.castShadow = true;
          this.groundGroup.add(bar);
        }
      }

      if (cfg.ramp) {
        const r = cfg.ramp;
        const total = r.approach + r.flat + r.exit;
        const shape = new THREE.Shape();
        shape.moveTo(0, 0);
        shape.lineTo(r.approach, r.height);
        shape.lineTo(r.approach + r.flat, r.height);
        shape.lineTo(total, 0);
        shape.closePath();

        const rampMesh = new THREE.Mesh(
          new THREE.ExtrudeGeometry(shape, { depth: r.width, bevelEnabled: false }),
          concreteMat,
        );
        rampMesh.position.set(r.x - total * 0.5, 0, r.z - r.width * 0.5);
        rampMesh.castShadow = true;
        rampMesh.receiveShadow = true;
        this.groundGroup.add(rampMesh);

        const railMat = new THREE.MeshStandardMaterial({ color: 0xeab308, metalness: 0.45, roughness: 0.35 });
        const railH = r.railingH || 0.70;
        const startX = r.x - total * 0.5;
        const sampleY = (lx) => {
          if (lx < r.approach) return (lx / r.approach) * r.height;
          if (lx <= r.approach + r.flat) return r.height;
          return (1 - (lx - r.approach - r.flat) / r.exit) * r.height;
        };
        for (const sz of [-1, 1]) {
          const rz = r.z + sz * (r.width * 0.5 - 0.08);
          for (let px = 0; px <= total; px += total / 6) {
            const py = sampleY(px);
            const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, railH, 8), railMat);
            post.position.set(startX + px, py + railH * 0.5, rz);
            post.castShadow = true;
            this.groundGroup.add(post);
          }
          const segPts = [
            [0, railH],
            [r.approach, r.height + railH],
            [r.approach + r.flat, r.height + railH],
            [total, railH],
          ];
          for (let i = 0; i < segPts.length - 1; i++) {
            const [x1, y1] = segPts[i];
            const [x2, y2] = segPts[i + 1];
            const len = Math.hypot(x2 - x1, y2 - y1);
            const bar = new THREE.Mesh(new THREE.BoxGeometry(len, 0.07, 0.08), railMat);
            bar.position.set(startX + (x1 + x2) * 0.5, (y1 + y2) * 0.5, rz);
            bar.rotation.z = Math.atan2(y2 - y1, x2 - x1);
            this.groundGroup.add(bar);
          }
        }

        const upStopTex = makeTextPlate('STOP', { w: 512, h: 256, fg: '#facc15', font: 'bold 170px sans-serif', rotateDeg: -90 });
        const upStop = new THREE.Mesh(new THREE.PlaneGeometry(2.0, r.width * 0.72), new THREE.MeshBasicMaterial({ map: upStopTex, transparent: true, depthWrite: false }));
        const upMidX = r.approach * 0.55;
        upStop.rotation.x = -Math.PI / 2;
        upStop.rotation.y = -Math.atan2(r.height, r.approach);
        upStop.position.set(startX + upMidX, sampleY(upMidX) + 0.03, r.z);
        this.groundGroup.add(upStop);

        const dnStop = upStop.clone();
        const dnMidX = r.approach + r.flat + r.exit * 0.45;
        dnStop.rotation.y = Math.atan2(r.height, r.exit);
        dnStop.position.set(startX + dnMidX, sampleY(dnMidX) + 0.03, r.z);
        this.groundGroup.add(dnStop);
      }

      if (cfg.booth) {
        // Realistic Nepali brick-and-corrugated-tin observation canopy shed
        const b = cfg.booth;
        const shed = new THREE.Group();
        const brickMat = new THREE.MeshStandardMaterial({ color: 0x8f4e37, roughness: 0.88 });
        const plasterMat = new THREE.MeshStandardMaterial({ color: 0xd9d4c7, roughness: 0.84 });
        const tinMat = new THREE.MeshStandardMaterial({ color: 0x4b5563, metalness: 0.65, roughness: 0.42 });
        const postMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6, roughness: 0.4 });

        const slab = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.18, 3.2), concreteMat);
        slab.position.y = 0.09;
        slab.receiveShadow = true;
        shed.add(slab);

        const rearWall = new THREE.Mesh(new THREE.BoxGeometry(5.0, 1.35, 0.22), brickMat);
        rearWall.position.set(0, 0.85, -1.35);
        rearWall.castShadow = true;
        shed.add(rearWall);
        const upperWall = new THREE.Mesh(new THREE.BoxGeometry(5.0, 1.05, 0.18), plasterMat);
        upperWall.position.set(0, 2.05, -1.35);
        shed.add(upperWall);

        for (const px of [-2.4, 0, 2.4]) {
          for (const pz of [-1.35, 1.35]) {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.11, 2.65, 0.11), postMat);
            post.position.set(px, 1.45, pz);
            post.castShadow = true;
            shed.add(post);
          }
        }
        const roof = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.10, 3.9), tinMat);
        roof.position.set(0, 2.86, 0.05);
        roof.rotation.x = 0.12;
        roof.castShadow = true;
        shed.add(roof);

        shed.position.set(b.x, 0, b.z);
        this.groundGroup.add(shed);
      }

      addGroundLabel('IN', cfg.entryX + 1.0, zBot, 0.032, 2.4, 1.6, { fg: '#f8fafc', font: 'bold 170px sans-serif', rotateDeg: 90 });
      addGroundLabel('OUT', cfg.exitX + 1.0, zTop, 0.032, 2.6, 1.6, { fg: '#4ade80', font: 'bold 155px sans-serif', rotateDeg: -90 });

      const archMat = new THREE.MeshStandardMaterial({ color: 0x003893, roughness: 0.4 });
      const archH = Math.max(3.6, (cfg.ramp?.width || 3.0) * 0.9);
      const halfGate = (cfg.hump ? cfg.hump.width : laneW) * 0.5 + 0.35;
      for (const sz of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, archH, 0.24), archMat);
        post.position.set(cfg.exitX, archH * 0.5, zTop + sz * halfGate);
        post.castShadow = true;
        this.groundGroup.add(post);
      }
      const bannerTex = makeTextPlate('FINISH', { w: 512, h: 128, bg: '#0b1d3a', fg: '#facc15', font: 'bold 90px sans-serif' });
      const banner = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.85, halfGate * 2 + 0.25), new THREE.MeshStandardMaterial({ map: bannerTex, roughness: 0.5 }));
      banner.position.set(cfg.exitX, archH, zTop);
      this.groundGroup.add(banner);
    }

    if (conePositions.length) {
      const coneGeo = new THREE.ConeGeometry(0.16, 0.48, 10);
      const coneMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.42 });
      const inst = new THREE.InstancedMesh(coneGeo, coneMat, conePositions.length);
      const dummy = new THREE.Object3D();
      conePositions.forEach(([cx, cz], i) => {
        dummy.position.set(cx, 0.24, cz);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      });
      inst.castShadow = !this.isSoftwareGl;
      inst.computeBoundingSphere();
      this.groundGroup.add(inst);
    }

    // Realistic perimeter compound concrete base wall + metal fence posts
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.88 });
    const postMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.6, roughness: 0.42 });
    const perimX = W * 0.5 + 4.5;
    const perimZ = L * 0.5 + 5.0;
    for (const sz of [-1, 1]) {
      const wBase = new THREE.Mesh(new THREE.BoxGeometry(perimX * 2, 0.85, 0.25), wallMat);
      wBase.position.set(0, 0.42, sz * perimZ);
      wBase.castShadow = !this.isSoftwareGl;
      wBase.receiveShadow = true;
      this.groundGroup.add(wBase);
    }
    for (const sx of [-1, 1]) {
      const wBase = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.85, perimZ * 2), wallMat);
      wBase.position.set(sx * perimX, 0.42, 0);
      wBase.castShadow = !this.isSoftwareGl;
      wBase.receiveShadow = true;
      this.groundGroup.add(wBase);
    }
    // Drainage curb posts around compound
    const pGeo = new THREE.BoxGeometry(0.14, 1.5, 0.14);
    for (let x = -perimX; x <= perimX; x += 6) {
      for (const sz of [-1, 1]) {
        const fp = new THREE.Mesh(pGeo, postMat);
        fp.position.set(x, 1.15, sz * perimZ);
        this.groundGroup.add(fp);
      }
    }

    // Layered subtropical trees (sal/neem style multi-tier canopies with organic tint variation)
    const treeCount = 28;
    const trunkGeo = new THREE.CylinderGeometry(0.18, 0.30, 2.8, 7);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4430, roughness: 0.94 });
    const crownGeo = new THREE.IcosahedronGeometry(2.15, 1);
    const crownMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88 });
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
    const crowns = new THREE.InstancedMesh(crownGeo, crownMat, treeCount * 2);
    const dummy = new THREE.Object3D();
    const tint = new THREE.Color();
    for (let i = 0; i < treeCount; i++) {
      const side = i % 4;
      const t = ((Math.floor(i / 4) + 0.5) / (treeCount / 4) - 0.5);
      let tx = 0; let tz = 0;
      if (side === 0) { tx = t * (W + 28); tz = -(L * 0.5 + 11 + (i % 3) * 4.5); }
      else if (side === 1) { tx = t * (W + 28); tz = L * 0.5 + 11 + (i % 3) * 4.5; }
      else if (side === 2) { tx = -(W * 0.5 + 12 + (i % 3) * 4.5); tz = t * (L + 20); }
      else { tx = W * 0.5 + 12 + (i % 3) * 4.5; tz = t * (L + 20); }
      const sc = 0.85 + ((i * 37) % 10) * 0.055;
      dummy.position.set(tx, 1.4 * sc, tz);
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);

      // Lower wide canopy
      dummy.position.set(tx, 3.6 * sc, tz);
      dummy.scale.set(sc * 1.25, sc * 0.92, sc * 1.22);
      dummy.updateMatrix();
      crowns.setMatrixAt(i * 2, dummy.matrix);
      tint.setHSL(0.27 + (i % 5) * 0.014, 0.36, 0.25 + (i % 3) * 0.045);
      crowns.setColorAt(i * 2, tint);

      // Upper offset foliage lobe
      dummy.position.set(tx + (i % 2 === 0 ? 0.65 : -0.65) * sc, 4.9 * sc, tz + 0.35 * sc);
      dummy.scale.set(sc * 0.86, sc * 0.82, sc * 0.88);
      dummy.updateMatrix();
      crowns.setMatrixAt(i * 2 + 1, dummy.matrix);
      tint.setHSL(0.28 + (i % 4) * 0.014, 0.38, 0.30 + (i % 3) * 0.045);
      crowns.setColorAt(i * 2 + 1, tint);
    }
    trunks.computeBoundingSphere();
    crowns.computeBoundingSphere();
    crowns.castShadow = !this.isSoftwareGl;
    this.groundGroup.add(trunks, crowns);
  }

  updateTrafficLightVisual(color) {
    if (!this.trafficLightLamps) return;
    this.trafficLightLamps.red.material.emissiveIntensity = color === 'red' ? 2.4 : 0.08;
    this.trafficLightLamps.yellow.material.emissiveIntensity = color === 'yellow' ? 2.4 : 0.08;
    this.trafficLightLamps.green.material.emissiveIntensity = color === 'green' ? 2.2 : 0.08;
  }

  showVehiclePreview(vehicleSpec, layout) {
    if (!vehicleSpec || !layout) return;
    this.spec = vehicleSpec;
    this.layout = layout;
    this.parkingArena = null;
    this.previewMode = true;
    this.running = true;
    this.paused = true;

    if (!this.groundGroup.children.length || this._previewLayoutCode !== layout.code) {
      this._previewLayoutCode = layout.code;
      this.buildGround(layout);
    }

    this.clearVehicleHolder();
    this.vehicleRig = buildVehicleModel(vehicleSpec);
    this.vehicleHolder.add(this.vehicleRig.group);

    this.state = createInitialState(layout, null, 'auto');
    // Place nicely near the entry straight so ground & foothills frame the vehicle
    const sp = layout.config?.spawn || { x: 20, z: 3.8, heading: Math.PI / 2 };
    this.state.x = sp.x;
    this.state.z = sp.z;
    this.state.heading = sp.heading !== undefined ? sp.heading : Math.PI / 2;
    this.syncVehicleTransform();

    this.clock.getDelta();
    this.cancelLoop();
    this.tick();
  }

  startSession({ vehicleSpec, layout, level = null, scoring, mode = 'guided', difficulty = 'standard', transmission = 'auto', controlMode = 'touch', steeringSensitivity = 1.0 }) {
    this.previewMode = false;
    this._previewLayoutCode = layout?.code || '';
    this.spec = vehicleSpec;
    this.layout = layout;
    this.level = level;
    this.parkingArena = getParkingArena(level);
    if (scoring) this.scoring = scoring;
    this.mode = mode;
    this.difficulty = difficulty;
    this.transmission = vehicleSpec.code === 'scooter' ? 'auto' : transmission;
    this.controlMode = controlMode;
    this.steeringSensitivity = steeringSensitivity;
    this.score = this.scoring.starting_score || 100;
    this.mistakes = [];
    this.elapsedSec = 0;
    this.paused = false;
    this._finishFired = false;
    this.lastEventCooldown = {};
    this.indicatorLeft = false;
    this.indicatorRight = false;

    if (this.parkingArena) this.buildParkingArena(this.parkingArena);
    else this.buildGround(layout);

    this.clearVehicleHolder();
    this.vehicleRig = buildVehicleModel(vehicleSpec);
    this.vehicleHolder.add(this.vehicleRig.group);

    this.state = createInitialState(layout, level, this.transmission);
    this.syncVehicleTransform();
    this.snapCamera();

    this.running = true;
    this.clock.getDelta();
    this.cancelLoop();
    this.tick();
  }

  resetVehicle() {
    if (!this.layout) return;
    this.state = createInitialState(this.layout, this.level, this.transmission);
    this.score = this.scoring.starting_score || 100;
    this.mistakes = [];
    this.elapsedSec = 0;
    this.paused = false;
    this._finishFired = false;
    this.syncVehicleTransform();
    this.snapCamera();
  }

  shiftGear(delta) {
    if (!this.state) return;
    if (this.state.transmission === 'manual') {
      const order = ['R', 'N', '1', '2', '3', '4', '5'];
      const cur = order.indexOf(this.state.gear);
      const next = Math.max(0, Math.min(order.length - 1, cur + delta));
      this.state.gear = order[next];
      this.cb.onNotice?.(`Gear: ${this.state.gear}`, true);
    } else {
      const order = ['P', 'R', 'N', 'D'];
      const cur = order.indexOf(this.state.gear);
      const next = Math.max(0, Math.min(order.length - 1, cur + delta));
      this.state.gear = order[next];
      this.cb.onNotice?.(`Drive: ${this.state.gear}`, true);
    }
  }

  setTransmission(mode) {
    this.transmission = mode === 'manual' ? 'manual' : 'auto';
    if (this.state) {
      this.state.transmission = this.transmission;
      this.state.gear = this.transmission === 'manual' ? '1' : 'D';
      this.state.engineStalled = false;
    }
    this.cb.onNotice?.(this.transmission === 'manual' ? 'Manual Transmission (Z/X shift, Shift clutch)' : 'Automatic Transmission (P/R/N/D)', true);
  }

  restartEngine() {
    if (!this.state) return;
    this.state.engineStalled = false;
    this.state.gear = this.state.transmission === 'manual' ? '1' : 'D';
    this.state.rpm = 950;
    this.audio.chime('ok');
    this.cb.onNotice?.('Engine started — ready to drive!', true);
  }

  toggleLeftIndicator() {
    this.indicatorLeft = !this.indicatorLeft;
    if (this.indicatorLeft) this.indicatorRight = false;
    return this.indicatorLeft;
  }

  toggleRightIndicator() {
    this.indicatorRight = !this.indicatorRight;
    if (this.indicatorRight) this.indicatorLeft = false;
    return this.indicatorRight;
  }

  toggleHeadlights() {
    this.headlights = !this.headlights;
    return this.headlights;
  }

  toggleMirror() {
    this.showMirror = !this.showMirror;
    return this.showMirror;
  }

  setWheelSteer(val) {
    this.wheelSteer = Math.max(-1, Math.min(1, val));
  }

  setTiltSteer(val) {
    this.tiltSteer = Math.max(-1, Math.min(1, val));
  }

  setControlMode(mode) {
    this.controlMode = mode;
  }

  setSteeringSensitivity(val) {
    this.steeringSensitivity = Math.max(0.5, Math.min(1.8, Number(val) || 1.0));
  }

  cycleCamera() {
    const order = ['third', 'hood', 'cockpit', 'rear', 'top'];
    const idx = (order.indexOf(this.cameraMode) + 1) % order.length;
    this.cameraMode = order[idx];
    return this.cameraMode;
  }

  setPaused(val) {
    this.paused = Boolean(val);
    if (!this.paused) this.clock.getDelta();
  }

  setTouchInput(partial) {
    Object.assign(this.touchInput, partial);
  }

  honk() {
    this.audio.horn();
  }

  getGuidedHint() {
    if (!this.state) return '';
    if (this.parkingArena) {
      if (this.state.parkCompleted) return 'Parked perfectly! Saving result...';
      if (this.state.parkInside && !this.state.parkAligned) return 'Inside bay — straighten your steering wheel to align with the yellow lines.';
      if (this.state.parkInside && this.state.parkAligned && Math.abs(this.state.speed) >= 0.25) return 'Hold Brake to stop completely inside the bay for 2 seconds!';
      if (this.state.parkInside) return `Hold steady... ${(this.state.parkHoldTimer / this.parkingArena.holdSec * 100).toFixed(0)}%`;
      return `Guide into the yellow ${this.parkingArena.parkType.toUpperCase()} bay using mirror (V) without hitting parked obstacles.`;
    }
    const z = this.state.visitedZones;
    if (!z.fig8) return 'Step 1: Enter the Figure-8 track and steer smoothly inside the yellow curbs.';
    if (!z.mid) return this.layout?.config?.plank ? 'Step 2: Balance carefully across the 10m narrow yellow plank.' : 'Step 2: Stop smoothly inside the Garage T-Bay.';
    if (!z.uturn) return 'Step 3: Follow the lane left around the U-turn semicircle.';
    if (!z.zebra) return 'Step 4: Watch the traffic light! Stop before Zebra if RED, proceed on GREEN.';
    if (!z.bumps) return 'Step 5: Cross the speed breakers gently at low speed.';
    if (!z.ramp) return 'Step 6: Climb the Ramp, stop at the STOP mark, avoid rollback, then exit.';
    return 'Final: Pass beneath the FINISH arch to complete your trial run!';
  }

  syncVehicleTransform() {
    const g = this.vehicleRig?.group;
    if (!g) return;
    g.position.set(this.state.x, this.state.y, this.state.z);
    g.rotation.order = 'YXZ';
    g.rotation.y = this.state.heading;
    g.rotation.x = this.state.pitch;

    // Suspension heave, braking dive/squat, cornering roll (2-wheelers lean into turns!)
    if (this.vehicleRig.suspBody) {
      this.vehicleRig.suspBody.position.y = this.state.suspY || 0;
      this.vehicleRig.suspBody.rotation.x = this.state.suspPitch || 0;
      this.vehicleRig.suspBody.rotation.z = this.state.suspRoll || 0;
    }
    // Live steering wheel / handlebar rotation
    if (this.vehicleRig.steeringWheel) {
      const isTwo = this.spec?.code === 'scooter' || this.spec?.code === 'motorcycle';
      if (isTwo) this.vehicleRig.steeringWheel.rotation.y = this.state.steerAngle;
      else this.vehicleRig.steeringWheel.rotation.z = this.state.steerAngle * 2.8;
    }

    for (const fp of this.vehicleRig.frontPivots) fp.rotation.y = this.state.steerAngle;
    for (const sp of this.vehicleRig.spinMeshes) sp.rotation.x = -this.state.wheelSpin;

    const braking = this.input.brake > 0 || this.input.handbrake;
    for (const bl of this.vehicleRig.brakeLights) {
      bl.material.emissiveIntensity = braking ? 2.4 : 0.22;
    }

    for (const hl of this.vehicleRig.headLamps || []) {
      hl.material.emissiveIntensity = this.headlights ? 2.8 : 0.45;
    }
    for (const bm of this.vehicleRig.headBeams || []) {
      bm.material.opacity = this.headlights ? 0.16 : 0.0;
    }

    const blinkOn = Math.floor(performance.now() / 320) % 2 === 0;
    for (const li of this.vehicleRig.leftIndicators || []) {
      li.material.emissiveIntensity = this.indicatorLeft && blinkOn ? 2.6 : 0.08;
    }
    for (const ri of this.vehicleRig.rightIndicators || []) {
      ri.material.emissiveIntensity = this.indicatorRight && blinkOn ? 2.6 : 0.08;
    }

    // Highlight parking bay color feedback
    if (this.bayHighlightMat && this.state) {
      if (this.state.parkInside && this.state.parkAligned) {
        this.bayHighlightMat.color.setHex(0x22c55e);
        this.bayHighlightMat.opacity = 0.42;
      } else if (this.state.parkInside) {
        this.bayHighlightMat.color.setHex(0x38bdf8);
        this.bayHighlightMat.opacity = 0.34;
      } else {
        this.bayHighlightMat.color.setHex(0xfacc15);
        this.bayHighlightMat.opacity = 0.26;
      }
    }
  }

  snapCamera() {
    if (this.cameraMode === 'top') {
      const h = this.parkingArena ? 24 : Math.max(22, (this.layout?.config?.groundLength || 32) * 0.52);
      this.camPos.set(this.state.x, this.state.y + h, this.state.z + 1.2);
      this.camLook.set(this.state.x, this.state.y, this.state.z);
    } else {
      const cfg = this.spec?.camThird || { dist: 8, height: 3.6, lookY: 1.0 };
      const d = cfg.dist * this.camDistScale;
      const backX = Math.sin(this.state.heading);
      const backZ = Math.cos(this.state.heading);
      this.camPos.set(this.state.x + backX * d, this.state.y + cfg.height, this.state.z + backZ * d);
      this.camLook.set(this.state.x, this.state.y + cfg.lookY, this.state.z);
    }
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
  }

  updateCamera(dt) {
    const s = this.state;
    const backX = Math.sin(s.heading);
    const backZ = Math.cos(s.heading);
    const rightX = Math.cos(s.heading);
    const rightZ = -Math.sin(s.heading);

    if (this.cameraMode === 'third') {
      const c = this.spec.camThird || { dist: 8, height: 3.6, lookY: 1.0 };
      const d = c.dist * this.camDistScale;
      _vec3.set(s.x + backX * d, s.y + c.height, s.z + backZ * d);
      _targetVec.set(s.x - backX * 2.0, s.y + c.lookY, s.z - backZ * 2.0);
      this.camPos.x = THREE.MathUtils.damp(this.camPos.x, _vec3.x, 7, dt);
      this.camPos.y = THREE.MathUtils.damp(this.camPos.y, _vec3.y, 7, dt);
      this.camPos.z = THREE.MathUtils.damp(this.camPos.z, _vec3.z, 7, dt);
      this.camLook.x = THREE.MathUtils.damp(this.camLook.x, _targetVec.x, 10, dt);
      this.camLook.y = THREE.MathUtils.damp(this.camLook.y, _targetVec.y, 10, dt);
      this.camLook.z = THREE.MathUtils.damp(this.camLook.z, _targetVec.z, 10, dt);
    } else if (this.cameraMode === 'top') {
      const h = this.parkingArena ? 22 : Math.max(20, (this.layout?.config?.groundLength || 32) * 0.45);
      _vec3.set(s.x, s.y + h, s.z + 1.0);
      _targetVec.set(s.x, s.y, s.z);
      this.camPos.x = THREE.MathUtils.damp(this.camPos.x, _vec3.x, 8, dt);
      this.camPos.y = THREE.MathUtils.damp(this.camPos.y, _vec3.y, 8, dt);
      this.camPos.z = THREE.MathUtils.damp(this.camPos.z, _vec3.z, 8, dt);
      this.camLook.copy(_targetVec);
    } else if (this.cameraMode === 'hood') {
      const h = this.spec.camHood || { z: -1.4, y: 1.2 };
      this.camPos.set(s.x - backX * Math.abs(h.z), s.y + h.y + (s.suspY || 0), s.z - backZ * Math.abs(h.z));
      this.camLook.set(s.x - backX * 14, s.y + h.y - 0.15, s.z - backZ * 14);
    } else if (this.cameraMode === 'rear') {
      const d = (this.spec.camThird?.dist || 7.2) * 0.85;
      this.camPos.set(s.x - backX * d, s.y + (this.spec.height_m || 1.5) * 1.15, s.z - backZ * d);
      this.camLook.set(s.x + backX * 12, s.y + (this.spec.height_m || 1.5) * 0.55, s.z + backZ * 12);
    } else {
      const k = this.spec.camCockpit || { x: 0.34, z: -0.2, y: 1.15 };
      this.camPos.set(s.x + rightX * k.x + backX * (-k.z), s.y + k.y + (s.suspY || 0), s.z + rightZ * k.x + backZ * (-k.z));
      this.camLook.set(s.x + rightX * k.x * 0.4 - backX * 15, s.y + k.y - 0.08, s.z + rightZ * k.x * 0.4 - backZ * 15);
    }
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);

    // Rear-view mirror camera positioned behind cabin facing backwards (+backX, +backZ)
    const mirrorHeight = (this.spec.height_m || 1.5) * 0.85;
    const mirrorDist = (this.spec.length_m || 4.0) * 0.45;
    this.mirrorCamera.position.set(s.x + backX * mirrorDist, s.y + mirrorHeight, s.z + backZ * mirrorDist);
    this.mirrorCamera.lookAt(s.x + backX * 16, s.y + mirrorHeight * 0.7, s.z + backZ * 16);
  }

  pollInputs() {
    let throttle = this.touchInput.throttle;
    let brake = this.touchInput.brake;
    let steer = this.touchInput.steer;
    let handbrake = this.touchInput.handbrake;
    let clutch = this.touchInput.clutch;

    if (this.controlMode === 'wheel' && Math.abs(this.wheelSteer) > 0.01) steer = this.wheelSteer;
    if (this.controlMode === 'tilt' && Math.abs(this.tiltSteer) > 0.02) steer = this.tiltSteer;

    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) throttle = 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) brake = 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) steer += 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) steer -= 1;
    if (this.keys.has('Space')) handbrake = true;
    if (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) clutch = 1;

    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const gp = pads && pads[0];
    if (gp) {
      if (Math.abs(gp.axes[0]) > 0.14) steer = -gp.axes[0];
      if (gp.buttons[7]?.value > 0.1) throttle = gp.buttons[7].value;
      if (gp.buttons[6]?.value > 0.1) brake = gp.buttons[6].value;
      if (gp.buttons[0]?.pressed) handbrake = true;
      if (gp.buttons[4]?.pressed) clutch = 1;
    }

    this.input.throttle = Math.min(1, Math.max(0, throttle));
    this.input.brake = Math.min(1, Math.max(0, brake));
    this.input.steer = Math.min(1, Math.max(-1, steer));
    this.input.handbrake = handbrake;
    this.input.clutch = Math.min(1, Math.max(0, clutch));
    this.input.steeringSensitivity = this.steeringSensitivity;
  }

  afterDraw(cb) {
    const gl = this.renderer.getContext();
    if (!gl || !gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (st === gl.UNSIGNALED) this.frameId = window.setTimeout(poll, 5);
      else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  cancelLoop() {
    if (this.frameId) {
      cancelAnimationFrame(this.frameId);
      clearTimeout(this.frameId);
      this.frameId = 0;
    }
  }

  renderFrame() {
    const w = this.mountEl.clientWidth || window.innerWidth;
    const h = this.mountEl.clientHeight || window.innerHeight;
    this.renderer.setScissorTest(false);
    this.renderer.setViewport(0, 0, w, h);
    this.renderer.render(this.scene, this.camera);

    // Optional Picture-in-Picture Rear-View Mirror (hidden during preview menu)
    if (!this.previewMode && this.running && this.showMirror && this.state && w >= 420) {
      const mw = w < 720 ? 150 : 220;
      const mh = w < 720 ? 54 : 76;
      const mx = Math.round((w - mw) * 0.5);
      const topOffset = w < 720 ? 60 : 16;
      const my = h - mh - topOffset;
      this.mirrorCamera.aspect = mw / mh;
      this.mirrorCamera.updateProjectionMatrix();
      this.renderer.setScissorTest(true);
      this.renderer.setScissor(mx, my, mw, mh);
      this.renderer.setViewport(mx, my, mw, mh);
      this.renderer.render(this.scene, this.mirrorCamera);
      this.renderer.setScissorTest(false);
    }
  }

  tick() {
    if (!this.running) return;
    const dt = Math.min(this.clock.getDelta(), 0.05);

    if (this.previewMode && this.state && this.spec) {
      this.previewAngle += dt * 0.24;
      const baseDist = Math.max(4.4, (this.spec.length_m || 3.45) * 1.48);
      const baseH = Math.max(1.85, (this.spec.height_m || 1.48) * 1.28);
      // Offset look slightly left so the vehicle stands crisply beside the centered minimal card
      const cx = this.state.x + Math.sin(this.previewAngle) * baseDist;
      const cz = this.state.z + Math.cos(this.previewAngle) * baseDist;
      this.camera.position.set(cx, this.state.y + baseH, cz);
      this.camera.lookAt(this.state.x, this.state.y + (this.spec.height_m || 1.5) * 0.52, this.state.z);
      this.renderFrame();
      if (this.isSoftwareGl) this.afterDraw(() => this.tick());
      else this.frameId = requestAnimationFrame(() => this.tick());
      return;
    }

    if (!this.paused && this.spec && this.layout) {
      this.elapsedSec += dt;
      const light = getTrafficLightState(this.elapsedSec);
      this.lightColor = light.color;
      this.lightRemaining = light.remaining;
      this.updateTrafficLightVisual(light.color);

      this.pollInputs();
      const events = stepVehiclePhysics(this.state, this.input, this.spec, this.layout, dt, light.color, this.parkingArena);

      const now = performance.now();
      for (const ev of events) {
        const last = this.lastEventCooldown[ev.kind] || 0;
        if (now - last > 1800) {
          this.lastEventCooldown[ev.kind] = now;
          const isWarnOnly = ev.kind === 'clutch_warn';
          if (!isWarnOnly && this.mode !== 'free') {
            let pen = this.scoring.line_touch_penalty || 10;
            if (ev.kind === 'rollback') pen = this.scoring.rollback_penalty || 10;
            if (ev.kind === 'plank_drop') pen = this.scoring.plank_drop_penalty || 25;
            if (ev.kind === 'red_light') pen = 20;
            if (ev.kind === 'collision') pen = 15;
            if (ev.kind === 'stall') pen = 5;
            if (this.difficulty === 'strict') pen = Math.round(pen * 1.4);
            this.score = Math.max(0, this.score - pen);
            this.mistakes.push(ev);
          }
          this.audio.chime('warn');
          this.cb.onMistake?.(ev, this.score);
        }
      }

      if (this.state.visitedZones.finish && !this._finishFired) {
        this._finishFired = true;
        this.audio.chime('ok');
        this.cb.onFinish?.();
      }

      this.syncVehicleTransform();
      this.updateCamera(dt);
      this.audio.update(this.state.engineStalled ? 0 : this.state.speed);

      this.cb.onTelemetry?.({
        speedKmh: Math.round(Math.abs(this.state.speed) * 3.6),
        gear: this.state.gear,
        transmission: this.state.transmission,
        rpm: Math.round(this.state.rpm || 0),
        clutch: this.state.clutch,
        engineStalled: this.state.engineStalled,
        indicatorLeft: this.indicatorLeft,
        indicatorRight: this.indicatorRight,
        headlights: this.headlights,
        showMirror: this.showMirror,
        score: this.score,
        elapsedSec: this.elapsedSec,
        surface: this.state.surface,
        visitedZones: this.state.visitedZones,
        mistakesCount: this.mistakes.length,
        lightColor: light.color,
        lightRemaining: light.remaining,
        parkMode: Boolean(this.parkingArena),
        parkPct: this.parkingArena ? Math.min(100, (this.state.parkHoldTimer / this.parkingArena.holdSec) * 100) : 0,
        parkInside: this.state.parkInside,
        parkAligned: this.state.parkAligned,
        guidedHint: this.mode === 'guided' ? this.getGuidedHint() : '',
        x: this.state.x,
        z: this.state.z,
        heading: this.state.heading,
      });
    }

    this.renderFrame();
    if (this.isSoftwareGl) this.afterDraw(() => this.tick());
    else this.frameId = requestAnimationFrame(() => this.tick());
  }

  bindEvents() {
    this._onKeyDown = (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      this.keys.add(e.code);
      if (e.code === 'KeyR') this.resetVehicle();
      if (e.code === 'KeyC') { const m = this.cycleCamera(); this.cb.onCameraChange?.(m); }
      if (e.code === 'KeyH') this.honk();
      if (e.code === 'KeyQ') { this.toggleLeftIndicator(); this.cb.onNotice?.(this.indicatorLeft ? 'Left Indicator ON' : 'Left Indicator OFF', true); }
      if (e.code === 'KeyE') { this.toggleRightIndicator(); this.cb.onNotice?.(this.indicatorRight ? 'Right Indicator ON' : 'Right Indicator OFF', true); }
      if (e.code === 'KeyL') { this.toggleHeadlights(); this.cb.onNotice?.(this.headlights ? 'Headlights ON' : 'Headlights OFF', true); }
      if (e.code === 'KeyV') { this.toggleMirror(); this.cb.onMirrorChange?.(this.showMirror); }
      if (e.code === 'KeyZ') this.shiftGear(-1);
      if (e.code === 'KeyX') this.shiftGear(1);
      if (e.code === 'KeyM') this.setTransmission(this.transmission === 'manual' ? 'auto' : 'manual');
      if (e.code === 'KeyI') this.restartEngine();
      if (e.code === 'Escape') this.cb.onEscape?.();
    };
    this._onKeyUp = (e) => { this.keys.delete(e.code); };
    this._onResize = () => {
      const w = this.mountEl.clientWidth || window.innerWidth;
      const h = this.mountEl.clientHeight || window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    };
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('resize', this._onResize);
  }

  stop() {
    this.running = false;
    this._finishFired = false;
    this.cancelLoop();
  }

  dispose() {
    this.stop();
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('resize', this._onResize);
    this.audio.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.mountEl) {
      this.mountEl.removeChild(this.renderer.domElement);
    }
  }
}
