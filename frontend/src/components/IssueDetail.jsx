import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import apiClient from '../api/axios.js';
import getSocket from '../lib/socket.js'; // TEMP: realtime comments & status updates
import PointsBadge from './PointsBadge.jsx';

const COMMENT_PLACEHOLDER = 'Share an update or add helpful context…';

/*
 * Manual test checklist:
 * 1. Load an issue in each status (Open, In Progress, Resolved) and verify the progress bar fills to 0%, 50%, and 100% respectively; confirm it updates after status changes via socket events.
 * 2. Post a comment once and ensure it appears only once locally and in another tab listening to the same issue.
 * 3. Rapidly press the submit button twice; expect only one persisted comment and no duplicate socket entries.
 *
 * Assumptions:
 * - authUser objects provide a stable string identifier via authUser._id for comment deduplication.
 */

const STATUS_PROGRESS = {
  Open: { percent: 0, label: 'Open' },
  Acknowledged: { percent: 33, label: 'Acknowledged' },
  'In Progress': { percent: 66, label: 'In Progress' },
  Resolved: { percent: 100, label: 'Resolved' }
};

const STATUS_ACCENTS = {
  Open: {
    bar: 'bg-rose-500',
    badge: 'border border-rose-500/40 bg-rose-500/10 text-rose-200'
  },
  Acknowledged: {
    bar: 'bg-amber-500',
    badge: 'border border-amber-500/40 bg-amber-500/10 text-amber-100'
  },
  'In Progress': {
    bar: 'bg-yellow-400',
    badge: 'border border-yellow-400/40 bg-yellow-400/10 text-yellow-100'
  },
  Resolved: {
    bar: 'bg-emerald-500',
    badge: 'border border-emerald-500/40 bg-emerald-500/10 text-emerald-100'
  }
};

const DEFAULT_STATUS_PROGRESS = { percent: 0, label: 'Open' };

const SIGNATURE_WINDOW_MS = 2000;
const SOCKET_FLUSH_DELAY_MS = 120;

const formatTimestamp = (value) => {
  if (!value) {
    return '';
  }

  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short'
    }).format(new Date(value));
  } catch (error) {
    return value;
  }
};

