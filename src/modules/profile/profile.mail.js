'use strict';

/* The notice sent to the OLD address when a person changes their e-mail on My Profile: what happened, no link. */
const mail = require('../../shared/mail');

const pad = (n) => String(n).padStart(2, '0');
// dd/mm/yyyy hh:mm, by the server's clock
const when = (d) => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;

function emailChangedMail({ username, at = new Date() }) {
  return mail.compose({
    subject: 'Your NAVY ACCOUNTING LEDGER e-mail address was changed',
    title: 'Your E-mail Address Was Changed',
    intro: 'The e-mail address of your account was changed on My Profile. This address will no longer get messages for it.',
    rows: [['Account', username], ['When', when(at)]],
    note: 'If you did not do this, tell an administrator at once.',
  });
}

module.exports = { emailChangedMail };
