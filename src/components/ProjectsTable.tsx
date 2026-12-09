import { useMemo, useState } from 'react';
import { Download, ExternalLink, RotateCw, Search, Trash2 } from 'lucide-react';
import type { JobRecord } from '../types';

interface ProjectsTableProps {
  jobs: JobRecord[];
  onSelect: (jobId: string) => void;
  onRetry: (jobId: string) => void;
  onDelete: (jobId: string) => void;
}

export function ProjectsTable({
  jobs,
  onSelect,
  onRetry,
  onDelete,
}: ProjectsTableProps) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'done' | 'running' | 'error'>('all');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return jobs.filter((job) => {
      if (filter !== 'all') {
        if (filter === 'running' && job.status !== 'running' && job.status !== 'queued') {
          return false;
        }
        if (filter !== 'running' && job.status !== filter) {
          return false;
        }
      }
      if (!q) return true;
      return (
        job.prompt.toLowerCase().includes(q) ||
        (job.brief?.title || '').toLowerCase().includes(q) ||
        (job.brief?.genre || '').toLowerCase().includes(q) ||
        job.jobId.toLowerCase().includes(q)
      );
    });
  }, [jobs, query, filter]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800">
          {(['all', 'done', 'running', 'error'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                filter === tab
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {tab === 'all'
                ? 'Todos'
                : tab === 'done'
                  ? 'Completados'
                  : tab === 'running'
                    ? 'En curso'
                    : 'Fallidos'}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por título, género o ID..."
            className="w-full pl-8 pr-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 p-10 text-center text-sm text-slate-500 dark:text-slate-400">
          No hay proyectos que coincidan con el filtro actual.
        </div>
      ) : (
        <div className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-950/60">
                <th className="py-2.5 px-4 font-medium">Proyecto</th>
                <th className="py-2.5 px-4 font-medium">Modelo</th>
                <th className="py-2.5 px-4 font-medium text-right">Archivos</th>
                <th className="py-2.5 px-4 font-medium">Auditoría</th>
                <th className="py-2.5 px-4 font-medium">Godot</th>
                <th className="py-2.5 px-4 font-medium text-right">ZIP</th>
                <th className="py-2.5 px-4 font-medium text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
              {filtered.map((job) => (
                <tr
                  key={job.jobId}
                  className="hover:bg-slate-50/80 dark:hover:bg-slate-800/30 transition-colors"
                >
                  <td className="py-2.5 px-4 max-w-xs">
                    <button
                      type="button"
                      onClick={() => onSelect(job.jobId)}
                      className="text-left font-medium text-slate-900 dark:text-slate-100 hover:text-blue-600 dark:hover:text-blue-400 truncate block w-full"
                    >
                      {job.staticAudit?.qualityMetrics?.dimension === '3D' && (
                        <span className="font-mono text-[10px] text-sky-600 dark:text-sky-400 mr-1.5">
                          [3D]
                        </span>
                      )}
                      {job.brief?.title || job.prompt.slice(0, 60)}
                    </button>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      <span className="font-mono">{job.jobId}</span>
                      {job.brief?.genre ? ` · ${job.brief.genre}` : ''}
                      {job.parentId ? ` · refinamiento de ${job.parentId}` : ''}
                    </div>
                  </td>
                  <td className="py-2.5 px-4 font-mono text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    {job.providerId}/{job.model}
                  </td>
                  <td className="py-2.5 px-4 text-right tabular-nums text-slate-700 dark:text-slate-300">
                    {job.brief?.fileCount ?? '—'}
                  </td>
                  <td className="py-2.5 px-4 whitespace-nowrap">
                    {job.staticAudit ? (
                      <span
                        className={
                          job.staticAudit.status === 'failed'
                            ? 'text-red-600 dark:text-red-400 font-medium'
                            : job.staticAudit.status === 'passed_with_warnings'
                              ? 'text-amber-600 dark:text-amber-400 font-medium'
                              : 'text-emerald-600 dark:text-emerald-400 font-medium'
                        }
                      >
                        {job.staticAudit.status === 'passed'
                          ? 'Aprobada'
                          : job.staticAudit.status === 'passed_with_warnings'
                            ? 'Con avisos'
                            : 'Fallida'}
                      </span>
                    ) : (
                      <span className="text-slate-400">{job.step}</span>
                    )}
                  </td>
                  <td className="py-2.5 px-4 whitespace-nowrap text-slate-600 dark:text-slate-300">
                    {job.godotVerification?.status === 'ok'
                      ? 'Verificado'
                      : job.godotVerification?.status === 'ok_with_warnings'
                        ? 'Avisos'
                        : job.godotVerification?.status === 'failed'
                          ? 'Falló'
                          : job.godotVerification?.status === 'skipped'
                            ? 'Omitida'
                            : '—'}
                  </td>
                  <td className="py-2.5 px-4 text-right tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    {job.artifact ? `${Math.max(1, Math.round(job.artifact.sizeBytes / 1024))} KB` : '—'}
                  </td>
                  <td className="py-2.5 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      {job.artifact && (
                        <a
                          href={`/api/jobs/${encodeURIComponent(job.jobId)}/artifact`}
                          title="Descargar ZIP"
                          className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </a>
                      )}
                      {job.github?.url && (
                        <a
                          href={job.github.url}
                          target="_blank"
                          rel="noreferrer"
                          title="Ver en GitHub"
                          className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                      {job.status === 'error' && (
                        <button
                          type="button"
                          onClick={() => onRetry(job.jobId)}
                          title="Reintentar"
                          className="p-1.5 text-slate-500 hover:text-blue-600 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <RotateCw className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onDelete(job.jobId)}
                        title="Eliminar"
                        className="p-1.5 text-slate-500 hover:text-red-600 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
