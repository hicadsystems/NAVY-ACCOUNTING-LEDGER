/*
 * School: reports. The nominal roll, a student's financial record, the school summary, the claim payment report,
 * defaulters and the fee table, on the screen and as printouts.
 */
function viewSchoolReports() {
  const tabs = [['roll', 'Nominal Roll'], ['record', 'Students Fin Record'], ['summary', 'School Summary Reports']];
  const tab = tabNow('schRepTab', tabs);
  const actions = tab === 'roll' ? exportButtons('sch-roll-print', 'sch-roll-excel') : tab === 'summary' ? exportButtons('sch-summary-print', 'sch-summary-excel') : '';
  const body = { roll: reportRoll, record: reportRecord, summary: reportSummary }[tab]();
  const more = [['Print Payment Schedule', 'school/payments', 'schedule'], ['Print Discrepancy Report', 'school/payments', 'diffs'], ['Defaulter for the Year', 'school/terms', 'defaulters'], ['Claim Payment Proposal', 'school/claims', 'claims'], ['Claim Status', 'school/claims', 'status'], ['School Fee', 'school/setup', 'fees']]
    .map(([label, route_, key]) => tabLink(`${route_}:${key}`, label, btn.outline)).join('');
  return pageHeader('School Reports', 'On the screen, on paper and in Excel', actions) + inTabs('schRepTab', tabs) + body
    + `<div class="mt-5"><h2 class="mb-2 text-2xs font-semibold uppercase tracking-widest text-muted-foreground">Printed From Their Own Pages</h2><div class="flex flex-wrap gap-2">${more}</div></div>`
    + `<div class="mt-4">${openRule('S12, S17', 'The old printouts carry no signature lines, so none are printed. Which lists need signing, and by which officers, is not known.')}</div>`;
}

