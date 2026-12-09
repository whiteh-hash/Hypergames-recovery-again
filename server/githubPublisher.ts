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
const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;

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
  error?: string;
}> {
  const trimmed = token.trim();
  if (!trimmed) {
    return { ok: false, error: 'GitHub Personal Access Token cannot be empty.' };
  }
  try {
    const resp = await fetch(`${GH_API}/user`, {
      headers: ghHeaders(trimmed),
    });
    if (!resp.ok) {
      return {
        ok: false,
        error:
          resp.status === 401
            ? 'Invalid or expired GitHub token (HTTP 401).'
            : `GitHub API returned HTTP ${resp.status}.`,
      };
    }
    const data = (await resp.json()) as { login?: string; avatar_url?: string };
    if (!data.login) {
      return { ok: false, error: 'Unexpected GitHub /user response.' };
    }
    saveGitHubConfig({
      token: trimmed,
      username: data.login,
      avatarUrl: data.avatar_url,
      verifiedAt: Date.now(),
    });
    return { ok: true, username: data.login, avatarUrl: data.avatar_url };
  } catch (err) {
    return { ok: false, error: `Network error reaching GitHub: ${(err as Error).message}` };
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

function walkProjectFiles(dir: string, root: string, out: Map<string, Buffer>): void {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === '.godot' || entry.name === '.git') continue;
    const full = path.join(dir, entry.name);
    const rel = path.relative(root, full).replace(/\\/g, '/');
    if (entry.isDirectory()) {
      walkProjectFiles(full, root, out);
    } else if (entry.isFile()) {
      const buf = fs.readFileSync(full);
      if (buf.length <= MAX_UPLOAD_BYTES) {
        out.set(rel, buf);
      }
    }
  }
}

export async function publishJobToGitHub(
  jobId: string,
  title: string,
  options: { repoName?: string; isPrivate?: boolean; commitMessage?: string }
): Promise<GitHubPublishInfo> {
  const cfg = loadGitHubConfig();
  if (!cfg.token || !cfg.username) {
    throw new Error('GitHub is not connected. Save and verify a GitHub Personal Access Token first.');
  }
  const projectDir = path.join(PROJECTS_DIR, jobId);
  if (!fs.existsSync(projectDir)) {
    throw new Error('Generated project directory not found on disk.');
  }

  const owner = cfg.username;
  const repo = (options.repoName || slugifyRepoName(title, jobId))
    .replace(/[^A-Za-z0-9_.-]/g, '-')
    .slice(0, 80);
  const headers = ghHeaders(cfg.token);

  // 1. Check if repo exists; create if 404
  let repoRes = await fetch(`${GH_API}/repos/${owner}/${repo}`, { headers });
  let defaultBranch = 'main';
  if (repoRes.status === 404) {
    const createRes = await fetch(`${GH_API}/user/repos`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        name: repo,
        private: Boolean(options.isPrivate ?? true),
        auto_init: true,
        description: `Godot 4 project authored by hyperGames Studio (${title})`,
      }),
    });
    if (!createRes.ok) {
      const errTxt = await createRes.text();
      throw new Error(`Failed to create GitHub repo (${createRes.status}): ${errTxt.slice(0, 220)}`);
    }
    const created = (await createRes.json()) as { default_branch?: string };
    defaultBranch = created.default_branch || 'main';
  } else if (!repoRes.ok) {
    throw new Error(`Failed to inspect GitHub repo (HTTP ${repoRes.status}).`);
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
      `Repository branch '${defaultBranch}' is not initialized (HTTP ${refRes.status}).`
    );
  }
  const refData = (await refRes.json()) as { object: { sha: string } };
  const parentSha = refData.object.sha;

  const commitRes = await fetch(
    `${GH_API}/repos/${owner}/${repo}/git/commits/${parentSha}`,
    { headers }
  );
  if (!commitRes.ok) {
    throw new Error(`Unable to read parent commit (HTTP ${commitRes.status}).`);
  }
  const commitData = (await commitRes.json()) as { tree: { sha: string } };

  // 3. Upload blobs via Git Database API (does not require local git binary)
  const filesMap = new Map<string, Buffer>();
  walkProjectFiles(projectDir, projectDir, filesMap);

  const treeEntries: Array<{
    path: string;
    mode: string;
    type: string;
    sha: string;
  }> = [];

  for (const [relPath, buf] of filesMap.entries()) {
    const blobRes = await fetch(`${GH_API}/repos/${owner}/${repo}/git/blobs`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        content: buf.toString('base64'),
        encoding: 'base64',
      }),
    });
    if (!blobRes.ok) {
      throw new Error(`Failed uploading blob ${relPath} (HTTP ${blobRes.status}).`);
    }
    const blobData = (await blobRes.json()) as { sha: string };
    treeEntries.push({
      path: relPath,
      mode: '100644',
      type: 'blob',
      sha: blobData.sha,
    });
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
    throw new Error(`Failed creating Git tree (HTTP ${treeRes.status}).`);
  }
  const treeData = (await treeRes.json()) as { sha: string };

  // 5. Create Commit
  const newCommitRes = await fetch(`${GH_API}/repos/${owner}/${repo}/git/commits`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      message: options.commitMessage || `hyperGames: publish ${title} (${jobId})`,
      tree: treeData.sha,
      parents: [parentSha],
    }),
  });
  if (!newCommitRes.ok) {
    throw new Error(`Failed creating Git commit (HTTP ${newCommitRes.status}).`);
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
    throw new Error(`Failed updating branch ref (HTTP ${updateRefRes.status}).`);
  }

  return {
    status: 'published',
    owner,
    repo,
    url: `https://github.com/${owner}/${repo}`,
    commitSha: newCommit.sha,
    branch: defaultBranch,
    publishedAt: Date.now(),
  };
}
