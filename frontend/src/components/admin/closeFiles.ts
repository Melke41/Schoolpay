import type { CloseView, Evidence, Receipt } from '../../api/closes';
import { triggerFileDownload } from '../../utils/download';

function lines(text: string, columns: number) {
  if (!text.trim()) return [];
  const data = text.trim().split(/\r?\n/);
  if (data.length > 5000) throw new Error('Use at most 5,000 rows per list.');
  return data.map((line, index) => {
    const fields = line.split(',').map(f => f.trim());
    if (fields.length !== columns || fields.some(f => !f)) throw new Error('Check the columns on row ' + (index + 1));
    return fields;
  });
}

function reference(value: string, max = 100) {
  if (value.length > max || !/^[a-z0-9][a-z0-9_./:-]*$/i.test(value)) throw new Error('Check statement and bank references.');
  return value;
}

function amount(value: string, max = 12) {
  if (!/^\d+(\.\d{1,2})?$/.test(value) || value.split('.')[0].length > max)
    throw new Error('Use ETB amounts with up to two decimals and no thousands separators.');
  return value;
}

export function readEvidence(counted: string, statement: string, deposits: string): Evidence {
  return {
    counted: amount(counted),
    statements: lines(statement, 5).map(([method, ref, gross, deductions, batch]) => ({
      method: method.toUpperCase(), reference: reference(ref, 255), gross: amount(gross),
      deductions: amount(deductions), batch: reference(batch),
    })),
    deposits: lines(deposits, 3).map(([batch, ref, total]) => ({
      batch: reference(batch), bankReference: reference(ref), amount: amount(total, 14),
    })),
  };
}

export function exportReceipts(day: string, rows: Receipt[]) {
  const cell = (v: string | number | null) => {
    const text = String(v ?? '');
    const safe = /^[\s=+@-]/.test(text) ? "'" + text : text;
    return '"' + safe.replaceAll('"','""') + '"';
  };
  const csv = ['Day,Receipt,Student ID,Charge ID,Allocated,Method,Reference,Currency,Principal,Platform fee,Gross',
    ...rows.map(r => [day,r.id,r.student,r.charge,r.allocated ? 'Yes' : 'No',r.method,r.reference,r.currency,
      r.principal.toFixed(2),r.platformFee.toFixed(2),r.gross.toFixed(2)].map(cell).join(','))];
  triggerFileDownload(new Blob([csv.join('\r\n')]), 'receipts-' + day + '.csv','text/csv');
}

export function exportArchive(saved: NonNullable<CloseView['saved']>) {
  const { day, revision } = saved.entry;
  triggerFileDownload(new Blob([JSON.stringify(saved, null, 2)], {type:'application/json'}),
    'close-' + day + '-v' + revision + '.json', 'application/json');
}
