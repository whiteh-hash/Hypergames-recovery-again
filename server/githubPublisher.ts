import fs from 'node:fs';
import path from 'node:path';
import {
  clearGitHubConfig,
  loadGitHubConfig,
  PROJECTS_DIR,
  saveGitHubConfig,
} from './store.ts';
import type { GitHubPublishInfo } from './types.ts';

const GH_API = process.env.HIPERGAMES_GH_API || 'https://api.github.com';
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const BLOB_BATCH_SIZE = 5;

function ghHeaders(token: string): Record<string, string> {
  return {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'hyperGames-Studio',
    'Content-Type': 'application/json',
  };
}

export async function verifyAndSaveGitHubToken(token: string): Promise<{
  ok: boolean;
  username?: string;
  avatarUrl?: string;
  scopes?: string[];
  error?: string;
}> {
  const trimmed = token.trim().replace(/^(Bearer|token)\s+/i, '').trim();
  if (!trimmed) {
    return { ok: false, error: 'El token de GitHub no puede estar vacío.' };
  }
  try {
    const resp = await fetch(`${GH_API}/user`, {
      headers: ghHeaders(trimmed),
    });
    const rawBody = await resp.text();
    let data: { login?: string; avatar_url?: string; message?: string } = {};
    try {
      data = JSON.parse(rawBody);
    } catch {
      // ignore non-json
    }
    if (!resp.ok) {
      const ghMsg = data.message ? `: ${data.message}` : '';
      return {
        ok: false,
        error:
          resp.status === 401
            ? `Token de GitHub inválido o expirado (HTTP 401${ghMsg}).`
            : `GitHub rechazó la autenticación (HTTP ${resp.status}${ghMsg}).`,
      };
    }
    if (!data.login) {
      return { ok: false, error: 'Respuesta inesperada de GitHub /user.' };
    }

    const scopeHeader = resp.headers.get('x-oauth-scopes');
    const scopes = scopeHeader
      ? scopeHeader
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : [];

    // Classic PATs (ghp_ / gho_) report x-oauth-scopes; require 'repo' or 'public_repo'
    if (
      (trimmed.startsWith('ghp_') || trimmed.startsWith('gho_')) &&
      scopeHeader !== null &&
      !scopes.includes('repo') &&
      !scopes.includes('public_repo')
    ) {
      return {
        ok: false,
        error: `El token de @${data.login} es válido pero no tiene permiso 'repo' (scopes actuales: ${scopes.join(', ') || 'ninguno'}). Genera uno marcando la casilla 'repo'.`,
      };
    }

    saveGitHubConfig({
      token: trimmed,
      username: data.login,
      avatarUrl: data.avatar_url,
      verifiedAt: Date.now(),
    });
    return { ok: true, username: data.login, avatarUrl: data.avatar_url, scopes };
  } catch (err) {
    return { ok: false, error: `Error de red al conectar con GitHub: ${(err as Error).message}` };
  }
}

export function disconnectGitHub(): void {
  clearGitHubConfig();
}

export function slugifyRepoName(title: string, jobId: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return `hypergames-${base || 'game'}-${jobId.slice(-6)}`.replace(/--+/g, '-');
}

const EXCLUDED_DIRS = new Set([
  '.aistudio',
  '.godot',
  '.git',
  'node_modules',
  'dist',
  '__pycache__',
]);

const EXCLUDED_WORKSPACE_PATHS = new Set([
  '.env',
  '.env.local',
  '.env.production',
  'server.js',
  'public/assets/aistudio',
  '.hypergames_data/provider.json',
  '.hypergames_data/github.json',
  '.hypergames_data/bin',
  '.hypergames_data/artifacts',
]);

export function collectWorkspaceUploadFiles(
  dir: string,
  root: string,
  excludeWorkspaceNoise = false
): { filesMap: Map<string, Buffer>; skippedFiles: string[] } {
  const filesMap = new Map<string, Buffer>();
  const skippedFiles: string[] = [];

  const walk = (currentDir: string) => {
    for (const entry of fs.readdirSync(currentDir, { withFileTypes: true })) {
      if (EXCLUDED_DIRS.has(entry.name)) continue;
      const full = path.join(currentDir, entry.name);
      const rel = path.relative(root, full).replace(/\\/g, '/');

      if (
        excludeWorkspaceNoise &&
        (EXCLUDED_WORKSPACE_PATHS.has(rel) ||
          rel.startsWith('public/assets/aistudio/') ||
          rel.startsWith('.hypergames_data/bin/') ||
          rel.startsWith('.hypergames_data/artifacts/') ||
          rel.endsWith('.tmp'))
      ) {
        continue;
      }

      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile()) {
        const buf = fs.readFileSync(full);
        if (buf.length <= MAX_UPLOAD_BYTES) {
          filesMap.set(rel, buf);
        } else {
          skippedFiles.push(`${rel} (${(buf.length / (1024 * 1024)).toFixed(1)} MB)`);
        }
      }
    }
  };

  walk(dir);
  return { filesMap, skippedFiles };
}

