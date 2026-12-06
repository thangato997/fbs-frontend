import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it } from 'vitest';
import { clearAuthSession, setAuthSession } from '@/api/authSession';
import { BookingStepper, MainLayout } from '@/components/layout';
import i18n, { LANGUAGE_STORAGE_KEY } from '@/i18n';

function renderWithRouter(initialEntry = '/', stepperStep?: 1 | 2 | 3 | 4 | null) {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route element={<MainLayout stepperStep={stepperStep} />}>
          <Route path="/" element={<h1>Home Content</h1>} />
          <Route path="/lookup" element={<h1>Lookup Content</h1>} />
          <Route path="/login" element={<h1>Login Content</h1>} />
          <Route path="/account" element={<h1>Account Content</h1>} />
          <Route path="/flights" element={<h1>Flights Content</h1>} />
          <Route path="/booking/passengers" element={<h1>Passengers Content</h1>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

describe('MainLayout', () => {
  beforeEach(async () => {
    window.localStorage.clear();
    clearAuthSession();
    await i18n.changeLanguage('vi');
  });

  it('renders Header with logo, /lookup link, login link, language toggle, and Footer', () => {
    renderWithRouter('/');

    const header = screen.getByRole('banner');
    expect(within(header).getByRole('link', { name: /SanVé/i })).toHaveAttribute('href', '/');
    expect(within(header).getByRole('link', { name: 'Tra cứu đặt chỗ' })).toHaveAttribute(
      'href',
      '/lookup',
    );
    expect(within(header).getByRole('link', { name: 'Đăng nhập' })).toHaveAttribute(
      'href',
      '/login',
    );

    const footer = screen.getByRole('contentinfo');
    expect(within(footer).getByText(/1900 1234/)).toBeInTheDocument();
    expect(within(footer).getByText(/Bảo lưu mọi quyền/)).toBeInTheDocument();
  });

  it('shows member name and /account link when user is authenticated', () => {
    setAuthSession({
      accessToken: 'token-123',
      user: {
        id: 1,
        email: 'an.nguyen@example.com',
        fullName: 'Nguyễn Văn An',
        role: 'MEMBER',
        status: 'ACTIVE',
        loyaltyPoints: 0,
      },
    });

    renderWithRouter('/');

    const header = screen.getByRole('banner');
    expect(within(header).getByRole('link', { name: 'Nguyễn Văn An' })).toHaveAttribute(
      'href',
      '/account',
    );
  });

  it('toggles language VI <-> EN from header and persists to localStorage', async () => {
    const user = userEvent.setup();
    renderWithRouter('/');

    const toggleButton = screen.getByRole('button', { name: 'Chuyển sang tiếng Anh' });
    await user.click(toggleButton);

    expect(window.localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('en');
    expect(document.documentElement.lang).toBe('en');
    const header = screen.getByRole('banner');
    expect(within(header).getByRole('link', { name: 'Manage Booking' })).toHaveAttribute(
      'href',
      '/lookup',
    );
    expect(within(header).getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login');
  });

  it('opens and closes the mobile hamburger drawer and closes on Escape', async () => {
    const user = userEvent.setup();
    renderWithRouter('/');

    expect(screen.queryByRole('dialog', { name: 'Menu điều hướng' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Mở menu điều hướng' }));

    const drawer = screen.getByRole('dialog', { name: 'Menu điều hướng' });
    expect(drawer).toBeInTheDocument();
    expect(within(drawer).getByRole('link', { name: 'Tra cứu đặt chỗ' })).toHaveAttribute(
      'href',
      '/lookup',
    );

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Menu điều hướng' })).not.toBeInTheDocument();
  });

  it('renders BookingStepper automatically on booking routes with 4 steps and active aria-current', () => {
    renderWithRouter('/booking/passengers');

    const stepper = screen.getByRole('region', { name: 'Tiến trình đặt vé' });
    const [step1, step2] = within(stepper).getAllByRole('listitem');
    expect(step1).toBeDefined();
    expect(step2).toBeDefined();

    // Step 1 is completed and links back to /flights
    expect(within(step1!).getByRole('link', { name: /Chọn chuyến bay/ })).toHaveAttribute(
      'href',
      '/flights',
    );

    // Step 2 is current
    expect(step2).toHaveAttribute('aria-current', 'step');
    expect(within(stepper).getByText('Bước 2/4')).toBeInTheDocument();
  });

  it('does not render BookingStepper on Home route by default', () => {
    renderWithRouter('/');
    expect(screen.queryByRole('region', { name: 'Tiến trình đặt vé' })).not.toBeInTheDocument();
  });
});

describe('BookingStepper', () => {
  it('renders all 4 steps in English when language is en', async () => {
    await i18n.changeLanguage('en');

    render(
      <MemoryRouter>
        <BookingStepper currentStep={3} />
      </MemoryRouter>,
    );

    const stepper = screen.getByRole('region', { name: 'Booking progress' });
    expect(within(stepper).getByText('Step 3 of 4')).toBeInTheDocument();
    expect(within(stepper).getAllByText('Seats & Add-ons').length).toBeGreaterThanOrEqual(1);
  });
});
