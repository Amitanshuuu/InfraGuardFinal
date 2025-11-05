import { validationResult } from 'express-validator';
import { Issue } from '../models/Issue.js';
import {
  classifyIssueCategory,
  estimateIssueSeverity,
  summarizeIssues,
  DEFAULT_SEVERITY,
  DEFAULT_CATEGORY
} from '../services/issueIntelligenceService.js';

const ISSUE_STATUS = ['Open', 'In Progress', 'Resolved'];

const getMostCommonValue = (values = []) => {
  if (!Array.isArray(values) || values.length === 0) {
    return null;
  }

  const tally = values.reduce((acc, value) => {
    if (!value) {
      return acc;
    }

    const key = value.toString();
    acc.set(key, (acc.get(key) ?? 0) + 1);
    return acc;
  }, new Map());

  let topValue = null;
  let topCount = 0;

  for (const [value, count] of tally.entries()) {
    if (count > topCount) {
      topValue = value;
      topCount = count;
    }
  }

  return topValue;
};

const mapVoteArray = (entries) =>
  Array.isArray(entries) ? entries.map((value) => value.toString()) : [];

const buildVoteResponse = (issueDoc, userId) => {
  const upVotes = mapVoteArray(issueDoc?.votes?.up);
  const downVotes = mapVoteArray(issueDoc?.votes?.down);
  const userVote = userId
    ? upVotes.includes(userId)
      ? 'up'
      : downVotes.includes(userId)
        ? 'down'
        : null
    : null;

  return {
    issueId: issueDoc?._id?.toString(),
    votes: {
      up: upVotes,
      down: downVotes
    },
    counts: {
      up: upVotes.length,
      down: downVotes.length
    },
    userVote
  };
};

export const createIssue = async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(422).json({ errors: errors.array() });
  }

  try {
    const { title, description, imageUrl, category: categoryOverride, severity: severityOverride, location } = req.body;
    const withTimeout = async (promise, timeoutMs, fallbackValue) => {
      let timerId;
      try {
        return await Promise.race([
          promise.catch(() => fallbackValue),
          new Promise((resolve) => {
            timerId = setTimeout(() => resolve(fallbackValue), timeoutMs);
          })
        ]);
      } finally {
        if (timerId) {
          clearTimeout(timerId);
        }
      }
    };

    const categoryPromise = withTimeout(
      classifyIssueCategory(title, description),
      5000,
      DEFAULT_CATEGORY
    );

    const severityPromise = imageUrl
      ? withTimeout(estimateIssueSeverity(imageUrl), 6000, DEFAULT_SEVERITY)
      : Promise.resolve(DEFAULT_SEVERITY);

    const [inferredCategory, inferredSeverity] = await Promise.all([
      categoryPromise,
      severityPromise
    ]);

    const issue = await Issue.create({
      title,
      description,
      imageUrl,
      location,
      category: categoryOverride || inferredCategory,
      severity: severityOverride || inferredSeverity,
      createdBy: req.user._id
    });

    const populated = await issue.populate('createdBy', 'name email role');

    return res.status(201).json(populated);
  } catch (error) {
    return next(error);
  }
};

export const getIssues = async (_req, res, next) => {
  try {
    const issues = await Issue.find()
      .sort({ createdAt: -1 })
      .populate('createdBy', 'name email role');

    return res.json(issues);
  } catch (error) {
    return next(error);
  }
};

export const getIssuesSummary = async (_req, res, next) => {
  try {
    const issues = await Issue.find()
      .sort({ createdAt: -1 })
      .select('title description category severity status');

    const summary = await summarizeIssues(issues);

    return res.json({ summary });
  } catch (error) {
    return next(error);
  }
};

export const getCriticalAreas = async (_req, res, next) => {
  try {
    const grouped = await Issue.aggregate([
      {
        $match: {
          'location.lat': { $exists: true, $ne: null },
          'location.lng': { $exists: true, $ne: null }
        }
      },
      {
        $group: {
          _id: {
            lat: { $round: ['$location.lat', 3] },
            lng: { $round: ['$location.lng', 3] }
          },
          count: { $sum: 1 },
          categories: { $push: '$category' },
          issueIds: { $push: '$_id' }
        }
      },
      {
        $sort: { count: -1 }
      },
      {
        $limit: 20
      }
    ]);

    const areas = grouped
      .map((entry) => {
        const lat = Number(entry?._id?.lat ?? NaN);
        const lng = Number(entry?._id?.lng ?? NaN);
        if (Number.isNaN(lat) || Number.isNaN(lng)) {
          return null;
        }

        const dominantCategory = getMostCommonValue(entry.categories) ?? 'unknown';
        const issueIds = Array.isArray(entry.issueIds)
          ? entry.issueIds
              .map((value) => {
                try {
                  return value?.toString?.();
                } catch (error) {
                  return null;
                }
              })
              .filter(Boolean)
          : [];

        return {
          area: {
            lat,
            lng
          },
          label: `Lat ${lat.toFixed(3)}, Lng ${lng.toFixed(3)}`,
          count: entry.count,
          dominantCategory,
          approximateRadiusMeters: 100,
          primaryIssueId: issueIds[0] ?? null,
          issueIds
        };
      })
      .filter(Boolean)
      .slice(0, 5);

    return res.json({ areas });
  } catch (error) {
    return next(error);
  }
};

