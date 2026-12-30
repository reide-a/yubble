const PATHS: Record<string, React.ReactNode> = {
  me: (
    <>
      <circle cx="12" cy="12" r="3.2" />
      <circle cx="4.5" cy="6" r="1.8" />
      <circle cx="19.5" cy="7" r="1.8" />
      <circle cx="17" cy="19.5" r="1.8" />
      <path d="m6 7.2 3.4 2.7M18 8l-3.1 2.4M15.9 17.9l-2.2-3" />
    </>
  ),
  groups: (
    <>
      <circle cx="9" cy="10" r="6.2" />
      <circle cx="15.5" cy="14.5" r="6" />
    </>
  ),
  privacy: (
    <>
      <rect x="5" y="10.5" width="14" height="9.5" rx="2.2" />
      <path d="M8.2 10.5V8a3.8 3.8 0 0 1 7.6 0v2.5" />
    </>
  ),
  data: <path d="M6 3.8h8l4.2 4.2v12.2H6zM9 12.2h6M9 15.8h6" />,
};

export const NavIcon = ({ id }: { id: string }) => (
  <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    {PATHS[id]}
  </svg>
);

export const FullIcon = ({ on }: { on: boolean }) => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={on ? "M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" : "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"} />
  </svg>
);
