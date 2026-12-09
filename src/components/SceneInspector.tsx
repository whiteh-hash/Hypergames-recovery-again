import type { ParsedSceneSummary } from '../types';

interface SceneInspectorProps {
  scenes: ParsedSceneSummary[];
}

export function SceneInspector({ scenes }: SceneInspectorProps) {
  if (!scenes || scenes.length === 0) {
    return (
      <div className="border border-slate-200 dark:border-slate-800 rounded-lg p-8 text-center text-sm text-slate-500 dark:text-slate-400">
        No se encontraron escenas <code className="font-mono">.tscn</code> analizadas para este proyecto.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {scenes.map((scene) => (
        <div
          key={scene.path}
          className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 overflow-hidden"
        >
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div className="font-mono text-sm font-medium text-slate-900 dark:text-slate-100">
              {scene.path}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {scene.nodeCount} nodos · {scene.externalResources.length} recursos externos
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-950/60">
                  <th className="py-2 px-4 font-medium">Nodo</th>
                  <th className="py-2 px-4 font-medium">Clase Godot</th>
                  <th className="py-2 px-4 font-medium">Padre</th>
                  <th className="py-2 px-4 font-medium">Script adjunto</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {scene.nodes.map((node, idx) => (
                  <tr key={`${scene.path}-${node.name}-${idx}`} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                    <td className="py-2 px-4 font-mono text-slate-900 dark:text-slate-100 font-medium">
                      {node.name}
                    </td>
                    <td className="py-2 px-4 font-mono text-blue-700 dark:text-blue-300">
                      {node.type}
                    </td>
                    <td className="py-2 px-4 font-mono text-slate-500 dark:text-slate-400">
                      {node.parent}
                    </td>
                    <td className="py-2 px-4 font-mono text-slate-600 dark:text-slate-300">
                      {node.script || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {scene.externalResources.length > 0 && (
            <div className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 text-xs text-slate-500 dark:text-slate-400">
              Dependencias:{' '}
              <span className="font-mono text-slate-700 dark:text-slate-300">
                {scene.externalResources.join(' · ')}
              </span>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
