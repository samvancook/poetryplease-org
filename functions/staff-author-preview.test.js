import test from "node:test";
import assert from "node:assert/strict";
import { isStaffAuthorPreviewRequest } from "./staff-author-preview.js";

test("staff author preview ignores the staff member's own votes", () => {
  assert.equal(isStaffAuthorPreviewRequest({ authorPreview: "1" }, { author: "Aishatu Ado" }, true), true);
  assert.equal(isStaffAuthorPreviewRequest({ authorPreview: true }, { author: "Aishatu Ado" }, true), true);
});

test("only staff, only with an author, only when asked", () => {
  assert.equal(isStaffAuthorPreviewRequest({ authorPreview: "1" }, { author: "Aishatu Ado" }, false), false);
  assert.equal(isStaffAuthorPreviewRequest({ authorPreview: "1" }, { author: "" }, true), false);
  assert.equal(isStaffAuthorPreviewRequest({}, { author: "Aishatu Ado" }, true), false);
});

import { authorInviteTestDocId } from "./index.js";

test("each author invite gets its own test record", () => {
  assert.notEqual(authorInviteTestDocId("abc123"), authorInviteTestDocId("def456"));
  assert.equal(authorInviteTestDocId("a/b c"), "mandrill-test-abc");
});
