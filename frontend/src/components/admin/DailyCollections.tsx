import { DayClose } from './DayClose';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getDailyCollections } from '../../api/payments';
import { triggerFileDownload } from '../../utils/download';

const santim = (etb: number) => Math.round(etb * 100);
const format = (value: number) => (value / 100).toLocaleString('en-US', {
  minimumFractionDigits: 2, maximumFractionDigits: 2,
});

export function DailyCollections() {
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Africa/Addis_Ababa' }).format(new Date());
  const [day, setDay] = useState(today);
  const [counted, setCounted] = useState('');
  const [openClose, setOpenClose] = useState(false);
  const { data, isError, isFetching, refetch } = useQuery({
    queryKey: ['daily-collections', day],
    queryFn: () => getDailyCollections(day),
    enabled: !!day && day <= today,
    staleTime: 0,
  });

  const rows = data ?? [];
  const principal = rows.reduce((sum, row) => sum + santim(row.principal), 0);
  const fees = rows.reduce((sum, row) => sum + santim(row.fees), 0);
  const gross = rows.reduce((sum, row) => sum + santim(row.gross), 0);
  const familyFees = gross - principal;
  const schoolFees = fees - familyFees;
  const cash = rows.filter(row => row.method === 'CASH').reduce((sum, row) => sum + santim(row.gross), 0);
  const valid = /^\d{1,12}(\.\d{1,2})?$/.test(counted);
  const difference = santim(Number(counted)) - cash;

  function exportCsv() {
    const lines = [
      'Addis date,Method,Receipts,Principal ETB,Fees ETB,Gross ETB',
      ...rows.map(row => [day, row.method.replace(/[^A-Z0-9_]/gi, ''), row.receipts,
        row.principal.toFixed(2), row.fees.toFixed(2), row.gross.toFixed(2)].join(',')),
    ];
    triggerFileDownload(new Blob([lines.join('\r\n')], { type: 'text/csv' }),
      'collections-' + day + '.csv', 'text/csv');
  }

  return <section aria-labelledby="daily-title" className="rounded-2xl bg-white border border-slate-200 p-5 space-y-5">
    <div className="flex flex-wrap items-center gap-3 justify-between">
      <h2 id="daily-title" className="text-xl font-bold">Daily collections</h2>
      <label className="flex flex-wrap gap-2 items-center">Addis Ababa · Gregorian date
        <input type="date" max={today} value={day} className="rounded-lg border p-2"
          onChange={event => { setDay(event.target.value); setCounted(''); }} />
      </label>
    </div>
    <p className="text-slate-600">Confirmed payments by payment date. Verify bank deposits separately against the provider statement.</p>
    {!day || day > today ? <p>Choose today or a previous date.</p>
      : isError ? <p role="alert">Collections unavailable. <button className="underline" onClick={() => void refetch()}>Retry</button></p>
      : !data ? <p role="status">Loading collections…</p>
      : <>
        <div className="grid sm:grid-cols-3 gap-3">
          {([['Applied to fees', principal], ['Fees paid by families', familyFees], ['Families paid', gross]] as const).map(([label, amount]) =>
            <div key={label} className="bg-[#F3F2F9] p-4 rounded-xl">
              <p>{label}</p><strong className="block text-lg text-[#382580] break-words">ETB {format(amount)}</strong>
            </div>)}
        </div>
        {schoolFees > 0 && <p>Additional school fees recorded separately: ETB {format(schoolFees)}</p>}
        {(familyFees < 0 || schoolFees < 0) && <p role="alert">Review the difference between recorded totals and fees before closing.</p>}
        {rows.length === 0 ? <p>No confirmed payments for this date.</p> :
          <div className="overflow-x-auto">
            <table className="w-full text-right tabular-nums whitespace-nowrap">
              <caption className="sr-only">Confirmed collections by method in ETB</caption>
              <thead><tr>{['Method', 'Payments', 'Principal', 'All fees', 'Gross'].map(label =>
                <th key={label} className="p-2 first:text-left">{label}</th>)}</tr></thead>
              <tbody>{rows.map(row => <tr key={row.method} className="border-t">
                <th scope="row" className="text-left p-2">{row.method}</th>
                <td className="p-2">{row.receipts}</td>
                {[row.principal, row.fees, row.gross].map((value,i) =>
                  <td className="p-2" key={i}>{format(santim(value))}</td>)}
              </tr>)}</tbody>
            </table>
          </div>}
        <div className="flex flex-wrap gap-3 items-center">
          <label>Cash counted (ETB)
            <input inputMode="decimal" className="block border rounded-lg p-2 max-w-full" value={counted}
              placeholder={format(cash)} onChange={event => setCounted(event.target.value)} />
          </label>
          <p role="status" className="mr-auto font-semibold">{!counted ? 'Enter a count to compare'
            : !valid ? 'Enter a valid cash amount.' : difference === 0 ? 'Cash matches'
            : (difference > 0 ? 'Over by ETB ' : 'Short by ETB ') + format(Math.abs(difference))}</p>
          <button className="underline p-2" disabled={isFetching} onClick={() => void refetch()}>
            {isFetching ? 'Refreshing…' : 'Refresh'}
          </button>
          <button className="rounded-xl bg-[#46319B] px-4 py-3 text-white disabled:opacity-50"
            disabled={!rows.length || isFetching} onClick={exportCsv}>Export CSV</button>
        </div>
        <DayClose key={day} open={openClose} setOpen={setOpenClose} day={day} today={today} counted={counted} chooseDay={value => {setDay(value); setCounted('');}}/>
      </>}
  </section>;
}
