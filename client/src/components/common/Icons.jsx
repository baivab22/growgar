const base = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.7,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  viewBox: "0 0 24 24",
  "aria-hidden": true,
};

const makeIcon = (path) => {
  const Icon = ({ className = "h-4 w-4" }) => (
    <svg {...base} className={className}>
      {path}
    </svg>
  );
  return Icon;
};

export const ArrowRight = makeIcon(
  <>
    <path d="M4 12h15" />
    <path d="m13 6 6 6-6 6" />
  </>
);

export const ArrowUpRight = makeIcon(
  <>
    <path d="M6 18 18 6" />
    <path d="M8 6h10v10" />
  </>
);

export const Search = makeIcon(
  <>
    <circle cx="11" cy="11" r="6.5" />
    <path d="m16 16 4.5 4.5" />
  </>
);

export const Play = makeIcon(<path d="M8 5.5v13l10-6.5-10-6.5Z" />);

export const Check = makeIcon(<path d="m5 12.5 4.5 4.5L19 7" />);

export const Lock = makeIcon(
  <>
    <rect x="5" y="10.5" width="14" height="10" rx="1.5" />
    <path d="M8.5 10.5V7a3.5 3.5 0 0 1 7 0v3.5" />
  </>
);

export const Star = makeIcon(
  <path d="m12 3.6 2.5 5.1 5.6.8-4 3.9 1 5.6-5.1-2.7-5 2.7 1-5.6-4-3.9 5.6-.8L12 3.6Z" />
);

export const Close = makeIcon(
  <>
    <path d="m6 6 12 12" />
    <path d="M18 6 6 18" />
  </>
);

export const Eye = makeIcon(
  <>
    <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
    <circle cx="12" cy="12" r="3" />
  </>
);

export const EyeOff = makeIcon(
  <>
    <path d="M4 4l16 16" />
    <path d="M10.7 6a9.8 9.8 0 0 1 1.3-.1c6 0 9.5 6.1 9.5 6.1a16.5 16.5 0 0 1-2.5 3.2" />
    <path d="M6.5 8.2A16.5 16.5 0 0 0 2.5 12S6 18.1 12 18.1c1.3 0 2.6-.3 3.7-.9" />
    <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
  </>
);

export const Menu = makeIcon(
  <>
    <path d="M4 7h16" />
    <path d="M4 12h16" />
    <path d="M4 17h16" />
  </>
);

export const Certificate = makeIcon(
  <>
    <circle cx="12" cy="9" r="5.5" />
    <path d="m9 13.5-1.5 7L12 18l4.5 2.5-1.5-7" />
  </>
);

export const Book = makeIcon(
  <>
    <path d="M4 5.5h6a2.5 2.5 0 0 1 2 2.5v11a3 3 0 0 0-2-1.8H4V5.5Z" />
    <path d="M20 5.5h-6a2.5 2.5 0 0 0-2 2.5v11a3 3 0 0 1 2-1.8h6V5.5Z" />
  </>
);

export const User = makeIcon(
  <>
    <circle cx="12" cy="8.5" r="3.5" />
    <path d="M5.5 19c.5-3.3 3-5.2 6.5-5.2s6 1.9 6.5 5.2" />
  </>
);

export const Users = makeIcon(
  <>
    <circle cx="9" cy="8.5" r="3.2" />
    <path d="M3.5 19c.4-3 2.4-4.7 5.5-4.7s5.1 1.7 5.5 4.7" />
    <path d="M16 5.7a3 3 0 0 1 0 5.7" />
    <path d="M17 14.6c2.1.4 3.2 1.9 3.5 4.4" />
  </>
);

export const Clock = makeIcon(
  <>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 7.5V12l3.2 2" />
  </>
);

export const Grid = makeIcon(
  <>
    <rect x="4" y="4" width="6.5" height="6.5" rx="0.5" />
    <rect x="13.5" y="4" width="6.5" height="6.5" rx="0.5" />
    <rect x="4" y="13.5" width="6.5" height="6.5" rx="0.5" />
    <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="0.5" />
  </>
);

