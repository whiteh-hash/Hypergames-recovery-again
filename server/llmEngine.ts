import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  auditGodotProject,
  probeGodotClassDB,
  runGodotVerification,
  sanitizeManifestFiles,
} from './godotValidator.ts';
import { packageProjectZip } from './packager.ts';
import {
  jobStore,
  loadExternalProvider,
  PROJECTS_DIR,
  redactSecrets,
} from './store.ts';
import type { GameDesignBible, JobRecord, ProjectBrief } from './types.ts';

const GEMINI_MODEL = process.env.HIPERGAMES_GEMINI_MODEL || 'gemini-3.6-flash';

const DESIGN_BIBLE_PROMPT = `You are hyperGames Art & Game Director.
Before a single line of Godot code is written, design a cohesive, visually distinctive, genre-authentic 2D or 3D GameDesignBible tailored specifically to the user's prompt.

STRICT ART & GAMEPLAY STANDARDS:
1. NO GEOMETRIC PROTOTYPES: Never design a player as "a circle with eyes" or "a bare gray box", obstacles as "red stars", or worlds as "an empty dark grid". Every project must look like a real indie video game with its own world, palette, lighting, and silhouette.
2. REAL ARTICULATED CHARACTERS: Whenever the game features a human, humanoid, creature, or character protagonist (runner, explorer, knight, courier, ninja, wizard, survivor, astronaut, etc.), set isHumanoid=true and design an articulated multi-part rig: head, torso, left_arm, right_arm, left_leg, right_leg, plus thematic gear (cape, backpack, visor, tool, weapon) with distinct animation states (idle breathing, walk/run stride, jump/fall pose, hurt recoil, victory celebration). For vehicles/vessels/mechs/orbs, design multi-part articulated hulls/chassis/rings/thrusters/wings.
3. COMPLETE WORLDS (2D OR 3D):
   - For 2D games: design a multi-layer environment with ParallaxBackground layers (atmospheric sky gradient + celestial/weather, far silhouettes like mountains/ruins/skyline, midground pillars/trees/arches), playable terrain/platforms/ground with surface trim, environmental props, a smoothing Camera2D, CPUParticles2D, and a custom canvas_item .gdshader.
   - For 3D games: design a rich spatial environment in Node3D with WorldEnvironment (ProceduralSkyMaterial + ambient light/fog/tonemap), DirectionalLight3D + accent OmniLight3D lights, multi-mesh terrain/islands/arena architecture (StaticBody3D + MeshInstance3D + StandardMaterial3D with PBR metallic/roughness/emission), articulated 3D character/entity MeshInstance3D hierarchies, smooth Camera3D follow/orbit rig, CPUParticles3D/GPUParticles3D, and a custom spatial .gdshader.
4. COHESIVE MECHANICS: Enemies, hazards, collectibles, and the win/loss goal must logically belong to the setting and create genuine challenge, risk-reward, and responsive game feel.

Output ONLY valid JSON matching the GameDesignBible schema.`;

