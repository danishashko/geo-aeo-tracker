import { test } from "node:test";
import assert from "node:assert/strict";
import { isNearEmpty, pageTitle, plainText } from "./markdown";

// The shape Spicrawl returns for docs.python.org.
const PY = `9\\. Classes — Python 3.15 documentation

   [![Python logo](https://docs.python.org/py.svg)](https://www.python.org/)

### [Table of Contents](https://docs.python.org/3/contents.html)
`;

test("the title is the first line, not the first heading", () => {
  assert.equal(pageTitle(PY), "9. Classes — Python 3.15 documentation");
  assert.equal(pageTitle("Post title\n\n# [My Site](https://a.example/)\n"), "Post title");
});

test("without a title line the first H1 is used, never a link target", () => {
  assert.equal(pageTitle("![QR code](x.png)\n\n# [Real](https://a.example/)\n"), "Real");
  assert.equal(pageTitle("### [Table of Contents](x)\n"), "");
});

test("a page with a few words is near empty; a short article or Japanese text is not", () => {
  assert.equal(isNearEmpty("Shop\n\nLoading, please wait\n"), true);
  assert.equal(isNearEmpty("A long enough page title here\n\n[Home](https://a.example/a/very/long/address)\n"), true);
  assert.equal(isNearEmpty("Example Domain\n\n# Example Domain\n\nThis domain is for use in documentation examples."), false);
  assert.equal(isNearEmpty("題\n\nこれは日本語で書かれた短い記事です。空白はありませんが、内容は十分にあります。読めるはずです。"), false);
});

test("plain text drops link targets and images", () => {
  assert.equal(plainText("## [Docs](https://acme.example/acme) ![acme](a.png)").trim(), "Docs");
});
