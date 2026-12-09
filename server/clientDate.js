// Request-scoped "today" in the student's own time zone. The browser sends its local calendar date in the
// X-Client-Date header; it is accepted only when it is within one day of the server's UTC date (every real time zone
// is), so a client cannot move "today" arbitrarily. Without the header the UTC date is used.
import { AsyncLocalStorage } from 'node:async_hooks';

const store = new AsyncLocalStorage();
const DAY = 86400000;

export function clientDateMiddleware(req, res, next) {
  const raw = req.get('x-client-date');
  let today = null;
  if (raw && /^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const t = Date.parse(`${raw}T00:00:00Z`);
    const utc = Date.parse(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`);
    if (!Number.isNaN(t) && Math.abs(t - utc) <= DAY) today = raw;
  }
  store.run({ today }, next);
}

/** Today's date (YYYY-MM-DD) for the current request: the client's local date when valid, else UTC. */
export function requestToday() {
  return store.getStore()?.today || new Date().toISOString().slice(0, 10);
}
