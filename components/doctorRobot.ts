/**
 * Cute 3D doctor robot ("Medi-Bot") for the homepage chatbot widget.
 *
 * Procedurally built in Three.js — wide rounded helmet head with
 * mint ear domes, forehead doctor's mirror, big blue eyes with
 * moving pupils, emerald ECG chest screen (live canvas waveform),
 * unicycle wheel base, pinching claw hands holding a red first-aid
 * kit, and bold inverted-hull ink outlines for the illustration look.
 *
 * Animation states map to the chat lifecycle registered through
 * `apiRef`: idle = hover, thinking = pulse check (fast ECG),
 * talking = wave & lift kit. The head/pupils follow the cursor,
 * and page scroll progress gently turns/drifts the robot.
 */

import type * as ThreeTypes from "three";
type ThreeNS = typeof import("three");
type Mesh = ThreeTypes.Mesh;
type Group = ThreeTypes.Group;
type Vector3 = ThreeTypes.Vector3;
type ExtrudeGeometry = ThreeTypes.ExtrudeGeometry;
export type RobotMode = "idle" | "thinking" | "talking";
export type RobotApiRef = {
  current: {
    setState: (s: RobotMode) => void;
    /** Drag-to-rotate: negative/positive yaw delta in radians. */
    nudgeYaw: (d: number) => void;
    /**
     * Target scale for the robot inside the scene (1 = full size,
     * ~0.55 = shrunk while chat is open). Applied smoothly per-frame
     * so the shrink/grow is visible in real time — the canvas itself
     * never resizes, which avoids the WebGL buffer-clear flicker.
     */
    setScale: (s: number) => void;
  } | null;
};

const TAU = Math.PI * 2;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, v));

