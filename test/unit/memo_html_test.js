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
        assert.strictEqual(memoHtml(`${">".repeat(90000)}<b a="1" c='2'>&amp;`).replace(/^(&#62;)+/, ""),
            "&#60;b a=&#34;1&#34; c=&#39;2&#39;&#62;&#38;amp;");
    });

    it("shows a table with too many cells as text", () => {
        const table = (columns, rows) => `${"a|".repeat(columns)}\n${"-|".repeat(columns)}\n${"x\n".repeat(rows)}`;
        assert.match(memoHtml(table(20, 100)), /<table>/);
        const html = memoHtml(table(2000, 10000));
        assert.doesNotMatch(html, /<table>/);
        assert.ok(html.length < 100000);
        // Also below other text, in a quote and in a list
        [`text\n\n${table(2000, 10000)}`, `> ${table(2000, 10000).replace(/\n/g, "\n> ")}`,
            `- ${table(2000, 10000).replace(/\n/g, "\n  ")}`
        ].forEach((memo) => assert.ok(memoHtml(memo).length < 200000));
        // Many tables, each of them below the limit
        const item = `- ${table(57, 170).replace(/\n/g, "\n  ")}\n\n`;
        assert.ok(memoHtml(item.repeat(100)).length < 400000);
        // The limit is for one memo, not for all of them
        assert.match(memoHtml(table(20, 100)), /<table>/);
    });

    it("lets a code block have the class of its language only", () => {
        assert.match(memoHtml("```js\n1\n```"), /<code class="language-js">/);
        assert.match(memoHtml("```a&#32;navbar-fixed-top\n1\n```"), /<code class="language-a">/);
    });

    it("formats a long memo of open brackets in a short time", () => {
        const start = Date.now();
        memoHtml("![".repeat(20000));
        assert.ok(Date.now() - start < 1500);
    });
});
