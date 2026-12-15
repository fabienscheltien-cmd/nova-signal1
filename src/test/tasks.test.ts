import { describe, test, expect } from "bun:test";
import { nextTask, plusDays, taskMatches } from "../lib/tasks";
describe("relances", () => {
  test("en retard exclut aujourd’hui et les tâches terminées", () => {
    expect(taskMatches({ done: false, due_date: "2026-12-14" }, "retard", "2026-12-15")).toBe(true);
    expect(taskMatches({ done: false, due_date: "2026-12-15" }, "retard", "2026-12-15")).toBe(false);
    expect(taskMatches({ done: true, due_date: "2026-12-14" }, "retard", "2026-12-15")).toBe(false);
  });
  test("cette semaine s’arrête au dimanche", () => {
    expect(taskMatches({ done: false, due_date: "2026-12-20" }, "semaine", "2026-12-15")).toBe(true);
    expect(taskMatches({ done: false, due_date: "2026-12-21" }, "semaine", "2026-12-15")).toBe(false);
  });
  test("prochaine relance est la plus ancienne non terminée du contact", () => {
    const base = { title: "Relancer", opportunity_id: null };
    expect(nextTask([
      { ...base, id: "a", contact_id: "contact", due_date: "2026-12-10", done: true },
      { ...base, id: "b", contact_id: "contact", due_date: "2026-12-16", done: false },
      { ...base, id: "c", contact_id: "autre", due_date: "2026-12-09", done: false },
    ], "contact")?.id).toBe("b");
  });
  test("J+3 et J+7 passent correctement le changement d’année", () => {
    expect(plusDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(plusDays("2026-12-30", 7)).toBe("2027-01-06");
  });
});