async function createBlobWithRetry(
  owner: string,
  repo: string,
  headers: Record<string, string>,
  relPath: string,
  buf: Buffer
): Promise<{ path: string; mode: string; type: string; sha: string }> {
  let lastStatus = 0;
  for (let attempt = 0; attempt < 2; attempt++) {
    const blobRes = await fetch(`${GH_API}/repos/${owner}/${repo}/git/blobs`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        content: buf.toString('base64'),
        encoding: 'base64',
      }),
    });
    if (blobRes.ok) {
      const blobData = (await blobRes.json()) as { sha: string };
      return {
        path: relPath,
        mode: '100644',
        type: 'blob',
        sha: blobData.sha,
      };
    }
    lastStatus = blobRes.status;
    if (blobRes.status < 500 && blobRes.status !== 403 && blobRes.status !== 429) {
      break;
    }
    await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
  }
  throw new Error(`Error al subir ${relPath} (HTTP ${lastStatus}).`);
}

async function pushFilesToRepo(params: {
  owner: string;
  token: string;
  repo: string;
  isPrivate: boolean;
  description: string;
  commitMessage: string;
  filesMap: Map<string, Buffer>;
  skippedFiles?: string[];
  includedProjects?: string[];
}): Promise<GitHubPublishInfo> {
  const {
    owner,
    token,
    repo,
    isPrivate,
    description,
    commitMessage,
    filesMap,
    skippedFiles = [],
    includedProjects = [],
  } = params;
  const headers = ghHeaders(token);

  // 1. Check if repo exists; create if 404
  const repoRes = await fetch(`${GH_API}/repos/${owner}/${repo}`, { headers });
  let defaultBranch = 'main';
  if (repoRes.status === 404) {
    const createRes = await fetch(`${GH_API}/user/repos`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        name: repo,
        private: isPrivate,
        auto_init: true,
        description,
      }),
    });
    if (!createRes.ok) {
      const errTxt = await createRes.text();
      const hint =
        createRes.status === 403
          ? ' Verifica que tu token tenga permiso repo (clásico) o Administration + Contents Write (fine-grained).'
          : '';
      throw new Error(`No se pudo crear el repositorio (${createRes.status}): ${errTxt.slice(0, 200)}${hint}`);
    }
    const created = (await createRes.json()) as { default_branch?: string };
    defaultBranch = created.default_branch || 'main';
  } else if (!repoRes.ok) {
    throw new Error(`No se pudo inspeccionar el repositorio (HTTP ${repoRes.status}).`);
  } else {
    const existing = (await repoRes.json()) as { default_branch?: string };
    defaultBranch = existing.default_branch || 'main';
  }

  // 2. Get HEAD ref commit + base tree
  const refRes = await fetch(
    `${GH_API}/repos/${owner}/${repo}/git/ref/heads/${defaultBranch}`,
    { headers }
  );
  if (!refRes.ok) {
    throw new Error(
      `La rama '${defaultBranch}' no está inicializada en GitHub (HTTP ${refRes.status}).`
    );
  }
  const refData = (await refRes.json()) as { object: { sha: string } };
  const parentSha = refData.object.sha;

  const commitRes = await fetch(
    `${GH_API}/repos/${owner}/${repo}/git/commits/${parentSha}`,
    { headers }
  );
  if (!commitRes.ok) {
    throw new Error(`No se pudo leer el commit padre (HTTP ${commitRes.status}).`);
  }
  const commitData = (await commitRes.json()) as { tree: { sha: string } };

  // 3. Upload blobs via Git Database API in small batches (does not require local git binary)
  const entries = Array.from(filesMap.entries());
  const treeEntries: Array<{
    path: string;
    mode: string;
    type: string;
    sha: string;
  }> = [];

  for (let i = 0; i < entries.length; i += BLOB_BATCH_SIZE) {
    const batch = entries.slice(i, i + BLOB_BATCH_SIZE);
    const uploaded = await Promise.all(
      batch.map(([relPath, buf]) => createBlobWithRetry(owner, repo, headers, relPath, buf))
    );
    treeEntries.push(...uploaded);
  }

  // 4. Create Git tree
  const treeRes = await fetch(`${GH_API}/repos/${owner}/${repo}/git/trees`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      base_tree: commitData.tree.sha,
      tree: treeEntries,
    }),
  });
  if (!treeRes.ok) {
    throw new Error(`Error al crear árbol Git (HTTP ${treeRes.status}).`);
  }
  const treeData = (await treeRes.json()) as { sha: string };

  // 5. Create Commit
  const newCommitRes = await fetch(`${GH_API}/repos/${owner}/${repo}/git/commits`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      message: commitMessage,
      tree: treeData.sha,
      parents: [parentSha],
    }),
  });
  if (!newCommitRes.ok) {
    throw new Error(`Error al crear commit Git (HTTP ${newCommitRes.status}).`);
  }
  const newCommit = (await newCommitRes.json()) as { sha: string };

  // 6. Update Branch Ref
  const updateRefRes = await fetch(
    `${GH_API}/repos/${owner}/${repo}/git/refs/heads/${defaultBranch}`,
    {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ sha: newCommit.sha }),
    }
  );
  if (!updateRefRes.ok) {
    throw new Error(`Error al actualizar rama (HTTP ${updateRefRes.status}).`);
  }

  return {
    status: 'published',
    owner,
    repo,
    url: `https://github.com/${owner}/${repo}`,
    commitSha: newCommit.sha,
    branch: defaultBranch,
    publishedAt: Date.now(),
    uploadedFiles: treeEntries.length,
    includedProjects,
    skippedFiles: skippedFiles.length > 0 ? skippedFiles : undefined,
  };
}

