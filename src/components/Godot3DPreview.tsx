import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  Box,
  Camera,
  ChevronDown,
  ChevronUp,
  Gamepad2,
  Heart,
  Orbit,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Trophy,
} from 'lucide-react';
import {
  get3DScenePaths,
  parseGodot3DWorld,
  type Parsed3DNode,
  type ParsedColliderDef,
  type ParsedMeshDef,
  type RgbaColor,
} from '../utils/tscn3dParser';

interface Godot3DPreviewProps {
  files: Record<string, string>;
  title?: string;
  initialScenePath?: string;
}

type CameraPreset = 'godot' | 'orbit' | 'top' | 'front';
type PreviewMode = 'play' | 'inspect';
type GameOutcome = 'playing' | 'won' | 'lost';

interface PlayHudState {
  hp: number;
  maxHp: number;
  collected: number;
  totalCollectibles: number;
  outcome: GameOutcome;
  hasPlayer: boolean;
}

interface SolidPlatform {
  kind: 'box' | 'cylinder';
  cx: number;
  cy: number;
  cz: number;
  hx: number;
  hy: number;
  hz: number;
  radius: number;
}

interface CollectibleEntity {
  obj: THREE.Object3D;
  basePos: THREE.Vector3;
  collected: boolean;
}

interface HazardEntity {
  obj: THREE.Object3D;
  basePos: THREE.Vector3;
  phase: number;
  amplitude: number;
}

function toThreeColor(rgba: RgbaColor): THREE.Color {
  return new THREE.Color(rgba[0], rgba[1], rgba[2]);
}

function createProceduralSurfaceTextures(): {
  stoneBump: THREE.CanvasTexture;
  metalBump: THREE.CanvasTexture;
  gridEmissive: THREE.CanvasTexture;
  textures: THREE.Texture[];
} {
  const textures: THREE.Texture[] = [];

  // 1. Stone / basalt micro-grain bump texture
  const stoneCanvas = document.createElement('canvas');
  stoneCanvas.width = 256;
  stoneCanvas.height = 256;
  const sCtx = stoneCanvas.getContext('2d');
  if (sCtx) {
    sCtx.fillStyle = '#808080';
    sCtx.fillRect(0, 0, 256, 256);
    let seed = 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < 3200; i++) {
      const x = Math.floor(rand() * 256);
      const y = Math.floor(rand() * 256);
      const v = Math.floor(95 + rand() * 75);
      const sz = 1 + Math.floor(rand() * 3);
      sCtx.fillStyle = `rgb(${v},${v},${v})`;
      sCtx.fillRect(x, y, sz, sz);
    }
    // Subtle stone masonry cracks
    sCtx.strokeStyle = 'rgba(40,40,40,0.45)';
    sCtx.lineWidth = 1.5;
    for (let y = 32; y < 256; y += 64) {
      sCtx.beginPath();
      sCtx.moveTo(0, y);
      sCtx.lineTo(256, y);
      sCtx.stroke();
    }
  }
  const stoneBump = new THREE.CanvasTexture(stoneCanvas);
  stoneBump.wrapS = THREE.RepeatWrapping;
  stoneBump.wrapT = THREE.RepeatWrapping;
  stoneBump.repeat.set(3, 3);
  textures.push(stoneBump);

  // 2. Brushed metal directional texture
  const metalCanvas = document.createElement('canvas');
  metalCanvas.width = 128;
  metalCanvas.height = 128;
  const mCtx = metalCanvas.getContext('2d');
  if (mCtx) {
    mCtx.fillStyle = '#888888';
    mCtx.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 128; y += 2) {
      const shade = 115 + ((y * 17) % 35);
      mCtx.fillStyle = `rgb(${shade},${shade},${shade})`;
      mCtx.fillRect(0, y, 128, 1);
    }
  }
  const metalBump = new THREE.CanvasTexture(metalCanvas);
  metalBump.wrapS = THREE.RepeatWrapping;
  metalBump.wrapT = THREE.RepeatWrapping;
  metalBump.repeat.set(2, 2);
  textures.push(metalBump);

  // 3. Tech/portal grid emissive texture for ShaderMaterial nodes
  const gridCanvas = document.createElement('canvas');
  gridCanvas.width = 256;
  gridCanvas.height = 256;
  const gCtx = gridCanvas.getContext('2d');
  if (gCtx) {
    gCtx.fillStyle = '#08101c';
    gCtx.fillRect(0, 0, 256, 256);
    gCtx.strokeStyle = '#38bdf8';
    gCtx.lineWidth = 4;
    for (let p = 0; p <= 256; p += 32) {
      gCtx.beginPath();
      gCtx.moveTo(p, 0);
      gCtx.lineTo(p, 256);
      gCtx.stroke();
      gCtx.beginPath();
      gCtx.moveTo(0, p);
      gCtx.lineTo(256, p);
      gCtx.stroke();
    }
  }
  const gridEmissive = new THREE.CanvasTexture(gridCanvas);
  gridEmissive.wrapS = THREE.RepeatWrapping;
  gridEmissive.wrapT = THREE.RepeatWrapping;
  gridEmissive.repeat.set(4, 16);
  gridEmissive.colorSpace = THREE.SRGBColorSpace;
  textures.push(gridEmissive);

  return { stoneBump, metalBump, gridEmissive, textures };
}

function createSkyDome(
  topColor: THREE.Color,
  horizonColor: THREE.Color,
  groundColor: THREE.Color
): { mesh: THREE.Mesh; material: THREE.ShaderMaterial; geometry: THREE.BufferGeometry } {
  const geometry = new THREE.SphereGeometry(180, 32, 20);
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: topColor },
      horizonColor: { value: horizonColor },
      groundColor: { value: groundColor },
      sunDir: { value: new THREE.Vector3(0.45, 0.55, -0.65).normalize() },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 horizonColor;
      uniform vec3 groundColor;
      uniform vec3 sunDir;
      varying vec3 vWorldPos;
      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = dir.y;
        vec3 col = h >= 0.0
          ? mix(horizonColor, topColor, pow(clamp(h, 0.0, 1.0), 0.55))
          : mix(horizonColor, groundColor, pow(clamp(-h, 0.0, 1.0), 0.65));
        float sunDot = max(dot(dir, sunDir), 0.0);
        col += vec3(1.0, 0.94, 0.82) * pow(sunDot, 28.0) * 0.45;
        col += vec3(1.0, 0.98, 0.92) * pow(sunDot, 240.0) * 1.1;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = -1;
  return { mesh, material, geometry };
}

