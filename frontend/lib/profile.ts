// Client API du profil (Django: /api/profile/...)

export type Profile = {
  id: number;
  user_id: number;
  username: string;
  bio: string;
  avatar: string | null;
  cover: string | null;
  date_of_birth: string | null;
  location: string;
  is_online?: boolean | null;
};

export const ALLOWED_PROFILE_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
] as const;

export const MAX_PROFILE_IMAGE_BYTES = 5 * 1024 * 1024;

export function validateProfileImageFile(file: File): string | null {
  if (
    !ALLOWED_PROFILE_IMAGE_TYPES.includes(
      file.type as (typeof ALLOWED_PROFILE_IMAGE_TYPES)[number]
    )
  ) {
    return "Format non supporté. Utilisez JPEG, PNG, GIF ou WebP.";
  }
  if (file.size > MAX_PROFILE_IMAGE_BYTES) {
    return "La taille de l'image ne doit pas dépasser 5 MB.";
  }
  return null;
}

export type ProfileUpdate = {
  bio?: string;
  date_of_birth?: string | null;
  location?: string;
};

// Get CSRF Cookie
function getCookie(name: string): string | null {
  for (const cookie of document.cookie.split(";")) {
    const [key, ...value] = cookie.trim().split("=");

    if (key === name) {
      return decodeURIComponent(value.join("="));
    }
  }

  return null;
}

// Get CSRF Token from Django
async function getCsrfToken(): Promise<string> {
  const response = await fetch("/api/users/csrf/", {
    credentials: "same-origin",
    cache: "no-store",
  });

  const token = getCookie("csrftoken");

  if (!response.ok || !token) {
    throw new Error("Impossible de récupérer le CSRF Token.");
  }

  return token;
}

export const PROFILE_CHANGED_EVENT = "profile-changed";

// Handle API response
async function handleResponse(response: Response): Promise<Profile> {
  const data = await response.json().catch(() => null);

  if (!response.ok) {
    const fieldError =
      data && typeof data === "object"
        ? Object.values(data)
            .flat()
            .find((val): val is string => typeof val === "string")
        : null;
    throw new Error(
      data?.detail ||
        data?.error ||
        fieldError ||
        `Erreur API: ${response.status}`
    );
  }

  return data as Profile;
}

function notifyProfileChanged(profile: Profile): Profile {
  window.dispatchEvent(new Event(PROFILE_CHANGED_EVENT));
  return profile;
}

// GET: My Profile
export async function fetchMyProfile(): Promise<Profile> {
  const response = await fetch("/api/profile/me/", {
    credentials: "same-origin",
    cache: "no-store",
  });

  return handleResponse(response);
}

// GET: autre user s Profile
export async function fetchUserProfile(
  userId: string | number
): Promise<Profile> {
  const response = await fetch(
    `/api/profile/users/${userId}/`,
    {
      credentials: "same-origin",
      cache: "no-store",
    }
  );

  return handleResponse(response);
}

// PATCH: Update My Profile
export async function updateMyProfile(
  profileData: ProfileUpdate
): Promise<Profile> {
  const csrfToken = await getCsrfToken();

  const response = await fetch("/api/profile/me/", {
    method: "PATCH",
    credentials: "same-origin",
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
      "X-CSRFToken": csrfToken,
    },
    body: JSON.stringify(profileData),
  });

  return notifyProfileChanged(await handleResponse(response));
}

// PATCH: Upload Avatar or Cover
// Extract the same error message handleResponse() would, from a parsed body.
function profileErrorMessage(data: unknown, status: number): string {
  const fieldError =
    data && typeof data === "object"
      ? Object.values(data as Record<string, unknown>)
          .flat()
          .find((val): val is string => typeof val === "string")
      : null;
  const record = data as { detail?: string; error?: string } | null;
  return (
    record?.detail || record?.error || fieldError || `Erreur API: ${status}`
  );
}

