"use client";

import { useEffect, useRef } from "react";
import { ArrowRightIcon, XIcon } from "@/components/icons";
import { useI18n } from "@/lib/i18n";
import type { Attachment } from "./types";
import styles from "./post-card.module.css";

export function Lightbox({
	images,
	index,
	onIndexChange,
	onClose,
}: {
	images: Attachment[];
	index: number;
	onIndexChange: (index: number) => void;
	onClose: () => void;
}) {
	const { t, direction } = useI18n();
	const dialogRef = useRef<HTMLDialogElement>(null);
	const image = images[index];

	useEffect(() => {
		const dialog = dialogRef.current;
		dialog?.showModal();
		return () => dialog?.close();
	}, []);

	function move(step: number) {
		onIndexChange((index + step + images.length) % images.length);
	}

	return (
		<dialog
			ref={dialogRef}
			className={styles.lightbox}
			aria-label={image.file_name}
			onCancel={onClose}
			onClick={(event) => {
				if (event.target === event.currentTarget) onClose();
			}}
			onKeyDown={(event) => {
				const forward = direction === "rtl" ? "ArrowLeft" : "ArrowRight";
				const back = direction === "rtl" ? "ArrowRight" : "ArrowLeft";
				if (event.key === forward) move(1);
				if (event.key === back) move(-1);
			}}
		>
			<img src={image.url} alt={image.file_name} className={styles.lightboxImage} />
			<button
				type="button"
				onClick={onClose}
				aria-label={t("common.close")}
				className={`${styles.lightboxButton} ${styles.lightboxClose}`}
			>
				<XIcon />
			</button>
			{images.length > 1 && (
				<>
					<button
						type="button"
						onClick={() => move(-1)}
						aria-label={t("posts.previousPhoto")}
						className={`${styles.lightboxButton} ${styles.lightboxPrevious}`}
					>
						<ArrowRightIcon className="h-5 w-5 rotate-180 rtl:rotate-0" />
					</button>
					<button
						type="button"
						onClick={() => move(1)}
						aria-label={t("posts.nextPhoto")}
						className={`${styles.lightboxButton} ${styles.lightboxNext}`}
					>
						<ArrowRightIcon className="h-5 w-5 rtl:rotate-180" />
					</button>
				</>
			)}
		</dialog>
	);
}
