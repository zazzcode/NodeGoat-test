"use strict";

const { Liquid } = require("liquidjs");
const { memoHtml } = require("./memo-html");

/* Returns the function that Express calls to render a template file of the given folder */
const templateEngine = (folder) => {
    const liquid = new Liquid({
        root: folder,
        extname: ".html",
        jsTruthy: true, // An empty text or 0 counts as false in {% if %}
        cache: process.env.NODE_ENV === "production"
    });

    // A memo that was stored without any text is empty
    liquid.registerFilter("memo_html", (memo) => memoHtml(memo === undefined || memo === null ? "" : memo));

    return (file, values, callback) => {
        liquid.renderFile(file, values).then(
            (html) => callback(null, html),
            // The error of LiquidJS names the template with its full path; the error page must show only the cause
            (err) => callback(err.originalError || err)
        );
    };
};

module.exports = { templateEngine };
