import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SchoolRegistrationPage } from './SchoolRegistrationPage';
import { submitSchoolRegistration, getEthiopianRegions, getCitiesForRegion } from '../../api';

vi.mock('../../api', () => ({
  submitSchoolRegistration: vi.fn(),
  getEthiopianRegions: vi.fn(),
  getCitiesForRegion: vi.fn(),
}));

function renderRegistrationPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/register/school']}>
        <SchoolRegistrationPage />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('SchoolRegistrationPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getEthiopianRegions).mockResolvedValue({
      data: {
        success: true,
        data: {
          'Addis Ababa': ['Bole', 'Yeka'],
          'Oromia': ['Adama', 'Bishoftu'],
        },
      },
    } as never);
    vi.mocked(getCitiesForRegion).mockResolvedValue({
      data: {
        success: true,
        data: ['Bole', 'Yeka'],
      },
    } as never);
  });

  it('renders required email field with delivery hint for credentials', () => {
    renderRegistrationPage();

    expect(screen.getByLabelText(/Email Address \(Required for Credentials\) \*/i)).toBeInTheDocument();
    expect(
      screen.getByText(/Your administrator login credentials and temporary password will be sent to this email upon review/i)
    ).toBeInTheDocument();
  });

  it('validates email requirement on submission', async () => {
    const { container } = renderRegistrationPage();

    const form = container.querySelector('form')!;
    fireEvent.submit(form);

    await waitFor(() => {
      expect(screen.getByText('Contact email is required')).toBeInTheDocument();
    });
  });

  it('validates invalid email format and displays error message', async () => {
    const { container } = renderRegistrationPage();

    const emailInput = screen.getByPlaceholderText('director@school.et');
    await userEvent.type(emailInput, 'invalid-email-format');

    const form = container.querySelector('form')!;
    fireEvent.submit(form);

    await waitFor(() => {
      expect(screen.getByText('Please enter a valid email address')).toBeInTheDocument();
    });
  });

  it('renders credential delivery messaging upon successful registration submission', async () => {
    vi.mocked(submitSchoolRegistration).mockResolvedValue({
      data: {
        success: true,
        data: {
          id: 42,
          schoolName: 'Abyssinia Excellence Academy',
          schoolPhone: '0911000001',
          contactName: 'Alemayehu Tadesse',
          contactPhone: '0911000002',
          contactEmail: 'director@abyssinia.edu.et',
          status: 'PENDING',
          createdAt: '2026-11-29T10:00:00',
        },
      },
    } as never);

    const { container } = renderRegistrationPage();

    // Fill valid form fields
    await userEvent.type(screen.getByPlaceholderText('e.g. Blue Nile Academy'), 'Abyssinia Excellence Academy');
    await userEvent.type(screen.getByLabelText(/School Phone Number \*/i), '0911000001');

    // Select region and wait for cities query to populate option
    const regionSelect = screen.getByRole('combobox', { name: /Region \*/i });
    fireEvent.change(regionSelect, { target: { value: 'Addis Ababa' } });

    const boleOption = await screen.findByRole('option', { name: 'Bole' });
    expect(boleOption).toBeInTheDocument();

    const citySelect = container.querySelector('#school-city-select') as HTMLSelectElement;
    fireEvent.change(citySelect, { target: { value: 'Bole' } });

    await userEvent.type(screen.getByPlaceholderText('e.g. Birtukan Tadesse'), 'Alemayehu Tadesse');
    await userEvent.type(screen.getByLabelText(/Contact Phone Number \*/i), '0911000002');
    await userEvent.type(screen.getByPlaceholderText('director@school.et'), 'director@abyssinia.edu.et');

    const form = container.querySelector('form')!;
    fireEvent.submit(form);

    await waitFor(() => {
      expect(screen.getByText('Registration Received')).toBeInTheDocument();
    });

    expect(screen.getByText('Welcome to SchoolPay!')).toBeInTheDocument();
    expect(screen.getByText(/Email Credentials Dispatched:/i)).toBeInTheDocument();
    expect(screen.getByText('director@abyssinia.edu.et')).toBeInTheDocument();
    expect(
      screen.getByText(/Please check your inbox \(and spam\/junk folder\) for the confirmation message/i)
    ).toBeInTheDocument();
  });
});
