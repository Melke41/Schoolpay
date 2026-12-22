import { it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DayClose } from './DayClose';
import { readEvidence } from './closeFiles';
import { approveClose, compareClose, loadClose, loadReviews, saveClose } from '../../api/closes';
import type { CloseView } from '../../api/closes';

vi.mock('../../api/closes', () => ({
  loadReviews: vi.fn(), loadClose: vi.fn(), saveClose: vi.fn(), compareClose: vi.fn(), approveClose: vi.fn(),
}));
const day = '2026-01-10';
const empty: CloseView = { actor: 1, receipts: [], history: [], snapshot: 's', changed: false, saved: null, notices: [] };
const result = { cashExpected: 600, cashVariance: 0, expectedNet: 0, deposited: 0, issues: [] };
const entry = { id: 21, day, revision: 1, preparedBy: 1, preparedAt: day, dueOn: day, reason: 'Checked',
  issueCount: 0, approvedBy: null, approvedAt: null };
const pending = { ...empty, history: [entry], saved: { entry, result, receipts: [], evidence: readEvidence('600','','') } };
const props = {day, today: day, chooseDay: vi.fn(), open: true, setOpen: vi.fn(), counted: '600'};
function mount() {
  const client = new QueryClient({ defaultOptions: {queries: {retry: false}} });
  return render(<QueryClientProvider client={client}><DayClose {...props} /></QueryClientProvider>);
}
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(loadReviews).mockResolvedValue([]);
  vi.mocked(loadClose).mockResolvedValue(empty);
  vi.mocked(compareClose).mockResolvedValue(result);
  vi.mocked(saveClose).mockResolvedValue(pending);
});

it('requires a current preview and reason, then prevents self approval', async () => {
  const user = userEvent.setup();
  mount();
  await user.click(await screen.findByText('Compare before saving'));
  expect(await screen.findByText(/Save revision 1/)).toBeDisabled();
  await user.type(screen.getByLabelText(/Bank rows/),'B');
  expect(screen.queryByText(/Save revision 1/)).toBeNull();
  await user.clear(screen.getByLabelText(/Bank rows/));
  await user.type(await screen.findByLabelText(/Reason or next action/),'Checked');
  await user.click(screen.getByText(/Save revision 1/));
  expect(await screen.findByText(/different school administrator/)).toBeInTheDocument();
  expect(saveClose).toHaveBeenCalledWith(day, {snapshot:'s', revision:0, reason:'Checked', dueOn:day, evidence:readEvidence('600','','')});
  expect(screen.queryByText(/Approve revision/)).toBeNull();
});

it('requires positive confirmation from an independent reviewer', async () => {
  const user = userEvent.setup();
  vi.mocked(loadClose).mockResolvedValue({...pending, actor:2});
  vi.mocked(approveClose).mockResolvedValue({...pending, actor:2, saved:{...pending.saved,entry:{...entry,approvedBy:2,approvedAt:day}}});
  mount();
  const button = await screen.findByText('Approve revision 1');
  expect(button).toBeDisabled();
  await user.click(screen.getByRole('checkbox'));
  await user.click(button);
  expect(await screen.findByText('Revision approved.')).toBeInTheDocument();
  expect(approveClose).toHaveBeenCalledWith(day,21);
});

it('requires a correction when payment records have changed', async () => {
  vi.mocked(loadClose).mockResolvedValue({...pending,actor:2,changed:true});
  mount();
  expect(await screen.findByRole('alert')).toHaveTextContent(/ledger has changed/);
  expect(screen.queryByText(/Approve revision/)).toBeNull();
});

it('keeps decimal inputs exact and rejects malformed rows before saving', () => {
  expect(readEvidence('0','chapa, REF-10,100.00,1.25,B1\r\n','B1,BANK-1,98.75').statements[0])
    .toEqual({method:'CHAPA',reference:'REF-10',gross:'100.00',deductions:'1.25',batch:'B1'});
  for (const value of ['-1','0.001','1e8','NaN','1,200']) expect(() => readEvidence(value,'','')).toThrow();
  expect(() => readEvidence('0','CHAPA,=bad,1,0,B','')).toThrow();
  expect(() => readEvidence('0','','B1,10')).toThrow();
});
