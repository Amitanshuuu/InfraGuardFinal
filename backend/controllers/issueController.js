import { validationResult } from 'express-validator';
import mongoose from 'mongoose';
import { Issue } from '../models/Issue.js';
import { CriticalZone } from '../models/CriticalZone.js';
import { appendCommentCounts } from '../helpers/commentHelpers.js'; // TEMP: restored by automation — verify and remove if needed
import {
  classifyIssueCategory,
  estimateIssueSeverity,
  summarizeIssues,
  DEFAULT_SEVERITY,
  DEFAULT_CATEGORY
} from '../services/issueIntelligenceService.js';
import {
  bucketIssuesForZones,
  computeClusterCenter,
  findNearbyIssues,
  haversineDistance,
  GEO_CONSTANTS
} from '../helpers/geoHelpers.js';
import { recordActionAndPoints } from '../services/gamificationService.js';
import { ACTION_TYPES } from '../constants/gamification.js';

const ISSUE_STATUS = ['Open', 'In Progress', 'Resolved'];

const isValidObjectId = (value) => mongoose.Types.ObjectId.isValid(value);

const hasValidLocation = (location) =>
  location && typeof location.lat === 'number' && typeof location.lng === 'number' && !Number.isNaN(location.lat) && !Number.isNaN(location.lng);

const safeObjectIdToString = (value) => {
  try {
    return value?.toString?.();
  } catch (error) {
    return null;
  }
};

const persistCriticalZone = async (category, center, issueCount) => {
  try {
    const existingZones = await CriticalZone.find({ category }).lean();

    const candidate = existingZones.find((zone) => haversineDistance(zone.center, center) <= GEO_CONSTANTS.persistenceRadiusMeters);

    if (candidate) {
      await CriticalZone.findByIdAndUpdate(candidate._id, { center, issueCount });
    } else {
      await CriticalZone.create({ center, category, issueCount });
    }
  } catch (error) {
    console.warn('Critical zone persistence failed:', error);
  }
};

const detectCriticalZoneForIssue = async (app, issueDoc) => {
  if (!issueDoc || !hasValidLocation(issueDoc.location)) {
    return null;
  }

  const target = {
    _id: issueDoc._id,
    location: issueDoc.location,
    category: issueDoc.category || DEFAULT_CATEGORY
  };

  const nearbyIssues = await Issue.find({
    category: target.category,
    'location.lat': { $exists: true, $ne: null },
    'location.lng': { $exists: true, $ne: null }
  })
    .select('_id location category')
    .lean();

  const hasTarget = nearbyIssues.some((candidate) => safeObjectIdToString(candidate._id) === safeObjectIdToString(target._id));
  const pool = hasTarget ? nearbyIssues : [...nearbyIssues, target];

  const clusterMembers = findNearbyIssues(pool, target, GEO_CONSTANTS.detectionRadiusMeters);

  if (!Array.isArray(clusterMembers) || clusterMembers.length < 3) {
    return null;
  }

  const center = computeClusterCenter(clusterMembers);
  if (!center) {
    return null;
  }

  const issueIds = clusterMembers
    .map((member) => safeObjectIdToString(member._id))
    .filter(Boolean);

  const zonePayload = {
    center,
    category: target.category,
    count: clusterMembers.length,
    issueIds
  };

  await persistCriticalZone(target.category, center, clusterMembers.length);

  const io = app?.get?.('io');
  if (io) {
    io.emit('issue:criticalZoneDetected', zonePayload);
  }

  return zonePayload;
};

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

const normalizeVoteShape = (voteDoc) => {
  if (!voteDoc || Array.isArray(voteDoc)) {
    return {
      up: [],
      down: []
    };
  }

  const { up, down } = voteDoc;
  return {
    up: Array.isArray(up) ? up : [],
    down: Array.isArray(down) ? down : []
  };
};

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

    try {
      await detectCriticalZoneForIssue(req.app, issue);
    } catch (detectionError) {
      console.warn('Critical zone detection failed:', detectionError);
    }

    // Award points for reporting issue
    try {
      await recordActionAndPoints(ACTION_TYPES.REPORT_ISSUE, { userId: req.user._id });
    } catch (gamificationError) {
      console.warn('Gamification point awarding failed:', gamificationError);
    }

    return res.status(201).json(populated);
  } catch (error) {
    return next(error);
  }
};

