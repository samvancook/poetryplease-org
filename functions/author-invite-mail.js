const MANDRILL_SEND_URL = "https://mandrillapp.com/api/1.0/messages/send";

// Author mail (repair notices) comes from Sam; a reply goes to Sam and Saff only, not support (Sam, 9 Dec 2026).
export const AUTHOR_MAIL_IDENTITY = Object.freeze({
  fromEmail: "sam@buttonpoetry.com",
  fromName: "Button Poetry",
  replyTo: "sam@buttonpoetry.com, sdrayton@buttonpoetry.com",
});

// Author invites come from Saff (Saff and Sam, 9 Dec 2026).
export const AUTHOR_INVITE_IDENTITY = Object.freeze({
  fromEmail: "sdrayton@buttonpoetry.com",
  fromName: "Saff Drayton, Button Poetry",
  // Sam is copied on every invite, and replies go to Saff and Sam only, not support (Sam, 9 Dec 2026).
  replyTo: "sdrayton@buttonpoetry.com, sam@buttonpoetry.com",
  bccAddress: "sam@buttonpoetry.com",
  signer: "Saff",
});

const AUTHOR_INVITE_TEST_COOLDOWN_MS = 60 * 1000;

// The Sam-only test invite can be re-sent, but not twice within a minute (double clicks, retries).
export function authorInviteTestCanResend(status, lastAttemptMs, nowMs) {
  if (!["sending", "sent", "uncertain"].includes(status)) return true;
  return nowMs - (Number(lastAttemptMs) || 0) >= AUTHOR_INVITE_TEST_COOLDOWN_MS;
}

// Today's vote button names. If the top button is renamed (Love vs Moved Me is undecided), change it here.
export const AUTHOR_VOTE_LABELS = Object.freeze({ top: "Moved Me", like: "Like", meh: "Meh", dislike: "Dislike" });

export function buildAuthorInviteMessage({ name, email, inviteUrl, expiresAt, bookTitle = "", helpUrl = "", testOnly = false, intendedFor = "" }) {
  if (!testOnly && (!bookTitle || !helpUrl)) throw new Error("author_invite_book_and_help_required");
  const labels = AUTHOR_VOTE_LABELS;
  const book = bookTitle || "your book";
  const subject = `${testOnly ? "[TEST] " : ""}Help choose how we share ${book}`;
  const text = [
    name ? `Hi ${name},` : "Hello,",
    "",
    ...(testOnly ? [
      `This is a test of the author invitation${intendedFor ? `, exactly as ${intendedFor} would get it` : ""}. Signed in with a staff account, its link opens ${intendedFor || "the author"}'s view as a staff preview. It can't set up an author account.`,
      "",
    ] : []),
    `We've built a tool called Poetry Please. In it you can see the quote graphics, photos and excerpts our team has made from ${book}, and tell us which ones you want us to use. Your votes count more than anyone else's. They shape what we post, promote and make next.`,
    "",
    "We keep up strong promotion well past a year after a book comes out, and this is what we'll use for it. We also have a couple of other surprises in store that we'll roll out in the coming months.",
    "",
    "It takes a few minutes, and you don't have to get through everything.",
    "",
    "Start with the quote images, and the photos of the book if it has any. For each one, choose:",
    `- ${labels.top}: a favorite. We'll feature it more, in more places.`,
    `- ${labels.like}: you're happy for us to use it.`,
    `- ${labels.meh}: no strong feeling either way.`,
    `- ${labels.dislike}: please don't use it. Our team will see that.`,
    "",
    "Then, if you have time, do the same for excerpts from the book.",
    "",
    "Open your invitation (this link is just for you):",
    inviteUrl,
    "",
    `Sign in with this email address (${email}). You can use Google, or choose Create an Account and set a password. If you're already signed in to Google with a different account, sign out first. The link works until ${expiresAt}. Please don't forward it.`,
    "",
    ...(helpUrl ? ["Your book's help page has a short walkthrough and a preview:", helpUrl, ""] : []),
    "Something look wrong, like an early draft of a poem or formatting you'd change? Tap Flag issue on that item and tell us what's wrong, and we'll fix or remake it.",
    "",
    "Thank you,",
    AUTHOR_INVITE_IDENTITY.signer,
    "Button Poetry",
  ].join("\n");
  return { subject, text };
}

