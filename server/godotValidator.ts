import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type {
  AuditFinding,
  GodotVerificationReport,
  ParsedSceneNode,
  ParsedSceneSummary,
  StaticAuditReport,
} from './types.ts';

const MAX_FILES = 250;
const MAX_FILE_BYTES = 180_000;
const MAX_TOTAL_BYTES = 2_400_000;
const FORBIDDEN_EXTENSIONS = new Set([
  '.so',
  '.dll',
  '.exe',
  '.apk',
  '.a',
  '.o',
  '.pyc',
  '.dylib',
  '.sh',
]);

export function sanitizeManifestFiles(rawFiles: unknown): {
  files: Record<string, string>;
  errors: string[];
} {
  const errors: string[] = [];
  if (!rawFiles || typeof rawFiles !== 'object' || Array.isArray(rawFiles)) {
    return { files: {}, errors: ['"files" must be a non-empty JSON object mapping paths to contents.'] };
  }

  const entries = Object.entries(rawFiles as Record<string, unknown>);
  if (entries.length === 0) {
    return { files: {}, errors: ['"files" map cannot be empty.'] };
  }
  if (entries.length > MAX_FILES) {
    return { files: {}, errors: [`Project exceeds maximum of ${MAX_FILES} files.`] };
  }

  const clean: Record<string, string> = {};
  let totalBytes = 0;

  for (const [rawPath, rawContent] of entries) {
    if (typeof rawPath !== 'string' || typeof rawContent !== 'string') {
      errors.push(`Invalid file entry for ${String(rawPath)}: path and content must be strings.`);
      continue;
    }
    const normalized = rawPath.replace(/\\/g, '/').trim();
    if (
      !normalized ||
      normalized.startsWith('/') ||
      normalized.includes('..') ||
      normalized.split('/').some((seg) => !seg || seg === '.' || seg === '..' || seg === '.git' || seg === '.godot')
    ) {
      errors.push(`Disallowed path: ${rawPath}`);
      continue;
    }
    const ext = path.posix.extname(normalized).toLowerCase();
    if (FORBIDDEN_EXTENSIONS.has(ext)) {
      errors.push(`Disallowed executable/binary extension: ${normalized}`);
      continue;
    }
    const byteLen = Buffer.byteLength(rawContent, 'utf-8');
    if (byteLen > MAX_FILE_BYTES) {
      errors.push(`${normalized} exceeds ${MAX_FILE_BYTES} bytes limit.`);
      continue;
    }
    totalBytes += byteLen;
    if (totalBytes > MAX_TOTAL_BYTES) {
      errors.push(`Total project size exceeds ${MAX_TOTAL_BYTES} bytes.`);
      break;
    }
    clean[normalized] = rawContent;
  }

  return { files: clean, errors };
}

export function parseTscnScene(filePath: string, content: string): ParsedSceneSummary {
  const extResources: string[] = [];
  const extRe = /\[ext_resource[^\]]*path="(res:\/\/[^"]+)"/g;
  let extMatch: RegExpExecArray | null;
  while ((extMatch = extRe.exec(content)) !== null) {
    extResources.push(extMatch[1]);
  }

  const extIdToPath = new Map<string, string>();
  const extFullRe = /\[ext_resource([^\]]+)\]/g;
  let fullMatch: RegExpExecArray | null;
  while ((fullMatch = extFullRe.exec(content)) !== null) {
    const attrs = fullMatch[1];
    const pMatch = /path="([^"]+)"/.exec(attrs);
    const idMatch = /id="([^"]+)"/.exec(attrs);
    if (pMatch && idMatch) {
      extIdToPath.set(idMatch[1], pMatch[1]);
    }
  }

  const nodes: ParsedSceneNode[] = [];
  const lines = content.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line.startsWith('[node ')) continue;
    const nameMatch = /name="([^"]+)"/.exec(line);
    const typeMatch = /type="([^"]+)"/.exec(line);
    const parentMatch = /parent="([^"]+)"/.exec(line);
    let scriptPath: string | undefined;
    for (let j = i + 1; j < Math.min(i + 12, lines.length); j++) {
      const next = lines[j].trim();
      if (next.startsWith('[')) break;
      const sMatch = /^script\s*=\s*ExtResource\("([^"]+)"\)/.exec(next);
      if (sMatch) {
        scriptPath = extIdToPath.get(sMatch[1]) || sMatch[1];
      }
    }
    nodes.push({
      name: nameMatch?.[1] || 'Unnamed',
      type: typeMatch?.[1] || 'Instance',
      parent: parentMatch?.[1] || (nodes.length === 0 ? '<root>' : '.'),
      script: scriptPath,
    });
  }

  return {
    path: filePath,
    nodeCount: nodes.length,
    externalResources: extResources,
    nodes,
  };
}