export const getPredictedHotspots = async (_req, res, next) => {
  try {
    const now = new Date();
    const horizon = new Date(now.getTime() + 1000 * 60 * 60 * 24 * 7);

    const predictions = [
      {
        area: {
          lat: 37.776,
          lng: -122.417
        },
        label: 'Lat 37.776, Lng -122.417',
        confidence: 0.74,
        dominantCategory: 'pothole',
        rationale: 'Consistent weekly reports in adjacent blocks.',
        expectedBy: horizon
      },
      {
        area: {
          lat: 37.771,
          lng: -122.421
        },
        label: 'Lat 37.771, Lng -122.421',
        confidence: 0.62,
        dominantCategory: 'waterlogging',
        rationale: 'Seasonal rainfall trends and prior flooding alerts.',
        expectedBy: horizon
      },
      {
        area: {
          lat: 37.778,
          lng: -122.423
        },
        label: 'Lat 37.778, Lng -122.423',
        confidence: 0.52,
        dominantCategory: 'garbage',
        rationale: 'Collection delays reported over the past two weeks.',
        expectedBy: horizon
      }
    ];

    return res.json({ predictions });
  } catch (error) {
    return next(error);
  }
};

export const getIssuesByStatus = async (req, res, next) => {
  try {
    const { status } = req.params;

    if (!ISSUE_STATUS.includes(status)) {
      return res.status(400).json({ message: 'Invalid status value' });
    }

    const issues = await Issue.find({ status })
      .sort({ createdAt: -1 })
      .populate('createdBy', 'name email role');

    return res.json(issues);
  } catch (error) {
    return next(error);
  }
};

export const updateIssueStatus = async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(422).json({ errors: errors.array() });
  }

  try {
    const { id } = req.params;
    const { status } = req.body;

    const issue = await Issue.findByIdAndUpdate(
      id,
      { status },
      { new: true, runValidators: true }
    ).populate('createdBy', 'name email role');

    if (!issue) {
      return res.status(404).json({ message: 'Issue not found' });
    }

    return res.json(issue);
  } catch (error) {
    return next(error);
  }
};

export const getAdminAnalytics = async (_req, res, next) => {
  try {
    const [summary] = await Issue.aggregate([
      {
        $facet: {
          totals: [
            {
              $group: {
                _id: null,
                totalIssues: { $sum: 1 },
                openIssues: {
                  $sum: { $cond: [{ $eq: ['$status', 'Open'] }, 1, 0] }
                },
                resolvedIssues: {
                  $sum: { $cond: [{ $eq: ['$status', 'Resolved'] }, 1, 0] }
                }
              }
            }
          ],
          issuesByCategory: [
            {
              $group: {
                _id: '$category',
                count: { $sum: 1 }
              }
            },
            {
              $sort: { count: -1 }
            }
          ],
          monthlyTrend: [
            {
              $group: {
                _id: {
                  year: { $year: '$createdAt' },
                  month: { $month: '$createdAt' }
                },
                count: { $sum: 1 }
              }
            },
            {
              $sort: {
                '_id.year': 1,
                '_id.month': 1
              }
            }
          ]
        }
      }
    ]);

    const { totals = [], issuesByCategory = [], monthlyTrend = [] } = summary || {};
    const stats = totals[0] || { totalIssues: 0, openIssues: 0, resolvedIssues: 0 };

    return res.json({
      totalIssues: stats.totalIssues ?? 0,
      openIssues: stats.openIssues ?? 0,
      resolvedIssues: stats.resolvedIssues ?? 0,
      issuesByCategory: issuesByCategory.map((entry) => ({
        category: entry._id || 'unknown',
        count: entry.count
      })),
      monthlyTrend: monthlyTrend.map((entry) => ({
        year: entry._id?.year,
        month: entry._id?.month,
        count: entry.count
      }))
    });
  } catch (error) {
    return next(error);
  }
};

export const voteOnIssue = async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(422).json({ errors: errors.array() });
  }

  try {
    const { id } = req.params;
    const { type } = req.body;
    const issue = await Issue.findById(id).select('votes');

    if (!issue) {
      return res.status(404).json({ message: 'Issue not found' });
    }

    const userId = req.user._id.toString();
    const upVotes = mapVoteArray(issue.votes?.up);
    const downVotes = mapVoteArray(issue.votes?.down);
    const alreadyUp = upVotes.includes(userId);
    const alreadyDown = downVotes.includes(userId);

    if ((type === 'up' && alreadyUp) || (type === 'down' && alreadyDown)) {
      return res.json(buildVoteResponse(issue, userId));
    }

    const update =
      type === 'up'
        ? { $addToSet: { 'votes.up': req.user._id }, $pull: { 'votes.down': req.user._id } }
        : { $addToSet: { 'votes.down': req.user._id }, $pull: { 'votes.up': req.user._id } };

    const updatedIssue = await Issue.findByIdAndUpdate(id, update, {
      new: true,
      projection: { votes: 1 }
    });

    if (!updatedIssue) {
      return res.status(404).json({ message: 'Issue not found' });
    }

    return res.json(buildVoteResponse(updatedIssue, userId));
  } catch (error) {
    return next(error);
  }
};
