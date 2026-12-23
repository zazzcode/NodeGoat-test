"use strict";

const { Marked, Tokenizer } = require("marked");
const sanitizeHtml = require("sanitize-html");

// The time that marked needs grows faster than the length of some texts. A longer memo shows as text.
const MAX_LENGTH = 10000;

// marked fills every row of a table up to the width of its first row. A small memo with one wide row and many
// short ones would use up all memory. A memo with more cells than this shows as text.
const MAX_TABLE_CELLS = 10000;
let cellsLeft;

// HTML inside of a memo is text: without the tokens "html" and "tag" marked reads it as characters and escapes it.
// "undefined" means "not such a token".
const marked = new Marked({
    tokenizer: {
        html: () => undefined,
        tag: () => undefined,
        table(text) {
            // "text" is the whole rest of the memo, and marked asks at almost every paragraph: count this table only
            const [, firstRow, , rows = ""] = this.rules.block.table.exec(text) || [];
            if (!firstRow) return undefined;
            cellsLeft -= firstRow.split("|").length * rows.split("\n").length;
            if (cellsLeft < 0) throw new RangeError("Too many table cells");
            return Tokenizer.prototype.table.call(this, text);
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

const asText = (memo) => memo.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);

/* Turns the Markdown text of a memo into HTML that is safe to show */
const memoHtml = (memo) => {
    if (memo.length > MAX_LENGTH) return asText(memo);
    cellsLeft = MAX_TABLE_CELLS;
    try {
        return sanitizeHtml(marked.parse(memo), ALLOWED);
    } catch (err) {
        // Too many table cells, or thousands of nested quotes or lists, which exceed the stack.
        // One such memo must not break the page for all users.
        if (!(err instanceof RangeError)) throw err;
        return asText(memo);
    }
};

module.exports = { memoHtml };
