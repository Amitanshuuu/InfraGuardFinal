export const GAMIFICATION_LEVELS = [
  { name: 'Citizen', minPoints: 0 },
  { name: 'Active Reporter', minPoints: 100 },
  { name: 'Community Helper', minPoints: 300 },
  { name: 'Community Hero', minPoints: 700 }
];

export const GAMIFICATION_LEVEL_NAMES = GAMIFICATION_LEVELS.map((entry) => entry.name);

export const POINT_REWARDS = {
  REPORT_ISSUE: 10,
  COMMENT: 5,
  UPVOTE_GIVEN: 1,
  UPVOTE_RECEIVED: 2,
  DOWNVOTE_GIVEN: 0, // No points for downvoting
  DOWNVOTE_RECEIVED: 0 // No penalty for receiving downvotes (keep it positive)
};

export const ACTION_TYPES = {
  REPORT_ISSUE: 'report_issue',
  COMMENT: 'comment',
  UPVOTE_GIVEN: 'upvote_given',
  UPVOTE_RECEIVED: 'upvote_received',
  DOWNVOTE_GIVEN: 'downvote_given',
  DOWNVOTE_RECEIVED: 'downvote_received'
};
