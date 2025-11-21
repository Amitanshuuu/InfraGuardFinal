// Helper utilities for comment-related enrichment.
// TEMP: restored by automation — verify and remove if needed
import { Comment } from '../models/Comment.js';

/**
 * Append comment counts to an array of issue documents (already lean objects).
 * Does not mutate originals; returns new array with `commentCount` per issue.
 * @param {Array<Object>} issues
 * @returns {Promise<Array<Object>>}
 */
export const appendCommentCounts = async (issues) => {
  if (!Array.isArray(issues) || issues.length === 0) {
    return issues;
  }

  const ids = issues.map((i) => i?._id).filter(Boolean);
  if (ids.length === 0) {
    return issues.map((i) => ({ ...i, commentCount: 0 }));
  }

  const counts = await Comment.aggregate([
    { $match: { issueId: { $in: ids } } },
    { $group: { _id: '$issueId', count: { $sum: 1 } } }
  ]);

  const map = counts.reduce((acc, entry) => {
    if (entry?._id) {
      acc.set(entry._id.toString(), entry.count || 0);
    }
    return acc;
  }, new Map());

  return issues.map((issue) => ({
    ...issue,
    commentCount: map.get(issue._id.toString()) ?? 0
  }));
};
