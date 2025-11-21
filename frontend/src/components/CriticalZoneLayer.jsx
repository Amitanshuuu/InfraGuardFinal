import { memo, useMemo } from 'react';
import { Circle, Tooltip } from 'react-leaflet';

const CATEGORY_COLORS = {
  pothole: '#e11d48',
  road: '#e11d48',
  'road crack': '#e11d48',
  garbage: '#f59e0b',
  waste: '#f59e0b',
  water: '#0ea5e9',
  waterlogging: '#0ea5e9',
  flood: '#0ea5e9'
};

const getCategoryColor = (category) => {
  if (!category) {
    return '#6b7280';
  }
  const key = category.toLowerCase();
  return CATEGORY_COLORS[key] ?? '#6b7280';
};

const CriticalZoneLayer = ({ zones = [], onZoneClick, radiusMeters = 200 }) => {
  const renderedZones = useMemo(() => {
    if (!Array.isArray(zones)) {
      return [];
    }

    return zones.filter((zone) => {
      if (!zone?.center) {
        return false;
      }
      const { lat, lng } = zone.center;
      return typeof lat === 'number' && typeof lng === 'number' && !Number.isNaN(lat) && !Number.isNaN(lng);
    });
  }, [zones]);

  return renderedZones.map((zone) => {
    const { center, category, count } = zone;
    const color = getCategoryColor(category);
    const key = `${category ?? 'unknown'}-${center.lat.toFixed(6)}-${center.lng.toFixed(6)}`;

    return (
      <Circle
        key={key}
        center={[center.lat, center.lng]}
        radius={radiusMeters}
        pathOptions={{
          color,
          weight: 2,
          dashArray: '6 8',
          fillColor: color,
          fillOpacity: 0.35,
          className: 'pointer-events-auto'
        }}
        eventHandlers={{
          click: (event) => {
            if (event?.originalEvent) {
              event.originalEvent.preventDefault();
              event.originalEvent.stopPropagation();
            }
            if (typeof onZoneClick === 'function') {
              onZoneClick(zone);
            }
          }
        }}
        bubblingMouseEvents={false}
      >
        <Tooltip direction="top" offset={[0, -12]} opacity={0.95} className="text-xs font-medium text-slate-100">
          <div className="flex flex-col gap-1">
            <span className="font-semibold text-sm">Critical zone</span>
            <span>Category: {category ?? 'Unknown'}</span>
            <span>Reports: {count ?? 0}</span>
            <span className="text-[11px] text-slate-200/80">Click to view nearby issues</span>
          </div>
        </Tooltip>
      </Circle>
    );
  });
};

export default memo(CriticalZoneLayer);