export function mountDoctorRobot(
  THREE: ThreeNS,
  canvas: HTMLCanvasElement,
  mount: HTMLElement,
  apiRef: RobotApiRef,
): (() => void) | null {
  let glRenderer: InstanceType<ThreeNS["WebGLRenderer"]>;
  try {
    glRenderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
    });
  } catch {
    return null; // WebGL unavailable — caller keeps the emoji fallback
  }
  glRenderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  glRenderer.outputColorSpace = THREE.SRGBColorSpace;
  glRenderer.toneMapping = THREE.ACESFilmicToneMapping;
  glRenderer.toneMappingExposure = 1.08;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100);
  camera.position.set(0, 0.2, 7.6);
  camera.lookAt(0, 0.02, 0);

  /* ---- lighting: bright clean studio ---- */
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb8d4dc, 1.25));
  const keyLight = new THREE.DirectionalLight(0xffffff, 2.1);
  keyLight.position.set(3.5, 6.5, 7.0);
  scene.add(keyLight);
  const rimLight = new THREE.DirectionalLight(0xd9fff3, 1.3);
  rimLight.position.set(-4.5, 3.0, -5.0);
  scene.add(rimLight);

  /* ---- palette & materials ---- */
  const INK_COLOR = 0x21242b;
  const createBodyMaterial = (hexColor: number, roughness = 0.38) =>
    new THREE.MeshStandardMaterial({
      color: hexColor,
      roughness,
      metalness: 0.04,
    });
  const whiteMat = createBodyMaterial(0xf4f7fa, 0.35);
  const greyPanelMat = createBodyMaterial(0xcad6e2, 0.42);
  const darkSlateMat = createBodyMaterial(0x454e5e, 0.42);
  const mintEarMat = createBodyMaterial(0x1fc792, 0.32);
  const mirrorOuterMat = createBodyMaterial(0xbec7d4, 0.28);
  const mirrorInnerMat = createBodyMaterial(0xdce4ee, 0.25);
  const kitRedMat = createBodyMaterial(0xdc2626, 0.35);
  const kitRedSideMat = createBodyMaterial(0xb91c1c, 0.38);
  const inkMat = new THREE.MeshBasicMaterial({
    color: INK_COLOR,
    side: THREE.BackSide,
  });
  const inkFlatMat = new THREE.MeshBasicMaterial({ color: INK_COLOR });

  // Inverted-hull ink outline, world-aware-ish via bounding box size.
  function attachUniformInkOutline(
    mesh: Mesh,
    offset = 0.045,
  ): Mesh {
    mesh.geometry.computeBoundingBox();
    const bb = mesh.geometry.boundingBox!;
    const sx = Math.max(0.1, bb.max.x - bb.min.x);
    const sy = Math.max(0.1, bb.max.y - bb.min.y);
    const sz = Math.max(0.1, bb.max.z - bb.min.z);
    const outline = new THREE.Mesh(mesh.geometry, inkMat);
    outline.scale.set(
      1 + (offset * 2) / sx,
      1 + (offset * 2) / sy,
      1 + (offset * 2) / sz,
    );
    mesh.add(outline);
    return outline;
  }

  function createRoundedBoxGeometry(
    width: number,
    height: number,
    depth: number,
    radius: number,
    segments = 4,
  ): ExtrudeGeometry {
    const shape = new THREE.Shape();
    const r = Math.min(radius, width / 2 - 0.001, height / 2 - 0.001);
    const w = width / 2 - r;
    const h = height / 2 - r;
    shape.absarc(w, h, r, 0, Math.PI / 2, false);
    shape.absarc(-w, h, r, Math.PI / 2, Math.PI, false);
    shape.absarc(-w, -h, r, Math.PI, Math.PI * 1.5, false);
    shape.absarc(w, -h, r, Math.PI * 1.5, Math.PI * 2, false);
    const geom = new THREE.ExtrudeGeometry(shape, {
      depth: Math.max(0.01, depth - r * 2),
      bevelEnabled: true,
      bevelSegments: segments,
      steps: 1,
      bevelSize: r,
      bevelThickness: r,
      curveSegments: segments,
    });
    geom.center();
    return geom;
  }

  /* ---- robot root + soft floor shadow ---- */
  const robotRoot = new THREE.Group();
  robotRoot.position.set(0, 0.12, 0);
  scene.add(robotRoot);

  const shadowCanvas = document.createElement("canvas");
  shadowCanvas.width = 256;
  shadowCanvas.height = 128;
  const sCtx = shadowCanvas.getContext("2d")!;
  const sGrad = sCtx.createRadialGradient(128, 64, 10, 128, 64, 118);
  sGrad.addColorStop(0, "rgba(30, 115, 88, 0.36)");
  sGrad.addColorStop(0.65, "rgba(30, 115, 88, 0.16)");
  sGrad.addColorStop(1, "rgba(30, 115, 88, 0)");
  sCtx.fillStyle = sGrad;
  sCtx.fillRect(0, 0, 256, 128);
  const shadowTex = new THREE.CanvasTexture(shadowCanvas);
  shadowTex.colorSpace = THREE.SRGBColorSpace;
  const floorShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 1.15),
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
    }),
  );
  floorShadow.rotation.x = -Math.PI / 2;
  floorShadow.position.set(0, -1.92, 0);
  scene.add(floorShadow);

  /* ---- A. head: wide helmet, mint ears, mirror, big eyes ---- */
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.72, 0);
  robotRoot.add(headGroup);

  const headGeom = new THREE.SphereGeometry(1.0, 48, 36);
  headGeom.scale(1.22, 0.94, 0.94);
  const headMesh = new THREE.Mesh(headGeom, whiteMat);
  attachUniformInkOutline(headMesh, 0.056);
  headGroup.add(headMesh);

  const chinShadowGeom = new THREE.SphereGeometry(
    1.003, 48, 24, 0, TAU, Math.PI * 0.67, Math.PI * 0.33,
  );
  chinShadowGeom.scale(1.22, 0.94, 0.94);
  headGroup.add(new THREE.Mesh(chinShadowGeom, greyPanelMat));

  function createForeheadSeam(side: number): Mesh {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.56, 0.76, 0.25),
      new THREE.Vector3(side * 0.72, 0.52, 0.56),
      new THREE.Vector3(side * 0.76, 0.22, 0.68),
    ]);
    const tubeGeom = new THREE.TubeGeometry(curve, 20, 0.016, 8, false);
    return new THREE.Mesh(tubeGeom, inkFlatMat);
  }
  headGroup.add(createForeheadSeam(-1));
  headGroup.add(createForeheadSeam(1));

  function createEarUnit(side: number): Group {
    const earGroup = new THREE.Group();
    earGroup.position.set(side * 1.15, 0.08, 0.02);
    earGroup.rotation.y = side * (Math.PI / 2);
    const housingGeom = new THREE.CylinderGeometry(0.32, 0.38, 0.14, 32);
    housingGeom.rotateX(Math.PI / 2);
    const housingMesh = new THREE.Mesh(housingGeom, greyPanelMat);
    attachUniformInkOutline(housingMesh, 0.042);
    earGroup.add(housingMesh);
    const capGeom = new THREE.SphereGeometry(
      0.29, 28, 20, 0, TAU, 0, Math.PI * 0.45,
    );
    capGeom.rotateX(Math.PI / 2);
    capGeom.scale(0.88, 1.18, 0.52);
    const capMesh = new THREE.Mesh(capGeom, mintEarMat);
    capMesh.position.z = 0.03;
    attachUniformInkOutline(capMesh, 0.036);
    earGroup.add(capMesh);
    return earGroup;
  }
  headGroup.add(createEarUnit(-1));
  headGroup.add(createEarUnit(1));

  // Doctor's head mirror (forehead reflector disc)
  const mirrorGroup = new THREE.Group();
  mirrorGroup.position.set(0, 0.86, 0.56);
  mirrorGroup.rotation.x = -0.34;
  headGroup.add(mirrorGroup);
  const mirrorDiscGeom = new THREE.CylinderGeometry(0.42, 0.42, 0.14, 40);
  mirrorDiscGeom.rotateX(Math.PI / 2);
  const mirrorDisc = new THREE.Mesh(mirrorDiscGeom, mirrorOuterMat);
  attachUniformInkOutline(mirrorDisc, 0.048);
  mirrorGroup.add(mirrorDisc);
  const mirrorRingGeom = new THREE.CylinderGeometry(0.3, 0.3, 0.04, 36);
  mirrorRingGeom.rotateX(Math.PI / 2);
  const mirrorRing = new THREE.Mesh(mirrorRingGeom, mirrorInnerMat);
  mirrorRing.position.z = 0.065;
  mirrorGroup.add(mirrorRing);
  const centerBezel = new THREE.Mesh(
    new THREE.TorusGeometry(0.125, 0.028, 16, 32),
    inkFlatMat,
  );
  centerBezel.position.z = 0.088;
  mirrorGroup.add(centerBezel);
  const centerHole = new THREE.Mesh(
    new THREE.CircleGeometry(0.115, 24),
    mirrorInnerMat,
  );
  centerHole.position.z = 0.086;
  mirrorGroup.add(centerHole);
  const mirrorHighlight = new THREE.Mesh(
    new THREE.CircleGeometry(0.065, 20),
    new THREE.MeshBasicMaterial({ color: 0xffffff }),
  );
  mirrorHighlight.position.set(0.21, 0.18, 0.092);
  mirrorHighlight.scale.set(1.2, 0.85, 1);
  mirrorHighlight.rotation.z = -0.55;
  mirrorGroup.add(mirrorHighlight);

  // Big blue eyes with movable pupils + smile
  function createDoctorEye(side: number) {
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(side * 0.48, -0.05, 0.86);
    eyeGroup.rotation.y = side * 0.34;
    eyeGroup.rotation.x = 0.04;
    const outerRing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.265, 0.265, 0.04, 36),
      inkFlatMat,
    );
    outerRing.rotation.x = Math.PI / 2;
    eyeGroup.add(outerRing);
    const iris = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.22, 0.045, 36),
      new THREE.MeshBasicMaterial({ color: 0x0ea5e9 }),
    );
    iris.rotation.x = Math.PI / 2;
    iris.position.z = 0.006;
    eyeGroup.add(iris);
    const irisInner = new THREE.Mesh(
      new THREE.CircleGeometry(0.185, 32),
      new THREE.MeshBasicMaterial({ color: 0x1d9bf0 }),
    );
    irisInner.position.set(0, -0.015, 0.03);
    eyeGroup.add(irisInner);
    const pupilGroup = new THREE.Group();
    pupilGroup.position.set(0, 0, 0.032);
    eyeGroup.add(pupilGroup);
    pupilGroup.add(new THREE.Mesh(new THREE.CircleGeometry(0.135, 32), inkFlatMat));
    const catchlight = new THREE.Mesh(
      new THREE.CircleGeometry(0.052, 24),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
    );
    catchlight.position.set(-0.045, 0.048, 0.004);
    pupilGroup.add(catchlight);
    return { eyeGroup, pupilGroup };
  }
  const leftEye = createDoctorEye(-1);
  const rightEye = createDoctorEye(1);
  headGroup.add(leftEye.eyeGroup);
  headGroup.add(rightEye.eyeGroup);

  const smileCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.22, -0.25, 0.905),
    new THREE.Vector3(-0.11, -0.32, 0.925),
    new THREE.Vector3(0, -0.345, 0.932),
    new THREE.Vector3(0.11, -0.32, 0.925),
    new THREE.Vector3(0.22, -0.25, 0.905),
  ]);
  headGroup.add(
    new THREE.Mesh(new THREE.TubeGeometry(smileCurve, 24, 0.024, 10, false), inkFlatMat),
  );

  /* ---- B. torso, ECG chest screen, unicycle wheel ---- */
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, -0.58, 0);
  robotRoot.add(torsoGroup);

  const chestGeom = new THREE.SphereGeometry(0.64, 40, 32);
  chestGeom.scale(1.12, 0.96, 0.88);
  const chestMesh = new THREE.Mesh(chestGeom, whiteMat);
  chestMesh.position.set(0, 0.06, 0);
  attachUniformInkOutline(chestMesh, 0.048);
  torsoGroup.add(chestMesh);

  // Live emerald ECG screen (canvas texture, redrawn per frame)
  const ecgCanvas = document.createElement("canvas");
  ecgCanvas.width = 512;
  ecgCanvas.height = 256;
  const ecgCtx = ecgCanvas.getContext("2d")!;
  const ecgTex = new THREE.CanvasTexture(ecgCanvas);
  ecgTex.colorSpace = THREE.SRGBColorSpace;

  function drawECGScreen(phase: number, boost = 1.0): void {
    ecgCtx.clearRect(0, 0, 512, 256);
    ecgCtx.fillStyle = "#0f7553";
    ecgCtx.fillRect(0, 0, 512, 256);
    ecgCtx.fillStyle = "rgba(7, 48, 35, 0.55)";
    ecgCtx.fillRect(0, 0, 512, 54);
    ecgCtx.save();
    ecgCtx.strokeStyle = "#49f2b6";
    ecgCtx.lineWidth = 14;
    ecgCtx.lineCap = "round";
    ecgCtx.lineJoin = "round";
    ecgCtx.shadowColor = "#6effcc";
    ecgCtx.shadowBlur = 14 * boost;
    ecgCtx.beginPath();
    const baseY = 165;
    for (let x = 0; x <= 512; x += 4) {
      const u = (x / 512 + phase) % 1;
      const beat1 = Math.exp(-Math.pow((u - 0.3) / 0.045, 2));
      const dip1 = Math.exp(-Math.pow((u - 0.36) / 0.025, 2));
      const beat2 = Math.exp(-Math.pow((u - 0.68) / 0.045, 2));
      const dip2 = Math.exp(-Math.pow((u - 0.74) / 0.025, 2));
      const y = baseY + (-beat1 * 56 + dip1 * 18 - beat2 * 56 + dip2 * 18) * boost;
      if (x === 0) ecgCtx.moveTo(x, y);
      else ecgCtx.lineTo(x, y);
    }
    ecgCtx.stroke();
    ecgCtx.restore();
    ecgTex.needsUpdate = true;
  }
  drawECGScreen(0);

  const screenRadius = 0.665;
  const screenArc = 1.18;
  const screenBezelGeom = new THREE.CylinderGeometry(
    screenRadius, screenRadius * 0.94, 0.46, 32, 1, true,
    -screenArc / 2, screenArc,
  );
  screenBezelGeom.scale(1.12, 1, 0.88);
  const screenMesh = new THREE.Mesh(
    screenBezelGeom,
    new THREE.MeshBasicMaterial({ map: ecgTex }),
  );
  screenMesh.position.set(0, 0.03, 0.01);
  torsoGroup.add(screenMesh);

  const borderPtsTop: Vector3[] = [];
  const borderPtsBot: Vector3[] = [];
  for (let i = 0; i <= 24; i++) {
    const a = -screenArc / 2 + (i / 24) * screenArc;
    borderPtsTop.push(new THREE.Vector3(
      Math.sin(a) * screenRadius * 1.125, 0.26,
      Math.cos(a) * screenRadius * 0.885 + 0.01,
    ));
    borderPtsBot.push(new THREE.Vector3(
      Math.sin(a) * (screenRadius * 0.94) * 1.125, -0.2,
      Math.cos(a) * (screenRadius * 0.94) * 0.885 + 0.01,
    ));
  }
  const borderLoopPts = [
    ...borderPtsTop,
    ...borderPtsBot.reverse(),
    borderPtsTop[0],
  ];
  torsoGroup.add(
    new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(borderLoopPts, false), 64, 0.022, 8, false),
      inkFlatMat,
    ),
  );

  const pelvisGroup = new THREE.Group();
  pelvisGroup.position.set(0, -0.58, 0);
  torsoGroup.add(pelvisGroup);

  function createFenderFlap(side: number): Mesh {
    const flapGeom = new THREE.SphereGeometry(0.28, 24, 20);
    flapGeom.scale(0.65, 1.25, 0.92);
    const flapMesh = new THREE.Mesh(flapGeom, whiteMat);
    flapMesh.position.set(side * 0.3, 0.06, 0.02);
    flapMesh.rotation.z = side * 0.28;
    attachUniformInkOutline(flapMesh, 0.042);
    return flapMesh;
  }
  pelvisGroup.add(createFenderFlap(-1));
  pelvisGroup.add(createFenderFlap(1));

  const wheelGeom = new THREE.CylinderGeometry(0.32, 0.32, 0.25, 32);
  wheelGeom.rotateZ(Math.PI / 2);
  const wheelMesh = new THREE.Mesh(wheelGeom, darkSlateMat);
  wheelMesh.position.set(0, -0.22, 0);
  attachUniformInkOutline(wheelMesh, 0.046);
  pelvisGroup.add(wheelMesh);

  /* ---- C. claw arms + red first-aid kit ---- */
  function createDoctorArm(side: number) {
    const shoulderPivot = new THREE.Group();
    shoulderPivot.position.set(side * 0.68, 0.14, 0.02);
    torsoGroup.add(shoulderPivot);

    const shoulderGeom = new THREE.SphereGeometry(0.24, 24, 20);
    shoulderGeom.scale(1.1, 0.95, 0.95);
    const shoulderMesh = new THREE.Mesh(shoulderGeom, whiteMat);
    shoulderMesh.position.set(side * 0.1, -0.04, 0);
    attachUniformInkOutline(shoulderMesh, 0.042);
    shoulderPivot.add(shoulderMesh);

    const forearmGroup = new THREE.Group();
    forearmGroup.position.set(side * 0.24, -0.18, 0.02);
    forearmGroup.rotation.z = side * 0.36;
    shoulderPivot.add(forearmGroup);

    const forearmGeom = new THREE.CylinderGeometry(0.17, 0.19, 0.36, 24);
    const forearmMesh = new THREE.Mesh(forearmGeom, whiteMat);
    forearmMesh.position.set(0, -0.14, 0);
    attachUniformInkOutline(forearmMesh, 0.042);
    forearmGroup.add(forearmMesh);

    const handGroup = new THREE.Group();
    handGroup.position.set(0, -0.36, 0);
    forearmGroup.add(handGroup);

    const wristMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 20, 16),
      darkSlateMat,
    );
    attachUniformInkOutline(wristMesh, 0.036);
    handGroup.add(wristMesh);

    function createClawFinger(fingerSide: number): Group {
      const finger = new THREE.Group();
      const fingerCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(fingerSide * 0.07, -0.02, 0),
        new THREE.Vector3(fingerSide * 0.14, -0.12, 0.01),
        new THREE.Vector3(fingerSide * 0.07, -0.22, 0.02),
      ]);
      const fingerMesh = new THREE.Mesh(
        new THREE.TubeGeometry(fingerCurve, 16, 0.056, 12, false),
        darkSlateMat,
      );
      attachUniformInkOutline(fingerMesh, 0.032);
      const tipCap = new THREE.Mesh(
        new THREE.SphereGeometry(0.056, 14, 14),
        darkSlateMat,
      );
      tipCap.position.set(fingerSide * 0.07, -0.22, 0.02);
      attachUniformInkOutline(tipCap, 0.032);
      fingerMesh.add(tipCap);
      finger.add(fingerMesh);
      return finger;
    }
    handGroup.add(createClawFinger(-1));
    handGroup.add(createClawFinger(1));

    return { shoulderPivot, forearmGroup, handGroup };
  }

  const leftArm = createDoctorArm(-1);
  const rightArm = createDoctorArm(1);

  // Red first-aid kit in the right claw (levelled against the forearm angle)
  const firstAidKit = new THREE.Group();
  firstAidKit.position.set(0.02, -0.44, 0.06);
  firstAidKit.rotation.z = -0.36;
  rightArm.handGroup.add(firstAidKit);

  const handleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.18, 0.24, 0),
    new THREE.Vector3(-0.14, 0.44, 0),
    new THREE.Vector3(0.14, 0.44, 0),
    new THREE.Vector3(0.18, 0.24, 0),
  ]);
  const handleMesh = new THREE.Mesh(
    new THREE.TubeGeometry(handleCurve, 24, 0.042, 12, false),
    whiteMat,
  );
  attachUniformInkOutline(handleMesh, 0.036);
  firstAidKit.add(handleMesh);

  const boxMesh = new THREE.Mesh(
    createRoundedBoxGeometry(0.96, 0.68, 0.44, 0.11, 4),
    kitRedMat,
  );
  attachUniformInkOutline(boxMesh, 0.044);
  firstAidKit.add(boxMesh);

  // Red side shading strip + ink seam down the front-left of the box
  const sideStrip = new THREE.Mesh(
    new THREE.BoxGeometry(0.02, 0.6, 0.4),
    kitRedSideMat,
  );
  sideStrip.position.set(-0.47, 0, 0);
  firstAidKit.add(sideStrip);
  const boxSeamCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.26, 0.34, 0.18),
    new THREE.Vector3(-0.26, 0, 0.225),
    new THREE.Vector3(-0.26, -0.34, 0.18),
  ]);
  firstAidKit.add(
    new THREE.Mesh(
      new THREE.TubeGeometry(boxSeamCurve, 16, 0.018, 8, false),
      inkFlatMat,
    ),
  );

  const crossGroup = new THREE.Group();
  crossGroup.position.set(0.11, -0.01, 0.224);
  firstAidKit.add(crossGroup);
  const crossMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  crossGroup.add(new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.32, 0.015), crossMat));
  crossGroup.add(new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.11, 0.015), crossMat));

  /* ---- animation: chat states + cursor gaze + page scroll ---- */
  let mode: RobotMode = "idle";
  let yawOffset = 0;
  let targetScale = 1;
  let currentScale = 1;
  apiRef.current = {
    setState: (s) => {
      mode = s;
    },
    nudgeYaw: (d) => {
      yawOffset = clamp(yawOffset + d, -1.4, 1.4);
    },
    setScale: (s) => {
      targetScale = clamp(s, 0.3, 1.25);
    },
  };

  const targetCursor = { x: 0, y: 0 };
  const smoothCursor = { x: 0, y: 0 };
  const onPointerMove = (e: PointerEvent) => {
    targetCursor.x = (e.clientX / window.innerWidth) * 2 - 1;
    targetCursor.y = -(e.clientY / window.innerHeight) * 2 + 1;
  };
  window.addEventListener("pointermove", onPointerMove, { passive: true });

  const clock = new THREE.Clock();
  let smoothScroll = 0;
  let disposed = false;
  let raf = 0;

  const resize = () => {
    const w = mount.clientWidth || 180;
    const h = mount.clientHeight || 180;
    glRenderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  resize();
  const ro = typeof ResizeObserver !== "undefined"
    ? new ResizeObserver(resize)
    : null;
  ro?.observe(mount);
  window.addEventListener("resize", resize);

  const tick = () => {
    if (disposed) return;
    raf = requestAnimationFrame(tick);
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;

    smoothCursor.x = lerp(smoothCursor.x, targetCursor.x, 0.09);
    smoothCursor.y = lerp(smoothCursor.y, targetCursor.y, 0.09);

    const doc = document.documentElement;
    const maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
    const scrollTarget = clamp(window.scrollY / maxScroll, 0, 1);
    smoothScroll = lerp(smoothScroll, scrollTarget, 1 - Math.pow(0.0015, dt));

    // Hover bounce + gentle scroll drift/turn.
    const bounce = Math.sin(t * 2.8) * 0.07;
    robotRoot.position.y =
      0.12 + bounce + Math.sin(smoothScroll * TAU) * 0.1;
    robotRoot.rotation.y =
      Math.sin(t * 0.45) * 0.1 + Math.sin(smoothScroll * TAU) * 0.3 + yawOffset;
    robotRoot.rotation.z = Math.sin(t * 2.0) * 0.02;

    // Real-time in-scene shrink/grow toward the target scale
    // (frame-rate independent smoothing; canvas size never changes,
    // so there is no buffer-clear flicker while transitioning).
    currentScale += (targetScale - currentScale) * (1 - Math.pow(0.002, dt));
    robotRoot.scale.setScalar(currentScale);
    // Anchor the scale at the wheel base so the wheel stays planted
    // on the glowing platform while the body shrinks upward from it.
    // robotRoot sits at y≈0; the wheel bottom is at local y≈-1.54.
    // Scaling by s moves it to s*-1.54, so shift the root DOWN by
    // (1-s)*1.54 to keep the wheel exactly where it was.
    robotRoot.position.y -= (1 - currentScale) * 1.54;

    const shadowScale = (1 - bounce * 0.45) * currentScale;
    floorShadow.scale.set(shadowScale, shadowScale, 1);
    wheelMesh.rotation.x += dt * 1.6;

    // Head gaze follows cursor; thinking leans in and darts.
    const dart = mode === "thinking" ? Math.sin(t * 9) * 0.02 : 0;
    headGroup.rotation.y =
      smoothCursor.x * 0.28 + Math.sin(t * 1.4) * 0.03 + dart;
    headGroup.rotation.x =
      -smoothCursor.y * 0.16 + (mode === "thinking" ? 0.14 : 0);
    headGroup.rotation.z = Math.sin(t * 2.0) * 0.025;

    leftEye.pupilGroup.position.x = smoothCursor.x * 0.04 + dart;
    leftEye.pupilGroup.position.y = smoothCursor.y * 0.04;
    rightEye.pupilGroup.position.x = smoothCursor.x * 0.04 + dart;
    rightEye.pupilGroup.position.y = smoothCursor.y * 0.04;

    // Blink (every ~4.2s).
    const blinkCycle = t % 4.2;
    const blinkScaleY = blinkCycle < 0.13
      ? Math.max(0.08, 1 - Math.sin((blinkCycle / 0.13) * Math.PI) * 0.92)
      : 1;
    leftEye.eyeGroup.scale.y = blinkScaleY;
    rightEye.eyeGroup.scale.y = blinkScaleY;

    // Chat-state poses: talking = wave, thinking = pulse check.
    let targetLeftArmZ = Math.sin(t * 2.4) * 0.04;
    let targetRightArmZ = -Math.sin(t * 2.4) * 0.03;
    let ecgSpeed = 0.22;
    let ecgBoost = 1.0;
    if (mode === "talking") {
      targetLeftArmZ = -1.65 + Math.sin(t * 7.5) * 0.25;
      targetRightArmZ = 0.28 + Math.sin(t * 3.5) * 0.08;
    } else if (mode === "thinking") {
      targetLeftArmZ = -0.25;
      targetRightArmZ = 0.18;
      ecgSpeed = 0.55;
      ecgBoost = 1.45;
    }
    leftArm.shoulderPivot.rotation.z = lerp(
      leftArm.shoulderPivot.rotation.z, targetLeftArmZ, 0.12,
    );
    rightArm.shoulderPivot.rotation.z = lerp(
      rightArm.shoulderPivot.rotation.z, targetRightArmZ, 0.12,
    );
    firstAidKit.rotation.z =
      -0.36 - rightArm.shoulderPivot.rotation.z + Math.sin(t * 2.6) * 0.045;

    drawECGScreen((t * ecgSpeed) % 1, ecgBoost);
    glRenderer.render(scene, camera);
  };
  tick();

  return () => {
    disposed = true;
    cancelAnimationFrame(raf);
    ro?.disconnect();
    window.removeEventListener("resize", resize);
    window.removeEventListener("pointermove", onPointerMove);
    if (apiRef.current) apiRef.current = null;
    glRenderer.dispose();
  };
}
