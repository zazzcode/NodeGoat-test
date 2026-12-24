"use strict";

const { Liquid } = require("liquidjs");
const { memoHtml } = require("./memo-html");

/* Returns the function that Express calls to render a template file of the given folder */
const templateEngine = (folder) => {
    const liquid = new Liquid({
        root: folder,
        extname: ".html",
        strictFilters: true, // A misspelled filter is an error, or a memo could be shown without cleaning
        jsTruthy: true, // An empty text or 0 counts as false in {% if %}
        cache: process.env.NODE_ENV === "production"
    });

    // A memo that was stored without any text is empty
    liquid.registerFilter("memo_html", (memo) => memoHtml(memo === undefined || memo === null ? "" : memo));

    return (file, values, callback) => {
        liquid.renderFile(file, values)
            .then((html) => callback(null, html))
            // Also catches what the callback throws, such as a second answer to a request. Otherwise the process ends.
            .catch((err) => {
                // The error of LiquidJS names the template with its full path: right for the log, not for a visitor
                if (err.originalError) console.error(err.message);
                callback(err.originalError || err);
            });
    };
};

module.exports = { templateEngine };
