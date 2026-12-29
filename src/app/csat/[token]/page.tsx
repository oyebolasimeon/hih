import CsatPublicForm from "@/components/csat/CsatPublicForm";

export default async function CsatTokenPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ score?: string }>;
}) {
  const { token } = await params;
  const query = await searchParams;
  const initialScore = Number(query.score);
  return (
    <CsatPublicForm
      token={token}
      initialScore={
        Number.isInteger(initialScore) && initialScore >= 1 && initialScore <= 5
          ? initialScore
          : null
      }
    />
  );
}
