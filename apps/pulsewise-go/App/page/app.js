// PulseWise Go, by Zoke. Copyright 2026 Zoke. See LICENSE.
// The page inside PulseWise Go's own Android app: notifications there come from the app, not from the browser. It looks to notify.js
// like the browser's own part does. (The app's side is Android/.../Main.java, "Phone".)
// Needs: nothing. Gives: inApp() -> null in a browser, else { permission, requestPermission(), start() -> a worker with pushManager and getNotifications }.
export function inApp() {
  const app = window.PulseWiseApp;
  if (!app) return null;
  const waiting = new Map(), state = () => JSON.parse(app.state());
  let last = 0;
  window.pulsewiseAppSays = (question, words) => { waiting.get(question)?.(words); waiting.delete(question); };
  const ask = (what, ...more) => new Promise(answer => { const question = `q${++last}`; waiting.set(question, answer); app[what](question, ...more); });
  const mine = ({ endpoint, p256dh, auth }) => endpoint ? { endpoint, toJSON: () => ({ endpoint, keys: { p256dh, auth } }), unsubscribe: async () => { app.unsubscribe(); return true; } } : null;
  const web = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return {
    get permission() { return state().permission; },
    requestPermission: () => ask('allow'),
    start: async () => ({
      pushManager: {
        getSubscription: async () => mine(state()),
        async subscribe({ applicationServerKey }) { if (!await ask('subscribe', web(applicationServerKey))) throw new Error('no address'); return mine(state()); }
      },
      getNotifications: async () => [{ tag: 'going', close: () => app.quiet() }]
    })
  };
}
