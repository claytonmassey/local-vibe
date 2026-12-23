import { redirect } from "next/navigation";
import { AuthFrame } from "@/components/auth-frame";
import { SignInForm } from "@/components/actions";
import { currentActor, destinationFor } from "@/lib/current";

export const metadata = { title: "Create account" };
export const dynamic = "force-dynamic";

export default async function SignInPage() {
  const actor = await currentActor();
  if (actor) redirect(destinationFor(actor));
  return (
    <AuthFrame mode="signup">
      <SignInForm mode="signup" />
    </AuthFrame>
  );
}
