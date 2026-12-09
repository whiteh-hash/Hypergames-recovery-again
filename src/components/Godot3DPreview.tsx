import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Box, Camera, ChevronDown, ChevronUp, Pause, Play, RotateCcw } from 'lucide-react';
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

function toThreeColor(rgba: RgbaColor): THREE.Color {
  return new THREE.Color(rgba[0], rgba[1], rgba[2]);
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
      const geo = new THREE.BoxGeometry(w, 0.12, d);
      geo.translate(0, -0.06, 0);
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
  const [isPlaying, setIsPlaying] = useState(true);
  const [showWireColliders, setShowWireColliders] = useState(false);
  const [dockExpanded, setDockExpanded] = useState(true);
  const [cameraPresetSignal, setCameraPresetSignal] = useState<{
    preset: CameraPreset;
    seq: number;
  }>({ preset: 'orbit', seq: 0 });
  const [webglError, setWebglError] = useState<string | null>(null);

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
  const playingRef = useRef(isPlaying);
  playingRef.current = isPlaying;
  const showCollidersRef = useRef(showWireColliders);
  showCollidersRef.current = showWireColliders;
  const colliderMeshesRef = useRef<THREE.Mesh[]>([]);
  const cameraPresetHandlerRef = useRef<((preset: CameraPreset) => void) | null>(null);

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
    renderer.setSize(container.clientWidth || 640, container.clientHeight || 380);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const skyCol = toThreeColor(parsedWorld.skyHorizonColor);
    const bgCol = toThreeColor(parsedWorld.skyTopColor).lerp(skyCol, 0.35);
    scene.background = bgCol;
    scene.fog = new THREE.FogExp2(bgCol.getHex(), 0.012);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.55;

    const camera = new THREE.PerspectiveCamera(
      48,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.1,
      250
    );

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.minDistance = 1.5;
    controls.maxDistance = 110;

    // Track disposable resources
    const geometriesToDispose: THREE.BufferGeometry[] = [];
    const materialsToDispose: THREE.Material[] = [];

    const animatedRigs: Array<{ obj: THREE.Object3D; basePos: THREE.Vector3; baseRotY: number }> =
      [];
    const animatedSpinners: Array<{ obj: THREE.Object3D; baseY: number; speed: number }> = [];
    const animatedLimbs: Array<{ obj: THREE.Object3D; phase: number; axis: 'x' | 'z' }> = [];
    let godotCamWorldPos: THREE.Vector3 | null = null;
    let godotCamTarget: THREE.Vector3 | null = null;

    const colliderMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      wireframe: true,
      transparent: true,
      opacity: 0.55,
    });
    materialsToDispose.push(colliderMat);

    const buildThreeNode = (
      node: Parsed3DNode,
      parentThree: THREE.Object3D
    ): THREE.Object3D => {
      let obj: THREE.Object3D;

      if (node.mesh) {
        const geo = buildGeometry(node.mesh);
        geometriesToDispose.push(geo);

        const mDef = node.material;
        const albedo = mDef ? toThreeColor(mDef.albedo) : new THREE.Color(0.68, 0.75, 0.85);
        const mat = new THREE.MeshStandardMaterial({
          color: albedo,
          metallic: mDef ? mDef.metallic : 0.12,
          roughness: mDef ? mDef.roughness : 0.52,
          emissive: mDef?.emission ? toThreeColor(mDef.emission) : new THREE.Color(0x000000),
          emissiveIntensity: mDef?.emission ? mDef.emissionEnergy : 0,
        } as THREE.MeshStandardMaterialParameters);
        // Ensure Three.js metalness property is set cleanly
        mat.metalness = mDef ? mDef.metallic : 0.12;
        materialsToDispose.push(mat);

        const mesh = new THREE.Mesh(geo, mat);
        mesh.castShadow = node.mesh.kind !== 'plane';
        mesh.receiveShadow = true;
        obj = mesh;
      } else if (node.light) {
        const lCol = toThreeColor(node.light.color);
        if (node.light.kind === 'directional') {
          const dl = new THREE.DirectionalLight(lCol, Math.min(3.2, node.light.energy * 1.4));
          dl.castShadow = true;
          dl.shadow.mapSize.set(isSoftwareGl ? 1024 : 2048, isSoftwareGl ? 1024 : 2048);
          dl.shadow.camera.near = 0.5;
          dl.shadow.camera.far = 90;
          dl.shadow.camera.left = -25;
          dl.shadow.camera.right = 25;
          dl.shadow.camera.top = 25;
          dl.shadow.camera.bottom = -25;
          obj = dl;
        } else {
          const pl = new THREE.PointLight(
            lCol,
            Math.min(18, node.light.energy * 3.5),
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

      const low = node.name.toLowerCase();
      if (node.isVisualRig) {
        animatedRigs.push({
          obj,
          basePos: obj.position.clone(),
          baseRotY: obj.rotation.y,
        });
      }
      if (/(leftarm|left_arm|rightarm|right_arm|leftleg|left_leg|rightleg|right_leg)/.test(low)) {
        const phase = /(leftleg|left_leg|rightarm|right_arm)/.test(low) ? 0 : Math.PI;
        animatedLimbs.push({ obj, phase, axis: 'x' });
      }
      if (
        /(crystal|gem|coin|orb|portal|ring|beacon|star|artifact|rotor|drone)/.test(low) &&
        !node.isCamera
      ) {
        animatedSpinners.push({ obj, baseY: obj.position.y, speed: 1.4 });
      }

      for (const child of node.children) {
        buildThreeNode(child, obj);
      }

      if (node.isCamera) {
        obj.updateWorldMatrix(true, false);
        const worldPos = new THREE.Vector3();
        const worldQuat = new THREE.Quaternion();
        obj.getWorldPosition(worldPos);
        obj.getWorldQuaternion(worldQuat);
        const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(worldQuat);
        godotCamWorldPos = worldPos;
        godotCamTarget = worldPos.clone().add(forward.multiplyScalar(6));
      }

      return obj;
    };

    const worldGroup = new THREE.Group();
    scene.add(worldGroup);
    buildThreeNode(parsedWorld.root, worldGroup);

    // Ensure clean studio lighting even if scene light is sparse
    const hemi = new THREE.HemisphereLight(
      toThreeColor(parsedWorld.skyHorizonColor).lerp(new THREE.Color(0xdbeafe), 0.35),
      toThreeColor(parsedWorld.groundColor).lerp(new THREE.Color(0x1e293b), 0.4),
      0.75
    );
    scene.add(hemi);

    if (parsedWorld.lightCount === 0) {
      const keyLight = new THREE.DirectionalLight(0xfff1d6, 2.0);
      keyLight.position.set(10, 18, 12);
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(isSoftwareGl ? 1024 : 2048, isSoftwareGl ? 1024 : 2048);
      scene.add(keyLight);
    }

    // Compute world bounds for framing
    worldGroup.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(worldGroup);
    const center = new THREE.Vector3();
    const size = new THREE.Vector3();
    if (!box.isEmpty()) {
      box.getCenter(center);
      box.getSize(size);
    } else {
      center.set(0, 1, 0);
      size.set(6, 4, 6);
    }

    const radius = Math.max(2.5, size.length() * 0.55);

    // Subtle grounding grid below lowest geometry
    const floorY = !box.isEmpty() ? box.min.y - 0.02 : 0;
    const grid = new THREE.GridHelper(
      Math.max(24, Math.ceil(radius * 3)),
      24,
      0x475569,
      0x1e293b
    );
    grid.position.set(center.x, floorY, center.z);
    if (Array.isArray(grid.material)) {
      grid.material.forEach((m) => {
        m.transparent = true;
        m.opacity = 0.28;
        materialsToDispose.push(m);
      });
    } else {
      grid.material.transparent = true;
      grid.material.opacity = 0.28;
      materialsToDispose.push(grid.material);
    }
    geometriesToDispose.push(grid.geometry);
    scene.add(grid);

    const desiredPos = new THREE.Vector3();
    const desiredTarget = new THREE.Vector3();
    let transitioning = false;

    const computePresetPose = (preset: CameraPreset) => {
      if (preset === 'godot' && godotCamWorldPos && godotCamTarget) {
        desiredPos.copy(godotCamWorldPos);
        desiredTarget.copy(godotCamTarget);
      } else if (preset === 'top') {
        desiredTarget.copy(center);
        desiredPos.set(center.x, center.y + radius * 1.9, center.z + radius * 0.35);
      } else if (preset === 'front') {
        desiredTarget.copy(center);
        desiredPos.set(center.x, center.y + radius * 0.45, center.z + radius * 1.65);
      } else {
        desiredTarget.copy(center);
        desiredPos.set(
          center.x + radius * 1.15,
          center.y + radius * 0.78,
          center.z + radius * 1.35
        );
      }
    };

    computePresetPose('orbit');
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

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      const delta = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      if (playingRef.current) {
        elapsed += delta;
        for (const rig of animatedRigs) {
          rig.obj.position.y = rig.basePos.y + Math.sin(elapsed * 2.8) * 0.04;
          rig.obj.rotation.y = rig.baseRotY + Math.sin(elapsed * 1.1) * 0.14;
        }
        for (const limb of animatedLimbs) {
          limb.obj.rotation[limb.axis] = Math.sin(elapsed * 4.2 + limb.phase) * 0.28;
        }
        for (const sp of animatedSpinners) {
          sp.obj.rotation.y += delta * sp.speed;
          sp.obj.position.y = sp.baseY + Math.sin(elapsed * 2.5) * 0.12;
        }
      }

      if (transitioning) {
        camera.position.x = THREE.MathUtils.damp(camera.position.x, desiredPos.x, 7, delta);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, desiredPos.y, 7, delta);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, desiredPos.z, 7, delta);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, desiredTarget.x, 7, delta);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, desiredTarget.y, 7, delta);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, desiredTarget.z, 7, delta);
        if (camera.position.distanceTo(desiredPos) < 0.03) {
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
      for (const g of geometriesToDispose) g.dispose();
      for (const m of materialsToDispose) m.dispose();
      envRT.dispose();
      pmrem.dispose();
      renderer.dispose();
    };
  }, [parsedWorld]);

  if (!parsedWorld) return null;

  return (
    <div className="border border-slate-200 dark:border-slate-800 rounded-lg bg-slate-950 overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-800 bg-slate-900 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <Box className="w-4 h-4 text-sky-400 shrink-0" />
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-slate-100 truncate">
              Vista previa 3D interactiva {title ? `· ${title}` : ''}
            </h3>
            <p className="text-[11px] text-slate-400 font-mono truncate">
              {parsedWorld.scenePath} · {parsedWorld.meshCount} mallas · {parsedWorld.lightCount} luces · {parsedWorld.colliderCount} colisionadores
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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
          <button
            type="button"
            onClick={() => setIsPlaying((p) => !p)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-100 rounded-md transition-colors whitespace-nowrap"
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {isPlaying ? 'Pausar rig' : 'Animar rig'}
          </button>
        </div>
      </div>

      <div className="relative h-[380px] sm:h-[440px] w-full bg-slate-950">
        {webglError ? (
          <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-xs text-red-400">
            {webglError}
          </div>
        ) : (
          <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />
        )}

        {/* Solid, non-translucent bottom-left collapsible controls dock */}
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
      </div>
    </div>
  );
}
