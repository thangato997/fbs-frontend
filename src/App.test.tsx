import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import App from './App';
import i18n, { LANGUAGE_STORAGE_KEY } from './i18n';

describe('App', () => {
  beforeEach(async () => {
    window.localStorage.clear();
    await i18n.changeLanguage('vi');
  });

  it('renders in Vietnamese by default and toggles to English with localStorage persistence', async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(
      screen.getByRole('heading', { name: 'Sẵn sàng cho chuyến bay tiếp theo' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Chuyển sang tiếng Anh' })).toHaveTextContent('VI');

    await user.click(screen.getByRole('button', { name: 'Chuyển sang tiếng Anh' }));

    expect(screen.getByRole('heading', { name: 'Ready for your next flight' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Switch to Vietnamese' })).toHaveTextContent('EN');
    expect(window.localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('en');
  });
});
