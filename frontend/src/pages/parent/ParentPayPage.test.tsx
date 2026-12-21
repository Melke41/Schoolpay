import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { ParentPayPage } from './ParentPayPage';
import * as parentApi from '../../api/parent';
import * as paymentsParentApi from '../../api/payments-parent';
import * as configApi from '../../api/config';

vi.mock('../../api/parent', () => ({
  getParentDashboard: vi.fn(),
  getParentStudentFeeStatus: vi.fn(),
}));

vi.mock('../../api/payments-parent', () => ({
  getPaymentRails: vi.fn(),
  getPaymentQuote: vi.fn(),
  initiatePayment: vi.fn(),
  sandboxConfirm: vi.fn(),
  sandboxConfirmCbe: vi.fn(),
  sandboxConfirmChapa: vi.fn(),
  checkPaymentStatus: vi.fn(),
}));

vi.mock('../../api/config', () => ({
  DEFAULT_CLIENT_CONFIG: {
    telebirrEnabled: false,
    cbeEnabled: false,
    bankTransferEnabled: true,
    maintenanceBanner: '',
  },
  getClientConfig: vi.fn(),
}));

vi.mock('../../i18n/LanguageContext', () => ({
  useLanguage: () => ({
    language: 'en' as const,
    setLanguage: vi.fn(),
    t: (key: string) => {
      const map: Record<string, string> = {
        payFees: 'Pay School Fees',
        selectChild: 'Select Student',
        selectFee: 'Select Fee',
        selectPaymentMethod: 'Select Payment Method',
        remainingBalance: 'Remaining Balance',
        payWith: 'Pay with',
        processingPayment: 'Processing...',
        paymentRequiresInternet: 'Internet connection required',
        lateFee: 'Late Fee',
        earlyDiscount: 'Early Discount',
        noPendingFees: 'No pending fees',
      };
      return map[key] || key;
    },
  }),
}));

vi.mock('../../utils/toast', () => ({
  showError: vi.fn(),
  showSuccess: vi.fn(),
  getErrorMessage: (err: unknown) =>
    err instanceof Error ? err.message : 'Something went wrong',
}));

