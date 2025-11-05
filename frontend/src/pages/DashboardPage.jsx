import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import apiClient from '../api/axios.js';
import VoteIcon from '../components/VoteIcon.jsx';

const STATUS_OPTIONS = ['Open', 'In Progress', 'Resolved'];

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

const IssueVoteButtons = ({ issueId, voteState, votes, onVote }) => {
  const normalizedCounts = useMemo(() => {
    const normalized = normalizeVotes(votes);
    return {
      up: normalized.up.length,
      down: normalized.down.length
    };
  }, [votes]);

  const counts = voteState?.counts ?? normalizedCounts;
  const userVote = voteState?.userVote ?? null;
  const isSubmitting = voteState?.isSubmitting ?? false;
  const disableUp = isSubmitting || userVote === 'up';
  const disableDown = isSubmitting || userVote === 'down';

  return (
    <div className="flex items-center gap-3 text-xs text-slate-200">
      <button
        type="button"
        onClick={() => onVote(issueId, 'up')}
        disabled={disableUp}
        aria-label={`Upvote issue. Current count ${counts.up}`}
        className={`flex items-center gap-2 rounded-full border border-transparent px-2 py-1 font-medium transition ${
          disableUp
            ? 'cursor-not-allowed opacity-60'
            : 'hover:border-emerald-400 hover:bg-emerald-100/10 hover:text-emerald-300'
        } ${userVote === 'up' ? 'text-emerald-300' : ''}`}
      >
        <VoteIcon direction="up" active={userVote === 'up'} className="text-current" />
        <span>{counts.up}</span>
      </button>
      <button
        type="button"
        onClick={() => onVote(issueId, 'down')}
        disabled={disableDown}
        aria-label={`Downvote issue. Current count ${counts.down}`}
        className={`flex items-center gap-2 rounded-full border border-transparent px-2 py-1 font-medium transition ${
          disableDown
            ? 'cursor-not-allowed opacity-60'
            : 'hover:border-rose-400 hover:bg-rose-100/10 hover:text-rose-300'
        } ${userVote === 'down' ? 'text-rose-300' : ''}`}
      >
        <VoteIcon direction="down" active={userVote === 'down'} className="text-current" />
        <span>{counts.down}</span>
      </button>
    </div>
  );
};

