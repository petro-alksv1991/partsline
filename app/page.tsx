import { prisma, } from "@/lib/prisma";
import { toPlain } from "@/lib/json";
import { HomeInner, type UICategory, type ContactInfo } from "@/components/home/home-inner";

export default async function Home() {
  const [rawCats, rawContact] = await Promise.all([
    prisma.category.findMany({
      where: { showOnHome: true, parentId: null },
      include: { children: { orderBy: [{ sort: "asc" }, { name: "asc" }] } },
      orderBy: [{ sort: "asc" }, { name: "asc" }],
    }),
    prisma.contactInfo.findFirst(),
  ]);

  const cats: UICategory[] = toPlain(rawCats).map((c: any) => ({
    title: c.name,
    slug: c.slug,
    image: c.image ?? null,
    description: c.description ?? null,
    items: Array.isArray(c.children) ? c.children : [],
  }));

  const contact: ContactInfo | null = rawContact
    ? {
        title: rawContact.title,
        subtitle: rawContact.subtitle,
        phone: rawContact.phone,
        email: rawContact.email,
      }
    : null;

  return <HomeInner cats={cats} contact={contact} />;
}