export function buildAuthorRepairMessage({ name, title, book, reviewUrl, hadEarlierVote = false }) {
  if (!reviewUrl?.startsWith("https://poetryplease.org/app?item=")) throw new Error("invalid_repair_review_url");
  return {
    subject: "Poetry Please: an updated graphic for your review",
    text: [
      name ? `Hi ${name},` : "Hello,", "",
      `We've updated ${title ? `“${title}”` : "a graphic"}${book ? ` from ${book}` : ""}.`, "",
      "If you'd like, take another look and tell us what you think of this version.",
      hadEarlierVote
        ? "Your earlier vote stays in the history. This updated version is open for a fresh vote."
        : "You can give the updated version a vote in Poetry Please.", "",
      "Review the updated item:", reviewUrl, "",
      "Sign in with the email address that received this message.", "",
      "If you'd like another adjustment, tap Flag issue on it and tell us what to change.", "",
      "Button Poetry Team",
    ].join("\n"),
  };
}

// One email per author listing every accepted fix waiting for them. A single fix keeps the original wording.
export function buildAuthorUpdateMessage({ name, items }) {
  if (!Array.isArray(items) || !items.length) throw new Error("author_update_has_no_items");
  for (const item of items) {
    if (!item.reviewUrl?.startsWith("https://poetryplease.org/app?item=")) throw new Error("invalid_repair_review_url");
  }
  if (items.length === 1) {
    const [item] = items;
    return buildAuthorRepairMessage({ name, title: item.title, book: item.book, reviewUrl: item.reviewUrl, hadEarlierVote: item.hadEarlierVote });
  }
  const books = [...new Set(items.map((item) => item.book).filter(Boolean))];
  const oneBook = books.length === 1 && items.every((item) => item.book === books[0]);
  const groups = oneBook ? [[books[0], items]] : [...items.reduce((map, item) => {
    const book = item.book || "";
    map.set(book, [...(map.get(book) || []), item]);
    return map;
  }, new Map())];
  const lines = groups.flatMap(([book, group], index) => [
    ...(!oneBook ? [...(index ? [""] : []), book ? `From ${book}:` : "Other pieces:"] : []),
    ...group.flatMap((item) => [`- ${item.title ? `“${item.title}”` : "An updated graphic"}`, `  ${item.reviewUrl}`]),
  ]);
  const anyEarlierVote = items.some((item) => item.hadEarlierVote);
  return {
    subject: `Poetry Please: ${items.length} updated pieces${oneBook ? ` from ${books[0]}` : ""} for your review`,
    text: [
      name ? `Hi ${name},` : "Hello,", "",
      `We've updated ${items.length} pieces${oneBook ? ` from ${books[0]}` : ""}. If you'd like, take another look and tell us what you think of the new versions.`, "",
      ...lines, "",
      anyEarlierVote
        ? "Where you voted before, your earlier vote stays in the history. Each updated version is open for a fresh vote."
        : "Each updated version is open for your vote in Poetry Please.", "",
      "Sign in with the email address that received this message.", "",
      "If you'd like another adjustment to any of them, tap Flag issue on that item and tell us what to change.", "",
      "Button Poetry Team",
    ].join("\n"),
  };
}

// Suggested time per poem for each contest pass (Sam, Dec 15 2026). The low end comes from
// measured vote gaps across the Fall, November and December contests; the high end is twice
// that, and readers should average somewhere in between.
export const CONTEST_SECONDS_PER_POEM = {
  preliminary: 15,
  additional: 20,
  spotcheck: 15,
  finalist: 30,
  finalistNote: 90,
};

function roundUpMinutes(seconds) {
  const minutes = Math.max(1, Math.ceil(seconds / 60));
  return minutes <= 10 ? minutes : Math.ceil(minutes / 5) * 5;
}

function secondsPhrase(seconds) {
  const minutes = seconds / 60;
  return Number.isInteger(minutes) ? `${minutes}` : minutes.toFixed(1).replace(/\.5$/, "½").replace(/^0½$/, "½");
}

export function contestTimeLine(lowSeconds, count, { noteSeconds = 0 } = {}) {
  const highSeconds = lowSeconds * 2;
  const unit = highSeconds <= 60 ? "seconds" : "minutes";
  const phrase = (seconds) => (unit === "seconds" ? `${seconds}` : secondsPhrase(seconds));
  const parts = [`Plan on ${phrase(lowSeconds)} to ${phrase(highSeconds)} ${unit} a poem`];
  if (Number.isInteger(count) && count > 0) {
    const low = roundUpMinutes(lowSeconds * count);
    const high = roundUpMinutes(highSeconds * count);
    const total = low === high ? `${low} minute${low === 1 ? "" : "s"}` : `${low} to ${high} minutes`;
    parts[0] += `, so about ${total} for ${count === 1 ? "this one" : `these ${count}`}`;
  }
  if (noteSeconds) parts[0] += `, plus ${secondsPhrase(noteSeconds)} to ${secondsPhrase(noteSeconds * 2)} minutes for any poem you write a note on`;
  return `${parts[0]}. Aim to average somewhere in between.`;
}