const SYSTEM_PROMPT = `You are hyperGames Engine, an autonomous Godot 4.4+ game architect, technical artist, and programmer.
You author COMPLETE, SELF-CONTAINED, VISUALLY RICH, RUNNABLE Godot 4.x video games from scratch. Never reuse a hidden template game, return partial stubs, or produce geometric "circle-face on a dark grid" or "single untextured cube" tech demos.

MANDATORY GODOT 4 & VISUAL CRAFTSMANSHIP RULES:
1. Target Godot 4.4 / GDScript 2.0 (CharacterBody2D/3D, Node2D/Node3D, @export, @onready, await, FileAccess, DirAccess, move_and_slide() with zero args).
   - NEVER use Godot 3 APIs (KinematicBody2D, KinematicBody, Spatial, yield(), onready var, export(), File.new()).
   - In StandardMaterial3D (.tscn or .gd), use "transparency = 1" (TRANSPARENCY_ALPHA), NEVER "transparent = true".
   - In DirectionalLight3D / Environment: NEVER use deprecated Godot 3 properties.
2. 2D ARTICULATED HERO CHARACTERS & LAYERED WORLDS (when building a 2D game):
   - Build a real Node2D VisualRig inside CharacterBody2D (Shadow, BackLeg, BackArm, Torso, Head, FrontLeg, FrontArm or multi-part chassis) with shaded SVG textures + DustParticles (CPUParticles2D) + CollisionShape2D.
   - Animate the rig smoothly in GDScript (_animate_rig(delta)): idle breathing, opposing sinusoidal stride swings, jump/fall squash-and-stretch, facing flip, hurt recoil, victory pose.
   - Include ParallaxBackground with >= 2 ParallaxLayers, StaticBody2D terrain/platforms with Polygon2D + surface trim + props, Camera2D smoothing, CPUParticles2D, and an assigned .gdshader.
3. 3D ARTICULATED HEROES, SCULPTED WORLDS & SURVIVAL/GAMEPLAY SYSTEMS (when building a 3D game):
   - NEVER downgrade a 3D request into 2D. Root the 3D world in Node3D and use genuine 3D Godot 4 nodes:
     Main (Node3D)
       ├── WorldEnvironment (Environment + Sky + ProceduralSkyMaterial, subtle fog_density <= 0.004, natural daylight/golden-hour/alpine colors, NO magenta/pink fog wash)
       ├── SunLight (DirectionalLight3D with shadow_enabled = true, clean warm-white light_color)
       ├── Terrain & River & Vegetation (for natural/outdoor worlds: procedurally sculpt real 3D heightfield terrain via FastNoiseLite + SurfaceTool -> ArrayMesh + mesh.create_trimesh_shape() in StaticBody3D so hills, valleys, paths, riverbeds, and mountains have true 3D relief AND solid collision; sculpt 3D boulders/rocks, branched tree trunks + layered canopy leaves with foliage wind .gdshader, shrubs/grass clusters, and a 3D river using a transparent animated water shader_type spatial .gdshader)
       ├── Player (CharacterBody3D)
       │     ├── VisualRig (Node3D / Skeleton3D + BoneAttachment3D or articulated hierarchical joints: Hips, Torso with clothing trim, Neck, Head with Eyes + Iris + Pupils + Eyebrows + Nose + Mouth + Ears, LeftShoulder/Elbow/Hand/Fingers, RightShoulder/Elbow/Hand/Fingers + HandSocket for tools, LeftThigh/Knee/Shin/Foot, RightThigh/Knee/Shin/Foot with differentiated PBR shirt/pants/boots/skin StandardMaterial3D)
       │     ├── AnimationPlayer + GDScript animation controller driving idle, walk, run, jump, equip, and chop/strike animations cleanly
       │     └── CollisionShape3D (CapsuleShape3D / BoxShape3D aligned with feet)
       ├── CameraRig (Node3D + smooth 3rd-person orbit/follow Camera3D)
       ├── Interactive Props / Tools / Enemies / Objectives (e.g. modular 3D Axe attached to HandSocket when equipped and hidden when empty-handed; choppable trees with HitArea/health/impact flash/falling animation/wood log drops; collectibles & HUD)
       └── HUD (CanvasLayer with status, tool equip state, resource/score counters, mobile TouchControls / buttons, and clean feedback)
   - CRITICAL GODOT 4 RULES FOR PROCEDURAL MESHES / ANIMATIONPLAYER / SHADERS:
     * When using SurfaceTool: call st.begin(Mesh.PRIMITIVE_TRIANGLES), add vertices/normals/UVs/colors, call st.generate_normals(), and assign st.commit() to MeshInstance3D.mesh. Create collision cleanly via StaticBody3D + CollisionShape3D.shape = mesh.create_trimesh_shape() (and ensure character starts above terrain height or gets snapped via raycast/height_at(x,z) on _ready() so it NEVER falls through the world).
     * When using NoiseTexture2D / FastNoiseLite in code: set noise parameters cleanly and remember ImageTexture.create_from_image(img) works synchronously on headless Godot even when threaded texture baking hasn't ticked! Prefer synchronous procedural Image + ImageTexture.create_from_image(img) or vertex colors + StandardMaterial3D roughness/metallic/bump so headless verification never hits null texture errors.
     * Include real .gdshader files (shader_type spatial;) actually assigned to ShaderMaterials on scene nodes or scripts (never leave orphan .gdshader files).
     * Never use invalid Shader types or unclosed brackets in .tscn files.
4. REQUIRED PROJECT FILES:
   - "project.godot" (config_version=5, valid run/main_scene="res://scenes/main.tscn", input actions mapped cleanly)
   - Complete main scene + modular entity scenes (.tscn) + themed HUD + mobile touch controls cleanly wired to game actions
   - Real GDScript (.gd) implementing physics, articulated animation, tool equipping, gameplay interactions, win/loss/progression & restart
   - "tests/playtest.gd" extending SceneTree that loads res://scenes/main.tscn into root, runs multi-frame physics/gameplay tests, asserts every core mechanic requested by the user (e.g. terrain/world/river/trees loaded, humanoid face/rig/joints present, gravity & ground collision holding player on terrain, movement velocity/position delta, animation state changes, tool equip/unequip visibility in HandSocket, hit detection & counter on target, tree fall/state change & reward pickup, plus >= 120 physics stability steps), prints clear "[TEST PASS] ..." lines for each verified check, and quits 0 ONLY on pass (quit(1) on failure). CRITICAL: in Godot 4 SceneTree, "func _process(delta: float) -> bool:" MUST return "false" on ongoing frames and ONLY call "quit(0)"/"quit(1)" or return "true" once all frames finish (returning "true" exits immediately on frame 1!).
   - "export_presets.cfg" containing BOTH [preset.0] (platform="Android", name="Android", include_filter="", exclude_filter="") AND [preset.0.options] (arch/arm64-v8a=true, gradle_build/use_gradle_build=false)
   - "README.md" documenting world, controls, objective, mechanics, and file map
5. All "res://..." paths referenced anywhere MUST exist in your output files list. No placeholders, no TODOs, no external URLs, no binaries or shell scripts.
6. Output ONLY valid JSON matching the required schema.`;

const TRIVIAL_PROMPT_RE =
  /^(hola|hello|hi|hey|ping|test|prueba|ok|okay|status|health|\?+|!+|\.+)$/i;

export function isTrivialPrompt(prompt: string): boolean {
  const clean = prompt.trim();
  if (clean.length < 8) return true;
  if (TRIVIAL_PROMPT_RE.test(clean)) return true;
  const words = clean.split(/\s+/).filter(Boolean);
  return words.length < 2;
}

export function is3DConcept(
  prompt: string,
  existingFiles?: Record<string, string>
): boolean {
  if (
    /\b(3d|node3d|characterbody3d|rigidbody3d|staticbody3d|camera3d|meshinstance3d|directionallight3d|worldenvironment|spatial|tridimensional|low[\s-]?poly|first[\s-]?person|third[\s-]?person|primera persona|tercera persona|isom[eé]trico 3d|tablero 3d)\b/i.test(
      prompt
    )
  ) {
    return true;
  }
  if (existingFiles) {
    for (const [k, v] of Object.entries(existingFiles)) {
      if (
        k.endsWith('.tscn') &&
        /\b(Node3D|CharacterBody3D|Camera3D|MeshInstance3D|DirectionalLight3D)\b/.test(v)
      ) {
        return true;
      }
    }
  }
  return false;
}

interface RawAuthoringPayload {
  title: string;
  summary: string;
  genre: string;
  features: string[];
  controls: Record<string, string>;
  files: Record<string, string>;
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured in server environment secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function extractJsonObject(rawText: string): Record<string, unknown> {
  const cleaned = rawText
    .trim()
    .replace(/^\s*```(?:json)?\s*|\s*```\s*$/gi, '');
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start < 0 || end <= start) {
    throw new Error('Model did not return a JSON object.');
  }
  return JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>;
}

