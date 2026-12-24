"use strict";

const assert = require("assert");
const { describe, it } = require("node:test");
const { memoHtml } = require("../../app/memo-html");

describe("Memo formatting", () => {
    [
        ["a heading", "# Title", "<h1>Title</h1>"],
        ["a line break", "a  \nb", "<p>a<br />b</p>"],
        ["a quotation", "> a", "<blockquote>\n<p>a</p>\n</blockquote>"],
        ["a task list as text", "- [x] done", "<ul>\n<li>[x] done</li>\n</ul>"],
        ["a code block", "    a <b>", "<pre><code>a &lt;b&gt;\n</code></pre>"],
        ["a picture", "![a](http://x.test/a.png)", "<p><img src=\"http://x.test/a.png\" alt=\"a\" /></p>"],
        ["a link inside of the site", "[a](/memos)", "<p><a href=\"/memos\">a</a></p>"],
        ["Markdown between HTML tags", "<b>**a**</b>", "<p>&lt;b&gt;<strong>a</strong>&lt;/b&gt;</p>"]
    ].forEach(([name, memo, expected]) => {
        it(`formats ${name}`, () => assert.strictEqual(memoHtml(memo).trim(), expected));
    });

    [
        "<script>alert(1)</script>",
        "<img src=x onerror=alert(1)>",
        "text <svg/onload=alert(1)> text",
        "<div>\n\n<iframe src=\"javascript:alert(1)\">\n\n</div>",
        "<!-- --!><img src=x onerror=alert(1)>",
        "<style>* { display: none }</style>",
        "[a](javascript:alert(1))",
        "[a](JaVaScRiPt:alert(1))",
        "[a](java&#115;cript:alert(1))",
        "[a](java&#x0A;script:alert(1))",
        "[a](<&#1;javascript:alert(1)>)",
        "[a](vbscript:run)",
        "[a](data:text/html,<script>alert(1)</script>)",
        "[a][1]\n\n[1]: javascript:alert(1)",
        "<javascript:alert(1)>",
        "![a](javascript:alert(1))",
        "![\" onerror=\"alert(1)](x)",
        "[a](http://x.test/\"onmouseover=\"alert(1))",
        "[a](/x '\" onmouseover=\"alert(1)')",
        "```\"><img/src=x/onerror=alert(1)>\ncode\n```",
        "a|b\n-|-\n<img src=x onerror=alert(1)>|[a](javascript:alert(1))"
    ].forEach((memo) => {
        it(`shows no active content for ${JSON.stringify(memo)}`, () => {
            // Every tag of the result with its attributes; text is escaped and therefore no tag
            const tags = memoHtml(memo).match(/<[^>]*>/g) || [];
            tags.forEach((tag) => {
                assert.match(tag, /^<\/?(a|p|pre|code|img|table|thead|tbody|tr|td|th)[ >]/);
                assert.match(tag, /^<[^ ]+( (href|src|alt|title|class)="[^"]*")*( \/>|>)?$/);
                assert.doesNotMatch(tag, /(href|src)="[^"]*(script|data):/i);
            });
        });
    });

    it("shows a memo that is nested too deeply as text", () => {
        assert.strictEqual(memoHtml(`${">".repeat(9000)}<b a="1" c='2'>&amp;`).replace(/^(&#62;)+/, ""),
            "&#60;b a=&#34;1&#34; c=&#39;2&#39;&#62;&#38;amp;");
    });

    it("shows a memo of more than 10,000 characters as text", () => {
        assert.match(memoHtml("**a** ".repeat(1666)), /^<p><strong>a<\/strong> /);
        assert.match(memoHtml("**a** ".repeat(1667)), /^\*\*a\*\* /);
        assert.match(memoHtml("a\nb\r\n<br>".repeat(1112)), /^a<br \/>b<br \/>&#60;br&#62;a<br \/>/);
    });

    it("shows a memo with too many table cells as text", () => {
        const table = (columns, rows) => `${"a|".repeat(columns)}\n${"-|".repeat(columns)}\n${"x\n".repeat(rows)}`;
        const wide = table(1200, 2400);
        assert.match(memoHtml(table(5, 20)), /<table>/);
        [
            wide,
            table(90, 105),
            // Also below other text, in a quote and in a list
            `text\n\n${wide}`,
            `> ${table(1200, 1200).replace(/\n/g, "\n> ")}`,
            `- ${table(1200, 1200).replace(/\n/g, "\n  ")}`,
            // Many tables, each of them below the limit
            `- ${table(30, 60).replace(/\n/g, "\n  ")}\n\n`.repeat(20)
        ].forEach((memo) => {
            assert.ok(memo.length <= 10000, `${memo.length} characters`);
            assert.doesNotMatch(memoHtml(memo), /<table>/);
        });
        // Text after a table does not count
        assert.match(memoHtml(`${table(4, 1)}\n${"text\n".repeat(1900)}`), /<table>/);
        // The limit is for one memo, not for all of them
        assert.match(memoHtml(table(5, 20)), /<table>/);
    });

    it("lets a code block have the class of its language only", () => {
        assert.match(memoHtml("```js\n1\n```"), /<code class="language-js">/);
        assert.match(memoHtml("```a&#32;navbar-fixed-top\n1\n```"), /<code class="language-a">/);
    });

    [
        "a\n\n", "a|b\n\n", "a\n# b\n", "a|b\n-|-\n1|2\n\n", "-|-\n", "a|b|c\n-|-\n", "![", "a|-**", "[*a"
    ].forEach((part) => {
        [10000, 100000].forEach((length) => {
            it(`formats ${length} characters of ${JSON.stringify(part)} in a short time`, () => {
                const start = Date.now();
                memoHtml(part.repeat(length / part.length));
                assert.ok(Date.now() - start < 4000, `${Date.now() - start} ms`);
            });
        });
    });
});
