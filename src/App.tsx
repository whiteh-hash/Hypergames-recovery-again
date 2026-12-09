import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Code2,
  Download,
  ExternalLink,
  FolderKanban,
  Github,
  Layers,
  Menu,
  Moon,
  Plus,
  RotateCw,
  Send,
  Settings2,
  Sparkles,
  Sun,
  Terminal,
  X,
  XCircle,
} from 'lucide-react';
import {
  createJob,
  deleteJob,
  fetchBundleInfo,
  fetchDiagnostics,
  fetchGitHubStatus,
  fetchJobFiles,
  fetchJobs,
  fetchProviderStatus,
  publishToGitHub,
  refineJob,
  retryJob,
  subscribeJobStream,
  verifyJobWithGodot,
} from './api';
import { AuditPanel } from './components/AuditPanel';
import { DiagnosticsView } from './components/DiagnosticsView';
import { FileExplorer } from './components/FileExplorer';
import { Godot3DPreview } from './components/Godot3DPreview';
import { IntegrationsView } from './components/IntegrationsView';
import { ProjectsTable } from './components/ProjectsTable';
import { SceneInspector } from './components/SceneInspector';
import { isProject3D } from './utils/tscn3dParser';
import type {
  BundleInfo,
  GitHubAccountStatus,
  HostDiagnostics,
  JobRecord,
  PublicProviderStatus,
} from './types';

type NavSection = 'studio' | 'projects' | 'diagnostics' | 'integrations';
type StudioTab = 'overview' | 'files' | 'scenes' | 'logs';

const STEP_LABELS: Record<string, string> = {
  queued: 'En cola',
  planning: 'Inspeccionando motor',
  authoring: 'Autorando proyecto Godot 4',
  auditing: 'Auditoría estática AST',
  repairing: 'Auto-reparación LLM',
  verifying_godot: 'Verificación Godot headless',
  packaging: 'Empaquetando ZIP',
  done: 'Completado',
  interrupted: 'Interrumpido',
  error: 'Error',
};

const QUICK_IDEAS = [
  'Juego de plataformas 2D en Godot 4 sobre un mensajero espacial con doble salto, gravedad variable, monedas de energía en SVG, shader de estela y cámara suave.',
  'Top-down tactical arena shooter 2D con enemigos que flanquean, oleadas progresivas, dash con cooldown, HUD de vida/puntuación y controles táctiles + teclado.',
  'Aventura 3D en tercera persona (Node3D, CharacterBody3D) sobre un explorador articulado en islas flotantes de basalto con cristales energéticos, drones guardianes, portal con shader spatial y controles táctiles.',
];

