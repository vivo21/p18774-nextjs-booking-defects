import { AsyncLocalStorage } from "node:async_hooks";

// Next.js server runtime normally exposes AsyncLocalStorage on globalThis.
// Vitest does not, so install the Node implementation before Next modules load.
if (!globalThis.AsyncLocalStorage) {
  globalThis.AsyncLocalStorage = AsyncLocalStorage;
}