export const getIssues = async (_req, res, next) => {
  try {
    const issues = await Issue.find()
      .sort({ createdAt: -1 })
      .populate('createdBy', 'name email role')
      .lean();
    const enriched = await appendCommentCounts(issues);
    return res.json(enriched);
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

const formatZonePayload = (zone, issues, fallbackCount) => {
  const relatedIssues = issues.filter(
    (issue) =>
      issue.category === zone.category && hasValidLocation(issue.location) && haversineDistance(issue.location, zone.center) <= GEO_CONSTANTS.detectionRadiusMeters
  );

  const issueIds = relatedIssues.map((issue) => safeObjectIdToString(issue._id)).filter(Boolean);

  return {
    center: zone.center,
    category: zone.category,
    count: typeof zone.issueCount === 'number' ? zone.issueCount : fallbackCount ?? relatedIssues.length,
    issueIds
  };
};

export const getCriticalZones = async (_req, res, next) => {
  try {
    const persistedZones = await CriticalZone.find().lean();

    const issues = await Issue.find({
      'location.lat': { $exists: true, $ne: null },
      'location.lng': { $exists: true, $ne: null }
    })
      .select('_id location category')
      .lean();

    if (persistedZones.length > 0) {
      const zones = persistedZones.map((zone) => formatZonePayload(zone, issues));
      return res.json({ zones });
    }

    const buckets = bucketIssuesForZones(issues)
      .filter((entry) => entry.center && Array.isArray(entry.issues) && entry.issues.length >= 3);

    const zones = buckets.map((entry) => ({
      center: entry.center,
      category: entry.category,
      count: entry.issues.length,
      issueIds: entry.issueIds
    }));

    return res.json({ zones });
  } catch (error) {
    return next(error);
  }
};

export const getCriticalZoneByIssue = async (req, res, next) => {
  try {
    const { issueId } = req.params;
    if (!isValidObjectId(issueId)) {
      return res.status(400).json({ message: 'Invalid issue id' });
    }
    const issue = await Issue.findById(issueId)
      .select('_id location category')
      .lean();

    if (!issue) {
      return res.status(404).json({ message: 'Issue not found' });
    }

    if (!hasValidLocation(issue.location)) {
      return res.json({ zone: null });
    }

    const persistedZones = await CriticalZone.find({ category: issue.category }).lean();

    if (persistedZones.length > 0) {
      const matching = persistedZones
        .map((zone) => ({ zone, distance: haversineDistance(zone.center, issue.location) }))
        .filter((entry) => entry.distance <= GEO_CONSTANTS.persistenceRadiusMeters)
        .sort((a, b) => a.distance - b.distance)[0];

      if (matching) {
        const surroundingIssues = await Issue.find({
          category: issue.category,
          'location.lat': { $exists: true, $ne: null },
          'location.lng': { $exists: true, $ne: null }
        })
          .select('_id location')
          .lean();

        const zonePayload = formatZonePayload(matching.zone, surroundingIssues, matching.zone.issueCount);
        return res.json({ zone: zonePayload });
      }
    }

    const categoryIssues = await Issue.find({
      category: issue.category,
      'location.lat': { $exists: true, $ne: null },
      'location.lng': { $exists: true, $ne: null }
    })
      .select('_id location category')
      .lean();

    const hasSelf = categoryIssues.some((candidate) => safeObjectIdToString(candidate._id) === safeObjectIdToString(issue._id));
    const pool = hasSelf ? categoryIssues : [...categoryIssues, issue];
    const cluster = findNearbyIssues(pool, issue, GEO_CONSTANTS.detectionRadiusMeters);

    if (cluster.length >= 3) {
      const center = computeClusterCenter(cluster);
      if (center) {
        const issueIds = cluster.map((entry) => safeObjectIdToString(entry._id)).filter(Boolean);

        return res.json({
          zone: {
            center,
            category: issue.category,
            count: cluster.length,
            issueIds
          }
        });
      }
    }

    return res.json({ zone: null });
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
      .populate('createdBy', 'name email role')
      .lean();
    const enriched = await appendCommentCounts(issues);
    return res.json(enriched);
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

    const updatePayload = { status };
    // If schema contains resolvedAt/resolverId fields, set them when resolving.
    const existingIssue = await Issue.findById(id).select('status resolvedAt resolverId');
    if (!existingIssue) {
      return res.status(404).json({ message: 'Issue not found' });
    }

    if (
      status === 'Resolved' &&
      typeof existingIssue.resolvedAt !== 'undefined' &&
      typeof existingIssue.resolverId !== 'undefined'
    ) {
      updatePayload.resolvedAt = new Date();
      updatePayload.resolverId = req.user?._id;
    }

    const issue = await Issue.findByIdAndUpdate(id, updatePayload, {
      new: true,
      runValidators: true
    }).populate('createdBy', 'name email role').lean();

    // Emit socket event for real-time status update
    const io = req.app?.get?.('io');
    if (io) {
      io.emit('issue:statusUpdated', {
        _id: issue._id.toString(),
        issueId: issue._id.toString(),
        title: issue.title,
        status: issue.status,
        newStatus: issue.status,
        createdBy: issue.createdBy,
        resolvedAt: issue.resolvedAt ?? undefined
      });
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
    let issue = await Issue.findById(id).select('votes createdBy');

    if (!issue) {
      return res.status(404).json({ message: 'Issue not found' });
    }

    const needsNormalization =
      !issue.votes ||
      Array.isArray(issue.votes) ||
      !Array.isArray(issue.votes?.up) ||
      !Array.isArray(issue.votes?.down);

    if (needsNormalization) {
      const normalizedVotes = normalizeVoteShape(issue.votes);

      await Issue.collection.updateOne(
        { _id: issue._id },
        {
          $set: {
            votes: {
              up: normalizedVotes.up,
              down: normalizedVotes.down
            }
          }
        }
      );

      issue = await Issue.findById(id).select('votes');

      if (!issue) {
        return res.status(404).json({ message: 'Issue not found' });
      }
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
      projection: { votes: 1, createdBy: 1 }
    });

    if (!updatedIssue) {
      return res.status(404).json({ message: 'Issue not found' });
    }

    // Award points for voting
    try {
      if (type === 'up' && !alreadyUp) {
        // Voter gets +1 for upvoting
        await recordActionAndPoints(ACTION_TYPES.UPVOTE_GIVEN, { 
          userId: req.user._id,
          targetUserId: updatedIssue.createdBy 
        });
      }
    } catch (gamificationError) {
      console.warn('Gamification vote points failed:', gamificationError);
    }

    return res.json(buildVoteResponse(updatedIssue, userId));
  } catch (error) {
    return next(error);
  }
};