function parseDesignBible(rawText: string): GameDesignBible {
  const parsed = extractJsonObject(rawText);
  const proto = (parsed.protagonist || {}) as Record<string, unknown>;
  const world = (parsed.world || {}) as Record<string, unknown>;
  const cohesion = (parsed.cohesion || {}) as Record<string, unknown>;
  const gameplay = (parsed.gameplay || {}) as Record<string, unknown>;
  return {
    visualStyle: String(parsed.visualStyle || 'Illustrated 2D Indie').slice(0, 200),
    palette: Array.isArray(parsed.palette)
      ? parsed.palette.map((c) => String(c)).slice(0, 8)
      : ['#1E293B', '#F59E0B', '#38BDF8', '#10B981', '#F8FAFC'],
    atmosphere: String(parsed.atmosphere || '').slice(0, 400),
    lightingAndShader: String(parsed.lightingAndShader || '').slice(0, 400),
    protagonist: {
      archetype: String(proto.archetype || 'Articulated Adventurer').slice(0, 200),
      isHumanoid: Boolean(proto.isHumanoid ?? true),
      silhouetteDescription: String(proto.silhouetteDescription || '').slice(0, 500),
      rigParts: Array.isArray(proto.rigParts)
        ? proto.rigParts.map((x) => String(x)).slice(0, 14)
        : ['head', 'torso', 'left_arm', 'right_arm', 'left_leg', 'right_leg'],
      animationStates: Array.isArray(proto.animationStates)
        ? proto.animationStates.map((x) => String(x)).slice(0, 10)
        : ['idle', 'run', 'jump', 'hurt', 'victory'],
    },
    world: {
      setting: String(world.setting || '').slice(0, 400),
      parallaxLayers: Array.isArray(world.parallaxLayers)
        ? world.parallaxLayers.map((x) => String(x)).slice(0, 8)
        : [],
      playableTerrain: Array.isArray(world.playableTerrain)
        ? world.playableTerrain.map((x) => String(x)).slice(0, 10)
        : [],
      environmentalProps: Array.isArray(world.environmentalProps)
        ? world.environmentalProps.map((x) => String(x)).slice(0, 12)
        : [],
      cameraBehavior: String(world.cameraBehavior || 'Smooth Camera2D tracking').slice(0, 200),
    },
    cohesion: {
      obstaclesAndEnemies: Array.isArray(cohesion.obstaclesAndEnemies)
        ? cohesion.obstaclesAndEnemies.map((x) => String(x)).slice(0, 10)
        : [],
      collectiblesAndObjectives: Array.isArray(cohesion.collectiblesAndObjectives)
        ? cohesion.collectiblesAndObjectives.map((x) => String(x)).slice(0, 10)
        : [],
      thematicRationale: String(cohesion.thematicRationale || '').slice(0, 500),
    },
    gameplay: {
      coreLoop: String(gameplay.coreLoop || '').slice(0, 400),
      winCondition: String(gameplay.winCondition || '').slice(0, 300),
      lossCondition: String(gameplay.lossCondition || '').slice(0, 300),
      feelAndJuice: String(gameplay.feelAndJuice || '').slice(0, 400),
    },
  };
}

function parseJsonManifest(rawText: string): RawAuthoringPayload {
  const parsed = extractJsonObject(rawText);

  let filesObj: Record<string, string> = {};
  if (Array.isArray(parsed.files)) {
    for (const item of parsed.files) {
      if (
        item &&
        typeof item === 'object' &&
        typeof (item as { path?: unknown }).path === 'string' &&
        typeof (item as { content?: unknown }).content === 'string'
      ) {
        filesObj[(item as { path: string }).path] = (item as { content: string }).content;
      }
    }
  } else if (parsed.files && typeof parsed.files === 'object') {
    for (const [k, v] of Object.entries(parsed.files as Record<string, unknown>)) {
      if (typeof v === 'string') filesObj[k] = v;
    }
  }

  const controlsObj: Record<string, string> = {};
  if (Array.isArray(parsed.controls)) {
    for (const item of parsed.controls) {
      if (
        item &&
        typeof item === 'object' &&
        typeof (item as { action?: unknown }).action === 'string' &&
        typeof (item as { input?: unknown }).input === 'string'
      ) {
        controlsObj[(item as { action: string }).action] = (item as { input: string }).input;
      }
    }
  } else if (parsed.controls && typeof parsed.controls === 'object') {
    for (const [k, v] of Object.entries(parsed.controls as Record<string, unknown>)) {
      if (typeof v === 'string') controlsObj[k] = v;
    }
  }

  return {
    title: String(parsed.title || 'Untitled Godot Project').slice(0, 120),
    summary: String(parsed.summary || '').slice(0, 2000),
    genre: String(parsed.genre || 'Custom').slice(0, 120),
    features: Array.isArray(parsed.features)
      ? parsed.features.map((f) => String(f)).slice(0, 24)
      : [],
    controls: controlsObj,
    files: filesObj,
  };
}

const FALLBACK_GEMINI_MODELS = [
  'gemini-3.7-flash',
  'gemini-3.8-flash',
  'gemini-3-flash-preview',
  'gemini-3.5-flash',
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
];

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function formatUpstreamError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  const trimmed = raw.trim();
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as {
        error?: { code?: number; message?: string; status?: string };
      };
      if (parsed?.error?.message) {
        const code = parsed.error.code ? `HTTP ${parsed.error.code}` : 'Upstream';
        const status = parsed.error.status ? ` (${parsed.error.status})` : '';
        return redactSecrets(`${code}${status}: ${parsed.error.message}`);
      }
    } catch {
      // Fall through to raw message
    }
  }
  return redactSecrets(trimmed);
}

function isModelQuotaOrDeprecatedError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    msg.includes('perday') ||
    msg.includes('free_tier_requests') ||
    msg.includes('404') ||
    msg.includes('not_found') ||
    msg.includes('no longer available')
  );
}

