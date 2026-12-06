"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Notice, cardClass, inputClass, secondaryButtonClass } from "@/components/ui";
import { apiPost, errorText, notifyAuthChanged } from "@/lib/api";

type Feedback = { type: "success" | "error"; message: string } | null;

const NEEDS_USERNAME = "Type your username to confirm";

const dangerButtonClass =
  "inline-flex items-center justify-center rounded-xl bg-red-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-red-700 focus:outline-none focus:ring-4 focus:ring-red-500/30 disabled:cursor-not-allowed disabled:opacity-60";

export function PrivacySection({ username }: { username: string }) {
  const router = useRouter();

  const [exporting, setExporting] = useState(false);
  const [exportFeedback, setExportFeedback] = useState<Feedback>(null);

  const [deleteOpen, setDeleteOpen] = useState(false);
  // Accounts made with 42 have no password: the backend asks for the username instead.
  const [confirmMode, setConfirmMode] = useState<"password" | "username">("password");
  const [confirmValue, setConfirmValue] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteFeedback, setDeleteFeedback] = useState<Feedback>(null);

  async function exportData() {
    setExporting(true);
    setExportFeedback(null);
    try {
      const { ok, data } = await apiPost("/api/users/me/export/");
      if (!ok || !data) {
        setExportFeedback({ type: "error", message: errorText(data) ?? "Could not export your data. Try again." });
        return;
      }
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "my-data.json";
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setExportFeedback({ type: "success", message: "Your data was downloaded as my-data.json." });
    } catch {
      setExportFeedback({ type: "error", message: "Can't reach the server. Try again." });
    } finally {
      setExporting(false);
    }
  }

  function closeDelete() {
    setDeleteOpen(false);
    setConfirmValue("");
    setDeleteFeedback(null);
  }

  async function deleteAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!confirmValue) return;

    setDeleting(true);
    setDeleteFeedback(null);
    try {
      const body = confirmMode === "password" ? { password: confirmValue } : { confirm: confirmValue };
      const { ok, data } = await apiPost("/api/users/me/delete/", body);

      if (ok) {
        notifyAuthChanged();
        router.push("/login?deleted=1");
        return;
      }

      const error = errorText(data);
      if (error === NEEDS_USERNAME && confirmMode === "password") {
        setConfirmMode("username");
        setConfirmValue("");
        setDeleteFeedback({
          type: "error",
          message: "Your account has no password (42 login). Type your username to confirm instead.",
        });
        return;
      }

      setConfirmValue("");
      setDeleteFeedback({
        type: "error",
        message:
          error === "Wrong password"
            ? "That password is not correct."
            : error === NEEDS_USERNAME
              ? "That username doesn't match."
              : error ?? "Could not delete your account. Try again.",
      });
    } catch {
      setDeleteFeedback({ type: "error", message: "Can't reach the server. Try again." });
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <section className={`${cardClass} space-y-4 p-6 sm:p-8`} aria-labelledby="export-title">
        <div>
          <h2 id="export-title" className="text-lg font-semibold text-brand-900">
            Download your data
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Get a copy of your personal account data as a JSON file. We'll also email you to let you know.
          </p>
        </div>
        <Notice feedback={exportFeedback} />
        <button type="button" onClick={exportData} disabled={exporting} className={secondaryButtonClass}>
          {exporting ? "Preparing..." : "Download my data"}
        </button>
      </section>

      <section
        className="space-y-4 rounded-2xl border border-red-200 bg-white p-6 sm:p-8"
        aria-labelledby="delete-title"
      >
        <div>
          <h2 id="delete-title" className="text-lg font-semibold text-red-700">
            Delete account
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            This permanently deletes your account and your personal data. It can't be undone.
          </p>
        </div>

        {deleteOpen ? (
          <form onSubmit={deleteAccount} aria-busy={deleting} className="space-y-4">
            <div>
              <label htmlFor="delete-confirm" className="mb-2 block text-sm font-semibold text-brand-900">
                {confirmMode === "password" ? (
                  "Enter your password to confirm"
                ) : (
                  <>
                    Type <span className="font-mono">{username}</span> to confirm
                  </>
                )}
              </label>
              <input
                id="delete-confirm"
                type={confirmMode === "password" ? "password" : "text"}
                autoComplete={confirmMode === "password" ? "current-password" : "off"}
                value={confirmValue}
                onChange={(event) => {
                  setConfirmValue(event.target.value);
                  if (deleteFeedback?.type === "error") setDeleteFeedback(null);
                }}
                disabled={deleting}
                required
                autoFocus
                className={inputClass}
              />
            </div>
            <Notice feedback={deleteFeedback} />
            <div className="flex flex-wrap gap-3">
              <button type="submit" disabled={deleting || !confirmValue} className={dangerButtonClass}>
                {deleting ? "Deleting..." : "Delete my account forever"}
              </button>
              <button type="button" onClick={closeDelete} disabled={deleting} className={secondaryButtonClass}>
                Cancel
              </button>
            </div>
          </form>
        ) : (
          <button type="button" onClick={() => setDeleteOpen(true)} className={dangerButtonClass}>
            Delete my account
          </button>
        )}
      </section>
    </>
  );
}
