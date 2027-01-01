'use strict';

/* A stop whose words may be shown on the screen: they never hold a name, a number or an amount of the old books. */
class Refusal extends Error {}

/**
 * What the screen says of an error that is not one of ours: its code only. The database's own words quote the row it refused,
 * so they go into the folder and nowhere else.
 */
const codeOf = (err) => String((err && (err.code || (err.constructor && err.constructor.name))) || 'unknown').replace(/[^\w ]/g, '').slice(0, 40);

module.exports = { Refusal, codeOf };
