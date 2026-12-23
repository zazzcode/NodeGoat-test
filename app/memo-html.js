"use strict";

const { Marked, Tokenizer } = require("marked");
const sanitizeHtml = require("sanitize-html");

// marked fills every row of a table up to the width of its first row. A small memo with one wide row and many
// short ones would use up all memory, so tables stay text when a memo has more cells than this.
const MAX_TABLE_CELLS = 10000;
let cellsLeft;

// HTML inside of a memo is text: without the tokens "html" and "tag" marked reads it as characters and escapes it.
// "undefined" means "not such a token".
const marked = new Marked({
    tokenizer: {
        html: () => undefined,
        tag: () => undefined,
        table(text) {
            const [firstRow] = text.split("\n", 1);
            if (firstRow.split("|").length * text.split("\n").length > cellsLeft) return undefined;
            const table = Tokenizer.prototype.table.call(this, text);
            if (table) cellsLeft -= table.header.length * table.rows.length;
            return table;
        }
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
        img: ["src", "alt", "title"],
        ol: ["start"],
        td: ["align"],
        th: ["align"]
    },
    allowedClasses: { code: ["language-*"] },
    allowedSchemes: ["http", "https", "mailto", "ftp", "tel"]
};

/* Turns the Markdown text of a memo into HTML that is safe to show */
const memoHtml = (memo) => {
    cellsLeft = MAX_TABLE_CELLS;
    try {
        return sanitizeHtml(marked.parse(memo), ALLOWED);
    } catch (err) {
        // Thousands of nested quotes or lists exceed the stack. One such memo must not break the page for all users.
        if (!(err instanceof RangeError)) throw err;
        return memo.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);
    }
};

module.exports = { memoHtml };
