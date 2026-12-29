'use strict';

/* A document as a voucher: receipt, payment or journal, from the approved printouts. */
const periods = require('../../shared/period');
const { renderPdf } = require('../../shared/printouts');
const { notFound } = require('../../shared/errors');
const { toId } = require('../../shared/request');
const repo = require('./documents.repo');

const VOUCHERS = {
  receipt: ['receipt-voucher', 'RECEIPT VOUCHER'],
  payment: ['payment-voucher', 'PAYMENT VOUCHER'],
  journal: ['journal-voucher', 'JOURNAL VOUCHER'],
  opening: ['journal-voucher', 'OPENING BALANCES VOUCHER'],
  payroll: ['journal-voucher', 'PAYROLL JOURNAL VOUCHER'],
  investment: ['journal-voucher', 'INVESTMENT JOURNAL VOUCHER'],
};
const STATUS = { draft: 'Draft', waiting: 'Waiting for Approval', rejected: 'Rejected', posted: 'Posted', reversed: 'Reversed' };
const blank = (amount) => (amount === '0.00' ? '' : amount);

async function printVoucher(fund, rawId, generatedBy) {
  const d = toId(rawId) ? await repo.find(fund.id, toId(rawId)) : null;
  if (!d) throw notFound('That document is not in this fund.');
  const lines = await repo.lines(d.id);
  const [template, title] = VOUCHERS[d.kind];
  const reason = d.reversal_reason || d.reject_reason;
  const signatures = [{ role: 'Prepared By', name: d.entered_user_name }, { role: 'Approved By', name: d.approved_user_name || '' }];
  if (d.kind === 'payment') signatures.push({ role: 'Received By', name: '' });
  const buffer = await renderPdf(template, {
    title, ref: d.number, generatedBy, subtitle: `${fund.name}  |  ${periods.label(d.period)}`,
    facts: [
      { label: 'Document Date', value: d.document_date, kind: 'date' }, { label: 'Reference No', value: d.reference }, { label: 'Status', value: STATUS[d.status] },
      { label: 'Total', value: d.total_debit, kind: 'money', nowrap: true }, { label: 'Narration', value: d.narration }, ...(reason ? [{ label: 'Reason', value: reason }] : []),
    ],
    table: {
      columns: [
        { label: 'Account Code', key: 'code', kind: 'code', w: '17%' }, { label: 'Account Name', key: 'name', kind: 'name' },
        { label: 'Debit Amount', key: 'debit', kind: 'money', nowrap: true, w: '15%' }, { label: 'Credit Amount', key: 'credit', kind: 'money', nowrap: true, w: '15%' }, { label: 'Remarks', key: 'memo', w: '22%' },
      ],
      rows: lines.map((l) => ({ code: l.code, name: l.name, memo: l.memo || '', debit: blank(l.debit), credit: blank(l.credit) })),
      totals: { name: 'Total', debit: d.total_debit, credit: d.total_credit },
    },
    signatures,
  });
  return { buffer, fileName: `NAVY-LEDGER_${fund.code}_${d.number}.pdf` };
}

module.exports = { printVoucher };
