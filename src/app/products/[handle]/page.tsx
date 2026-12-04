import { ProductView } from "../../../components/ProductView";
import { seedCatalog } from "../../../fixtures/seed";

export const dynamicParams = false;

export function generateStaticParams() {
  return seedCatalog.map((product) => ({ handle: product.handle }));
}

export default async function ProductPage({ params }: { params: Promise<{ handle: string }> }) {
  const { handle } = await params;
  return <ProductView handle={handle} />;
}
