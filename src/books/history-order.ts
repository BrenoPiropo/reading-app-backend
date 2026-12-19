type Identified = { id: number };
type Dated = Identified & { createdAt?: Date | string | null };
const epoch = (value: Date | string | null | undefined) => {
  const time = value == null ? NaN : new Date(value).getTime();
  return Number.isFinite(time) ? time : -Infinity;
};
// Return a sorted copy: newest first, deterministic tie-break by ID.
export function orderSessions<T extends Identified & { readAt: string }>(rows: readonly T[]): T[] {
  return [...rows].sort((a,b) => epoch(b.readAt) - epoch(a.readAt) || b.id - a.id);
}
export function orderInsights<T extends Dated>(rows: readonly T[]): T[] {
  return [...rows].sort((a,b) => epoch(b.createdAt) - epoch(a.createdAt) || b.id - a.id);
}
