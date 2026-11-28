import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { LoginPage } from './LoginPage';
import * as authApi from '../../api/auth';

const mockNavigate = vi.fn();
const mockStoreLogin = vi.fn();

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock('../../api/auth', () => ({
  loginAdmin: vi.fn(),
  loginParent: vi.fn(),
  registerParent: vi.fn(),
}));

vi.mock('../../store/authStore', () => ({
  useAuthStore: (selector: (state: { login: typeof mockStoreLogin }) => unknown) =>
    selector({ login: mockStoreLogin }),
}));

vi.mock('../../i18n/LanguageContext', () => ({
  useLanguage: () => ({
    language: 'en' as const,
    setLanguage: vi.fn(),
    t: (key: string) => key,
  }),
}));

vi.mock('../../components/parent/LanguageToggle', () => ({
  LanguageToggle: () => <div data-testid="language-toggle" />,
}));

function renderLoginPage(initialEntry = '/login') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <LoginPage />
    </MemoryRouter>
  );
}

describe('LoginPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      writable: true,
      value: 1280,
    });
  });

  it('resolves ?tab=parent to the Parent login form', () => {
    renderLoginPage('/login?tab=parent');

    expect(screen.getByText(/4-Digit PIN/i)).toBeInTheDocument();
    expect(screen.queryByPlaceholderText(/Enter your password/i)).not.toBeInTheDocument();
  });

  it('validates admin login required fields and Ethiopian phone format before calling API', async () => {
    const user = userEvent.setup();
    renderLoginPage('/login?tab=admin');

    const submitBtn = screen.getByRole('button', { name: /Sign In/i });
    await user.click(submitBtn);

    expect(screen.getByText('Phone number and password are required')).toBeInTheDocument();
    expect(authApi.loginAdmin).not.toHaveBeenCalled();

    const phoneInput = screen.getByPlaceholderText('0911 234 567');
    const passwordInput = screen.getByPlaceholderText('••••••••');
    await user.type(phoneInput, '12345');
    await user.type(passwordInput, 'secret123');
    await user.click(submitBtn);

    expect(authApi.loginAdmin).not.toHaveBeenCalled();
    expect(screen.getByText(/Ethiopian phone/i)).toBeInTheDocument();
  });

  it('submits valid admin credentials and navigates to school admin dashboard', async () => {
    const user = userEvent.setup();
    vi.mocked(authApi.loginAdmin).mockResolvedValue({
      success: true,
      message: 'ok',
      data: {
        token: 'jwt-token',
        role: 'SCHOOL_ADMIN',
        name: 'Admin User',
        phone: '0911223344',
        schoolId: 1,
      },
    } as never);

    renderLoginPage('/login?tab=admin');

    await user.type(screen.getByPlaceholderText('0911 234 567'), '0911223344');
    await user.type(screen.getByPlaceholderText('••••••••'), 'password123');
    await user.click(screen.getByRole('button', { name: /Sign In/i }));

    await waitFor(() => {
      expect(authApi.loginAdmin).toHaveBeenCalledWith('0911223344', 'password123');
      expect(mockStoreLogin).toHaveBeenCalled();
      expect(mockNavigate).toHaveBeenCalledWith('/admin/dashboard');
    });
  });

  it('validates parent login phone and 4-digit PIN before calling API', async () => {
    const user = userEvent.setup();
    renderLoginPage('/login?tab=parent');

    const submitBtn = screen.getByRole('button', { name: /Sign In/i });
    await user.click(submitBtn);

    expect(screen.getByText('Phone number is required')).toBeInTheDocument();
    expect(authApi.loginParent).not.toHaveBeenCalled();

    await user.type(screen.getByPlaceholderText('0911 234 567'), '0911223344');
    await user.click(submitBtn);

    expect(screen.getByText('PIN must be exactly 4 digits')).toBeInTheDocument();
    expect(authApi.loginParent).not.toHaveBeenCalled();
  });
});
