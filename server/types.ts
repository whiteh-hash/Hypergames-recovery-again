export type JobStatus = 'queued' | 'running' | 'done' | 'error';

export type JobStep =
  | 'queued'
  | 'planning'
  | 'authoring'
  | 'auditing'
  | 'repairing'
  | 'verifying_godot'
  | 'packaging'
  | 'done'
  | 'interrupted'
  | 'error';

export interface AuditFinding {
  severity: 'error' | 'warning';
  file: string;
  rule: string;
  message: string;
}

export interface ParsedSceneNode {
  name: string;
  type: string;
  parent: string;
  script?: string;
}

export interface ParsedSceneSummary {
  path: string;
  nodeCount: number;
  externalResources: string[];
  nodes: ParsedSceneNode[];
}

export interface AuditQualityMetrics {
  dimension?: '2D' | '3D';
  hasArticulatedCharacter: boolean;
  hasParallaxWorld: boolean;
  hasAtmosphereOrShader: boolean;
  avgSvgPrimitives: number;
}

export interface StaticAuditReport {
  status: 'passed' | 'passed_with_warnings' | 'failed';
  checkedAt: number;
  fileCount: number;
  sceneCount: number;
  scriptCount: number;
  shaderCount: number;
  svgCount: number;
  findings: AuditFinding[];
  scenes: ParsedSceneSummary[];
  qualityMetrics?: AuditQualityMetrics;
}

export interface GodotVerificationReport {
  status: 'ok' | 'ok_with_warnings' | 'failed' | 'skipped';
  stage: 'probe' | 'import' | 'smoke' | 'playtest' | 'complete';
  godotPath: string | null;
  godotVersion: string | null;
  detail: string;
  errors: string[];
  warnings: string[];
  playtestStatus: 'passed' | 'failed' | 'skipped';
  graphicalRenderSupported?: boolean;
  durationMs?: number;
  stages?: {
    importOk: boolean;
    smokeOk: boolean;
    playtestOk: boolean;
    framesExecuted: number;
    playtestChecks: string[];
  };
  executionLogs?: string[];
}

export interface ArtifactInfo {
  filename: string;
  sizeBytes: number;
  sha256: string;
  createdAt: number;
}

export interface GitHubPublishInfo {
  status: 'published' | 'error';
  owner: string;
  repo: string;
  url: string;
  commitSha: string;
  branch: string;
  publishedAt: number;
  workflowTriggered?: boolean;
  uploadedFiles?: number;
  includedProjects?: string[];
  skippedFiles?: string[];
  error?: string;
}

export interface GameDesignBible {
  visualStyle: string;
  palette: string[];
  atmosphere: string;
  lightingAndShader: string;
  protagonist: {
    archetype: string;
    isHumanoid: boolean;
    silhouetteDescription: string;
    rigParts: string[];
    animationStates: string[];
  };
  world: {
    setting: string;
    parallaxLayers: string[];
    playableTerrain: string[];
    environmentalProps: string[];
    cameraBehavior: string;
  };
  cohesion: {
    obstaclesAndEnemies: string[];
    collectiblesAndObjectives: string[];
    thematicRationale: string;
  };
  gameplay: {
    coreLoop: string;
    winCondition: string;
    lossCondition: string;
    feelAndJuice: string;
  };
}

export interface ProjectBrief {
  generator: string;
  providerId: string;
  model: string;
  title: string;
  summary: string;
  genre: string;
  features: string[];
  controls: Record<string, string>;
  files: string[];
  fileCount: number;
  repairAttempts: number;
  prompt: string;
  designBible?: GameDesignBible | null;
}

export interface LogEntry {
  timestamp: string;
  level: 'info' | 'warn' | 'error' | 'success';
  stage: JobStep;
  message: string;
}

export interface JobRecord {
  jobId: string;
  prompt: string;
  parentId: string | null;
  status: JobStatus;
  step: JobStep;
  progress: number;
  providerId: string;
  model: string;
  brief: ProjectBrief | null;
  staticAudit: StaticAuditReport | null;
  godotVerification: GodotVerificationReport | null;
  artifact: ArtifactInfo | null;
  github: GitHubPublishInfo | null;
  logs: LogEntry[];
  error: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface ExternalProviderConfig {
  mode: 'gemini_builtin' | 'openai_compatible';
  baseUrl?: string;
  model?: string;
  apiKey?: string;
  label?: string;
  verified?: boolean;
  lastCheckedAt?: number;
  lastError?: string;
}

export interface PublicProviderStatus {
  mode: 'gemini_builtin' | 'openai_compatible';
  geminiAvailable: boolean;
  geminiModel: string;
  activeProviderId: string;
  activeLabel: string;
  activeModel: string;
  externalConfigured: boolean;
  externalBaseUrl: string | null;
  externalModel: string | null;
  externalApiKeyMasked: string | null;
  externalVerified: boolean;
}

export interface GitHubAccountStatus {
  configured: boolean;
  username: string | null;
  avatarUrl: string | null;
  tokenMasked: string | null;
  verifiedAt: number | null;
}

export interface HostDiagnostics {
  checkedAt: number;
  nodeVersion: string;
  geminiEngineReady: boolean;
  geminiModel: string;
  activeEngineLabel: string;
  godotBinary: {
    available: boolean;
    path: string | null;
    version: string | null;
    detail: string;
  };
  toolchains: {
    git: string | null;
    python3: string | null;
    java: string | null;
    gradle: string | null;
  };
  pythonBackendPresent: boolean;
  storageDir: string;
  jobCount: number;
}
