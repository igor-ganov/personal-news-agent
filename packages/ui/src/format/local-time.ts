/**
 * The value a `datetime-local` input shows for an instant, in the device's
 * time zone, to the minute: "2026-12-11T09:30".
 */
export const toLocalInput = (instant: string): string => {
  const date = new Date(instant);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number): string => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

/** The instant a `datetime-local` value names in the device's time zone; "" when it names none. */
export const fromLocalInput = (value: string): string => {
  const date = new Date(value);
  return value && !Number.isNaN(date.getTime()) ? date.toISOString() : "";
};
