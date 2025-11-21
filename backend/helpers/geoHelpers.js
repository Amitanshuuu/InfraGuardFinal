const EARTH_RADIUS_METERS = 6371000;

const toRadians = (degrees) => (degrees * Math.PI) / 180;

const isValidCoordinate = (coordinate) => {
  if (!coordinate || typeof coordinate.lat !== 'number' || typeof coordinate.lng !== 'number') {
    return false;
  }

  if (Number.isNaN(coordinate.lat) || Number.isNaN(coordinate.lng)) {
    return false;
  }

  return true;
};

export const haversineDistance = (pointA, pointB) => {
  if (!isValidCoordinate(pointA) || !isValidCoordinate(pointB)) {
    return Number.POSITIVE_INFINITY;
  }

  const lat1 = toRadians(pointA.lat);
  const lng1 = toRadians(pointA.lng);
  const lat2 = toRadians(pointB.lat);
  const lng2 = toRadians(pointB.lng);

  const latDiff = lat2 - lat1;
  const lngDiff = lng2 - lng1;

  const sinLat = Math.sin(latDiff / 2);
  const sinLng = Math.sin(lngDiff / 2);

  const a = sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLng * sinLng;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return EARTH_RADIUS_METERS * c;
};

export const findNearbyIssues = (issues, targetIssue, radiusMeters) => {
  if (!Array.isArray(issues) || !targetIssue || !isValidCoordinate(targetIssue.location)) {
    return [];
  }

  return issues.filter((issue) => {
    if (!issue || !isValidCoordinate(issue.location)) {
      return false;
    }
    const distance = haversineDistance(issue.location, targetIssue.location);
    return distance <= radiusMeters;
  });
};

export const computeClusterCenter = (issues) => {
  if (!Array.isArray(issues) || issues.length === 0) {
    return null;
  }

  let latSum = 0;
  let lngSum = 0;
  let validCount = 0;

  issues.forEach((issue) => {
    if (!issue || !isValidCoordinate(issue.location)) {
      return;
    }
    latSum += issue.location.lat;
    lngSum += issue.location.lng;
    validCount += 1;
  });

  if (validCount === 0) {
    return null;
  }

  return {
    lat: latSum / validCount,
    lng: lngSum / validCount
  };
};

export const bucketIssuesForZones = (issues, precision = 3) => {
  if (!Array.isArray(issues) || issues.length === 0) {
    return [];
  }

  const buckets = new Map();

  issues.forEach((issue) => {
    if (!issue || !isValidCoordinate(issue.location)) {
      return;
    }

    const category = issue.category || 'uncategorized';
    const latBucket = Number(issue.location.lat.toFixed(precision));
    const lngBucket = Number(issue.location.lng.toFixed(precision));
    const key = `${category}|${latBucket}|${lngBucket}`;

    if (!buckets.has(key)) {
      buckets.set(key, {
        category,
        approxCenter: {
          lat: latBucket,
          lng: lngBucket
        },
        issues: []
      });
    }

    const bucket = buckets.get(key);
    bucket.issues.push(issue);
  });

  return Array.from(buckets.values()).map((entry) => {
    const center = computeClusterCenter(entry.issues) ?? entry.approxCenter;
    const issueIds = entry.issues
      .map((issue) => {
        try {
          return issue._id?.toString?.();
        } catch (error) {
          return null;
        }
      })
      .filter(Boolean);

    return {
      category: entry.category,
      center,
      issues: entry.issues,
      issueIds
    };
  });
};

export const GEO_CONSTANTS = {
  detectionRadiusMeters: 200,
  persistenceRadiusMeters: 200
};
