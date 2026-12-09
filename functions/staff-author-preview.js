// Staff author preview (Author Toolkit, 9 Dec 2026): a team/admin member previewing an
// author sees the author's whole queue, not one filtered by their own earlier votes.
export function isStaffAuthorPreviewRequest(body, filters, isStaff) {
  return !!isStaff && !!filters?.author && ["1", "true", true].includes(body?.authorPreview);
}
