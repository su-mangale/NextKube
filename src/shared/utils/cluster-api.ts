import type { AttachedClusterPayload, ClusterConnectionTestResult } from '../types/fleet.types';
import type { ClusterInfo } from '../context/cluster-context';

const CLUSTER_CONNECT_TIMEOUT_MS = 18_000;

async function postJsonWithTimeout<T>(url: string, body: unknown, timeoutMs = CLUSTER_CONNECT_TIMEOUT_MS): Promise<{ ok: boolean; status: number; data: T }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const data = (await res.json()) as T;
    return { ok: res.ok, status: res.status, data };
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      throw new Error(
        `Request timed out after ${Math.round(timeoutMs / 1000)}s. Verify the cluster API server is reachable from Portlight.`
      );
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function testClusterConnectionRequest(
  payload: Partial<AttachedClusterPayload>
): Promise<{ ok: boolean; data: ClusterConnectionTestResult }> {
  const { ok, data } = await postJsonWithTimeout<ClusterConnectionTestResult>(
    '/api/clusters/test-connection',
    payload
  );
  return { ok, data };
}

export interface ConnectClusterResponse {
  success: boolean;
  cluster?: ClusterInfo;
  warning?: string;
  error?: string;
}

export async function connectClusterRequest(
  payload: AttachedClusterPayload
): Promise<{ ok: boolean; data: ConnectClusterResponse }> {
  const { ok, data } = await postJsonWithTimeout<ConnectClusterResponse>(
    '/api/clusters/connect',
    payload
  );
  return { ok, data };
}
