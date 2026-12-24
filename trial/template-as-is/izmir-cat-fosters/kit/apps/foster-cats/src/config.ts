// The two lists this page uses. If the page says it cannot load the cats after the
// import, replace each id with the end of that list's address (taskade.com/d/<id>).
export const CATS_PROJECT_ID = 'proj-foster-cats';
export const REQUESTS_PROJECT_ID = 'proj-adoption-requests';

// Field ids, as set in projects/*.json.
export const CAT_FIELDS = { home: '@home', age: '@age', vaccine: '@vacc', status: '@stat' };
export const REQUEST_FIELDS = { phone: '@phon', cat: '@cat0', pets: '@pets' };

export const STATUS_NAMES: Record<string, string> = {
  young: 'Too young',
  treatment: 'In treatment',
  ready: 'Ready for a home',
  adopted: 'Adopted',
};