function DashboardPage() {
  const [issues, setIssues] = useState([]);
  const [analytics, setAnalytics] = useState({ total: 0, resolved: 0, pending: 0 });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [updatingId, setUpdatingId] = useState('');
  const [isSummarizing, setIsSummarizing] = useState(false);
  const [summary, setSummary] = useState('');
  const [summaryError, setSummaryError] = useState('');
  const [criticalAreas, setCriticalAreas] = useState([]);
  const [criticalLoading, setCriticalLoading] = useState(false);
  const [criticalError, setCriticalError] = useState('');
  const navigate = useNavigate();
  const [imagePreview, setImagePreview] = useState({ url: '', title: '' });
  const [selectedIssue, setSelectedIssue] = useState(null);
  const [voteStates, setVoteStates] = useState({});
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
        setVoteStates(
          items.reduce((acc, issue) => {
            acc[issue._id] = deriveVoteState(issue, userId);
            return acc;
          }, {})
        );
        if (!selectedIssue && items.length) {
          setSelectedIssue(items[0]);
        }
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
    setAnalytics((prev) => {
      if (!issues.length) {
        return { total: 0, resolved: 0, pending: 0 };
      }

      const resolvedCount = issues.filter((issue) => issue.status === 'Resolved').length;
      const pendingCount = issues.filter((issue) => issue.status !== 'Resolved').length;

      return {
        ...prev,
        total: issues.length,
        resolved: resolvedCount,
        pending: pendingCount
      };
    });
  }, [issues]);

  useEffect(() => {
    let cancelled = false;

    const fetchCriticalAreas = async () => {
      setCriticalLoading(true);
      setCriticalError('');

      try {
        const response = await apiClient.get('/issues/critical-areas');
        if (cancelled) {
          return;
        }
        setCriticalAreas(response.data?.areas ?? []);
      } catch (err) {
        if (cancelled) {
          return;
        }
        if (err.response?.status === 403) {
          setCriticalError('Admin access required to view critical areas.');
        } else {
          const message = err.response?.data?.message || err.message || 'Failed to load critical areas.';
          setCriticalError(message);
        }
        setCriticalAreas([]);
      } finally {
        if (!cancelled) {
          setCriticalLoading(false);
        }
      }
    };

    fetchCriticalAreas();

    return () => {
      cancelled = true;
    };
  }, [userId]);

  const statusBadgeClass = useMemo(
    () => ({
      Open: 'bg-rose-100 text-rose-800',
      'In Progress': 'bg-amber-100 text-amber-800',
      Resolved: 'bg-emerald-100 text-emerald-800'
    }),
    []
  );

  const handleStatusUpdate = async (issueId, nextStatus) => {
    setError('');
    setUpdatingId(issueId);

    try {
      const response = await apiClient.patch(`/issues/${issueId}`, { status: nextStatus });
      const updatedIssue = response.data;

      setIssues((prev) => prev.map((issue) => (issue._id === issueId ? updatedIssue : issue)));
      setVoteStates((prev) => ({
        ...prev,
        [issueId]: deriveVoteState(updatedIssue, userId)
      }));
      setSelectedIssue((prev) => (prev?._id === issueId ? updatedIssue : prev));
    } catch (err) {
      const message = err.response?.data?.message || err.message || 'Unable to update issue status.';
      setError(message);
    } finally {
      setUpdatingId('');
    }
  };

  const handleViewOnMap = (issue) => {
    if (!issue.location?.lat || !issue.location?.lng) {
      setError('Selected issue has no recorded coordinates yet.');
      return;
    }

    navigate('/map', {
      state: {
        focusIssueId: issue._id,
        focusCoordinates: issue.location,
        focusTitle: issue.title
      }
    });
  };

  const handleSelectIssue = (issue) => {
    setSelectedIssue(issue);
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

      setSelectedIssue((prev) =>
        prev?._id === issueId ? { ...prev, votes: votes ?? prev.votes } : prev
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

  useEffect(() => {
    if (!selectedIssue) {
      return;
    }

    const refreshed = issues.find((issue) => issue._id === selectedIssue._id);
    if (!refreshed) {
      const fallback = issues[0] ?? null;
      if (fallback !== selectedIssue) {
        setSelectedIssue(fallback);
      }
      return;
    }

    if (refreshed !== selectedIssue) {
      setSelectedIssue(refreshed);
    }
  }, [issues, selectedIssue?._id]);

  const handleGenerateSummary = async () => {
    setSummaryError('');
    setSummary('');
    setIsSummarizing(true);

    try {
      const response = await apiClient.get('/issues/summary');
      setSummary(response.data?.summary ?? 'No summary available.');
    } catch (err) {
      const message = err.response?.data?.message || err.message || 'Unable to generate summary right now.';
      setSummaryError(message);
    } finally {
      setIsSummarizing(false);
    }
  };

  const handlePreviewImage = (issue) => {
    if (!issue?.imageUrl) {
      setError('No image attached to this issue.');
      return;
    }

    setImagePreview({
      url: issue.imageUrl,
      title: issue.title || 'Issue photo'
    });
  };

  const badgeClassForCount = (count) => {
    if (count >= 6) {
      return 'border border-rose-500/40 bg-rose-500/10 text-rose-200';
    }

    if (count >= 3) {
      return 'border border-amber-400/40 bg-amber-400/10 text-amber-200';
    }

    return 'border border-emerald-400/40 bg-emerald-400/10 text-emerald-200';
  };

  const handleViewCriticalArea = (area) => {
    const lat = area?.area?.lat;
    const lng = area?.area?.lng;
    const primaryIssueId = area?.primaryIssueId || (Array.isArray(area?.issueIds) ? area.issueIds[0] : null);

    if (typeof lat !== 'number' || typeof lng !== 'number') {
      setError('This critical area is missing map coordinates.');
      return;
    }

    navigate('/map', {
      state: {
        focusIssueId: primaryIssueId,
        focusCoordinates: { lat, lng },
        focusTitle: area.label || 'Critical area'
      }
    });
  };

  return (
    <section className="mx-auto w-full max-w-6xl space-y-6">
      <header className="rounded-lg border border-slate-800 bg-slate-900/80 p-6 shadow-md">
        <h1 className="text-2xl font-semibold text-slate-100">City Operations Dashboard</h1>
        <p className="mt-2 text-sm text-slate-400">
          Monitor reported issues, review AI insights, and update statuses to keep residents informed.
        </p>
      </header>

      <section className="grid gap-4 md:grid-cols-3">
        <article className="rounded-lg border border-slate-800 bg-slate-900/70 p-6 shadow-md">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Total Issues</p>
          <p className="mt-2 text-3xl font-semibold text-slate-100">{analytics.total}</p>
          <p className="mt-1 text-xs text-slate-500">All reports submitted citywide</p>
        </article>

  <article className="rounded-lg border border-slate-800 bg-slate-900/70 p-6 shadow-md">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Resolved</p>
          <p className="mt-2 text-3xl font-semibold text-emerald-400">{analytics.resolved}</p>
          <p className="mt-1 text-xs text-slate-500">Closed issues handled by departments</p>
        </article>

  <article className="rounded-lg border border-slate-800 bg-slate-900/70 p-6 shadow-md">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Pending</p>
          <p className="mt-2 text-3xl font-semibold text-amber-400">{analytics.pending}</p>
          <p className="mt-1 text-xs text-slate-500">Issues awaiting actions or updates</p>
        </article>
      </section>

      <section className="rounded-lg border border-slate-800 bg-slate-900/80 p-6 shadow-md">
        <header className="flex flex-col gap-1">
          <h2 className="text-lg font-semibold text-slate-100">Critical Areas</h2>
          <p className="text-xs text-slate-500">High-density complaint clusters that may require rapid response.</p>
        </header>

        {criticalLoading ? (
          <div className="mt-4 rounded-lg border border-slate-800 bg-slate-900/60 px-4 py-6 text-center text-sm text-slate-400">
            Loading critical areas…
          </div>
        ) : criticalError ? (
          <div className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">
            {criticalError}
          </div>
        ) : criticalAreas.length === 0 ? (
          <div className="mt-4 rounded-lg border border-slate-800 bg-slate-900/60 px-4 py-6 text-center text-sm text-slate-400">
            No hotspots detected yet. Encourage additional reporting or refresh once new data arrives.
          </div>
        ) : (
          <ul className="mt-4 space-y-3">
            {criticalAreas.map((area) => (
              <li
                key={area.label}
                className="flex flex-col gap-3 rounded-lg border border-slate-800 bg-slate-900/60 px-4 py-3 shadow-sm transition hover:border-primary/50 hover:shadow-md hover:shadow-primary/10 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-slate-100">{area.label}</p>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                    <span>Most common category:</span>
                    <span className="inline-flex items-center rounded-full bg-slate-200/10 px-2 py-1 font-medium text-slate-200">
                      {area.dominantCategory}
                    </span>
                  </div>
                </div>
                <div className="flex flex-col gap-1 text-right text-xs text-slate-400 sm:items-end">
                  <span
                    className={`inline-flex items-center justify-center rounded-full px-3 py-1 text-sm font-semibold text-slate-100 ${badgeClassForCount(
                      area.count
                    )}`}
                  >
                    {area.count} complaints
                  </span>
                  <span className="text-[11px] uppercase tracking-wider text-slate-500">
                    ~{area.approximateRadiusMeters ?? 100}m radius
                  </span>
                  <button
                    type="button"
                    onClick={() => handleViewCriticalArea(area)}
                    className="mt-2 inline-flex items-center gap-1 self-end rounded border border-slate-700 px-3 py-1 text-xs font-medium text-slate-200 transition hover:border-primary hover:text-primary"
                  >
                    View on map
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {error && (
  <div className="rounded-lg border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-200 shadow-md shadow-red-900/10">
          {error}
        </div>
      )}

  <section className="rounded-lg border border-slate-800 bg-slate-900/80 p-6 shadow-md">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div className="max-w-2xl space-y-2">
            <h2 className="text-lg font-semibold text-slate-100">Smart Insights</h2>
            <p className="text-xs text-slate-500">
              Let the platform distill current reports into a quick operational briefing.
            </p>
          </div>
          <button
            type="button"
            onClick={handleGenerateSummary}
            disabled={isSummarizing}
            className="w-full rounded-lg border border-primary px-4 py-2 text-sm font-semibold text-primary transition hover:bg-primary/10 disabled:cursor-not-allowed disabled:opacity-60 md:w-auto"
          >
            {isSummarizing ? 'Generating…' : 'Generate Summary'}
          </button>
        </div>
        {(summary || summaryError) && (
          <div className="mt-4 space-y-3 rounded-lg border border-slate-700 bg-slate-900/70 p-6 shadow-md">
            <header className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-slate-400">
              <span className="h-2 w-2 rounded-full bg-primary" />
              <span>AI Briefing</span>
            </header>
            <p className="text-base text-slate-100">{summaryError ? summaryError : summary}</p>
            <p className="text-xs text-slate-500">Generated {new Date().toLocaleString()}</p>
          </div>
        )}
      </section>

      <section className="rounded-lg border border-slate-800 bg-slate-900/80 shadow-md">
        <header className="flex flex-col gap-2 border-b border-slate-800 px-6 py-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-100">Issue Queue</h2>
            <p className="text-xs text-slate-500">Track status updates and maintain oversight.</p>
          </div>
        </header>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-800 text-sm">
            <thead className="bg-slate-900/60 text-left text-xs font-semibold uppercase tracking-wide text-slate-400">
              <tr>
                <th className="px-6 py-3">Title</th>
                <th className="px-6 py-3">Category</th>
                <th className="px-6 py-3">Severity</th>
                <th className="px-6 py-3">Votes</th>
                <th className="px-6 py-3">Status</th>
                <th className="px-6 py-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800 text-slate-300">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-6 py-10 text-center text-sm text-slate-400">
                    Loading issues…
                  </td>
                </tr>
              ) : issues.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-10 text-center text-sm text-slate-400">
                    No issues available. Encourage citizens to report concerns.
                  </td>
                </tr>
              ) : (
                issues.map((issue) => {
                  const severityClass =
                    issue.severity
                      ? {
                          low: 'bg-emerald-100 text-emerald-700',
                          medium: 'bg-amber-100 text-amber-700',
                          high: 'bg-rose-100 text-rose-700'
                        }[issue.severity.toLowerCase?.() ?? ''] ?? 'bg-slate-200 text-slate-700'
                      : 'bg-slate-200 text-slate-700';

                  const statusClass = statusBadgeClass[issue.status] ?? 'bg-slate-200 text-slate-700';

                  return (
                    <tr key={issue._id}>
                      <td className="px-6 py-4 align-top">
                        <button
                          type="button"
                          onClick={() => handleSelectIssue(issue)}
                          className={`font-medium text-left text-slate-100 transition hover:text-primary ${
                            selectedIssue?._id === issue._id ? 'text-primary' : ''
                          }`}
                        >
                          {issue.title}
                        </button>
                        <p className="mt-1 text-xs text-slate-500">Reported by {issue.createdBy?.name ?? 'anonymous'}</p>
                      </td>
                      <td className="px-6 py-4 align-top">
                        <span className="inline-flex rounded-full bg-slate-200 px-3 py-1 text-xs font-medium text-slate-700">
                          {issue.category}
                        </span>
                      </td>
                      <td className="px-6 py-4 align-top">
                        <span className={`inline-flex rounded-full px-3 py-1 text-xs font-medium ${severityClass}`}>
                          {issue.severity}
                        </span>
                      </td>
                      <td className="px-6 py-4 align-top">
                        <IssueVoteButtons
                          issueId={issue._id}
                          voteState={voteStates[issue._id]}
                          votes={issue.votes}
                          onVote={handleVote}
                        />
                      </td>
                      <td className="px-6 py-4 align-top">
                        <span className={`inline-flex rounded-full px-3 py-1 text-xs font-medium ${statusClass}`}>
                          {issue.status}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex flex-wrap gap-2">
                          {STATUS_OPTIONS.map((option) => (
                            <button
                              key={option}
                              type="button"
                              disabled={updatingId === issue._id || issue.status === option}
                              onClick={() => handleStatusUpdate(issue._id, option)}
                              className={`rounded-lg border px-3 py-1 text-xs font-medium transition ${
                                issue.status === option
                                  ? 'border-primary bg-primary/10 text-primary'
                                  : 'border-slate-700 text-slate-200 hover:border-primary hover:text-primary'
                              } ${updatingId === issue._id ? 'cursor-not-allowed opacity-60' : ''}`}
                            >
                              {option}
                            </button>
                          ))}
                          <button
                            type="button"
                            onClick={() => handleSelectIssue(issue)}
                            className="rounded-lg border border-slate-700 px-3 py-1 text-xs font-medium text-slate-200 transition hover:border-primary hover:text-primary"
                          >
                            Focus details
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {selectedIssue && (
        <section className="grid gap-6 rounded-lg border border-slate-800 bg-slate-900/80 p-6 shadow-md lg:grid-cols-5">
          <header className="lg:col-span-5 flex flex-col gap-1">
            <h3 className="text-lg font-semibold text-slate-100">Issue details</h3>
            <p className="text-sm text-slate-400">
              Review attachments and quick actions for “{selectedIssue.title}”.
            </p>
          </header>

          <article className="lg:col-span-3 space-y-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Reporter</p>
              <p className="mt-1 text-sm text-slate-200">{selectedIssue.createdBy?.name ?? 'Anonymous user'}</p>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Description</p>
              <p className="mt-1 text-sm text-slate-200">{selectedIssue.description || 'No description provided.'}</p>
            </div>
            <div className="flex flex-wrap gap-2 text-xs font-medium">
              <span className="rounded-full bg-slate-200 px-3 py-1 text-slate-700">{selectedIssue.category}</span>
              <span
                className={`rounded-full px-3 py-1 ${
                  selectedIssue.severity
                    ? {
                        low: 'bg-emerald-100 text-emerald-700',
                        medium: 'bg-amber-100 text-amber-700',
                        high: 'bg-rose-100 text-rose-700'
                      }[selectedIssue.severity?.toLowerCase?.() ?? ''] ?? 'bg-slate-200 text-slate-700'
                    : 'bg-slate-200 text-slate-700'
                }`}
              >
                {selectedIssue.severity ?? 'unknown'} severity
              </span>
              <span className={`rounded-full px-3 py-1 ${statusBadgeClass[selectedIssue.status] ?? 'bg-slate-200 text-slate-700'}`}>
                {selectedIssue.status}
              </span>
            </div>
            <IssueVoteButtons
              issueId={selectedIssue._id}
              voteState={voteStates[selectedIssue._id]}
              votes={selectedIssue.votes}
              onVote={handleVote}
            />
          </article>

          <aside className="lg:col-span-2 space-y-4">
            <div className="rounded-lg border border-slate-700 bg-slate-900/70 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Quick actions</p>
              <div className="mt-3 flex flex-col gap-2">
                {selectedIssue.imageUrl ? (
                  <button
                    type="button"
                    onClick={() => handlePreviewImage(selectedIssue)}
                    className="rounded-lg border border-slate-700 px-3 py-2 text-sm font-medium text-slate-200 transition hover:border-primary hover:text-primary"
                  >
                    View attached image
                  </button>
                ) : (
                  <span className="text-xs text-slate-500">No image submitted.</span>
                )}
                <button
                  type="button"
                  onClick={() => handleViewOnMap(selectedIssue)}
                  className="rounded-lg border border-slate-700 px-3 py-2 text-sm font-medium text-slate-200 transition hover:border-primary hover:text-primary"
                >
                  View location on map
                </button>
              </div>
            </div>

            {selectedIssue.imageUrl && (
              <div className="rounded-lg border border-slate-700 bg-slate-900/70 p-2">
                <img
                  src={selectedIssue.imageUrl}
                  alt={selectedIssue.title}
                  className="h-40 w-full rounded-md object-cover"
                />
              </div>
            )}
          </aside>
        </section>
      )}

      {imagePreview.url && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 px-4 py-6">
          <div className="relative w-full max-w-3xl rounded-lg border border-slate-700 bg-slate-900 p-4 shadow-lg">
            <button
              type="button"
              onClick={() => setImagePreview({ url: '', title: '' })}
              className="absolute right-4 top-4 rounded-lg border border-slate-600 px-2 py-1 text-xs font-semibold text-slate-300 transition hover:border-primary hover:text-primary"
            >
              Close
            </button>
            <h3 className="mb-4 pr-12 text-lg font-semibold text-slate-100">{imagePreview.title}</h3>
            <img
              src={imagePreview.url}
              alt={imagePreview.title}
              className="max-h-[70vh] w-full rounded-lg object-contain"
            />
          </div>
        </div>
      )}
    </section>
  );
}

export default DashboardPage;
