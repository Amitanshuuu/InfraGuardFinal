import mongoose from 'mongoose';
import { Issue } from '../models/Issue.js';
import { Comment } from '../models/Comment.js';
import { User } from '../models/User.js';
import { buildGamificationSummary, syncUserLevel } from '../services/gamificationService.js';

const MAX_ACTIVITY_ITEMS = 15;

const toObjectId = (value) =>
  value instanceof mongoose.Types.ObjectId ? value : new mongoose.Types.ObjectId(value);

const buildVoteBreakdown = async (userId) => {
  const breakdown = await Issue.aggregate([
    { $unwind: '$votes' },
    {
      $match: {
        'votes.userId': toObjectId(userId)
      }
    },
    {
      $group: {
        _id: '$votes.voteType',
        total: { $sum: 1 }
      }
    }
  ]);

  return breakdown.reduce(
    (acc, entry) => {
      if (entry?._id === 'up') {
        acc.upvotes = entry.total;
      } else if (entry?._id === 'down') {
        acc.downvotes = entry.total;
      }
      return acc;
    },
    { upvotes: 0, downvotes: 0 }
  );
};

const fetchRecentVotes = async (userId, limit = 10) => {
  const results = await Issue.aggregate([
    {
      $match: {
        'votes.userId': toObjectId(userId)
      }
    },
    {
      $project: {
        title: 1,
        category: 1,
        status: 1,
        votes: 1,
        updatedAt: 1
      }
    },
    { $unwind: '$votes' },
    {
      $match: {
        'votes.userId': toObjectId(userId)
      }
    },
    {
      $addFields: {
        votedAt: {
          $ifNull: ['$votes.votedAt', '$updatedAt']
        }
      }
    },
    {
      $sort: {
        votedAt: -1
      }
    },
    { $limit: limit },
    {
      $project: {
        issueId: '$_id',
        title: '$title',
        category: '$category',
        status: '$status',
        voteType: '$votes.voteType',
        votedAt: '$votedAt'
      }
    }
  ]);

  return results.map((entry) => ({
    issueId: entry.issueId?.toString(),
    title: entry.title,
    category: entry.category,
    status: entry.status,
    voteType: entry.voteType,
    timestamp: entry.votedAt ? new Date(entry.votedAt) : null
  }));
};

const fetchRecentReports = async (userId, limit = 10) => {
  const issues = await Issue.find({ createdBy: userId })
    .sort({ createdAt: -1 })
    .limit(limit)
    .select('title category status createdAt')
    .lean();

  return issues.map((issue) => ({
    issueId: issue._id?.toString(),
    title: issue.title,
    category: issue.category,
    status: issue.status,
    timestamp: issue.createdAt ? new Date(issue.createdAt) : null
  }));
};

const fetchRecentComments = async (userId, limit = 10) => {
  const comments = await Comment.find({ userId })
    .sort({ createdAt: -1 })
    .limit(limit)
    .populate('issueId', 'title category status')
    .lean();

  return comments
    .map((comment) => {
      const issueDoc = comment.issueId;
      if (!issueDoc) {
        return null;
      }

      return {
        issueId: issueDoc._id?.toString(),
        title: issueDoc.title,
        category: issueDoc.category,
        status: issueDoc.status,
        timestamp: comment.createdAt ? new Date(comment.createdAt) : null,
        commentText: comment.text
      };
    })
    .filter(Boolean);
};

const buildActivityTimeline = (reports, votes, comments) => {
  const mappedReports = reports.map((entry) => ({
    type: 'reported',
    issueId: entry.issueId,
    title: entry.title,
    category: entry.category,
    status: entry.status,
    timestamp: entry.timestamp
  }));

  const mappedVotes = votes.map((entry) => ({
    type: entry.voteType === 'down' ? 'downvoted' : 'upvoted',
    issueId: entry.issueId,
    title: entry.title,
    category: entry.category,
    status: entry.status,
    timestamp: entry.timestamp,
    voteType: entry.voteType
  }));

  const mappedComments = comments.map((entry) => ({
    type: 'commented',
    issueId: entry.issueId,
    title: entry.title,
    category: entry.category,
    status: entry.status,
    timestamp: entry.timestamp,
    commentText: entry.commentText
  }));

  return [...mappedReports, ...mappedVotes, ...mappedComments]
    .filter((item) => item.timestamp instanceof Date && !Number.isNaN(item.timestamp.getTime()))
    .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())
    .slice(0, MAX_ACTIVITY_ITEMS);
};

