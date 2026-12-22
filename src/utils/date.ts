const pad = (n: number) => String(n).padStart(2, "0");

/** All clinic dates and times are in the server's local timezone. */
export const toDateKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const toTimeKey = (d = new Date()) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
export const atTime = (date: string, time: string) => new Date(`${date}T${time}:00`);
export const addDays = (d: Date, n: number) => {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
};