function sanitizeAtmosphereColors(
  rawTop: RgbaColor,
  rawHorizon: RgbaColor,
  rawGround: RgbaColor
): { top: THREE.Color; horizon: THREE.Color; ground: THREE.Color } {
  const top = toThreeColor(rawTop);
  const horizon = toThreeColor(rawHorizon);
  const ground = toThreeColor(rawGround);

  // Prevent overly saturated pink/salmon fog washes from blinding scene readability
  const hslHorizon = { h: 0, s: 0, l: 0 };
  horizon.getHSL(hslHorizon);
  if (hslHorizon.s > 0.58 && (hslHorizon.h > 0.78 || hslHorizon.h < 0.09)) {
    horizon.setHSL(0.58, 0.34, Math.min(0.68, Math.max(0.35, hslHorizon.l)));
  }
  const hslTop = { h: 0, s: 0, l: 0 };
  top.getHSL(hslTop);
  if (hslTop.s > 0.65 && (hslTop.h > 0.78 || hslTop.h < 0.07)) {
    top.setHSL(0.6, 0.48, Math.max(0.18, Math.min(0.42, hslTop.l)));
  }

  return { top, horizon, ground };
}

function buildGeometry(def: ParsedMeshDef): THREE.BufferGeometry {
  switch (def.kind) {
    case 'sphere':
      return new THREE.SphereGeometry(def.radius ?? 0.5, 28, 20);
    case 'capsule': {
      const r = def.radius ?? 0.35;
      const totalH = def.height ?? 1.2;
      const cylLen = Math.max(0.05, totalH - r * 2);
      return new THREE.CapsuleGeometry(r, cylLen, 10, 20);
    }
    case 'cylinder':
      return new THREE.CylinderGeometry(
        def.topRadius ?? 0.5,
        def.bottomRadius ?? 0.5,
        def.height ?? 1.5,
        def.radialSegments ?? 24
      );
    case 'plane': {
      const [w, , d] = def.size ?? [4, 0.08, 4];
      const geo = new THREE.BoxGeometry(w, 0.14, d);
      geo.translate(0, -0.07, 0);
      return geo;
    }
    case 'prism': {
      const [w, h, d] = def.size ?? [1, 1, 1];
      const geo = new THREE.ConeGeometry(Math.max(w, d) * 0.55, h, 4);
      geo.rotateY(Math.PI / 4);
      return geo;
    }
    case 'torus': {
      const inner = def.innerRadius ?? 0.35;
      const outer = def.outerRadius ?? 0.75;
      const tube = Math.max(0.05, (outer - inner) * 0.5);
      const radius = inner + tube;
      return new THREE.TorusGeometry(radius, tube, 16, 36);
    }
    case 'box':
    default: {
      const [w, h, d] = def.size ?? [1, 1, 1];
      return new THREE.BoxGeometry(w, h, d);
    }
  }
}

function buildColliderGeometry(def: ParsedColliderDef): THREE.BufferGeometry {
  switch (def.kind) {
    case 'sphere':
      return new THREE.SphereGeometry(def.radius ?? 0.5, 14, 10);
    case 'capsule': {
      const r = def.radius ?? 0.4;
      const cylLen = Math.max(0.05, (def.height ?? 1.4) - r * 2);
      return new THREE.CapsuleGeometry(r, cylLen, 6, 12);
    }
    case 'cylinder':
      return new THREE.CylinderGeometry(def.radius ?? 0.5, def.radius ?? 0.5, def.height ?? 1.5, 14);
    case 'box':
    default: {
      const [w, h, d] = def.size ?? [1, 1, 1];
      return new THREE.BoxGeometry(w, h, d);
    }
  }
}

function applyNodeTransform(obj: THREE.Object3D, node: Parsed3DNode): void {
  if (node.transformMatrix) {
    const a = node.transformMatrix;
    const mat = new THREE.Matrix4().set(
      a[0],
      a[1],
      a[2],
      a[9],
      a[3],
      a[4],
      a[5],
      a[10],
      a[6],
      a[7],
      a[8],
      a[11],
      0,
      0,
      0,
      1
    );
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scl = new THREE.Vector3();
    mat.decompose(pos, quat, scl);
    obj.position.copy(pos);
    obj.quaternion.copy(quat);
    obj.scale.copy(scl);
  } else {
    obj.position.set(node.position[0], node.position[1], node.position[2]);
    obj.rotation.order = 'YXZ';
    obj.rotation.set(node.rotation[0], node.rotation[1], node.rotation[2]);
    obj.scale.set(node.scale[0], node.scale[1], node.scale[2]);
  }
}

