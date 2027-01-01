import { preparation, type Plan } from "./guide-plan";

// A timed session includes the last full exhale. Count the lead-in separately.
export function sessionTime(plan: Plan, ms = 0) {
  const elapsed = Math.max(0, ms - preparation);
  const seconds = plan.limit
    ? Math.max(0, Math.ceil((plan.end - elapsed) / 1000))
    : Math.floor(elapsed / 1000);
  return formatDuration(seconds);
}

export function formatDuration(seconds: number) {
  const m = Math.floor(seconds / 60),
    s = seconds % 60;
  const spoken =
    [
      m ? m + (m === 1 ? " minute" : " minutes") : "",
      s ? s + (s === 1 ? " second" : " seconds") : "",
    ]
      .filter(Boolean)
      .join(" ") || "0 seconds";
  return { clock: m + ":" + String(s).padStart(2, "0"), spoken };
}

export function plannedDuration(plan: Plan) {
  if (!plan.limit || plan.end === plan.limit) return null;
  const count = Math.ceil(plan.end / plan.cycle);
  const prefix = count + (count === 1 ? " breath takes " : " breaths take ");
  const { clock, spoken } = sessionTime(plan);
  return {
    text: count + (count === 1 ? " breath" : " breaths") + " · finishes at " + clock,
    spoken: prefix + spoken + ".",
  };
}
