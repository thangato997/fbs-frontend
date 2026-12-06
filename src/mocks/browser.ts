import { setupWorker } from 'msw/browser';
import { getHandlers, isMockEnabled } from './index';

export function createMockWorker() {
  const activeHandlers = getHandlers({ useMock: true });
  return setupWorker(...activeHandlers);
}

export async function enableMocking(): Promise<void> {
  if (!isMockEnabled()) {
    return;
  }

  const activeHandlers = getHandlers({ useMock: true });
  if (activeHandlers.length === 0) {
    return;
  }

  const worker = setupWorker(...activeHandlers);
  await worker.start({
    onUnhandledRequest: 'bypass',
  });
}
