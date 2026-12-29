const PATHS = {
  Overview: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
  Buses: "M5 17V6a2 2 0 012-2h10a2 2 0 012 2v11zM5 11h14M8 17v3M16 17v3M8 14h1M15 14h1",
  "Routes & Stops": "M6 19a2 2 0 100-4 2 2 0 000 4zM18 9a2 2 0 100-4 2 2 0 000 4zM8 17h7a3 3 0 000-6H9a3 3 0 010-6h7",
  Drivers: "M12 11a4 4 0 100-8 4 4 0 000 8zM4 21a8 8 0 0116 0",
  Students: "M2 9l10-5 10 5-10 5zM6 11v5c3 3 9 3 12 0v-5",
};

export default function Icon({ name }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={PATHS[name]} /></svg>
  );
}
