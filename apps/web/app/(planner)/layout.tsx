import { redirect } from "next/navigation";
import { Shell } from "@/components/shell";
import { currentActor } from "@/lib/current";
import { approvalCount } from "@/lib/services";

export const dynamic = "force-dynamic";

export default async function PlannerLayout({ children }: { children: React.ReactNode }) {
  const actor = await currentActor();
  if (!actor) redirect("/login");
  const staff = actor.user.role === "publisher" || actor.user.role === "admin" || actor.user.role === "super_admin";
  if (!actor.business && !staff) redirect("/onboarding");
  const pending = actor.user.role === "admin" || actor.user.role === "super_admin" ? approvalCount() : 0;
  return (
    <Shell name={actor.user.name} business={actor.business?.name ?? ""} role={actor.user.role} pending={pending}>
      {children}
    </Shell>
  );
}
