let items = [];
let chain = Promise.resolve();
const listeners = new Set();

function snapshot() {
  return {
    items: items.map(({ id, label, type, status, error }) => ({
      id,
      label,
      type,
      status,
      error,
    })),
    total: items.length,
    completed: items.filter((item) => item.status === 'done').length,
    pending: items.filter((item) => item.status === 'queued' || item.status === 'uploading').length,
    failed: items.filter((item) => item.status === 'error').length,
    active: items.find((item) => item.status === 'uploading')?.id ?? null,
  };
}

function notify() {
  const value = snapshot();
  listeners.forEach((listener) => listener(value));
}

export function enqueue({ label, type, run }) {
  const item = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    label,
    type,
    status: 'queued',
    error: null,
    run,
  };
  items.push(item);
  notify();
  const job = chain.then(async () => {
    item.status = 'uploading';
    notify();
    try {
      const result = await run();
      item.status = 'done';
      notify();
      return result;
    } catch (error) {
      item.status = 'error';
      item.error = error.message;
      notify();
      throw error;
    }
  });
  chain = job.catch(() => {});
  return job;
}

export function retryFailed() {
  const failed = items.filter((item) => item.status === 'error');
  items = items.filter((item) => item.status !== 'error');
  notify();
  return failed.map((item) => enqueue({ label: item.label, type: item.type, run: item.run }));
}

export function getSnapshot() {
  return snapshot();
}

export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function clear() {
  items = [];
  notify();
}
