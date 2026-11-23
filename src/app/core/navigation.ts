/**
 * The site's navigation, defined once. The navbar, the signed-in sidebar, the footer
 * and the search-engine rules all read from here, so a new page is added in one place.
 */
export interface NavLink {
  label: string;
  link: string;
  /** Icon key used by the signed-in sidebar. */
  icon?: string;
  /** Highlight only on an exact URL match. */
  exact?: boolean;
}

/** Product pages, shown in the navbar's Product menu and the footer. */
export const PRODUCT_LINKS: NavLink[] = [
  { label: 'Meal Planner', link: '/meal-planner', icon: 'calendar' },
  { label: 'Recipes', link: '/recipes', icon: 'book' },
  { label: 'Recipe Chat', link: '/recipe-chat', icon: 'chat' },
  { label: 'Health Tracking', link: '/nutrition', icon: 'heart' },
  { label: 'Shopping List', link: '/shopping-list', icon: 'cart' }
];

/** Resource pages, shown in the navbar's Resources menu and the footer. */
export const RESOURCE_LINKS: NavLink[] = [
  { label: 'Pricing', link: '/pricing', icon: 'sparkles' },
  { label: 'Learn', link: '/learn' },
  { label: 'Integrations', link: '/integrations' },
  { label: 'API Reference', link: '/api-docs' }
];

export const COMPANY_LINKS: NavLink[] = [
  { label: 'About Us', link: '/about' },
  { label: 'Careers', link: '/careers' },
  { label: 'Contact', link: '/contact' }
];

export const LEGAL_LINKS: NavLink[] = [
  { label: 'Privacy Policy', link: '/privacy-policy' },
  { label: 'Terms of Service', link: '/terms-of-service' },
  { label: 'Help Center', link: '/help' }
];

/** The signed-in sidebar: the dashboard, every product page, courses and pricing. */
export const APP_SIDEBAR_LINKS: NavLink[] = [
  { label: 'Dashboard', icon: 'dashboard', link: '/dashboard', exact: true },
  ...PRODUCT_LINKS,
  { label: 'Courses', icon: 'graduation', link: '/learn/courses' },
  { label: 'Pricing', icon: 'sparkles', link: '/pricing' }
];

/** Pages that need sign-in. Used for the app shell, page titles and noindex rules. */
export const PRIVATE_PAGES: { prefix: string; title: string }[] = [
  { prefix: '/dashboard', title: 'Dashboard' },
  { prefix: '/meal-planner', title: 'Meal Planner' },
  { prefix: '/recipe-chat', title: 'Recipe Chat' },
  { prefix: '/nutrition', title: 'Health Tracking' },
  { prefix: '/shopping-list', title: 'Shopping List' },
  { prefix: '/profile', title: 'Profile' },
  { prefix: '/onboarding', title: 'Set Up Your Profile' },
  { prefix: '/learn/courses', title: 'Courses' },
  { prefix: '/learn/lessons', title: 'Lesson' }
];

export function isPrivatePath(path: string): boolean {
  return PRIVATE_PAGES.some(page => path === page.prefix || path.startsWith(`${page.prefix}/`) || path.startsWith(`${page.prefix}?`));
}
