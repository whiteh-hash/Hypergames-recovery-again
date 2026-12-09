export type Vec3 = [number, number, number];
export type RgbaColor = [number, number, number, number];

export interface ParsedMaterial3D {
  id: string;
  albedo: RgbaColor;
  metallic: number;
  roughness: number;
  emission?: RgbaColor;
  emissionEnergy: number;
  isShader: boolean;
}

export interface ParsedMeshDef {
  id: string;
  kind: 'box' | 'sphere' | 'capsule' | 'cylinder' | 'plane' | 'prism' | 'torus';
  size?: Vec3;
  radius?: number;
  topRadius?: number;
  bottomRadius?: number;
  height?: number;
  radialSegments?: number;
  innerRadius?: number;
  outerRadius?: number;
  materialId?: string;
}

export interface ParsedColliderDef {
  id: string;
  kind: 'box' | 'sphere' | 'capsule' | 'cylinder';
  size?: Vec3;
  radius?: number;
  height?: number;
}

export type GameplayRole = 'player' | 'solid' | 'collectible' | 'hazard' | 'goal' | 'none';

export interface Parsed3DNode {
  id: string;
  name: string;
  godotType: string;
  scenePath: string;
  role: GameplayRole;
  transformMatrix: number[] | null;
  position: Vec3;
  rotation: Vec3;
  scale: Vec3;
  mesh?: ParsedMeshDef;
  material?: ParsedMaterial3D;
  collider?: ParsedColliderDef;
  light?: {
    kind: 'directional' | 'omni' | 'spot';
    color: RgbaColor;
    energy: number;
    range: number;
  };
  isCamera: boolean;
  isVisualRig: boolean;
  children: Parsed3DNode[];
}

export interface Parsed3DWorld {
  scenePath: string;
  availableScenes: string[];
  root: Parsed3DNode;
  skyTopColor: RgbaColor;
  skyHorizonColor: RgbaColor;
  groundColor: RgbaColor;
  ambientColor: RgbaColor;
  fogDensity: number;
  meshCount: number;
  lightCount: number;
  colliderCount: number;
  hasCamera: boolean;
}

function parseColor(raw: string | undefined, fallback: RgbaColor): RgbaColor {
  if (!raw) return fallback;
  const m = /Color\(\s*([^)]+)\s*\)/.exec(raw);
  if (!m) return fallback;
  const nums = m[1].split(',').map((s) => Number.parseFloat(s.trim()));
  if (nums.length < 3 || nums.some((n) => Number.isNaN(n))) return fallback;
  return [
    Math.min(1, Math.max(0, nums[0])),
    Math.min(1, Math.max(0, nums[1])),
    Math.min(1, Math.max(0, nums[2])),
    nums.length >= 4 && !Number.isNaN(nums[3]) ? Math.min(1, Math.max(0, nums[3])) : 1,
  ];
}

function parseVec3(raw: string | undefined, fallback: Vec3): Vec3 {
  if (!raw) return fallback;
  const m = /Vector3\(\s*([^)]+)\s*\)/.exec(raw);
  if (!m) return fallback;
  const nums = m[1].split(',').map((s) => Number.parseFloat(s.trim()));
  if (nums.length < 3 || nums.some((n) => Number.isNaN(n))) return fallback;
  return [nums[0], nums[1], nums[2]];
}

function parseVec2(raw: string | undefined, fallback: [number, number]): [number, number] {
  if (!raw) return fallback;
  const m = /Vector2\(\s*([^)]+)\s*\)/.exec(raw);
  if (!m) return fallback;
  const nums = m[1].split(',').map((s) => Number.parseFloat(s.trim()));
  if (nums.length < 2 || nums.some((n) => Number.isNaN(n))) return fallback;
  return [nums[0], nums[1]];
}

function parseTransform3D(raw: string | undefined): number[] | null {
  if (!raw) return null;
  const m = /Transform3D\(\s*([^)]+)\s*\)/.exec(raw);
  if (!m) return null;
  const nums = m[1].split(',').map((s) => Number.parseFloat(s.trim()));
  if (nums.length < 12 || nums.some((n) => Number.isNaN(n))) return null;
  return nums.slice(0, 12);
}

function parseFloatVal(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const n = Number.parseFloat(raw.trim());
  return Number.isNaN(n) ? fallback : n;
}

function parseSubRef(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const m = /SubResource\("([^"]+)"\)/.exec(raw);
  return m?.[1];
}

function parseExtRef(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const m = /ExtResource\("([^"]+)"\)/.exec(raw);
  return m?.[1];
}