const rollFilters = () => ({ school: state.ui.schRollSchool || '', cls: state.ui.schRollClass || '', status: state.ui.schRollStatus || '', parentStatus: state.ui.schRollParent || '', sort: state.ui.schRollSort || 'name' });
function reportRoll() {
  const f = rollFilters();
  const rows = rowsOr(nominalRows(BOOK, f)).map((s) => ({ id: String(s.id), s })).filter((r) => matches('roll', r.s.reg, studentName(r.s), parentOf(BOOK, r.s).name));
  return filterRow(schoolFilter('schRollSchool')
    + picker('schRollClass', [['', 'All Classes'], ...BOOK.school.classes.map((c) => [c.id, c.name])], f.cls, 'Class', 'w-40')
    + picker('schRollStatus', [['', 'Current'], ['active', 'Active'], ['onclaim', 'On Claim'], ['inactive', 'Former'], ['all', 'All']], f.status, 'Status', 'w-40')
    + picker('schRollParent', [['', 'All'], ...PARENT_STATUSES.map((x) => [x, x])], f.parentStatus, 'Parental Status', 'w-40')
    + picker('schRollSort', ROLL_SORTS, f.sort, 'Sort By', 'w-48'))
    + toolbar('roll', 'Search name, number or parent', rows.length, ['student', 'students'])
    + list('roll', {
      rows, act: 'sch-student-open', emptyIcon: 'graduation-cap', emptyTitle: 'No Students', emptyText: 'Change the filters.',
      columns: [['Registration Number', (r) => mono(r.s.reg)], ['Full Name', (r) => esc(studentName(r.s))], ['Parent Name', (r) => esc(parentOf(BOOK, r.s).name || 'N/A')], ['Gender', (r) => esc(r.s.gender || 'N/A')], ['Age', (r) => String(ageOf(r.s) || 'N/A'), NUM], ['School Name', (r) => esc(school_(r.s.school).name)], ['School Type', (r) => esc(school_(r.s.school).type)], ['Class', (r) => esc(gradeName(r.s.cls))], ['Parent Status', (r) => esc(parentOf(BOOK, r.s).status || 'N/A')], ['Status', (r) => studentPill(r.s)]],
      card: (r) => ({ title: studentName(r.s), subtitle: `${school_(r.s.school).name} · ${gradeName(r.s.cls)} · ${parentOf(BOOK, r.s).name || 'No parent'}`, aside: studentPill(r.s) }),
    });
}
function reportRecord() {
  const s = state.ui.schRecordOf ? student_(state.ui.schRecordOf) : null;
  const r = s ? studentRecord(BOOK, s) : null;
  const claims = r && r.claim && r.claim.status === 'approved' ? claimLines(BOOK, r.claim) : [];
  return `<div class="${CARD} mb-4 p-3">${field('Student Registration Number', searchSelect('rp-student', 'student', s ? `s:${s.id}` : '', { placeholder: 'Registration number or name', then: 'sch-record-of' }), { cls: 'max-w-md' })}</div>`
    + (!s || isEmpty() ? `<div class="${CARD}">${empty('search', 'Search for a Student', 'Their claim history and payment history.')}</div>`
      : `<div class="mb-3 flex flex-wrap items-center gap-2"><h2 class="min-w-0 flex-1 text-base font-semibold">${studentLink(s)} · ${esc(school_(s.school).name)}</h2>${b('Export to PDF', 'blue', `data-act="sch-record-print" data-id="${s.id}"`, 'printer')}</div>
        <div class="grid grid-cols-2 items-start gap-4 phone:grid-cols-1">${panel('Claim History', lineTable({
          columns: [['Voucher', (x) => mono(x.voucher)], ['Term', (x) => esc(x.session ? termLabel(x) : x.term), 'break-words'], ['School Fee (₦)', (x) => amount(x.amount), 'num']],
          rows: claims, none: 'No school fee has been paid from a claim.', phone: (x) => ({ title: x.voucher, subtitle: x.session ? termLabel(x) : x.term, amounts: [['School Fee', amount(x.amount)]] }),
          foot: claims.length ? ['Total', '', amount(sum(claims, (x) => x.amount))] : null,
        }))}
        ${panel('Payment History', lineTable({
          columns: [['Term', (c) => esc(termLabel(c)), 'break-words'], ['Charged (₦)', (c) => amount(c.amount), 'num'], ['Paid (₦)', (c) => amount(c.paid) || '-', 'num']],
          rows: r.charges, none: 'No term has been charged.', phone: (c) => ({ title: termLabel(c), amounts: [['Charged', amount(c.amount)], ['Paid', amount(c.paid) || '-']] }),
          foot: r.charges.length ? ['Total', amount(r.charged), amount(r.paid) || '-'] : null,
        }))}</div>`);
}
function reportSummary() {
  const all = rowsOr(schoolSummary(BOOK));
  const table = (title, type) => {
    const rows = all.filter((r) => r.school.type === type);
    return panel(title, lineTable({
      columns: [['School', (r) => esc(r.school.name)], ['Strength', (r) => String(r.strength), 'num'], ['Students on Insurance', (r) => String(r.insured), 'num'], ['On Claim', (r) => String(r.onclaim), 'num']],
      rows, none: 'No school.', phone: (r) => ({ title: r.school.name, amounts: [['Strength', String(r.strength)], ['Students on Insurance', String(r.insured)], ['On Claim', String(r.onclaim)]] }),
      foot: rows.length ? ['Total', String(rows.reduce((n, r) => n + r.strength, 0)), String(rows.reduce((n, r) => n + r.insured, 0)), String(rows.reduce((n, r) => n + r.onclaim, 0))] : null,
    }));
  };
  return `<p class="mb-3 text-sm text-muted-foreground">Analysis of the Nigerian Navy ${SCHEME_NAME} for the ${esc(currentTerm(BOOK).session)} academic session.</p><div class="grid grid-cols-2 items-start gap-4 phone:grid-cols-1">${table('NNSS (Secondary)', 'Secondary')}${table('NNPS (Primary)', 'Primary')}</div>`;
}

Object.assign(PART_ACT, {
  'sch-roll-print': () => printIt('Nominal Roll', nominalRollData(BOOK, rollFilters())),
  'sch-roll-excel': () => excelNote('Nominal Roll', ['Reg_Number', 'Full_Name', 'Sex', 'Age', 'School', 'Class', 'Parent_Name', 'Parent_Status', 'Term', 'Session']),
  'sch-summary-excel': () => excelNote('School Summary', ['School', 'Level', 'Strength', 'Students_On_Insurance', 'On_Claim', 'Session']),
  'sch-record-of': (el) => { state.ui.schRecordOf = Number(el.value.slice(2)); render(); },
});
