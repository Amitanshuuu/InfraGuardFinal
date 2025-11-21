import { memo, useMemo, useState } from 'react';
import apiClient from '../api/axios.js';

const formatCoord = (value) => {
  if (typeof value !== 'number' || Number.isNaN(value)) {
    return '—';
  }
  return value.toFixed(4);
};

const CriticalZoneList = ({ zones = [], onViewZone, emptyMessage = 'No critical zones detected yet.' }) => {
  const [loadingIds, setLoadingIds] = useState(new Set());
  const [issuesByZone, setIssuesByZone] = useState(new Map());
  const [errorByZone, setErrorByZone] = useState(new Map());

  const sortedZones = useMemo(() => {
    return [...zones].sort((a, b) => (b.count ?? 0) - (a.count ?? 0));
  }, [zones]);

  const handleLazyLoadIssues = async (zone) => {
    if (!zone || !Array.isArray(zone.issueIds) || zone.issueIds.length === 0) {
      return;
    }

    const zoneKey = `${zone.category}-${zone.center?.lat?.toFixed?.(4)}-${zone.center?.lng?.toFixed?.(4)}`;
    if (issuesByZone.has(zoneKey) || loadingIds.has(zoneKey)) {
      return;
    }

    setLoadingIds((prev) => new Set(prev).add(zoneKey));
    setErrorByZone((prev) => {
      const next = new Map(prev);
      next.delete(zoneKey);
      return next;
    });

    try {
      const response = await apiClient.get('/issues');
      const items = Array.isArray(response.data) ? response.data : [];
      const zoneIssues = items.filter((issue) => zone.issueIds.includes(issue._id)).slice(0, 5);
      setIssuesByZone((prev) => {
        const next = new Map(prev);
        next.set(zoneKey, zoneIssues);
        return next;
      });
    } catch (error) {
      setErrorByZone((prev) => {
        const next = new Map(prev);
        next.set(zoneKey, error.response?.data?.message || error.message || 'Unable to load issue details.');
        return next;
      });
    } finally {
      setLoadingIds((prev) => {
        const next = new Set(prev);
        next.delete(zoneKey);
        return next;
      });
    }
  };

  if (sortedZones.length === 0) {
    return (
      <div className="rounded-lg border border-slate-800 bg-slate-900/70 px-4 py-6 text-sm text-slate-400">
        {emptyMessage}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {sortedZones.map((zone) => {
        const key = `${zone.category}-${zone.center?.lat?.toFixed?.(4)}-${zone.center?.lng?.toFixed?.(4)}`;
        const issues = issuesByZone.get(key) ?? [];
        const loadError = errorByZone.get(key);
        const isLoading = loadingIds.has(key);
        const label = `${formatCoord(zone.center?.lat)}, ${formatCoord(zone.center?.lng)}`;

        return (
          <article
            key={key}
            className="rounded-lg border border-slate-800 bg-slate-900/60 p-3 shadow-sm transition hover:border-primary/60 hover:shadow-lg hover:shadow-primary/10"
          >
            <div className="flex flex-col gap-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-100">{zone.category ?? 'Unknown category'}</p>
                <p className="truncate text-xs text-slate-500">Center: {label}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex shrink-0 items-center rounded-full border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs font-semibold text-slate-200">
                  {zone.count ?? 0} reports
                </span>
                {typeof onViewZone === 'function' && (
                  <button
                    type="button"
                    onClick={() => onViewZone(zone)}
                    className="shrink-0 rounded-lg border border-primary px-2.5 py-1 text-xs font-semibold text-primary transition hover:bg-primary/10"
                  >
                    View on map
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleLazyLoadIssues(zone)}
                  className="shrink-0 rounded-lg border border-slate-700 px-2.5 py-1 text-xs font-semibold text-slate-200 transition hover:border-primary hover:text-primary"
                >
                  View issues
                </button>
              </div>
            </div>
            {(isLoading || loadError || issues.length > 0) && (
              <div className="mt-2 space-y-1 text-xs text-slate-300">
                {isLoading ? (
                  <p className="text-slate-400">Loading related issues…</p>
                ) : loadError ? (
                  <p className="break-words text-rose-300">{loadError}</p>
                ) : issues.length > 0 ? (
                  <ul className="list-disc space-y-1 pl-5">
                    {issues.map((issue) => (
                      <li key={issue._id} className="truncate" title={issue.title ?? 'Untitled issue'}>
                        {issue.title ?? 'Untitled issue'}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            )}
          </article>
        );
      })}
    </div>
  );
};

export default memo(CriticalZoneList);
