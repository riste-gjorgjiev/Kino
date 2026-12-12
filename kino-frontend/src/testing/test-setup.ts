import { JSDOM } from 'jsdom';

/**
 * Node's unit-test environment does not guarantee `localStorage` (Node 26 only
 * enables it behind `--localstorage-file`). Angular's jsdom runner normally
 * provides one; this pins it so specs behave the same on any Node version.
 */
const jsdom = new JSDOM('', { url: 'http://localhost/' });

if (typeof globalThis.localStorage === 'undefined' || globalThis.localStorage === null) {
  Object.defineProperty(globalThis, 'localStorage', {
    value: jsdom.window.localStorage,
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, 'sessionStorage', {
    value: jsdom.window.sessionStorage,
    configurable: true,
    writable: true,
  });
}
