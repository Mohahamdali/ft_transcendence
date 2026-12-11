"use client";

import { useEffect, useState } from "react";
import {
	avatarSrc,
	fetchMyProfile,
	PROFILE_CHANGED_EVENT,
} from "@/lib/profile";

export function useCurrentAvatar(initialAvatar?: string | null) {
	const [avatar, setAvatar] = useState<string | null>(initialAvatar ?? null);

	useEffect(() => {
		setAvatar(initialAvatar ?? null);
	}, [initialAvatar]);

	useEffect(() => {
		let active = true;
		const loadAvatar = () => {
			fetchMyProfile()
				.then((profile) => {
					if (active) setAvatar(avatarSrc(profile.avatar));
				})
				.catch(() => {
					if (active && initialAvatar === undefined) setAvatar(null);
				});
		};

		loadAvatar();
		window.addEventListener(PROFILE_CHANGED_EVENT, loadAvatar);
		return () => {
			active = false;
			window.removeEventListener(PROFILE_CHANGED_EVENT, loadAvatar);
		};
	}, [initialAvatar]);

	return avatar;
}