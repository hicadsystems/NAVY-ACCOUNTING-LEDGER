'use strict';

/* Document Enquiry's list as the page has it; and a document as a voucher: receipt, payment or journal, from the approved printouts. */
const periods = require('../../shared/period');
const { signatures } = require('../../shared/organisation');
const { renderPdf, today } = require('../../shared/printouts');
const { notFound } = require('../../shared/errors');
const { toId } = require('../../shared/request');
const repo = require('./documents.repo');
const service = require('./documents.service');

const VOUCHERS = {
  receipt: ['receipt-voucher', 'RECEIPT VOUCHER'],
  payment: ['payment-voucher', 'PAYMENT VOUCHER'],
  journal: ['journal-voucher', 'JOURNAL VOUCHER'],
  opening: ['journal-voucher', 'OPENING BALANCES VOUCHER'],
  payroll: ['journal-voucher', 'PAYROLL JOURNAL VOUCHER'],
  investment: ['journal-voucher', 'INVESTMENT JOURNAL VOUCHER'],
  closing: ['journal-voucher', 'YEAR END JOURNAL VOUCHER'],
};
const STATUS = { draft: 'Draft', waiting: 'Waiting for Approval', rejected: 'Rejected', posted: 'Posted', reversed: 'Reversed' };
const blank = (amount) => (amount === '0.00' ? '' : amount);

/** The list of the tab, month, type and search on the page, every row of it, in the page's columns. */
async function printList(fund, query, generatedBy) {
  const l = await service.whole(fund, query);
  const buffer = await renderPdf('static-table-list', {
    fund: fund.name, title: 'DOCUMENT ENQUIRY', generatedBy, orientation: 'landscape', subtitle: `${l.rows.length} ${l.rows.length === 1 ? 'document' : 'documents'}  |  Printed ${today()}`,
    facts: [{ label: 'Month', value: l.month ? periods.label(l.month) : 'All Months' }, { label: 'Document Type', value: l.kindLabel || 'All Types' }, { label: 'Status', value: STATUS[l.status] || 'All' }, ...(l.q ? [{ label: 'Search', value: l.q }] : [])],
    table: {
      columns: [
        { label: 'S/N', kind: 'index', w: '5%' }, { label: 'Document Type', key: 'kindLabel', w: '11%' }, { label: 'Document No', key: 'number', kind: 'code', nowrap: true, w: '12%' }, { label: 'Reference No', key: 'reference', w: '12%' },
        { label: 'Document Date', key: 'date', kind: 'date', nowrap: true, w: '10%' }, { label: 'Narration', key: 'narration' }, { label: 'Amount', key: 'amount', kind: 'money', nowrap: true, w: '14%' }, { label: 'Status', key: 'state', w: '12%' },
      ],
      rows: l.rows.map((d) => ({ ...d, state: STATUS[d.status] })), empty: 'No documents in this list.',
    },
  });
  return { buffer, fileName: `NAVY-LEDGER_${fund.code}_documents_${l.month || 'all'}.pdf` };
}

async function printVoucher(fund, rawId, generatedBy) {
  const d = toId(rawId) ? await repo.find(fund.id, toId(rawId)) : null;
  if (!d) throw notFound('That document is not in this fund.');
  const lines = await repo.lines(d.id);
  const [template, title] = VOUCHERS[d.kind];
  const reason = d.reversal_reason || d.reject_reason;
  const buffer = await renderPdf(template, {
    fund: fund.name, title, ref: d.number, generatedBy, subtitle: periods.label(d.period),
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
    signatures: signatures('voucher', [d.entered_user_name, d.approved_user_name]),
  });
  return { buffer, fileName: `NAVY-LEDGER_${fund.code}_${d.number}.pdf` };
}

module.exports = { printList, printVoucher };
