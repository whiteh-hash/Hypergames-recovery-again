import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { buildTermuxBundle } from './server/bundleExporter.ts';
import { collectHostDiagnostics } from './server/diagnostics.ts';
import {
  disconnectGitHub,
  publishJobToGitHub,
  publishWorkspaceToGitHub,
  verifyAndSaveGitHubToken,
} from './server/githubPublisher.ts';
import {
  isTrivialPrompt,
  runAuthoringPipeline,
  verifyExternalOpenAICompatible,
} from './server/llmEngine.ts';
import { runGodotVerification } from './server/godotValidator.ts';
import { packageProjectZip } from './server/packager.ts';
import {
  ARTIFACTS_DIR,
  clearExternalProvider,
  ensureDataDirs,
  getPublicGitHubStatus,
  jobStore,
  loadExternalProvider,
  maskSecret,
  PROJECTS_DIR,
  saveExternalProvider,
} from './server/store.ts';
import type { JobRecord, PublicProviderStatus } from './server/types.ts';

const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';

function getPublicProviderStatus(): PublicProviderStatus {
  const ext = loadExternalProvider();
  const geminiAvailable = Boolean(process.env.GEMINI_API_KEY);
  const geminiModel = process.env.HIPERGAMES_GEMINI_MODEL || 'gemini-3.6-flash';
  const usingExternal =
    ext.mode === 'openai_compatible' &&
    Boolean(ext.baseUrl && ext.apiKey && ext.model);

  return {
    mode: usingExternal ? 'openai_compatible' : 'gemini_builtin',
    geminiAvailable,
    geminiModel,
    activeProviderId: usingExternal ? ext.label || 'openai-compatible' : 'gemini',
    activeLabel: usingExternal
      ? `${ext.label || 'Custom OpenAI-Compatible'}`
      : 'Google Gemini (Server Engine)',
    activeModel: usingExternal ? ext.model || 'custom' : geminiModel,
    externalConfigured: Boolean(ext.baseUrl && ext.apiKey && ext.model),
    externalBaseUrl: ext.baseUrl || null,
    externalModel: ext.model || null,
    externalApiKeyMasked: maskSecret(ext.apiKey),
    externalVerified: Boolean(ext.verified),
  };
}

