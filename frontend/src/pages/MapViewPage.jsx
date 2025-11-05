import { useEffect, useMemo, useRef, useState } from 'react';
import { Circle, MapContainer, Marker, Popup, TileLayer, Tooltip, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useLocation, useNavigate } from 'react-router-dom';
import apiClient from '../api/axios.js';
import VoteIcon from '../components/VoteIcon.jsx';

const mapContainerClass = 'h-[70vh] w-full rounded-lg border border-slate-800 overflow-hidden shadow-md';

const mapStyles = `
  @keyframes pulse-marker {
    0% {
      transform: scale(1);
      opacity: 1;
    }
    50% {
      transform: scale(1.2);
      opacity: 0.7;
    }
    100% {
      transform: scale(1);
      opacity: 1;
    }
  }
  .leaflet-container {
    background: radial-gradient(circle at top, rgba(30, 64, 175, 0.12), rgba(15, 23, 42, 0.95));
  }
`;

const statusPalette = {
  Open: '#f87171',
  'In Progress': '#facc15',
  Resolved: '#34d399'
};

const severityPalette = {
  low: 'bg-emerald-100 text-emerald-800',
  medium: 'bg-amber-100 text-amber-800',
  high: 'bg-rose-100 text-rose-800'
};

const statusLabelClass = {
  Open: 'bg-rose-100 text-rose-800',
  'In Progress': 'bg-amber-100 text-amber-800',
  Resolved: 'bg-emerald-100 text-emerald-800'
};

const markerCache = new Map();

const MAX_CLUSTER_DISTANCE_METERS = 100;
const BASE_CLUSTER_RADIUS = 120;

const hasValidCoordinates = (point) =>
  point && typeof point.lat === 'number' && typeof point.lng === 'number' && !Number.isNaN(point.lat) && !Number.isNaN(point.lng);

const toRadians = (degrees) => (degrees * Math.PI) / 180;

const getDistanceInMeters = (pointA, pointB) => {
  if (!hasValidCoordinates(pointA) || !hasValidCoordinates(pointB)) {
    return Infinity;
  }

  const earthRadiusMeters = 6371000;
  const lat1 = toRadians(pointA.lat);
  const lat2 = toRadians(pointB.lat);
  const deltaLat = toRadians(pointB.lat - pointA.lat);
  const deltaLng = toRadians(pointB.lng - pointA.lng);

  const haversine =
    Math.sin(deltaLat / 2) * Math.sin(deltaLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(deltaLng / 2) * Math.sin(deltaLng / 2);

  const angularDistance = 2 * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine));
  return earthRadiusMeters * angularDistance;
};

const clusterIssuesByProximity = (issues, maxDistanceMeters) => {
  if (!Array.isArray(issues) || issues.length === 0) {
    return [];
  }

  const clusters = [];
  const assignedIds = new Set();
  const candidates = issues.filter((issue) => hasValidCoordinates(issue?.location) && issue?.category);

  for (let i = 0; i < candidates.length; i += 1) {
    const baseIssue = candidates[i];
    if (assignedIds.has(baseIssue._id)) {
      continue;
    }

    const categoryKey = (baseIssue.category || '').toLowerCase();
    if (!categoryKey) {
      continue;
    }

    const clusterMembers = [baseIssue];
    const memberIds = new Set([baseIssue._id]);
    let expanded = true;

    while (expanded) {
      expanded = false;
      for (let j = 0; j < candidates.length; j += 1) {
        const candidate = candidates[j];
        if (memberIds.has(candidate._id)) {
          continue;
        }

        if ((candidate.category || '').toLowerCase() !== categoryKey) {
          continue;
        }

        const isClose = clusterMembers.some(
          (member) => getDistanceInMeters(member.location, candidate.location) <= maxDistanceMeters
        );

        if (isClose) {
          clusterMembers.push(candidate);
          memberIds.add(candidate._id);
          expanded = true;
        }
      }
    }

    if (clusterMembers.length > 1) {
      clusterMembers.forEach((member) => assignedIds.add(member._id));

      const centerLat =
        clusterMembers.reduce((sum, member) => sum + (member.location?.lat ?? 0), 0) / clusterMembers.length;
      const centerLng =
        clusterMembers.reduce((sum, member) => sum + (member.location?.lng ?? 0), 0) / clusterMembers.length;

      clusters.push({
        category: baseIssue.category,
        center: { lat: centerLat, lng: centerLng },
        size: clusterMembers.length
      });
    }
  }

  return clusters;
};

