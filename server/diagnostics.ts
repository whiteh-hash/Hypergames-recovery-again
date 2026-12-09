import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { probeGodotBinary } from './godotValidator.ts';
import { DATA_DIR, jobStore, loadExternalProvider } from './store.ts';
import type { HostDiagnostics } from './types.ts';

function whichCmd(cmd: string): string | null {
  try {
    const out = execFileSync('which', [cmd], { encoding: 'utf-8' }).trim();
    return out || null;
  } catch {
    return null;
  }
}

export function collectHostDiagnostics(): HostDiagnostics {
  const godotBinary = probeGodotBinary();
  const extProvider = loadExternalProvider();
  const geminiReady = Boolean(process.env.GEMINI_API_KEY);
  const geminiModel = process.env.HIPERGAMES_GEMINI_MODEL || 'gemini-3.6-flash';

  let activeEngineLabel = 'Not configured';
  if (extProvider.mode === 'openai_compatible' && extProvider.apiKey && extProvider.baseUrl) {
    activeEngineLabel = `${extProvider.label || 'OpenAI-Compatible'} (${extProvider.model || 'custom'})`;
  } else if (geminiReady) {
    activeEngineLabel = `Gemini Authoring Engine (${geminiModel})`;
  }

  return {
    checkedAt: Date.now(),
    nodeVersion: process.version,
    geminiEngineReady: geminiReady,
    geminiModel,
    activeEngineLabel,
    godotBinary,
    toolchains: {
      git: whichCmd('git'),
      python3: whichCmd('python3'),
      java: whichCmd('java'),
      gradle: whichCmd('gradle'),
    },
    pythonBackendPresent: fs.existsSync(path.join(process.cwd(), 'backend', 'hipergames', 'main.py')),
    storageDir: DATA_DIR,
    jobCount: jobStore.list().length,
  };
}
