import { it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DailyCollections } from './DailyCollections';
import { getDailyCollections } from '../../api/payments';

vi.mock('../../api/payments', () => ({ getDailyCollections: vi.fn() }));

function openReport() {
  const client = new QueryClient({ defaultOptions: {queries: {retry: false}} });
  render(<QueryClientProvider client={client}><DailyCollections /></QueryClientProvider>);
}

it('separates principal from gross and compares counted cash to the santim', async () => {
  vi.mocked(getDailyCollections).mockResolvedValue([
    {method: 'CASH', receipts: 1, principal: 600, fees: 0, gross: 600},
    {method: 'CHAPA', receipts: 2, principal: 2200, fees: 55, gross: 2255},
  ]);
  openReport();
  expect(await screen.findByText('ETB 2,800.00')).toBeInTheDocument();
  expect(screen.getByText('ETB 2,855.00')).toBeInTheDocument();
  const input = screen.getByLabelText(/Cash counted/);
  await userEvent.type(input, '599.99');
  expect(screen.getByText('Short by ETB 0.01')).toBeInTheDocument();
  await userEvent.clear(input);
  await userEvent.type(input, '600');
  expect(screen.getByText('Cash matches')).toBeInTheDocument();
});

it('keeps unavailable records distinct from zero collections', async () => {
  vi.mocked(getDailyCollections).mockRejectedValue(new Error('Unavailable'));
  openReport();
  expect(await screen.findByRole('alert')).toHaveTextContent('Collections unavailable');
  expect(screen.queryByText('ETB 0.00')).not.toBeInTheDocument();
});
