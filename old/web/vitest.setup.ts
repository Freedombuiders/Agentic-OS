// Setup for the jsdom ("web") vitest project.
//
// Node 22+ ships its own Web Storage globals, and from Node 25 they are on by default. Without
// `--localstorage-file`, Node's `localStorage` is an empty object with no methods (`clear`,
// `setItem`... are undefined). Vitest's jsdom environment only copies a window property onto the
// global when the global does not have it already, so Node's broken object shadows jsdom's working
// Storage. Put jsdom's storages back so web code and tests see a real browser Storage.

const win = (globalThis as { jsdom?: { window: Window } }).jsdom?.window;
if (win) {
  for (const key of ['localStorage', 'sessionStorage'] as const) {
    Object.defineProperty(globalThis, key, { value: win[key], configurable: true, writable: true, enumerable: true });
  }
}
