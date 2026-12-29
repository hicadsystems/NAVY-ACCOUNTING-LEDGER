'use strict';

/* The text of a printout, all pages, with single spaces. */
async function pdfText(buffer) {
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const pdf = await getDocument({ data: new Uint8Array(buffer), verbosity: 0 }).promise;
  let all = '';
  for (let i = 1; i <= pdf.numPages; i += 1) all += `${(await (await pdf.getPage(i)).getTextContent()).items.map((x) => x.str).join(' ')} `;
  return all.replace(/\s+/g, ' ');
}

/** The heading every printout has (the owner's answer A9): the Navy, the directorate, the fund, then the title. */
const heading = (fund, title) => `NIGERIAN NAVY DIRECTORATE OF NON-PROFIT FUNDS ${fund} ${title}`;

module.exports = { pdfText, heading };
