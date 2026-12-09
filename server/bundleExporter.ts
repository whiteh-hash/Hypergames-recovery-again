import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { ARTIFACTS_DIR, ensureDataDirs } from './store.ts';

const BUNDLE_FILENAME = 'hypergames-studio-termux.tar.gz';

export interface BundleInfo {
  filename: string;
  path: string;
  sizeBytes: number;
  sha256: string;
  createdAt: number;
  includesDist: boolean;
  includesServerJs: boolean;
  includesPythonBackend: boolean;
}

export function buildTermuxBundle(forceRebuild = false): BundleInfo {
  ensureDataDirs();
  const root = process.cwd();
  const outPath = path.join(ARTIFACTS_DIR, BUNDLE_FILENAME);
  const distDir = path.join(root, 'dist');
  const serverJs = path.join(root, 'server.js');

  if (!fs.existsSync(distDir) || !fs.existsSync(serverJs)) {
    execFileSync('npm', ['run', 'build'], {
      cwd: root,
      stdio: 'pipe',
      timeout: 120_000,
    });
  }

  const newestInputMtime = Math.max(
    fs.statSync(distDir).mtimeMs,
    fs.statSync(serverJs).mtimeMs,
    fs.existsSync(path.join(root, 'install-termux.sh'))
      ? fs.statSync(path.join(root, 'install-termux.sh')).mtimeMs
      : 0,
    fs.existsSync(path.join(root, 'start-termux.sh'))
      ? fs.statSync(path.join(root, 'start-termux.sh')).mtimeMs
      : 0
  );
  const existingMtime = fs.existsSync(outPath) ? fs.statSync(outPath).mtimeMs : 0;
  const shouldBuild = forceRebuild || !fs.existsSync(outPath) || newestInputMtime > existingMtime;
  if (shouldBuild) {
    const candidates = [
      'dist',
      'server.js',
      'server.ts',
      'server',
      'src',
      'backend',
      '.hypergames_data/jobs',
      '.hypergames_data/projects',
      'package.json',
      'package-lock.json',
      'tsconfig.json',
      'vite.config.ts',
      'index.html',
      'metadata.json',
      '.env.example',
      'install-termux.sh',
      'start-termux.sh',
      'README-TERMUX.md',
    ].filter((rel) => fs.existsSync(path.join(root, rel)));

    const tmpOut = `${outPath}.tmp`;
    execFileSync(
      'tar',
      [
        '--exclude=node_modules',
        '--exclude=.git',
        '--exclude=.godot',
        '--exclude=__pycache__',
        '--exclude=.hypergames_data/provider.json',
        '--exclude=.hypergames_data/github.json',
        '--exclude=.hypergames_data/bin',
        '--exclude=.hypergames_data/artifacts',
        '--exclude=*.tmp',
        '--exclude=public/assets/aistudio',
        '--transform=s,^,hypergames-studio/,',
        '-czf',
        tmpOut,
        ...candidates,
      ],
      { cwd: root, stdio: 'pipe', timeout: 60_000 }
    );
    fs.renameSync(tmpOut, outPath);
  }

  const buf = fs.readFileSync(outPath);
  const stat = fs.statSync(outPath);
  const sha256 = crypto.createHash('sha256').update(buf).digest('hex');

  return {
    filename: BUNDLE_FILENAME,
    path: outPath,
    sizeBytes: stat.size,
    sha256,
    createdAt: stat.mtimeMs,
    includesDist: fs.existsSync(distDir),
    includesServerJs: fs.existsSync(serverJs),
    includesPythonBackend: fs.existsSync(path.join(root, 'backend')),
  };
}
