const { callbackify } = require("util");

/* Hands the result of a database operation, which is a promise, to a callback.
 * An error that the callback itself throws stays an uncaught exception. */
const toCallback = (promise, callback) => {
    "use strict";

    callbackify(() => promise)(callback);
};

module.exports = { toCallback };