export function Godot3DPreview({
  files,
  title,
  initialScenePath,
}: Godot3DPreviewProps) {
  const availableScenes = useMemo(() => get3DScenePaths(files), [files]);
  const [selectedScene, setSelectedScene] = useState<string>(
    () => initialScenePath || availableScenes[0] || ''
  );
  const [mode, setMode] = useState<PreviewMode>('play');
  const [isPlayingAnim, setIsPlayingAnim] = useState(true);
  const [showWireColliders, setShowWireColliders] = useState(false);
  const [dockExpanded, setDockExpanded] = useState(false);
  const [cameraPresetSignal, setCameraPresetSignal] = useState<{
    preset: CameraPreset;
    seq: number;
  }>({ preset: 'orbit', seq: 0 });
  const [webglError, setWebglError] = useState<string | null>(null);
  const [hud, setHud] = useState<PlayHudState>({
    hp: 3,
    maxHp: 3,
    collected: 0,
    totalCollectibles: 0,
    outcome: 'playing',
    hasPlayer: false,
  });

  useEffect(() => {
    if (initialScenePath && availableScenes.includes(initialScenePath)) {
      setSelectedScene(initialScenePath);
    } else if (!availableScenes.includes(selectedScene) && availableScenes.length > 0) {
      setSelectedScene(availableScenes[0]);
    }
  }, [initialScenePath, availableScenes, selectedScene]);

  const parsedWorld = useMemo(
    () => parseGodot3DWorld(files, selectedScene),
    [files, selectedScene]
  );

  const mountRef = useRef<HTMLDivElement | null>(null);
  const modeRef = useRef<PreviewMode>(mode);
  modeRef.current = mode;
  const animPlayingRef = useRef(isPlayingAnim);
  animPlayingRef.current = isPlayingAnim;
  const showCollidersRef = useRef(showWireColliders);
  showCollidersRef.current = showWireColliders;
  const colliderMeshesRef = useRef<THREE.Mesh[]>([]);
  const cameraPresetHandlerRef = useRef<((preset: CameraPreset) => void) | null>(null);
  const restartGameRef = useRef<(() => void) | null>(null);

  // Real-time input vector shared between keyboard and virtual touch joystick
  const keysRef = useRef<Set<string>>(new Set());
  const joystickVecRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const jumpQueuedRef = useRef(false);
  const [joyKnob, setJoyKnob] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const joyOriginRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    for (const m of colliderMeshesRef.current) {
      m.visible = showWireColliders;
    }
  }, [showWireColliders]);

  useEffect(() => {
    if (cameraPresetSignal.seq > 0 && cameraPresetHandlerRef.current) {
      cameraPresetHandlerRef.current(cameraPresetSignal.preset);
    }
  }, [cameraPresetSignal]);

  // Keyboard bindings for Play Mode
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      const code = e.code;
      if (
        modeRef.current === 'play' &&
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)
      ) {
        e.preventDefault();
      }
      if (code === 'Space' && !keysRef.current.has('Space')) {
        jumpQueuedRef.current = true;
      }
      if (code === 'KeyR' && modeRef.current === 'play') {
        restartGameRef.current?.();
      }
      keysRef.current.add(code);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  const triggerJump = useCallback(() => {
    jumpQueuedRef.current = true;
  }, []);

  const handleRestart = useCallback(() => {
    restartGameRef.current?.();
  }, []);

  useEffect(() => {
    const container = mountRef.current;
    if (!container || !parsedWorld) return;

    setWebglError(null);
    colliderMeshesRef.current = [];

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError('WebGL no está disponible en este navegador para previsualizar 3D.');
      return;
    }

    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const glRendererStr = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
    const isSoftwareGl = /(SwiftShader|llvmpipe|Software Rasterizer)/i.test(glRendererStr);

    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth || 640, container.clientHeight || 420);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const atmo = sanitizeAtmosphereColors(
      parsedWorld.skyTopColor,
      parsedWorld.skyHorizonColor,
      parsedWorld.groundColor
    );

    const skyDome = createSkyDome(atmo.top, atmo.horizon, atmo.ground);
    scene.add(skyDome.mesh);

    // Light distance haze only so foreground/midground stay sharp
    const clampedFog = Math.min(0.0024, Math.max(0.0008, parsedWorld.fogDensity * 0.25));
    scene.fog = new THREE.FogExp2(atmo.horizon.getHex(), clampedFog);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.65;

    const procTex = createProceduralSurfaceTextures();

    const camera = new THREE.PerspectiveCamera(
      52,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.1,
      360
    );

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.minDistance = 2.0;
    controls.maxDistance = 130;

    const geometriesToDispose: THREE.BufferGeometry[] = [skyDome.geometry];
    const materialsToDispose: THREE.Material[] = [skyDome.material];

    const animatedRigs: Array<{ obj: THREE.Object3D; basePos: THREE.Vector3; baseRotY: number }> =
      [];
    const animatedSpinners: Array<{ obj: THREE.Object3D; baseY: number; speed: number }> = [];
    const playerLimbs: Array<{ obj: THREE.Object3D; phase: number; isArm: boolean }> = [];

    const solidPlatforms: SolidPlatform[] = [];
    const collectibles: CollectibleEntity[] = [];
    const hazards: HazardEntity[] = [];
    const sceneRefs: {
      playerObj: THREE.Object3D | null;
      playerVisualRig: THREE.Object3D | null;
      playerSpawn: THREE.Vector3;
      goalObj: THREE.Object3D | null;
      godotCamWorldPos: THREE.Vector3 | null;
      godotCamTarget: THREE.Vector3 | null;
    } = {
      playerObj: null,
      playerVisualRig: null,
      playerSpawn: new THREE.Vector3(0, 1.5, 0),
      goalObj: null,
      godotCamWorldPos: null,
      godotCamTarget: null,
    };

    const colliderMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      wireframe: true,
      transparent: true,
      opacity: 0.55,
    });
    materialsToDispose.push(colliderMat);

    const buildThreeNode = (
      node: Parsed3DNode,
      parentThree: THREE.Object3D,
      inheritedRole: Parsed3DNode['role']
    ): THREE.Object3D => {
      const isRootEntityLocked =
        inheritedRole === 'player' ||
        inheritedRole === 'hazard' ||
        inheritedRole === 'collectible' ||
        inheritedRole === 'goal';
      const effectiveRole = isRootEntityLocked
        ? inheritedRole
        : node.role !== 'none'
          ? node.role
          : inheritedRole;
      let obj: THREE.Object3D;

      if (node.mesh) {
        const geo = buildGeometry(node.mesh);
        geometriesToDispose.push(geo);

        const mDef = node.material;
        const albedo = mDef ? toThreeColor(mDef.albedo) : new THREE.Color(0.68, 0.74, 0.82);
        const metalness = mDef ? mDef.metallic : 0.14;
        const roughness = mDef ? mDef.roughness : 0.48;

        const isTerrain = effectiveRole === 'solid' || node.mesh.kind === 'plane';
        const isShaderSurface = Boolean(mDef?.isShader);

        const mat = new THREE.MeshStandardMaterial({
          color: albedo,
          metalness,
          roughness: isTerrain ? Math.max(0.58, roughness) : roughness,
          bumpMap: isTerrain
            ? procTex.stoneBump
            : metalness >= 0.4
              ? procTex.metalBump
              : undefined,
          bumpScale: isTerrain ? 0.035 : 0.015,
          emissive: isShaderSurface
            ? albedo
            : mDef?.emission
              ? toThreeColor(mDef.emission)
              : new THREE.Color(0x000000),
          emissiveMap: isShaderSurface ? procTex.gridEmissive : undefined,
          emissiveIntensity: isShaderSurface
            ? 0.9
            : mDef?.emission
              ? Math.min(1.6, mDef.emissionEnergy)
              : 0,
        });
        materialsToDispose.push(mat);

        const mesh = new THREE.Mesh(geo, mat);
        mesh.castShadow = node.mesh.kind !== 'plane';
        mesh.receiveShadow = true;
        obj = mesh;
      } else if (node.light) {
        if (node.light.kind === 'directional') {
          // Use clean natural sunlight balance so pink/magenta lights don't wash out textures
          const rawL = toThreeColor(node.light.color);
          const hsl = { h: 0, s: 0, l: 0 };
          rawL.getHSL(hsl);
          const cleanKey =
            hsl.s > 0.45 && (hsl.h > 0.78 || hsl.h < 0.08)
              ? new THREE.Color(0xfff4e0)
              : rawL.clone().lerp(new THREE.Color(0xffffff), 0.35);

          const dl = new THREE.DirectionalLight(cleanKey, Math.min(2.6, Math.max(1.5, node.light.energy)));
          dl.castShadow = true;
          dl.shadow.mapSize.set(isSoftwareGl ? 1024 : 2048, isSoftwareGl ? 1024 : 2048);
          dl.shadow.bias = -0.0005;
          dl.shadow.normalBias = 0.025;
          dl.shadow.camera.near = 0.5;
          dl.shadow.camera.far = 110;
          dl.shadow.camera.left = -35;
          dl.shadow.camera.right = 35;
          dl.shadow.camera.top = 35;
          dl.shadow.camera.bottom = -35;
          obj = dl;
        } else {
          const pl = new THREE.PointLight(
            toThreeColor(node.light.color),
            Math.min(16, node.light.energy * 3.0),
            Math.max(12, node.light.range * 1.8)
          );
          obj = pl;
        }
      } else {
        obj = new THREE.Group();
      }

      obj.name = node.name;
      applyNodeTransform(obj, node);
      parentThree.add(obj);

      if (node.collider) {
        const cGeo = buildColliderGeometry(node.collider);
        geometriesToDispose.push(cGeo);
        const cMesh = new THREE.Mesh(cGeo, colliderMat);
        cMesh.visible = showCollidersRef.current;
        obj.add(cMesh);
        colliderMeshesRef.current.push(cMesh);
      }

      // Capture top-level gameplay objects (never duplicate children of same entity)
      if (effectiveRole === 'player' && inheritedRole === 'none' && !sceneRefs.playerObj) {
        sceneRefs.playerObj = obj;
      } else if (effectiveRole === 'collectible' && inheritedRole === 'none') {
        collectibles.push({
          obj,
          basePos: obj.position.clone(),
          collected: false,
        });
      } else if (effectiveRole === 'hazard' && inheritedRole === 'none') {
        hazards.push({
          obj,
          basePos: obj.position.clone(),
          phase: hazards.length * 1.7,
          amplitude: 3.4,
        });
      } else if (effectiveRole === 'goal' && inheritedRole === 'none' && !sceneRefs.goalObj) {
        sceneRefs.goalObj = obj;
      }

      if (node.isVisualRig) {
        if (effectiveRole === 'player' && !sceneRefs.playerVisualRig && sceneRefs.playerObj) {
          sceneRefs.playerVisualRig = obj;
        }
        animatedRigs.push({
          obj,
          basePos: obj.position.clone(),
          baseRotY: obj.rotation.y,
        });
      }

      const low = node.name.toLowerCase();
      if (
        effectiveRole === 'player' &&
        /(leftarm|left_arm|rightarm|right_arm|leftleg|left_leg|rightleg|right_leg|thigh|shoulder)/.test(
          low
        )
      ) {
        const isArm = /(arm|shoulder)/.test(low);
        const phase = /(left.*leg|left.*thigh|right.*arm|right.*shoulder)/.test(low) ? 0 : Math.PI;
        playerLimbs.push({ obj, phase, isArm });
      }
      if (
        ((effectiveRole === 'collectible' && inheritedRole === 'none') ||
          /(crystal|gem|coin|orb|portal|ring|beacon|star|artifact|rotor|relic)/.test(low)) &&
        effectiveRole !== 'hazard' &&
        effectiveRole !== 'player' &&
        !node.isCamera
      ) {
        animatedSpinners.push({ obj, baseY: obj.position.y, speed: 1.5 });
      }

      for (const child of node.children) {
        buildThreeNode(child, obj, effectiveRole);
      }

      if (node.isCamera) {
        obj.updateWorldMatrix(true, false);
        const worldPos = new THREE.Vector3();
        const worldQuat = new THREE.Quaternion();
        obj.getWorldPosition(worldPos);
        obj.getWorldQuaternion(worldQuat);
        const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(worldQuat);
        sceneRefs.godotCamWorldPos = worldPos;
        sceneRefs.godotCamTarget = worldPos.clone().add(forward.multiplyScalar(6));
      }

      return obj;
    };

    const worldGroup = new THREE.Group();
    scene.add(worldGroup);
    buildThreeNode(parsedWorld.root, worldGroup, 'none');

    // Compute world-space colliders for StaticBody3D platforms after hierarchy matrices update
    worldGroup.updateMatrixWorld(true);
    const collectSolidColliders = (node: Parsed3DNode, threeObj: THREE.Object3D, inSolid: boolean) => {
      const solidHere = inSolid || node.godotType === 'StaticBody3D';
      if (solidHere && (node.collider || node.mesh)) {
        const wp = new THREE.Vector3();
        const ws = new THREE.Vector3();
        threeObj.getWorldPosition(wp);
        threeObj.getWorldScale(ws);

        if (node.collider?.kind === 'cylinder') {
          const r = (node.collider.radius ?? 1) * Math.max(ws.x, ws.z);
          const h = (node.collider.height ?? 1) * ws.y;
          solidPlatforms.push({
            kind: 'cylinder',
            cx: wp.x,
            cy: wp.y,
            cz: wp.z,
            hx: r,
            hy: h * 0.5,
            hz: r,
            radius: r,
          });
        } else if (node.collider?.kind === 'box') {
          const [bx, by, bz] = node.collider.size ?? [1, 1, 1];
          solidPlatforms.push({
            kind: 'box',
            cx: wp.x,
            cy: wp.y,
            cz: wp.z,
            hx: (bx * ws.x) * 0.5,
            hy: (by * ws.y) * 0.5,
            hz: (bz * ws.z) * 0.5,
            radius: Math.max(bx, bz) * 0.5,
          });
        } else if (node.mesh?.kind === 'cylinder') {
          const r = Math.max(node.mesh.topRadius ?? 1, node.mesh.bottomRadius ?? 1) * Math.max(ws.x, ws.z);
          const h = (node.mesh.height ?? 1) * ws.y;
          solidPlatforms.push({
            kind: 'cylinder',
            cx: wp.x,
            cy: wp.y,
            cz: wp.z,
            hx: r,
            hy: h * 0.5,
            hz: r,
            radius: r,
          });
        } else if (node.mesh?.kind === 'box' || node.mesh?.kind === 'plane') {
          const [bx, by, bz] = node.mesh.size ?? [1, 0.5, 1];
          solidPlatforms.push({
            kind: 'box',
            cx: wp.x,
            cy: wp.y,
            cz: wp.z,
            hx: (bx * ws.x) * 0.5,
            hy: Math.max(0.1, (by * ws.y) * 0.5),
            hz: (bz * ws.z) * 0.5,
            radius: Math.max(bx, bz) * 0.5,
          });
        }
      }
      for (let i = 0; i < node.children.length; i++) {
        const childThree = threeObj.children[i];
        if (childThree) {
          collectSolidColliders(node.children[i], childThree, solidHere);
        }
      }
    };
    collectSolidColliders(parsedWorld.root, worldGroup.children[0], false);

    // Ensure crisp studio fill lighting
    const hemi = new THREE.HemisphereLight(
      atmo.horizon.clone().lerp(new THREE.Color(0xe0f2fe), 0.45),
      atmo.ground.clone().lerp(new THREE.Color(0x1e293b), 0.35),
      0.85
    );
    scene.add(hemi);

    if (parsedWorld.lightCount === 0) {
      const keyLight = new THREE.DirectionalLight(0xfff6ea, 2.2);
      keyLight.position.set(14, 22, 16);
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(isSoftwareGl ? 1024 : 2048, isSoftwareGl ? 1024 : 2048);
      scene.add(keyLight);
    }

    // World bounds
    const box = new THREE.Box3().setFromObject(worldGroup);
    const center = new THREE.Vector3();
    const size = new THREE.Vector3();
    if (!box.isEmpty()) {
      box.getCenter(center);
      box.getSize(size);
    } else {
      center.set(0, 1, 0);
      size.set(8, 4, 8);
    }
    const radius = Math.max(3, Math.min(45, size.length() * 0.45));
    const voidFloorY = (!box.isEmpty() ? box.min.y : -4) - 8;

    // Initialize player spawn, exact feet-to-origin offset, & Play Mode availability
    let playerFeetOffset = 0.8;
    const hasPlayablePlayer = Boolean(sceneRefs.playerObj) && solidPlatforms.length > 0;
    if (sceneRefs.playerObj) {
      sceneRefs.playerSpawn = sceneRefs.playerObj.position.clone();
      const pBox = new THREE.Box3();
      const tmpBox = new THREE.Box3();
      sceneRefs.playerObj.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const mesh = child as THREE.Mesh;
          if (mesh.material === colliderMat) return;
          tmpBox.setFromObject(mesh);
          if (!tmpBox.isEmpty()) pBox.union(tmpBox);
        }
      });
      const pWorldPos = new THREE.Vector3();
      sceneRefs.playerObj.getWorldPosition(pWorldPos);
      if (!pBox.isEmpty()) {
        playerFeetOffset = Math.max(0, Math.min(1.6, pWorldPos.y - pBox.min.y));
      }
    }

    let playHp = 3;
    let playCollected = 0;
    let playOutcome: GameOutcome = 'playing';
    let invulnTimer = 0;
    const playerVel = new THREE.Vector3(0, 0, 0);
    let playerOnGround = true;

    const pushHudState = () => {
      setHud({
        hp: playHp,
        maxHp: 3,
        collected: playCollected,
        totalCollectibles: collectibles.length,
        outcome: playOutcome,
        hasPlayer: hasPlayablePlayer,
      });
    };

    const resetPlayState = () => {
      playHp = 3;
      playCollected = 0;
      playOutcome = 'playing';
      invulnTimer = 0;
      playerVel.set(0, 0, 0);
      playerOnGround = true;
      if (sceneRefs.playerObj) {
        sceneRefs.playerObj.position.copy(sceneRefs.playerSpawn);
        sceneRefs.playerObj.rotation.set(0, 0, 0);
        sceneRefs.playerObj.visible = true;
      }
      for (const c of collectibles) {
        c.collected = false;
        c.obj.visible = true;
      }
      pushHudState();
    };
    restartGameRef.current = resetPlayState;
    pushHudState();

    // Subtle ocean / lower reference surface far below level so world feels grounded
    const seaGeo = new THREE.PlaneGeometry(340, 340);
    seaGeo.rotateX(-Math.PI / 2);
    const seaMat = new THREE.MeshStandardMaterial({
      color: atmo.top.clone().lerp(new THREE.Color(0x0f172a), 0.55),
      roughness: 0.72,
      metalness: 0.18,
      transparent: true,
      opacity: 0.85,
    });
    geometriesToDispose.push(seaGeo);
    materialsToDispose.push(seaMat);
    const seaMesh = new THREE.Mesh(seaGeo, seaMat);
    seaMesh.position.set(center.x, voidFloorY + 3.5, center.z);
    seaMesh.receiveShadow = true;
    scene.add(seaMesh);

    const desiredPos = new THREE.Vector3();
    const desiredTarget = new THREE.Vector3();
    let transitioning = false;

    const computePresetPose = (preset: CameraPreset) => {
      if (preset === 'godot' && sceneRefs.godotCamWorldPos && sceneRefs.godotCamTarget) {
        desiredPos.copy(sceneRefs.godotCamWorldPos);
        desiredTarget.copy(sceneRefs.godotCamTarget);
      } else if (preset === 'top') {
        desiredTarget.copy(center);
        desiredPos.set(center.x, center.y + radius * 1.8, center.z + radius * 0.35);
      } else if (preset === 'front') {
        desiredTarget.copy(center);
        desiredPos.set(center.x, center.y + radius * 0.45, center.z + radius * 1.45);
      } else if (hasPlayablePlayer && sceneRefs.playerObj) {
        desiredTarget.copy(sceneRefs.playerObj.position).add(new THREE.Vector3(0, 1.0, 0));
        desiredPos.copy(sceneRefs.playerObj.position).add(new THREE.Vector3(0, 5.2, 9.5));
      } else {
        desiredTarget.copy(center);
        desiredPos.set(
          center.x + radius * 1.1,
          center.y + radius * 0.72,
          center.z + radius * 1.25
        );
      }
    };

    computePresetPose(hasPlayablePlayer && modeRef.current === 'play' ? 'orbit' : 'orbit');
    camera.position.copy(desiredPos);
    controls.target.copy(desiredTarget);
    controls.update();

    cameraPresetHandlerRef.current = (preset: CameraPreset) => {
      computePresetPose(preset);
      transitioning = true;
    };

    const stopTransition = () => {
      transitioning = false;
    };
    controls.addEventListener('start', stopTransition);

    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    const prevPlayerPos = new THREE.Vector3();

    const findSupportY = (px: number, py: number, pz: number, feetOffset = 0.8): number | null => {
      let bestTop: number | null = null;
      const footY = py - feetOffset;
      for (const p of solidPlatforms) {
        const topY = p.cy + p.hy;
        if (footY < topY - 1.35) continue; // below underside of platform
        if (p.kind === 'cylinder') {
          const dx = px - p.cx;
          const dz = pz - p.cz;
          if (dx * dx + dz * dz <= (p.radius + 0.35) * (p.radius + 0.35)) {
            if (bestTop === null || topY > bestTop) bestTop = topY;
          }
        } else {
          if (
            Math.abs(px - p.cx) <= p.hx + 0.35 &&
            Math.abs(pz - p.cz) <= p.hz + 0.35
          ) {
            if (bestTop === null || topY > bestTop) bestTop = topY;
          }
        }
      }
      return bestTop;
    };

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      const delta = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      elapsed += delta;

      const pObj = sceneRefs.playerObj;
      const playingPhysics = hasPlayablePlayer && modeRef.current === 'play' && pObj !== null;

      // Update hazards patrol & collectibles spin
      if (animPlayingRef.current || playingPhysics) {
        for (const sp of animatedSpinners) {
          sp.obj.rotation.y += delta * sp.speed;
          sp.obj.position.y = sp.baseY + Math.sin(elapsed * 2.5) * 0.1;
        }
        for (const hz of hazards) {
          hz.obj.position.x =
            hz.basePos.x + Math.sin(elapsed * 1.6 + hz.phase) * hz.amplitude;
        }
      }

      if (playingPhysics && pObj) {
        if (playOutcome === 'playing') {
          prevPlayerPos.copy(pObj.position);

          // Combine keyboard + touch joystick input relative to camera yaw
          const keys = keysRef.current;
          let inX = joystickVecRef.current.x;
          let inZ = joystickVecRef.current.y;
          if (keys.has('KeyA') || keys.has('ArrowLeft')) inX -= 1;
          if (keys.has('KeyD') || keys.has('ArrowRight')) inX += 1;
          if (keys.has('KeyW') || keys.has('ArrowUp')) inZ -= 1;
          if (keys.has('KeyS') || keys.has('ArrowDown')) inZ += 1;

          const mag = Math.hypot(inX, inZ);
          if (mag > 1) {
            inX /= mag;
            inZ /= mag;
          }

          // Camera horizontal forward & right vectors
          const camFwd = new THREE.Vector3();
          camera.getWorldDirection(camFwd);
          camFwd.y = 0;
          if (camFwd.lengthSq() < 0.0001) camFwd.set(0, 0, -1);
          camFwd.normalize();
          const camRight = new THREE.Vector3().crossVectors(camFwd, new THREE.Vector3(0, 1, 0)).normalize();

          const moveDir = new THREE.Vector3()
            .addScaledVector(camRight, inX)
            .addScaledVector(camFwd, -inZ);

          const moveSpeed = 10.5;
          const targetVx = moveDir.x * moveSpeed;
          const targetVz = moveDir.z * moveSpeed;
          playerVel.x = THREE.MathUtils.damp(playerVel.x, targetVx, 12, delta);
          playerVel.z = THREE.MathUtils.damp(playerVel.z, targetVz, 12, delta);

          if (jumpQueuedRef.current && playerOnGround) {
            playerVel.y = 10.8;
            playerOnGround = false;
          }
          jumpQueuedRef.current = false;

          playerVel.y -= 24.0 * delta;

          pObj.position.x += playerVel.x * delta;
          pObj.position.z += playerVel.z * delta;
          pObj.position.y += playerVel.y * delta;

          // Resolve vertical landing against parsed StaticBody3D surfaces
          const supportY = findSupportY(
            pObj.position.x,
            pObj.position.y,
            pObj.position.z,
            playerFeetOffset
          );
          if (
            supportY !== null &&
            pObj.position.y - playerFeetOffset <= supportY + 0.06 &&
            playerVel.y <= 0
          ) {
            pObj.position.y = supportY + playerFeetOffset;
            playerVel.y = 0;
            playerOnGround = true;
          } else {
            playerOnGround = false;
          }

          // Face movement direction smoothly
          const horizSpeed = Math.hypot(playerVel.x, playerVel.z);
          if (horizSpeed > 0.35) {
            const desiredYaw = Math.atan2(playerVel.x, playerVel.z);
            let diff = desiredYaw - pObj.rotation.y;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            pObj.rotation.y += diff * Math.min(1, delta * 12);
          }

          // Animate articulated limbs while running/jumping
          for (const limb of playerLimbs) {
            const amp = !playerOnGround ? 0.55 : Math.min(0.85, horizSpeed * 0.085);
            const freq = !playerOnGround ? 2.5 : 10.5;
            limb.obj.rotation.x = Math.sin(elapsed * freq + limb.phase) * amp;
          }

          // Invulnerability blink
          if (invulnTimer > 0) {
            invulnTimer = Math.max(0, invulnTimer - delta);
            pObj.visible = Math.floor(elapsed * 16) % 2 === 0;
            if (invulnTimer === 0) pObj.visible = true;
          }

          // Fall out of bounds
          if (pObj.position.y < voidFloorY) {
            playHp = Math.max(0, playHp - 1);
            if (playHp <= 0) {
              playOutcome = 'lost';
            } else {
              pObj.position.copy(sceneRefs.playerSpawn);
              playerVel.set(0, 0, 0);
              invulnTimer = 1.4;
            }
            pushHudState();
          }

          // Collectible pickups & Goal & Hazards (account for torso height when origin is at feet)
          const pWorld = new THREE.Vector3();
          const tWorld = new THREE.Vector3();
          pObj.getWorldPosition(pWorld);
          const pMidY = pWorld.y + (playerFeetOffset < 0.35 ? 0.75 : 0);

          for (const c of collectibles) {
            if (c.collected) continue;
            c.obj.getWorldPosition(tWorld);
            const horiz = Math.hypot(pWorld.x - tWorld.x, pWorld.z - tWorld.z);
            if (horiz < 1.55 && Math.abs(pMidY - tWorld.y) < 1.85) {
              c.collected = true;
              c.obj.visible = false;
              playCollected++;
              pushHudState();
            }
          }

          // Hazard hits
          if (invulnTimer <= 0) {
            for (const hz of hazards) {
              hz.obj.getWorldPosition(tWorld);
              const horiz = Math.hypot(pWorld.x - tWorld.x, pWorld.z - tWorld.z);
              const vertDiff = Math.abs(pWorld.y - tWorld.y);
              if (horiz < 1.35 && vertDiff < 1.75) {
                playHp = Math.max(0, playHp - 1);
                invulnTimer = 1.5;
                playerVel.y = 6.5;
                if (playHp <= 0) {
                  playOutcome = 'lost';
                }
                pushHudState();
                break;
              }
            }
          }

          // Goal portal check
          if (sceneRefs.goalObj) {
            sceneRefs.goalObj.getWorldPosition(tWorld);
            const horiz = Math.hypot(pWorld.x - tWorld.x, pWorld.z - tWorld.z);
            if (horiz < 2.25 && Math.abs(pMidY - tWorld.y) < 2.6) {
              playOutcome = 'won';
              pushHudState();
            }
          }

          // Smooth third-person follow camera keeping user orbit offset!
          const deltaMove = new THREE.Vector3().subVectors(pObj.position, prevPlayerPos);
          camera.position.add(deltaMove);
          controls.target.copy(pObj.position).add(new THREE.Vector3(0, 1.0, 0));
        }
      } else if (animPlayingRef.current) {
        // Inspection idle animation
        for (const rig of animatedRigs) {
          rig.obj.position.y = rig.basePos.y + Math.sin(elapsed * 2.6) * 0.03;
          rig.obj.rotation.y = rig.baseRotY + Math.sin(elapsed * 1.1) * 0.14;
        }
        for (const limb of playerLimbs) {
          limb.obj.rotation.x = Math.sin(elapsed * 3.8 + limb.phase) * 0.25;
        }
      }

      if (transitioning) {
        camera.position.x = THREE.MathUtils.damp(camera.position.x, desiredPos.x, 7, delta);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, desiredPos.y, 7, delta);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, desiredPos.z, 7, delta);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, desiredTarget.x, 7, delta);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, desiredTarget.y, 7, delta);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, desiredTarget.z, 7, delta);
        if (camera.position.distanceTo(desiredPos) < 0.04) {
          transitioning = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', stopTransition);
      controls.dispose();
      cameraPresetHandlerRef.current = null;
      restartGameRef.current = null;
      for (const t of procTex.textures) t.dispose();
      for (const g of geometriesToDispose) g.dispose();
      for (const m of materialsToDispose) m.dispose();
      envRT.dispose();
      pmrem.dispose();
      renderer.dispose();
    };
  }, [parsedWorld]);

  if (!parsedWorld) return null;

  // Virtual joystick touch/pointer handlers
  const handleJoyDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    joyOriginRef.current = {
      x: rect.left + rect.width * 0.5,
      y: rect.top + rect.height * 0.5,
    };
    updateJoyFromClient(e.clientX, e.clientY);
  };

  const updateJoyFromClient = (cx: number, cy: number) => {
    const origin = joyOriginRef.current;
    if (!origin) return;
    const maxR = 34;
    let dx = cx - origin.x;
    let dy = cy - origin.y;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setJoyKnob({ x: dx, y: dy });
    joystickVecRef.current = { x: dx / maxR, y: dy / maxR };
  };

  const handleJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!joyOriginRef.current) return;
    updateJoyFromClient(e.clientX, e.clientY);
  };

  const handleJoyUp = () => {
    joyOriginRef.current = null;
    setJoyKnob({ x: 0, y: 0 });
    joystickVecRef.current = { x: 0, y: 0 };
  };

  return (
    <div className="border border-slate-200 dark:border-slate-800 rounded-lg bg-slate-950 overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-800 bg-slate-900 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <Box className="w-4 h-4 text-sky-400 shrink-0" />
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-slate-100 truncate">
              Preview 3D interactivo {title ? `· ${title}` : ''}
            </h3>
            <p className="text-[11px] text-slate-400 font-mono truncate">
              {parsedWorld.scenePath} · {parsedWorld.meshCount} mallas · {parsedWorld.lightCount} luces · {parsedWorld.colliderCount} colisiones
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hud.hasPlayer && (
            <div className="inline-flex rounded-md border border-slate-700 overflow-hidden">
              <button
                type="button"
                onClick={() => setMode('play')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium whitespace-nowrap ${
                  mode === 'play'
                    ? 'bg-sky-600 text-white'
                    : 'bg-slate-950 text-slate-300 hover:bg-slate-800'
                }`}
              >
                <Gamepad2 className="w-3.5 h-3.5" />
                Jugar 3D
              </button>
              <button
                type="button"
                onClick={() => setMode('inspect')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium whitespace-nowrap ${
                  mode === 'inspect'
                    ? 'bg-slate-700 text-white'
                    : 'bg-slate-950 text-slate-300 hover:bg-slate-800'
                }`}
              >
                <Orbit className="w-3.5 h-3.5" />
                Inspeccionar
              </button>
            </div>
          )}

          {availableScenes.length > 1 && (
            <select
              value={selectedScene}
              onChange={(e) => setSelectedScene(e.target.value)}
              aria-label="Seleccionar escena 3D"
              className="px-2.5 py-1.5 text-xs font-mono bg-slate-950 text-slate-200 border border-slate-700 rounded-md focus:outline-none focus:ring-1 focus:ring-sky-500"
            >
              {availableScenes.map((sp) => (
                <option key={sp} value={sp}>
                  {sp}
                </option>
              ))}
            </select>
          )}

          {(!hud.hasPlayer || mode === 'inspect') && (
            <button
              type="button"
              onClick={() => setIsPlayingAnim((p) => !p)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-100 rounded-md transition-colors whitespace-nowrap"
            >
              {isPlayingAnim ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {isPlayingAnim ? 'Pausar rig' : 'Animar rig'}
            </button>
          )}
        </div>
      </div>

      <div
        tabIndex={0}
        className="relative h-[420px] sm:h-[480px] w-full bg-slate-950 focus:outline-none select-none"
      >
        {webglError ? (
          <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-xs text-red-400">
            {webglError}
          </div>
        ) : (
          <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />
        )}

        {/* Solid in-game HUD overlay when in Play Mode */}
        {hud.hasPlayer && mode === 'play' && (
          <>
            <div className="absolute top-3 left-3 z-10 flex flex-wrap items-center gap-2">
              <div className="px-2.5 py-1.5 bg-slate-900 border border-slate-700 rounded-md flex items-center gap-1.5 text-xs text-slate-100">
                <Heart className="w-3.5 h-3.5 text-rose-400" />
                <span className="font-mono font-semibold tabular-nums">
                  {hud.hp}/{hud.maxHp}
                </span>
              </div>
              {hud.totalCollectibles > 0 && (
                <div className="px-2.5 py-1.5 bg-slate-900 border border-slate-700 rounded-md flex items-center gap-1.5 text-xs text-slate-100">
                  <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                  <span className="font-mono font-semibold tabular-nums">
                    {hud.collected}/{hud.totalCollectibles}
                  </span>
                </div>
              )}
              <button
                type="button"
                onClick={handleRestart}
                className="px-2.5 py-1.5 bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded-md inline-flex items-center gap-1 text-xs text-slate-200"
              >
                <RotateCcw className="w-3 h-3" />
                Reiniciar
              </button>
            </div>

            <div className="hidden sm:block absolute top-3 right-3 z-10 px-2.5 py-1.5 bg-slate-900 border border-slate-700 rounded-md text-[11px] text-slate-300 font-mono">
              WASD/Flechas mover · Espacio saltar · Arrastrar cámara
            </div>

            {/* Virtual Joystick (bottom-left) */}
            <div
              onPointerDown={handleJoyDown}
              onPointerMove={handleJoyMove}
              onPointerUp={handleJoyUp}
              onPointerCancel={handleJoyUp}
              className="absolute bottom-4 left-4 z-10 w-24 h-24 rounded-full bg-slate-900 border-2 border-slate-600 flex items-center justify-center touch-none cursor-pointer"
              aria-label="Joystick de movimiento 3D"
            >
              <div
                className="w-10 h-10 rounded-full bg-sky-500 border-2 border-white shadow"
                style={{
                  transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)`,
                }}
              />
            </div>

            {/* Virtual Jump Button (bottom-right) */}
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                triggerJump();
              }}
              className="absolute bottom-5 right-5 z-10 w-20 h-20 rounded-full bg-emerald-600 active:bg-emerald-500 border-2 border-white text-white font-semibold text-xs shadow-lg touch-none flex items-center justify-center"
            >
              SALTAR
            </button>

            {/* Win / Loss overlay */}
            {hud.outcome !== 'playing' && (
              <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-950/80 p-6">
                <div className="bg-slate-900 border border-slate-700 rounded-lg p-6 max-w-xs w-full text-center space-y-3">
                  <Trophy
                    className={`w-8 h-8 mx-auto ${
                      hud.outcome === 'won' ? 'text-amber-400' : 'text-rose-400'
                    }`}
                  />
                  <div className="text-base font-bold text-slate-100">
                    {hud.outcome === 'won' ? '¡Meta alcanzada!' : 'Derrota en la prueba 3D'}
                  </div>
                  <div className="text-xs text-slate-300">
                    {hud.totalCollectibles > 0
                      ? `Objetos recogidos: ${hud.collected}/${hud.totalCollectibles}`
                      : 'Prueba interactiva completada'}
                  </div>
                  <button
                    type="button"
                    onClick={handleRestart}
                    className="w-full py-2 px-4 bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium rounded-md"
                  >
                    Jugar de nuevo
                  </button>
                </div>
              </div>
            )}
          </>
        )}

        {/* Solid camera/collider dock when inspecting OR when scene has no playable Player */}
        {(!hud.hasPlayer || mode === 'inspect') && (
          <div className="absolute bottom-3 left-3 z-10 bg-slate-900 border border-slate-700 rounded-md text-slate-200 shadow-lg max-w-[92vw]">
            <div className="px-2.5 py-1.5 flex items-center justify-between gap-3">
              <span className="text-[11px] font-medium text-slate-300">
                Arrastra para orbitar · Rueda para zoom
              </span>
              <button
                type="button"
                onClick={() => setDockExpanded((e) => !e)}
                className="p-0.5 text-slate-400 hover:text-slate-100"
                aria-label={dockExpanded ? 'Contraer controles' : 'Expandir controles'}
              >
                {dockExpanded ? (
                  <ChevronDown className="w-3.5 h-3.5" />
                ) : (
                  <ChevronUp className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
            {dockExpanded && (
              <div className="px-2.5 pb-2 pt-1 border-t border-slate-800 flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setCameraPresetSignal((s) => ({ preset: 'orbit', seq: s.seq + 1 }))
                  }
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] bg-slate-800 hover:bg-slate-700 rounded text-slate-200 whitespace-nowrap"
                >
                  <RotateCcw className="w-3 h-3" />
                  Orbital
                </button>
                {parsedWorld.hasCamera && (
                  <button
                    type="button"
                    onClick={() =>
                      setCameraPresetSignal((s) => ({ preset: 'godot', seq: s.seq + 1 }))
                    }
                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] bg-sky-700 hover:bg-sky-600 rounded text-white whitespace-nowrap"
                  >
                    <Camera className="w-3 h-3" />
                    Cámara Godot
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    setCameraPresetSignal((s) => ({ preset: 'front', seq: s.seq + 1 }))
                  }
                  className="px-2 py-1 text-[11px] bg-slate-800 hover:bg-slate-700 rounded text-slate-200 whitespace-nowrap"
                >
                  Frontal
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setCameraPresetSignal((s) => ({ preset: 'top', seq: s.seq + 1 }))
                  }
                  className="px-2 py-1 text-[11px] bg-slate-800 hover:bg-slate-700 rounded text-slate-200 whitespace-nowrap"
                >
                  Superior
                </button>
                {parsedWorld.colliderCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowWireColliders((v) => !v)}
                    className={`px-2 py-1 text-[11px] rounded whitespace-nowrap ${
                      showWireColliders
                        ? 'bg-emerald-700 text-white'
                        : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                    }`}
                  >
                    Colisiones 3D
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
