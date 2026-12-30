import { PlanPage } from "@/components/routes/PlanPage";

export default async function PlanRoute({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PlanPage id={id} />;
}
