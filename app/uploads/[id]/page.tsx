import { UploadDetailClient } from '@/components/upload-detail-client';

export default async function UploadDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <UploadDetailClient batchId={id} />;
}
