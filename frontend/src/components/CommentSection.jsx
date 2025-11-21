// TEMP: restored by automation — verify and remove if needed
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import apiClient from '../api/axios.js';
import getSocket from '../lib/socket.js';

// Note: assumes getSocket() yields a shared Socket.IO client emitting { issueId, comment } payloads for issue:commentAdded.
const PLACEHOLDER = 'Share an update or add helpful context…';

const SIGNATURE_WINDOW_MS = 2000;
const SOCKET_FLUSH_DELAY_MS = 120;

const formatTs = (value) => {
	if (!value) return '';
	try {
		return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
	} catch (e) {
		return value;
	}
};

function CommentSection({ issueId, initialCount = 0 }) {
	const [comments, setComments] = useState([]);
	const [open, setOpen] = useState(false);
	const [loading, setLoading] = useState(false);
	const [error, setError] = useState('');
	const [text, setText] = useState('');
	const [submitting, setSubmitting] = useState(false);
	const [count, setCount] = useState(initialCount);
	const seenCommentIdsRef = useRef(new Set());
	const recentSignaturesRef = useRef([]);
	const socketQueueRef = useRef([]);
	const socketTimerRef = useRef(null);

	const registerComment = useCallback((incoming) => {
		if (!incoming) return false;

		const commentId = incoming._id ? incoming._id.toString() : null;
		const now = incoming.createdAt ? new Date(incoming.createdAt).getTime() : Date.now();
		const author = incoming.user?._id ?? incoming.user?.id ?? incoming.user ?? 'anon';
		const signature = `${author}|${(incoming.text ?? '').trim().toLowerCase()}|${Math.round(now / 1000)}`;

		const cutoff = now - SIGNATURE_WINDOW_MS;
		recentSignaturesRef.current = recentSignaturesRef.current.filter((entry) => entry.timestamp >= cutoff);

		if (commentId && seenCommentIdsRef.current.has(commentId)) {
			return false;
		}

		if (!commentId) {
			const hasRecent = recentSignaturesRef.current.some(
				(entry) => entry.signature === signature && Math.abs(entry.timestamp - now) <= SIGNATURE_WINDOW_MS
			);
			if (hasRecent) {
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
	}, []);

	// Load comments when opened first time
	useEffect(() => {
		if (!open || comments.length || !issueId) return; // already loaded or closed
		let cancelled = false;
		const load = async () => {
			setLoading(true);
			setError('');
			try {
				const response = await apiClient.get(`/comments/${issueId}`);
				const items = Array.isArray(response.data?.comments) ? response.data.comments : [];
				if (!cancelled) {
					setComments(items);
					setCount(items.length);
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
				}
			} catch (err) {
				if (!cancelled) {
					setError(err.response?.data?.message || err.message || 'Unable to load comments.');
				}
			} finally {
				if (!cancelled) setLoading(false);
			}
		};
		load();
		return () => { cancelled = true; };
	}, [open, issueId, comments.length]);

	// Socket realtime listener
	useEffect(() => {
		if (!issueId) return;
		const socket = getSocket();
		const flushQueue = () => {
			const queue = socketQueueRef.current;
			socketQueueRef.current = [];
			socketTimerRef.current = null;
			queue.forEach((incoming) => {
				if (registerComment(incoming)) {
					setCount((prev) => prev + 1);
				}
			});
		};

		const scheduleFlush = () => {
			if (socketTimerRef.current) {
				return;
			}
			socketTimerRef.current = setTimeout(flushQueue, SOCKET_FLUSH_DELAY_MS);
		};

		const handler = (payload) => {
			if (!payload || payload.issueId !== issueId) return;
			const incoming = payload.comment;
			if (!incoming) return;
			socketQueueRef.current.push(incoming);
			scheduleFlush();
		};
		socket.on('issue:commentAdded', handler);
		return () => {
			socket.off('issue:commentAdded', handler);
			if (socketTimerRef.current) {
				clearTimeout(socketTimerRef.current);
				socketTimerRef.current = null;
			}
			socketQueueRef.current = [];
		};
	}, [issueId, registerComment]);

	const submit = async (e) => {
		e.preventDefault();
		if (!text.trim() || submitting) return;
		setSubmitting(true);
		setError('');
		try {
			const response = await apiClient.post('/comments', { issueId, text: text.trim() });
			const saved = response.data?.comment;
			if (saved) {
				if (registerComment(saved)) {
					setCount((prev) => prev + 1);
				}
				setText('');
			} else {
				throw new Error('Comment save failed');
			}
		} catch (err) {
			setError(err.response?.data?.message || err.message || 'Unable to post comment.');
		} finally {
			setSubmitting(false);
		}
	};

	const countLabel = useMemo(() => {
		if (!count) return 'No comments yet';
		if (count === 1) return '1 comment';
		return `${count} comments`;
	}, [count]);

	return (
		<div className="space-y-3">
			<div className="flex items-center justify-between">
				<h4 className="text-sm font-semibold text-slate-100">Comments</h4>
				<button
					type="button"
					onClick={() => setOpen((p) => !p)}
					className="rounded-lg border border-slate-700 px-3 py-1 text-xs font-medium text-slate-300 transition hover:border-primary hover:text-primary"
				>
					{open ? 'Hide' : 'View'} ({countLabel})
				</button>
			</div>
			{open && (
				<div className="space-y-3">
					<form onSubmit={submit} className="space-y-2">
						<textarea
							rows={3}
							maxLength={600}
							value={text}
							disabled={submitting}
							onChange={(e) => setText(e.target.value)}
							placeholder={PLACEHOLDER}
							className="w-full resize-none rounded-2xl border border-slate-700 bg-slate-900/80 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30 disabled:cursor-not-allowed disabled:opacity-60"
						/>
						<div className="flex justify-between items-center text-xs text-slate-500">
							<span>{text.length}/600</span>
							<button
								type="submit"
								disabled={!text.trim() || submitting}
								className="rounded-full bg-primary px-4 py-1.5 text-xs font-semibold text-slate-900 shadow-sm transition hover:bg-primary-dark disabled:cursor-not-allowed disabled:opacity-60"
							>
								{submitting ? 'Posting…' : 'Post'}
							</button>
						</div>
					</form>
					{error && (
						<div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-200">{error}</div>
					)}
					{loading ? (
						<p className="text-xs text-slate-400">Loading comments…</p>
					) : comments.length === 0 ? (
						<p className="text-xs text-slate-400">No comments yet.</p>
					) : (
						<ul className="space-y-2 max-h-64 overflow-y-auto pr-1">
							{comments.map((c) => (
								<li
									key={c._id}
									className="rounded-xl border border-slate-800 bg-slate-900/70 p-3 text-xs text-slate-200"
								>
									<div className="flex justify-between mb-1">
										<span className="font-semibold">{c.user?.name || 'Community member'}</span>
										<time className="text-slate-400" dateTime={c.createdAt}>{formatTs(c.createdAt)}</time>
									</div>
									<p className="whitespace-pre-wrap leading-relaxed text-slate-100 text-sm">{c.text}</p>
								</li>
							))}
						</ul>
					)}
				</div>
			)}
		</div>
	);
}

export default CommentSection;

