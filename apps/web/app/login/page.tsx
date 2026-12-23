import { redirect } from "next/navigation";
import { AuthFrame } from "@/components/auth-frame";
import { SignInForm } from "@/components/actions";
import { currentActor, destinationFor } from "@/lib/current";

export const metadata = { title: "Log in" };
export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const actor = await currentActor();
  if (actor) redirect(destinationFor(actor));
  return (
    <AuthFrame mode="signin">
      <SignInForm mode="signin" />
    </AuthFrame>
  );
}