export async function uploadProfileImage(
  field: "avatar" | "cover",
  file: File,
  onUploadProgress?: (progress: number) => void
): Promise<Profile> {
  const csrfToken = await getCsrfToken();

  const formData = new FormData();
  formData.append(field, file);

  // XMLHttpRequest (not fetch) so we can report real-time upload progress.
  const profile = await new Promise<Profile>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("PATCH", "/api/profile/me/");
    request.withCredentials = true;
    request.timeout = 120000;
    request.setRequestHeader("X-CSRFToken", csrfToken);

    request.upload.addEventListener("progress", (event) => {
      if (event.lengthComputable && onUploadProgress) {
        onUploadProgress(Math.round((event.loaded / event.total) * 100));
      }
    });

    request.addEventListener("load", () => {
      let data: unknown = null;
      try {
        data = JSON.parse(request.responseText);
      } catch {
        data = null;
      }
      if (request.status >= 200 && request.status < 300) {
        resolve(data as Profile);
      } else {
        reject(new Error(profileErrorMessage(data, request.status)));
      }
    });

    request.addEventListener("error", () => {
      reject(new Error("Erreur réseau lors de l'envoi de l'image."));
    });
    request.addEventListener("timeout", () => {
      reject(new Error("L'envoi de l'image a expiré. Réessayez."));
    });

    request.send(formData);
  });

  return notifyProfileChanged(profile);
}

export async function uploadProfileAvatar(
  file: File,
  onUploadProgress?: (progress: number) => void
): Promise<Profile> {
  return uploadProfileImage("avatar", file, onUploadProgress);
}

export async function uploadProfileCover(
  file: File,
  onUploadProgress?: (progress: number) => void
): Promise<Profile> {
  return uploadProfileImage("cover", file, onUploadProgress);
}

export async function removeProfileImage(
  field: "avatar" | "cover"
): Promise<Profile> {
  const csrfToken = await getCsrfToken();

  const response = await fetch("/api/profile/me/", {
    method: "PATCH",
    credentials: "same-origin",
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
      "X-CSRFToken": csrfToken,
    },
    body: JSON.stringify({ [field]: null }),
  });

  return notifyProfileChanged(await handleResponse(response));
}


// Les URLs d'avatar peuvent être absolues (http://backend/...). On garde
// seulement le chemin /media/... pour que nginx serve toujours l'image en https.
export function avatarSrc(avatar: string | null | undefined): string | null {
  if (!avatar) return null;
  if (avatar.startsWith("/")) return avatar;
  try {
    const url = new URL(avatar);
    return url.pathname + url.search;
  } catch {
    return avatar;
  }
}

export type UserFriend = {
  id: number;
  username: string;
  avatar: string | null;
  is_online?: boolean | null;
  mutual_count: number;
};

export type UserFriendsResponse = {
  user_id: number;
  friends_count: number;
  mutual_count: number;
  friends: UserFriend[];
};

export type UserPhoto = {
  id: number;
  file_name: string;
  file_type: string;
  file_size: number;
  url: string;
};

export async function fetchUserFriends(
  userId: string | number
): Promise<UserFriendsResponse> {
  const response = await fetch(`/api/friends/user/${userId}/`, {
    credentials: "same-origin",
    cache: "no-store",
  });

  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    throw new Error(
      data?.detail || data?.error || `Erreur API: ${response.status}`
    );
  }

  return data as UserFriendsResponse;
}

export async function fetchUserPhotos(
  userId: string | number
): Promise<UserPhoto[]> {
  const response = await fetch(`/api/posts/users/${userId}/photos/`, {
    credentials: "same-origin",
    cache: "no-store",
  });

  const data = await response.json().catch(() => null);
  if (!response.ok || !Array.isArray(data)) {
    throw new Error(
      data?.detail || data?.error || `Erreur API: ${response.status}`
    );
  }

  return data as UserPhoto[];
}
