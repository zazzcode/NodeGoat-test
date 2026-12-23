"use strict";

const { Marked } = require("marked");
const sanitizeHtml = require("sanitize-html");

// HTML inside of a memo is text: without these two tokens marked reads it as characters and escapes it
const marked = new Marked({
    tokenizer: {
        html: () => undefined,
        tag: () => undefined
    },
    renderer: {
        checkbox: ({ checked }) => checked ? "[x] " : "[ ] "
    }
});

// marked does not check its own output since version 8. Only the tags that Markdown needs may pass.
const ALLOWED = {
    allowedTags: [
        "a", "blockquote", "br", "code", "del", "em", "h1", "h2", "h3", "h4", "h5", "h6", "hr", "img",
        "li", "ol", "p", "pre", "strong", "table", "tbody", "td", "th", "thead", "tr", "ul"
    ],
    allowedAttributes: {
        a: ["href", "title"],
        code: ["class"],
        img: ["src", "alt", "title"],
        ol: ["start"],
        td: ["align"],
        th: ["align"]
    },
    allowedSchemes: ["http", "https", "mailto", "ftp", "tel"]
};

/* Turns the Markdown text of a memo into HTML that is safe to show */
const memoHtml = (memo) => {
    try {
        return sanitizeHtml(marked.parse(memo), ALLOWED);
    } catch (err) {
        // Thousands of nested quotes or lists exceed the stack. One such memo must not break the page for all users.
        if (!(err instanceof RangeError)) throw err;
        return sanitizeHtml(memo, { allowedTags: [], allowedAttributes: {}, disallowedTagsMode: "escape" });
    }
};

module.exports = { memoHtml };
