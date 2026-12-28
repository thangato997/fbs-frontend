import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clearAuthSession, setAuthSession } from '@/api/authSession';
import { BookingStepper, MainLayout } from '@/components/layout';
import i18n, { LANGUAGE_STORAGE_KEY } from '@/i18n';

function renderWithRouter(
  initialEntry = '/',
  stepperStep?: 1 | 2 | 3 | 4 | null,
  fullBleed?: boolean,
) {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route element={<MainLayout stepperStep={stepperStep} fullBleed={fullBleed} />}>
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
    document.body.style.overflow = '';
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
    expect(within(footer).getByRole('link', { name: /1900 1234/ })).toHaveAttribute(
      'href',
      'tel:19001234',
    );
    expect(within(footer).getByRole('link', { name: /support@sanve\.vn/ })).toHaveAttribute(
      'href',
      'mailto:support@sanve.vn',
    );
    expect(within(footer).getByText(/Bảo lưu mọi quyền/)).toBeInTheDocument();
  });

  it('shows the authenticated account menu trigger with the member name', () => {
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
    expect(within(header).getByRole('button', { name: 'Nguyễn Văn An' })).toBeInTheDocument();
    expect(within(header).queryByRole('link', { name: 'Đăng nhập' })).not.toBeInTheDocument();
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

  it('opens mobile disclosure nav with scroll-lock and restores focus on Escape', async () => {
    const user = userEvent.setup();
    renderWithRouter('/');

    expect(screen.queryByRole('navigation', { name: 'Menu điều hướng' })).not.toBeInTheDocument();
    expect(document.body.style.overflow).toBe('');

    const menuButton = screen.getByRole('button', { name: 'Mở menu điều hướng' });
    await user.click(menuButton);

    const mobileNav = screen.getByRole('navigation', { name: 'Menu điều hướng' });
    expect(mobileNav).toBeInTheDocument();
    expect(document.body.style.overflow).toBe('hidden');
    expect(within(mobileNav).getByRole('link', { name: 'Tra cứu đặt chỗ' })).toHaveAttribute(
      'href',
      '/lookup',
    );

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('navigation', { name: 'Menu điều hướng' })).not.toBeInTheDocument();
    expect(document.body.style.overflow).toBe('');
    expect(menuButton).toHaveFocus();
  });

  it('closes mobile menu on backdrop click and switches language from inside mobile drawer', async () => {
    const user = userEvent.setup();
    renderWithRouter('/');

    await user.click(screen.getByRole('button', { name: 'Mở menu điều hướng' }));
    const closeButtons = screen.getAllByRole('button', { name: 'Đóng menu điều hướng' });
    expect(closeButtons).toHaveLength(2);
    await user.click(closeButtons[1]!);
    expect(screen.queryByRole('navigation', { name: 'Menu điều hướng' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Mở menu điều hướng' }));
    const mobileNav = screen.getByRole('navigation', { name: 'Menu điều hướng' });
    await user.click(within(mobileNav).getByRole('button', { name: 'English' }));

    expect(window.localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('en');
    expect(screen.queryByRole('navigation', { name: 'Navigation menu' })).not.toBeInTheDocument();
  });

  it('renders BookingStepper automatically on booking routes with 4 steps and active aria-current', () => {
    renderWithRouter('/booking/passengers');

    const stepper = screen.getByRole('region', { name: 'Tiến trình đặt vé' });
    const items = within(stepper).getAllByRole('listitem');
    expect(items).toHaveLength(4);

    const [step1, step2] = items;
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

  it('allows overriding stepper visibility with stepperStep={null}', () => {
    renderWithRouter('/booking/passengers', null);
    expect(screen.queryByRole('region', { name: 'Tiến trình đặt vé' })).not.toBeInTheDocument();
  });

  it('does not render BookingStepper on Home route by default', () => {
    renderWithRouter('/');
    expect(screen.queryByRole('region', { name: 'Tiến trình đặt vé' })).not.toBeInTheDocument();
  });

  it('removes default container padding and max-width when fullBleed is true', () => {
    const { unmount } = renderWithRouter('/');
    expect(screen.getByRole('main')).toHaveClass('max-w-sanve');
    unmount();

    renderWithRouter('/', undefined, true);
    const main = screen.getByRole('main');
    expect(main).not.toHaveClass('max-w-sanve');
    expect(main).not.toHaveClass('md:py-section');
  });
});

describe('BookingStepper', () => {
  it('renders all 4 steps in English when language is en and supports custom stepHrefs & onStepClick', async () => {
    const user = userEvent.setup();
    const onStepClick = vi.fn();
    await i18n.changeLanguage('en');

    render(
      <MemoryRouter>
        <BookingStepper
          currentStep={3}
          stepHrefs={{ 1: '/flights?from=SGN&to=HAN' }}
          onStepClick={onStepClick}
        />
      </MemoryRouter>,
    );

    const stepper = screen.getByRole('region', { name: 'Booking progress' });
    expect(within(stepper).getByText('Step 3 of 4')).toBeInTheDocument();
    const stepList = within(stepper).getByRole('list');
    expect(within(stepList).getByText('Seats & Add-ons')).toBeInTheDocument();

    const step1Link = within(stepper).getByRole('link', { name: /Select Flight/ });
    expect(step1Link).toHaveAttribute('href', '/flights?from=SGN&to=HAN');
    await user.click(step1Link);
    expect(onStepClick).toHaveBeenCalledWith(1);
  });
});