interface RawSection {
  header: string;
  attrs: Record<string, string>;
  props: Record<string, string>;
}

function parseHeaderAttrs(header: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const attrRe = /([a-zA-Z0-9_]+)="([^"]*)"/g;
  let m: RegExpExecArray | null;
  while ((m = attrRe.exec(header)) !== null) {
    attrs[m[1]] = m[2];
  }
  const extDirectRe = /([a-zA-Z0-9_]+)=(ExtResource\("[^"]+"\)|SubResource\("[^"]+"\))/g;
  while ((m = extDirectRe.exec(header)) !== null) {
    attrs[m[1]] = m[2];
  }
  return attrs;
}

function splitTscnSections(content: string): RawSection[] {
  const sections: RawSection[] = [];
  let current: RawSection | null = null;
  const lines = content.split(/\r?\n/);

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith(';')) continue;
    if (line.startsWith('[') && line.endsWith(']')) {
      const inner = line.slice(1, -1).trim();
      const tag = inner.split(/\s+/)[0];
      current = {
        header: tag,
        attrs: parseHeaderAttrs(inner),
        props: {},
      };
      sections.push(current);
    } else if (current) {
      const eq = line.indexOf('=');
      if (eq > 0) {
        const key = line.slice(0, eq).trim();
        const val = line.slice(eq + 1).trim();
        current.props[key] = val;
      }
    }
  }
  return sections;
}

export function isProject3D(files: Record<string, string>): boolean {
  for (const [p, content] of Object.entries(files)) {
    if (!p.endsWith('.tscn')) continue;
    if (
      /\b(Node3D|CharacterBody3D|RigidBody3D|StaticBody3D|MeshInstance3D|DirectionalLight3D|Camera3D|CSGBox3D|CSGCylinder3D|CSGSphere3D)\b/.test(
        content
      )
    ) {
      return true;
    }
  }
  return false;
}

export function get3DScenePaths(files: Record<string, string>): string[] {
  const paths = Object.entries(files)
    .filter(
      ([p, c]) =>
        p.endsWith('.tscn') &&
        /\b(Node3D|CharacterBody3D|RigidBody3D|StaticBody3D|MeshInstance3D|DirectionalLight3D|Camera3D|CSGBox3D)\b/.test(
          c
        )
    )
    .map(([p]) => p)
    .sort((a, b) => {
      if (a.endsWith('main.tscn')) return -1;
      if (b.endsWith('main.tscn')) return 1;
      return a.localeCompare(b);
    });
  return paths;
}

const NON_3D_ROLE_TYPES = new Set([
  'CanvasLayer',
  'Control',
  'Label',
  'Button',
  'Panel',
  'PanelContainer',
  'MarginContainer',
  'HBoxContainer',
  'VBoxContainer',
  'GridContainer',
  'CenterContainer',
  'TextureRect',
  'ColorRect',
  'ProgressBar',
  'TouchScreenButton',
  'Timer',
  'AnimationPlayer',
  'AudioStreamPlayer',
  'AudioStreamPlayer3D',
  'WorldEnvironment',
  'DirectionalLight3D',
  'OmniLight3D',
  'SpotLight3D',
  'Camera3D',
  'CollisionShape3D',
]);

function inferGameplayRole(
  name: string,
  godotType: string,
  scenePath: string,
  groupsStr?: string
): GameplayRole {
  if (NON_3D_ROLE_TYPES.has(godotType) || /(?:^|\/)(hud|ui|menu)\.tscn$/i.test(scenePath)) {
    return 'none';
  }
  if (godotType === 'StaticBody3D') {
    return 'solid';
  }
  const txt = `${name} ${scenePath} ${groupsStr || ''}`.toLowerCase();
  if (/(portal|finish|goal|beacon|exit|shrine|sanctuary|\bmeta\b|\barch\b)/.test(txt)) {
    return 'goal';
  }
  if (
    /(golem|drone|enemy|slime|skeleton|\bbat\b|spider|phantom|monster|patrol|warden|brute|laser|hazard|trap|spike|turret|sentinel|barrier|guardian|obstacle)/.test(
      txt
    )
  ) {
    return 'hazard';
  }
  if (/(crystal|coin|gem|core|orb|pickup|(?:\b|_)star\d*|artifact|relic|collectible|wood|log|timber)/.test(txt)) {
    return 'collectible';
  }
  if (
    godotType === 'CharacterBody3D' ||
    /(player|hero|explorer|runner|speeder|knight)/.test(txt)
  ) {
    return 'player';
  }
  return 'none';
}

