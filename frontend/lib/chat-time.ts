export function formatChatTime(value: string | null | undefined): string {
  if (typeof value !== "string" || !value.trim()) return "Time unavailable";

  const timeOnly = /^(\d{1,2}):([0-5]\d)$/.exec(value.trim());
  if (timeOnly) {
    const hour = Number(timeOnly[1]);
    if (hour < 24) {
      return `${String(hour).padStart(2, "0")}:${timeOnly[2]}`;
    }
    return "Time unavailable";
  }

  if (/^(just now|à l'instant)$/i.test(value.trim())) return value;

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Time unavailable";
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}