export function auditGodotProject(files: Record<string, string>): StaticAuditReport {
  const findings: AuditFinding[] = [];
  const scenes: ParsedSceneSummary[] = [];
  const manifestPaths = new Set(Object.keys(files));

  // 1. Required core files
  for (const req of ['project.godot', 'README.md', 'export_presets.cfg', 'tests/playtest.gd']) {
    if (!manifestPaths.has(req)) {
      findings.push({
        severity: 'error',
        file: req,
        rule: 'required-file',
        message: `Missing required project file: ${req}`,
      });
    }
  }

  // 2. project.godot validation
  const projectGodot = files['project.godot'] || '';
  if (projectGodot) {
    if (!/config_version\s*=\s*5/.test(projectGodot)) {
      findings.push({
        severity: 'warning',
        file: 'project.godot',
        rule: 'godot4-config-version',
        message: 'Expected config_version=5 for Godot 4.x compatibility.',
      });
    }
    const mainMatch = /^run\/main_scene\s*=\s*"([^"]+)"/m.exec(projectGodot);
    if (!mainMatch) {
      findings.push({
        severity: 'error',
        file: 'project.godot',
        rule: 'main-scene-declared',
        message: 'project.godot must declare run/main_scene="res://...".',
      });
    } else {
      const relMain = mainMatch[1].replace(/^res:\/\//, '');
      if (!manifestPaths.has(relMain)) {
        findings.push({
          severity: 'error',
          file: 'project.godot',
          rule: 'main-scene-exists',
          message: `Declared main scene ${mainMatch[1]} is missing from the manifest.`,
        });
      }
    }
  }

  // 3. export_presets.cfg Android ARM64 check
  const preset = files['export_presets.cfg'] || '';
  if (preset) {
    if (!preset.includes('platform="Android"')) {
      findings.push({
        severity: 'error',
        file: 'export_presets.cfg',
        rule: 'android-preset',
        message: 'export_presets.cfg must declare platform="Android".',
      });
    }
    if (!preset.includes('arch/arm64-v8a=true')) {
      findings.push({
        severity: 'error',
        file: 'export_presets.cfg',
        rule: 'android-arm64',
        message: 'export_presets.cfg must enable arch/arm64-v8a=true.',
      });
    }
    if (!preset.includes('gradle_build/use_gradle_build=')) {
      findings.push({
        severity: 'error',
        file: 'export_presets.cfg',
        rule: 'android-gradle-flag',
        message: 'export_presets.cfg must declare gradle_build/use_gradle_build.',
      });
    }
    if (!preset.includes('[preset.0.options]')) {
      findings.push({
        severity: 'error',
        file: 'export_presets.cfg',
        rule: 'android-preset-options',
        message: 'export_presets.cfg must declare [preset.0.options] section for Godot 4 --import.',
      });
    }
    if (!preset.includes('include_filter=') || !preset.includes('exclude_filter=')) {
      findings.push({
        severity: 'error',
        file: 'export_presets.cfg',
        rule: 'android-filters',
        message: 'export_presets.cfg must declare include_filter and exclude_filter.',
      });
    }
  }

  // 4. Scenes & resource cross-references (.tscn / .tres)
  const extResPathRe = /path="(res:\/\/[^"]+)"/g;
  const subRefRe = /SubResource\("([^"]+)"\)/g;
  const subDefRe = /\[sub_resource[^\]]*id="([^"]+)"/g;
  const extRefRe = /ExtResource\("([^"]+)"\)/g;
  const extDefRe = /\[ext_resource[^\]]*id="([^"]+)"/g;

  for (const [rel, content] of Object.entries(files)) {
    if (rel.endsWith('.tscn') || rel.endsWith('.tres')) {
      if (rel.endsWith('.tscn')) {
        if (!content.includes('[gd_scene')) {
          findings.push({
            severity: 'error',
            file: rel,
            rule: 'tscn-header',
            message: `${rel} is missing a [gd_scene ...] header.`,
          });
        }
        const parsed = parseTscnScene(rel, content);
        scenes.push(parsed);
        if (parsed.nodeCount === 0) {
          findings.push({
            severity: 'error',
            file: rel,
            rule: 'tscn-non-empty',
            message: `${rel} defines zero [node] elements.`,
          });
        }
      }

      let m: RegExpExecArray | null;
      while ((m = extResPathRe.exec(content)) !== null) {
        const target = m[1].replace(/^res:\/\//, '');
        if (!manifestPaths.has(target)) {
          findings.push({
            severity: 'error',
            file: rel,
            rule: 'missing-ext-resource',
            message: `${rel} references missing resource res://${target}.`,
          });
        }
      }

      const definedSubs = new Set<string>();
      while ((m = subDefRe.exec(content)) !== null) definedSubs.add(m[1]);
      while ((m = subRefRe.exec(content)) !== null) {
        if (!definedSubs.has(m[1])) {
          findings.push({
            severity: 'error',
            file: rel,
            rule: 'missing-sub-resource',
            message: `${rel} references undefined SubResource("${m[1]}").`,
          });
        }
      }

      const definedExts = new Set<string>();
      while ((m = extDefRe.exec(content)) !== null) definedExts.add(m[1]);
      while ((m = extRefRe.exec(content)) !== null) {
        if (!definedExts.has(m[1])) {
          findings.push({
            severity: 'error',
            file: rel,
            rule: 'missing-ext-id',
            message: `${rel} references undefined ExtResource("${m[1]}").`,
          });
        }
      }
    }
  }

  // 5. GDScript 2.0 regression & syntax checks
  const gdFiles = Object.keys(files).filter((f) => f.endsWith('.gd'));
  if (gdFiles.length === 0) {
    findings.push({
      severity: 'error',
      file: 'scripts/',
      rule: 'has-gdscript',
      message: 'Project must contain at least one .gd GDScript file.',
    });
  }

  const gd3Regressions: Array<{ regex: RegExp; hint: string }> = [
    { regex: /\bKinematicBody2D\b/, hint: 'Use CharacterBody2D in Godot 4 instead of KinematicBody2D.' },
    { regex: /\bKinematicBody\b/, hint: 'Use CharacterBody3D in Godot 4 instead of KinematicBody.' },
    { regex: /\bSpatial\b/, hint: 'Use Node3D in Godot 4 instead of Spatial.' },
    { regex: /^\s*onready\s+var\b/m, hint: 'Use @onready var in GDScript 2.0.' },
    { regex: /^\s*export\s*\(/m, hint: 'Use @export annotation in GDScript 2.0.' },
    { regex: /\byield\s*\(/, hint: 'yield() was removed in Godot 4; use await.' },
    { regex: /\.move_and_slide\s*\([^)\s]+/, hint: 'In Godot 4, CharacterBody.move_and_slide() takes 0 arguments (set velocity property first).' },
    { regex: /\bFile\.new\s*\(/, hint: 'Use FileAccess.open() in Godot 4 instead of File.new().' },
    { regex: /\bDirectory\.new\s*\(/, hint: 'Use DirAccess.open() in Godot 4 instead of Directory.new().' },
  ];

  for (const rel of gdFiles) {
    const content = files[rel];
    if (!/^\s*(extends|class_name)\b/m.test(content)) {
      findings.push({
        severity: 'warning',
        file: rel,
        rule: 'gdscript-extends',
        message: `${rel} should explicitly declare extends or class_name.`,
      });
    }
    for (const check of gd3Regressions) {
      if (check.regex.test(content)) {
        findings.push({
          severity: 'error',
          file: rel,
          rule: 'gdscript-4-compat',
          message: `${rel}: ${check.hint}`,
        });
      }
    }
    const resRefs = /"(res:\/\/[^"]+)"/g;
    let rm: RegExpExecArray | null;
    while ((rm = resRefs.exec(content)) !== null) {
      const target = rm[1].replace(/^res:\/\//, '');
      if (!target.startsWith('user://') && !manifestPaths.has(target)) {
        findings.push({
          severity: 'error',
          file: rel,
          rule: 'gdscript-missing-res',
          message: `${rel} loads missing path res://${target}.`,
        });
      }
    }
  }

  // 6. Shader checks: must define shader_type and be referenced in scenes/scripts
  const sceneAndScriptText = Object.entries(files)
    .filter(([k]) => k.endsWith('.tscn') || k.endsWith('.tres') || k.endsWith('.gd'))
    .map(([, v]) => v)
    .join('\n');

  const shaderFiles = Object.keys(files).filter((f) => f.endsWith('.gdshader'));
  for (const rel of shaderFiles) {
    const content = files[rel];
    if (!/shader_type\s+(canvas_item|spatial|particles|sky|fog)\s*;/.test(content)) {
      findings.push({
        severity: 'error',
        file: rel,
        rule: 'shader-type',
        message: `${rel} must declare a valid shader_type.`,
      });
    }
    if (!sceneAndScriptText.includes(`res://${rel}`)) {
      findings.push({
        severity: 'error',
        file: rel,
        rule: 'shader-assigned',
        message: `${rel} is an orphan shader not assigned to any ShaderMaterial in a scene or script.`,
      });
    }
  }

  // 7. Playtest driver check
  const playtest = files['tests/playtest.gd'] || '';
  if (playtest) {
    const hasBase = /extends\s+(SceneTree|Node)\b/.test(playtest);
    const hasAssertion =
      /assert\s*\(|quit\s*\(\s*1\s*\)|push_error\s*\(|FAILED|if\s+not\s+|if\s+!/.test(playtest);
    const hasGameplayCheck =
      /(position|global_position|transform|velocity|move|goal|win|victory|die|lose|defeat|score|health|hp|collect|crystal|portal|damage|hazard|obstacle|reset|game_over|jump)/i.test(
        playtest
      );
    if (!hasBase || !hasAssertion) {
      findings.push({
        severity: 'error',
        file: 'tests/playtest.gd',
        rule: 'real-playtest-assertions',
        message:
          'tests/playtest.gd must extend SceneTree/Node and run real assertions (assert / quit(1) on failure), not an empty PASS stub.',
      });
    } else if (!hasGameplayCheck) {
      findings.push({
        severity: 'error',
        file: 'tests/playtest.gd',
        rule: 'playtest-coverage',
        message:
          'tests/playtest.gd must simulate and assert real gameplay state (player movement, hazard/damage, objective/win, or score progression).',
      });
    } else if (
      /extends\s+SceneTree\b/.test(playtest) &&
      /func\s+_process\s*\([^)]*\)\s*(?:->\s*bool)?\s*:[\s\S]*\n[ \t]*return\s+true\b/.test(
        playtest
      ) &&
      /\b(frames|frame_count|frames_run|step|tick)\b/i.test(playtest)
    ) {
      findings.push({
        severity: 'error',
        file: 'tests/playtest.gd',
        rule: 'playtest-process-quit-frame1',
        message:
          'In Godot 4 SceneTree._process(delta), returning true immediately quits on frame 1! Return false to continue multi-frame execution, and call quit(0) or quit(1) when finished.',
      });
    }
  }

  // 8. SVG Craftsmanship & Anti-Placeholder Gate
  const svgFiles = Object.keys(files).filter((f) => f.endsWith('.svg'));
  let totalSvgPrimitives = 0;
  for (const rel of svgFiles) {
    const svg = files[rel];
    if (!svg.includes('<svg')) {
      findings.push({
        severity: 'error',
        file: rel,
        rule: 'valid-svg',
        message: `${rel} does not contain a valid <svg> root element.`,
      });
      continue;
    }

    const circles = (svg.match(/<circle\b/gi) || []).length;
    const rects = (svg.match(/<rect\b/gi) || []).length;
    const paths = (svg.match(/<path\b/gi) || []).length;
    const polygons = (svg.match(/<(polygon|polyline|ellipse)\b/gi) || []).length;
    const primitives = circles + rects + paths + polygons;
    totalSvgPrimitives += primitives;

    const baseName = path.posix.basename(rel).toLowerCase();
    const isSubPart =
      /(head|torso|body|arm|leg|hand|foot|cape|pack|helmet|weapon|tool|wheel|wing|thruster|shadow|eye|visor|cap|blade|core)/.test(
        baseName
      );
    const isWholeCharacter =
      !isSubPart &&
      /(player|hero|character|personaje|protagonist|enemy|boss|npc)/.test(baseName);
    const isBackground = /(background|backdrop|^bg[_.]|sky|parallax|horizon)/.test(baseName);
    const isUiOrTiny = /(button|btn|icon|ui|hud|dot|spark|particle|touch|dpad)/.test(baseName);

    if (isWholeCharacter && (primitives < 6 || (circles >= 3 && paths <= 1 && polygons === 0 && rects <= 1 && primitives < 8))) {
      findings.push({
        severity: 'error',
        file: rel,
        rule: 'svg-visual-craftsmanship',
        message: `${rel} looks like a simple geometric circle-face placeholder (${primitives} shapes). Build an articulated multi-part rig (head/torso/arms/legs SVGs) or a richly layered multi-shape illustration.`,
      });
    } else if (isBackground && primitives < 5) {
      findings.push({
        severity: 'error',
        file: rel,
        rule: 'svg-visual-craftsmanship',
        message: `${rel} is an overly minimal flat/grid background (${primitives} shapes). Author layered sky gradients, horizon silhouettes, and environmental depth.`,
      });
    } else if (!isUiOrTiny && !isSubPart && primitives < 3) {
      findings.push({
        severity: 'warning',
        file: rel,
        rule: 'svg-visual-detail',
        message: `${rel} uses only ${primitives} SVG primitive(s); enrich silhouettes, shading, or gradients.`,
      });
    }
  }

  // 9. Character Articulation & World Depth Gate (2D / 3D)
  const allTscnEntries = Object.entries(files).filter(([k]) => k.endsWith('.tscn'));
  const allTscnText = allTscnEntries.map(([, v]) => v).join('\n');
  const allGdText = Object.entries(files)
    .filter(([k]) => k.endsWith('.gd'))
    .map(([, v]) => v)
    .join('\n');

  const is3DProject =
    /\b(Node3D|CharacterBody3D|RigidBody3D|StaticBody3D|MeshInstance3D|DirectionalLight3D|Camera3D|CSGBox3D|CSGCylinder3D|CSGSphere3D)\b/.test(
      allTscnText
    );

  let hasArticulatedCharacter = false;
  let hasParallaxWorld = false;
  let hasAtmosphereOrShader = false;

  if (is3DProject) {
    const meshNodeCount = (
      allTscnText.match(/type="(MeshInstance3D|CSGBox3D|CSGCylinder3D|CSGSphere3D|CSGTorus3D)"/g) ||
      []
    ).length;
    const proceduralMeshInGd =
      (allGdText.match(/(SurfaceTool\.new|ArrayMesh\.new|MeshDataTool\.new|BoxMesh\.new|SphereMesh\.new|CapsuleMesh\.new|CylinderMesh\.new)/g) || []).length;
    const meshSubResCount =
      (
        allTscnText.match(
          /type="(BoxMesh|SphereMesh|CapsuleMesh|CylinderMesh|PlaneMesh|PrismMesh|TorusMesh|ArrayMesh)"/g
        ) || []
      ).length + proceduralMeshInGd;
    const hasLight = /type="(DirectionalLight3D|OmniLight3D|SpotLight3D)"/.test(allTscnText) ||
      /DirectionalLight3D\.new|OmniLight3D\.new/.test(allGdText);
    const hasWorldEnv =
      /type="WorldEnvironment"/.test(allTscnText) ||
      /type="(Environment|ProceduralSkyMaterial|Sky)"/.test(allTscnText) ||
      /WorldEnvironment\.new/.test(allGdText);
    const hasCam3D = /type="Camera3D"/.test(allTscnText) || /Camera3D\.new/.test(allGdText);
    const hasCollider3D =
      (/type="CollisionShape3D"/.test(allTscnText) || /CollisionShape3D\.new/.test(allGdText)) &&
      (/type="(BoxShape3D|SphereShape3D|CapsuleShape3D|CylinderShape3D|ConcavePolygonShape3D|ConvexPolygonShape3D|HeightMapShape3D)"/.test(
        allTscnText
      ) ||
        /(BoxShape3D|SphereShape3D|CapsuleShape3D|CylinderShape3D|ConcavePolygonShape3D|ConvexPolygonShape3D|HeightMapShape3D|create_trimesh_shape|create_convex_shape)/.test(
          allGdText
        ));
    const hasMaterial3D =
      /type="(StandardMaterial3D|ORMMaterial3D|ShaderMaterial)"/.test(allTscnText) ||
      /StandardMaterial3D\.new\s*\(|ShaderMaterial\.new\s*\(/.test(allGdText);
    const has3DScriptMotion =
      /(move_and_slide|velocity|rotate|basis|Transform3D|position|VisualRig|Skeleton3D|AnimationPlayer)/i.test(
        allGdText
      );
    const hasParticles3D =
      /type="(CPUParticles3D|GPUParticles3D)"/.test(allTscnText) ||
      /(CPUParticles3D|GPUParticles3D)/.test(allGdText);

    const char3DScenes = scenes.filter((s) =>
      s.nodes.some((n) => n.type === 'CharacterBody3D' || n.type === 'RigidBody3D')
    );
    const rig3DRich = char3DScenes.some((s) => {
      const meshes = s.nodes.filter((n) =>
        ['MeshInstance3D', 'CSGBox3D', 'CSGSphere3D', 'CSGCylinder3D'].includes(n.type)
      );
      return (
        meshes.length >= 2 ||
        s.nodes.some((n) => /VisualRig|Skeleton3D|AnimationPlayer|BoneAttachment3D/i.test(n.name) || ['Skeleton3D', 'BoneAttachment3D'].includes(n.type))
      );
    });

    hasArticulatedCharacter =
      (char3DScenes.length === 0 ? meshNodeCount >= 3 : rig3DRich) && has3DScriptMotion;
    hasParallaxWorld = hasWorldEnv && (meshNodeCount + proceduralMeshInGd) >= 4 && meshSubResCount >= 2;
    hasAtmosphereOrShader =
      (hasLight && (hasWorldEnv || hasParticles3D)) ||
      (shaderFiles.length > 0 && sceneAndScriptText.includes('ShaderMaterial'));

    if (!hasLight || !hasCam3D) {
      findings.push({
        severity: 'error',
        file: 'scenes/',
        rule: 'world-depth-3d',
        message:
          '3D game scenes must include Camera3D and at least one 3D light (DirectionalLight3D/OmniLight3D/SpotLight3D).',
      });
    }
    if (!hasWorldEnv) {
      findings.push({
        severity: 'error',
        file: 'scenes/',
        rule: 'world-environment-3d',
        message:
          '3D game scenes must include a WorldEnvironment with Environment/ProceduralSkyMaterial for sky, ambient lighting, and depth.',
      });
    }
    if (meshNodeCount < 4 || meshSubResCount < 2) {
      findings.push({
        severity: 'error',
        file: 'scenes/',
        rule: 'world-terrain-3d',
        message: `3D project needs >= 4 MeshInstance3D nodes and explicit mesh sub-resources (BoxMesh/SphereMesh/CylinderMesh/PlaneMesh); found ${meshNodeCount} nodes and ${meshSubResCount} mesh resources.`,
      });
    }
    if (!hasCollider3D) {
      findings.push({
        severity: 'error',
        file: 'scenes/',
        rule: 'physics-collider-3d',
        message:
          '3D scenes must include CollisionShape3D with concrete 3D shape resources (BoxShape3D/CapsuleShape3D/SphereShape3D/CylinderShape3D).',
      });
    }
    if (!hasMaterial3D) {
      findings.push({
        severity: 'error',
        file: 'scenes/',
        rule: 'material-3d',
        message:
          '3D scenes must style meshes using StandardMaterial3D, ORMMaterial3D, or ShaderMaterial sub-resources.',
      });
    }
    if (char3DScenes.length > 0 && !rig3DRich) {
      findings.push({
        severity: 'error',
        file: char3DScenes[0].path,
        rule: 'character-rig-3d',
        message: `${char3DScenes[0].path} uses a single-mesh 3D character. Build an articulated multi-mesh VisualRig (head/torso/limbs or chassis/wings/thrusters).`,
      });
    }
    if (!has3DScriptMotion) {
      findings.push({
        severity: 'error',
        file: 'scripts/',
        rule: 'gameplay-logic-3d',
        message:
          '3D GDScript files must drive movement/rotation/camera/rig animation (move_and_slide, velocity, rotate, or Transform3D).',
      });
    }
  } else if (scenes.length > 0) {
    // Check character scenes in 2D
    const charScenes = scenes.filter((s) =>
      s.nodes.some((n) => n.type === 'CharacterBody2D')
    );

    const playerVisualRich = charScenes.some((s) => {
      const visualNodes = s.nodes.filter((n) =>
        ['Sprite2D', 'AnimatedSprite2D', 'Polygon2D', 'Line2D'].includes(n.type)
      );
      const hasAnimNode = s.nodes.some((n) =>
        ['AnimationPlayer', 'AnimatedSprite2D'].includes(n.type)
      );
      const hasRigFolder = s.nodes.some((n) =>
        /(rig|torso|head|arm|leg|cape|hull|wing|wheel|body)/i.test(n.name)
      );
      return hasAnimNode || (visualNodes.length >= 3 && hasRigFolder) || visualNodes.length >= 4;
    });

    const scriptAnimatesRig =
      /(AnimationPlayer|AnimatedSprite2D|\.play\(|sin\(|walk_phase|stride|bob|create_tween|VisualRig|Torso|Arm|Leg|\.rotation\s*=|\.scale\s*=)/i.test(
        allGdText
      );

    hasArticulatedCharacter = playerVisualRich && scriptAnimatesRig;

    if (charScenes.length > 0 && !playerVisualRich) {
      findings.push({
        severity: 'error',
        file: charScenes[0].path,
        rule: 'character-rig-anatomy',
        message: `${charScenes[0].path} uses a static single-sprite CharacterBody2D. Build an articulated VisualRig hierarchy (Shadow, BackLeg, BackArm, Torso, Head, FrontLeg, FrontArm or multi-part chassis) or AnimatedSprite2D/AnimationPlayer.`,
      });
    }
    if (charScenes.length > 0 && !scriptAnimatesRig) {
      findings.push({
        severity: 'error',
        file: 'scripts/',
        rule: 'character-animation-logic',
        message:
          'Character script must animate limbs/rig/sprites during idle, movement, jump, and hurt/win states (e.g., limb swing rotation, squash/stretch scale, AnimationPlayer, or AnimatedSprite2D).',
      });
    }

    // Check world depth, platforms/terrain, and atmosphere
    const parallaxCount = (allTscnText.match(/type="ParallaxLayer"/g) || []).length;
    const hasParallaxBg = /type="ParallaxBackground"/.test(allTscnText) && parallaxCount >= 2;
    const namedBgLayers = scenes.reduce(
      (acc, s) =>
        acc +
        s.nodes.filter(
          (n) =>
            ['Sprite2D', 'Polygon2D', 'ColorRect', 'TextureRect'].includes(n.type) &&
            /(sky|horizon|parallax|mountain|cloud|city|forest|ruin|cave|distant|midground|backdrop|background)/i.test(
              n.name
            )
        ).length,
      0
    );
    hasParallaxWorld = hasParallaxBg || namedBgLayers >= 2;

    if (!hasParallaxWorld) {
      findings.push({
        severity: 'error',
        file: 'scenes/',
        rule: 'world-parallax-depth',
        message:
          'Main world needs visual depth: add ParallaxBackground with at least 2 ParallaxLayers (sky/horizon + midground architecture/landscape) instead of a single flat background sprite.',
      });
    }

    const levelGeometryCount = scenes.reduce(
      (acc, s) =>
        acc +
        s.nodes.filter(
          (n) =>
            ['StaticBody2D', 'TileMapLayer', 'TileMap'].includes(n.type) ||
            (['Polygon2D', 'Sprite2D', 'Instance'].includes(n.type) &&
              /(platform|ground|floor|terrain|wall|pillar|bridge|rock|tree|lamp|crate|prop|arch|building|ruin|ledge|tile|arena)/i.test(
                n.name
              ))
        ).length,
      0
    );

    if (levelGeometryCount < 3) {
      findings.push({
        severity: 'error',
        file: 'scenes/',
        rule: 'world-terrain-geometry',
        message: `World lacks playable terrain and environmental landmarks (found ${levelGeometryCount}). Add platforms, ground/floor geometry, walls, and thematic props.`,
      });
    }

    const hasParticlesOrLight =
      /type="(CPUParticles2D|GPUParticles2D|PointLight2D|CanvasModulate|WorldEnvironment)"/.test(
        allTscnText
      ) || /CPUParticles2D|GPUParticles2D|PointLight2D/.test(allGdText);
    const hasAssignedShader =
      shaderFiles.length > 0 && sceneAndScriptText.includes('ShaderMaterial');
    hasAtmosphereOrShader = hasParticlesOrLight || hasAssignedShader;

    if (!hasAtmosphereOrShader) {
      findings.push({
        severity: 'error',
        file: 'scenes/',
        rule: 'world-atmosphere-juice',
        message:
          'Add atmospheric lighting, particles (CPUParticles2D/GPUParticles2D), or an assigned .gdshader material so the world feels alive.',
      });
    }
  }

  const hasError = findings.some((f) => f.severity === 'error');
  const hasWarn = findings.some((f) => f.severity === 'warning');

  return {
    status: hasError ? 'failed' : hasWarn ? 'passed_with_warnings' : 'passed',
    checkedAt: Date.now(),
    fileCount: manifestPaths.size,
    sceneCount: scenes.length,
    scriptCount: gdFiles.length,
    shaderCount: shaderFiles.length,
    svgCount: svgFiles.length,
    findings,
    scenes,
    qualityMetrics: {
      dimension: is3DProject ? '3D' : '2D',
      hasArticulatedCharacter,
      hasParallaxWorld,
      hasAtmosphereOrShader,
      avgSvgPrimitives: svgFiles.length > 0 ? Math.round((totalSvgPrimitives / svgFiles.length) * 10) / 10 : 0,
    },
  };
}

export function probeGodotBinary(): {
  available: boolean;
  path: string | null;
  version: string | null;
  detail: string;
} {
  const dataDir = path.resolve(
    process.env.HIPERGAMES_DATA_DIR || path.join(process.cwd(), '.hypergames_data')
  );
  const candidates: string[] = [];
  if (process.env.HIPERGAMES_GODOT_BIN) {
    candidates.push(process.env.HIPERGAMES_GODOT_BIN);
  }
  candidates.push(path.join(dataDir, 'bin', 'godot'));
  for (const cmd of ['godot', 'godot4']) {
    try {
      const resolved = execFileSync('which', [cmd], { encoding: 'utf-8' }).trim();
      if (resolved) candidates.push(resolved);
    } catch {
      // not in PATH
    }
  }

  for (const bin of candidates) {
    try {
      fs.accessSync(bin, fs.constants.X_OK);
      const out = execFileSync(bin, ['--version'], {
        encoding: 'utf-8',
        timeout: 8000,
      }).trim();
      return {
        available: true,
        path: bin,
        version: out.split(/\r?\n/)[0] || 'Godot 4.x',
        detail: `Godot binary detected at ${bin}`,
      };
    } catch {
      continue;
    }
  }

  return {
    available: false,
    path: null,
    version: null,
    detail:
      'Godot headless binary not installed in this container runtime. Static GDScript 2.0 / TSCN / Shader audit ran instead; engine verification is honestly marked skipped.',
  };
}

export function probeGodotClassDB(): {
  available: boolean;
  version: string | null;
  classes: string[];
  detail: string;
} {
  const probe = probeGodotBinary();
  if (!probe.available || !probe.path) {
    return {
      available: false,
      version: null,
      classes: [],
      detail: probe.detail,
    };
  }
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hg-classdb-'));
  try {
    fs.writeFileSync(
      path.join(tmpDir, 'project.godot'),
      'config_version=5\n[application]\nconfig/name="hyperGames Probe"\n',
      'utf-8'
    );
    fs.writeFileSync(
      path.join(tmpDir, 'probe.gd'),
      `extends SceneTree
func _initialize() -> void:
    var classes: Array[String] = []
    for c in ClassDB.get_class_list():
        classes.append(String(c))
    print("HG_BEGIN")
    print(JSON.stringify({"version": Engine.get_version_info().get("string", ""), "classes": classes}))
    print("HG_END")
    quit()
`,
      'utf-8'
    );
    const res = spawnSync(
      probe.path,
      ['--headless', '--path', tmpDir, '--script', 'res://probe.gd'],
      { encoding: 'utf-8', timeout: 15000 }
    );
    const combined = `${res.stdout || ''}\n${res.stderr || ''}`;
    const match = /HG_BEGIN\s*(\{[\s\S]*?\})\s*HG_END/.exec(combined);
    if (res.status === 0 && match) {
      const parsed = JSON.parse(match[1]);
      return {
        available: true,
        version: parsed.version || probe.version,
        classes: Array.isArray(parsed.classes) ? parsed.classes : [],
        detail: 'ClassDB read live from installed Godot engine.',
      };
    }
    return {
      available: false,
      version: probe.version,
      classes: [],
      detail: `Failed to read ClassDB (exit ${res.status ?? -1}).`,
    };
  } catch (err) {
    return {
      available: false,
      version: probe.version,
      classes: [],
      detail: `ClassDB probe error: ${(err as Error).message}`,
    };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

const KNOWN_EDITOR_DIALOG_BUG =
  'Attempting to parent and popup a dialog that already has a parent.';

function extractEngineDiagnostics(text: string): {
  errors: string[];
  warnings: string[];
} {
  const errors = new Set<string>();
  const warnings = new Set<string>();
  for (const line of text.split(/\r?\n/)) {
    const scriptErr = /SCRIPT ERROR:\s*(.*)/.exec(line);
    if (scriptErr) {
      errors.add(`SCRIPT ERROR: ${scriptErr[1].trim()}`);
      continue;
    }
    const err = /(?<!SCRIPT )ERROR:\s*(.*)/.exec(line);
    if (err) {
      const msg = err[1].trim();
      if (!msg.startsWith(KNOWN_EDITOR_DIALOG_BUG)) {
        errors.add(msg);
      }
      continue;
    }
    const warn = /WARNING:\s*(.*)/.exec(line);
    if (warn) {
      warnings.add(warn[1].trim());
    }
  }
  return {
    errors: Array.from(errors),
    warnings: Array.from(warnings),
  };
}

function cleanGodotLines(text: string): string[] {
  const ansiRe = /\u001b\[[0-9;]*m/g;
  return text
    .split(/\r?\n/)
    .map((line) => line.replace(ansiRe, '').trimEnd())
    .filter((line) => line.trim().length > 0);
}

export function runGodotVerification(
  projectDir: string,
  log: (msg: string) => void
): GodotVerificationReport {
  const startedAt = Date.now();
  const graphicalRenderSupported = Boolean(process.env.DISPLAY || process.env.WAYLAND_DISPLAY);
  const probe = probeGodotBinary();
  if (!probe.available || !probe.path) {
    return {
      status: 'skipped',
      stage: 'probe',
      godotPath: null,
      godotVersion: null,
      detail: probe.detail,
      errors: [],
      warnings: [],
      playtestStatus: 'skipped',
      graphicalRenderSupported,
      durationMs: Date.now() - startedAt,
      stages: {
        importOk: false,
        smokeOk: false,
        playtestOk: false,
        framesExecuted: 0,
        playtestChecks: [],
      },
      executionLogs: [],
    };
  }

  const godot = probe.path;
  const executionLogs: string[] = [];
  const pushStageLog = (prefix: string, rawText: string) => {
    for (const ln of cleanGodotLines(rawText).slice(0, 50)) {
      executionLogs.push(`[${prefix}] ${ln}`);
    }
  };

  log(`Running real Godot headless import via ${godot} (${probe.version})...`);
  const imp = spawnSync(
    godot,
    ['--headless', '--path', projectDir, '--import'],
    { encoding: 'utf-8', timeout: 120_000 }
  );
  const impOut = `${imp.stdout || ''}\n${imp.stderr || ''}`;
  pushStageLog('import', impOut);
  const impDiag = extractEngineDiagnostics(impOut);
  if (imp.status !== 0 || impDiag.errors.length > 0) {
    return {
      status: 'failed',
      stage: 'import',
      godotPath: godot,
      godotVersion: probe.version,
      detail: `Godot --import failed (exit=${imp.status ?? -1}).`,
      errors: impDiag.errors.length > 0 ? impDiag.errors : [impOut.slice(-800)],
      warnings: impDiag.warnings,
      playtestStatus: 'skipped',
      graphicalRenderSupported,
      durationMs: Date.now() - startedAt,
      stages: {
        importOk: false,
        smokeOk: false,
        playtestOk: false,
        framesExecuted: 0,
        playtestChecks: [],
      },
      executionLogs: executionLogs.slice(0, 140),
    };
  }

  const smokeFrames = 180;
  log(`Running Godot headless stability smoke test (${smokeFrames} frames)...`);
  const smoke = spawnSync(
    godot,
    ['--headless', '--path', projectDir, '--quit-after', String(smokeFrames)],
    { encoding: 'utf-8', timeout: 120_000 }
  );
  const smokeOut = `${smoke.stdout || ''}\n${smoke.stderr || ''}`;
  pushStageLog('smoke', smokeOut);
  const smokeDiag = extractEngineDiagnostics(smokeOut);
  const allWarnings = Array.from(new Set([...impDiag.warnings, ...smokeDiag.warnings]));
  if (smoke.status !== 0 || smokeDiag.errors.length > 0) {
    return {
      status: 'failed',
      stage: 'smoke',
      godotPath: godot,
      godotVersion: probe.version,
      detail: `Godot smoke test (${smokeFrames} frames) failed (exit=${smoke.status ?? -1}).`,
      errors: smokeDiag.errors.length > 0 ? smokeDiag.errors : [smokeOut.slice(-800)],
      warnings: allWarnings,
      playtestStatus: 'skipped',
      graphicalRenderSupported,
      durationMs: Date.now() - startedAt,
      stages: {
        importOk: true,
        smokeOk: false,
        playtestOk: false,
        framesExecuted: smokeFrames,
        playtestChecks: [],
      },
      executionLogs: executionLogs.slice(0, 140),
    };
  }

  const playtestFile = path.join(projectDir, 'tests', 'playtest.gd');
  if (!fs.existsSync(playtestFile)) {
    return {
      status: allWarnings.length > 0 ? 'ok_with_warnings' : 'ok',
      stage: 'complete',
      godotPath: godot,
      godotVersion: probe.version,
      detail: `Import & ${smokeFrames}-frame smoke test passed; playtest driver missing.`,
      errors: [],
      warnings: allWarnings,
      playtestStatus: 'skipped',
      graphicalRenderSupported,
      durationMs: Date.now() - startedAt,
      stages: {
        importOk: true,
        smokeOk: true,
        playtestOk: false,
        framesExecuted: smokeFrames,
        playtestChecks: [],
      },
      executionLogs: executionLogs.slice(0, 140),
    };
  }

  log('Executing real Godot playtest driver (res://tests/playtest.gd)...');
  const pt = spawnSync(
    godot,
    ['--headless', '--path', projectDir, '--script', 'res://tests/playtest.gd'],
    { encoding: 'utf-8', timeout: 120_000 }
  );
  const ptOut = `${pt.stdout || ''}\n${pt.stderr || ''}`;
  pushStageLog('playtest', ptOut);
  const ptDiag = extractEngineDiagnostics(ptOut);
  const combinedWarnings = Array.from(new Set([...allWarnings, ...ptDiag.warnings]));
  const playtestChecks = cleanGodotLines(ptOut).filter((ln) =>
    /(HG_TEST|\[TEST|PASS|FAIL|ASSERT|OK:|PLAYTEST)/i.test(ln)
  );
  const passCount = playtestChecks.filter((ln) => /\bPASS\b|\[TEST PASS\]|OK:/i.test(ln)).length;
  const playtestSrc = fs.readFileSync(playtestFile, 'utf-8');
  const expectedMultiChecks = (playtestSrc.match(/\[TEST PASS\]|PASS/gi) || []).length;

  if (
    pt.status !== 0 ||
    ptDiag.errors.length > 0 ||
    (expectedMultiChecks >= 3 && passCount < 3)
  ) {
    const errList =
      ptDiag.errors.length > 0
        ? ptDiag.errors
        : expectedMultiChecks >= 3 && passCount < 3
          ? [
              `Playtest exited prematurely after only ${passCount}/${expectedMultiChecks} expected PASS checks (check SceneTree._process returning true on frame 1).`,
            ]
          : [ptOut.slice(-800)];
    return {
      status: 'failed',
      stage: 'playtest',
      godotPath: godot,
      godotVersion: probe.version,
      detail: `Playtest driver failed (${passCount} checks passed, exit=${pt.status ?? -1}).`,
      errors: errList,
      warnings: combinedWarnings,
      playtestStatus: 'failed',
      graphicalRenderSupported,
      durationMs: Date.now() - startedAt,
      stages: {
        importOk: true,
        smokeOk: true,
        playtestOk: false,
        framesExecuted: smokeFrames,
        playtestChecks,
      },
      executionLogs: executionLogs.slice(0, 140),
    };
  }

  return {
    status: combinedWarnings.length > 0 ? 'ok_with_warnings' : 'ok',
    stage: 'complete',
    godotPath: godot,
    godotVersion: probe.version,
    detail: `Godot --import, ${smokeFrames}-frame smoke test, and playtest.gd passed${graphicalRenderSupported ? '' : ' (headless logic/physics verified; no GPU display server on host)'}.`,
    errors: [],
    warnings: combinedWarnings,
    playtestStatus: 'passed',
    graphicalRenderSupported,
    durationMs: Date.now() - startedAt,
    stages: {
      importOk: true,
      smokeOk: true,
      playtestOk: true,
      framesExecuted: smokeFrames,
      playtestChecks,
    },
    executionLogs: executionLogs.slice(0, 140),
  };
}
