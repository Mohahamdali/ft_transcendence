"use client";

import { useCallback, useEffect, useState } from "react";

/** Loads JSON from the API and reloads when the path changes. Pass null to wait. */
export function useApi<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [status, setStatus] = useState<number | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    fetch(path, { credentials: "same-origin", cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        const body = response.ok ? ((await response.json()) as T) : null;
        if (controller.signal.aborted) return;
        if (body !== null) setData(body);
        setStatus(response.status);
      })
      .catch(() => {
        if (!controller.signal.aborted) setStatus(0);
      });
    return () => {
      controller.abort();
      setStatus(null);
    };
  }, [path, version]);

  const reload = useCallback(() => setVersion((value) => value + 1), []);
  return { data, setData, status, loading: status === null, failed: status !== null && status !== 200, reload };
}

/** The first message in an API error answer, whatever field it is under. */
export function firstError(data: unknown): string | null {
  if (typeof data === "string") return data;
  if (data && typeof data === "object") {
    for (const value of Object.values(data)) {
      const message = firstError(value);
      if (message) return message;
    }
  }
  return null;
}
