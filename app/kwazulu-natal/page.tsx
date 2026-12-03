import type { Metadata } from "next";
import { buildMetadata } from "@/lib/metadata";
import { getHub } from "@/config/coverage";
import { KwaZuluNatalView } from "@/views/kwazulu-natal-view";

// Indexed while the hub is "open" in config/coverage.ts (it is); noindex otherwise.
const hub = getHub("kwazulu-natal");
const isOpen = hub?.status === "open";

export const metadata: Metadata = buildMetadata({
  title: "Bulk Cooking Oil & Used Oil Collection in KwaZulu-Natal | Cuisine Foods",
  description:
    "Bulk cooking oil supply and used cooking oil collection across KwaZulu-Natal, from the Cuisine Foods branch in Queensburgh. Request a quote or arrange a collection.",
  path: "/kwazulu-natal",
  noindex: !isOpen,
});

export default function Page() {
  return <KwaZuluNatalView />;
}
