"use client";

import type { FormEvent } from "react";
import { ImageIcon } from "@/components/icons";
import { Avatar } from "@/components/ui";
import type { CurrentUser } from "@/lib/api";
import styles from "./post-composer.module.css";
import { useI18n } from "@/lib/i18n";

type Props = {
	user: CurrentUser;
	avatarUrl?: string | null;
	isOnline?: boolean;
	content: string;
	files: File[];
	publishing: boolean;
	uploadProgress: number | null;
	onContentChange: (content: string) => void;
	onFilesChange: (files: File[]) => void;
	onSubmit: (event: FormEvent<HTMLFormElement>) => void;
};

export function PostComposer({
	user,
	avatarUrl,
	isOnline = true,
	content,
	files,
	publishing,
	uploadProgress,
	onContentChange,
	onFilesChange,
	onSubmit,
}: Props) {
	const { t } = useI18n();

	function addFiles(selectedFiles: File[]) {
		onFilesChange([...files, ...selectedFiles]);
	}

	function removeFile(indexToRemove: number) {
		onFilesChange(files.filter((_, index) => index !== indexToRemove));
	}

	return (
		<form onSubmit={onSubmit} className={styles.composer}>
			<div className={styles.heading}>
				<div className="relative inline-block shrink-0">
					<Avatar name={user.username} src={avatarUrl} className={styles.avatar} />
					<span
						title={isOnline ? t("common.online") : t("common.offline")}
						className={`absolute bottom-0 end-0 h-3 w-3 rounded-full ring-2 ring-white ${
							isOnline ? "bg-emerald-500" : "bg-slate-400"
						}`}
					/>
				</div>
				<textarea
					value={content}
					onChange={(event) => onContentChange(event.target.value)}
					placeholder={t("posts.placeholder")}
					aria-label={t("posts.create")}
					maxLength={5000}
					rows={1}
					disabled={publishing}
					className={styles.textarea}
				/>
			</div>

			{files.length > 0 && (
				<ul className={styles.fileList} aria-label={t("posts.selectedAttachments")}>
					{files.map((file, index) => (
						<li
							className={styles.fileChip}
							key={`${file.name}-${file.lastModified}-${index}`}
						>
							<span className={styles.fileIcon} aria-hidden="true">
								{file.type.startsWith("image/") ? "▧" : "PDF"}
							</span>
							<span className={styles.fileName}>{file.name}</span>
							<button
								type="button"
								aria-label={t("forms.removeFile", { filename: file.name })}
								disabled={publishing}
								onClick={() => removeFile(index)}
								className={styles.removeFile}
							>
								×
							</button>
						</li>
					))}
				</ul>
			)}

			{uploadProgress !== null && (
				<div className={styles.uploadProgress}>
					<div className={styles.uploadProgressHeader}>
						<span>
							{!publishing
								? t("posts.uploadComplete")
								: uploadProgress === 100
									? t("posts.finishingUpload")
									: t("posts.uploading")}
						</span>
						<span>{uploadProgress}%</span>
					</div>
					<div
						className={styles.progressTrack}
						role="progressbar"
						aria-label={t("posts.uploadProgress")}
						aria-valuemin={0}
						aria-valuemax={100}
						aria-valuenow={uploadProgress}
					>
						<span
							className={styles.progressBar}
							style={{ width: `${uploadProgress}%` }}
						/>
					</div>
				</div>
			)}

			<div className={styles.actions}>
				<div className={styles.attachmentsControl}>
					<label className={styles.fileButton} title={t("posts.attachmentHint")}>
						<ImageIcon className="h-5 w-5" />
						<span>{t("posts.addPhotos")}</span>
						<input
							type="file"
							multiple
							accept="image/jpeg,image/png,image/gif,image/webp,application/pdf"
							disabled={publishing}
							onChange={(event) => {
								addFiles(Array.from(event.target.files ?? []));
								event.target.value = "";
							}}
							className={styles.fileInput}
						/>
					</label>
					<p className={styles.attachmentHint}>{t("posts.attachmentHint")}</p>
				</div>
				<div className={styles.submitGroup}>
					{content.length > 0 && (
						<span className={styles.characterCount}>{content.length}/5000</span>
					)}
					<button
						type="submit"
						disabled={(!content.trim() && files.length === 0) || publishing}
						className={styles.publishButton}
					>
						{publishing ? t("posts.publishing") : t("posts.publish")}
					</button>
				</div>
			</div>
		</form>
	);
}
