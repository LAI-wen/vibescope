import { useEffect, useRef } from "react";
import type { DbStore } from "../lib/db";

export function useDbWatch(stores: DbStore[], callback: () => void) {
  const callbackRef = useRef(callback);

  useEffect(() => {
    callbackRef.current = callback;
  }, [callback]);

  useEffect(() => {
    const storeSet = new Set(stores);
    const handler = (e: Event) => {
      const store = (e as CustomEvent<{ store: DbStore }>).detail?.store;
      if (storeSet.has(store)) callbackRef.current();
    };
    window.addEventListener("vs-db-changed", handler);
    return () => window.removeEventListener("vs-db-changed", handler);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stores.join(",")]);
}
