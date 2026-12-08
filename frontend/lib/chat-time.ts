export function formatChatTime(
  value: string | null | undefined,
  locale = "en",
  unavailableLabel = "Time unavailable",
  justNowLabel = "Just now",
): string {
  if (typeof value !== "string" || !value.trim()) return unavailableLabel;

  const timeOnly = /^(\d{1,2}):([0-5]\d)$/.exec(value.trim());
  if (timeOnly) {
    const hour = Number(timeOnly[1]);
    if (hour < 24) {
      return `${String(hour).padStart(2, "0")}:${timeOnly[2]}`;
    }
    return unavailableLabel;
  }

  if (
    value === justNowLabel ||
    /^(just now|à l'instant)$/i.test(value.trim())
  ) {
    return justNowLabel;
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return unavailableLabel;
  return date.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
}
