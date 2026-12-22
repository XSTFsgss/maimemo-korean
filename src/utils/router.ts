/**
 * Lightweight Hash Router (#/...) for MaiMemo Korean App
 * Enables deep-linking, bookmarking specific grammar lessons / exam papers / tabs,
 * and preserving active page across refreshes on static EdgeOne hosting.
 */

export type NavTab =
  | 'home'
  | 'sentences'
  | 'grammar'
  | 'exams'
  | 'listening'
  | 'videos'
  | 'library'
  | 'words'
  | 'stats'
  | 'settings';

export interface AppRoute {
  tab: NavTab;
  param?: string;
}

const VALID_TABS: Set<string> = new Set([
  'home',
  'sentences',
  'grammar',
  'exams',
  'listening',
  'videos',
  'library',
  'words',
  'stats',
  'settings',
]);

export function parseHashRoute(hashStr?: string): AppRoute {
  const raw = (hashStr ?? (typeof window !== 'undefined' ? window.location.hash : ''))
    .replace(/^#\/?/, '')
    .trim();

  if (!raw) return { tab: 'home' };

  const segments = raw.split('/').map((s) => decodeURIComponent(s));
  const head = segments[0];
  const param = segments[1] || undefined;

  if (head === 'review') return { tab: 'home' };

  if (VALID_TABS.has(head)) {
    return { tab: head as NavTab, param };
  }
  return { tab: 'home' };
}

export function buildHashUrl(route: AppRoute): string {
  if (route.tab === 'home' && !route.param) return '#/';
  if (route.param) {
    return `#/${route.tab}/${encodeURIComponent(route.param)}`;
  }
  return `#/${route.tab}`;
}

export function navigateToRoute(route: AppRoute, replace = false): void {
  if (typeof window === 'undefined') return;
  const target = buildHashUrl(route);
  if (window.location.hash === target) return;
  if (replace) {
    window.history.replaceState(null, '', target);
  } else {
    window.location.hash = target;
  }
}
