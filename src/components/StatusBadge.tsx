import { labelFor, statusClass } from "@/lib/labels";

export function StatusBadge({ value }: { value: string }) {
  return <span className={`inline-flex rounded-md border px-2 py-1 text-xs font-medium ${statusClass(value)}`}>{labelFor(value)}</span>;
}