const readAuthUser = () => {
  if (typeof window === 'undefined') {
    return null;
  }

  const raw = window.localStorage.getItem('authUser');
  if (!raw) {
    return null;
  }

  try {
    return JSON.parse(raw);
  } catch (error) {
    console.warn('Failed to parse auth user payload:', error);
    return null;
  }
};

const normalizeVotes = (votes) => {
  if (!votes) {
    return { up: [], down: [] };
  }

  const { up, down } = votes;
  return {
    up: Array.isArray(up) ? up : [],
    down: Array.isArray(down) ? down : []
  };
};

const extractUserId = (user) => user?._id ?? user?.id ?? null;

const includesUser = (collection, userId) => {
  if (!userId || !Array.isArray(collection)) {
    return false;
  }

  return collection.some((entry) => {
    if (!entry) {
      return false;
    }

    if (typeof entry === 'string') {
      return entry === userId;
    }

    if (typeof entry === 'object') {
      if (typeof entry._id === 'string') {
        return entry._id === userId;
      }
      if (typeof entry.id === 'string') {
        return entry.id === userId;
      }
    }

    try {
      return entry.toString?.() === userId;
    } catch (error) {
      return false;
    }
  });
};

const deriveVoteState = (issue, userId) => {
  const normalized = normalizeVotes(issue?.votes);
  return {
    counts: {
      up: normalized.up.length,
      down: normalized.down.length
    },
    userVote: includesUser(normalized.up, userId)
      ? 'up'
      : includesUser(normalized.down, userId)
        ? 'down'
        : null,
    isSubmitting: false
  };
};

