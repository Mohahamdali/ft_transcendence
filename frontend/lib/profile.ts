// creer Api profil client


export type Profile = {
  id: number;
  user_id: number;
  username: string;
  bio: string;
  avatar: string | null;
  date_of_birth: string | null;
  location: string;
};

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

// Handle API response
async function handleResponse(response: Response): Promise<Profile> {
  const data = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(
      data?.detail ||
      data?.error ||
      `Erreur API: ${response.status}`
    );
  }

  return data as Profile;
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

  return handleResponse(response);
}

// PATCH: Upload Avatar
export async function uploadProfileAvatar(
  file: File
): Promise<Profile> {
  const csrfToken = await getCsrfToken();

  const formData = new FormData();
  formData.append("avatar", file);

  const response = await fetch("/api/profile/me/", {
    method: "PATCH",
    credentials: "same-origin",
    cache: "no-store",
    headers: {
      "X-CSRFToken": csrfToken,
    },
    body: formData,
  });

  return handleResponse(response);
}
