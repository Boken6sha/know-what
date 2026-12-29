import test from "node:test";
import assert from "node:assert/strict";
import { deflateRawSync } from "node:zlib";
import * as E from "../web/ebook.mjs";

/** files: [[name, text or bytes, { stored, locked, size, raw }]] */
function zip(files, front = 0) {
  const parts = [Buffer.alloc(front)], dir = [];
  let at = front;
  for (const [name, data, o = {}] of files) {
    const plain = Buffer.from(data), body = o.stored ? plain : deflateRawSync(plain), n = o.raw ?? Buffer.from(name), head = Buffer.alloc(30), entry = Buffer.alloc(46);
    head.writeUInt32LE(0x04034b50);
    head.writeUInt16LE(n.length, 26);
    entry.writeUInt32LE(0x02014b50);
    entry.writeUInt16LE((o.locked ? 1 : 0) | (o.raw ? 0 : 2048), 8);
    entry.writeUInt16LE(o.stored ? 0 : 8, 10);
    entry.writeUInt32LE(body.length, 20);
    entry.writeUInt32LE(o.size ?? plain.length, 24);
    entry.writeUInt16LE(n.length, 28);
    entry.writeUInt32LE(at - front, 42);
    parts.push(head, n, body);
    dir.push(entry, n);
    at += 30 + n.length + body.length;
  }
  const list = Buffer.concat(dir), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(list.length, 12);
  end.writeUInt32LE(at - front, 16);
  return new Blob([...parts, list, end]);
}
function png(width, height) {
  const b = Buffer.alloc(40);
  b.write("\x89PNG\r\n\x1a\n", "latin1");
  b.write("IHDR", 12);
  b.writeUInt32BE(width, 16);
  b.writeUInt32BE(height, 20);
  return b;
}
const container = (path = "OEBPS/book.opf") => ["META-INF/container.xml", `<?xml version="1.0"?><container xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="${path}" media-type="application/oebps-package+xml"/></rootfiles></container>`];
const opf = ({ meta = "", items = "", spine = "", attrs = "", lang = "en" }) => ["OEBPS/book.opf", `<?xml version="1.0" encoding="utf-8"?><!DOCTYPE package [<!ENTITY x "boom">]>
  <opf:package xmlns:opf="http://www.idpf.org/2007/opf" xmlns:dc="http://purl.org/dc/elements/1.1/"><opf:metadata><dc:title>A &amp; B</dc:title><dc:creator opf:role="aut">Ann Lee</dc:creator><dc:creator opf:role="ill">Drawer</dc:creator><dc:language>${lang}</dc:language>${meta}</opf:metadata>
  <opf:manifest>${items}</opf:manifest><opf:spine ${attrs}>${spine}</opf:spine></opf:package>`];
const item = (id, href, type = "application/xhtml+xml", more = "") => `<opf:item id="${id}" href="${href}" media-type="${type}" ${more}/>`;
const page = (body, head = "", html = "") => `<?xml version="1.0"?><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" ${html}><head><title>no</title>${head}</head>${body.includes("<body") ? body : `<body>${body}</body>`}</html>`;
const long = "It was a long day and nobody said a word. ".repeat(20);
const code = (kind, blob) => E.openFile(kind, blob, "x").then(() => "opened", (e) => e.code);
const show = (n) => typeof n === "string" ? n : `<${n.tag}${Object.entries(n.attrs).map(([k, v]) => ` ${k}="${v}"`).join("")}>${n.kids.map(show).join("")}</${n.tag}>`;
const clean = (body, options) => E.sanitise(E.parseXml(page(body)), options).kids.map(show).join("");

