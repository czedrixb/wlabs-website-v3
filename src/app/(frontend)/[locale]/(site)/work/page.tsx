import { redirect } from "next/navigation";
import { resolveLocale } from "@/lib/locale";

type Props = { params: Promise<{ locale: string }> };

export default async function WorkIndexRedirect({ params }: Props) {
  const { locale } = await params;
  // WOS-392: Services and Products merged into one Service Products panel.
  redirect(`/${resolveLocale(locale)}/work/service-products`);
}