function IssueDetail({
  issue,
  authUser,
  statusOptions,
  statusBadgeClass,
  canManageStatus,
  updatingId,
  onStatusChange,
  renderStatusProgress,
  VoteButtonsComponent,
  voteProps,
  onPreviewImage,
  onViewOnMap
}) {
  const [comments, setComments] = useState([]);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentsError, setCommentsError] = useState('');
  const [commentText, setCommentText] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const seenCommentIdsRef = useRef(new Set());
  const recentSignaturesRef = useRef([]);
  const socketQueueRef = useRef([]);
  const socketTimerRef = useRef(null);

  const issueId = issue?._id;
  const canComment = Boolean(authUser?._id);
  const VoteButtons = VoteButtonsComponent;

  const registerComment = useCallback(
    (incoming) => {
      if (!incoming) {
        return false;
      }

      const commentId = incoming._id ? incoming._id.toString() : null;
      const now = incoming.createdAt ? new Date(incoming.createdAt).getTime() : Date.now();

      const signatureSeed = `${incoming.user?._id ?? incoming.user?.id ?? incoming.user ?? 'anon'}|${(incoming.text ?? '').trim().toLowerCase()}`;
      const signature = `${signatureSeed}|${Math.round(now / 1000)}`;

      const pruneCutoff = now - SIGNATURE_WINDOW_MS;
      recentSignaturesRef.current = recentSignaturesRef.current.filter((entry) => entry.timestamp >= pruneCutoff);

      if (commentId && seenCommentIdsRef.current.has(commentId)) {
        return false;
      }

      if (!commentId) {
        const hasRecentMatch = recentSignaturesRef.current.some(
          (entry) => entry.signature === signature && Math.abs(entry.timestamp - now) <= SIGNATURE_WINDOW_MS
        );
        if (hasRecentMatch) {
          return false;
        }
      }

      if (commentId) {
        seenCommentIdsRef.current.add(commentId);
      }

      recentSignaturesRef.current.push({ signature, timestamp: now });

      setComments((prev) => {
        const filtered = commentId ? prev.filter((comment) => comment?._id !== commentId) : prev;
        return [incoming, ...filtered];
      });

      return true;
    },
    []
  );

  useEffect(() => {
    setCommentText('');
    setComments([]);
    seenCommentIdsRef.current = new Set();
    recentSignaturesRef.current = [];
    if (!issueId) {
      return;
    }

    let cancelled = false;

    const load = async () => {
      setCommentsLoading(true);
      setCommentsError('');

      try {
        const response = await apiClient.get(`/comments/${issueId}`);
        if (cancelled) {
          return;
        }
        const items = Array.isArray(response.data?.comments) ? response.data.comments : [];
        setComments(items);
        const seededIds = items.map((item) => (item?._id ? item._id.toString() : null)).filter(Boolean);
        seenCommentIdsRef.current = new Set(seededIds);
        const now = Date.now();
        recentSignaturesRef.current = items
          .map((item) => {
            const timestamp = item.createdAt ? new Date(item.createdAt).getTime() : now;
            return {
              signature: `${item.user?._id ?? item.user?.id ?? item.user ?? 'anon'}|${(item.text ?? '').trim().toLowerCase()}|${Math.round(timestamp / 1000)}`,
              timestamp
            };
          })
          .filter((entry) => Number.isFinite(entry.timestamp) && now - entry.timestamp <= SIGNATURE_WINDOW_MS);
      } catch (error) {
        if (cancelled) {
          return;
        }
        const message = error.response?.data?.message || error.message || 'Unable to load comments.';
        setCommentsError(message);
      } finally {
        if (!cancelled) {
          setCommentsLoading(false);
        }
      }
    };

    load();

    return () => {
      cancelled = true;
    };
  }, [issueId]);

  const commentCountLabel = useMemo(() => {
    if (!comments?.length) {
      return 'No comments yet';
    }
    if (comments.length === 1) {
      return '1 comment';
    }
    return `${comments.length} comments`;
  }, [comments]);

  const handleSubmitComment = async (event) => {
    event.preventDefault();
    if (!issueId || !canComment || !commentText.trim() || isSubmitting) {
      return;
    }

    setIsSubmitting(true);
    setCommentsError('');

    try {
      const response = await apiClient.post('/comments', {
        issueId,
        text: commentText.trim()
      });

      const saved = response.data?.comment;
      if (saved) {
        setCommentText('');
        registerComment(saved);
      } else {
        throw new Error('Comment save failed');
      }
    } catch (error) {
      const message = error.response?.data?.message || error.message || 'Unable to post comment.';
      setCommentsError(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Socket listeners for comments & status updates
  useEffect(() => {
    if (!issueId) return;
    const socket = getSocket();
    const flushQueue = () => {
      const queue = socketQueueRef.current;
      socketQueueRef.current = [];
      socketTimerRef.current = null;
      queue.forEach((incoming) => {
        registerComment(incoming);
      });
    };

    const scheduleFlush = () => {
      if (socketTimerRef.current) {
        return;
      }
      socketTimerRef.current = setTimeout(flushQueue, SOCKET_FLUSH_DELAY_MS);
    };

    const commentHandler = (payload) => {
      if (!payload || payload.issueId !== issueId) return;
      const incoming = payload.comment;
      if (!incoming) return;
      socketQueueRef.current.push(incoming);
      scheduleFlush();
    };
    const statusHandler = (payload) => {
      if (!payload || payload.issueId !== issueId) return;
      if (payload.status && issue && issue.status !== payload.status) {
        // Shallow mutation; parent component expected to re-render on prop change if source updated elsewhere.
        issue.status = payload.status; // TEMP: consider lifting issue state if mutation becomes problematic.
      }
    };
    socket.on('issue:commentAdded', commentHandler);
    socket.on('issue:statusUpdated', statusHandler);
    return () => {
      socket.off('issue:commentAdded', commentHandler);
      socket.off('issue:statusUpdated', statusHandler);
      if (socketTimerRef.current) {
        clearTimeout(socketTimerRef.current);
        socketTimerRef.current = null;
      }
      socketQueueRef.current = [];
    };
  }, [issueId, issue, registerComment]);

  if (!issue) {
    return null;
  }

  const progressMeta = STATUS_PROGRESS[issue.status] ?? DEFAULT_STATUS_PROGRESS;
  const progressPercent = Math.max(0, Math.min(100, progressMeta.percent));
  const statusLabel = progressMeta.label;
  const accent = STATUS_ACCENTS[issue.status] ?? { bar: 'bg-slate-500', badge: 'border border-slate-600 bg-slate-800/60 text-slate-200' };

  return (
    <section className="grid gap-6 rounded-lg border border-slate-800 bg-slate-900/80 p-6 shadow-md lg:grid-cols-5">
      <header className="lg:col-span-5 flex flex-col gap-1">
        <h3 className="text-lg font-semibold text-slate-100">Issue details</h3>
        <p className="text-sm text-slate-400">
          Review attachments, coordinate actions, and share updates for “{issue.title}”.
        </p>
      </header>

      <article className="lg:col-span-3 space-y-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Reporter</p>
          <div className="mt-1 flex items-center justify-between">
            <p className="text-sm text-slate-200">{issue.createdBy?.name ?? 'Anonymous user'}</p>
            {issue.createdBy?._id && (
              <PointsBadge userId={issue.createdBy._id} variant="mini" />
            )}
          </div>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Description</p>
          <p className="mt-1 text-sm text-slate-200">{issue.description || 'No description provided.'}</p>
        </div>
        <div className="flex flex-wrap gap-2 text-xs font-medium">
          <span className="rounded-full bg-slate-200 px-3 py-1 text-slate-700">{issue.category}</span>
          <span
            className={`rounded-full px-3 py-1 ${
              issue.severity
                ? {
                    low: 'bg-emerald-100 text-emerald-700',
                    medium: 'bg-amber-100 text-amber-700',
                    high: 'bg-rose-100 text-rose-700'
                  }[issue.severity?.toLowerCase?.() ?? ''] ?? 'bg-slate-200 text-slate-700'
                : 'bg-slate-200 text-slate-700'
            }`}
          >
            {issue.severity ?? 'unknown'} severity
          </span>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Status</p>
          <div className="mt-2 flex flex-wrap items-center gap-3 text-xs font-medium">
            <span className={`inline-flex rounded-full px-3 py-1 ${statusBadgeClass[issue.status] ?? accent.badge}`}>
              {issue.status}
            </span>
            {canManageStatus && (
              <select
                aria-label="Update selected issue status"
                className="rounded-lg border border-slate-700 bg-slate-950/70 px-3 py-2 text-xs text-slate-100 transition focus:border-primary focus:outline-none focus:ring-0 disabled:cursor-not-allowed disabled:opacity-60"
                value={issue.status}
                onChange={(event) => {
                  const nextStatus = event.target.value;
                  if (nextStatus !== issue.status) {
                    onStatusChange(issue._id, nextStatus);
                  }
                }}
                disabled={updatingId === issue._id}
              >
                {statusOptions.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            )}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-3 text-xs">
            <div
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progressPercent}
              className="relative h-3 w-48 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700"
            >
              <span
                className={`absolute inset-y-0 left-0 rounded-full transition-[width] duration-300 ease-out ${accent.bar}`}
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <span className={`inline-flex items-center rounded-full px-3 py-1 font-semibold ${statusBadgeClass[issue.status] ?? accent.badge}`}>
              {statusLabel} · {progressPercent}%
            </span>
          </div>
          {typeof renderStatusProgress === 'function' ? renderStatusProgress(issue.status) : null}
        </div>
        {VoteButtons && voteProps ? <VoteButtons {...voteProps} /> : null}
      </article>

      <aside className="lg:col-span-2 space-y-4">
        <div className="rounded-lg border border-slate-700 bg-slate-900/70 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Quick actions</p>
          <div className="mt-3 flex flex-col gap-2">
            {issue.imageUrl ? (
              <button
                type="button"
                onClick={() => onPreviewImage(issue)}
                className="rounded-lg border border-slate-700 px-3 py-2 text-sm font-medium text-slate-200 transition hover:border-primary hover:text-primary"
              >
                View attached image
              </button>
            ) : (
              <span className="text-xs text-slate-500">No image submitted.</span>
            )}
            <button
              type="button"
              onClick={() => onViewOnMap(issue)}
              className="rounded-lg border border-slate-700 px-3 py-2 text-sm font-medium text-slate-200 transition hover:border-primary hover:text-primary"
            >
              View location on map
            </button>
          </div>
        </div>

        {issue.imageUrl && (
          <div className="rounded-lg border border-slate-700 bg-slate-900/70 p-2">
            <img src={issue.imageUrl} alt={issue.title} className="h-40 w-full rounded-md object-cover" />
          </div>
        )}
      </aside>

      <div className="lg:col-span-5 space-y-4 rounded-lg border border-slate-800 bg-slate-950/60 p-5">
        <div className="flex items-center justify-between">
          <h4 className="text-base font-semibold text-slate-100">Comments</h4>
          <span className="text-xs font-medium uppercase tracking-wide text-slate-400">{commentCountLabel}</span>
        </div>

        <div className="max-h-64 space-y-3 overflow-y-auto pr-1">
          {commentsLoading ? (
            <p className="text-sm text-slate-400">Loading comments…</p>
          ) : comments.length === 0 ? (
            <p className="text-sm text-slate-400">Be the first to add a comment.</p>
          ) : (
            comments.map((comment) => {
              const commentId = comment?._id ?? `${comment.text}-${comment.createdAt}`;
              const authorName = comment?.user?.name ?? 'Community member';

              return (
                <div
                  key={commentId}
                  className="rounded-2xl border border-slate-800/60 bg-slate-900/70 p-3 shadow-sm shadow-slate-950/30"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                    <span className="font-semibold text-slate-200">{authorName}</span>
                    <time dateTime={comment.createdAt}>{formatTimestamp(comment.createdAt)}</time>
                  </div>
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-100">
                    {comment.text}
                  </p>
                </div>
              );
            })
          )}
        </div>

        {commentsError && (
          <div className="rounded-lg border border-red-500/20 bg-red-500/10 px-4 py-2 text-xs text-red-200 shadow-sm">
            {commentsError}
          </div>
        )}

        <form className="space-y-3" onSubmit={handleSubmitComment}>
          <textarea
            value={commentText}
            onChange={(event) => setCommentText(event.target.value)}
            placeholder={canComment ? COMMENT_PLACEHOLDER : 'Sign in to join the conversation.'}
            rows={3}
            maxLength={600}
            className="w-full resize-none rounded-2xl border border-slate-700 bg-slate-900/80 px-4 py-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30 disabled:cursor-not-allowed disabled:opacity-60"
            disabled={!canComment || isSubmitting}
          />
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>{canComment ? 'Keep comments constructive and on topic.' : 'You need to be signed in to comment.'}</span>
            <button
              type="submit"
              disabled={!canComment || isSubmitting || !commentText.trim()}
              className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-slate-900 shadow-sm transition hover:bg-primary-dark disabled:cursor-not-allowed disabled:opacity-70"
            >
              {isSubmitting ? 'Posting…' : 'Post comment'}
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}

export default IssueDetail;
