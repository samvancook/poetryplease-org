import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_CONTEST_PROMO_LINES, activeContestPromoLines, appendContestPromos, contestPromoLines,
  publicContestPromoLines, validateContestPromoLines } from "./contest-promos.js";
import { renderContestNotificationHtml } from "./contest-invite-series.js";

const lines = DEFAULT_CONTEST_PROMO_LINES;

test("defaults until staff save a list; a saved empty list shows nothing", () => {
  assert.equal(contestPromoLines(null), DEFAULT_CONTEST_PROMO_LINES);
  assert.deepEqual(contestPromoLines({ lines: [] }), []);
});

test("the chapbook line turns itself off after January 4, 2027 Central", () => {
  const before = Date.parse("2027-01-04T23:00:00-06:00");
  const after = Date.parse("2027-01-05T00:00:00-06:00");
  assert.deepEqual(activeContestPromoLines(lines, "emails", before).map((r) => r.id), ["other-submissions", "chapbook-2026"]);
  assert.deepEqual(activeContestPromoLines(lines, "emails", after).map((r) => r.id), ["other-submissions"]);
});

test("places and the on/off switch are respected", () => {
  const custom = validateContestPromoLines([
    { text: "A.", url: "https://a.example/", places: ["thankYou"] },
    { text: "B.", url: "https://b.example/", places: ["thankYou", "emails"], enabled: false },
  ]);
  assert.deepEqual(activeContestPromoLines(custom, "thankYou").map((r) => r.text), ["A."]);
  assert.deepEqual(activeContestPromoLines(custom, "emails"), []);
  const pub = publicContestPromoLines(custom);
  assert.equal(pub.thankYou.length, 1);
  assert.equal(pub.emails, undefined);
});

test("validation rejects bad links and too many lines", () => {
  assert.equal(validateContestPromoLines([{ text: "x", url: "javascript:alert(1)" }]), null);
  assert.equal(validateContestPromoLines([{ text: "", url: "https://a.example/" }]), null);
  assert.equal(validateContestPromoLines(Array.from({ length: 9 }, (_, i) => ({ text: "x", url: "https://a.example/" + i }))), null);
});

test("email lines go before the sign-off and are not repeated", () => {
  const body = "Hello,\n\nThe contest is open.\n\nThe Button Poetry Team";
  const out = appendContestPromos(body, lines);
  assert.match(out, /open\.\n\nCheck out our other submission opportunities: https:\/\/buttonpoetry\.com\/submissions\/\n\nOur 2026 Chapbook Contest is open until January 4\. Check out our Submittable page for more information: https:\/\/buttonpoetry\.submittable\.com\/submit\/370391\/2026-button-poetry-chapbook-contest\n\nThe Button Poetry Team$/);
  const already = "Hi,\n\nOur 2026 Chapbook Contest is open until January 4. Check out our Submittable page: https://buttonpoetry.submittable.com/submit\n\nAll the Best,\nThe Poetry, Please team";
  const once = appendContestPromos(already, lines);
  assert.equal(once.match(/Chapbook/g).length, 1);
  assert.match(once, /other submission opportunities/);
  assert.equal(appendContestPromos(body, []), body);
});

test("HTML email turns promo lines into links", () => {
  const body = appendContestPromos("Hello,\n\nOpen now.\n\nThe Button Poetry Team", lines);
  const html = renderContestNotificationHtml(body, "", lines);
  assert.match(html, /<a href="https:\/\/buttonpoetry\.com\/submissions\/"[^>]*>Check out our other submission opportunities\.<\/a>/);
  assert.match(html, />Check out our Submittable page for more information<\/a>/);
});
