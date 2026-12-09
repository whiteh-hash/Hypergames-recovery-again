import type {
  BundleInfo,
  GitHubAccountStatus,
  GitHubPublishInfo,
  HostDiagnostics,
  JobRecord,
  PublicProviderStatus,
} from './types';

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
    ...init,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

export async function fetchJobs(): Promise<JobRecord[]> {
  const data = await requestJson<{ jobs: JobRecord[] }>('/api/jobs');
  return data.jobs;
}

export async function fetchJob(jobId: string): Promise<JobRecord> {
  const data = await requestJson<{ job: JobRecord }>(`/api/jobs/${encodeURIComponent(jobId)}`);
  return data.job;
}

export async function fetchJobFiles(jobId: string): Promise<Record<string, string>> {
  const data = await requestJson<{ files: Record<string, string> }>(
    `/api/jobs/${encodeURIComponent(jobId)}/files`
  );
  return data.files;
}

export async function createJob(prompt: string): Promise<JobRecord> {
  const data = await requestJson<{ job: JobRecord }>('/api/jobs', {
    method: 'POST',
    body: JSON.stringify({ prompt }),
  });
  return data.job;
}

export async function refineJob(jobId: string, prompt: string): Promise<JobRecord> {
  const data = await requestJson<{ job: JobRecord }>(
    `/api/jobs/${encodeURIComponent(jobId)}/refine`,
    {
      method: 'POST',
      body: JSON.stringify({ prompt }),
    }
  );
  return data.job;
}

export async function retryJob(jobId: string): Promise<JobRecord> {
  const data = await requestJson<{ job: JobRecord }>(
    `/api/jobs/${encodeURIComponent(jobId)}/retry`,
    { method: 'POST' }
  );
  return data.job;
}

export async function verifyJobWithGodot(jobId: string): Promise<JobRecord> {
  const data = await requestJson<{ job: JobRecord }>(
    `/api/jobs/${encodeURIComponent(jobId)}/verify`,
    { method: 'POST' }
  );
  return data.job;
}

export async function deleteJob(jobId: string): Promise<void> {
  await requestJson(`/api/jobs/${encodeURIComponent(jobId)}`, { method: 'DELETE' });
}

export async function publishToGitHub(
  jobId: string,
  payload: { repoName?: string; isPrivate?: boolean; commitMessage?: string }
): Promise<GitHubPublishInfo> {
  const data = await requestJson<{ github: GitHubPublishInfo }>(
    `/api/jobs/${encodeURIComponent(jobId)}/github/publish`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
  return data.github;
}

export async function fetchProviderStatus(): Promise<PublicProviderStatus> {
  return requestJson<PublicProviderStatus>('/api/providers');
}

export async function updateExternalProvider(payload: {
  mode: 'gemini_builtin' | 'openai_compatible';
  baseUrl?: string;
  model?: string;
  apiKey?: string;
  label?: string;
  verifyNow?: boolean;
}): Promise<PublicProviderStatus> {
  const data = await requestJson<{ provider?: PublicProviderStatus } & PublicProviderStatus>(
    '/api/providers/external',
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    }
  );
  return data.provider || data;
}

export async function fetchGitHubStatus(): Promise<GitHubAccountStatus> {
  return requestJson<GitHubAccountStatus>('/api/github/status');
}

export async function saveGitHubToken(token: string): Promise<GitHubAccountStatus> {
  return requestJson<GitHubAccountStatus>('/api/github/token', {
    method: 'PUT',
    body: JSON.stringify({ token }),
  });
}

export async function removeGitHubToken(): Promise<GitHubAccountStatus> {
  return requestJson<GitHubAccountStatus>('/api/github/token', {
    method: 'DELETE',
  });
}

export async function clearAllCredentials(): Promise<{
  cleared: boolean;
  provider: PublicProviderStatus;
  github: GitHubAccountStatus;
}> {
  return requestJson('/api/credentials', { method: 'DELETE' });
}

export async function publishWorkspaceToGitHub(payload: {
  repoName?: string;
  isPrivate?: boolean;
}): Promise<GitHubPublishInfo> {
  const data = await requestJson<{ github: GitHubPublishInfo }>(
    '/api/github/publish-workspace',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
  return data.github;
}

export async function fetchDiagnostics(): Promise<HostDiagnostics> {
  return requestJson<HostDiagnostics>('/api/diagnostics');
}

export async function fetchBundleInfo(rebuild = false): Promise<BundleInfo> {
  const qs = rebuild ? '?rebuild=1' : '';
  return requestJson<BundleInfo>(`/api/bundle/info${qs}`);
}

export function subscribeJobStream(
  jobId: string,
  onUpdate: (job: JobRecord) => void,
  onError?: () => void
): () => void {
  const es = new EventSource(`/api/jobs/${encodeURIComponent(jobId)}/stream`);
  es.onmessage = (event) => {
    try {
      const parsed = JSON.parse(event.data) as JobRecord;
      onUpdate(parsed);
      if (parsed.status === 'done' || parsed.status === 'error') {
        es.close();
      }
    } catch {
      // ignore malformed frame
    }
  };
  es.onerror = () => {
    es.close();
    onError?.();
  };
  return () => es.close();
}
