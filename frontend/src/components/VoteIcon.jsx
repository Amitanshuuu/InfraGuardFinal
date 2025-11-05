const ARROW_PATH = {
  up: 'M12 6l5 5h-3v6h-4v-6H7l5-5z',
  down: 'M12 18l-5-5h3V7h4v6h3l-5 5z'
};

const VoteIcon = ({ direction = 'up', active = false, className = '' }) => {
  const normalized = direction === 'down' ? 'down' : 'up';
  const path = ARROW_PATH[normalized];

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className={`h-4 w-4 transition-transform ${active ? 'scale-110' : ''} ${className}`.trim()}
      focusable="false"
    >
      <circle
        cx="12"
        cy="12"
        r="9.25"
        fill={active ? 'currentColor' : 'none'}
        fillOpacity={active ? 0.12 : 0}
        stroke="currentColor"
        strokeOpacity={active ? 0.6 : 0.35}
        strokeWidth="1.5"
      />
      <path d={path} fill="currentColor" />
    </svg>
  );
};

export default VoteIcon;