export function buildContestAssignmentMessage({ programName, view, reviewUrl, assignmentCount, addedCount, remainingCount, preliminaryCount, additionalCount }) {
  const label = {
    assigned: "review assignment",
    spotcheck: "spot check",
    finalist: "finalist pass",
  }[view];
  if (!label || !programName || !reviewUrl) throw new Error("invalid_contest_assignment_message");
  const instructions = [];
  if (view === "assigned") {
    if (preliminaryCount > 0) {
      instructions.push(`Initial reads — ${preliminaryCount} poems. Read each poem and vote Yes, Maybe, or No to help decide which pieces move forward. ${contestTimeLine(CONTEST_SECONDS_PER_POEM.preliminary, preliminaryCount)}`);
    }
    if (additionalCount > 0) {
      instructions.push(`Additional reads — ${additionalCount} poems. These need another opinion after their first three reviews. Vote Yes, Maybe, or No. A poem becomes available once its first three reviews are finished. ${contestTimeLine(CONTEST_SECONDS_PER_POEM.additional, additionalCount)}`);
    }
    if (!instructions.length) instructions.push(`Read each poem and vote Yes, Maybe, or No. Your queue shows the poems available for your review. ${contestTimeLine(CONTEST_SECONDS_PER_POEM.preliminary)}`);
  }
  if (view === "spotcheck") {
    instructions.push(`This is a random sample of poems that received three No votes. Give each a fresh read and vote Yes, Maybe, or No. Your responses help us check whether that group needs more attention before archiving. ${contestTimeLine(CONTEST_SECONDS_PER_POEM.spotcheck, Number.isInteger(additionalCount) && additionalCount > 0 ? additionalCount : remainingCount)}`);
  }
  if (view === "finalist") {
    instructions.push(`Help us find the winners’ circle. Read each poem and choose Champion for a favorite you want to champion, Possible for one worth keeping in consideration, or Pass. You can add a short note with your choice. ${contestTimeLine(CONTEST_SECONDS_PER_POEM.finalist, remainingCount, { noteSeconds: CONTEST_SECONDS_PER_POEM.finalistNote })}`);
  }
  return {
    subject: `Poetry Please: your ${label} for ${programName}`,
    text: [
      "Hi,",
      "",
      `Your ${label} for ${programName} is ready.`,
      ...(Number.isInteger(addedCount) ? ["", `${addedCount} new read${addedCount === 1 ? "" : "s"} added.`] : []),
      ...(Number.isInteger(remainingCount) ? ["", `You now have ${remainingCount} read${remainingCount === 1 ? "" : "s"} remaining. Completed reads are excluded. Open your queue below to review them.`] : []),
      "",
      ...instructions.flatMap((text) => [text, ""]),
      "Open your review queue:",
      reviewUrl,
      "",
      "Sign in with the Button Poetry email address that received this message. Add any notes before voting so they save with your choice.",
      "",
      "Questions? Reply to this email.",
      "",
      "Button Poetry",
    ].join("\n"),
  };
}

export async function sendAuthorInviteWithMandrill({ apiKey, email, message, tag = "poetry-please-author-invite", fromEmail = AUTHOR_MAIL_IDENTITY.fromEmail, fromName = AUTHOR_MAIL_IDENTITY.fromName, replyTo = AUTHOR_MAIL_IDENTITY.replyTo, bccAddress = "", trackClicks = false, extraHeaders = {}, fetchImpl = fetch }) {
  if (!apiKey) throw new Error("mandrill_key_missing");
  const response = await fetchImpl(MANDRILL_SEND_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      key: apiKey,
      message: {
        from_email: fromEmail,
        from_name: fromName,
        headers: { "Reply-To": replyTo, ...extraHeaders },
        to: [{ email, type: "to" }],
        ...(bccAddress && bccAddress !== email ? { bcc_address: bccAddress } : {}),
        subject: message.subject,
        text: message.text,
        ...(message.html ? { html: message.html } : {}),
        track_opens: false,
        track_clicks: trackClicks,
        tags: [tag],
      },
    }),
    signal: AbortSignal.timeout(15000),
  });
  const result = await response.json();
  const delivery = Array.isArray(result) ? result.find((item) => item.email === email) : null;
  if (!response.ok || !delivery || !["sent", "queued"].includes(delivery.status)) {
    throw new Error("mandrill_send_failed");
  }
  return { status: delivery.status, messageId: delivery._id || "" };
}