function createJobRecord(prompt: string, parentId: string | null = null): JobRecord {
  const provider = getPublicProviderStatus();
  const now = Date.now();
  const job: JobRecord = {
    jobId: `hg_${now.toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
    prompt: prompt.trim(),
    parentId,
    status: 'queued',
    step: 'queued',
    progress: 0,
    providerId: provider.activeProviderId,
    model: provider.activeModel,
    brief: null,
    staticAudit: null,
    godotVerification: null,
    artifact: null,
    github: null,
    logs: [],
    error: null,
    createdAt: now,
    updatedAt: now,
  };
  jobStore.save(job);
  return job;
}

async function startServer() {
  ensureDataDirs();
  jobStore.loadAll();

  const app = express();
  app.use(express.json({ limit: '2mb' }));

  // ── Health & Diagnostics ───────────────────────────────────────────────
  app.get('/api/health', (_req, res) => {
    const prov = getPublicProviderStatus();
    res.json({
      ok: true,
      app: 'hyperGames Studio',
      provider: prov,
      githubConnected: getPublicGitHubStatus().configured,
    });
  });

  app.get('/api/diagnostics', (_req, res) => {
    res.json(collectHostDiagnostics());
  });

  // ── Providers (Gemini built-in server-side + optional external OpenAI-compatible) ──
  app.get('/api/providers', (_req, res) => {
    res.json(getPublicProviderStatus());
  });

  app.put('/api/providers/external', async (req, res) => {
    const { mode, baseUrl, model, apiKey, label, verifyNow } = req.body || {};
    if (mode === 'gemini_builtin') {
      const existing = loadExternalProvider();
      saveExternalProvider({ ...existing, mode: 'gemini_builtin' });
      res.json(getPublicProviderStatus());
      return;
    }

    const existing = loadExternalProvider();
    const resolvedUrl = String(baseUrl || existing.baseUrl || '').trim();
    const resolvedModel = String(model || existing.model || '').trim();
    const resolvedKey = String(apiKey || existing.apiKey || '').trim();
    const resolvedLabel = String(label || existing.label || 'OpenAI-Compatible').trim();

    if (!resolvedUrl || !/^https?:\/\//.test(resolvedUrl)) {
      res.status(400).json({ error: 'Provide a valid http:// or https:// Base URL.' });
      return;
    }
    if (!resolvedModel) {
      res.status(400).json({ error: 'Model ID is required.' });
      return;
    }
    if (!resolvedKey) {
      res.status(400).json({ error: 'Bearer token / API key is required for external endpoint.' });
      return;
    }

    let verified = false;
    let verifyResult: { ok: boolean; latencyMs: number; models?: string[]; error?: string } | null = null;
    if (verifyNow !== false) {
      verifyResult = await verifyExternalOpenAICompatible({
        baseUrl: resolvedUrl,
        apiKey: resolvedKey,
        model: resolvedModel,
      });
      if (!verifyResult.ok) {
        res.status(400).json({
          error: verifyResult.error || 'External endpoint verification failed.',
          verification: verifyResult,
        });
        return;
      }
      verified = true;
    }

    saveExternalProvider({
      mode: 'openai_compatible',
      baseUrl: resolvedUrl.replace(/\/+$/, ''),
      model: resolvedModel,
      apiKey: resolvedKey,
      label: resolvedLabel,
      verified,
      lastCheckedAt: Date.now(),
    });
    res.json({
      provider: getPublicProviderStatus(),
      verification: verifyResult,
    });
  });

  // ── GitHub Integration ─────────────────────────────────────────────────
  app.get('/api/github/status', (_req, res) => {
    res.json(getPublicGitHubStatus());
  });

  app.put('/api/github/token', async (req, res) => {
    const token = String(req.body?.token || '');
    const result = await verifyAndSaveGitHubToken(token);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json(getPublicGitHubStatus());
  });

  app.delete('/api/github/token', (_req, res) => {
    disconnectGitHub();
    res.json(getPublicGitHubStatus());
  });

  app.delete('/api/credentials', (_req, res) => {
    clearExternalProvider();
    disconnectGitHub();
    res.json({
      cleared: true,
      provider: getPublicProviderStatus(),
      github: getPublicGitHubStatus(),
    });
  });

  app.post('/api/github/publish-workspace', async (req, res) => {
    try {
      const published = await publishWorkspaceToGitHub({
        repoName: req.body?.repoName,
        isPrivate: req.body?.isPrivate ?? true,
        commitMessage: req.body?.commitMessage,
      });
      res.json({ github: published });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  // ── Jobs & Authoring Pipeline ──────────────────────────────────────────
  app.get('/api/jobs', (_req, res) => {
    res.json({ jobs: jobStore.list() });
  });

  app.post('/api/jobs', (req, res) => {
    const prompt = String(req.body?.prompt || '');
    if (isTrivialPrompt(prompt)) {
      res.status(400).json({
        error:
          'Describe a concrete game concept (genre, mechanics, controls, objective, or visual style). Short greetings or test pings are rejected.',
      });
      return;
    }

    const prov = getPublicProviderStatus();
    if (prov.mode === 'gemini_builtin' && !prov.geminiAvailable) {
      res.status(503).json({
        error:
          'No AI engine is configured on the server. Set GEMINI_API_KEY in environment secrets or connect an external OpenAI-compatible endpoint.',
      });
      return;
    }

    const job = createJobRecord(prompt);
    void runAuthoringPipeline(job);
    res.status(202).json({ job });
  });

  app.get('/api/jobs/:jobId', (req, res) => {
    const job = jobStore.get(req.params.jobId);
    if (!job) {
      res.status(404).json({ error: 'Job not found.' });
      return;
    }
    res.json({ job });
  });

  app.get('/api/jobs/:jobId/stream', (req, res) => {
    const job = jobStore.get(req.params.jobId);
    if (!job) {
      res.status(404).json({ error: 'Job not found.' });
      return;
    }
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');

    const sendSnapshot = () => {
      const current = jobStore.get(req.params.jobId);
      if (!current) return false;
      res.write(`data: ${JSON.stringify(current)}\n\n`);
      return current.status === 'done' || current.status === 'error';
    };

    if (sendSnapshot()) {
      res.end();
      return;
    }

    const timer = setInterval(() => {
      const finished = sendSnapshot();
      if (finished) {
        clearInterval(timer);
        res.end();
      }
    }, 500);

    req.on('close', () => {
      clearInterval(timer);
    });
  });

  app.get('/api/jobs/:jobId/files', (req, res) => {
    const job = jobStore.get(req.params.jobId);
    if (!job) {
      res.status(404).json({ error: 'Job not found.' });
      return;
    }
    const projectDir = path.join(PROJECTS_DIR, job.jobId);
    if (!fs.existsSync(projectDir)) {
      res.status(409).json({ error: 'Project files are not written yet.' });
      return;
    }

    const binaryExts = new Set(['.png', '.jpg', '.jpeg', '.webp', '.glb', '.gltf', '.bin', '.ogg', '.wav', '.mp3', '.ttf', '.otf']);
    const files: Record<string, string> = {};
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.name === '.godot' || entry.name === '.git') continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          walk(full);
        } else if (entry.isFile()) {
          const rel = path.relative(projectDir, full).replace(/\\/g, '/');
          const ext = path.posix.extname(rel).toLowerCase();
          if (binaryExts.has(ext)) {
            const sz = fs.statSync(full).size;
            files[rel] = `[binary asset: ${rel} (${sz} bytes)]`;
          } else {
            files[rel] = fs.readFileSync(full, 'utf-8');
          }
        }
      }
    };
    walk(projectDir);
    res.json({ jobId: job.jobId, files });
  });

  app.post('/api/jobs/:jobId/refine', (req, res) => {
    const parent = jobStore.get(req.params.jobId);
    if (!parent) {
      res.status(404).json({ error: 'Parent job not found.' });
      return;
    }
    if (parent.status !== 'done') {
      res.status(409).json({ error: 'Wait until the parent job finishes before refining.' });
      return;
    }
    const prompt = String(req.body?.prompt || '');
    if (isTrivialPrompt(prompt)) {
      res.status(400).json({ error: 'Describe the specific refinement or feature to add.' });
      return;
    }
    const child = createJobRecord(prompt, parent.jobId);
    void runAuthoringPipeline(child);
    res.status(202).json({ job: child });
  });

  app.post('/api/jobs/:jobId/verify', (req, res) => {
    const job = jobStore.get(req.params.jobId);
    if (!job) {
      res.status(404).json({ error: 'Job not found.' });
      return;
    }
    const projectDir = path.join(PROJECTS_DIR, job.jobId);
    if (!fs.existsSync(projectDir)) {
      res.status(409).json({ error: 'Project files are not written on disk.' });
      return;
    }
    const report = runGodotVerification(projectDir, (msg) => {
      jobStore.appendLog(job, 'info', msg);
    });
    job.godotVerification = report;
    jobStore.appendLog(
      job,
      report.status === 'failed' ? 'error' : report.status === 'skipped' ? 'warn' : 'success',
      `On-demand Godot verification (${report.status}): ${report.detail}`
    );
    jobStore.save(job);
    res.json({ job });
  });

  app.post('/api/jobs/:jobId/retry', (req, res) => {
    const job = jobStore.get(req.params.jobId);
    if (!job) {
      res.status(404).json({ error: 'Job not found.' });
      return;
    }
    if (job.status === 'running' || job.status === 'queued') {
      res.status(409).json({ error: 'Job is already running.' });
      return;
    }
    job.status = 'queued';
    job.step = 'queued';
    job.progress = 0;
    job.error = null;
    job.staticAudit = null;
    job.godotVerification = null;
    job.artifact = null;
    job.logs = [];
    jobStore.save(job);
    void runAuthoringPipeline(job);
    res.status(202).json({ job });
  });

  app.delete('/api/jobs/:jobId', (req, res) => {
    const deleted = jobStore.delete(req.params.jobId);
    if (!deleted) {
      res.status(404).json({ error: 'Job not found.' });
      return;
    }
    res.json({ deleted: true });
  });

  app.get('/api/jobs/:jobId/artifact', async (req, res) => {
    const job = jobStore.get(req.params.jobId);
    if (!job) {
      res.status(404).json({ error: 'Job not found.' });
      return;
    }
    const projectDir = path.join(PROJECTS_DIR, job.jobId);
    const filename = job.artifact?.filename || `hipergames_${job.jobId}.zip`;
    let zipPath = path.join(ARTIFACTS_DIR, filename);

    if (!fs.existsSync(zipPath)) {
      if (!fs.existsSync(projectDir)) {
        res.status(404).json({ error: 'Artifact and project files are missing on disk.' });
        return;
      }
      const packaged = await packageProjectZip(projectDir, job.jobId);
      zipPath = packaged.zipPath;
      job.artifact = packaged.info;
      jobStore.save(job);
    }

    res.download(zipPath, path.basename(zipPath));
  });

  app.post('/api/jobs/:jobId/github/publish', async (req, res) => {
    const job = jobStore.get(req.params.jobId);
    if (!job) {
      res.status(404).json({ error: 'Job not found.' });
      return;
    }
    if (job.status !== 'done' || !job.brief) {
      res.status(409).json({ error: 'Complete the build before publishing to GitHub.' });
      return;
    }
    try {
      const published = await publishJobToGitHub(job.jobId, job.brief.title, {
        repoName: req.body?.repoName,
        isPrivate: req.body?.isPrivate ?? true,
        commitMessage: req.body?.commitMessage,
      });
      job.github = published;
      jobStore.appendLog(
        job,
        'success',
        `Published to GitHub: ${published.url} (commit ${published.commitSha.slice(0, 7)})`
      );
      res.json({ github: published });
    } catch (err) {
      const msg = (err as Error).message;
      res.status(400).json({ error: msg });
    }
  });

  // ── Full Termux / Linux Tarball Bundle (.tar.gz) ───────────────────────
  app.get('/api/bundle/info', (req, res) => {
    try {
      const rebuild = req.query.rebuild === '1';
      const info = buildTermuxBundle(rebuild);
      res.json({
        filename: info.filename,
        sizeBytes: info.sizeBytes,
        sha256: info.sha256,
        createdAt: info.createdAt,
        includesDist: info.includesDist,
        includesServerJs: info.includesServerJs,
        includesPythonBackend: info.includesPythonBackend,
      });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.get('/api/bundle/download', (req, res) => {
    try {
      const rebuild = req.query.rebuild === '1';
      const info = buildTermuxBundle(rebuild);
      res.download(info.path, info.filename);
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // ── Vite Dev Middleware / Production Static Serve ───────────────────────
  const runningBundled = path.basename(process.argv[1] || '') === 'server.js';
  const distDir = path.resolve(process.cwd(), 'dist');
  const useViteDev = !isProd && !runningBundled;

  if (useViteDev) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const host = process.env.HIPERGAMES_HOST || '0.0.0.0';
  app.listen(PORT, host, () => {
    const displayHost = host === '0.0.0.0' ? '127.0.0.1' : host;
    console.log('============================================================');
    console.log(`  hyperGames Studio escuchando en http://${host}:${PORT}`);
    console.log(`  Abre el Frontend Web en:  http://${displayHost}:${PORT}`);
    console.log(`  API de diagnóstico:       http://${displayHost}:${PORT}/api/diagnostics`);
    console.log('============================================================');
  });
}

startServer().catch((err) => {
  console.error('Fatal server error:', err);
  process.exit(1);
});
