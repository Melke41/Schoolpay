import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ParentPaymentResultPage } from './ParentPaymentResultPage';
import { LanguageProvider } from '../../i18n/LanguageContext';
import { checkPaymentStatus } from '../../api/payments-parent';

vi.mock('../../api/payments-parent', () => ({
  checkPaymentStatus: vi.fn(),
}));

vi.mock('../../api/parent', () => ({
  downloadParentReceipt: vi.fn(),
}));

function renderResultPage(initialEntry: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <LanguageProvider>
        <MemoryRouter initialEntries={[initialEntry]}>
          <Routes>
            <Route path="/parent/payment/result" element={<ParentPaymentResultPage />} />
            <Route path="/parent/home" element={<div>Parent Home</div>} />
            <Route path="/parent/pay" element={<div>Parent Pay</div>} />
          </Routes>
        </MemoryRouter>
      </LanguageProvider>
    </QueryClientProvider>,
  );
}

describe('ParentPaymentResultPage', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  it('renders pending verification state when payment status is PENDING', async () => {
    vi.mocked(checkPaymentStatus).mockResolvedValue({
      success: true,
      message: 'OK',
      data: {
        id: 10,
        txRef: 'CHAPA-PEND-1',
        status: 'PENDING',
        amount: 2000,
        platformFeeAmount: 50,
        grossAmount: 2050,
        feeModeSnapshot: 'ADDED_TO_PARENT',
        paymentMethod: 'CHAPA',
        studentName: 'Dawit Abebe',
        schoolName: 'Abyssinia Academy',
        feeTypeName: 'Monthly Tuition',
        month: 11,
        year: 2026,
      },
    } as never);

    renderResultPage('/parent/payment/result?txRef=CHAPA-PEND-1');

    await waitFor(() => {
      expect(screen.getByText('Verifying Your Payment...')).toBeInTheDocument();
    });
    expect(screen.getByText(/Ref: CHAPA-PEND-1/i)).toBeInTheDocument();
  });

  it('renders confirmed receipt details when payment status is PAID', async () => {
    vi.mocked(checkPaymentStatus).mockResolvedValue({
      success: true,
      message: 'OK',
      data: {
        id: 11,
        txRef: 'CHAPA-PAID-1',
        status: 'PAID',
        amount: 2000,
        platformFeeAmount: 50,
        grossAmount: 2050,
        feeModeSnapshot: 'ADDED_TO_PARENT',
        paymentMethod: 'CHAPA',
        studentName: 'Dawit Abebe',
        schoolName: 'Abyssinia Academy',
        feeTypeName: 'Monthly Tuition',
        month: 11,
        year: 2026,
        paidAt: '2026-11-28T12:00:00Z',
      },
    } as never);

    renderResultPage('/parent/payment/result?txRef=CHAPA-PAID-1');

    await waitFor(() => {
      expect(screen.getByText('Payment Successful!')).toBeInTheDocument();
    });
    expect(screen.getByText('Dawit Abebe')).toBeInTheDocument();
    expect(screen.getByText('ETB 2,000.00')).toBeInTheDocument();
    expect(screen.getByText('+ETB 50.00')).toBeInTheDocument();
    expect(screen.getByText('ETB 2,050.00')).toBeInTheDocument();
    expect(screen.getByText('Digital receipt')).toBeInTheDocument();
    expect(screen.getByText(/View, download or share your receipt/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /View Receipt/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Download/i })).toBeEnabled();
  });

  it('renders failed state when payment status is FAILED', async () => {
    vi.mocked(checkPaymentStatus).mockResolvedValue({
      success: true,
      message: 'OK',
      data: {
        id: 12,
        txRef: 'CHAPA-FAIL-1',
        status: 'FAILED',
        amount: 2000,
        paymentMethod: 'CHAPA',
        studentName: 'Dawit Abebe',
        schoolName: 'Abyssinia Academy',
        feeTypeName: 'Monthly Tuition',
        month: 11,
        year: 2026,
      },
    } as never);

    renderResultPage('/parent/payment/result?txRef=CHAPA-FAIL-1');

    await waitFor(() => {
      expect(screen.getByText('Payment Failed')).toBeInTheDocument();
    });
  });
  it('keeps an unreferenced return unverified', () => {
    renderResultPage('/parent/payment/result?status=success');
    expect(screen.getByText('Payment not yet verified')).toBeInTheDocument();
    expect(checkPaymentStatus).not.toHaveBeenCalled();
  });

  it('does not confirm an unavailable payment and recovers on a manual check', async () => {
    vi.mocked(checkPaymentStatus).mockRejectedValueOnce(new Error('Offline')).mockResolvedValueOnce({
      success: true, data: { txRef: 'R1', status: 'PAID', amount: 100, month: 11, year: 2026 },
    } as never);
    renderResultPage('/parent/payment/result?status=success&tx_ref=R1');
    expect(await screen.findByText('Payment not yet verified')).toBeInTheDocument();
    screen.getByRole('button', { name: 'Check payment again' }).click();
    expect(await screen.findByText(/Payment Successful/i)).toBeInTheDocument();
  });

  it('does not use an unrelated record as confirmation', async () => {
    vi.mocked(checkPaymentStatus).mockResolvedValue({
      success: true, data: { txRef: 'R2', status: 'PAID' },
    } as never);
    renderResultPage('/parent/payment/result?txRef=R1&status=success');
    expect(await screen.findByText('Payment not yet verified')).toBeInTheDocument();
  });
});