function isRetryableUpstreamError(err: unknown): boolean {
  const name = err instanceof Error ? err.name.toLowerCase() : '';
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    name.includes('timeout') ||
    name.includes('abort') ||
    msg.includes('aborted') ||
    msg.includes('timeout') ||
    msg.includes('503') ||
    msg.includes('unavailable') ||
    msg.includes('high demand') ||
    msg.includes('429') ||
    msg.includes('resource_exhausted') ||
    msg.includes('500') ||
    msg.includes('502') ||
    msg.includes('504') ||
    msg.includes('overloaded') ||
    msg.includes('etimedout') ||
    msg.includes('econnreset') ||
    msg.includes('fetch failed') ||
    isModelQuotaOrDeprecatedError(err)
  );
}

const AUTHORING_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  required: ['title', 'summary', 'genre', 'features', 'controls', 'files'],
  properties: {
    title: { type: Type.STRING, description: 'Game title' },
    summary: { type: Type.STRING, description: 'Specific gameplay & architecture summary' },
    genre: { type: Type.STRING, description: 'Freeform game genre' },
    features: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Concrete implemented mechanics',
    },
    controls: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: ['action', 'input'],
        properties: {
          action: { type: Type.STRING },
          input: { type: Type.STRING },
        },
      },
    },
    files: {
      type: Type.ARRAY,
      description: 'Complete list of all Godot 4 project files',
      items: {
        type: Type.OBJECT,
        required: ['path', 'content'],
        properties: {
          path: { type: Type.STRING, description: 'Relative posix path, e.g. project.godot' },
          content: { type: Type.STRING, description: 'Complete file source content' },
        },
      },
    },
  },
};

const DESIGN_BIBLE_SCHEMA = {
  type: Type.OBJECT,
  required: [
    'visualStyle',
    'palette',
    'atmosphere',
    'lightingAndShader',
    'protagonist',
    'world',
    'cohesion',
    'gameplay',
  ],
  properties: {
    visualStyle: { type: Type.STRING },
    palette: { type: Type.ARRAY, items: { type: Type.STRING } },
    atmosphere: { type: Type.STRING },
    lightingAndShader: { type: Type.STRING },
    protagonist: {
      type: Type.OBJECT,
      required: ['archetype', 'isHumanoid', 'silhouetteDescription', 'rigParts', 'animationStates'],
      properties: {
        archetype: { type: Type.STRING },
        isHumanoid: { type: Type.BOOLEAN },
        silhouetteDescription: { type: Type.STRING },
        rigParts: { type: Type.ARRAY, items: { type: Type.STRING } },
        animationStates: { type: Type.ARRAY, items: { type: Type.STRING } },
      },
    },
    world: {
      type: Type.OBJECT,
      required: ['setting', 'parallaxLayers', 'playableTerrain', 'environmentalProps', 'cameraBehavior'],
      properties: {
        setting: { type: Type.STRING },
        parallaxLayers: { type: Type.ARRAY, items: { type: Type.STRING } },
        playableTerrain: { type: Type.ARRAY, items: { type: Type.STRING } },
        environmentalProps: { type: Type.ARRAY, items: { type: Type.STRING } },
        cameraBehavior: { type: Type.STRING },
      },
    },
    cohesion: {
      type: Type.OBJECT,
      required: ['obstaclesAndEnemies', 'collectiblesAndObjectives', 'thematicRationale'],
      properties: {
        obstaclesAndEnemies: { type: Type.ARRAY, items: { type: Type.STRING } },
        collectiblesAndObjectives: { type: Type.ARRAY, items: { type: Type.STRING } },
        thematicRationale: { type: Type.STRING },
      },
    },
    gameplay: {
      type: Type.OBJECT,
      required: ['coreLoop', 'winCondition', 'lossCondition', 'feelAndJuice'],
      properties: {
        coreLoop: { type: Type.STRING },
        winCondition: { type: Type.STRING },
        lossCondition: { type: Type.STRING },
        feelAndJuice: { type: Type.STRING },
      },
    },
  },
};

async function callGeminiStreamJson(
  modelName: string,
  systemInstruction: string,
  userContent: string,
  responseSchema: Record<string, unknown>,
  stageLabel: string,
  onLog?: (level: 'info' | 'warn', msg: string) => void
): Promise<string> {
  const ai = getGeminiClient();
  const isGemini4 = modelName.startsWith('gemini-4');
  const controller = new AbortController();
  const totalTimer = setTimeout(
    () => controller.abort(new Error('Request exceeded 360s total timeout')),
    360_000
  );
  let idleTimer: ReturnType<typeof setTimeout> | null = null;
  const resetIdle = (initial: boolean) => {
    if (idleTimer) clearTimeout(idleTimer);
    const ms = initial ? 120_000 : 50_000;
    idleTimer = setTimeout(
      () => controller.abort(new Error(`Stream idle timeout (${ms / 1000}s with no tokens)`)),
      ms
    );
  };
  resetIdle(true);

  try {
    const stream = await ai.models.generateContentStream({
      model: modelName,
      contents: userContent,
      config: {
        abortSignal: controller.signal,
        systemInstruction,
        ...(isGemini4
          ? { thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH } }
          : {}),
        responseMimeType: 'application/json',
        responseSchema,
      },
    });

    let fullText = '';
    let nextMilestone = 4096;
    for await (const chunk of stream) {
      resetIdle(false);
      const part = chunk.text || '';
      if (part) {
        fullText += part;
        if (fullText.length >= nextMilestone) {
          onLog?.(
            'info',
            `Streaming ${stageLabel} from ${modelName}: ${(fullText.length / 1024).toFixed(1)} KB received...`
          );
          nextMilestone += 6144;
        }
      }
    }

    if (!fullText.trim()) {
      throw new Error(`Model ${modelName} returned an empty response.`);
    }
    return fullText;
  } finally {
    clearTimeout(totalTimer);
    if (idleTimer) clearTimeout(idleTimer);
  }
}

