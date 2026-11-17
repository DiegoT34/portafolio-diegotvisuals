import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const exec = promisify(execFile);

export async function gitSync({ root, now = new Date(), execImpl = exec } = {}) {
  const run = (args) => execImpl('git', args, { cwd: root });
  const output = [];
  let committed = false;
  try {
    await run(['add', '-A']);
    let hasChanges = true;
    try {
      await run(['diff', '--cached', '--quiet']);
      hasChanges = false;
    } catch (error) {
      if (error.code !== 1) throw error;
    }
    if (!hasChanges) return { committed: false, pushed: false, output, error: null };

    const message = `deploy: ${now.toISOString().slice(0, 16).replace('T', ' ')}`;
    output.push((await run(['commit', '-m', message])).stdout ?? '');
    committed = true;
    output.push((await run(['push', 'origin', 'HEAD'])).stdout ?? '');
    return { committed: true, pushed: true, output, error: null };
  } catch (error) {
    return { committed, pushed: false, output, error: error.message };
  }
}
