import { GAMIFICATION_LEVELS, POINT_REWARDS, ACTION_TYPES } from '../constants/gamification.js';
import { User } from '../models/User.js';

const clampPoints = (points) => Math.max(0, Math.round(points));

export const determineLevelForPoints = (points = 0) => {
  const normalized = clampPoints(points);
  const sortedLevels = [...GAMIFICATION_LEVELS].sort((a, b) => a.minPoints - b.minPoints);

  let current = sortedLevels[0] ?? { name: 'Citizen', minPoints: 0 };

  for (const level of sortedLevels) {
    if (normalized >= level.minPoints) {
      current = level;
    } else {
      break;
    }
  }

  return current.name;
};

export const getNextLevelDefinition = (points = 0) => {
  const normalized = clampPoints(points);
  const sortedLevels = [...GAMIFICATION_LEVELS].sort((a, b) => a.minPoints - b.minPoints);

  for (let index = 0; index < sortedLevels.length; index += 1) {
    const level = sortedLevels[index];
    const next = sortedLevels[index + 1];

    if (normalized >= level.minPoints) {
      if (!next) {
        return null;
      }

      if (normalized < next.minPoints) {
        return next;
      }
    }
  }

  return null;
};

export const buildGamificationSummary = (points = 0) => {
  const normalized = clampPoints(points);
  const levelName = determineLevelForPoints(normalized);
  const sortedLevels = [...GAMIFICATION_LEVELS].sort((a, b) => a.minPoints - b.minPoints);
  const currentLevelDefinition = sortedLevels.find((entry) => entry.name === levelName) ?? sortedLevels[0];
  const nextLevel = getNextLevelDefinition(normalized);

  const currentFloor = currentLevelDefinition?.minPoints ?? 0;
  const nextFloor = nextLevel?.minPoints ?? null;

  const progressRange = nextFloor !== null ? nextFloor - currentFloor : null;
  const progressWithinRange = normalized - currentFloor;

  const progressPercentage = progressRange
    ? Math.min(100, Math.max(0, Math.round((progressWithinRange / progressRange) * 100)))
    : 100;

  const pointsToNext = nextFloor !== null ? Math.max(0, nextFloor - normalized) : 0;

  return {
    points: normalized,
    level: levelName,
    currentLevelMinPoints: currentFloor,
    nextLevel: nextLevel ? nextLevel.name : null,
    nextLevelMinPoints: nextFloor,
    progressPercentage,
    pointsToNext
  };
};

export const adjustUserPoints = async (userId, deltaPoints = 0) => {
  if (!userId || !deltaPoints) {
    return null;
  }

  const user = await User.findById(userId).select('points level');
  if (!user) {
    return null;
  }

  const currentPoints = typeof user.points === 'number' ? user.points : 0;
  const updatedPoints = clampPoints(currentPoints + deltaPoints);
  user.points = updatedPoints;
  user.level = determineLevelForPoints(updatedPoints);
  await user.save();
  return user;
};

export const syncUserLevel = async (userId) => {
  if (!userId) {
    return null;
  }

  const user = await User.findById(userId).select('points level');
  if (!user) {
    return null;
  }

  const normalizedPoints = typeof user.points === 'number' ? user.points : 0;
  const resolvedLevel = determineLevelForPoints(normalizedPoints);
  if (resolvedLevel !== user.level) {
    user.level = resolvedLevel;
    await user.save();
  }

  return user;
};

/**
 * Award points to a user for a specific action
 * @param {string|ObjectId} userId - User ID
 * @param {number} deltaPoints - Points to add (can be negative)
 * @param {string} reason - Reason for awarding points
 * @returns {Promise<Object|null>} Updated user or null
 */
export const addPointsForUser = async (userId, deltaPoints = 0, reason = '') => {
  if (!userId || deltaPoints === 0) {
    return null;
  }

  try {
    const user = await User.findById(userId).select('points level name');
    if (!user) {
      return null;
    }

    const currentPoints = typeof user.points === 'number' ? user.points : 0;
    const updatedPoints = clampPoints(currentPoints + deltaPoints);
    const newLevel = determineLevelForPoints(updatedPoints);

    user.points = updatedPoints;
    user.level = newLevel;
    await user.save();

    // Log for debugging (can be removed in production)
    if (process.env.NODE_ENV !== 'production') {
      console.log(`[Gamification] ${user.name} earned ${deltaPoints} points for ${reason}. Total: ${updatedPoints}`);
    }

    return {
      userId: user._id,
      points: updatedPoints,
      level: newLevel,
      reason
    };
  } catch (error) {
    console.error(`[Gamification] Error awarding points to ${userId}:`, error);
    return null;
  }
};

/**
 * Get user points and level
 * @param {string|ObjectId} userId - User ID
 * @returns {Promise<Object>} User points and level info
 */
export const getUserPoints = async (userId) => {
  if (!userId) {
    return { points: 0, level: 'Citizen' };
  }

  try {
    const user = await User.findById(userId).select('points level name profileImage').lean();
    if (!user) {
      return { points: 0, level: 'Citizen' };
    }

    const points = user.points || 0;
    const level = user.level || determineLevelForPoints(points);

    return {
      points,
      level,
      name: user.name,
      profileImage: user.profileImage || '',
      ...buildGamificationSummary(points)
    };
  } catch (error) {
    console.error(`[Gamification] Error getting user points for ${userId}:`, error);
    return { points: 0, level: 'Citizen' };
  }
};

/**
 * Record action and award points
 * @param {string} action - Action type from ACTION_TYPES
 * @param {Object} meta - Metadata (userId, targetUserId, etc.)
 * @returns {Promise<Object|null>} Result of point awarding
 */
export const recordActionAndPoints = async (action, meta = {}) => {
  const { userId, targetUserId } = meta;

  switch (action) {
    case ACTION_TYPES.REPORT_ISSUE:
      return addPointsForUser(userId, POINT_REWARDS.REPORT_ISSUE, action);

    case ACTION_TYPES.COMMENT:
      return addPointsForUser(userId, POINT_REWARDS.COMMENT, action);

    case ACTION_TYPES.UPVOTE_GIVEN:
      await addPointsForUser(userId, POINT_REWARDS.UPVOTE_GIVEN, action);
      if (targetUserId && targetUserId !== userId) {
        return addPointsForUser(targetUserId, POINT_REWARDS.UPVOTE_RECEIVED, 'upvote_received');
      }
      return null;

    case ACTION_TYPES.DOWNVOTE_GIVEN:
      // No points awarded for downvoting
      return null;

    default:
      return null;
  }
};
