'use strict';

/* The e-mail that carries a Forgot Password code, in the shared layout: the code large, no link. */
const mail = require('../../shared/mail');

/** { subject, text, html } for the code e-mailed to an account. */
function resetMail({ username, code, minutes }) {
  return mail.compose({
    subject: 'Your NAVY ACCOUNTING LEDGER code',
    title: 'Your Password Reset Code',
    intro: [`A request was made to reset the password of the account ${username}.`, 'Your code is:'],
    code,
    note: [
      `It is valid for ${minutes} minutes and works once.`,
      'It resets your password only: you still need your authenticator code to sign in.',
      'If you did not ask for this, ignore this e-mail; your password has not changed.',
    ],
  });
}

module.exports = { resetMail };
