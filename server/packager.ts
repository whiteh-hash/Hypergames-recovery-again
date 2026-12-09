import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';
import { ARTIFACTS_DIR, ensureDataDirs } from './store.ts';
import type { ArtifactInfo } from './types.ts';

function collectFiles(dir: string, root: string, zip: JSZip): void {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name === '.godot' || entry.name === '.git') continue;
    const full = path.join(dir, entry.name);
    const rel = path.relative(root, full).replace(/\\/g, '/');
    if (entry.isDirectory()) {
      collectFiles(full, root, zip);
    } else if (entry.isFile()) {
      zip.file(rel, fs.readFileSync(full));
    }
  }
}

export async function packageProjectZip(
  projectDir: string,
  jobId: string
): Promise<{ zipPath: string; info: ArtifactInfo }> {
  ensureDataDirs();
  const zip = new JSZip();
  collectFiles(projectDir, projectDir, zip);
  const buffer = await zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
  const filename = `hipergames_${jobId}.zip`;
  const zipPath = path.join(ARTIFACTS_DIR, filename);
  const tmpPath = `${zipPath}.tmp`;
  fs.writeFileSync(tmpPath, buffer);
  fs.renameSync(tmpPath, zipPath);

  const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
  return {
    zipPath,
    info: {
      filename,
      sizeBytes: buffer.length,
      sha256,
      createdAt: Date.now(),
    },
  };
}