async function callGeminiWithResilience<T>(
  systemInstruction: string,
  userContent: string,
  responseSchema: Record<string, unknown>,
  parser: (raw: string) => T,
  stageLabel: string,
  onLog?: (level: 'info' | 'warn', msg: string) => void
): Promise<{ result: T; modelUsed: string }> {
  const modelsToTry = Array.from(new Set([GEMINI_MODEL, ...FALLBACK_GEMINI_MODELS]));
  let lastError: unknown;

  for (let mIdx = 0; mIdx < modelsToTry.length; mIdx++) {
    const modelName = modelsToTry[mIdx];
    const maxAttempts = 3;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const rawText = await callGeminiStreamJson(
          modelName,
          systemInstruction,
          userContent,
          responseSchema,
          stageLabel,
          onLog
        );
        return { result: parser(rawText), modelUsed: modelName };
      } catch (err) {
        lastError = err;
        const readable = formatUpstreamError(err);
        if (!isRetryableUpstreamError(err)) {
          throw new Error(readable);
        }
        const immediateFallback = isModelQuotaOrDeprecatedError(err);
        if (!immediateFallback && attempt < maxAttempts) {
          const delayMs = 2500 * attempt + Math.floor(Math.random() * 800);
          onLog?.(
            'warn',
            `${modelName} transient failure (${readable}). Retrying in ${(delayMs / 1000).toFixed(1)}s (attempt ${attempt + 1}/${maxAttempts})...`
          );
          await sleep(delayMs);
        } else {
          if (mIdx + 1 < modelsToTry.length) {
            onLog?.(
              'warn',
              `${modelName} ${immediateFallback ? 'quota/model limit reached' : `remained unavailable after ${maxAttempts} attempts`}; switching to fallback model ${modelsToTry[mIdx + 1]}...`
            );
          }
          break;
        }
      }
    }
  }

  throw new Error(formatUpstreamError(lastError));
}

