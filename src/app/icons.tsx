/** Small authored icon set: 24px grid, 2px round stroke, sized to the text (1em). */
type IconProps = { className?: string };

function Svg({ className, children }: IconProps & { children: React.ReactNode }) {
  return (
    <svg
      className={`icon${className ? ` ${className}` : ''}`}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.25"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

export const CheckIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </Svg>
);

export const CrossIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />
  </Svg>
);

export const ApproxIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M5 9.5c2.3-2.6 4.7-2.6 7 0s4.7 2.6 7 0M5 15.5c2.3-2.6 4.7-2.6 7 0s4.7 2.6 7 0" />
  </Svg>
);

export const TriangleIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 6l6.5 11h-13z" fill="currentColor" />
  </Svg>
);

export const SpeakerIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor" />
    <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" />
  </Svg>
);

export const PlayIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M8 5.5v13l10.5-6.5z" fill="currentColor" />
  </Svg>
);

/* Navigation symbols, SF-Symbols-like: 24px grid, 1.75 stroke. */
function NavSvg({ children }: { children: React.ReactNode }) {
  return (
    <svg
      className="nav-icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

export const HomeIcon = () => (
  <NavSvg>
    <path d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z" />
  </NavSvg>
);

export const MetronomeIcon = () => (
  <NavSvg>
    <path d="M9.5 3.5h5L19 20H5z" />
    <path d="M12 15.5 16.5 7" />
    <path d="M7.5 15.5h9" />
  </NavSvg>
);

export const NoteIcon = () => (
  <NavSvg>
    <path d="M10 17.5V5l8-1.5v3L10 8" />
    <ellipse cx="7.25" cy="17.5" rx="2.75" ry="2.25" fill="currentColor" />
  </NavSvg>
);

export const IntervalIcon = () => (
  <NavSvg>
    <ellipse cx="7.5" cy="17" rx="2.6" ry="2" fill="currentColor" />
    <ellipse cx="16.5" cy="8" rx="2.6" ry="2" fill="currentColor" />
    <path d="M10.5 15 14 10.5" strokeDasharray="1.5 2.5" />
  </NavSvg>
);

export const ChordIcon = () => (
  <NavSvg>
    <ellipse cx="12" cy="18" rx="2.6" ry="1.9" fill="currentColor" />
    <ellipse cx="12" cy="12" rx="2.6" ry="1.9" fill="currentColor" />
    <ellipse cx="12" cy="6" rx="2.6" ry="1.9" fill="currentColor" />
  </NavSvg>
);

export const ReadingIcon = () => (
  <NavSvg>
    <path d="M3 9.5c2.5-3.3 5.5-5 9-5s6.5 1.7 9 5c-2.5 3.3-5.5 5-9 5s-6.5-1.7-9-5z" />
    <circle cx="12" cy="9.5" r="2.25" fill="currentColor" />
    <path d="M4 18h16M4 21h16" />
  </NavSvg>
);

export const KeysIcon = () => (
  <NavSvg>
    <path d="M10 4v16M15 3v16" />
    <path d="M6.5 10.5 18.5 7.5M6.5 16.5l12-3" strokeWidth="2.75" />
  </NavSvg>
);

export const HarmonyIcon = () => (
  <NavSvg>
    <ellipse cx="9" cy="16" rx="2.4" ry="1.8" fill="currentColor" />
    <ellipse cx="9" cy="11" rx="2.4" ry="1.8" fill="currentColor" />
    <ellipse cx="9" cy="6" rx="2.4" ry="1.8" fill="currentColor" />
    <path d="M15.5 4.5v15M18.5 4.5v15M14 4.5h6M14 19.5h6" />
  </NavSvg>
);

export const ScoreIcon = () => (
  <NavSvg>
    <rect x="5" y="3.5" width="14" height="17" rx="2" />
    <path d="M8 8h8M8 11h8M8 14h8" />
  </NavSvg>
);

export const GearIcon = () => (
  <NavSvg>
    <path d="M18.22 10.48 L20.53 10.89 L20.53 13.11 L18.22 13.52 L17.47 15.32 L18.82 17.24 L17.24 18.82 L15.32 17.47 L13.52 18.22 L13.11 20.53 L10.89 20.53 L10.48 18.22 L8.68 17.47 L6.76 18.82 L5.18 17.24 L6.53 15.32 L5.78 13.52 L3.47 13.11 L3.47 10.89 L5.78 10.48 L6.53 8.68 L5.18 6.76 L6.76 5.18 L8.68 6.53 L10.48 5.78 L10.89 3.47 L13.11 3.47 L13.52 5.78 L15.32 6.53 L17.24 5.18 L18.82 6.76 L17.47 8.68Z" />
    <circle cx="12" cy="12" r="2.6" />
  </NavSvg>
);

/** The app logo; decorative, the app name always sits next to it. */
export function Logo({ size }: { size: number }) {
  return (
    <img
      className="logo"
      src={`${import.meta.env.BASE_URL}logo.svg`}
      width={size}
      height={size}
      alt=""
    />
  );
}
