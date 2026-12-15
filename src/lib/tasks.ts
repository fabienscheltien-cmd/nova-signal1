export const TASK_TABS = ["retard", "aujourdhui", "semaine", "terminees"] as const;
export type TaskTab = typeof TASK_TABS[number];
export type Task = { id: string; title: string; due_date: string; done: boolean; contact_id: string | null; opportunity_id: string | null };
export function localDate(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
export function plusDays(date: string, days: number) {
  const result = new Date(`${date}T12:00:00`);
  result.setDate(result.getDate() + days);
  return localDate(result);
}
export function weekEnd(date: string) {
  const day = new Date(`${date}T12:00:00`).getDay();
  return plusDays(date, day === 0 ? 0 : 7 - day);
}
export function taskMatches(task: Pick<Task, "done" | "due_date">, tab: TaskTab, today: string) {
  if (tab === "terminees") return task.done;
  if (task.done) return false;
  if (tab === "retard") return task.due_date < today;
  if (tab === "aujourdhui") return task.due_date === today;
  return task.due_date >= today && task.due_date <= weekEnd(today);
}
export function nextTask(tasks: Task[], contactId: string) {
  return tasks.filter((t) => t.contact_id === contactId && !t.done).sort((a, b) => a.due_date.localeCompare(b.due_date) || a.id.localeCompare(b.id))[0] ?? null;
}