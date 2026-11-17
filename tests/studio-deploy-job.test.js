import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createJob,
  runDeployJob,
  getJob,
} from '../scripts/studio/deploy-job.mjs';

test('runDeployJob emite fases y termina en done', async () => {
  const { id } = createJob();
  const phases = [];
  await runDeployJob({
    id,
    root: process.cwd(),
    publishImpl: async () => ({ zipPath: 'x.zip' }),
    deployImpl: async ({ onPhase }) => {
      onPhase('subiendo', 60, 'Subiendo archivos');
      return { deploy: { id: 'd1' }, status: { remaining: 19 } };
    },
    onPhase: (phase) => phases.push(phase),
  });
  assert.deepEqual(phases.slice(0, 3), ['build', 'preparando', 'subiendo']);
  assert.equal(getJob(id).done, true);
  assert.equal(getJob(id).phase, 'listo');
});

test('un error deja el trabajo en error y no done', async () => {
  const { id } = createJob();
  await assert.rejects(
    runDeployJob({
      id,
      root: process.cwd(),
      publishImpl: async () => {
        throw new Error('build roto');
      },
      deployImpl: async () => ({}),
      onPhase() {},
    }),
    /build roto/
  );
  assert.equal(getJob(id).error, 'build roto');
  assert.equal(getJob(id).done, false);
});
