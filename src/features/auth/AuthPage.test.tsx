import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { setupServer } from 'msw/node';
import { Link, MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearAuthSession, getAuthSession, setAuthSession } from '@/api/authSession';
import i18n from '@/i18n';
import { createMockMeta, openapiHttp } from '@/mocks/http';
import { getHandlers } from '@/mocks/index';
import { AuthPage } from './AuthPage';

const server = setupServer();

beforeAll(() => {
  server.listen({ onUnhandledRequest: 'error' });
});

beforeEach(async () => {
  vi.useRealTimers();
  window.localStorage.clear();
  clearAuthSession();
  server.use(...getHandlers({ useMock: true }));
  await i18n.changeLanguage('vi');
});

afterEach(() => {
  vi.useRealTimers();
  clearAuthSession();
  server.resetHandlers();
});

afterAll(() => {
  server.close();
});

function LocationDisplay() {
  const location = useLocation();
  return (
    <div data-testid="current-location">
      {location.pathname}
      {location.search}
    </div>
  );
}

interface RenderAuthOptions {
  initialEntry?:
    | string
    | {
        pathname: string;
        search?: string;
        state?: unknown;
      };
}

function renderAuthRouter({ initialEntry = '/login' }: RenderAuthOptions = {}) {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <nav>
        <Link to="/login">Header Login Link</Link>
      </nav>
      <LocationDisplay />
      <Routes>
        <Route path="/" element={<h1>Home Destination</h1>} />
        <Route path="/booking/passengers" element={<h1>Booking Passengers Destination</h1>} />
        <Route path="/login" element={<AuthPage />} />
        <Route path="/register" element={<AuthPage initialTab="register" />} />
        <Route path="/forgot-password" element={<AuthPage initialView="forgot-password" />} />
        <Route path="/reset-password" element={<AuthPage initialView="reset-password" />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('SCR-08 AuthPage (FE-09)', () => {
  it('validates strong registration password on blur and submit when missing uppercase or special characters (AC #1)', async () => {
    const user = userEvent.setup();
    renderAuthRouter({ initialEntry: '/login' });

    await user.click(screen.getByRole('tab', { name: 'Đăng ký' }));

    const passwordInput = screen.getByLabelText('Mật khẩu mạnh*');

    // Missing uppercase -> error shown immediately on blur
    await user.type(passwordInput, 'sanve@2026!');
    await user.tab();

    expect(
      await screen.findByText('Mật khẩu phải chứa ít nhất 1 chữ cái in hoa (A-Z).'),
    ).toBeInTheDocument();

    // Missing special character -> error shown on submit
    await user.clear(passwordInput);
    await user.type(passwordInput, 'SanVe2026A');
    await user.click(screen.getByRole('button', { name: 'Đăng ký & Nhận mã OTP' }));

    expect(
      await screen.findByText('Mật khẩu phải chứa ít nhất 1 ký tự đặc biệt (ví dụ: @, #, !, %).'),
    ).toBeInTheDocument();

    // Mismatched confirmation password on blur
    await user.clear(passwordInput);
    await user.type(passwordInput, 'SanVe@2026!');
    const confirmInput = screen.getByLabelText('Xác nhận mật khẩu*');
    await user.type(confirmInput, 'SanVe@9999!');
    await user.tab();

    expect(await screen.findByText('Mật khẩu xác nhận không khớp.')).toBeInTheDocument();
  });

  it('redirects to previous page from location.state.from on successful login and updates auth session (AC #2)', async () => {
    const user = userEvent.setup();
    renderAuthRouter({
      initialEntry: {
        pathname: '/login',
        state: { from: { pathname: '/booking/passengers', search: '?flight=10214' } },
      },
    });

    await user.type(screen.getByLabelText('Email hoặc Số điện thoại*'), 'an.nguyen@email.com');
    await user.type(screen.getByLabelText('Mật khẩu*'), 'Password@123');
    await user.click(screen.getByRole('button', { name: 'Đăng nhập ngay' }));

    expect(
      await screen.findByRole('heading', { name: 'Booking Passengers Destination' }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('current-location')).toHaveTextContent(
      '/booking/passengers?flight=10214',
    );
    expect(getAuthSession().accessToken).toBeTruthy();
    expect(getAuthSession().user?.email).toBe('an.nguyen@email.com');
  });

  it('redirects to home page (/) when logging in directly without a safe previous route (AC #2)', async () => {
    const user = userEvent.setup();
    renderAuthRouter({ initialEntry: '/login?redirect=//evil.example/phish' });

    await user.type(screen.getByLabelText('Email hoặc Số điện thoại*'), '0909 888 684');
    await user.type(screen.getByLabelText('Mật khẩu*'), 'Password@123');
    await user.click(screen.getByRole('button', { name: 'Đăng nhập ngay' }));

    expect(await screen.findByRole('heading', { name: 'Home Destination' })).toBeInTheDocument();
    expect(screen.getByTestId('current-location')).toHaveTextContent('/');
  });

  it('displays 15-minute lockout warning banner when POST /auth/login returns HTTP 423 ACCOUNT_LOCKED', async () => {
    server.use(
      openapiHttp.post('/auth/login', ({ response }) =>
        response(423).json({
          success: false,
          error: {
            code: 'ACCOUNT_LOCKED',
            message: 'Tài khoản tạm khóa 15 phút do nhập sai mật khẩu 5 lần liên tiếp.',
          },
          meta: createMockMeta(),
        }),
      ),
    );

    const user = userEvent.setup();
    renderAuthRouter({ initialEntry: '/login' });

    await user.type(screen.getByLabelText('Email hoặc Số điện thoại*'), 'locked@email.com');
    await user.type(screen.getByLabelText('Mật khẩu*'), 'WrongPass@1');
    await user.click(screen.getByRole('button', { name: 'Đăng nhập ngay' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(
      'Tài khoản tạm khóa 15 phút do nhập sai mật khẩu 5 lần liên tiếp.',
    );
    expect(getAuthSession().accessToken).toBeNull();
    expect(screen.getByTestId('current-location')).toHaveTextContent('/login');
  });

  it('completes registration -> 6-box OTP input with 60s resend countdown -> OTP verification & redirect', async () => {
    let registerCalls = 0;
    let lastRegisterBody: Record<string, unknown> | null = null;
    let lastVerifyBody: Record<string, unknown> | null = null;

    server.use(
      openapiHttp.post('/auth/register', async ({ request, response }) => {
        registerCalls += 1;
        lastRegisterBody = (await request.json()) as Record<string, unknown>;
        return response(201).json({
          success: true,
          data: {
            identifier: String(lastRegisterBody.phone),
            maskedDestination: '0909***684',
            channel: 'SMS',
            otpExpiresInSeconds: 180,
            otpExpiresAt: new Date(Date.now() + 180_000).toISOString(),
            resendAvailableInSeconds: 60,
            maxAttemptsPerHour: 5,
            attemptsRemainingInHour: 4,
          },
          meta: createMockMeta(),
        });
      }),
      openapiHttp.post('/auth/verify-otp', async ({ request, response }) => {
        const body = await request.json();
        lastVerifyBody = body;
        if (body.otpCode !== '842910') {
          return response(400).json({
            success: false,
            error: {
              code: 'VALIDATION_FAILED',
              message: 'Mã OTP không đúng hoặc đã hết hạn.',
            },
            meta: createMockMeta(),
          });
        }
        return response(200).json({
          success: true,
          data: {
            accessToken: 'jwt_verified_member',
            refreshToken: 'rt_verified_member',
            tokenType: 'Bearer',
            expiresIn: 3600,
            user: {
              id: 1002,
              email: 'an.nguyen@email.com',
              phone: '0909888684',
              fullName: 'Nguyễn Văn An',
              role: 'MEMBER',
              status: 'ACTIVE',
              loyaltyPoints: 0,
            },
          },
          meta: createMockMeta(),
        });
      }),
    );

    const user = userEvent.setup();
    renderAuthRouter({ initialEntry: '/register?redirect=/booking/passengers' });

    await user.type(screen.getByLabelText('Họ và tên*'), 'Nguyễn Văn An');
    await user.type(screen.getByLabelText('Email*'), 'an.nguyen@email.com');
    await user.type(screen.getByLabelText('Số điện thoại*'), '0909 888 684');
    await user.type(screen.getByLabelText('Mật khẩu mạnh*'), 'SanVe@2026!');
    await user.type(screen.getByLabelText('Xác nhận mật khẩu*'), 'SanVe@2026!');

    // Enable fake timers right before submitting so we can deterministically test the 60s countdown
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const timedUser = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });

    await timedUser.click(screen.getByRole('button', { name: 'Đăng ký & Nhận mã OTP' }));

    expect(
      await screen.findByRole('heading', { name: 'Xác thực OTP 6 chữ số' }),
    ).toBeInTheDocument();
    expect(lastRegisterBody).toEqual({
      fullName: 'Nguyễn Văn An',
      email: 'an.nguyen@email.com',
      phone: '0909888684',
      password: 'SanVe@2026!',
    });
    expect(screen.getByText(/0909\*\*\*684/)).toBeInTheDocument();

    // Initially locked for 60s
    const resendCountdownButton = screen.getByRole('button', { name: /Gửi lại mã sau 60s/ });
    expect(resendCountdownButton).toBeDisabled();

    // Advance 60 seconds -> button unlocks
    act(() => {
      vi.advanceTimersByTime(60_000);
    });

    const resendActiveButton = await screen.findByRole('button', { name: 'Gửi lại mã OTP' });
    expect(resendActiveButton).toBeEnabled();

    // Click resend -> calls register endpoint again and restarts 60s lock
    await timedUser.click(resendActiveButton);
    await waitFor(() => {
      expect(registerCalls).toBe(2);
    });
    expect(screen.getByRole('button', { name: /Gửi lại mã sau 60s/ })).toBeDisabled();

    // Test 6 OTP boxes: wrong OTP shows error, then paste valid 842910 -> verifies and redirects
    const digit1 = screen.getByLabelText('Chữ số OTP thứ 1');
    fireEvent.paste(digit1, {
      clipboardData: { getData: () => '000000' },
    });
    await timedUser.click(screen.getByRole('button', { name: 'Xác nhận OTP' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Mã OTP không đúng hoặc đã hết hạn.',
    );

    fireEvent.paste(digit1, {
      clipboardData: { getData: () => '842910' },
    });
    await timedUser.click(screen.getByRole('button', { name: 'Xác nhận OTP' }));

    expect(
      await screen.findByRole('heading', { name: 'Booking Passengers Destination' }),
    ).toBeInTheDocument();
    expect(lastVerifyBody).toEqual({
      identifier: '0909888684',
      otpCode: '842910',
    });
    expect(getAuthSession().accessToken).toBe('jwt_verified_member');
  });

  it('supports Forgot Password and Reset Password flows including ?token= query prefill', async () => {
    let forgotEmailSent: string | null = null;
    let resetPayloadSent: { token: string; newPassword: string } | null = null;

    server.use(
      openapiHttp.post('/auth/forgot-password', async ({ request, response }) => {
        const body = await request.json();
        forgotEmailSent = body.email;
        return response(200).json({
          success: true,
          data: {
            maskedEmail: 'an.***@email.com',
            expiresInSeconds: 900,
            message: 'Đã gửi liên kết đặt lại mật khẩu (hiệu lực 15 phút).',
          },
          meta: createMockMeta(),
        });
      }),
      openapiHttp.post('/auth/reset-password', async ({ request, response }) => {
        resetPayloadSent = await request.json();
        return response(200).json({
          success: true,
          data: {
            message: 'Đặt lại mật khẩu thành công.',
          },
          meta: createMockMeta(),
        });
      }),
    );

    const user = userEvent.setup();
    renderAuthRouter({ initialEntry: '/login' });

    await user.click(screen.getByRole('button', { name: 'Quên mật khẩu?' }));
    expect(screen.getByRole('heading', { name: 'Khôi phục mật khẩu' })).toBeInTheDocument();

    await user.type(screen.getByLabelText('Email khôi phục*'), 'an.nguyen@email.com');
    await user.click(screen.getByRole('button', { name: 'Gửi liên kết đặt lại mật khẩu' }));

    expect(await screen.findByText(/an\.\*\*\*@email\.com/)).toBeInTheDocument();
    expect(forgotEmailSent).toBe('an.nguyen@email.com');

    await user.click(screen.getByRole('button', { name: 'Nhập mã khôi phục & Đặt lại mật khẩu' }));
    expect(screen.getByRole('heading', { name: 'Đặt lại mật khẩu mới' })).toBeInTheDocument();

    await user.type(screen.getByLabelText('Mã khôi phục (Token)*'), 'rst_token_15m');
    await user.type(screen.getByLabelText('Mật khẩu mới*'), 'NewSanVe@2026!');
    await user.type(screen.getByLabelText('Xác nhận mật khẩu mới*'), 'NewSanVe@2026!');
    await user.click(screen.getByRole('button', { name: 'Xác nhận đặt lại mật khẩu' }));

    // Transitions back to Login tab with success confirmation banner
    expect(
      await screen.findByText('Đặt lại mật khẩu thành công. Vui lòng đăng nhập bằng mật khẩu mới.'),
    ).toBeInTheDocument();
    expect(resetPayloadSent).toEqual({
      token: 'rst_token_15m',
      newPassword: 'NewSanVe@2026!',
    });
    expect(screen.getByRole('tab', { name: 'Đăng nhập' })).toHaveAttribute('aria-selected', 'true');
  });

  it('prefills reset token from /reset-password?token= query string and renders English UI when switched to en', async () => {
    await i18n.changeLanguage('en');
    renderAuthRouter({ initialEntry: '/reset-password?token=email_link_tok_42' });

    expect(screen.getByRole('heading', { name: 'Set New Password' })).toBeInTheDocument();
    expect(screen.getByLabelText('Reset token*')).toHaveValue('email_link_tok_42');
  });

  it('signs in with Google OAuth2 in mock mode and redirects', async () => {
    vi.stubEnv('VITE_USE_MOCK', 'true');
    const user = userEvent.setup();
    renderAuthRouter({ initialEntry: '/login?redirect=/booking/passengers' });

    await user.click(screen.getByRole('button', { name: /Google/ }));

    expect(
      await screen.findByRole('heading', { name: 'Booking Passengers Destination' }),
    ).toBeInTheDocument();
    expect(getAuthSession().accessToken).toBeTruthy();
    vi.unstubAllEnvs();
  });

  it('resets view to Login tab when navigating back via /login link and clears password when returning from OTP to Register', async () => {
    const user = userEvent.setup();
    renderAuthRouter({ initialEntry: '/forgot-password' });

    expect(screen.getByRole('heading', { name: 'Khôi phục mật khẩu' })).toBeInTheDocument();

    // Clicking Header /login link while AuthPage is already mounted resets view to Login tab
    await user.click(screen.getByRole('link', { name: 'Header Login Link' }));
    expect(screen.getByRole('tab', { name: 'Đăng nhập' })).toHaveAttribute('aria-selected', 'true');

    // Register -> OTP -> Back to Register keeps contact info but clears plaintext password
    await user.click(screen.getByRole('tab', { name: 'Đăng ký' }));
    await user.type(screen.getByLabelText('Họ và tên*'), 'Nguyễn Văn An');
    await user.type(screen.getByLabelText('Email*'), 'an.nguyen@email.com');
    await user.type(screen.getByLabelText('Số điện thoại*'), '0909888684');
    await user.type(screen.getByLabelText('Mật khẩu mạnh*'), 'SanVe@2026!');
    await user.type(screen.getByLabelText('Xác nhận mật khẩu*'), 'SanVe@2026!');
    await user.click(screen.getByRole('button', { name: 'Đăng ký & Nhận mã OTP' }));

    expect(
      await screen.findByRole('heading', { name: 'Xác thực OTP 6 chữ số' }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Quay lại chỉnh sửa thông tin đăng ký' }));
    expect(screen.getByLabelText('Họ và tên*')).toHaveValue('Nguyễn Văn An');
    expect(screen.getByLabelText('Email*')).toHaveValue('an.nguyen@email.com');
    expect(screen.getByLabelText('Mật khẩu mạnh*')).toHaveValue('');
    expect(screen.getByLabelText('Xác nhận mật khẩu*')).toHaveValue('');
  });

  it('redirects already-authenticated users away from /login and /register', async () => {
    setAuthSession({
      accessToken: 'existing_jwt_token',
      refreshToken: 'existing_rt',
      user: {
        id: 1,
        email: 'an.nguyen@email.com',
        fullName: 'Nguyễn Văn An',
        role: 'MEMBER',
        status: 'ACTIVE',
        loyaltyPoints: 2450,
      },
    });

    renderAuthRouter({ initialEntry: '/login?redirect=/booking/passengers' });

    expect(
      await screen.findByRole('heading', { name: 'Booking Passengers Destination' }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('current-location')).toHaveTextContent('/booking/passengers');
  });
});
