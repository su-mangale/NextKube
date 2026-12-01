import { redirect } from 'next/navigation';
import { getAllClustersAsync } from '@/server/cluster-vault';

export const dynamic = 'force-dynamic';

export default async function ClustersIndexPage() {
  const clusters = await getAllClustersAsync();
  const targetId = clusters[0]?.id || 'default';
  redirect(`/clusters/${targetId}`);
}
