import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { gitSync } from './git-sync.mjs';

const exec = promisify(execFile);
const GIT = process.env.DGV_GIT_BIN || 'git';

/**
 * Publicación en GitHub: el estudio hace commit + push y GitHub Actions
 * compila el sitio con Vite y lo publica en GitHub Pages.
 *
 * Sitio: https://diegot34.github.io/portafolio-diegotvisuals/
 */

function parseRemote(value) {
  const match = String(value || '').match(/github\.com[:/]+([^/:]+)\/([^/:]+?)(?:\.git)?\/?$/i);
  if (!match) return null;
  return { owner: match[1], repo: match[2] };
}

async function runGit(args, { cwd, execImpl = exec } = {}) {
  const result = await execImpl(GIT, args, { cwd, maxBuffer: 10 * 1024 * 1024 });
  return result.stdout ?? '';
}

export async function getGitHubStatus({ root, execImpl = exec } = {}) {
  const empty = {
    configured: false,
    repo: null,
    owner: null,
    site: null,
    actionsUrl: null,
    lastCommit: null,
    dirty: false,
    ahead: 0,
    outdated: null,
    error: null,
  };
  try {
    let remoteUrl;
    try {
      remoteUrl = (await runGit(['remote', 'get-url', 'origin'], { cwd: root, execImpl })).trim();
    } catch {
      return { ...empty, error: 'El proyecto no tiene remoto origin. Configúralo con: git remote add origin …' };
    }
    const repo = parseRemote(remoteUrl);
    if (!repo) {
      return { ...empty, error: `El remoto origin no apunta a GitHub: ${remoteUrl}` };
    }

    let lastCommit = null;
    try {
      const log = await runGit(['log', '-1', '--format=%H%x1f%cI%x1f%s'], { cwd: root, execImpl });
      const [sha, at, subject] = log.trim().split('\x1f');
      if (sha) lastCommit = { sha, at: at ?? null, subject: subject ?? '' };
    } catch {
      // Repo sin commits todavía.
    }

    let dirty = false;
    try {
      const status = await runGit(['status', '--porcelain'], { cwd: root, execImpl });
      dirty = status.trim().length > 0;
    } catch {
      // git status falla: se asume limpio.
    }

    let ahead = 0;
    try {
      const count = await runGit(['rev-list', '--count', '@{u}..HEAD'], { cwd: root, execImpl });
      ahead = Number(count.trim()) || 0;
    } catch {
      // Sin upstream configurado: se asume 0.
    }

    return {
      ...empty,
      configured: true,
      repo: `${repo.owner}/${repo.repo}`,
      owner: repo.owner,
      // Las URLs de GitHub Pages van en minúsculas (diegot34.github.io, no DiegoT34…).
      site: { url: `https://${repo.owner.toLowerCase()}.github.io/${repo.repo}/` },
      actionsUrl: `https://github.com/${repo.owner}/${repo.repo}/actions`,
      lastCommit,
      dirty,
      ahead,
      outdated: lastCommit ? dirty || ahead > 0 : null,
    };
  } catch (error) {
    return { ...empty, error: error.message };
  }
}

export async function deployToGitHub({
  root,
  execImpl = exec,
  now = new Date(),
  onPhase = () => {},
} = {}) {
  const status = await getGitHubStatus({ root, execImpl });
  if (!status.configured) {
    const error = new Error(status.error ?? 'Sin remoto de GitHub configurado.');
    error.status = 400;
    throw error;
  }

  onPhase('creando', 45, 'Creando commit…');
  const synced = await gitSync({ root, now, execImpl });
  if (synced.error && !synced.committed && !synced.pushed) {
    throw new Error(synced.error);
  }

  onPhase(
    'subiendo',
    75,
    synced.pushed ? 'Enviando a GitHub…' : 'Sin cambios nuevos que enviar.'
  );

  return {
    deploy: {
      id: synced.committed ? 'commit-local' : 'push',
      state: synced.pushed ? 'pushed' : synced.committed ? 'committed' : 'up-to-date',
      url: status.site.url,
      actionsUrl: status.actionsUrl,
      pushError: synced.pushed ? null : synced.error ?? null,
    },
    status: await getGitHubStatus({ root, execImpl }),
  };
}