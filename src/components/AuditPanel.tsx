import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react';
import type { GodotVerificationReport, StaticAuditReport } from '../types';

interface AuditPanelProps {
  staticAudit: StaticAuditReport | null;
  godotVerification: GodotVerificationReport | null;
  repairAttempts: number;
  onVerifyGodot?: () => void;
  verifyingGodot?: boolean;
}

export function AuditPanel({
  staticAudit,
  godotVerification,
  repairAttempts,
  onVerifyGodot,
  verifyingGodot = false,
}: AuditPanelProps) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Auditoría estática Godot 4
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Validación de referencias res://, sintaxis GDScript 2.0, shaders y playtest.gd
            </p>
          </div>
          {staticAudit ? (
            <span
              className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                staticAudit.status === 'passed'
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : staticAudit.status === 'passed_with_warnings'
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-red-600 dark:text-red-400'
              }`}
            >
              {staticAudit.status === 'failed' ? (
                <XCircle className="w-4 h-4" />
              ) : staticAudit.status === 'passed_with_warnings' ? (
                <AlertTriangle className="w-4 h-4" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
              {staticAudit.status === 'passed'
                ? 'Aprobada'
                : staticAudit.status === 'passed_with_warnings'
                  ? 'Con avisos'
                  : 'Con errores'}
            </span>
          ) : (
            <span className="text-xs text-slate-400">Pendiente</span>
          )}
        </div>

        {staticAudit && (
          <>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
              <div>
                <div className="text-slate-500 dark:text-slate-400">Archivos</div>
                <div className="text-base font-semibold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
                  {staticAudit.fileCount}
                </div>
              </div>
              <div>
                <div className="text-slate-500 dark:text-slate-400">Escenas</div>
                <div className="text-base font-semibold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
                  {staticAudit.sceneCount}
                </div>
              </div>
              <div>
                <div className="text-slate-500 dark:text-slate-400">Scripts</div>
                <div className="text-base font-semibold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
                  {staticAudit.scriptCount}
                </div>
              </div>
              <div>
                <div className="text-slate-500 dark:text-slate-400">Shaders</div>
                <div className="text-base font-semibold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
                  {staticAudit.shaderCount}
                </div>
              </div>
              <div>
                <div className="text-slate-500 dark:text-slate-400">Auto-reparos</div>
                <div className="text-base font-semibold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
                  {repairAttempts}
                </div>
              </div>
            </div>

            {staticAudit.qualityMetrics && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                <div>
                  <div className="text-slate-500 dark:text-slate-400">
                    {staticAudit.qualityMetrics.dimension === '3D' ? 'Personaje 3D' : 'Personaje'}
                  </div>
                  <div
                    className={`font-medium mt-0.5 ${
                      staticAudit.qualityMetrics.hasArticulatedCharacter
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {staticAudit.qualityMetrics.hasArticulatedCharacter
                      ? staticAudit.qualityMetrics.dimension === '3D'
                        ? 'Rig 3D articulado'
                        : 'Rig articulado'
                      : 'Básico'}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500 dark:text-slate-400">Escenario</div>
                  <div
                    className={`font-medium mt-0.5 ${
                      staticAudit.qualityMetrics.hasParallaxWorld
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {staticAudit.qualityMetrics.hasParallaxWorld
                      ? staticAudit.qualityMetrics.dimension === '3D'
                        ? 'Mundo 3D + Sky'
                        : 'Parallax multicapa'
                      : 'Plano'}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500 dark:text-slate-400">Atmósfera</div>
                  <div
                    className={`font-medium mt-0.5 ${
                      staticAudit.qualityMetrics.hasAtmosphereOrShader
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {staticAudit.qualityMetrics.hasAtmosphereOrShader
                      ? staticAudit.qualityMetrics.dimension === '3D'
                        ? 'Luces / Shader 3D'
                        : 'Shader / Partículas'
                      : 'Sin FX'}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500 dark:text-slate-400">
                    {staticAudit.qualityMetrics.dimension === '3D' ? 'Motor' : 'Detalle SVG'}
                  </div>
                  <div className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
                    {staticAudit.qualityMetrics.dimension === '3D'
                      ? 'Godot 3D / PBR'
                      : `${staticAudit.qualityMetrics.avgSvgPrimitives} trazos/arch.`}
                  </div>
                </div>
              </div>
            )}

            {staticAudit.findings.length > 0 ? (
              <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800 max-h-52 overflow-y-auto">
                {staticAudit.findings.map((f, i) => (
                  <div
                    key={`${f.file}-${f.rule}-${i}`}
                    className="text-xs flex items-start gap-2 py-1.5 border-b border-slate-100 dark:border-slate-800/60 last:border-b-0"
                  >
                    {f.severity === 'error' ? (
                      <XCircle className="w-3.5 h-3.5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <span className="font-mono text-slate-800 dark:text-slate-200">{f.file}</span>
                      <span className="text-slate-400 mx-1.5">·</span>
                      <span className="text-slate-600 dark:text-slate-300">{f.message}</span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-xs text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
                Sin defectos estructurales en escenas, scripts ni recursos.
              </div>
            )}
          </>
        )}
      </div>

      <div className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Verificación en motor Godot headless
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Importación real (--import), smoke test y playtest.gd determinista
            </p>
          </div>
          {godotVerification ? (
            <span
              className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                godotVerification.status === 'ok'
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : godotVerification.status === 'ok_with_warnings'
                    ? 'text-amber-600 dark:text-amber-400'
                    : godotVerification.status === 'failed'
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {godotVerification.status === 'skipped' ? (
                <Info className="w-4 h-4" />
              ) : godotVerification.status === 'failed' ? (
                <XCircle className="w-4 h-4" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
              {godotVerification.status === 'ok'
                ? 'Verificado'
                : godotVerification.status === 'ok_with_warnings'
                  ? 'Verificado (avisos)'
                  : godotVerification.status === 'failed'
                    ? 'Falló'
                    : 'Omitida (sin binario)'}
            </span>
          ) : (
            <span className="text-xs text-slate-400">Pendiente</span>
          )}
        </div>

        {godotVerification && (
          <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
              {godotVerification.detail}
            </p>
            {godotVerification.stages && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 text-[11px]">
                <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded px-2.5 py-1.5">
                  <div className="text-slate-500">Import (--import)</div>
                  <div className={`font-semibold ${godotVerification.stages.importOk ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500'}`}>
                    {godotVerification.stages.importOk ? 'OK' : 'Falló'}
                  </div>
                </div>
                <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded px-2.5 py-1.5">
                  <div className="text-slate-500">Smoke ({godotVerification.stages.framesExecuted}f)</div>
                  <div className={`font-semibold ${godotVerification.stages.smokeOk ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500'}`}>
                    {godotVerification.stages.smokeOk ? 'Estable' : 'Falló'}
                  </div>
                </div>
                <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded px-2.5 py-1.5">
                  <div className="text-slate-500">Playtest.gd</div>
                  <div className={`font-semibold ${godotVerification.stages.playtestOk ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-500'}`}>
                    {godotVerification.stages.playtestOk ? 'Aprobado' : 'Falló/Omitido'}
                  </div>
                </div>
                <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded px-2.5 py-1.5">
                  <div className="text-slate-500">Duración</div>
                  <div className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                    {godotVerification.durationMs ? `${(godotVerification.durationMs / 1000).toFixed(1)}s` : '—'}
                  </div>
                </div>
              </div>
            )}
            {godotVerification.stages && godotVerification.stages.playtestChecks.length > 0 && (
              <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded p-2.5 max-h-36 overflow-y-auto font-mono text-[11px] text-emerald-700 dark:text-emerald-300 space-y-0.5">
                {godotVerification.stages.playtestChecks.map((chk, idx) => (
                  <div key={idx}>{chk}</div>
                ))}
              </div>
            )}
            {godotVerification.executionLogs && godotVerification.executionLogs.length > 0 && (
              <details className="text-[11px]">
                <summary className="cursor-pointer text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 font-medium">
                  Ver registro real del motor Godot ({godotVerification.executionLogs.length} líneas)
                </summary>
                <div className="mt-2 bg-slate-950 text-slate-200 border border-slate-800 rounded p-2.5 max-h-48 overflow-y-auto font-mono text-[10px] space-y-0.5">
                  {godotVerification.executionLogs.map((ln, idx) => (
                    <div key={idx} className="break-all">{ln}</div>
                  ))}
                </div>
              </details>
            )}
            {godotVerification.status === 'skipped' && (
              <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded p-3 font-mono text-[11px] text-slate-700 dark:text-slate-300 overflow-x-auto">
                godot --headless --path . --import &amp;&amp; godot --headless --path . --script res://tests/playtest.gd
              </div>
            )}
            {godotVerification.errors.length > 0 && (
              <div className="space-y-1 text-red-600 dark:text-red-400 font-mono text-[11px]">
                {godotVerification.errors.map((err, idx) => (
                  <div key={idx}>• {err}</div>
                ))}
              </div>
            )}
          </div>
        )}

        {onVerifyGodot && (
          <div className="pt-2">
            <button
              type="button"
              onClick={onVerifyGodot}
              disabled={verifyingGodot}
              className="px-3 py-1.5 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-md hover:opacity-90 disabled:opacity-50"
            >
              {verifyingGodot ? 'Ejecutando Godot headless...' : 'Verificar ahora con Godot 4'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
