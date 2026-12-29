/*
 * New Student Upload: an Excel file in the old columns. Every row is checked and each mistake named with its row before
 * anything is saved; then all are saved, or none. Resolves true when students were saved.
 */
import { api, downloadFile } from '../core/api.js';
import { icon } from '../core/icons.js';
import { h } from '../ui/html.js';
import { button } from '../ui/button.js';
import { openDialog } from '../ui/dialog.js';
import { pill } from '../ui/pill.js';
import { toast } from '../ui/toast.js';
import { attempt, lineTable, note, plural } from './accounts-common.js';
import { two } from './school-common.js';

const formOf = (file) => { const f = new FormData(); f.append('file', file); return f; };

export function uploadStudents() {
  return new Promise((resolve) => { choose(resolve); });
}

function choose(resolve) {
  let next = false;
  const input = h('input', { type: 'file', accept: '.xlsx', className: 'sr-only', id: 'students-file', onChange: () => { if (input.files[0]) check(input.files[0]); } });
  const state = h('span', { className: 'text-sm text-muted-foreground', role: 'status', text: 'Excel file in the template’s layout, one student a row' });
  const zone = h('label', { for: 'students-file', className: 'flex cursor-pointer flex-col items-center gap-2 rounded-card border-2 border-dashed border-border bg-subtle/60 px-4 py-10 text-center hover:border-brand focus-within:ring-4 focus-within:ring-ring/15' }, [icon('upload', 'icon h-6 w-6 text-brand'), h('b', { className: 'text-sm font-semibold', text: 'Choose a File, or Drop It Here' }), state, input]);
  zone.addEventListener('dragover', (e) => e.preventDefault());
  zone.addEventListener('drop', (e) => { e.preventDefault(); if (e.dataTransfer.files[0]) check(e.dataTransfer.files[0]); });
  const template = button({ label: 'Download Template', icon: 'download', onClick: () => attempt(template, () => downloadFile('/api/school/upload/template', 'NAVY-LEDGER_student-upload_template.xlsx')) });
  const dlg = openDialog({ title: 'New Student Upload', size: 'lg', body: h('div', { className: 'space-y-4' }, [zone, note('The file holds no parent. Link each parent afterwards, under To Link.', 'info')]), onClose: () => { if (!next) resolve(false); } });
  dlg.setFooter([button({ label: 'Cancel', onClick: () => dlg.close() }), template]);

  async function check(file) {
    state.textContent = `Checking ${file.name}`;
    const { done, error } = await attempt([], () => api.upload('/api/school/upload/check', formOf(file)));
    input.value = '';
    if (error) { state.textContent = error.message; return; }
    next = true;
    dlg.close();
    show(file, done.data, resolve);
  }
}

function show(file, r, resolve) {
  let end = false;
  const dlg = openDialog({
    title: 'New Student Upload', size: '2xl', onClose: () => { if (end !== null) resolve(end); },
    body: h('div', { className: 'space-y-4' }, [
      h('p', { className: 'text-sm' }, [h('b', { text: file.name }), ` · ${plural(r.count, 'row')}`]),
      r.ok ? note('No mistakes. Every row will be saved, or none.', 'success') : note(`${plural(r.errorCount, 'row')} with mistakes. Nothing is saved: correct the file and choose it again.`, 'error'),
      lineTable({
        columns: [{ label: 'Row', render: (x) => x.row }, { label: 'Student', render: (x) => two(x.name || 'N/A', x.regNumber) }, { label: 'School', render: (x) => two(x.school || 'N/A', x.class) }, { label: 'Parent Status', render: (x) => x.parentStatus },
          { label: 'Result', className: 'break-words', render: (x) => (x.wrong.length ? h('span', { className: 'text-error', text: x.wrong.join(' ') }) : pill('Ready', 'success')) }],
        rows: r.rows, phone: (x) => ({ title: `Row ${x.row} · ${x.name || 'N/A'}`, subtitle: x.wrong.length ? x.wrong.join(' ') : 'Ready', amounts: [['School', x.school]] }),
      }),
      (r.ok ? r.count : r.errorCount) > r.rows.length ? h('p', { className: 'text-sm text-muted-foreground', text: `The first ${r.rows.length} are shown.` }) : null,
    ]),
  });
  const save = button({
    label: `Save ${plural(r.count, 'Student')}`, icon: 'check', variant: 'primary',
    onClick: async () => {
      const { done, error } = await attempt(save, () => api.upload('/api/school/upload', formOf(file)));
      if (error) return;
      if (!done.data.saved) { end = null; dlg.close(); show(file, done.data, resolve); return; } // somebody used a number since the check
      toast(`${plural(done.data.saved, 'student')} saved. Link their parents under To Link.`);
      end = true;
      dlg.close();
    },
  });
  dlg.setFooter([button({ label: 'Choose Another File', icon: 'upload', onClick: () => { end = null; dlg.close(); choose(resolve); } }), r.ok ? save : null].filter(Boolean));
}