export const getCurrentUserProfile = async (req, res, next) => {
  try {
    const userId = req.user._id;

    await syncUserLevel(userId);

    const [issuesReported, commentsMade, voteTotals, recentReports, recentVotes, recentComments] =
      await Promise.all([
        Issue.countDocuments({ createdBy: userId }),
        Comment.countDocuments({ userId }),
        buildVoteBreakdown(userId),
        fetchRecentReports(userId, 10),
        fetchRecentVotes(userId, 10),
        fetchRecentComments(userId, 10)
      ]);

    const activity = buildActivityTimeline(recentReports, recentVotes, recentComments);

    const gamification = buildGamificationSummary(req.user.points ?? 0);

    return res.json({
      profile: {
        id: req.user._id.toString(),
        name: req.user.name,
        email: req.user.email,
        role: req.user.role,
        profileImage: req.user.profileImage ?? '',
        joinedAt: req.user.createdAt,
        level: gamification.level,
        points: gamification.points,
        totals: {
          issuesReported,
          commentsMade,
          upvotes: voteTotals.upvotes,
          downvotes: voteTotals.downvotes
        },
        gamification
      },
      activity
    });
  } catch (error) {
    return next(error);
  }
};

export const getCurrentUserActivity = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const [recentReports, recentVotes, recentComments] = await Promise.all([
      fetchRecentReports(userId, 20),
      fetchRecentVotes(userId, 20),
      fetchRecentComments(userId, 20)
    ]);

    const activity = buildActivityTimeline(recentReports, recentVotes, recentComments);
    return res.json({ activity });
  } catch (error) {
    return next(error);
  }
};

export const updateCurrentUserProfile = async (req, res, next) => {
  try {
    const updates = {};
    const { name, profileImage } = req.body;

    if (typeof name === 'string') {
      const trimmed = name.trim();
      if (trimmed) {
        updates.name = trimmed;
      }
    }

    if (typeof profileImage === 'string') {
      updates.profileImage = profileImage.trim();
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ message: 'No valid fields provided.' });
    }

    const updatedUser = await User.findByIdAndUpdate(req.user._id, updates, {
      new: true,
      runValidators: true
    }).select('-password');

    if (!updatedUser) {
      return res.status(404).json({ message: 'User not found' });
    }

    const gamification = buildGamificationSummary(updatedUser.points ?? 0);

    return res.json({
      user: {
        ...updatedUser.toJSON(),
        gamification
      }
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * Get public profile for a specific user by ID
 * Anyone can view other users' profiles (read-only)
 */
export const getUserProfileById = async (req, res, next) => {
  try {
    const { id } = req.params;
    const userId = new mongoose.Types.ObjectId(id);

    // Find the user
    const user = await User.findById(userId).select('-password').lean();
    
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    await syncUserLevel(userId);

    const [issuesReported, commentsMade, voteTotals, recentReports, recentVotes, recentComments] =
      await Promise.all([
        Issue.countDocuments({ createdBy: userId }),
        Comment.countDocuments({ userId }),
        buildVoteBreakdown(userId),
        fetchRecentReports(userId, 10),
        fetchRecentVotes(userId, 10),
        fetchRecentComments(userId, 10)
      ]);

    const activity = buildActivityTimeline(recentReports, recentVotes, recentComments);

    const gamification = buildGamificationSummary(user.points ?? 0);

    return res.json({
      profile: {
        id: user._id.toString(),
        name: user.name,
        // Don't expose email for other users unless they're the same user
        email: req.user._id.toString() === id ? user.email : undefined,
        role: user.role,
        profileImage: user.profileImage ?? '',
        joinedAt: user.createdAt,
        level: gamification.level,
        points: gamification.points,
        totals: {
          issuesReported,
          commentsMade,
          upvotes: voteTotals.upvotes,
          downvotes: voteTotals.downvotes
        },
        gamification
      },
      activity,
      isOwnProfile: req.user._id.toString() === id
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * Get activity for a specific user by ID
 */
export const getUserActivityById = async (req, res, next) => {
  try {
    const { id } = req.params;
    const userId = new mongoose.Types.ObjectId(id);

    // Verify user exists
    const userExists = await User.findById(userId).select('_id').lean();
    if (!userExists) {
      return res.status(404).json({ message: 'User not found' });
    }

    const [recentReports, recentVotes, recentComments] = await Promise.all([
      fetchRecentReports(userId, 20),
      fetchRecentVotes(userId, 20),
      fetchRecentComments(userId, 20)
    ]);

    const activity = buildActivityTimeline(recentReports, recentVotes, recentComments);
    
    return res.json({ 
      activity,
      isOwnProfile: req.user._id.toString() === id
    });
  } catch (error) {
    return next(error);
  }
};
