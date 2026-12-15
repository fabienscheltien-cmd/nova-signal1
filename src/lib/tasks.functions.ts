import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { TASK_TABS, weekEnd } from "@/lib/tasks";

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const listTasks = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ tab: z.enum(TASK_TABS), today: date, page: z.number().int().min(0), contact: z.string().uuid().optional() }))
  .handler(async ({ data, context }) => {
    let query = context.supabase.from("tasks").select("id,title,due_date,done,contact_id,opportunity_id", { count: "exact" });
    if (data.contact) query = query.eq("contact_id", data.contact);
    query = query.eq("done", data.tab === "terminees");
    if (data.tab === "retard") query = query.lt("due_date", data.today);
    if (data.tab === "aujourdhui") query = query.eq("due_date", data.today);
    if (data.tab === "semaine") query = query.gte("due_date", data.today).lte("due_date", weekEnd(data.today));
    const { data: tasks, error, count } = await query.order("due_date").order("id").range(data.page * 25, data.page * 25 + 24);
    if (error) throw new Error("Impossible de charger les relances.");
    return { tasks: tasks ?? [], count: count ?? 0 };
  });

export const createTask = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ title: z.string().trim().min(1).max(500), due_date: date, contact_id: z.string().uuid().nullable(), opportunity_id: z.string().uuid().nullable() }))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("tasks").insert(data);
    if (error) throw new Error("Impossible d’enregistrer la relance. Vérifiez le contact et la date.");
    return { saved: true };
  });

export const setTaskDone = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid(), done: z.boolean() }))
  .handler(async ({ data, context }) => {
    const { data: task, error } = await context.supabase.from("tasks").update({ done: data.done }).eq("id", data.id).select("id,title,due_date,done,contact_id,opportunity_id").single();
    if (error) throw new Error("Impossible de modifier cette relance.");
    return task;
  });

export const taskOverview = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ today: date, contact: z.string().uuid().optional() }))
  .handler(async ({ data, context }) => {
    const base = () => { const query = context.supabase.from("tasks").select("id,title,due_date,done,contact_id,opportunity_id").eq("done", false); return data.contact ? query.eq("contact_id", data.contact) : query; };
    const [due, overdue, next] = await Promise.all([
      base().eq("due_date", data.today).order("id").limit(5),
      context.supabase.from("tasks").select("id", { count: "exact", head: true }).eq("done", false).lt("due_date", data.today),
      data.contact ? base().order("due_date").order("id").limit(1) : Promise.resolve({ data: [], error: null }),
    ]);
    if (due.error || overdue.error || next.error) throw new Error("Impossible de charger les relances.");
    return { due: due.data ?? [], overdue: overdue.count ?? 0, next: next.data?.[0] ?? null };
  });