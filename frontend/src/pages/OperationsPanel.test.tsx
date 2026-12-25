import { expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import OperationsPanel from './OperationsPanel';

const model = vi.hoisted(() => ({ role: '', get: vi.fn(), post: vi.fn() }));
vi.mock('../api/client', () => ({ default: model }));
vi.mock('../store/authStore', () => ({
  useAuthStore: (selector: (state: {user:{role:string}}) => unknown) =>
    selector({user:{role:model.role}}),
}));

function mount(role: string) {
  model.role = role;
  model.get.mockClear();
  render(<QueryClientProvider client={new QueryClient()}><OperationsPanel /></QueryClientProvider>);
}

it('does not fetch platform incidents for school staff', () => {
  mount('SCHOOL_ADMIN');
  expect(screen.queryByText('Platform incidents')).toBeNull();
  expect(model.get).not.toHaveBeenCalled();
});

it('submits the case reference and displays the refreshed resolution', async () => {
  const user = userEvent.setup();
  const now = new Date().toISOString();
  const incident = {id: 12, severity:'CRITICAL', signal:'JOURNAL_MISMATCH', affected:2, opened_at:now, last_seen:now};
  model.get.mockResolvedValueOnce({data:[incident]}).mockResolvedValue({data:[{
    ...incident, resolved_by:34, resolved_at:now, case_reference:'OPS-45',
  }]});
  mount('SUPER_ADMIN');
  expect(await screen.findByText(/CRITICAL/)).toHaveTextContent('Journal mismatches');
  await user.type(screen.getByRole('textbox'), 'OPS-45');
  await user.click(screen.getByRole('button',{name:'Resolve'}));
  await waitFor(() => expect(model.post).toHaveBeenCalledWith('/security/incidents/12/resolve',{reference:'OPS-45'}));
  expect(await screen.findByText(/by #34/)).toHaveTextContent('OPS-45');
  expect(screen.queryByRole('textbox')).toBeNull();
});
