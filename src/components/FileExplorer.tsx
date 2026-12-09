import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, FileCode2, FileImage, FileText, Search } from 'lucide-react';

interface FileExplorerProps {
  files: Record<string, string>;
  loading: boolean;
  initialPath?: string;
}

export function FileExplorer({ files, loading, initialPath }: FileExplorerProps) {
  const fileList = useMemo(() => Object.keys(files).sort(), [files]);
  const [selectedPath, setSelectedPath] = useState<string>('');
  const [query, setQuery] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setSelectedPath(initialPath || '');
  }, [initialPath]);

  const activePath =
    selectedPath && files[selectedPath] !== undefined
      ? selectedPath
      : initialPath && files[initialPath] !== undefined
        ? initialPath
        : fileList.find((f) => f.endsWith('.gd')) || fileList[0] || '';

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return fileList;
    return fileList.filter((p) => p.toLowerCase().includes(q));
  }, [fileList, query]);

  const activeContent = activePath ? files[activePath] || '' : '';
  const isSvg = activePath.endsWith('.svg');

  const handleCopy = async () => {
    if (!activeContent) return;
    await navigator.clipboard.writeText(activeContent);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  if (loading) {
    return (
      <div className="border border-slate-200 dark:border-slate-800 rounded-lg p-6 text-sm text-slate-500 dark:text-slate-400">
        Cargando archivos del proyecto desde disco...
      </div>
    );
  }

  if (fileList.length === 0) {
    return (
      <div className="border border-slate-200 dark:border-slate-800 rounded-lg p-8 text-center text-sm text-slate-500 dark:text-slate-400">
        Los archivos aparecerán aquí en cuanto el motor complete la escritura del proyecto.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden bg-white dark:bg-slate-900">
      <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 flex flex-col max-h-[560px]">
        <div className="p-3 border-b border-slate-200 dark:border-slate-800">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filtrar archivos..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
            />
          </div>
        </div>
        <div className="overflow-y-auto flex-1 divide-y divide-slate-100 dark:divide-slate-800/60">
          {filtered.map((filePath) => {
            const active = filePath === activePath;
            const Icon = filePath.endsWith('.svg')
              ? FileImage
              : filePath.endsWith('.md') || filePath.endsWith('.txt')
                ? FileText
                : FileCode2;
            const bytes = new Blob([files[filePath]]).size;
            return (
              <button
                key={filePath}
                type="button"
                onClick={() => setSelectedPath(filePath)}
                className={`w-full text-left px-3 py-2 flex items-center justify-between gap-2 text-xs transition-colors ${
                  active
                    ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 font-medium'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Icon className="w-3.5 h-3.5 shrink-0 opacity-70" />
                  <span className="truncate font-mono">{filePath}</span>
                </span>
                <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                  {bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(1)} KB`}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="lg:col-span-8 flex flex-col max-h-[560px] bg-slate-950 text-slate-100">
        <div className="px-4 py-2.5 border-b border-slate-800 flex items-center justify-between gap-4 bg-slate-900/90">
          <div className="flex items-center gap-2 min-w-0 text-xs">
            <span className="font-mono text-slate-200 truncate">{activePath}</span>
            <span className="text-slate-500">·</span>
            <span className="text-slate-400 tabular-nums shrink-0">
              {activeContent.split(/\r?\n/).length} líneas
            </span>
          </div>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 rounded transition-colors whitespace-nowrap shrink-0"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copiado' : 'Copiar'}
          </button>
        </div>

        {isSvg && (
          <div className="p-4 border-b border-slate-800 bg-slate-900/50 flex flex-wrap items-center justify-between gap-4">
            <div className="text-xs text-slate-400">
              Vista previa de arte SVG autocontenido ({activePath})
            </div>
            <div className="w-56 h-32 rounded border border-slate-700 bg-slate-950 p-2 flex items-center justify-center overflow-hidden">
              <img
                src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(activeContent)}`}
                alt={activePath}
                className="max-w-full max-h-full object-contain"
              />
            </div>
          </div>
        )}

        <pre className="p-4 overflow-auto flex-1 text-xs leading-relaxed font-mono text-slate-200">
          <code>{activeContent}</code>
        </pre>
      </div>
    </div>
  );
}