const getMarker = (status = 'Open', { focused = false, pulse = false } = {}) => {
  const baseStatus = status || 'Open';
  const cacheKey = `${baseStatus}:${focused ? 'focused' : 'default'}:${pulse ? 'pulse' : 'static'}`;
  if (markerCache.has(cacheKey)) {
    return markerCache.get(cacheKey);
  }

  const color = statusPalette[baseStatus] ?? statusPalette.Open;
  const size = focused ? 20 : 14;
  const dotSize = focused ? 16 : 10;
  const ring = focused
    ? `box-shadow:0 0 20px ${color}cc, 0 0 0 6px rgba(15, 23, 42, 0.35);`
    : `box-shadow:0 0 12px ${color}80;`;
  const icon = L.divIcon({
    className: 'custom-marker',
    html: `<span style="display:block;width:${dotSize}px;height:${dotSize}px;border-radius:9999px;background:${color};${ring}border:1px solid rgba(15,23,42,0.4);${
      pulse ? 'animation:pulse-marker 2.2s ease-in-out infinite;' : ''
    }"></span>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2]
  });

  markerCache.set(cacheKey, icon);
  return icon;
};

const initialFilters = {
  category: 'all',
  severity: 'all'
};

const MapAutoFit = ({ bounds, disabled }) => {
  const map = useMap();

  useEffect(() => {
    if (!bounds || bounds.length === 0 || disabled) {
      return;
    }

    map.fitBounds(bounds, { padding: [32, 32] });
  }, [bounds, disabled, map]);

  return null;
};

const IssueMarker = ({ issue, isFocused, voteState, onVote }) => {
  const markerRef = useRef(null);
  const [isHovering, setIsHovering] = useState(false);

  useEffect(() => {
    if (isFocused && markerRef.current) {
      markerRef.current.openPopup();
    }
  }, [isFocused]);

  const { location: issueLocation, _id, title, category, severity, status } = issue;

  if (!issueLocation?.lat || !issueLocation?.lng) {
    return null;
  }

  const markerIcon = getMarker(status, { focused: isFocused, pulse: isFocused || isHovering });
  const severityClass = severityPalette[severity?.toLowerCase?.() ?? ''] ?? 'bg-slate-700/40 text-slate-200';
  const statusClass = statusLabelClass[status] ?? 'bg-slate-700/40 text-slate-200';
  const counts = voteState?.counts ?? {
    up: issue.votes?.up?.length ?? 0,
    down: issue.votes?.down?.length ?? 0
  };
  const userVote = voteState?.userVote ?? null;
  const isSubmitting = voteState?.isSubmitting ?? false;
  const disableUp = isSubmitting || userVote === 'up';
  const disableDown = isSubmitting || userVote === 'down';

  useEffect(() => {
    if (markerRef.current) {
      markerRef.current.setIcon(markerIcon);
    }
  }, [markerIcon]);

  const eventHandlers = useMemo(
    () => ({
      mouseover: () => setIsHovering(true),
      mouseout: () => setIsHovering(false)
    }),
    []
  );

  return (
    <Marker
      ref={markerRef}
      position={[issueLocation.lat, issueLocation.lng]}
      icon={markerIcon}
      eventHandlers={eventHandlers}
    >
      <Popup>
        <div className="space-y-2">
          <h2 className="text-base font-semibold text-slate-800">{title}</h2>
          <div className="flex flex-wrap gap-2 text-xs font-medium">
            <span className="rounded-full bg-slate-200 px-2 py-1 text-slate-700">{category}</span>
            <span className={`rounded-full px-2 py-1 ${severityClass}`}>{severity}</span>
            <span className={`rounded-full px-2 py-1 ${statusClass}`}>{status}</span>
          </div>
          <div className="flex items-center gap-3 pt-1 text-sm text-slate-700">
            <button
              type="button"
              onClick={() => onVote(issue._id, 'up')}
              disabled={disableUp}
              aria-label={`Upvote issue. Current count ${counts.up}`}
              className={`flex items-center gap-2 rounded-full px-2 py-1 transition ${
                disableUp
                  ? 'cursor-not-allowed opacity-60'
                  : 'hover:bg-emerald-100 hover:text-emerald-700'
              } ${userVote === 'up' ? 'text-emerald-600' : 'text-slate-700'}`}
            >
              <VoteIcon direction="up" active={userVote === 'up'} />
              <span>{counts.up}</span>
            </button>
            <button
              type="button"
              onClick={() => onVote(issue._id, 'down')}
              disabled={disableDown}
              aria-label={`Downvote issue. Current count ${counts.down}`}
              className={`flex items-center gap-2 rounded-full px-2 py-1 transition ${
                disableDown
                  ? 'cursor-not-allowed opacity-60'
                  : 'hover:bg-rose-100 hover:text-rose-700'
              } ${userVote === 'down' ? 'text-rose-600' : 'text-slate-700'}`}
            >
              <VoteIcon direction="down" active={userVote === 'down'} />
              <span>{counts.down}</span>
            </button>
          </div>
        </div>
      </Popup>
    </Marker>
  );
};

function MapViewPage() {
  const [issues, setIssues] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [filters, setFilters] = useState(initialFilters);
  const [mapInstance, setMapInstance] = useState(null);
  const [focusIssueId, setFocusIssueId] = useState(null);
  const [focusMeta, setFocusMeta] = useState(null);
  const [voteStates, setVoteStates] = useState({});
  const [showPredicted, setShowPredicted] = useState(false);
  const [predictedAreas, setPredictedAreas] = useState([]);
  const [predictedLoading, setPredictedLoading] = useState(false);
  const [predictedError, setPredictedError] = useState('');
  const locationState = useLocation();
  const navigate = useNavigate();
  const appliedFocusRef = useRef(null);
  const authUser = useMemo(() => readAuthUser(), []);
  const userId = extractUserId(authUser);

  useEffect(() => {
    const fetchIssues = async () => {
      setLoading(true);
      setError('');

      try {
        const response = await apiClient.get('/issues');
        const items = response.data ?? [];
        setIssues(items);
        const votesMap = items.reduce((acc, issue) => {
          acc[issue._id] = deriveVoteState(issue, userId);
          return acc;
        }, {});
        setVoteStates(votesMap);
      } catch (err) {
        const message = err.response?.data?.message || err.message || 'Failed to load issues.';
        setError(message);
      } finally {
        setLoading(false);
      }
    };

    fetchIssues();
  }, [userId]);

  useEffect(() => {
    if (!showPredicted) {
      return;
    }

    let cancelled = false;

    const fetchPredictedAreas = async () => {
      setPredictedLoading(true);
      setPredictedError('');

      try {
        const response = await apiClient.get('/issues/predict');
        if (cancelled) {
          return;
        }
        setPredictedAreas(response.data?.predictions ?? []);
      } catch (err) {
        if (cancelled) {
          return;
        }
        const message = err.response?.data?.message || err.message || 'Unable to fetch predictions.';
        setPredictedError(message);
        setPredictedAreas([]);
      } finally {
              {showPredicted &&
                predictedAreas.map((prediction) => {
                  if (
                    !prediction?.area ||
                    typeof prediction.area.lat !== 'number' ||
                    typeof prediction.area.lng !== 'number'
                  ) {
                    return null;
                  }

                  const key = `pred-${prediction.area.lat.toFixed(6)}-${prediction.area.lng.toFixed(6)}`;

                  return (
                    <Circle
                      key={key}
                      center={[prediction.area.lat, prediction.area.lng]}
                      radius={BASE_CLUSTER_RADIUS}
                      pathOptions={{
                        color: '#a855f7',
                        weight: 1.5,
                        dashArray: '2 10',
                        fillColor: '#a855f7',
                        fillOpacity: 0.12
                      }}
                    >
                      <Tooltip direction="top" offset={[0, -8]} opacity={0.95} className="text-xs font-medium">
                        Predicted area of concern (based on historical data)
                      </Tooltip>
                    </Circle>
                  );
                })}
        if (!cancelled) {
          setPredictedLoading(false);
        }
      }
    };

    fetchPredictedAreas();

    return () => {
      cancelled = true;
    };
  }, [showPredicted]);

  useEffect(() => {
    const state = locationState.state;
    if (!state) {
      return;
    }

    const hasCoords =
      state.focusCoordinates &&
      typeof state.focusCoordinates.lat === 'number' &&
      typeof state.focusCoordinates.lng === 'number';

    const focusKey = state.focusIssueId
      ? `issue:${state.focusIssueId}`
      : hasCoords
        ? `coords:${state.focusCoordinates.lat.toFixed(6)}:${state.focusCoordinates.lng.toFixed(6)}`
        : null;

    if (!focusKey || appliedFocusRef.current === focusKey) {
      return;
    }

    appliedFocusRef.current = focusKey;
    setFocusIssueId(state.focusIssueId ?? null);
    setFocusMeta({
      coordinates: hasCoords ? state.focusCoordinates : null,
      title: state.focusTitle ?? ''
    });
  }, [locationState.state]);

  useEffect(() => {
    if (!focusIssueId || !issues.length) {
      return;
    }

    const matched = issues.find((issue) => issue._id === focusIssueId);
    if (matched) {
      setFocusMeta((prev) => ({
        coordinates: matched.location ?? prev?.coordinates ?? null,
        title: matched.title ?? prev?.title ?? ''
      }));
    }
  }, [focusIssueId, issues]);

  const categories = useMemo(() => {
    const values = new Set();
    issues.forEach((issue) => {
      if (issue.category) {
        values.add(issue.category);
      }
    });
    return Array.from(values).sort();
  }, [issues]);

  const severities = useMemo(() => {
    const values = new Set();
    issues.forEach((issue) => {
      if (issue.severity) {
        values.add(issue.severity);
      }
    });
    return Array.from(values).sort();
  }, [issues]);

  const filteredIssues = useMemo(() => {
    return issues.filter((issue) => {
      const matchesCategory = filters.category === 'all' || issue.category === filters.category;
      const matchesSeverity = filters.severity === 'all' || issue.severity === filters.severity;
      return matchesCategory && matchesSeverity;
    });
  }, [issues, filters]);

  const densityClusters = useMemo(
    () => clusterIssuesByProximity(filteredIssues, MAX_CLUSTER_DISTANCE_METERS),
    [filteredIssues]
  );

  const focusIssue = useMemo(
    () => filteredIssues.find((issue) => issue._id === focusIssueId) || issues.find((issue) => issue._id === focusIssueId),
    [filteredIssues, issues, focusIssueId]
  );

  const targetLocation = focusIssue?.location ?? focusMeta?.coordinates ?? null;
  const targetLat = targetLocation?.lat;
  const targetLng = targetLocation?.lng;

  useEffect(() => {
    if (!mapInstance || !targetLat || !targetLng) {
      return;
    }

    mapInstance.flyTo([targetLat, targetLng], 15, { duration: 0.9 });
  }, [mapInstance, targetLat, targetLng]);

  const bounds = useMemo(() => {
    if (!filteredIssues.length) {
      return null;
    }

    const points = filteredIssues
      .filter((issue) => issue.location?.lat && issue.location?.lng)
      .map((issue) => [issue.location.lat, issue.location.lng]);

    if (!points.length) {
      return null;
    }

    return L.latLngBounds(points);
  }, [filteredIssues]);

  const center = useMemo(() => {
    if (bounds) {
      return bounds.getCenter();
    }

    return { lat: 37.7749, lng: -122.4194 };
  }, [bounds]);

  const handleFilterChange = (event) => {
    const { name, value } = event.target;
    setFilters((prev) => ({
      ...prev,
      [name]: value
    }));
  };

  const handleClearFocus = () => {
    setFocusIssueId(null);
    setFocusMeta(null);
    appliedFocusRef.current = null;
    navigate('.', { replace: true, state: null });
  };

  const handleVote = async (issueId, type) => {
    if (!userId) {
      setError('You need to be signed in to vote on issues.');
      return;
    }

    const currentState = voteStates[issueId];
    if (currentState?.isSubmitting || currentState?.userVote === type) {
      return;
    }

    const baseIssue = issues.find((issue) => issue._id === issueId);

    setVoteStates((prev) => {
      const existing = prev[issueId] ?? deriveVoteState(baseIssue, userId);
      return {
        ...prev,
        [issueId]: {
          ...existing,
          isSubmitting: true
        }
      };
    });

    try {
      const response = await apiClient.post(`/issues/${issueId}/vote`, { type });
      const { counts, userVote, votes } = response.data ?? {};

      setVoteStates((prev) => {
        const fallback = deriveVoteState({ votes }, userId);
        return {
          ...prev,
          [issueId]: {
            counts: counts ?? fallback.counts,
            userVote: userVote ?? fallback.userVote,
            isSubmitting: false
          }
        };
      });

      setIssues((prev) =>
        prev.map((issue) => (issue._id === issueId ? { ...issue, votes: votes ?? issue.votes } : issue))
      );
    } catch (err) {
      const message = err.response?.data?.message || err.message || 'Unable to record vote.';
      setError(message);

      setVoteStates((prev) => {
        const existing = prev[issueId] ?? deriveVoteState(baseIssue, userId);
        return {
          ...prev,
          [issueId]: {
            ...existing,
            isSubmitting: false
          }
        };
      });
    }
  };

  return (
    <section className="mx-auto w-full max-w-5xl space-y-6">
      <header className="rounded-lg border border-slate-800 bg-slate-900/80 p-6 shadow-md">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="text-2xl font-semibold text-slate-100">City Issue Map</h1>
            <p className="mt-1 text-sm text-slate-400">
              Visualize reported issues, explore their status, and filter by category or severity.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <div className="flex flex-col">
              <label htmlFor="category" className="text-xs font-medium uppercase tracking-wide text-slate-400">
                Category
              </label>
              <select
                id="category"
                name="category"
                value={filters.category}
                onChange={handleFilterChange}
                className="rounded-lg border border-slate-700 bg-slate-900/70 px-3 py-2 text-sm text-slate-100 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/40"
              >
                <option value="all">All</option>
                {categories.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col">
              <label htmlFor="severity" className="text-xs font-medium uppercase tracking-wide text-slate-400">
                Severity
              </label>
              <select
                id="severity"
                name="severity"
                value={filters.severity}
                onChange={handleFilterChange}
                className="rounded-lg border border-slate-700 bg-slate-900/70 px-3 py-2 text-sm text-slate-100 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/40"
              >
                <option value="all">All</option>
                {severities.map((severity) => (
                  <option key={severity} value={severity}>
                    {severity}
                  </option>
                ))}
              </select>
            </div>

            <label className="flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900/70 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-slate-300 shadow-inner transition hover:border-primary hover:text-primary">
              <input
                type="checkbox"
                checked={showPredicted}
                onChange={(event) => {
                  const checked = event.target.checked;
                  setShowPredicted(checked);
                  if (!checked) {
                    setPredictedAreas([]);
                    setPredictedError('');
                    setPredictedLoading(false);
                  }
                }}
                className="h-4 w-4 rounded border-slate-600 bg-slate-800 text-primary focus:ring-primary"
              />
              Show predicted hotspots
            </label>
          </div>
        </div>
      </header>

      {error && (
        <div className="rounded-lg border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-200 shadow-md shadow-red-900/10">
          {error}
        </div>
      )}

      <div className="rounded-lg border border-slate-800 bg-slate-900/80 p-6 shadow-md">
        <style>{mapStyles}</style>
        {targetLocation && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-primary/30 bg-primary/10 px-4 py-3 text-sm text-primary">
            <span>
              Focused on issue {focusIssue?.title ?? focusMeta?.title ?? 'selected'}
            </span>
            <button
              type="button"
              onClick={handleClearFocus}
              className="rounded-lg border border-primary px-3 py-1 text-xs font-semibold transition hover:bg-primary/20"
            >
              Clear focus
            </button>
          </div>
        )}
        {showPredicted && (predictedLoading || predictedError) && (
          <div className="mb-4 rounded-lg border border-slate-800 bg-slate-900/70 px-4 py-3 text-xs text-slate-300">
            {predictedLoading ? 'Loading predicted hotspots…' : predictedError}
          </div>
        )}
        {loading ? (
          <div className="flex h-64 items-center justify-center text-sm text-slate-400">Loading issue map…</div>
        ) : filteredIssues.length === 0 ? (
          <div className="flex h-64 flex-col items-center justify-center space-y-2 text-center text-sm text-slate-400">
            <p>No issues match the current filters.</p>
            <p className="text-xs text-slate-500">Try adjusting the filters or report a new issue.</p>
          </div>
        ) : (
          <MapContainer
            center={center}
            zoom={13}
            className={mapContainerClass}
            scrollWheelZoom
            whenCreated={setMapInstance}
          >
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            <MapAutoFit bounds={bounds} disabled={Boolean(targetLat && targetLng)} />
            {densityClusters.map((cluster) => {
              const radius = BASE_CLUSTER_RADIUS + Math.max(0, cluster.size - 2) * 25;
              const key = `${cluster.category}-${cluster.center.lat.toFixed(6)}-${cluster.center.lng.toFixed(6)}`;

              return (
                <Circle
                  key={key}
                  center={[cluster.center.lat, cluster.center.lng]}
                  radius={radius}
                  pathOptions={{
                    color: '#fb7185',
                    weight: 2,
                    dashArray: '6 6',
                    fillColor: '#fda4af',
                    fillOpacity: 0.25
                  }}
                >
                  <Tooltip direction="top" offset={[0, -8]} opacity={0.9} className="text-xs font-medium">
                    {`⚠️ High complaint density: ${cluster.category} (${cluster.size} reports)`}
                  </Tooltip>
                </Circle>
              );
            })}
            {filteredIssues.map((issue) => (
              <IssueMarker
                key={issue._id}
                issue={issue}
                isFocused={issue._id === focusIssueId}
                voteState={voteStates[issue._id]}
                onVote={handleVote}
              />
            ))}
          </MapContainer>
        )}
      </div>
    </section>
  );
}

export default MapViewPage;
