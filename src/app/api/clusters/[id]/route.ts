import { NextRequest, NextResponse } from 'next/server';
import { getAllClustersAsync, deleteClusterFromVaultAsync } from '@/server/cluster-vault';
import { logServer } from '@/server/logger';

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const clusters = await getAllClustersAsync();
    const cluster = clusters.find((c) => c.id === id);
    if (!cluster) {
      return NextResponse.json({ error: 'Cluster not found.' }, { status: 404 });
    }
    return NextResponse.json(cluster);
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const deleted = await deleteClusterFromVaultAsync(id);
    if (!deleted) {
      logServer('Cluster', 'warn', 'disconnect.not_found', { id });
      return NextResponse.json({ success: false, error: 'Cluster not found or already deleted.' }, { status: 404 });
    }
    logServer('Cluster', 'info', 'disconnect.ok', { id });
    return NextResponse.json({ success: true, message: `Cluster ${id} removed.` });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
