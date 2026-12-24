const GLYPHS = {
  add: 61699,
  calendar: 61903,
  "calendar-outline": 61910,
  checkmark: 61981,
  "checkmark-circle": 61982,
  "checkmark-circle-outline": 61983,
  "chevron-forward": 62011,
  close: 62026,
  create: 62098,
  "create-outline": 62099,
  "ellipsis-horizontal": 62158,
  "ellipsis-horizontal-circle": 62159,
  home: 62338,
  "home-outline": 62339,
  library: 62389,
  "library-outline": 62390,
  location: 62404,
  "location-outline": 62405,
  "log-out-outline": 62417,
  "menu-outline": 62546,
  people: 62623,
  "people-outline": 62627,
  "search-outline": 62819,
  settings: 62827,
  "settings-outline": 62828,
  storefront: 62887,
  "storefront-outline": 62888,
  sunny: 62893,
  "sunny-outline": 62894,
  today: 62947,
  "today-outline": 62948,
} as const;

export type AppIconName = keyof typeof GLYPHS;

export function AppIcon({ name, size = 20 }: { name: AppIconName; size?: number }) {
  return (
    <span className="app-icon" style={{ fontSize: size, width: size, height: size }} aria-hidden="true">
      {String.fromCodePoint(GLYPHS[name])}
    </span>
  );
}
