import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { OnboardingForm } from "@/components/actions";
import { currentActor } from "@/lib/current";
import { ApiError } from "@/lib/errors";
import { getBusiness, getMe } from "@/lib/services";

export const metadata = { title: "Edit listing" };

export default async function EditBusinessPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const actor = await currentActor();
  if (!actor) redirect("/login");
  let listing;
  try {
    listing = await getBusiness(actor, id);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }
  const me = getMe(actor);
  if (!listing.you || !me.business || me.business.id !== id) redirect(`/businesses/${id}`);
  return (
    <div className="directory">
      <p><Link href={`/businesses/${id}`}>{listing.name}</Link></p>
      <header>
        <p className="eyebrow">Your listing</p>
        <h1 className="display" style={{ fontSize: "clamp(32px, 5vw, 48px)" }}>Edit listing</h1>
        <p className="lede">Update the names, categories, services, website, and details other people see in the directory.</p>
      </header>
      <OnboardingForm
        initial={{ ...me.business, businessName: me.business.name, ownerName: me.business.ownerName || me.user.name }}
        next={`/businesses/${id}`}
        submitLabel="Save listing"
      />
    </div>
  );
}
