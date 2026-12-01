import { NextResponse } from 'next/server';
import { getAllClustersAsync } from '@/server/cluster-vault';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const clusters = await getAllClustersAsync();
    return NextResponse.json(clusters);
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || 'Failed to retrieve clusters.' },
      { status: 500 }
    );
  }
}
