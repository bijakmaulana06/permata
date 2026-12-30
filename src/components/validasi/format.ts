const dateTime = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Jakarta",
});
const number = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 });
const size = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 });

export const formatWib = (date: Date) => `${dateTime.format(date)} WIB`;
export const formatPercent = (value: number) => `${number.format(value)}%`;

export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${size.format(Math.max(bytes / 1024, 0.1))} KB`;
  return `${size.format(bytes / (1024 * 1024))} MB`;
}
