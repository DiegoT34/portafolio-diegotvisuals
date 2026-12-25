import test from 'node:test';
import assert from 'node:assert/strict';
import { deployToGitHub, getGitHubStatus } from '../scripts/studio/github.mjs';

const REMOTE = 'https://github.com/DiegoT34/portafolio-diegotvisuals.git';

function fakeGit({
  remote = REMOTE,
  log = 'abc1234\x1f2026-12-25T10:00:00Z\x1fsujeto de prueba',
  status = '',
  ahead = '0',
  changes = false,
} = {}) {
  const calls = [];
  const execImpl = async (cmd, args) => {
    calls.push(args.join(' '));
    const key = args.join(' ');
    if (key.startsWith('remote get-url')) return { stdout: `${remote}\n` };
    if (key.startsWith('log -1')) return { stdout: `${log}\n` };
    if (key.startsWith('status --porcelain')) return { stdout: status };
    if (key.startsWith('rev-list')) return { stdout: `${ahead}\n` };
    if (key.startsWith('diff --cached --quiet')) {
      if (changes) {
        const error = new Error('los archivos difieren');
        error.code = 1;
        throw error;
      }
      return { stdout: '' };
    }
    return { stdout: '' };
  };
  return { execImpl, calls };
}

test('getGitHubStatus lee el remoto, el último commit y el estado', async () => {
  const { execImpl } = fakeGit();
  const status = await getGitHubStatus({ root: 'C:/cualquiera', execImpl });
  assert.equal(status.configured, true);
  assert.equal(status.repo, 'DiegoT34/portafolio-diegotvisuals');
  assert.equal(status.owner, 'DiegoT34');
  assert.equal(status.site.url, 'https://diegot34.github.io/portafolio-diegotvisuals/');
  assert.equal(status.actionsUrl, 'https://github.com/DiegoT34/portafolio-diegotvisuals/actions');
  assert.equal(status.lastCommit.sha, 'abc1234');
  assert.equal(status.lastCommit.subject, 'sujeto de prueba');
  assert.equal(status.outdated, false);
});

test('marca outdated con cambios sin guardar o commits sin enviar', async () => {
  const dirty = await getGitHubStatus({
    root: 'x',
    execImpl: fakeGit({ status: ' M content/site.json\n' }).execImpl,
  });
  assert.equal(dirty.outdated, true);
  assert.equal(dirty.dirty, true);

  const ahead = await getGitHubStatus({ root: 'x', execImpl: fakeGit({ ahead: '2' }).execImpl });
  assert.equal(ahead.outdated, true);
  assert.equal(ahead.ahead, 2);
});

test('sin remoto origin devuelve configured false con mensaje', async () => {
  const execImpl = async () => {
    const error = new Error('no remote');
    error.code = 1;
    throw error;
  };
  const status = await getGitHubStatus({ root: 'x', execImpl });
  assert.equal(status.configured, false);
  assert.match(status.error, /remoto/i);
});

test('un remoto que no es de GitHub se reporta como error', async () => {
  const status = await getGitHubStatus({
    root: 'x',
    execImpl: fakeGit({ remote: 'https://gitlab.com/x/y.git' }).execImpl,
  });
  assert.equal(status.configured, false);
  assert.match(status.error, /no apunta a GitHub/);
});

test('un repo sin commits deja outdated en null', async () => {
  const execImpl = async (cmd, args) => {
    const key = args.join(' ');
    if (key.startsWith('remote get-url')) return { stdout: `${REMOTE}\n` };
    if (key.startsWith('log -1')) {
      const error = new Error('sin commits');
      error.code = 128;
      throw error;
    }
    return { stdout: '' };
  };
  const status = await getGitHubStatus({ root: 'x', execImpl });
  assert.equal(status.configured, true);
  assert.equal(status.lastCommit, null);
  assert.equal(status.outdated, null);
});

test('deployToGitHub hace commit + push y devuelve el sitio', async () => {
  const { execImpl, calls } = fakeGit({ changes: true });
  const result = await deployToGitHub({ root: 'x', execImpl });
  assert.equal(result.deploy.state, 'pushed');
  assert.equal(result.deploy.url, 'https://diegot34.github.io/portafolio-diegotvisuals/');
  assert.ok(result.deploy.actionsUrl.includes('/actions'));
  assert.ok(calls.some((call) => call.startsWith('add -A')));
  assert.ok(calls.some((call) => call.startsWith('push origin HEAD')));
});

test('deployToGitHub sin cambios reporta up-to-date', async () => {
  const result = await deployToGitHub({ root: 'x', execImpl: fakeGit({ changes: false }).execImpl });
  assert.equal(result.deploy.state, 'up-to-date');
  assert.equal(result.deploy.pushError, null);
});

test('deployToGitHub sin remoto lanza error 400', async () => {
  const execImpl = async () => {
    const error = new Error('no remote');
    error.code = 1;
    throw error;
  };
  await assert.rejects(() => deployToGitHub({ root: 'x', execImpl }), /remoto/i);
});