import fs from 'node:fs';
import path from 'node:path';
import type {
  ExternalProviderConfig,
  GitHubAccountStatus,
  JobRecord,
  LogEntry,
} from './types.ts';

export const DATA_DIR = path.resolve(
  process.env.HIPERGAMES_DATA_DIR || path.join(process.cwd(), '.hypergames_data')
);
export const JOBS_DIR = path.join(DATA_DIR, 'jobs');
export const PROJECTS_DIR = path.join(DATA_DIR, 'projects');
export const ARTIFACTS_DIR = path.join(DATA_DIR, 'artifacts');
const PROVIDER_FILE = path.join(DATA_DIR, 'provider.json');
const GITHUB_FILE = path.join(DATA_DIR, 'github.json');

const SECRET_RE =
  /(sk-[A-Za-z0-9_-]{6,}|gsk_[A-Za-z0-9_-]{12,}|ghp_[A-Za-z0-9_-]{10,}|github_pat_[A-Za-z0-9_-]{10,}|AIza[A-Za-z0-9_-]{16,}|Bearer\s+[A-Za-z0-9._-]{6,})/g;

export function redactSecrets(input: string): string {
  if (!input) return input;
  return input.replace(SECRET_RE, '[REDACTED]');
}

export function maskSecret(secret?: string | null): string | null {
  if (!secret) return null;
  if (secret.length <= 8) return '••••';
  return `${secret.slice(0, 4)}••••••••${secret.slice(-4)}`;
}

export function ensureDataDirs(): void {
  for (const dir of [DATA_DIR, JOBS_DIR, PROJECTS_DIR, ARTIFACTS_DIR]) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function writeRestrictedJson(filePath: string, data: unknown): void {
  ensureDataDirs();
  const tmp = `${filePath}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), {
    encoding: 'utf-8',
    mode: 0o600,
  });
  fs.renameSync(tmp, filePath);
  try {
    fs.chmodSync(filePath, 0o600);
  } catch {
    // Ignore chmod error on restricted filesystems
  }
}

export function loadExternalProvider(): ExternalProviderConfig {
  ensureDataDirs();
  if (!fs.existsSync(PROVIDER_FILE)) {
    return { mode: 'gemini_builtin' };
  }
  try {
    const raw = JSON.parse(fs.readFileSync(PROVIDER_FILE, 'utf-8'));
    return {
      mode: raw?.mode === 'openai_compatible' ? 'openai_compatible' : 'gemini_builtin',
      baseUrl: raw?.baseUrl,
      model: raw?.model,
      apiKey: raw?.apiKey,
      label: raw?.label,
      verified: Boolean(raw?.verified),
      lastCheckedAt: raw?.lastCheckedAt,
      lastError: raw?.lastError,
    };
  } catch {
    return { mode: 'gemini_builtin' };
  }
}

export function saveExternalProvider(cfg: ExternalProviderConfig): void {
  writeRestrictedJson(PROVIDER_FILE, cfg);
}

export function clearExternalProvider(): void {
  if (fs.existsSync(PROVIDER_FILE)) {
    fs.unlinkSync(PROVIDER_FILE);
  }
}

export interface StoredGitHubConfig {
  token?: string;
  username?: string;
  avatarUrl?: string;
  verifiedAt?: number;
}

export function loadGitHubConfig(): StoredGitHubConfig {
  ensureDataDirs();
  if (!fs.existsSync(GITHUB_FILE)) return {};
  try {
    return JSON.parse(fs.readFileSync(GITHUB_FILE, 'utf-8')) as StoredGitHubConfig;
  } catch {
    return {};
  }
}

export function saveGitHubConfig(cfg: StoredGitHubConfig): void {
  writeRestrictedJson(GITHUB_FILE, cfg);
}

export function clearGitHubConfig(): void {
  if (fs.existsSync(GITHUB_FILE)) {
    fs.unlinkSync(GITHUB_FILE);
  }
}

export function getPublicGitHubStatus(): GitHubAccountStatus {
  const cfg = loadGitHubConfig();
  return {
    configured: Boolean(cfg.token),
    username: cfg.username || null,
    avatarUrl: cfg.avatarUrl || null,
    tokenMasked: maskSecret(cfg.token),
    verifiedAt: cfg.verifiedAt || null,
  };
}

class JobStore {
  private jobs = new Map<string, JobRecord>();
  private loaded = false;

  loadAll(): void {
    if (this.loaded) return;
    ensureDataDirs();
    const files = fs.readdirSync(JOBS_DIR).filter((f) => f.endsWith('.json'));
    for (const file of files) {
      try {
        const parsed = JSON.parse(
          fs.readFileSync(path.join(JOBS_DIR, file), 'utf-8')
        ) as JobRecord;
        if (!parsed?.jobId) continue;
        if (parsed.status === 'queued' || parsed.status === 'running') {
          parsed.status = 'error';
          parsed.step = 'interrupted';
          parsed.error = 'Process interrupted before completion. Use Retry to run again.';
          this.persist(parsed);
        }
        this.jobs.set(parsed.jobId, parsed);
      } catch {
        // Skip corrupt journal entry
      }
    }
    this.loaded = true;
  }

  persist(job: JobRecord): void {
    ensureDataDirs();
    const filePath = path.join(JOBS_DIR, `${job.jobId}.json`);
    const tmp = `${filePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(job, null, 2), 'utf-8');
    fs.renameSync(tmp, filePath);
  }

  get(jobId: string): JobRecord | undefined {
    this.loadAll();
    return this.jobs.get(jobId);
  }

  list(): JobRecord[] {
    this.loadAll();
    return Array.from(this.jobs.values()).sort((a, b) => b.createdAt - a.createdAt);
  }

  save(job: JobRecord): void {
    this.loadAll();
    job.updatedAt = Date.now();
    this.jobs.set(job.jobId, job);
    this.persist(job);
  }

  appendLog(
    job: JobRecord,
    level: LogEntry['level'],
    message: string
  ): void {
    const now = new Date();
    const timestamp = now.toISOString().slice(11, 19);
    job.logs.push({
      timestamp,
      level,
      stage: job.step,
      message: redactSecrets(message),
    });
    if (job.logs.length > 400) {
      job.logs = job.logs.slice(-400);
    }
    this.save(job);
  }

  delete(jobId: string): boolean {
    this.loadAll();
    const existed = this.jobs.delete(jobId);
    const journalPath = path.join(JOBS_DIR, `${jobId}.json`);
    if (fs.existsSync(journalPath)) fs.unlinkSync(journalPath);
    const projDir = path.join(PROJECTS_DIR, jobId);
    if (fs.existsSync(projDir)) fs.rmSync(projDir, { recursive: true, force: true });
    const zipPath = path.join(ARTIFACTS_DIR, `hipergames_${jobId}.zip`);
    if (fs.existsSync(zipPath)) fs.unlinkSync(zipPath);
    return existed;
  }
}

export const jobStore = new JobStore();