export const Plus = makeIcon(
  <>
    <path d="M12 5v14" />
    <path d="M5 12h14" />
  </>
);

export const ChevronDown = makeIcon(<path d="m6 9 6 6 6-6" />);

export const Sliders = makeIcon(
  <>
    <line x1="4" y1="21" x2="4" y2="14" />
    <line x1="4" y1="10" x2="4" y2="3" />
    <line x1="12" y1="21" x2="12" y2="12" />
    <line x1="12" y1="8" x2="12" y2="3" />
    <line x1="20" y1="21" x2="20" y2="16" />
    <line x1="20" y1="12" x2="20" y2="3" />
    <line x1="1" y1="14" x2="7" y2="14" />
    <line x1="9" y1="8" x2="15" y2="8" />
    <line x1="17" y1="16" x2="23" y2="16" />
  </>
);

export const Tag = makeIcon(
  <>
    <path d="M20 13.5 12.5 21a1.5 1.5 0 0 1-2.1 0L3 13.6V4a1 1 0 0 1 1-1h9.6l6.4 6.4a2 2 0 0 1 0 4.1Z" />
    <circle cx="7.8" cy="7.8" r="1.3" />
  </>
);

export const Refresh = makeIcon(
  <>
    <path d="M20 7v5h-5" />
    <path d="M19 12a7 7 0 1 0-2.1 5" />
  </>
);

export const Sparkles = makeIcon(
  <>
    <path d="m12 3 1.5 4.5L18 9l-4.5 1.5L12 15l-1.5-4.5L6 9l4.5-1.5L12 3Z" />
    <path d="m18.5 15 .8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2Z" />
  </>
);

export const External = makeIcon(
  <>
    <path d="M13 5h6v6" />
    <path d="M19 5 10 14" />
    <path d="M18 14v4a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h4" />
  </>
);

export const Mail = makeIcon(
  <>
    <rect x="3" y="5" width="18" height="14" rx="1" />
    <path d="m4 7 8 6 8-6" />
  </>
);

export const Shield = makeIcon(
  <>
    <path d="M12 3 5 5.6v5.6c0 4.4 2.8 8.3 7 9.8 4.2-1.5 7-5.4 7-9.8V5.6L12 3Z" />
    <path d="m9 12 2 2 4-4" />
  </>
);

export const Layers = makeIcon(
  <>
    <path d="m12 3 9 5-9 5-9-5 9-5Z" />
    <path d="m3 12 9 5 9-5" />
    <path d="m3 16.5 9 5 9-5" />
  </>
);

export const Trend = makeIcon(
  <>
    <path d="M4 17 10 11l4 4 6-7" />
    <path d="M16 8h4v4" />
  </>
);

export const ArrowUp = makeIcon(
  <>
    <path d="M12 19V5" />
    <path d="m6 11 6-6 6 6" />
  </>
);

export const Calendar = makeIcon(
  <>
    <rect x="3.5" y="5" width="17" height="15.5" rx="1" />
    <path d="M3.5 10h17" />
    <path d="M8 3v4M16 3v4" />
  </>
);

export const Video = makeIcon(
  <>
    <rect x="3" y="6" width="13" height="12" rx="1" />
    <path d="m16 10 5-3v10l-5-3" />
  </>
);

export const Radio = makeIcon(
  <>
    <circle cx="12" cy="12" r="2" />
    <path d="M7.8 7.8a6 6 0 0 0 0 8.4M16.2 7.8a6 6 0 0 1 0 8.4" />
    <path d="M4.9 4.9a10 10 0 0 0 0 14.2M19.1 4.9a10 10 0 0 1 0 14.2" />
  </>
);

export const Sun = makeIcon(
  <>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
  </>
);

export const Moon = makeIcon(
  <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z" />
);
