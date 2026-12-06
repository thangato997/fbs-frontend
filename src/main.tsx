import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './i18n';
import './styles/index.css';

async function bootstrap(): Promise<void> {
  const useMock = ['true', '1'].includes(
    (import.meta.env.VITE_USE_MOCK ?? '').trim().toLowerCase(),
  );
  if (useMock) {
    const { enableMocking } = await import('./mocks/browser');
    await enableMocking();
  }

  const rootElement = document.getElementById('root');

  if (!rootElement) {
    throw new Error('Root element #root not found');
  }

  createRoot(rootElement).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

void bootstrap();