function buildSceneTree(
  scenePath: string,
  files: Record<string, string>,
  depth: number,
  envOut: {
    skyTop: RgbaColor;
    skyHorizon: RgbaColor;
    ground: RgbaColor;
    ambient: RgbaColor;
    fogDensity: number;
  }
): Parsed3DNode | null {
  const content = files[scenePath];
  if (!content || depth > 5) return null;

  const sections = splitTscnSections(content);
  const extPaths = new Map<string, string>();
  const materials = new Map<string, ParsedMaterial3D>();
  const meshes = new Map<string, ParsedMeshDef>();
  const colliders = new Map<string, ParsedColliderDef>();

  for (const sec of sections) {
    if (sec.header === 'ext_resource' && sec.attrs.id && sec.attrs.path) {
      extPaths.set(sec.attrs.id, sec.attrs.path.replace(/^res:\/\//, ''));
    } else if (sec.header === 'sub_resource' && sec.attrs.id) {
      const id = sec.attrs.id;
      const t = sec.attrs.type || '';
      if (t === 'StandardMaterial3D' || t === 'ORMMaterial3D') {
        const emissionOn = sec.props.emission_enabled === 'true';
        materials.set(id, {
          id,
          albedo: parseColor(sec.props.albedo_color, [0.76, 0.8, 0.86, 1]),
          metallic: parseFloatVal(sec.props.metallic, 0.08),
          roughness: parseFloatVal(sec.props.roughness, 0.55),
          emission: emissionOn
            ? parseColor(sec.props.emission, [0.2, 0.8, 1, 1])
            : undefined,
          emissionEnergy: parseFloatVal(sec.props.emission_energy_multiplier, 1.2),
          isShader: false,
        });
      } else if (t === 'ShaderMaterial') {
        const paramColor =
          parseColor(sec.props['shader_parameter/albedo_color'], [0, 0, 0, 0])[3] > 0
            ? parseColor(sec.props['shader_parameter/albedo_color'], [0.25, 0.85, 0.95, 1])
            : parseColor(
                sec.props['shader_parameter/glow_color'] ||
                  sec.props['shader_parameter/color'] ||
                  sec.props['shader_parameter/base_color'],
                [0.25, 0.85, 0.95, 1]
              );
        materials.set(id, {
          id,
          albedo: paramColor,
          metallic: 0.2,
          roughness: 0.25,
          emission: paramColor,
          emissionEnergy: 1.1,
          isShader: true,
        });
      } else if (t === 'BoxMesh') {
        meshes.set(id, {
          id,
          kind: 'box',
          size: parseVec3(sec.props.size, [1, 1, 1]),
          materialId: parseSubRef(sec.props.material),
        });
      } else if (t === 'PlaneMesh') {
        const s2 = parseVec2(sec.props.size, [2, 2]);
        meshes.set(id, {
          id,
          kind: 'plane',
          size: [s2[0], 0.08, s2[1]],
          materialId: parseSubRef(sec.props.material),
        });
      } else if (t === 'SphereMesh') {
        const r = parseFloatVal(sec.props.radius, 0.5);
        meshes.set(id, {
          id,
          kind: 'sphere',
          radius: r,
          height: parseFloatVal(sec.props.height, r * 2),
          materialId: parseSubRef(sec.props.material),
        });
      } else if (t === 'CapsuleMesh') {
        meshes.set(id, {
          id,
          kind: 'capsule',
          radius: parseFloatVal(sec.props.radius, 0.35),
          height: parseFloatVal(sec.props.height, 1.2),
          materialId: parseSubRef(sec.props.material),
        });
      } else if (t === 'CylinderMesh') {
        meshes.set(id, {
          id,
          kind: 'cylinder',
          topRadius: parseFloatVal(sec.props.top_radius, 0.5),
          bottomRadius: parseFloatVal(sec.props.bottom_radius, 0.5),
          height: parseFloatVal(sec.props.height, 1.5),
          radialSegments: Math.max(
            3,
            Math.round(parseFloatVal(sec.props.radial_segments, 24))
          ),
          materialId: parseSubRef(sec.props.material),
        });
      } else if (t === 'PrismMesh') {
        meshes.set(id, {
          id,
          kind: 'prism',
          size: parseVec3(sec.props.size, [1, 1, 1]),
          materialId: parseSubRef(sec.props.material),
        });
      } else if (t === 'TorusMesh') {
        meshes.set(id, {
          id,
          kind: 'torus',
          innerRadius: parseFloatVal(sec.props.inner_radius, 0.35),
          outerRadius: parseFloatVal(sec.props.outer_radius, 0.75),
          materialId: parseSubRef(sec.props.material),
        });
      } else if (t === 'BoxShape3D') {
        colliders.set(id, {
          id,
          kind: 'box',
          size: parseVec3(sec.props.size, [1, 1, 1]),
        });
      } else if (t === 'SphereShape3D') {
        colliders.set(id, {
          id,
          kind: 'sphere',
          radius: parseFloatVal(sec.props.radius, 0.5),
        });
      } else if (t === 'CapsuleShape3D') {
        colliders.set(id, {
          id,
          kind: 'capsule',
          radius: parseFloatVal(sec.props.radius, 0.4),
          height: parseFloatVal(sec.props.height, 1.4),
        });
      } else if (t === 'CylinderShape3D') {
        colliders.set(id, {
          id,
          kind: 'cylinder',
          radius: parseFloatVal(sec.props.radius, 0.5),
          height: parseFloatVal(sec.props.height, 1.5),
        });
      } else if (t === 'ProceduralSkyMaterial') {
        envOut.skyTop = parseColor(sec.props.sky_top_color, envOut.skyTop);
        envOut.skyHorizon = parseColor(sec.props.sky_horizon_color, envOut.skyHorizon);
        envOut.ground = parseColor(sec.props.ground_bottom_color, envOut.ground);
      } else if (t === 'Environment') {
        if (sec.props.background_color) {
          envOut.skyTop = parseColor(sec.props.background_color, envOut.skyTop);
        }
        if (sec.props.ambient_light_color) {
          envOut.ambient = parseColor(sec.props.ambient_light_color, envOut.ambient);
        }
        if (sec.props.fog_density) {
          envOut.fogDensity = parseFloatVal(sec.props.fog_density, envOut.fogDensity);
        }
      }
    }
  }

  const nodeMap = new Map<string, Parsed3DNode>();
  let rootNode: Parsed3DNode | null = null;
  let counter = 0;

  for (const sec of sections) {
    if (sec.header !== 'node') continue;
    const name = sec.attrs.name || `Node_${counter}`;
    const godotType = sec.attrs.type || (sec.attrs.instance ? 'Instance' : 'Node3D');
    const parentAttr = sec.attrs.parent;
    const nodePathKey =
      parentAttr === undefined ? '.' : parentAttr === '.' ? name : `${parentAttr}/${name}`;

    const instanceExtId = parseExtRef(sec.attrs.instance);
    const instancedScenePath = instanceExtId ? extPaths.get(instanceExtId) : undefined;

    let builtNode: Parsed3DNode | null = null;
    if (instancedScenePath && files[instancedScenePath]) {
      builtNode = buildSceneTree(instancedScenePath, files, depth + 1, envOut);
    }

    const pos = parseVec3(sec.props.position, [0, 0, 0]);
    const rotRad = sec.props.rotation
      ? parseVec3(sec.props.rotation, [0, 0, 0])
      : sec.props.rotation_degrees
        ? (parseVec3(sec.props.rotation_degrees, [0, 0, 0]).map(
            (d) => (d * Math.PI) / 180
          ) as Vec3)
        : ([0, 0, 0] as Vec3);
    const scale = parseVec3(sec.props.scale, [1, 1, 1]);
    const txMatrix = parseTransform3D(sec.props.transform);

    if (builtNode) {
      builtNode.name = name;
      builtNode.role = inferGameplayRole(
        name,
        builtNode.godotType,
        builtNode.scenePath,
        sec.attrs.groups
      );
      builtNode.transformMatrix = txMatrix ?? builtNode.transformMatrix;
      if (!txMatrix) {
        if (sec.props.position) builtNode.position = pos;
        if (sec.props.rotation || sec.props.rotation_degrees) builtNode.rotation = rotRad;
        if (sec.props.scale) builtNode.scale = scale;
      }
    } else {
      let meshDef: ParsedMeshDef | undefined;
      if (godotType === 'CSGBox3D') {
        meshDef = {
          id: `csg_box_${counter}`,
          kind: 'box',
          size: parseVec3(sec.props.size, [1, 1, 1]),
          materialId: parseSubRef(sec.props.material),
        };
      } else if (godotType === 'CSGSphere3D') {
        meshDef = {
          id: `csg_sphere_${counter}`,
          kind: 'sphere',
          radius: parseFloatVal(sec.props.radius, 0.5),
          materialId: parseSubRef(sec.props.material),
        };
      } else if (godotType === 'CSGCylinder3D') {
        const r = parseFloatVal(sec.props.radius, 0.5);
        meshDef = {
          id: `csg_cyl_${counter}`,
          kind: 'cylinder',
          topRadius: r,
          bottomRadius: r,
          height: parseFloatVal(sec.props.height, 1.5),
          materialId: parseSubRef(sec.props.material),
        };
      } else {
        const meshId = parseSubRef(sec.props.mesh);
        if (meshId && meshes.has(meshId)) {
          meshDef = meshes.get(meshId);
        } else if (godotType === 'MeshInstance3D') {
          if (/terrain|ground|landscape|valley|frontier/i.test(name)) {
            meshDef = { id: `fallback_terrain_${counter}`, kind: 'plane', size: [70, 0.2, 70] };
          } else if (/river|water|stream/i.test(name)) {
            meshDef = { id: `fallback_water_${counter}`, kind: 'plane', size: [10, 0.1, 70] };
          }
        }
      }

      const matId =
        parseSubRef(sec.props.material_override) ||
        parseSubRef(sec.props['surface_material_override/0']) ||
        parseSubRef(sec.props.material) ||
        meshDef?.materialId;
      const matDef = matId ? materials.get(matId) : undefined;

      const shapeId = parseSubRef(sec.props.shape);
      const colliderDef = shapeId ? colliders.get(shapeId) : undefined;

      let lightDef: Parsed3DNode['light'];
      if (
        godotType === 'DirectionalLight3D' ||
        godotType === 'OmniLight3D' ||
        godotType === 'SpotLight3D'
      ) {
        lightDef = {
          kind:
            godotType === 'DirectionalLight3D'
              ? 'directional'
              : godotType === 'OmniLight3D'
                ? 'omni'
                : 'spot',
          color: parseColor(sec.props.light_color, [1, 0.96, 0.88, 1]),
          energy: parseFloatVal(sec.props.light_energy, 1.2),
          range: parseFloatVal(sec.props.omni_range || sec.props.spot_range, 10),
        };
      }

      builtNode = {
        id: `${scenePath}:${nodePathKey}:${counter++}`,
        name,
        godotType,
        scenePath,
        role: inferGameplayRole(name, godotType, scenePath, sec.attrs.groups),
        transformMatrix: txMatrix,
        position: pos,
        rotation: rotRad,
        scale,
        mesh: meshDef,
        material: matDef,
        collider: colliderDef,
        light: lightDef,
        isCamera: godotType === 'Camera3D',
        isVisualRig: /visualrig|rig|armature/i.test(name),
        children: [],
      };
    }

    nodeMap.set(nodePathKey, builtNode);
    if (parentAttr === undefined) {
      rootNode = builtNode;
    } else {
      const parent = nodeMap.get(parentAttr) || rootNode;
      if (parent && parent !== builtNode) {
        parent.children.push(builtNode);
      }
    }
  }

  return rootNode;
}

export function parseGodot3DWorld(
  files: Record<string, string>,
  requestedScenePath?: string
): Parsed3DWorld | null {
  const availableScenes = get3DScenePaths(files);
  if (availableScenes.length === 0) return null;

  const scenePath =
    requestedScenePath && availableScenes.includes(requestedScenePath)
      ? requestedScenePath
      : availableScenes[0];

  const envOut = {
    skyTop: [0.16, 0.36, 0.68, 1] as RgbaColor,
    skyHorizon: [0.58, 0.76, 0.92, 1] as RgbaColor,
    ground: [0.12, 0.16, 0.22, 1] as RgbaColor,
    ambient: [0.3, 0.38, 0.46, 1] as RgbaColor,
    fogDensity: 0.002,
  };

  const root = buildSceneTree(scenePath, files, 0, envOut);
  if (!root) return null;

  let meshCount = 0;
  let lightCount = 0;
  let colliderCount = 0;
  let hasCamera = false;

  const walk = (n: Parsed3DNode) => {
    if (n.mesh) meshCount++;
    if (n.light) lightCount++;
    if (n.collider) colliderCount++;
    if (n.isCamera) hasCamera = true;
    for (const c of n.children) walk(c);
  };
  walk(root);

  return {
    scenePath,
    availableScenes,
    root,
    skyTopColor: envOut.skyTop,
    skyHorizonColor: envOut.skyHorizon,
    groundColor: envOut.ground,
    ambientColor: envOut.ambient,
    fogDensity: envOut.fogDensity,
    meshCount,
    lightCount,
    colliderCount,
    hasCamera,
  };
}
