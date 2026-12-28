/*
 * A record's key inside a file name: "/" (and "\") become "-", so the name is one file on every system.
 */
function fileSafe(text) {
  return String(text == null ? '' : text).replace(/[\\/]+/g, '-');
}

module.exports = { fileSafe };
