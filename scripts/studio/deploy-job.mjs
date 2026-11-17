const jobs = new Map();

export function createJob() {
  const id = `job-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  jobs.set(id, {
    id,
    phase: 'inicio',
    progress: 0,
    log: [],
    done: false,
    error: null,
    result: null,
  });
  return { id };
}

export function getJob(id) {
  const job = jobs.get(id);
  if (!job) return null;
  return { ...job, log: [...job.log] };
}

function emit(id, onPhase, phase, progress, message) {
  const job = jobs.get(id);
  if (!job) return;
  job.phase = phase;
  job.progress = progress;
  job.log.push(message);
  onPhase(phase, progress, message);
}

export async function runDeployJob({
  id,
  root,
  publishImpl,
  deployImpl,
  onPhase = () => {},
  gitSync = null,
} = {}) {
  const job = jobs.get(id);
  if (!job) throw new Error('Trabajo no encontrado.');
  try {
    emit(id, onPhase, 'build', 10, 'Construyendo el sitio…');
    await publishImpl({ root });
    emit(id, onPhase, 'preparando', 35, 'Preparando archivos…');
    const result = await deployImpl({
      root,
      onPhase: (phase, progress, message) => emit(id, onPhase, phase, progress, message),
    });
    let synced = null;
    if (gitSync) {
      try {
        synced = await gitSync({ root });
      } catch (error) {
        synced = { committed: false, pushed: false, output: [], error: error.message };
      }
    }
    emit(id, onPhase, 'listo', 100, 'Publicado.');
    job.done = true;
    job.result = { ...result, gitSync: synced };
    return job.result;
  } catch (error) {
    job.error = error.message;
    emit(id, onPhase, 'error', job.progress, error.message);
    throw error;
  }
}
