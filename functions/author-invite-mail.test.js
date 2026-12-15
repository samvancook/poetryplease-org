import assert from "node:assert/strict";
import test from "node:test";
import { AUTHOR_INVITE_IDENTITY, AUTHOR_MAIL_IDENTITY,authorInviteTestCanResend, buildAuthorInviteMessage, buildContestAssignmentMessage, contestTimeLine, sendAuthorInviteWithMandrill } from "./author-invite-mail.js";

test("controlled invite explains review actions and cannot be mistaken for a claimable invitation", () => {
  const message = buildAuthorInviteMessage({
    name: "Sam", email: "sam@buttonpoetry.com",
    inviteUrl: "https://poetryplease.org/app?authorInvite=private-test-token",
    expiresAt: "October 21, 2026", testOnly: true,
  });
  assert.match(message.subject, /^\[TEST\]/);
  assert.match(message.text, /quote images, and the photos of the book if it has any/);
  assert.match(message.text, /Moved Me: a favorite/);
  assert.match(message.text, /Like: /);
  assert.match(message.text, /Meh: /);
  assert.match(message.text, /Dislike: please don't use it/);
  assert.match(message.text, /excerpts/);
  assert.match(message.text, /early draft of a poem/);
  assert.match(message.text, /sign out first/);
  assert.doesNotMatch(message.text, /\bQI\b|\bINT\b|\bEXC\b|Edit profile|My content/);
  assert.match(message.text, /can't set up an author account/);
  assert.match(message.text, /private-test-token/);
});

test("a test of one author's invite names who it is for and keeps their book", () => {
  const message = buildAuthorInviteMessage({
    name: "Matt", email: "sam@buttonpoetry.com", bookTitle: "Roads", intendedFor: "Matt Mason",
    helpUrl: "https://buttonpoetry.com/poetryplease/author-help/?book=Roads",
    inviteUrl: "https://poetryplease.org/app?authorInvite=private-test-token", expiresAt: "October 22, 2026", testOnly: true,
  });
  assert.equal(message.subject, "[TEST] Help choose how we share Roads");
  assert.match(message.text, /exactly as Matt Mason would get it/);
  assert.match(message.text, /^Hi Matt,/);
});

test("real author invite includes claim link and book-specific help", () => {
  const message = buildAuthorInviteMessage({
    name: "Matt", email: "matt@example.com", bookTitle: "Roads",
    helpUrl: "https://buttonpoetry.com/poetryplease/author-help/?book=Roads",
    inviteUrl: "https://poetryplease.org/app?authorInvite=private-token", expiresAt: "October 22, 2026",
  });
  assert.equal(message.subject, "Help choose how we share Roads");
  assert.match(message.text, /from Roads/);
  assert.match(message.text, /author-help\/\?book=Roads/);
  assert.match(message.text, /private-token/);
  assert.match(message.text, /matt@example\.com/);
  assert.doesNotMatch(message.text, /test of the author invitation/);
});

test("contest assignment notice links to its specific queue", () => {
  const message = buildContestAssignmentMessage({
    programName: "Poetry Contest", view: "spotcheck",
    reviewUrl: "https://poetryplease.org/contest-review.html?program=contest-1&view=spotcheck",
  });
  assert.match(message.subject, /spot check/);
  assert.match(message.text, /view=spotcheck/);
});

test("contest assignment emails give a time range per poem and for the list", () => {
  const prelims = buildContestAssignmentMessage({ programName: "Contest", view: "assigned", reviewUrl: "https://x", preliminaryCount: 100, additionalCount: 12 });
  assert.match(prelims.text, /Plan on 15 to 30 seconds a poem, so about 25 to 50 minutes for these 100\. Aim to average somewhere in between\./);
  assert.match(prelims.text, /Plan on 20 to 40 seconds a poem, so about 4 to 8 minutes for these 12\./);
  const spot = buildContestAssignmentMessage({ programName: "Contest", view: "spotcheck", reviewUrl: "https://x", additionalCount: 18, remainingCount: 18 });
  assert.match(spot.text, /Plan on 15 to 30 seconds a poem, so about 5 to 9 minutes for these 18\./);
  const finals = buildContestAssignmentMessage({ programName: "Contest", view: "finalist", reviewUrl: "https://x", remainingCount: 30 });
  assert.match(finals.text, /Plan on 30 to 60 seconds a poem, so about 15 to 30 minutes for these 30, plus 1½ to 3 minutes for any poem you write a note on\./);
  assert.equal(contestTimeLine(30, 1), "Plan on 30 to 60 seconds a poem, so about 1 minute for this one. Aim to average somewhere in between.");
  assert.equal(contestTimeLine(15), "Plan on 15 to 30 seconds a poem. Aim to average somewhere in between.");
});

test("Mandrill send uses one recipient and disables invite-link click tracking", async () => {
  let sent;
  const delivery = await sendAuthorInviteWithMandrill({
    apiKey: "test-key", email: "sam@buttonpoetry.com", message: { subject: "Test", text: "Body" },
    fetchImpl: async (_url, options) => {
      sent = JSON.parse(options.body);
      return { ok: true, json: async () => [{ email: "sam@buttonpoetry.com", status: "sent", _id: "message-1" }] };
    },
  });
  assert.deepEqual(sent.message.to, [{ email: "sam@buttonpoetry.com", type: "to" }]);
  assert.equal(sent.message.track_clicks, false);
  assert.equal(delivery.messageId, "message-1");
});

test("Mandrill rejection is not reported as sent", async () => {
  await assert.rejects(sendAuthorInviteWithMandrill({
    apiKey: "test-key", email: "sam@buttonpoetry.com", message: { subject: "Test", text: "Body" },
    fetchImpl: async () => ({ ok: true, json: async () => [{ email: "sam@buttonpoetry.com", status: "rejected" }] }),
  }), /mandrill_send_failed/);
});

test("contest mail passes the selected From name/address and Reply-To to Mandrill", async () => {
  let payload;
  await sendAuthorInviteWithMandrill({
    apiKey: "test-key", email: "reviewer@buttonpoetry.com", message: { subject: "Contest", text: "Review" },
    fromEmail: "no-reply@buttonpoetry.com", fromName: "Button Poetry Contests", replyTo: "support@buttonpoetry.com",
    fetchImpl: async (_url, options) => {
      payload = JSON.parse(options.body);
      return { ok: true, json: async () => [{ email: "reviewer@buttonpoetry.com", status: "queued", _id: "fake-contest" }] };
    },
  });
  assert.equal(payload.message.from_email, "no-reply@buttonpoetry.com");
  assert.equal(payload.message.from_name, "Button Poetry Contests");
  assert.equal(payload.message.headers["Reply-To"], "support@buttonpoetry.com");
});

test("author mail comes from Sam and replies reach both Sam and support", async () => {
  let payload;
  await sendAuthorInviteWithMandrill({
    apiKey: "test-key", email: "author@example.com", message: { subject: "Invite", text: "Body" },
    fetchImpl: async (_url, options) => {
      payload = JSON.parse(options.body);
      return { ok: true, json: async () => [{ email: "author@example.com", status: "sent", _id: "invite-1" }] };
    },
  });
  assert.equal(payload.message.from_email, "sam@buttonpoetry.com");
  assert.equal(payload.message.from_name, AUTHOR_MAIL_IDENTITY.fromName);
  assert.equal(payload.message.headers["Reply-To"], "sam@buttonpoetry.com, sdrayton@buttonpoetry.com");
});

test("author invites come from Saff, copy Sam, and replies reach Saff, Sam and support", async () => {
  let payload;
  const { fromEmail, fromName, replyTo, bccAddress } = AUTHOR_INVITE_IDENTITY;
  await sendAuthorInviteWithMandrill({
    apiKey: "test-key", email: "author@example.com", message: { subject: "Invite", text: "Body" },
    fromEmail, fromName, replyTo, bccAddress,
    fetchImpl: async (_url, options) => {
      payload = JSON.parse(options.body);
      return { ok: true, json: async () => [{ email: "author@example.com", status: "sent", _id: "invite-2" }] };
    },
  });
  assert.equal(payload.message.from_email, "sdrayton@buttonpoetry.com");
  assert.equal(payload.message.bcc_address, "sam@buttonpoetry.com");
  assert.equal(payload.message.headers["Reply-To"], "sdrayton@buttonpoetry.com, sam@buttonpoetry.com");
  const invite = buildAuthorInviteMessage({ name: "Aishatu", email: "author@example.com", bookTitle: "BLACK BOX FLIGHT RECORDER",
    helpUrl: "https://buttonpoetry.com/poetryplease/author-help/", inviteUrl: "https://poetryplease.org/app?authorInvite=x", expiresAt: "December 23, 2026" });
  assert.match(invite.text, /Flag issue/);
  assert.doesNotMatch(invite.text, /reply to this email|support team/i);
  assert.match(invite.text, /Thank you,\nSaff\nButton Poetry$/);
});

test("the Sam-only test invite can be re-sent, but not twice within a minute", () => {
  const now = 1_000_000_000;
  assert.equal(authorInviteTestCanResend(undefined, 0, now), true);
  assert.equal(authorInviteTestCanResend("sent", now - 5_000, now), false);
  assert.equal(authorInviteTestCanResend("sending", now - 5_000, now), false);
  assert.equal(authorInviteTestCanResend("sent", now - 61_000, now), true);
  assert.equal(authorInviteTestCanResend("uncertain", now - 61_000, now), true);
});

test("invite mentions long-tail promotion and upcoming surprises (Sam, 9 Dec)", async () => {
  const { buildAuthorInviteMessage } = await import("./author-invite-mail.js");
  const { text } = buildAuthorInviteMessage({ name: "Daniel", email: "a@example.com", inviteUrl: "https://poetryplease.org/app?authorInvite=x", expiresAt: "Dec 23", bookTitle: "Still Desert", helpUrl: "https://buttonpoetry.com/poetryplease/author-help/" });
  assert.match(text, /strong promotion well past a year after a book comes out/);
  assert.match(text, /couple of other surprises in store/);
});
