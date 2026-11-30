/**
 * Node-only additions to the public API: everything that touches the
 * filesystem. Kept apart from `index.ts` so the browser bundle never pulls
 * in `node:fs`.
 */
export * from './index';
export * from './png/file';
export * from './scene/node-assets';
export * from './golden/store';