export default function App() {
  const [dark, setDark] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [nav, setNav] = useState<NavSection>('studio');
  const [studioTab, setStudioTab] = useState<StudioTab>('overview');

  const [jobs, setJobs] = useState<JobRecord[]>([]);
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [activeFiles, setActiveFiles] = useState<Record<string, string>>({});
  const [selectedFilePath, setSelectedFilePath] = useState<string>('');
  const [filesLoading, setFilesLoading] = useState(false);

  const [provider, setProvider] = useState<PublicProviderStatus | null>(null);
  const [githubStatus, setGithubStatus] = useState<GitHubAccountStatus | null>(null);
  const [diagnostics, setDiagnostics] = useState<HostDiagnostics | null>(null);
  const [diagLoading, setDiagLoading] = useState(false);
  const [bundleInfo, setBundleInfo] = useState<BundleInfo | null>(null);
  const [rebuildingBundle, setRebuildingBundle] = useState(false);

  const [prompt, setPrompt] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [refinePrompt, setRefinePrompt] = useState('');
  const [refining, setRefining] = useState(false);

  const [ghPublishing, setGhPublishing] = useState(false);
  const [ghPublishError, setGhPublishError] = useState<string | null>(null);
  const [repoNameInput, setRepoNameInput] = useState('');
  const [repoPrivate, setRepoPrivate] = useState(true);
  const [verifyingGodot, setVerifyingGodot] = useState(false);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
  }, [dark]);

  const loadInitial = useCallback(async () => {
    try {
      const [jobList, prov, gh, diag, bundle] = await Promise.all([
        fetchJobs(),
        fetchProviderStatus(),
        fetchGitHubStatus(),
        fetchDiagnostics(),
        fetchBundleInfo().catch(() => null),
      ]);
      setJobs(jobList);
      setProvider(prov);
      setGithubStatus(gh);
      setDiagnostics(diag);
      setBundleInfo(bundle);
      if (jobList.length > 0 && !activeJobId) {
        setActiveJobId(jobList[0].jobId);
      }
    } catch {
      // Initial load error surfaced when interacting
    }
  }, [activeJobId]);

  useEffect(() => {
    void loadInitial();
  }, [loadInitial]);

  const activeJob = jobs.find((j) => j.jobId === activeJobId) || null;

  // Subscribe to SSE when active job is queued/running
  useEffect(() => {
    if (!activeJob) return;
    if (activeJob.status !== 'queued' && activeJob.status !== 'running') return;

    const unsub = subscribeJobStream(activeJob.jobId, (updated) => {
      setJobs((prev) => {
        const idx = prev.findIndex((j) => j.jobId === updated.jobId);
        if (idx === -1) return [updated, ...prev];
        const copy = [...prev];
        copy[idx] = updated;
        return copy;
      });
    });
    return unsub;
  }, [activeJob?.jobId, activeJob?.status]);

  // Load files from disk when job finishes or user switches active job
  useEffect(() => {
    setSelectedFilePath('');
    if (!activeJob || activeJob.status !== 'done') {
      setActiveFiles({});
      return;
    }
    let cancelled = false;
    setFilesLoading(true);
    fetchJobFiles(activeJob.jobId)
      .then((files) => {
        if (!cancelled) setActiveFiles(files);
      })
      .catch(() => {
        if (!cancelled) setActiveFiles({});
      })
      .finally(() => {
        if (!cancelled) setFilesLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeJob?.jobId, activeJob?.status]);

  const handleRefreshDiagnostics = async () => {
    setDiagLoading(true);
    try {
      const [diag, bundle] = await Promise.all([
        fetchDiagnostics(),
        fetchBundleInfo().catch(() => null),
      ]);
      setDiagnostics(diag);
      setBundleInfo(bundle);
    } finally {
      setDiagLoading(false);
    }
  };

  const handleRebuildBundle = async () => {
    setRebuildingBundle(true);
    try {
      setBundleInfo(await fetchBundleInfo(true));
    } finally {
      setRebuildingBundle(false);
    }
  };

  const handleCreateJob = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setSubmitting(true);
    try {
      const created = await createJob(prompt);
      setJobs((prev) => [created, ...prev]);
      setActiveJobId(created.jobId);
      setPrompt('');
      setStudioTab('logs');
      setNav('studio');
    } catch (err) {
      setSubmitError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRefine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeJob) return;
    setSubmitError(null);
    setRefining(true);
    try {
      const child = await refineJob(activeJob.jobId, refinePrompt);
      setJobs((prev) => [child, ...prev]);
      setActiveJobId(child.jobId);
      setRefinePrompt('');
      setStudioTab('logs');
    } catch (err) {
      setSubmitError((err as Error).message);
    } finally {
      setRefining(false);
    }
  };

  const handleRetry = async (jobId: string) => {
    try {
      const updated = await retryJob(jobId);
      setJobs((prev) => prev.map((j) => (j.jobId === jobId ? updated : j)));
      setActiveJobId(jobId);
      setNav('studio');
      setStudioTab('logs');
    } catch (err) {
      setSubmitError((err as Error).message);
    }
  };

  const handleDelete = async (jobId: string) => {
    await deleteJob(jobId);
    setJobs((prev) => prev.filter((j) => j.jobId !== jobId));
    if (activeJobId === jobId) {
      setActiveJobId(null);
    }
  };

  const handlePublishGitHub = async () => {
    if (!activeJob) return;
    setGhPublishing(true);
    setGhPublishError(null);
    try {
      const gh = await publishToGitHub(activeJob.jobId, {
        repoName: repoNameInput.trim() || undefined,
        isPrivate: repoPrivate,
      });
      setJobs((prev) =>
        prev.map((j) => (j.jobId === activeJob.jobId ? { ...j, github: gh } : j))
      );
    } catch (err) {
      setGhPublishError((err as Error).message);
    } finally {
      setGhPublishing(false);
    }
  };

  const handleVerifyGodot = async () => {
    if (!activeJob) return;
    setVerifyingGodot(true);
    try {
      const updated = await verifyJobWithGodot(activeJob.jobId);
      setJobs((prev) => prev.map((j) => (j.jobId === updated.jobId ? updated : j)));
    } finally {
      setVerifyingGodot(false);
    }
  };

  const navItems: Array<{ id: NavSection; label: string; icon: typeof Sparkles }> = [
    { id: 'studio', label: 'Estudio', icon: Sparkles },
    { id: 'projects', label: 'Proyectos', icon: FolderKanban },
    { id: 'diagnostics', label: 'Diagnóstico', icon: Activity },
    { id: 'integrations', label: 'Integraciones', icon: Settings2 },
  ];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/40 z-30 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 w-64 shrink-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col transition-transform duration-200 lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-14 px-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <button
            type="button"
            onClick={() => {
              setNav('studio');
              setActiveJobId(null);
            }}
            className="font-display text-base font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap"
          >
            hyperGames
          </button>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1 text-slate-500"
            aria-label="Cerrar menú"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="p-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = nav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setNav(item.id);
                  setSidebarOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/50 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="px-4 pt-4 pb-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Historial reciente
          </span>
          <span className="text-xs text-slate-400 tabular-nums">{jobs.length}</span>
        </div>

        <div className="flex-1 overflow-y-auto px-3 pb-4 space-y-1">
          {jobs.length === 0 ? (
            <div className="px-2 py-4 text-xs text-slate-400">
              Aún no hay proyectos generados.
            </div>
          ) : (
            jobs.slice(0, 15).map((job) => {
              const selected = nav === 'studio' && activeJobId === job.jobId;
              return (
                <button
                  key={job.jobId}
                  type="button"
                  onClick={() => {
                    setActiveJobId(job.jobId);
                    setNav('studio');
                    setSidebarOpen(false);
                  }}
                  className={`w-full text-left px-2.5 py-2 rounded-md text-xs transition-colors ${
                    selected
                      ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <div className="font-medium truncate">
                    {job.staticAudit?.qualityMetrics?.dimension === '3D' && (
                      <span className="font-mono text-[10px] text-sky-600 dark:text-sky-400 mr-1.5">
                        [3D]
                      </span>
                    )}
                    {job.brief?.title || job.prompt}
                  </div>
                  <div className="text-[11px] text-slate-400 flex items-center gap-1.5 mt-0.5">
                    <span>{STEP_LABELS[job.step] || job.step}</span>
                    {job.brief?.fileCount ? (
                      <>
                        <span>·</span>
                        <span className="tabular-nums">{job.brief.fileCount} arch.</span>
                      </>
                    ) : null}
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="p-3 border-t border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 space-y-2.5">
          <a
            href="/api/bundle/download"
            download="hypergames-studio-termux.tar.gz"
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg hover:opacity-90 transition-opacity whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            Paquete Termux (.tar.gz)
          </a>
          <div className="space-y-0.5 pt-0.5">
            <div className="truncate font-medium text-slate-700 dark:text-slate-300">
              {provider?.activeLabel || 'Motor no configurado'}
            </div>
            <div className="font-mono truncate">{provider?.activeModel || '—'}</div>
          </div>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-14 px-4 sm:px-6 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-1.5 text-slate-600 dark:text-slate-300"
              aria-label="Abrir menú"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="text-sm text-slate-500 dark:text-slate-400 truncate">
              <span className="font-medium text-slate-900 dark:text-slate-100">
                {navItems.find((n) => n.id === nav)?.label}
              </span>
              {nav === 'studio' && activeJob ? (
                <>
                  <span className="mx-2">/</span>
                  <span className="truncate">{activeJob.brief?.title || activeJob.jobId}</span>
                </>
              ) : null}
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setDark((d) => !d)}
              aria-label="Cambiar tema"
              className="p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
            >
              {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveJobId(null);
                setNav('studio');
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Nuevo proyecto
            </button>
          </div>
        </header>

        <div className="lg:hidden px-3 py-2 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center gap-1.5 overflow-x-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = nav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setNav(item.id)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                    : 'text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800/70'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
          <a
            href="/api/bundle/download"
            download="hypergames-studio-termux.tar.gz"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md bg-blue-600 text-white whitespace-nowrap shrink-0 ml-auto"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span>Termux .tar.gz</span>
          </a>
        </div>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto space-y-6">
          {nav === 'projects' && (
            <ProjectsTable
              jobs={jobs}
              onSelect={(id) => {
                setActiveJobId(id);
                setNav('studio');
              }}
              onRetry={handleRetry}
              onDelete={handleDelete}
            />
          )}

          {nav === 'diagnostics' && (
            <DiagnosticsView
              diagnostics={diagnostics}
              bundleInfo={bundleInfo}
              loading={diagLoading}
              rebuildingBundle={rebuildingBundle}
              onRefresh={handleRefreshDiagnostics}
              onRebuildBundle={handleRebuildBundle}
            />
          )}

          {nav === 'integrations' && (
            <IntegrationsView
              provider={provider}
              github={githubStatus}
              onProviderChange={setProvider}
              onGitHubChange={setGithubStatus}
            />
          )}

          {nav === 'studio' && !activeJob && (
            <div className="max-w-3xl mx-auto space-y-6 py-4">
              <div className="space-y-2">
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100 text-balance">
                  Genera proyectos completos en Godot 4 desde una idea
                </h1>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  Sin plantillas ocultas ni simulaciones. El motor escribe escenas <code className="font-mono">.tscn</code>, scripts GDScript 2.0, shaders, arte SVG y <code className="font-mono">playtest.gd</code>, audita el contrato técnico con auto-reparación y empaqueta un proyecto listo para abrir o publicar en GitHub.
                </p>
              </div>

              <form
                onSubmit={handleCreateJob}
                className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 p-5 space-y-4"
              >
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Especificación del videojuego (género, cámara, mecánicas, controles y estética)
                </label>
                <textarea
                  rows={5}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="Describe tu juego con detalle..."
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                />

                {submitError && (
                  <div className="text-xs text-red-600 dark:text-red-400">{submitError}</div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Motor: <span className="font-mono text-slate-700 dark:text-slate-300">{provider?.activeModel || '—'}</span>
                  </div>
                  <button
                    type="submit"
                    disabled={submitting || !prompt.trim()}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {submitting ? 'Iniciando...' : 'Generar proyecto Godot'}
                  </button>
                </div>
              </form>

              <div className="space-y-2.5">
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Ejemplos de especificaciones completas
                </div>
                <div className="grid grid-cols-1 gap-2.5">
                  {QUICK_IDEAS.map((idea, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setPrompt(idea)}
                      className="text-left p-3.5 text-xs text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg hover:border-blue-500/50 transition-colors leading-relaxed"
                    >
                      {idea}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {nav === 'studio' && activeJob && (
            <div className="space-y-6">
              <div className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-mono">{activeJob.jobId}</span>
                      <span>·</span>
                      <span>{activeJob.providerId}/{activeJob.model}</span>
                      {activeJob.parentId && (
                        <>
                          <span>·</span>
                          <span>Refinamiento de {activeJob.parentId}</span>
                        </>
                      )}
                    </div>
                    <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                      {activeJob.brief?.title || 'Generando proyecto Godot 4...'}
                    </h1>
                    <p className="text-sm text-slate-600 dark:text-slate-400 max-w-3xl">
                      {activeJob.brief?.summary || activeJob.prompt}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {activeJob.status === 'error' && (
                      <button
                        type="button"
                        onClick={() => handleRetry(activeJob.jobId)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg whitespace-nowrap"
                      >
                        <RotateCw className="w-3.5 h-3.5" />
                        Reintentar
                      </button>
                    )}
                    {activeJob.artifact && (
                      <a
                        href={`/api/jobs/${encodeURIComponent(activeJob.jobId)}/artifact`}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Descargar ZIP ({Math.max(1, Math.round(activeJob.artifact.sizeBytes / 1024))} KB)
                      </a>
                    )}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2 font-medium">
                      {activeJob.status === 'running' || activeJob.status === 'queued' ? (
                        <span className="inline-block w-2 h-2 rounded-full bg-blue-600 animate-pulse" />
                      ) : activeJob.status === 'done' ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      ) : (
                        <XCircle className="w-4 h-4 text-red-600 dark:text-red-400" />
                      )}
                      {STEP_LABELS[activeJob.step] || activeJob.step}
                    </span>
                    <span className="font-mono tabular-nums text-slate-500">
                      {activeJob.progress}%
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full transition-all duration-300 ${
                        activeJob.status === 'error'
                          ? 'bg-red-600'
                          : activeJob.status === 'done'
                            ? 'bg-emerald-600'
                            : 'bg-blue-600'
                      }`}
                      style={{ width: `${activeJob.progress}%` }}
                    />
                  </div>
                  {activeJob.error && (
                    <div className="text-xs text-red-600 dark:text-red-400 pt-1">
                      {activeJob.error}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1 pt-2 border-t border-slate-100 dark:border-slate-800">
                  {(
                    [
                      ['overview', 'Resumen y Auditoría', Sparkles],
                      ['files', 'Archivos y SVG', Code2],
                      ['scenes', 'Escenas TSCN', Layers],
                      ['logs', 'Registro en vivo', Terminal],
                    ] as const
                  ).map(([id, label, Icon]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setStudioTab(id)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                        studioTab === id
                          ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100'
                          : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {studioTab === 'overview' && (
                <div className="space-y-6">
                  {isProject3D(activeFiles) && (
                    <Godot3DPreview
                      files={activeFiles}
                      title={activeJob.brief?.title}
                    />
                  )}

                  <AuditPanel
                    staticAudit={activeJob.staticAudit}
                    godotVerification={activeJob.godotVerification}
                    repairAttempts={activeJob.brief?.repairAttempts ?? 0}
                    onVerifyGodot={activeJob.status === 'done' ? handleVerifyGodot : undefined}
                    verifyingGodot={verifyingGodot}
                  />

                  {activeJob.brief?.designBible && (
                    <div className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 p-5 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-4">
                        <div>
                          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            Dirección artística y arquitectura del mundo
                          </h3>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            {activeJob.brief.designBible.visualStyle} · {activeJob.brief.designBible.world.setting}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {activeJob.brief.designBible.palette.map((hex, i) => (
                            <span
                              key={`${hex}-${i}`}
                              title={hex}
                              className="w-5 h-5 rounded border border-slate-300 dark:border-slate-700"
                              style={{ backgroundColor: /^#[0-9a-fA-F]{3,8}$/.test(hex) ? hex : '#334155' }}
                            />
                          ))}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                        <div className="space-y-1.5">
                          <div className="font-medium text-slate-800 dark:text-slate-200">
                            Protagonista ({activeJob.brief.designBible.protagonist.archetype})
                          </div>
                          <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                            {activeJob.brief.designBible.protagonist.silhouetteDescription}
                          </p>
                          <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                            Partes: {activeJob.brief.designBible.protagonist.rigParts.join(' · ')}
                          </div>
                          <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                            Animaciones: {activeJob.brief.designBible.protagonist.animationStates.join(' · ')}
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <div className="font-medium text-slate-800 dark:text-slate-200">
                            Capas de escenario y terreno
                          </div>
                          <div className="text-slate-600 dark:text-slate-400 leading-relaxed">
                            Parallax: {activeJob.brief.designBible.world.parallaxLayers.join(', ')}
                          </div>
                          <div className="text-slate-600 dark:text-slate-400 leading-relaxed">
                            Terreno: {activeJob.brief.designBible.world.playableTerrain.join(', ')}
                          </div>
                          <div className="text-slate-500 dark:text-slate-400 leading-relaxed">
                            Shader/FX: {activeJob.brief.designBible.lightingAndShader}
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <div className="font-medium text-slate-800 dark:text-slate-200">
                            Cohesión temática y bucle
                          </div>
                          <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                            {activeJob.brief.designBible.cohesion.thematicRationale}
                          </p>
                          <div className="text-slate-600 dark:text-slate-400">
                            Victoria: {activeJob.brief.designBible.gameplay.winCondition}
                          </div>
                          <div className="text-slate-500 dark:text-slate-400">
                            Derrota: {activeJob.brief.designBible.gameplay.lossCondition}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {Object.keys(activeFiles).some((p) => p.endsWith('.svg')) && (
                    <div className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 p-5 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            Arte generado del proyecto (sprites, rig y entorno SVG)
                          </h3>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            Pulsa cualquier recurso para inspeccionar su código en Archivos y SVG.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setStudioTab('files')}
                          className="text-xs text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
                        >
                          Ver todos los archivos
                        </button>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
                        {Object.entries(activeFiles)
                          .filter(([p]) => p.endsWith('.svg'))
                          .sort(([a], [b]) => a.localeCompare(b))
                          .map(([filePath, svgContent]) => (
                            <button
                              key={filePath}
                              type="button"
                              onClick={() => {
                                setSelectedFilePath(filePath);
                                setStudioTab('files');
                              }}
                              className="group border border-slate-200 dark:border-slate-800 rounded-md p-2.5 bg-slate-950/90 hover:border-blue-500/60 transition-colors text-left space-y-2"
                            >
                              <div className="h-16 flex items-center justify-center overflow-hidden">
                                <img
                                  src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgContent)}`}
                                  alt={filePath}
                                  className="max-w-full max-h-full object-contain"
                                />
                              </div>
                              <div className="text-[11px] font-mono text-slate-300 group-hover:text-blue-300 truncate">
                                {filePath.replace(/^assets\//, '')}
                              </div>
                            </button>
                          ))}
                      </div>
                    </div>
                  )}

                  {activeJob.brief && (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                      <div className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 p-5 space-y-3">
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          Mecánicas implementadas
                        </h3>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          Género: {activeJob.brief.genre || 'Libre'}
                        </div>
                        <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                          {activeJob.brief.features.map((feat, i) => (
                            <li key={i}>• {feat}</li>
                          ))}
                        </ul>
                      </div>

                      <div className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 p-5 space-y-3">
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          Controles declarados
                        </h3>
                        <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                          {Object.entries(activeJob.brief.controls).map(([action, input]) => (
                            <div key={action} className="py-2 flex items-center justify-between gap-4">
                              <span className="text-slate-700 dark:text-slate-300">{action}</span>
                              <span className="font-mono text-slate-500 dark:text-slate-400">{input}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {activeJob.status === 'done' && (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                      <form
                        onSubmit={handleRefine}
                        className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 p-5 space-y-3"
                      >
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          Refinar proyecto existente
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          El motor leerá todos los archivos actuales del disco y aplicará los cambios solicitados creando una nueva versión trazada.
                        </p>
                        <textarea
                          rows={3}
                          value={refinePrompt}
                          onChange={(e) => setRefinePrompt(e.target.value)}
                          placeholder="Ej: Añade un jefe final en el nivel 2, partículas al recoger monedas y joystick táctil para móvil..."
                          className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md text-slate-900 dark:text-slate-100"
                        />
                        {submitError && (
                          <div className="text-xs text-red-600 dark:text-red-400">{submitError}</div>
                        )}
                        <button
                          type="submit"
                          disabled={refining || !refinePrompt.trim()}
                          className="px-4 py-2 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-md hover:opacity-90 disabled:opacity-50 whitespace-nowrap"
                        >
                          {refining ? 'Refinando...' : 'Crear refinamiento'}
                        </button>
                      </form>

                      <div className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 p-5 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                            <Github className="w-4 h-4" />
                            Publicar en repositorio GitHub
                          </h3>
                          {!githubStatus?.configured && (
                            <button
                              type="button"
                              onClick={() => setNav('integrations')}
                              className="text-xs text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
                            >
                              Conectar token
                            </button>
                          )}
                        </div>

                        {activeJob.github ? (
                          <div className="p-3 rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs space-y-1.5">
                            <div className="font-medium text-emerald-600 dark:text-emerald-400">
                              Publicado en {activeJob.github.owner}/{activeJob.github.repo}
                            </div>
                            <div className="font-mono text-slate-500">
                              Commit {activeJob.github.commitSha.slice(0, 10)} · rama {activeJob.github.branch}
                            </div>
                            <a
                              href={activeJob.github.url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline"
                            >
                              Abrir repositorio <ExternalLink className="w-3 h-3" />
                            </a>
                          </div>
                        ) : (
                          <>
                            <input
                              type="text"
                              value={repoNameInput}
                              onChange={(e) => setRepoNameInput(e.target.value)}
                              placeholder="Nombre del repo (opcional, autogenerado si vacío)"
                              className="w-full px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md text-slate-900 dark:text-slate-100"
                            />
                            <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                              <input
                                type="checkbox"
                                checked={repoPrivate}
                                onChange={(e) => setRepoPrivate(e.target.checked)}
                              />
                              Repositorio privado
                            </label>
                            {ghPublishError && (
                              <div className="text-xs text-red-600 dark:text-red-400">{ghPublishError}</div>
                            )}
                            <button
                              type="button"
                              onClick={handlePublishGitHub}
                              disabled={ghPublishing || !githubStatus?.configured}
                              className="px-4 py-2 text-xs font-medium bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap"
                            >
                              {ghPublishing ? 'Subiendo blobs y commit...' : 'Publicar en GitHub'}
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {studioTab === 'files' && (
                <FileExplorer
                  files={activeFiles}
                  loading={filesLoading}
                  initialPath={selectedFilePath}
                />
              )}

              {studioTab === 'scenes' && (
                <div className="space-y-6">
                  {isProject3D(activeFiles) && (
                    <Godot3DPreview
                      files={activeFiles}
                      title={activeJob.brief?.title}
                    />
                  )}
                  <SceneInspector scenes={activeJob.staticAudit?.scenes || []} />
                </div>
              )}

              {studioTab === 'logs' && (
                <div className="border border-slate-200 dark:border-slate-800 rounded-lg bg-slate-950 text-slate-100 overflow-hidden">
                  <div className="px-4 py-2.5 border-b border-slate-800 text-xs font-medium text-slate-300 flex items-center justify-between">
                    <span>Bitácora de ejecución en tiempo real</span>
                    <span className="font-mono text-slate-500 tabular-nums">
                      {activeJob.logs.length} eventos
                    </span>
                  </div>
                  <div className="p-4 space-y-1.5 font-mono text-xs max-h-[500px] overflow-y-auto">
                    {activeJob.logs.length === 0 ? (
                      <div className="text-slate-500">Esperando eventos del pipeline...</div>
                    ) : (
                      activeJob.logs.map((log, i) => (
                        <div key={i} className="flex items-start gap-3 leading-relaxed">
                          <span className="text-slate-500 tabular-nums shrink-0">
                            {log.timestamp}
                          </span>
                          <span
                            className={
                              log.level === 'error'
                                ? 'text-red-400'
                                : log.level === 'warn'
                                  ? 'text-amber-400'
                                  : log.level === 'success'
                                    ? 'text-emerald-400'
                                    : 'text-slate-200'
                            }
                          >
                            {log.message}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
