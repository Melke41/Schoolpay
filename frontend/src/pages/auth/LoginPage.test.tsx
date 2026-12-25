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

    expect(screen.getByText('pin')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'login' })).toBeInTheDocument();
    expect(screen.queryByPlaceholderText('••••••••')).not.toBeInTheDocument();
  });

  it('validates admin login required fields and Ethiopian phone format before calling API', async () => {
    const user = userEvent.setup();
    renderLoginPage('/login?tab=admin');

    const submitBtn = screen.getByRole('button', { name: /Sign In/i });
    const form = submitBtn.closest('form')!;
    form.noValidate = true;
    await user.click(submitBtn);

    expect(screen.getByText('Phone number and password are required')).toBeInTheDocument();
    expect(authApi.loginAdmin).not.toHaveBeenCalled();

    const phoneInput = screen.getByPlaceholderText('09XXXXXXXX or 07XXXXXXXX');
    const passwordInput = screen.getByPlaceholderText('••••••••');
    await user.type(phoneInput, '12345');
    await user.type(passwordInput, 'secret123');
    await user.click(submitBtn);

    expect(authApi.loginAdmin).not.toHaveBeenCalled();
    expect(screen.getByText(/Invalid phone\. Use format:/i)).toBeInTheDocument();
  });

  it('waits for setup confirmation and backup code acknowledgement before opening the dashboard', async () => {
    const user=userEvent.setup();
    vi.mocked(authApi.loginAdmin)
      .mockResolvedValueOnce({success:true,data:{mfaStep:'SETUP',setupKey:'TEST-SETUP-KEY'}} as never)
      .mockResolvedValueOnce({success:true,data:{token:'session',role:'SCHOOL_ADMIN',recoveryCodes:['CODE-ONE']}} as never);
    renderLoginPage('/login?tab=admin');
    await user.type(screen.getByPlaceholderText('09XXXXXXXX or 07XXXXXXXX'),'0911223344');
    await user.type(screen.getByPlaceholderText('••••••••'),'password123');
    await user.click(screen.getByRole('button',{name:/Sign In/i}));
    expect(await screen.findByText('TEST-SETUP-KEY')).toBeInTheDocument();
    expect(mockStoreLogin).not.toHaveBeenCalled();
    await user.type(screen.getByLabelText('Authenticator code'),'123456');
    await user.click(screen.getByRole('button',{name:/Sign In/i}));
    expect(authApi.loginAdmin).toHaveBeenLastCalledWith('0911223344','password123','123456',undefined);
    expect(await screen.findByText('CODE-ONE')).toBeInTheDocument();
    expect(mockNavigate).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button',{name:'I saved my codes'}));
    expect(mockNavigate).toHaveBeenCalledWith('/admin/dashboard');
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

    await user.type(screen.getByPlaceholderText('09XXXXXXXX or 07XXXXXXXX'), '0911223344');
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

    const submitBtn = screen.getByRole('button', { name: 'login' });
    const form = submitBtn.closest('form')!;
    form.noValidate = true;
    await user.click(submitBtn);

    expect(screen.getByText('Phone number is required')).toBeInTheDocument();
    expect(authApi.loginParent).not.toHaveBeenCalled();

    await user.type(screen.getByPlaceholderText('09XXXXXXXX or 07XXXXXXXX'), '0911223344');
    await user.click(submitBtn);

    expect(screen.getByText('PIN must be exactly 4 digits')).toBeInTheDocument();
    expect(authApi.loginParent).not.toHaveBeenCalled();
  });
});
