/*
 * The documents each printout's sample data is made from, taken from the demo's books. make-samples.js writes
 * them out and check-data.js compares, so the list is here once.
 */
function samples(D, book) {
  const doc = (ref) => book.docs.find((d) => d.ref === ref && d.fund === 'NVP');
  const rateA = book.batches.find((x) => x.period === '202612' && x.cls === 3 && x.source === 'navy');
  const loan = book.loans.find((l) => l.status === 'paid' && l.type === 'EL');
  const claim = book.claims.find((c) => c.type === 'NVP' && c.status === 'waiting' && c.calc.deductions.length);
  const paid = book.claims.find((c) => c.status === 'paid');
  const navip = book.navip.map((rec) => ({ rec, m: book.member(rec.member), s: D.navipSchedule(book, rec) }));
  const schedule = book.claims.filter((c) => c.type === 'DPF').flatMap((c) => D.claimPayees(book, c).list.map((payee) => ({ claim: c, member: book.member(c.member), payee })));
  return [
    D.voucherData(book, doc('BA-NVP-12')),
    D.voucherData(book, doc('VCH-1020')),
    D.voucherData(book, doc('Reversal of VCH-1015')),
    D.trialData(book, 'NVP', '202612', 'all', ''),
    D.historyData(book, 'NVP', '1010-0001', '202607', '202612'),
    D.statementData(book, book.member(2), 'NVP', '202607', '202612'),
    D.payrollData(book, rateA),
    D.discrepancyData(book, 'NVP', '202612'),
    D.loanApplicationData(book, loan),
    D.loanApprovalData(book, loan),
    D.scheduleData(book, loan),
    D.receivablesData(book, {}),
    D.batchData(book, 'WL-2612'),
    D.claimVoucherData(book, paid),
    D.claimCalcData(book, claim),
    D.claimScheduleSheet(book, { type: 'DPF', from: '2026-10-01', to: '2026-12-28', rows: schedule }),
    D.navipData(book, { by: 'one', rows: navip.slice(0, 1) }),
    D.navipData(book, { by: 'batch', batch: 'NAV-2026-01', rows: navip.filter((x) => x.rec.batch === 'NAV-2026-01') }),
    D.registerData(book, ''),
    D.balanceSheetData(book, 'NVP', '202612'),
    D.surplusPrintData(book, 'NVP', '202612', 'year'),
    D.paymentScheduleData(book, '2026/2027', 'First Term', 9),
    D.schoolDiscrepancyData(book),
    D.defaultersData(book, ''),
    D.claimReportData(book, '2026/2027', 'First Term'),
    D.claimSummaryData(book, book.school.claims[0].student),
    D.nominalRollData(book, {}),
    D.studentListData(book, 1),
    D.studentRecordData(book, book.school.claims[0].student),
    D.schoolFeesData(book, '2026/2027'),
    D.schoolSummaryData(book),
  ];
}

module.exports = { samples };
