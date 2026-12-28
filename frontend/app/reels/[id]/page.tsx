import { notFound } from "next/navigation";
import { ReelsViewer } from "@/components/reels/reels-viewer";

export default async function ReelPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d{1,15}$/.test(id)) notFound();
  return <ReelsViewer key={id} startId={Number(id)} />;
}
