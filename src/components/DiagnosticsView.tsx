import { Check, Copy, Download, Package, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import type { BundleInfo, HostDiagnostics } from '../types';

interface DiagnosticsViewProps {
  diagnostics: HostDiagnostics | null;
  bundleInfo: BundleInfo | null;
  loading: boolean;
  rebuildingBundle?: boolean;
  onRefresh: () => void;
  onRebuildBundle?: () => void;
}

const TERMUX_COMMAND =
  'tar -xzvf hypergames-studio-termux.tar.gz && cd hypergames-studio && bash install-termux.sh && bash start-termux.sh';

export function DiagnosticsView({
  diagnostics,
  bundleInfo,
  loading,
  rebuildingBundle = false,
  onRefresh,
  onRebuildBundle,
}: DiagnosticsViewProps) {
  const [copiedCmd, setCopiedCmd] = useState(false);

  const handleCopyCommand = async () => {
    try {
      await navigator.clipboard.writeText(TERMUX_COMMAND);
      setCopiedCmd(true);
      setTimeout(() => setCopiedCmd(false), 2000);
    } catch {
      // Clipboard might be blocked in non-secure context
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Diagnóstico real del entorno y paquete Termux
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Inspección directa de binarios del sistema, motor de IA y distribución portable en .tar.gz.
          </p>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Reevaluar entorno
        </button>
      </div>

      <div className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
            <Package className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>Paquete completo para Termux / Linux (.tar.gz)</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {onRebuildBundle && (
              <button
                type="button"
                onClick={onRebuildBundle}
                disabled={rebuildingBundle}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${rebuildingBundle ? 'animate-spin' : ''}`} />
                {rebuildingBundle ? 'Empaquetando...' : 'Reempaquetar'}
              </button>
            )}
            <a
              href="/api/bundle/download"
              download="hypergames-studio-termux.tar.gz"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              Descargar .tar.gz
              {bundleInfo ? ` (${(bundleInfo.sizeBytes / 1024).toFixed(0)} KB)` : ''}
            </a>
          </div>
        </div>

        <div className="p-4 space-y-4 text-xs">
          <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
            Incluye el frontend web ya compilado (<code className="font-mono">dist/</code>), el servidor Node/Express (<code className="font-mono">server.js</code>), los scripts de instalación y arranque para Termux y el backend Python endurecido (<code className="font-mono">backend/</code>). Al iniciarlo en Termux expone el estudio completo en{' '}
            <code className="font-mono text-slate-900 dark:text-slate-100">http://127.0.0.1:3000</code> para crear juegos directamente desde tu navegador móvil.
          </p>

          <div className="rounded-lg bg-slate-950 text-slate-100 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
              <span>Comandos en Termux</span>
              <button
                type="button"
                onClick={handleCopyCommand}
                className="inline-flex items-center gap-1 text-slate-300 hover:text-white transition-colors whitespace-nowrap"
              >
                {copiedCmd ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                {copiedCmd ? 'Copiado' : 'Copiar'}
              </button>
            </div>
            <pre className="font-mono text-[11px] leading-relaxed overflow-x-auto text-emerald-300">
              {TERMUX_COMMAND}
            </pre>
          </div>

          {bundleInfo && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1 text-[11px] text-slate-500 dark:text-slate-400">
              <div>
                <span className="block text-slate-400">Archivo</span>
                <span className="font-mono text-slate-800 dark:text-slate-200">{bundleInfo.filename}</span>
              </div>
              <div>
                <span className="block text-slate-400">Contenido verificado</span>
                <span className="text-slate-800 dark:text-slate-200">
                  {[
                    bundleInfo.includesDist ? 'dist/' : null,
                    bundleInfo.includesServerJs ? 'server.js' : null,
                    bundleInfo.includesPythonBackend ? 'backend/' : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </div>
              <div>
                <span className="block text-slate-400">SHA-256</span>
                <span className="font-mono text-slate-800 dark:text-slate-200 truncate block">
                  {bundleInfo.sha256.slice(0, 20)}...
                </span>
              </div>
            </div>
          )}
        </div>
      </div>

      {!diagnostics ? (
        <div className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 p-8 text-sm text-slate-500">
          Cargando diagnóstico...
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 text-sm font-semibold text-slate-900 dark:text-slate-100">
              Capacidades del servidor y motor Godot
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800/60 text-xs">
              <div className="px-4 py-3 flex items-center justify-between gap-4">
                <span className="text-slate-500 dark:text-slate-400">Motor LLM activo</span>
                <span className="font-mono text-slate-900 dark:text-slate-100 text-right">
                  {diagnostics.activeEngineLabel}
                </span>
              </div>
              <div className="px-4 py-3 flex items-center justify-between gap-4">
                <span className="text-slate-500 dark:text-slate-400">Gemini Server Engine</span>
                <span
                  className={
                    diagnostics.geminiEngineReady
                      ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                      : 'text-amber-600 dark:text-amber-400 font-medium'
                  }
                >
                  {diagnostics.geminiEngineReady ? `Disponible (${diagnostics.geminiModel})` : 'Sin configurar'}
                </span>
              </div>
              <div className="px-4 py-3 flex items-center justify-between gap-4">
                <span className="text-slate-500 dark:text-slate-400">Binario Godot headless</span>
                <span
                  className={
                    diagnostics.godotBinary.available
                      ? 'text-emerald-600 dark:text-emerald-400 font-medium font-mono'
                      : 'text-slate-600 dark:text-slate-300 font-medium'
                  }
                >
                  {diagnostics.godotBinary.available
                    ? `${diagnostics.godotBinary.version} (${diagnostics.godotBinary.path})`
                    : 'No instalado en el host'}
                </span>
              </div>
              <div className="px-4 py-3 flex items-center justify-between gap-4">
                <span className="text-slate-500 dark:text-slate-400">Backend Python (/backend)</span>
                <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                  {diagnostics.pythonBackendPresent ? 'Importado y endurecido' : 'Ausente'}
                </span>
              </div>
              <div className="px-4 py-3 flex items-center justify-between gap-4">
                <span className="text-slate-500 dark:text-slate-400">Directorio journal</span>
                <span className="font-mono text-slate-700 dark:text-slate-300 truncate max-w-xs">
                  {diagnostics.storageDir}
                </span>
              </div>
              <div className="px-4 py-3 flex items-center justify-between gap-4">
                <span className="text-slate-500 dark:text-slate-400">Proyectos en disco</span>
                <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {diagnostics.jobCount}
                </span>
              </div>
            </div>
          </div>

          <div className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 text-sm font-semibold text-slate-900 dark:text-slate-100">
              Binarios del sistema operativo
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800/60 text-xs">
              {(
                [
                  ['Node.js', diagnostics.nodeVersion],
                  ['git', diagnostics.toolchains.git || 'No instalado'],
                  ['python3', diagnostics.toolchains.python3 || 'No instalado'],
                  ['java (JDK APK)', diagnostics.toolchains.java || 'No instalado'],
                  ['gradle (APK)', diagnostics.toolchains.gradle || 'No instalado'],
                ] as const
              ).map(([label, val]) => (
                <div key={label} className="px-4 py-3 flex items-center justify-between gap-4">
                  <span className="text-slate-500 dark:text-slate-400">{label}</span>
                  <span className="font-mono text-slate-800 dark:text-slate-200">{val}</span>
                </div>
              ))}
            </div>
            <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              {diagnostics.godotBinary.detail}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
