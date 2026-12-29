import { lazy, type ComponentType } from "react";

const RELOADED = "academiq-reloaded";

/**
 * Loads a page when it is first opened. After a new release the old files are
 * gone, so an open tab reloads once to get the new version.
 */
export function lazyPage(load: () => Promise<{ default: ComponentType }>) {
  return lazy(async () => {
    try {
      const page = await load();
      sessionStorage.removeItem(RELOADED);
      return page;
    } catch (err) {
      if (navigator.onLine && !sessionStorage.getItem(RELOADED)) {
        sessionStorage.setItem(RELOADED, "1");
        window.location.reload();
        return new Promise<never>(() => {});
      }
      throw err;
    }
  });
}
