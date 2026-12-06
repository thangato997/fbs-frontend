import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import i18n, { getInitialLanguage, LANGUAGE_STORAGE_KEY } from './i18n';
import { useAppStore } from './stores/useAppStore';

describe('App', () => {
  beforeEach(async () => {
    window.localStorage.clear();
    useAppStore.setState({ isInitialized: true });
    await i18n.changeLanguage('vi');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders in Vietnamese by default, syncs html lang, and toggles to English with localStorage persistence', async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(document.documentElement.lang).toBe('vi');
    expect(
      screen.getByRole('heading', { name: 'Sẵn sàng cho chuyến bay tiếp theo' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Chuyển sang tiếng Anh' })).toHaveTextContent('VI');

    await user.click(screen.getByRole('button', { name: 'Chuyển sang tiếng Anh' }));

    expect(screen.getByRole('heading', { name: 'Ready for your next flight' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Switch to Vietnamese' })).toHaveTextContent('EN');
    expect(window.localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('en');
    expect(document.documentElement.lang).toBe('en');
  });

  it('hides the status pill when app is not initialized', () => {
    useAppStore.setState({ isInitialized: false });
    render(<App />);

    expect(screen.queryByText('Hệ thống đã sẵn sàng')).not.toBeInTheDocument();
  });

  it('resolves initial language from localStorage with safe fallback', () => {
    expect(getInitialLanguage()).toBe('vi');

    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, 'en');
    expect(getInitialLanguage()).toBe('en');

    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, 'fr');
    expect(getInitialLanguage()).toBe('vi');

    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    expect(getInitialLanguage()).toBe('vi');
  });
});
