import { useState } from 'react';
import { CheckCircle2, Download, ExternalLink, Github, KeyRound, Server, ShieldCheck, Trash2, UploadCloud } from 'lucide-react';
import {
  clearAllCredentials,
  publishWorkspaceToGitHub,
  removeGitHubToken,
  saveGitHubToken,
  updateExternalProvider,
} from '../api';
import type { GitHubAccountStatus, GitHubPublishInfo, PublicProviderStatus } from '../types';

interface IntegrationsViewProps {
  provider: PublicProviderStatus | null;
  github: GitHubAccountStatus | null;
  onProviderChange: (next: PublicProviderStatus) => void;
  onGitHubChange: (next: GitHubAccountStatus) => void;
}

export function IntegrationsView({
  provider,
  github,
  onProviderChange,
  onGitHubChange,
}: IntegrationsViewProps) {
  const [extLabel, setExtLabel] = useState(provider?.activeProviderId !== 'gemini' ? provider?.activeLabel || '' : 'Groq / Custom');
  const [extBaseUrl, setExtBaseUrl] = useState(provider?.externalBaseUrl || 'https://api.groq.com/openai/v1');
  const [extModel, setExtModel] = useState(provider?.externalModel || 'openai/gpt-oss-120b');
  const [extKey, setExtKey] = useState('');
  const [providerSaving, setProviderSaving] = useState(false);
  const [providerMsg, setProviderMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [ghToken, setGhToken] = useState('');
  const [ghSaving, setGhSaving] = useState(false);
  const [ghMsg, setGhMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [wsRepoName, setWsRepoName] = useState('hypergames-studio');
  const [wsPrivate, setWsPrivate] = useState(true);
  const [wsPublishing, setWsPublishing] = useState(false);
  const [wsResult, setWsResult] = useState<GitHubPublishInfo | null>(null);
  const [wsError, setWsError] = useState<string | null>(null);
  const [clearingCreds, setClearingCreds] = useState(false);
  const [credsMsg, setCredsMsg] = useState<string | null>(null);

  const handleClearAllCredentials = async () => {
    setClearingCreds(true);
    setCredsMsg(null);
    setProviderMsg(null);
    setGhMsg(null);
    try {
      const res = await clearAllCredentials();
      onProviderChange(res.provider);
      onGitHubChange(res.github);
      setExtKey('');
      setGhToken('');
      setCredsMsg('Credenciales externas y token de GitHub eliminados del disco. El proyecto queda 100% limpio sin credenciales personales.');
    } catch (err) {
      setCredsMsg((err as Error).message);
    } finally {
      setClearingCreds(false);
    }
  };

  const handleUseBuiltInGemini = async () => {
    setProviderSaving(true);
    setProviderMsg(null);
    try {
      const next = await updateExternalProvider({ mode: 'gemini_builtin' });
      onProviderChange(next);
      setProviderMsg({ type: 'ok', text: 'Motor cambiado a Google Gemini integrado en servidor.' });
    } catch (err) {
      setProviderMsg({ type: 'err', text: (err as Error).message });
    } finally {
      setProviderSaving(false);
    }
  };

  const handleSaveExternal = async (e: React.FormEvent) => {
    e.preventDefault();
    setProviderSaving(true);
    setProviderMsg(null);
    try {
      const next = await updateExternalProvider({
        mode: 'openai_compatible',
        label: extLabel.trim() || 'OpenAI-Compatible',
        baseUrl: extBaseUrl.trim(),
        model: extModel.trim(),
        apiKey: extKey.trim() || undefined,
        verifyNow: true,
      });
      onProviderChange(next);
      setExtKey('');
      setProviderMsg({
        type: 'ok',
        text: 'Endpoint verificado con petición real y activado para futuras generaciones.',
      });
    } catch (err) {
      setProviderMsg({ type: 'err', text: (err as Error).message });
    } finally {
      setProviderSaving(false);
    }
  };

  const handleSaveGitHub = async (e: React.FormEvent) => {
    e.preventDefault();
    setGhSaving(true);
    setGhMsg(null);
    try {
      const next = await saveGitHubToken(ghToken);
      onGitHubChange(next);
      setGhToken('');
      setGhMsg({
        type: 'ok',
        text: `Token verificado y guardado para @${next.username}.`,
      });
    } catch (err) {
      setGhMsg({ type: 'err', text: (err as Error).message });
    } finally {
      setGhSaving(false);
    }
  };

  const handleDisconnectGitHub = async () => {
    setGhSaving(true);
    setGhMsg(null);
    try {
      const next = await removeGitHubToken();
      onGitHubChange(next);
      setGhMsg({ type: 'ok', text: 'Token de GitHub eliminado del servidor.' });
    } catch (err) {
      setGhMsg({ type: 'err', text: (err as Error).message });
    } finally {
      setGhSaving(false);
    }
  };

  const handlePublishWorkspace = async () => {
    setWsPublishing(true);
    setWsError(null);
    try {
      const res = await publishWorkspaceToGitHub({
        repoName: wsRepoName.trim() || 'hypergames-studio',
        isPrivate: wsPrivate,
      });
      setWsResult(res);
    } catch (err) {
      setWsError((err as Error).message);
    } finally {
      setWsPublishing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Proveedores de IA, exportación completa y GitHub
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Descarga el proyecto completo sin credenciales o enlaza un endpoint externo y GitHub opcionalmente.
          </p>
        </div>
        <button
          type="button"
          onClick={handleClearAllCredentials}
          disabled={clearingCreds}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
        >
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
          {clearingCreds ? 'Limpiando...' : 'Quitar credenciales guardadas'}
        </button>
      </div>

      {credsMsg && (
        <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-700 dark:text-emerald-300">
          {credsMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 p-5 space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <Server className="w-4 h-4 text-slate-500" />
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Motor de autoría LLM
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Activo: {provider?.activeLabel || '—'} · {provider?.activeModel || '—'}
                </p>
              </div>
            </div>
            {provider?.mode === 'gemini_builtin' ? (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Gemini listo
              </span>
            ) : (
              <button
                type="button"
                onClick={handleUseBuiltInGemini}
                disabled={providerSaving}
                className="px-3 py-1.5 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-md text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                Usar Gemini del servidor
              </button>
            )}
          </div>

          <form onSubmit={handleSaveExternal} className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800">
            <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
              Endpoint externo opcional (OpenAI / Groq / Mistral / DeepSeek / Ollama)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                  Etiqueta
                </label>
                <input
                  type="text"
                  value={extLabel}
                  onChange={(e) => setExtLabel(e.target.value)}
                  placeholder="GroqCloud"
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                  Modelo
                </label>
                <input
                  type="text"
                  value={extModel}
                  onChange={(e) => setExtModel(e.target.value)}
                  placeholder="gpt-4o-mini"
                  className="w-full px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                Base URL compatible con /chat/completions
              </label>
              <input
                type="url"
                value={extBaseUrl}
                onChange={(e) => setExtBaseUrl(e.target.value)}
                placeholder="https://api.openai.com/v1"
                className="w-full px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                Bearer Token del endpoint externo {provider?.externalApiKeyMasked ? `(guardado: ${provider.externalApiKeyMasked})` : ''}
              </label>
              <input
                type="password"
                value={extKey}
                onChange={(e) => setExtKey(e.target.value)}
                placeholder="Token del proveedor externo..."
                className="w-full px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md text-slate-900 dark:text-slate-100"
              />
            </div>
            {providerMsg && (
              <p
                className={`text-xs ${
                  providerMsg.type === 'ok'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-red-600 dark:text-red-400'
                }`}
              >
                {providerMsg.text}
              </p>
            )}
            <button
              type="submit"
              disabled={providerSaving}
              className="px-4 py-2 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-md hover:opacity-90 transition-opacity disabled:opacity-50 whitespace-nowrap"
            >
              {providerSaving ? 'Verificando...' : 'Verificar y activar endpoint externo'}
            </button>
          </form>
        </div>

        <div className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 p-5 space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <Github className="w-4 h-4 text-slate-500" />
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Publicación en GitHub (Git Database API)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Sube cada videojuego Godot a un repositorio independiente sin depender de git local.
                </p>
              </div>
            </div>
            {github?.configured && (
              <button
                type="button"
                onClick={handleDisconnectGitHub}
                disabled={ghSaving}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-md whitespace-nowrap shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Desconectar
              </button>
            )}
          </div>

          {github?.configured && (
            <div className="flex items-center gap-3 p-3 rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs">
              <KeyRound className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <div className="min-w-0">
                <div className="font-medium text-slate-900 dark:text-slate-100">
                  Conectado como @{github.username}
                </div>
                <div className="text-slate-500 dark:text-slate-400 font-mono">
                  PAT {github.tokenMasked}
                </div>
              </div>
            </div>
          )}

          <form onSubmit={handleSaveGitHub} className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="p-3 rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-400 space-y-1.5 leading-relaxed">
              <div>
                El inicio de sesión web OAuth de GitHub suele bloquearse dentro de iframes o navegadores móviles embebidos. Para conectar tu cuenta de forma directa sin OAuth, crea un <strong className="text-slate-800 dark:text-slate-200">Personal Access Token (classic)</strong> marcando el permiso <code className="font-mono">repo</code>:
              </div>
              <a
                href="https://github.com/settings/tokens/new?scopes=repo&description=hyperGames+Studio"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 font-medium hover:underline"
              >
                Generar token clásico con permiso repo en GitHub <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                GitHub Personal Access Token (permiso repo)
              </label>
              <input
                type="password"
                value={ghToken}
                onChange={(e) => setGhToken(e.target.value)}
                placeholder="ghp_... o github_pat_..."
                className="w-full px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md text-slate-900 dark:text-slate-100"
              />
            </div>
            {ghMsg && (
              <p
                className={`text-xs ${
                  ghMsg.type === 'ok'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-red-600 dark:text-red-400'
                }`}
              >
                {ghMsg.text}
              </p>
            )}
            <button
              type="submit"
              disabled={ghSaving || !ghToken.trim()}
              className="px-4 py-2 text-xs font-medium bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors disabled:opacity-50 whitespace-nowrap"
            >
              {ghSaving ? 'Verificando...' : 'Guardar y verificar token'}
            </button>
          </form>

          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
            <div className="space-y-1">
              <div className="text-xs font-medium text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <UploadCloud className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                Exportar estudio + todos los proyectos generados (sin credenciales)
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Incluye frontend, servidor Node, backend Python y todos los juegos generados en <code className="font-mono">.hypergames_data/projects/</code> sin ningún token ni clave guardada.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <a
                href="/api/bundle/download"
                download="hypergames-studio-termux.tar.gz"
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-blue-600 hover:bg-blue-700 text-white rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                Descargar proyecto completo (.tar.gz)
              </a>
            </div>

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800/70 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={wsRepoName}
                  onChange={(e) => setWsRepoName(e.target.value)}
                  placeholder="hypergames-studio"
                  className="flex-1 min-w-[160px] px-3 py-1.5 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md text-slate-900 dark:text-slate-100"
                />
                <label className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400">
                  <input
                    type="checkbox"
                    checked={wsPrivate}
                    onChange={(e) => setWsPrivate(e.target.checked)}
                  />
                  Privado
                </label>
                <button
                  type="button"
                  onClick={handlePublishWorkspace}
                  disabled={wsPublishing || !github?.configured}
                  className="px-3.5 py-1.5 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-md hover:opacity-90 disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  {wsPublishing ? 'Subiendo...' : 'Subir proyecto completo a GitHub'}
                </button>
              </div>
              {!github?.configured && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  La descarga <code className="font-mono">.tar.gz</code> funciona sin credenciales. Para subir directo a un repositorio GitHub, pega primero tu token arriba.
                </p>
              )}
              {wsError && <p className="text-xs text-red-600 dark:text-red-400">{wsError}</p>}
              {wsResult && (
                <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                      Subido a {wsResult.owner}/{wsResult.repo}
                      {typeof wsResult.uploadedFiles === 'number' ? ` (${wsResult.uploadedFiles} archivos)` : ''}
                    </span>
                    <a
                      href={wsResult.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
                    >
                      Abrir repo <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                  {wsResult.includedProjects && wsResult.includedProjects.length > 0 && (
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Proyectos incluidos: {wsResult.includedProjects.join(', ')}
                    </div>
                  )}
                  {wsResult.skippedFiles && wsResult.skippedFiles.length > 0 && (
                    <div className="text-[11px] text-amber-600 dark:text-amber-400">
                      Omitidos por superar 10 MB: {wsResult.skippedFiles.join(', ')}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
