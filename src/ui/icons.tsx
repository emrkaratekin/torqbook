const PATHS = {
  dashboard: 'M4.6 18a9 9 0 1 1 14.8 0M12 14l4-5M12 14h.01',
  jobs: 'M9 4h6v3H9zM7 5.5H5V20h14V5.5h-2M8.5 12h7M8.5 16h5',
  vehicles: 'M3 16v-4l2.2-5.2A2 2 0 0 1 7 5.5h10a2 2 0 0 1 1.8 1.3L21 12v4zM3 12h18M5.5 16v2.5M18.5 16v2.5M6.5 14h.01M17.5 14h.01',
  customers: 'M12 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM5 20c.6-3.6 3.3-5.5 7-5.5s6.4 1.9 7 5.5',
  parts: 'M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8',
  reminders: 'M18 9a6 6 0 1 0-12 0c0 6-2.5 8-2.5 8h17S18 15 18 9M10 20.5a2.3 2.3 0 0 0 4 0',
  settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 9.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM9 19.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  help: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.6 9.5a2.5 2.5 0 1 1 3.6 2.2c-.8.4-1.200.9-1.2 1.8M12 16.7h.01',
  plus: 'M12 5v14M5 12h14',
  close: 'M6 6l12 12M18 6L6 18',
  back: 'M14.5 5.5L8 12l6.5 6.5',
  down: 'M6.5 9.5L12 15l5.5-5.5',
  trash: 'M5 7h14M10 7V4.5h4V7M7 7l.8 12.5h8.4L17 7',
  receipt: 'M6 3.5h12v17l-2.4-1.5-2.4 1.5-2.4-1.5-2.4 1.5L6 20.5zM9 8.5h6M9 12.5h6',
  photo: 'M4 8h3.5L9 5.5h6L16.5 8H20v11H4zM12 16.5a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4z',
  message: 'M20.5 11.5a8.3 8.3 0 0 1-12.3 7.3L3.5 20l1.3-4.5A8.3 8.3 0 1 1 20.5 11.5z',
  search: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5L20 20',
  wrench: 'M14.5 9.5a4.5 4.5 0 0 1-6 6L5 19l-2-2 3.5-3.5a4.5 4.5 0 0 1 6-6L10 10l1 3 3 1zM14 5l5 5M17 3l4 4',
  coins:
    'M9 13a5 2.5 0 1 0 0-5 5 2.5 0 0 0 0 5zM4 10.5v5C4 17 6.2 18 9 18s5-1 5-2.5v-5M14 13.5c3 0 6-.8 6-2.5V7c0-1.5-2.2-2.5-5-2.5-2.2 0-4 .6-4.7 1.5',
  key: 'M8 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 12h9M18 12v3.5M15 12v2.5',
  clock: 'M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 9v4l2.5 2M10 2.5h4M18.5 6.5L20 5',
  download: 'M12 4v11M7.5 11L12 15.5 16.5 11M5 20h14',
  copy: 'M9 9h11v11H9zM15 9V4H4v11h5',
} as const;
export type IconName = keyof typeof PATHS;

export const Icon = ({ name, size = 20 }: { name: IconName; size?: number }) => (
  <svg
    className="icon"
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.7"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d={PATHS[name]} />
  </svg>
);

/** A dial with its needle at two o'clock. */
export const Logo = ({ size = 36 }: { size?: number }) => (
  <svg className="logo" width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
    <rect width="48" height="48" rx="11" fill="#e4481f" />
    <path d="M12.7 35.3a16 16 0 1 1 22.6 0" fill="none" stroke="#fff" strokeWidth="4.2" strokeLinecap="round" />
    <path d="M21.3 26.9L33.5 14.5 26 30.1a3.4 3.4 0 1 1-4.7-3.2z" fill="#fff" />
  </svg>
);