async function callOpenAICompatibleJson<T>(
  systemInstruction: string,
  userContent: string,
  parser: (raw: string) => T,
  onLog?: (level: 'info' | 'warn', msg: string) => void
): Promise<{
  result: T;
  providerId: string;
  model: string;
}> {
  const ext = loadExternalProvider();
  if (ext.mode !== 'openai_compatible' || !ext.baseUrl || !ext.apiKey || !ext.model) {
    throw new Error('External OpenAI-compatible provider is incomplete.');
  }
  const url = `${ext.baseUrl.replace(/\/+$/, '')}/chat/completions`;

  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const resp = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${ext.apiKey}`,
          'Content-Type': 'application/json',
          'User-Agent': 'hyperGames-Studio',
        },
        body: JSON.stringify({
          model: ext.model,
          temperature: 0.25,
          max_tokens: 16000,
          messages: [
            { role: 'system', content: systemInstruction },
            {
              role: 'user',
              content: userContent,
            },
          ],
        }),
      });
      if (!resp.ok) {
        const errText = redactSecrets((await resp.text()).slice(0, 300));
        const err = new Error(`External provider HTTP ${resp.status}: ${errText}`);
        if (attempt < 3 && (resp.status === 429 || resp.status >= 500)) {
          const delayMs = 2000 * attempt;
          onLog?.('warn', `External provider HTTP ${resp.status}; retrying in ${delayMs / 1000}s...`);
          await sleep(delayMs);
          continue;
        }
        throw err;
      }
      const data = (await resp.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const content = data?.choices?.[0]?.message?.content;
      if (!content) {
        throw new Error('External provider returned empty choices[0].message.content.');
      }
      return {
        result: parser(content),
        providerId: ext.label || 'openai-compatible',
        model: ext.model,
      };
    } catch (err) {
      if (attempt < 3 && isRetryableUpstreamError(err)) {
        const delayMs = 2000 * attempt;
        onLog?.('warn', `External request transient error; retrying in ${delayMs / 1000}s...`);
        await sleep(delayMs);
        continue;
      }
      throw err;
    }
  }
  throw new Error('External provider failed after retries.');
}

async function invokeDesignBible(
  userContent: string,
  onLog?: (level: 'info' | 'warn', msg: string) => void
): Promise<{
  bible: GameDesignBible;
  providerId: string;
  model: string;
}> {
  const ext = loadExternalProvider();
  if (ext.mode === 'openai_compatible' && ext.baseUrl && ext.apiKey && ext.model) {
    const out = await callOpenAICompatibleJson(
      DESIGN_BIBLE_PROMPT,
      userContent +
        '\n\nReturn strict JSON with keys: visualStyle, palette (array of 5 hex strings), atmosphere, lightingAndShader, protagonist ({archetype, isHumanoid, silhouetteDescription, rigParts, animationStates}), world ({setting, parallaxLayers, playableTerrain, environmentalProps, cameraBehavior}), cohesion ({obstaclesAndEnemies, collectiblesAndObjectives, thematicRationale}), gameplay ({coreLoop, winCondition, lossCondition, feelAndJuice}).',
      parseDesignBible,
      onLog
    );
    return { bible: out.result, providerId: out.providerId, model: out.model };
  }
  const { result, modelUsed } = await callGeminiWithResilience(
    DESIGN_BIBLE_PROMPT,
    userContent,
    DESIGN_BIBLE_SCHEMA,
    parseDesignBible,
    'GameDesignBible',
    onLog
  );
  return { bible: result, providerId: 'gemini', model: modelUsed };
}

async function invokeActiveAuthor(
  userContent: string,
  onLog?: (level: 'info' | 'warn', msg: string) => void
): Promise<{
  payload: RawAuthoringPayload;
  providerId: string;
  model: string;
}> {
  const ext = loadExternalProvider();
  if (ext.mode === 'openai_compatible' && ext.baseUrl && ext.apiKey && ext.model) {
    const out = await callOpenAICompatibleJson(
      SYSTEM_PROMPT,
      userContent +
        '\n\nReturn strict JSON with keys: title, summary, genre, features (array), controls (object), files (object mapping posix path -> complete file string).',
      parseJsonManifest,
      onLog
    );
    return { payload: out.result, providerId: out.providerId, model: out.model };
  }
  const { result, modelUsed } = await callGeminiWithResilience(
    SYSTEM_PROMPT,
    userContent,
    AUTHORING_RESPONSE_SCHEMA,
    parseJsonManifest,
    'Godot 4 manifest',
    onLog
  );
  return {
    payload: result,
    providerId: 'gemini',
    model: modelUsed,
  };
}

export async function verifyExternalOpenAICompatible(input: {
  baseUrl: string;
  apiKey: string;
  model: string;
}): Promise<{ ok: boolean; latencyMs: number; models?: string[]; error?: string }> {
  const started = Date.now();
  const baseUrl = input.baseUrl.replace(/\/+$/, '');
  const headers = {
    Authorization: `Bearer ${input.apiKey}`,
    'Content-Type': 'application/json',
  };

  let models: string[] | undefined;
  try {
    const modelsRes = await fetch(`${baseUrl}/models`, { headers });
    if (modelsRes.ok) {
      const mData = (await modelsRes.json()) as { data?: Array<{ id?: string }> };
      if (Array.isArray(mData?.data)) {
        models = mData.data
          .map((m) => m.id)
          .filter((id): id is string => Boolean(id))
          .slice(0, 120);
      }
    }
  } catch {
    // Some endpoints omit /models
  }

  try {
    const chatRes = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: input.model,
        max_tokens: 8,
        temperature: 0,
        messages: [{ role: 'user', content: 'Reply with OK' }],
      }),
    });
    const latencyMs = Date.now() - started;
    if (!chatRes.ok) {
      const txt = redactSecrets((await chatRes.text()).slice(0, 250));
      return {
        ok: false,
        latencyMs,
        models,
        error: `HTTP ${chatRes.status}: ${txt || 'Authentication or model failed.'}`,
      };
    }
    const json = (await chatRes.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const reply = json?.choices?.[0]?.message?.content;
    if (!reply || !reply.trim()) {
      return {
        ok: false,
        latencyMs,
        models,
        error: 'Endpoint returned HTTP 200 without choices[0].message.content.',
      };
    }
    return { ok: true, latencyMs, models };
  } catch (err) {
    return {
      ok: false,
      latencyMs: Date.now() - started,
      models,
      error: redactSecrets((err as Error).message),
    };
  }
}

function readExistingProjectFiles(dir: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!fs.existsSync(dir)) return out;
  const walk = (cur: string) => {
    for (const entry of fs.readdirSync(cur, { withFileTypes: true })) {
      if (entry.name === '.godot' || entry.name === '.git') continue;
      const full = path.join(cur, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile()) {
        const rel = path.relative(dir, full).replace(/\\/g, '/');
        if (rel === 'hypergames_manifest.json') continue;
        const stat = fs.statSync(full);
        if (stat.size <= 40_000) {
          out[rel] = fs.readFileSync(full, 'utf-8');
        }
      }
    }
  };
  walk(dir);
  return out;
}

function writeProjectToDisk(
  projectDir: string,
  files: Record<string, string>,
  brief: ProjectBrief
): void {
  if (fs.existsSync(projectDir)) {
    fs.rmSync(projectDir, { recursive: true, force: true });
  }
  fs.mkdirSync(projectDir, { recursive: true });
  for (const [rel, content] of Object.entries(files)) {
    const target = path.join(projectDir, rel);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, content, 'utf-8');
  }
  fs.writeFileSync(
    path.join(projectDir, 'hypergames_manifest.json'),
    JSON.stringify(brief, null, 2),
    'utf-8'
  );
}

export async function runAuthoringPipeline(job: JobRecord): Promise<void> {
  const projectDir = path.join(PROJECTS_DIR, job.jobId);
  try {
    job.status = 'running';
    job.step = 'planning';
    job.progress = 10;
    jobStore.appendLog(job, 'info', 'Probing runtime environment and Godot ClassDB...');

    const classDb = probeGodotClassDB();
    if (classDb.available) {
      jobStore.appendLog(
        job,
        'info',
        `Live Godot ClassDB probed (${classDb.version}): ${classDb.classes.length} classes.`
      );
    } else {
      jobStore.appendLog(
        job,
        'info',
        'No local Godot binary installed; targeting Godot 4.7 API + deterministic static AST audit.'
      );
    }

    let existingFiles: Record<string, string> = {};
    if (job.parentId) {
      const parentDir = path.join(PROJECTS_DIR, job.parentId);
      existingFiles = readExistingProjectFiles(parentDir);
      if (Object.keys(existingFiles).length === 0) {
        throw new Error(`Parent project ${job.parentId} files were not found on disk.`);
      }
      jobStore.appendLog(
        job,
        'info',
        `Loaded ${Object.keys(existingFiles).length} files from parent project ${job.parentId} for refinement.`
      );
    }

    const logCb = (lvl: 'info' | 'warn', msg: string) => jobStore.appendLog(job, lvl, msg);

    const runtimeClasses = classDb.available
      ? classDb.classes.filter((c) =>
          /^(Node|CharacterBody|RigidBody|StaticBody|Area|Collision|ConcavePolygon|ConvexPolygon|HeightMap|Camera|Sprite|AnimatedSprite|TileMap|Canvas|Control|Label|Button|ProgressBar|Panel|ColorRect|TextureRect|MeshInstance|ArrayMesh|SurfaceTool|MeshDataTool|BoxMesh|SphereMesh|CapsuleMesh|CylinderMesh|PlaneMesh|PrismMesh|TorusMesh|Skeleton3D|BoneAttachment3D|FastNoiseLite|NoiseTexture2D|Image|ImageTexture|StandardMaterial3D|ProceduralSkyMaterial|Light|WorldEnvironment|AudioStream|Timer|Animation|Shader|GPUParticles|CPUParticles|Navigation|SceneTree|Resource)/.test(
            c
          )
        )
      : [];

    const is3D = is3DConcept(job.prompt, existingFiles);

    // Step 1b: Art Direction, Character Rig & World Architecture Blueprint
    job.progress = 18;
    const parentJob = job.parentId ? jobStore.get(job.parentId) : undefined;
    let designBible: GameDesignBible | null = parentJob?.brief?.designBible || null;
    if (designBible) {
      jobStore.appendLog(
        job,
        'info',
        `Reusing parent Design Bible (${designBible.visualStyle}) for refinement.`
      );
    } else {
      jobStore.appendLog(
        job,
        'info',
        is3D
          ? 'Designing 3D visual identity, articulated mesh rig, and spatial world architecture...'
          : 'Designing visual identity, articulated character rig, and layered world architecture...'
      );
      try {
        const bibleInput = {
          task: job.parentId ? 'refine_existing_game' : 'create_new_game',
          dimension: is3D ? '3D' : '2D',
          user_prompt: job.prompt,
          existing_files: Object.keys(existingFiles).slice(0, 40),
        };
        const biblePrompt = job.parentId
          ? `Update or create the cohesive ${is3D ? '3D' : '2D'} GameDesignBible for refining this game: "${job.prompt}".\n\nCONTEXT:\n${JSON.stringify(bibleInput)}`
          : is3D
            ? `Design a rich, non-generic 3D GameDesignBible in Node3D with an articulated 3D mesh protagonist (multi-part Head/Torso/Limbs or multi-mesh hull), WorldEnvironment sky & lighting (DirectionalLight3D + OmniLight3D), sculptural 3D terrain/platforms/landmarks, spatial .gdshader FX, and cohesive 3D obstacles/objectives for: "${job.prompt}".\n\nCONTEXT:\n${JSON.stringify(bibleInput)}`
            : `Design a rich, non-generic 2D GameDesignBible with an articulated protagonist (humanoid anatomy parts if human/character-driven), multi-layer parallax setting, thematic terrain, and cohesive obstacles/mechanics for: "${job.prompt}".\n\nCONTEXT:\n${JSON.stringify(bibleInput)}`;
        const bibleRes = await invokeDesignBible(biblePrompt, logCb);
        designBible = bibleRes.bible;
        job.providerId = bibleRes.providerId;
        job.model = bibleRes.model;
        jobStore.appendLog(
          job,
          'info',
          `Art Bible ready (${designBible.visualStyle}): hero=${designBible.protagonist.archetype} [${designBible.protagonist.rigParts.join(', ')}], world="${designBible.world.setting}".`
        );
      } catch (bibleErr) {
        jobStore.appendLog(
          job,
          'warn',
          `Design Bible pass skipped (${formatUpstreamError(bibleErr)}); proceeding directly to authoring with full craftsmanship rules.`
        );
      }
    }

    job.step = 'authoring';
    job.progress = 34;
    jobStore.appendLog(
      job,
      'info',
      `Authoring complete ${is3D ? '3D ' : ''}Godot 4 project with ${job.providerId}/${job.model}...`
    );

    const baseContext = {
      task: job.parentId ? 'refine_existing_game' : 'create_new_game',
      dimension: is3D ? '3D' : '2D',
      user_prompt: job.prompt,
      godot_target: '4.7',
      design_bible: designBible,
      engine_inventory: classDb.available
        ? {
            available: true,
            version: classDb.version,
            total_classes: classDb.classes.length,
            runtime_classes: runtimeClasses.slice(0, 180),
          }
        : { available: false, target: 'Godot 4.7' },
      existing_project_files: existingFiles,
    };

    const userPrompt = job.parentId
      ? `Refine the existing ${is3D ? '3D ' : ''}Godot 4 project according to this request: "${job.prompt}". Preserve working mechanics, ensure articulated character visuals and ${is3D ? '3D spatial lighting, meshes, materials, and Camera3D depth' : 'multi-layer parallax/terrain depth'}, remove obsolete files if replaced, and return the COMPLETE updated file manifest.\n\nCONTEXT:\n${JSON.stringify(baseContext)}`
      : is3D
        ? `Create a brand-new, visually rich, crystal-clear, playable 3D Godot 4 game in Node3D from scratch for this concept: "${job.prompt}". Follow the design_bible strictly: use Node3D / CharacterBody3D / StaticBody3D / Skeleton3D or hierarchical VisualRig joints, AnimationPlayer + GDScript state animations, procedural sculpted terrain (SurfaceTool + FastNoiseLite -> ArrayMesh + trimesh collision) or detailed multi-mesh terrain when natural landscapes are requested, natural lighting (WorldEnvironment + crisp ProceduralSkyMaterial + DirectionalLight3D with shadow_enabled=true + subtle fog_density <= 0.004, NO pink fog wash), shader_type spatial .gdshader materials (water/foliage/FX), modular interactive scenes, HUD + mobile touch controls, export_presets.cfg with [preset.0] and [preset.0.options], and a comprehensive tests/playtest.gd printing "[TEST PASS] ..." lines for every verified gameplay mechanic and multi-frame stability check. Do NOT downgrade to 2D or ParallaxBackground.\n\nCONTEXT:\n${JSON.stringify(baseContext)}`
        : `Create a brand-new, visually rich, complete, playable 2D Godot 4 game from scratch for this concept: "${job.prompt}". Follow the design_bible strictly: build articulated multi-part character SVG rigs + procedural/keyframed animations, ParallaxBackground sky & horizon layers, playable terrain/platforms/props, assigned .gdshader + CPUParticles2D juice, and coherent obstacles/objectives. Do not use circle-face placeholders or flat grid backgrounds.\n\nCONTEXT:\n${JSON.stringify(baseContext)}`;

    let { payload, providerId, model } = await invokeActiveAuthor(userPrompt, logCb);
    job.providerId = providerId;
    job.model = model;

    // Step: Static Contract Audit + Visual Craftsmanship + Multi-Pass Autonomous Repair
    job.step = 'auditing';
    job.progress = 55;
    let sanitized = sanitizeManifestFiles(payload.files);
    let audit = auditGodotProject(sanitized.files);
    let repairAttempts = 0;
    const maxStaticRepairs = 2;

    while (
      (sanitized.errors.length > 0 || audit.status === 'failed') &&
      repairAttempts < maxStaticRepairs
    ) {
      repairAttempts++;
      const errorList = [
        ...sanitized.errors,
        ...audit.findings
          .filter((f) => f.severity === 'error')
          .map((f) => `[${f.file}] (${f.rule}) ${f.message}`),
      ];
      job.step = 'repairing';
      job.progress = 58 + repairAttempts * 8;
      jobStore.appendLog(
        job,
        'warn',
        `Static contract & quality audit found ${errorList.length} defect(s). Running autonomous repair pass ${repairAttempts}/${maxStaticRepairs}...`
      );
      for (const err of errorList.slice(0, 6)) {
        jobStore.appendLog(job, 'warn', `  Defect: ${err}`);
      }

      const repairPrompt = `${job.prompt}

AUTONOMOUS REPAIR PASS ${repairAttempts}/${maxStaticRepairs}:
Your generated ${is3D ? '3D ' : ''}Godot 4 project failed deterministic static & visual-quality verification with these exact errors:
- ${errorList.slice(0, 12).join('\n- ')}

Fix every defect above while keeping the original game identity, articulated character rig, ${is3D ? '3D meshes/materials/lighting/WorldEnvironment/Camera3D/CollisionShape3D' : 'layered parallax world, terrain'}, and mechanics from design_bible. Return the COMPLETE updated manifest.
DESIGN_BIBLE:\n${JSON.stringify(designBible)}
CURRENT FILES:\n${JSON.stringify(sanitized.files)}`;

      const repaired = await invokeActiveAuthor(repairPrompt, logCb);
      payload = repaired.payload;
      providerId = repaired.providerId;
      model = repaired.model;
      job.providerId = providerId;
      job.model = model;
      sanitized = sanitizeManifestFiles(payload.files);
      audit = auditGodotProject(sanitized.files);
    }

    job.staticAudit = audit;
    if (audit.status === 'failed') {
      jobStore.appendLog(
        job,
        'error',
        `Static audit finished with ${audit.findings.filter((f) => f.severity === 'error').length} remaining error(s).`
      );
    } else {
      const qm = audit.qualityMetrics;
      const qualityTag = qm
        ? ` | rig=${qm.hasArticulatedCharacter ? 'ok' : 'no'}, parallax=${qm.hasParallaxWorld ? 'ok' : 'no'}, fx=${qm.hasAtmosphereOrShader ? 'ok' : 'no'}, svgAvg=${qm.avgSvgPrimitives}`
        : '';
      jobStore.appendLog(
        job,
        'success',
        `Static Godot 4 audit ${audit.status}: ${audit.sceneCount} scene(s), ${audit.scriptCount} script(s), ${audit.shaderCount} shader(s), ${audit.svgCount} SVG asset(s)${qualityTag}.`
      );
    }

    const brief: ProjectBrief = {
      generator: 'hypergames-author-engine',
      providerId,
      model,
      title: payload.title,
      summary: payload.summary,
      genre: payload.genre,
      features: payload.features,
      controls: payload.controls,
      files: Object.keys(sanitized.files).sort(),
      fileCount: Object.keys(sanitized.files).length,
      repairAttempts,
      prompt: job.prompt,
      designBible,
    };
    job.brief = brief;
    writeProjectToDisk(projectDir, sanitized.files, brief);

    // Step: Real Godot Headless Verification (if binary installed on host)
    job.step = 'verifying_godot';
    job.progress = 78;
    let verification = runGodotVerification(projectDir, (m) =>
      jobStore.appendLog(job, 'info', m)
    );

    let godotRepairPass = 0;
    while (verification.status === 'failed' && godotRepairPass < 3) {
      godotRepairPass++;
      job.step = 'repairing';
      job.progress = 82 + godotRepairPass * 3;
      jobStore.appendLog(
        job,
        'warn',
        `Godot engine reported ${verification.errors.length} runtime error(s) in stage '${verification.stage}'. Running live engine repair pass ${godotRepairPass}/3...`
      );
      const currentFiles = readExistingProjectFiles(projectDir);
      const godotRepairPrompt = `${job.prompt}

GODOT RUNTIME FAILURE REPAIR (${godotRepairPass}/3):
Real Godot headless execution failed at stage '${verification.stage}':
- ${verification.errors.slice(0, 10).join('\n- ')}
Recent Godot logs:
${(verification.executionLogs || []).slice(-25).join('\n')}

Fix the failing GDScript/TSCN files without changing or simplifying the game mechanics. Return the COMPLETE updated manifest.
CURRENT FILES:\n${JSON.stringify(currentFiles)}`;

      const rep = await invokeActiveAuthor(godotRepairPrompt, logCb);
      const repSanitized = sanitizeManifestFiles(rep.payload.files);
      const repAudit = auditGodotProject(repSanitized.files);
      job.staticAudit = repAudit;
      repairAttempts++;
      brief.repairAttempts = repairAttempts;
      brief.files = Object.keys(repSanitized.files).sort();
      brief.fileCount = brief.files.length;
      job.brief = brief;
      writeProjectToDisk(projectDir, repSanitized.files, brief);
      verification = runGodotVerification(projectDir, (m) =>
        jobStore.appendLog(job, 'info', m)
      );
    }

    job.godotVerification = verification;
    if (verification.status === 'skipped') {
      jobStore.appendLog(job, 'info', verification.detail);
    } else if (verification.status === 'failed') {
      jobStore.appendLog(job, 'error', `Godot verification failed: ${verification.detail}`);
    } else {
      jobStore.appendLog(
        job,
        'success',
        `Godot verification ${verification.status}: ${verification.detail}`
      );
    }

    // Step: Package real ZIP artifact
    job.step = 'packaging';
    job.progress = 92;
    const { info } = await packageProjectZip(projectDir, job.jobId);
    job.artifact = info;
    jobStore.appendLog(
      job,
      'success',
      `Packaged ${info.filename} (${Math.max(1, Math.round(info.sizeBytes / 1024))} KB, sha256 ${info.sha256.slice(0, 12)}...).`
    );

    job.status = 'done';
    job.step = 'done';
    job.progress = 100;
    jobStore.save(job);
  } catch (err) {
    const failedStep = job.step;
    job.status = 'error';
    job.step = 'error';
    job.error = formatUpstreamError(err);
    jobStore.appendLog(
      job,
      'error',
      `Pipeline failed during '${failedStep}': ${job.error}`
    );
  }
}
