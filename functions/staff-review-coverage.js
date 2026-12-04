// Coverage summary for Staff review priorities (Sam, 4 Dec 2026: "improve the ability to see what coverage we
// need"). One row per lane and, under it, one row per book: pieces still under their vote target, how many of
// those have no votes yet, the votes still needed, how many of those are already waiting in someone's assigned
// reads, and how many nobody holds yet.
//
// rows: the open pieces of one lane, each { book, votes, needed, pending } where needed = target - votes and
// pending = open assigned reads already waiting on that piece.

function tally(rows) {
  const out = { open: rows.length, noVotes: 0, oneOrTwo: 0, threeOrMore: 0, votesNeeded: 0, assigned: 0, notAssigned: 0 };
  for (const row of rows) {
    const votes = Number(row.votes) || 0;
    if (votes === 0) out.noVotes += 1;
    else if (votes <= 2) out.oneOrTwo += 1;
    else out.threeOrMore += 1;
    const needed = Math.max(0, Number(row.needed) || 0);
    const held = Math.min(needed, Math.max(0, Number(row.pending) || 0));
    out.votesNeeded += needed;
    out.assigned += held;
    out.notAssigned += needed - held;
  }
  return out;
}

export function summarizeLaneCoverage(rows = []) {
  const byBook = new Map();
  for (const row of rows) {
    const book = String(row.book || "").trim() || "(no book)";
    if (!byBook.has(book)) byBook.set(book, []);
    byBook.get(book).push(row);
  }
  const books = [...byBook].map(([book, bookRows]) => ({ book, ...tally(bookRows) }))
    .sort((a, b) => b.notAssigned - a.notAssigned || b.votesNeeded - a.votesNeeded || a.book.localeCompare(b.book));
  return { ...tally(rows), books };
}
