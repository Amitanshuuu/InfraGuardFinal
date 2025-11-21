import { Issue } from '../models/Issue.js';
import { User } from '../models/User.js';

const formatDateKey = (date) => {
  const year = date.getUTCFullYear();
  const month = `${date.getUTCMonth() + 1}`.padStart(2, '0');
  const day = `${date.getUTCDate()}`.padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const getAnalyticsOverview = async (_req, res, next) => {
  try {
    const aggregation = await Issue.aggregate([
      {
        $facet: {
          statusBreakdown: [
            { $group: { _id: '$status', count: { $sum: 1 } } },
            { $sort: { count: -1 } }
          ],
          severityBreakdown: [
            { $group: { _id: '$severity', count: { $sum: 1 } } },
            { $sort: { count: -1 } }
          ],
          totals: [
            {
              $group: {
                _id: null,
                totalIssues: { $sum: 1 },
                resolvedIssues: { $sum: { $cond: [{ $eq: ['$status', 'Resolved'] }, 1, 0] } },
                openIssues: { $sum: { $cond: [{ $eq: ['$status', 'Open'] }, 1, 0] } },
                acknowledgedIssues: { $sum: { $cond: [{ $eq: ['$status', 'Acknowledged'] }, 1, 0] } },
                inProgressIssues: { $sum: { $cond: [{ $eq: ['$status', 'In Progress'] }, 1, 0] } }
              }
            }
          ]
        }
      }
    ]);

    const facet = aggregation?.[0] ?? {};
    const totals = facet.totals?.[0] ?? {
      totalIssues: 0,
      resolvedIssues: 0,
      openIssues: 0,
      acknowledgedIssues: 0,
      inProgressIssues: 0
    };

    const pendingIssues = Math.max(totals.totalIssues - totals.resolvedIssues, 0);

    const issuesByStatus = Array.isArray(facet.statusBreakdown)
      ? facet.statusBreakdown.map((entry) => ({ status: entry._id || 'Unknown', count: entry.count }))
      : [];
    const issuesBySeverity = Array.isArray(facet.severityBreakdown)
      ? facet.severityBreakdown.map((entry) => ({ severity: entry._id || 'unspecified', count: entry.count }))
      : [];

    return res.json({
      totalIssues: totals.totalIssues,
      resolvedIssues: totals.resolvedIssues,
      pendingIssues,
      openIssues: totals.openIssues,
      acknowledgedIssues: totals.acknowledgedIssues ?? 0,
      inProgressIssues: totals.inProgressIssues,
      issuesByStatus,
      issuesBySeverity
    });
  } catch (error) {
    return next(error);
  }
};

export const getAnalyticsByCategory = async (_req, res, next) => {
  try {
    const results = await Issue.aggregate([
      {
        $group: {
          _id: '$category',
          count: { $sum: 1 }
        }
      },
      {
        $sort: { count: -1 }
      }
    ]);

    const categories = results.map((entry) => ({
      category: entry._id || 'uncategorized',
      count: entry.count
    }));

    return res.json({ categories });
  } catch (error) {
    return next(error);
  }
};

export const getAnalyticsTrends = async (_req, res, next) => {
  try {
    const now = new Date();
    const startDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    startDate.setUTCDate(startDate.getUTCDate() - 29);

    const rawCounts = await Issue.aggregate([
      {
        $match: {
          createdAt: { $gte: startDate }
        }
      },
      {
        $group: {
          _id: {
            $dateToString: {
              format: '%Y-%m-%d',
              date: '$createdAt',
              timezone: 'UTC'
            }
          },
          count: { $sum: 1 }
        }
      },
      {
        $sort: { _id: 1 }
      }
    ]);

    const countMap = new Map(rawCounts.map((entry) => [entry._id, entry.count]));
    const dailySeries = [];

    for (let offset = 0; offset < 30; offset += 1) {
      const date = new Date(startDate);
      date.setUTCDate(startDate.getUTCDate() + offset);
      const key = formatDateKey(date);
      dailySeries.push({
        date: key,
        count: countMap.get(key) ?? 0
      });
    }

    const weeklyMap = new Map();
    dailySeries.forEach(({ date, count }) => {
      const current = new Date(`${date}T00:00:00.000Z`);
      const dayOfWeek = current.getUTCDay();
      const sundayOffset = dayOfWeek;
      const weekStart = new Date(current);
      weekStart.setUTCDate(current.getUTCDate() - sundayOffset);
      const key = formatDateKey(weekStart);
      weeklyMap.set(key, (weeklyMap.get(key) ?? 0) + count);
    });

    const weeklySeries = Array.from(weeklyMap.entries())
      .map(([weekStart, count]) => ({ weekStart, count }))
      .sort((a, b) => (a.weekStart < b.weekStart ? -1 : 1));

    return res.json({
      daily: dailySeries,
      weekly: weeklySeries
    });
  } catch (error) {
    return next(error);
  }
};

export const getAnalyticsTopUsers = async (_req, res, next) => {
  try {
    const topUsers = await Issue.aggregate([
      {
        $group: {
          _id: '$createdBy',
          issueCount: { $sum: 1 }
        }
      },
      {
        $sort: { issueCount: -1 }
      },
      {
        $limit: 5
      }
    ]);

    const userIds = topUsers.map((entry) => entry._id).filter(Boolean);
    const users = await User.find({ _id: { $in: userIds } })
      .select('name email role')
      .lean();

    const userMap = new Map(users.map((user) => [user._id.toString(), user]));

    const leaderboard = topUsers.map((entry) => {
      const userId = entry._id ? entry._id.toString() : null;
      const user = userId ? userMap.get(userId) : null;
      return {
        userId,
        name: user?.name ?? 'Unknown user',
        email: user?.email ?? null,
        role: user?.role ?? null,
        issueCount: entry.issueCount
      };
    });

    return res.json({ users: leaderboard });
  } catch (error) {
    return next(error);
  }
};

export const getAnalyticsTopAreas = async (_req, res, next) => {
  try {
    const clusters = await Issue.aggregate([
      {
        $match: {
          'location.lat': { $exists: true, $type: 'number' },
          'location.lng': { $exists: true, $type: 'number' }
        }
      },
      {
        $addFields: {
          clusterLat: { $round: ['$location.lat', 3] },
          clusterLng: { $round: ['$location.lng', 3] }
        }
      },
      {
        $group: {
          _id: { lat: '$clusterLat', lng: '$clusterLng' },
          count: { $sum: 1 },
          categories: { $push: '$category' },
          issueIds: { $push: '$_id' }
        }
      },
      { $sort: { count: -1 } },
      { $limit: 10 }
    ]);

    const areas = clusters.map((cluster) => {
      const lat = cluster._id?.lat;
      const lng = cluster._id?.lng;
      const freq = new Map();
      (cluster.categories || []).forEach((cat) => {
        const key = cat || 'uncategorized';
        freq.set(key, (freq.get(key) ?? 0) + 1);
      });
      let dominantCategory = 'uncategorized';
      let max = 0;
      freq.forEach((value, key) => {
        if (value > max) {
          dominantCategory = key;
          max = value;
        }
      });
      return {
        area: { lat, lng },
        label: `Cluster (${lat?.toFixed?.(3)}, ${lng?.toFixed?.(3)})`,
        count: cluster.count,
        dominantCategory,
        issueIds: cluster.issueIds?.slice(0, 8) ?? [],
        approximateRadiusMeters: 100
      };
    });

    return res.json({ areas });
  } catch (error) {
    return next(error);
  }
};

export const getAnalyticsTimeline = async (_req, res, next) => {
  try {
    const now = new Date();
    const startDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    startDate.setUTCDate(startDate.getUTCDate() - 29);

    const rawCounts = await Issue.aggregate([
      {
        $match: {
          createdAt: { $gte: startDate }
        }
      },
      {
        $group: {
          _id: {
            $dateToString: {
              format: '%Y-%m-%d',
              date: '$createdAt',
              timezone: 'UTC'
            }
          },
          count: { $sum: 1 }
        }
      },
      { $sort: { _id: 1 } }
    ]);

    const countMap = new Map(rawCounts.map((entry) => [entry._id, entry.count]));
    const daily = [];
    for (let offset = 0; offset < 30; offset += 1) {
      const date = new Date(startDate);
      date.setUTCDate(startDate.getUTCDate() + offset);
      const key = formatDateKey(date);
      daily.push({ date: key, count: countMap.get(key) ?? 0 });
    }

    return res.json({ daily });
  } catch (error) {
    return next(error);
  }
};