export async function publishJobToGitHub(
  jobId: string,
  title: string,
  options: { repoName?: string; isPrivate?: boolean; commitMessage?: string }
): Promise<GitHubPublishInfo> {
  const cfg = loadGitHubConfig();
  if (!cfg.token || !cfg.username) {
    throw new Error('GitHub no está conectado. Guarda y verifica un Personal Access Token primero.');
  }
  const projectDir = path.join(PROJECTS_DIR, jobId);
  if (!fs.existsSync(projectDir)) {
    throw new Error('Los archivos del proyecto generado no están en disco.');
  }

  const repo = (options.repoName || slugifyRepoName(title, jobId))
    .replace(/[^A-Za-z0-9_.-]/g, '-')
    .slice(0, 80);

  const { filesMap, skippedFiles } = collectWorkspaceUploadFiles(projectDir, projectDir, false);

  return pushFilesToRepo({
    owner: cfg.username,
    token: cfg.token,
    repo,
    isPrivate: Boolean(options.isPrivate ?? true),
    description: `Godot 4 project authored by hyperGames Studio (${title})`,
    commitMessage: options.commitMessage || `hyperGames: publish ${title} (${jobId})`,
    filesMap,
    skippedFiles,
    includedProjects: [jobId],
  });
}

export async function publishWorkspaceToGitHub(options: {
  repoName?: string;
  isPrivate?: boolean;
  commitMessage?: string;
}): Promise<GitHubPublishInfo> {
  const cfg = loadGitHubConfig();
  if (!cfg.token || !cfg.username) {
    throw new Error('GitHub no está conectado. Guarda y verifica un Personal Access Token primero.');
  }
  const root = process.cwd();
  const repo = (options.repoName || 'hypergames-studio')
    .replace(/[^A-Za-z0-9_.-]/g, '-')
    .slice(0, 80);

  const { filesMap, skippedFiles } = collectWorkspaceUploadFiles(root, root, true);
  const includedProjects = fs.existsSync(PROJECTS_DIR)
    ? fs
        .readdirSync(PROJECTS_DIR, { withFileTypes: true })
        .filter((d) => d.isDirectory())
        .map((d) => d.name)
    : [];

  return pushFilesToRepo({
    owner: cfg.username,
    token: cfg.token,
    repo,
    isPrivate: Boolean(options.isPrivate ?? true),
    description: 'hyperGames Studio — Godot 4 Autonomous Authoring Control Plane',
    commitMessage: options.commitMessage || 'hyperGames Studio: full platform source + generated projects',
    filesMap,
    skippedFiles,
    includedProjects,
  });
}
