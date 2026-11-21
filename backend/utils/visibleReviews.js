/** Reviews that may appear on the public widget, trust page, and store stats. */
export function visibleReviewClause(extra = {}) {
  return {
    isDeleted: { $ne: true },
    source: { $nin: ['google_preview'] },
    comment: { $not: /^\[Preview\]/ },
    ...extra,
  };
}