test("ZIP: packed and stored files, something in front, names in any case or escaped", async () => {
  const z = await E.openZip(zip([["a/Ünï.txt", "hello hello hello"], ["b b.txt", "stored", { stored: true }], ["表.txt", "x", { raw: Buffer.from([0x95, 0x5c, 0x2e, 0x74, 0x78, 0x74]) }]], 7));
  assert.deepEqual(z.names, ["a/Ünï.txt", "b b.txt", "表.txt"]);
  const text = async (name) => new TextDecoder().decode(await z.bytes(z.find(name)));
  assert.equal(await text("A/ÜNÏ.TXT"), "hello hello hello");
  assert.equal(await text("b%20b.txt"), "stored");
  assert.equal(new TextDecoder().decode(await z.head(z.find("a/Ünï.txt"), 5)), "hello");
  assert.equal(z.find("nope"), null);
});
test("ZIP: broken, cut off, ZIP64, locked and bombs are refused", async () => {
  const good = zip([["a.png", png(3, 4)]]);
  assert.equal(await code("cbz", new Blob(["no zip at all"])), "broken");
  assert.equal(await code("cbz", new Blob([])), "broken");
  assert.equal(await code("cbz", good.slice(0, good.size - 30)), "broken");
  const big = Buffer.from(await good.arrayBuffer());
  big.writeUInt32LE(0xffffffff, big.length - 6);
  assert.equal(await code("cbz", new Blob([big])), "broken");
  assert.equal(await code("cbz", zip([["a.png", png(3, 4), { locked: true }]])), "drm");
  const lies = await E.openZip(zip([["a", "0".repeat(5e6), { size: 100 }], ["b", "x", { size: 4e9 }]]));
  await assert.rejects(lies.blob(lies.find("a")), { code: "broken" });
  await assert.rejects(lies.blob(lies.find("b")), { code: "broken" });
});
test("only what is needed is read from a Blob", async () => {
  const blob = zip([["1.png", Buffer.concat([png(10, 20), Buffer.alloc(3e6, 1)]), { stored: true }], ["2.png", Buffer.concat([png(30, 20), Buffer.alloc(3e6, 1)]), { stored: true }]]);
  let read = 0;
  const wrap = (b) => new Proxy(b, { getPrototypeOf: () => Blob.prototype, get: (t, k) => k === "slice" ? (...a) => wrap(t.slice(...a)) : k === "arrayBuffer" ? () => { read += t.size; return t.arrayBuffer(); } : typeof t[k] === "function" ? t[k].bind(t) : t[k] });
  const book = await E.openFile("cbz", wrap(blob), "x.cbz");
  assert.deepEqual([book.size(0), book.size(1)], [{ width: 10, height: 20 }, { width: 30, height: 20 }]);
  assert.ok(read < 3e5, `${read}`);
});
test("EPUB 3 with text: order, contents, links, lengths", async () => {
  const book = await E.openFile("epub", zip([["mimetype", "application/epub+zip", { stored: true }], container(), opf({
    items: item("c1", "Text/One%20a.xhtml") + item("c2", "text/two.xhtml") + item("n", "notes.xhtml") + item("nav", "nav.xhtml", undefined, 'properties="nav"') + item("gone", "gone.xhtml"),
    spine: '<opf:itemref idref="c1"/><opf:itemref idref="n" linear="no"/><opf:itemref idref="unknown"/><opf:itemref idref="gone"/><opf:itemref idref="c2"/>' }),
    ["OEBPS/Text/One a.xhtml", page(`<h1>One</h1><p>${long}</p>`)], ["OEBPS/Text/Two.xhtml", page(`<h1>Two</h1><p>${long}${long}</p>`)], ["OEBPS/notes.xhtml", page("<p>Note</p>")],
    ["OEBPS/nav.xhtml", page('<nav epub:type="landmarks"><ol><li><a href="x">no</a></li></ol></nav><nav epub:type="toc"><ol><li><a href="Text/One%20a.xhtml">One</a><ol><li><a href="text/two.xhtml#p%C3%A4">Two <b>b</b></a></li></ol></li><li><a href="http://x.y/">out</a></li></ol></nav>')]]), "file_name.epub");
  assert.deepEqual([book.kind, book.title, book.author, book.language, book.direction, book.vertical, book.count], ["text", "A & B", "Ann Lee", "en", "ltr", false, 3]); // the notes come last
  assert.deepEqual(book.toc, [{ section: 0, anchor: "", title: "One", level: 0 }, { section: 1, anchor: "ebook-pä", title: "Two b", level: 1 }]);
  assert.ok(book.length(1) > book.length(0) && book.length(2) === 4);
  assert.deepEqual(book.resolve("two.xhtml#a", 0), { section: 1, anchor: "ebook-a" });
  assert.deepEqual(book.resolve("#b", 1), { section: 1, anchor: "ebook-b" });
  assert.deepEqual(book.resolve("../notes.xhtml", 0), { section: 2, anchor: "" });
  for (const out of ["https://a.b/c", "javascript:alert(1)", "//a.b/two.xhtml", "../../nothing.xhtml"]) assert.equal(book.resolve(out, 0), null);
  book.close();
  await assert.rejects(book.section(0), { code: "broken" });
});
test("EPUB 2 with NCX, no mimetype, wrong container, another encoding", async () => {
  const latin = Buffer.from(page(`<p>Caf\u00e9 ${long}</p>`).replace("?>", ' encoding="ISO-8859-1"?>'), "latin1");
  const book = await E.openFile("epub", zip([container("wrong.opf"), opf({ items: item("a", "a.html", "text/html") + item("ncx", "toc.ncx", "application/x-dtbncx+xml"), spine: '<opf:itemref idref="a"/>', attrs: 'toc="ncx"' }), ["OEBPS/a.html", latin],
    ["OEBPS/toc.ncx", '<ncx><navMap><navPoint><navLabel><text>Start</text></navLabel><content src="a.html#s"/><navPoint><navLabel><text>In it</text></navLabel><content src="A.html"/></navPoint></navPoint></navMap></ncx>']]), "x");
  assert.deepEqual(book.toc.map((x) => [x.title, x.section, x.anchor, x.level]), [["Start", 0, "ebook-s", 0], ["In it", 0, "", 1]]);
  assert.match(E.decodeMarkup(latin), /Café/);
});
test("no contents: the headings; no spine: the files", async () => {
  const book = await E.openFile("epub", zip([container(), opf({ items: item("a", "a.xhtml") + item("b", "b.xhtml") }), ["OEBPS/a.xhtml", page(`<h2>First <i>one</i></h2>${long}`)], ["OEBPS/b.xhtml", page(`<h1><ruby>漢<rt>kan</rt></ruby>字</h1>${long}`)]]), "x");
  assert.deepEqual(book.toc.map((x) => x.title.replace(/\s/g, "")), ["Firstone", "漢字"]);
  assert.equal(await code("epub", zip([["a.txt", "x"]])), "broken");
});
test("locked books are told apart from locked fonts", async () => {
  const lock = (how, what) => ["META-INF/encryption.xml", `<encryption xmlns:enc="http://www.w3.org/2001/04/xmlenc#"><enc:EncryptedData><enc:EncryptionMethod Algorithm="${how}"/><enc:CipherData><enc:CipherReference URI="${what}"/></enc:CipherData></enc:EncryptedData></encryption>`];
  const book = (...more) => zip([container(), opf({ items: item("a", "a.xhtml"), spine: '<opf:itemref idref="a"/>' }), ["OEBPS/a.xhtml", page(long)], ...more]);
  assert.equal(await code("epub", book(lock("http://www.idpf.org/2008/embedding", "OEBPS/f.otf"))), "opened");
  assert.equal(await code("epub", book(lock("http://ns.adobe.com/pdf/enc#RC", "OEBPS/f.bin"))), "opened");
  assert.equal(await code("epub", book(lock("http://www.w3.org/2001/04/xmlenc#aes128-cbc", "OEBPS/a.xhtml"))), "drm");
  assert.equal(await code("epub", book(["META-INF/sinf.xml", "<sinf/>"])), "drm");
});
const ja = "吾輩は猫である。名前はまだ無い。どこで生れたかとんと見当がつかぬ。".repeat(20);
test("Japanese light novel: vertical by CSS of html, body or a nested import, pages from right to left", async () => {
  const novel = (css, html, { attrs = "", meta = "" } = {}) => E.openFile("epub", zip([container(), opf({ lang: "ja", meta, attrs, items: item("a", "a.xhtml") + item("p", "p.xhtml") + item("css", "s/a.css", "text/css") + item("i", "i.png", "image/png"), spine: '<opf:itemref idref="p"/><opf:itemref idref="a"/>' }),
    ["OEBPS/a.xhtml", page(`<p>${ja}</p>`, '<link rel="stylesheet" href="s/a.css"/>', html)], ["OEBPS/p.xhtml", page('<svg viewBox="0 0 1 1"><image xlink:href="i.png"/></svg>')], ["OEBPS/i.png", png(1200, 1700)], ["OEBPS/s/a.css", '@charset "UTF-8";@import "b.css";'], ["OEBPS/s/b.css", css]]), "x");
  const sheet = "@media print{.vrtl{color:red}} /* .hltr{} */ .hltr{-epub-writing-mode:horizontal-tb} html.vrtl , x{ -webkit-writing-mode: vertical-rl }";
  let b = await novel(sheet, 'class="vrtl"');
  assert.deepEqual([b.kind, b.vertical, b.direction], ["text", true, "rtl"]);
  assert.equal(b.length(0), 200);
  b = await novel(sheet, 'class="hltr"');
  assert.deepEqual([b.vertical, b.direction], [false, "ltr"]);
  b = await novel(sheet, 'class="hltr"', { attrs: 'page-progression-direction="rtl"' });
  assert.deepEqual([b.vertical, b.direction], [false, "rtl"]);
  b = await novel("p{}", "", { attrs: 'page-progression-direction="rtl"' });
  assert.equal(b.vertical, true); // Japanese that turns to the left and says nothing more
  b = await novel("p{}", "", { meta: '<meta name="primary-writing-mode" content="vertical-rl"/>' });
  assert.deepEqual([b.vertical, b.direction], [true, "rtl"]);
});
test("manga EPUB: every picture a page, spread sides, imprint kept", async () => {
  const n = 5, book = await E.openFile("epub", zip([container(), opf({ lang: "ja", attrs: 'page-progression-direction="rtl"', meta: '<meta property="rendition:layout">pre-paginated</meta>',
    items: Array.from({ length: n }, (_, i) => item(`p${i}`, `p${i}.xhtml`) + item(`i${i}`, `i/${i}.png`, "image/png")).join("") + item("nav", "nav.xhtml", undefined, 'properties="nav"') + item("end", "end.xhtml"),
    spine: Array.from({ length: n }, (_, i) => `<opf:itemref idref="p${i}" properties="${["rendition:page-spread-center", "page-spread-right", "page-spread-left"][i] ?? ""}"/>`).join("") + '<opf:itemref idref="end"/>' }),
    ...Array.from({ length: n }, (_, i) => [`OEBPS/p${i}.xhtml`, page(i % 2 ? `<img src="i/${i}.png" alt="long words that do not count"/>` : `<svg:svg xmlns:svg="http://www.w3.org/2000/svg"><svg:image xlink:href="i/${i}.png"/></svg:svg>`)]), ...Array.from({ length: n }, (_, i) => [`OEBPS/i/${i}.png`, png(i === 3 ? 2000 : 1000, 1400)]),
    ["OEBPS/end.xhtml", page("<p>Imprint</p>")], ["OEBPS/nav.xhtml", page('<nav epub:type="toc"><ol><li><a href="p3.xhtml">Chapter 1</a></li></ol></nav>')]]), "x");
  assert.deepEqual([book.kind, book.direction, book.count, book.vertical], ["pages", "rtl", n + 1, undefined]);
  assert.deepEqual([0, 1, 2, 3].map(book.spread), ["center", "right", "left", ""]);
  assert.deepEqual(book.size(3), { width: 2000, height: 1400 });
  assert.equal(book.size(n), null);
  assert.deepEqual(book.toc, [{ title: "Chapter 1", page: 3 }]);
});
test("CBZ: natural order, folders as chapters, junk left out, ComicInfo", async () => {
  const files = [["__MACOSX/1.png", "x"], ["Vol/ch10/1.png", png(1, 1)], ["Vol/ch2/10.png", png(1, 1)], ["Vol/ch2/2.PNG", png(7, 9)], ["Vol/ch2/._2.png", "x"], ["Vol/Thumbs.db", "x"]];
  let book = await E.openFile("cbz", zip(files), "My_Comic 1.cbz");
  assert.deepEqual([book.title, book.direction, book.count], ["My Comic 1", "ltr", 3]);
  assert.deepEqual(book.toc, [{ title: "ch2", page: 0 }, { title: "ch10", page: 2 }]);
  assert.deepEqual(book.size(0), { width: 7, height: 9 });
  book = await E.openFile("cbz", zip([...files, ["ComicInfo.xml", '<ComicInfo><Series>S</Series><Number>3</Number><Writer>W</Writer><Manga>YesAndRightToLeft</Manga><LanguageISO>ja</LanguageISO><Pages><Page Image="1" Bookmark="Two"/></Pages></ComicInfo>']]), "x");
  assert.deepEqual([book.title, book.author, book.direction, book.language, book.toc], ["S 3", "W", "rtl", "ja", [{ title: "Two", page: 1 }]]);
  assert.equal(await code("cbz", zip([["readme.md", "x"]])), "broken");
  assert.deepEqual(["p10", "p2", "b/1", "P1", "a/2"].sort(E.natural), ["P1", "p2", "p10", "a/2", "b/1"]);
});
test("the sanitiser lets nothing through that runs or loads", () => {
  const evil = ['<script>alert(1)</script>', '<svg:script>alert(1)</svg:script>', '<p onclick="alert(1)" style="background:url(http://e.vil/x)" data-href="x" class="a">t</p>', '<a href="javascript:alert(1)">t</a>', '<a href=" java&#10;script:alert(1)">t</a>', '<a href="data:text/html,x" target="_blank">t</a>',
    '<img src="http://e.vil/x.png" onerror="alert(1)"/>', '<img src="data:image/svg+xml;base64,AAAA"/>', '<img src="javascript:alert(1)" srcset="http://e.vil/2x 2x"/>', '<iframe src="http://e.vil/">x</iframe>', '<object data="http://e.vil/x.swf"><p>t</p></object>', '<embed src="x"/>', '<link rel="stylesheet" href="http://e.vil/"/>',
    '<meta http-equiv="refresh" content="0;url=http://e.vil/"/>', '<style>@import "http://e.vil/"</style>', '<form action="http://e.vil/"><input name="a"/><button formaction="javascript:alert(1)">b</button></form>', '<base href="http://e.vil/"/>', '<svg><foreignObject><iframe src="x"/></foreignObject></svg>', '<svg onload="alert(1)"><image href="http://e.vil/x.png"/></svg>',
    '<math><maction actiontype="statusline" xlink:href="javascript:alert(1)">x</maction><mi href="javascript:1" onclick="x">y</mi></math>', '<video src="x" poster="http://e.vil/"/>', '<template><script>x</script></template>', '<x:p xmlns:x="u" onfocus="x" autofocus="" tabindex="1">t</x:p>', '<portal src="x"/>', '<constructor>t</constructor>'];
  const out = clean(evil.join(""), { link: (h) => !/:/.test(h), picture: (h) => E.joinPath("a/b.xhtml", h) && null });
  assert.doesNotMatch(out, /script|alert|e\.vil|onclick|onerror|onload|onfocus|iframe|foreign|refresh|form|javascript|data:|style|target|tabindex|import/i);
  assert.match(out, /<p>t<\/p>/);
  const allowed = /^(id|lang|dir|title|alt|src|svg|width|height|colspan|rowspan|start|type|reversed|value|href|data-(align|tcy|em|i|b|u|caps|break|href|type|gaiji|alone))$/;
  const look = (n) => { if (typeof n === "string") return; if (!n.math) for (const k of Object.keys(n.attrs)) assert.match(k, allowed); n.kids.forEach(look); };
  look(E.sanitise(E.parseXml(page(evil.join("")))));
});
test("the sanitiser keeps what carries meaning", () => {
  const styles = E.styler(E.parseCss("p.c, .z{text-align:center} .it{font-style:italic} p .tcy{-webkit-text-combine:horizontal} .e{-epub-text-emphasis-style:filled circle} .c b{font-weight:normal} .no{display:none} div>.k{font-variant:small-caps} a:hover{font-style:italic} p.c.big{text-align:right}"));
  const o = { styles, link: (h) => h.startsWith("two"), picture: (h) => h === "a.png" ? "x/a.png" : null };
  assert.equal(clean('<p class="c">a<span class="it">b</span><span class="tcy">12</span><span class="e">d</span></p>', o), '<p data-align="center">a<span data-i="">b</span><span data-tcy="">12</span><span data-em="circle">d</span></p>');
  assert.equal(clean('<p class="big c">a</p><div><span class="k">a</span></div><span class="tcy">1</span><p class="no">x</p>', o), '<p data-align="right">a</p><div><span data-caps="">a</span></div>1');
  assert.equal(clean('<center><p style="text-align:center">a</p></center>', o), '<div data-align="center"><p>a</p></div>');
  assert.equal(clean('<a id="x" href="two.html#n" epub:type="noteref">1</a><a name="y">z</a><a href="http://w">w</a>', o), '<a id="ebook-x" data-type="noteref" href="#" data-href="two.html#n">1</a><span id="ebook-y">z</span>w');
  assert.equal(clean('<img src="a.png" alt=" A  b "/><img src="b.png" alt="gone"/><img class="gaiji" src="a.png"/>', o), '<img src="x/a.png" alt="A b"></img>gone<img src="x/a.png" alt="" data-gaiji=""></img>');
  assert.equal(clean("<ruby><rb>漢</rb><rb>字</rb><rt>かん</rt><rt>じ</rt></ruby>", o), "<ruby>漢<rt>かん</rt>字<rt>じ</rt></ruby>");
  assert.equal(clean("<p>日本\n  語 a\n b</p><pre>日\n本</pre>", o), "<p>日本語 a\n b</p><pre>日\n本</pre>");
  assert.equal(clean('<table><tr><td colspan="2" rowspan="9999999">x</td></tr></table><ol start="4" type="a"><li value="7">x</li></ol>', o), '<table><tr><td colspan="2">x</td></tr></table><ol start="4" type="a"><li value="7">x</li></ol>');
});
test("deep and unclosed markup does no harm", () => {
  assert.match(clean("<div>".repeat(20000) + "deep"), /deep/);
  assert.equal(clean("<p>a <b>b <i>c</b> d</p> e < f &nbsp;&bogus; &#x110000;"), "<p>a <b>b <i>c</i></b> d</p> e < f \u00a0&bogus; \ufffd");
  assert.equal(E.parseXml('<!DOCTYPE a [<!ENTITY b "x">]><a>&b;</a>').kids[0].kids[0], "&b;");
  const started = Date.now();
  E.parseXml('<a "'.repeat(20000)); E.scan("<rt>".repeat(20000));
  assert.ok(Date.now() - started < 3000);
});
test("a drawing is shown without scripts, links and foreign things", () => {
  const svg = E.parseXml('<svg viewBox="0 0 9 9" onload="x()"><script>x</script><style>@import "http://e.vil"</style><linearGradient id="g"/><path d="M0 0" fill="url(#g)"/><rect fill="url(http://e.vil/)"/><foreignObject><p>x</p></foreignObject><a href="javascript:1"><path/></a><use xlink:href="#g"/><use href="http://e.vil/#a"/><animate attributeName="href"/><text>a &lt; b</text></svg>').kids[0], out = E.cleanSvg(svg);
  assert.doesNotMatch(out, /script|onload|e\.vil|foreign|animate|import|<a/);
  assert.match(out, /^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" viewBox="0 0 9 9">.*<linearGradient id="g">.*fill="url\(#g\)".*<use href="#g">.*a &lt; b/);
});
test("text encodings", () => {
  const sjis = Buffer.from("8ce994798dcd94b382ce82cd94c582c582a082e9814296bc914f82cd82dc82be96b382a28142", "hex");
  assert.match(E.decodeText(sjis), /る。名前はまだ無い。$/);
  assert.equal(E.decodeText(Buffer.from("\ufeffäb", "utf16le")), "äb");
  assert.equal(E.decodeText(Buffer.from("plain text here", "utf16le")), "plain text here");
  assert.equal(E.decodeText(Buffer.from("schön", "latin1")), "schön");
  assert.equal(E.decodeText(Buffer.from("日本語 é")), "日本語 é");
});
test("Aozora Bunko: ruby, notes, headings, new pages", () => {
  const line = (s) => E.aozoraLine(s).kids.map(show).join("");
  assert.equal(line("彼の｜青い空《あおぞら》と時々《ときどき》泣《な》く"), "彼の<ruby>青い空<rt>あおぞら</rt></ruby>と<ruby>時々<rt>ときどき</rt></ruby><ruby>泣<rt>な</rt></ruby>く");
  assert.equal(line("とても大事［＃「大事」に傍点］だ"), 'とても<span data-em="sesame">大事</span>だ');
  assert.equal(line("第12［＃「12」は縦中横］回［＃丸傍点］今［＃丸傍点終わり］日"), '第<span data-tcy="">12</span>回<span data-em="circle">今</span>日');
  assert.equal(line("時計《とけい》台［＃「時計台」は太字］"), "<b><ruby>時計<rt>とけい</rt></ruby>台</b>");
  assert.equal(line("※［＃ローマ数字1、1-13-21］※［＃「口＋世」、U+546D、1-1］※［＃「てへん＋劣」、第3水準1-84-77］［＃「猫」はママ］"), 'Ⅰ呭<span title="「てへん＋劣」">〓</span>');
  const t = E.parseText(`こころ\n夏目漱石\n\n-------------------------------------------------------\n【テキスト中に現れる記号について】\n《》：ルビ\n-------------------------------------------------------\n\n［＃２字下げ］上　先生と私［＃「上　先生と私」は大見出し］\n　私《わたくし》はその人を常に先生と呼んでいた。\n［＃ここから３字下げ］\n手紙\n［＃ここで字下げ終わり］\n［＃改ページ］\n次のページです。\n［＃地付き］終\n底本：「こころ」`, "a.txt");
  assert.deepEqual([t.title, t.author, t.language, t.vertical, t.sections.length], ["こころ", "夏目漱石", "ja", true, 3]);
  assert.deepEqual(t.toc, [{ title: "上　先生と私", section: 0, anchor: "ebook-h0", level: 0 }]);
  const all = t.sections.flatMap((s) => s.kids).map(show).join("");
  assert.match(all, /<h2 data-indent="2" id="ebook-h0">.*<p data-indent="3">手紙<\/p>.*<p data-align="right">終<\/p>/);
  assert.doesNotMatch(all, /［＃|記号について|《/);
});
test("plain text: hard-wrapped lines are joined, chapters found, long texts cut", async () => {
  const para = "This is a line of a book that somebody cut by hand at column\nseventy, as Project Gutenberg does it with all the texts that\nit has.\n\n";
  const t = E.parseText(`Title: The Book\nAuthor: Somebody\n\nCHAPTER I. Start\n\n${para.repeat(5)}Chapter 2\n\n${para.repeat(400)}`, "x.txt");
  assert.deepEqual([t.title, t.author, t.vertical, t.toc.map((x) => x.title)], ["The Book", "Somebody", false, ["CHAPTER I. Start", "Chapter 2"]]);
  assert.ok(t.sections.length > 2 && t.sections.every((s) => s.chars < 41000));
  assert.match(show(t.sections[1].kids[1]), /column seventy/);
  const d = await E.describe("txt", new Blob([para.repeat(400)]), "a_b.txt");
  assert.deepEqual([d.title, d.cover, d.direction, d.pages > 20], ["a b", null, "ltr", true]);
  assert.equal((await E.openFile("cbz", zip([["kokoro.txt", "これは本です。".repeat(9)]]), "x.zip")).kind, "text");
});
test("sizes of pictures from their first bytes", () => {
  const jpeg = (turn) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe1, 0, 34]), Buffer.from("Exif\0\0II*\0\x08\0\0\0\x01\0\x12\x01\x03\0\x01\0\0\0", "latin1"), Buffer.from([turn, 0, 0, 0, 0, 0, 0, 0]), Buffer.from([0xff, 0xc0, 0, 17, 8, 0, 50, 0, 80, 3, 1, 0x22, 0])]);
  assert.deepEqual(E.pictureSize(jpeg(1)), { width: 80, height: 50 });
  assert.deepEqual(E.pictureSize(jpeg(6)), { width: 50, height: 80 });
  assert.equal(E.pictureSize(jpeg(1).subarray(0, 20)), null);
  assert.equal(E.pictureType(Buffer.from("<html>")), null);
});
