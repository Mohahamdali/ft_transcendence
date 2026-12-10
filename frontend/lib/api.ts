export type ApiResult<T = Record<string, unknown>> = {
  ok: boolean;
  status: number;
  data: T | null;
  retryAfter?: number;
};

export type CurrentUser = { id: number; username: string };

export const AUTH_CHANGED_EVENT = "auth-changed";

function getCookie(name: string): string | null {
  for (const cookie of document.cookie.split(";")) {
    const [key, ...value] = cookie.trim().split("=");
    if (key === name) return decodeURIComponent(value.join("="));
  }
  return null;
}

async function getCsrfToken(signal?: AbortSignal): Promise<string> {
  const response = await fetch("/api/users/csrf/", {
    credentials: "same-origin",
    cache: "no-store",
    signal,
  });
  const token = getCookie("csrftoken");
  if (!response.ok || !token) {
    throw new Error("csrf");
  }
  return token;
}

export async function apiPost<T = Record<string, unknown>>(
  path: string,
  body?: unknown,
): Promise<ApiResult<T>> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 15000);

  try {
    const csrfToken = await getCsrfToken(controller.signal);
    const response = await fetch(path, {
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
        "X-CSRFToken": csrfToken,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });
    const data = (await response.json().catch(() => null)) as T | null;
    const retryAfter = Number(response.headers.get("Retry-After")) || undefined;
    return { ok: response.ok, status: response.status, data, retryAfter };
  } finally {
    window.clearTimeout(timeout);
  }
}

export async function apiPostMultipart<T = Record<string, unknown>>(
  path: string,
  body: FormData,
  onUploadProgress?: (progress: number) => void,
): Promise<ApiResult<T>> {
  const csrfController = new AbortController();
  const csrfTimeout = window.setTimeout(() => csrfController.abort(), 15000);
  let csrfToken: string;
  try {
    csrfToken = await getCsrfToken(csrfController.signal);
  } finally {
    window.clearTimeout(csrfTimeout);
  }

  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", path);
    request.withCredentials = true;
    request.timeout = 120000;
    request.setRequestHeader("X-CSRFToken", csrfToken);

    request.upload.addEventListener("progress", (event) => {
      if (event.lengthComputable && onUploadProgress) {
        onUploadProgress(Math.round((event.loaded / event.total) * 100));
      }
    });

    request.addEventListener("load", () => {
      let data: T | null = null;
      try {
        data = JSON.parse(request.responseText) as T;
      } catch {
        data = null;
      }
      resolve({
        ok: request.status >= 200 && request.status < 300,
        status: request.status,
        data,
      });
    });

    request.addEventListener("error", () => {
      reject(new Error("Network error while uploading attachments."));
    });
    request.addEventListener("timeout", () => {
      reject(new Error("Upload timed out. Please try again."));
    });
    request.addEventListener("abort", () => {
      reject(new Error("Upload was cancelled."));
    });

    request.send(body);
  });
}

export async function fetchCurrentUser(): Promise<CurrentUser | null> {
  try {
    const response = await fetch("/api/users/session/", {
      credentials: "same-origin",
      cache: "no-store",
    });
    if (!response.ok) return null;
    const data = await response.json();
    return typeof data?.username === "string"
      ? { id: data.id, username: data.username }
      : null;
  } catch {
    return null;
  }
}

export function tooManyRequests(retryAfter?: number) {
  return retryAfter
    ? { message: "auth.tryAgainIn", values: { minutes: Math.max(1, Math.ceil(retryAfter / 60)) } }
    : { message: "auth.tooManyRequests" };
}

export function notifyAuthChanged() {
  window.dispatchEvent(new Event(AUTH_CHANGED_EVENT));
}

export function errorText(data: unknown): string | null {
  if (data && typeof data === "object") {
    const record = data as Record<string, unknown>;
    const value = record.error ?? record.Error;
    if (typeof value === "string") return value;
  }
  return null;
}
/// added by maen-naj for deleting

export async function apiDelete(
  path: string,
): Promise<ApiResult> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 15000);

  try {
    const csrfToken = await getCsrfToken(controller.signal);

    const response = await fetch(path, {
      method: "DELETE",
      credentials: "same-origin",
      cache: "no-store",
      headers: {
        "X-CSRFToken": csrfToken,
      },
      signal: controller.signal,
    });

    const data = (await response.json().catch(() => null)) as Record<string, unknown> | null;

    return { ok: response.ok, status: response.status, data };
  } finally {
    window.clearTimeout(timeout);
  }
}

// added by maen-naj for updating hehe 

export async function apiPatch<T = Record<string, unknown>>(
  path: string,
  body: unknown,
): Promise<ApiResult<T>> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 15000);

  try {
    const csrfToken = await getCsrfToken(controller.signal);

    const response = await fetch(path, {
      method: "PATCH",
      credentials: "same-origin",
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
        "X-CSRFToken": csrfToken,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    const data = (await response.json().catch(() => null)) as T | null;

    return { ok: response.ok, status: response.status, data };
  } finally {
    window.clearTimeout(timeout);
  }
}