function renderParentPayPage() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/parent/pay']}>
        <ParentPayPage />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('ParentPayPage', () => {
  const originalLocation = window.location;

  beforeEach(() => {
    vi.mocked(parentApi.getParentDashboard).mockResolvedValue({
      success: true,
      message: 'ok',
      data: {
        parentName: 'Abebe Kebede',
        students: [
          {
            studentId: 10,
            fullName: 'Dawit Abebe',
            grade: 'Grade 6',
            schoolName: 'Sunrise Academy',
            currentMonthStatus: 'UNPAID',
            totalDue: 2000,
          },
        ],
      },
    } as never);

    vi.mocked(parentApi.getParentStudentFeeStatus).mockResolvedValue({
      success: true,
      message: 'ok',
      data: {
        studentId: 10,
        studentName: 'Dawit Abebe',
        grade: 'Grade 6',
        schoolName: 'Sunrise Academy',
        currentMonth: 11,
        currentYear: 2026,
        allowPartialPayments: false,
        minPartialAmount: 100,
        currentMonthFees: [
          {
            feeTypeId: 5,
            feeTypeName: 'Monthly Tuition',
            amount: 2000,
            amountDue: 2000,
            amountPaid: 0,
            balance: 2000,
            status: 'UNPAID',
          },
        ],
      },
    } as never);

    vi.mocked(configApi.getClientConfig).mockResolvedValue({
      success: true,
      message: 'ok',
      timestamp: '2026-11-28T00:00:00Z',
      data: {
        telebirrEnabled: false,
        cbeEnabled: false,
        bankTransferEnabled: true,
        maintenanceBanner: '',
      },
    });

    vi.mocked(paymentsParentApi.getPaymentRails).mockResolvedValue({
      success: true,
      message: 'ok',
      timestamp: '2026-11-28T00:00:00Z',
      data: {
        chapaEnabled: true,
        telebirrEnabled: false,
        cbeEnabled: false,
        chapaSandboxMode: false,
        chapaDefaultFeePercent: 2.5,
        chapaDefaultFeeFlat: 0,
      },
    });

    vi.mocked(paymentsParentApi.getPaymentQuote).mockResolvedValue({
      success: true,
      message: 'ok',
      timestamp: '2026-11-28T00:00:00Z',
      data: {
        principalAmount: 2000,
        earlyDiscountAmount: 0,
        platformFeeAmount: 50,
        grossAmount: 2050,
        feeMode: 'ADDED_TO_PARENT',
        feePercent: 2.5,
        feeFlat: 0,
        currency: 'ETB',
        paymentMethod: 'CHAPA',
      },
    });
  });

  afterEach(() => {
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: originalLocation,
    });
  });

  it('pre-selects Chapa Checkout and keeps Telebirr and CBE Birr disabled', async () => {
    renderParentPayPage();

    const chapaButton = await screen.findByRole('button', { name: /Chapa Checkout/i });
    const telebirrButton = screen.getByRole('button', { name: /Telebirr Direct/i });
    const cbeButton = screen.getByRole('button', { name: /CBE Birr Direct/i });

    expect(chapaButton).not.toBeDisabled();
    expect(chapaButton).toHaveTextContent('Selected ✓');
    expect(telebirrButton).toBeDisabled();
    expect(telebirrButton).toHaveAttribute('aria-disabled', 'true');
    expect(cbeButton).toBeDisabled();
    expect(cbeButton).toHaveAttribute('aria-disabled', 'true');
  });

  it('displays transparent Tuition + Convenience Fee + Total Payable breakdown', async () => {
    renderParentPayPage();

    expect(await screen.findByText('Tuition Amount:')).toBeInTheDocument();
    expect(await screen.findByText(/Convenience Fee \(2\.5%\):/i)).toBeInTheDocument();
    expect(screen.getByText('+ETB 50.00')).toBeInTheDocument();
    expect(screen.getByText('Total Payable:')).toBeInTheDocument();
    expect(screen.getAllByText('ETB 2,050.00').length).toBeGreaterThanOrEqual(1);
    expect(
      screen.getByRole('button', { name: /Pay with Chapa \(ETB 2,050\.00\)/i })
    ).toBeInTheDocument();
  });

  it('redirects window.location.href to Chapa checkoutUrl in live mode', async () => {
    const user = userEvent.setup();

    let assignedHref = '';
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: {
        ...originalLocation,
        get href() {
          return assignedHref;
        },
        set href(val: string) {
          assignedHref = val;
        },
      },
    });

    vi.mocked(paymentsParentApi.initiatePayment).mockResolvedValue({
      success: true,
      message: 'ok',
      timestamp: '2026-11-28T00:00:00Z',
      data: {
        checkoutUrl: 'https://checkout.chapa.co/checkout/payment/test-123',
        txRef: 'SP-CHAPA-LIVE-1',
        amount: 2000,
        platformFeeAmount: 50,
        grossAmount: 2050,
        currency: 'ETB',
        studentName: 'Dawit Abebe',
        feeTypeName: 'Monthly Tuition',
        status: 'PENDING',
        paymentMethod: 'CHAPA',
        sandboxMode: false,
        paymentId: 1,
      },
    });

    renderParentPayPage();

    const payBtn = await screen.findByRole('button', {
      name: /Pay with Chapa \(ETB 2,050\.00\)/i,
    });
    await user.click(payBtn);

    await waitFor(() => {
      expect(paymentsParentApi.initiatePayment).toHaveBeenCalledWith(
        expect.objectContaining({
          studentId: 10,
          expectedPrincipalAmount: 2000,
          expectedGrossAmount: 2050,
          feeTypeId: 5,
          month: 11,
          year: 2026,
          paymentMethod: 'CHAPA',
        }),
        expect.anything()
      );
      expect(assignedHref).toBe('https://checkout.chapa.co/checkout/payment/test-123');
    });
  });

  it('opens sandbox confirmation modal when initiate returns sandboxMode=true', async () => {
    const user = userEvent.setup();

    vi.mocked(paymentsParentApi.initiatePayment).mockResolvedValue({
      success: true,
      message: 'ok',
      timestamp: '2026-11-28T00:00:00Z',
      data: {
        checkoutUrl: 'http://localhost:5173/parent/payment/sandbox?txRef=SP-SBX-1&amount=2050.00&method=CHAPA',
        txRef: 'SP-SBX-1',
        amount: 2000,
        platformFeeAmount: 50,
        grossAmount: 2050,
        currency: 'ETB',
        studentName: 'Dawit Abebe',
        feeTypeName: 'Monthly Tuition',
        status: 'PENDING',
        paymentMethod: 'CHAPA',
        sandboxMode: true,
        paymentId: 2,
      },
    });

    renderParentPayPage();

    const payBtn = await screen.findByRole('button', {
      name: /Pay with Chapa \(ETB 2,050\.00\)/i,
    });
    await user.click(payBtn);

    expect(await screen.findByText(/SP-SBX-1/)).toBeInTheDocument();
  });
  it('keeps payment disabled while a quote is unavailable', async () => {
    vi.mocked(paymentsParentApi.getPaymentQuote).mockImplementation(() => new Promise(() => {}));
    renderParentPayPage();
    expect(await screen.findByRole('button', { name: 'Awaiting confirmed total' })).toBeDisabled();
    expect(screen.queryByText('Total Payable:')).not.toBeInTheDocument();
  });

  it('rejects inconsistent totals and lets the parent request a fresh quote', async () => {
    vi.mocked(paymentsParentApi.getPaymentQuote).mockResolvedValueOnce({
      success: true,
      data: { paymentMethod: 'CHAPA', feeMode: 'ADDED_TO_PARENT', principalAmount: 2000, platformFeeAmount: 50,
        grossAmount: 2010, currency: 'ETB' },
    } as never);
    renderParentPayPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Check total again' }));
    expect(await screen.findByRole('button', { name: /Pay with Chapa .*2,050/ })).toBeEnabled();
  });
  it('does not add a school-paid fee to the family total', async () => {
    vi.mocked(paymentsParentApi.getPaymentQuote).mockResolvedValueOnce({
      success: true,
      data: { paymentMethod: 'CHAPA', feeMode: 'DEDUCTED_FROM_SCHOOL',
        principalAmount: 2000, platformFeeAmount: 50, grossAmount: 2000, currency: 'ETB' },
    } as never);
    renderParentPayPage();
    expect(await screen.findByRole('button', { name: /Pay with Chapa .*2,000/ })).toBeEnabled();
    expect(screen.queryByText('+ETB 50.00')).not.toBeInTheDocument();
  });

  it('does not label a failed balance request as fully paid', async () => {
    vi.mocked(parentApi.getParentStudentFeeStatus).mockRejectedValueOnce(new Error('Offline'));
    renderParentPayPage();
    expect(await screen.findByRole('alert')).toHaveTextContent('Payment details are unavailable');
    expect(screen.queryByText('allPaid')).not.toBeInTheDocument();
  });
});
