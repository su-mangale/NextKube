import * as k8s from '@kubernetes/client-node';
import fs from 'fs';

const SECRET_NAME = 'nextkube-vault';
const KUBE_TIMEOUT_MS = 5000;
const RBAC_WARN_INTERVAL_MS = 60_000;

let cachedCoreApi: k8s.CoreV1Api | null = null;
let initChecked = false;
let rbacForbidden = false;
let lastRbacWarnAt = 0;
let lastVaultError: string | undefined;

export interface KubeSecretWriteResult {
  ok: boolean;
  inCluster: boolean;
  forbidden?: boolean;
  error?: string;
}

export interface KubeSecretVaultStatus {
  inCluster: boolean;
  namespace: string;
  secretName: string;
  rbacForbidden: boolean;
  lastError?: string;
}

function getVaultNamespace(): string {
  if (process.env.NEXTKUBE_VAULT_NAMESPACE) {
    return process.env.NEXTKUBE_VAULT_NAMESPACE;
  }
  try {
    const nsPath = '/var/run/secrets/kubernetes.io/serviceaccount/namespace';
    if (fs.existsSync(nsPath)) {
      return fs.readFileSync(nsPath, 'utf-8').trim() || 'default';
    }
  } catch {
    // ignore
  }
  return 'default';
}

function getCoreApi(): k8s.CoreV1Api | null {
  if (initChecked) return cachedCoreApi;
  initChecked = true;

  try {
    const saTokenPath = '/var/run/secrets/kubernetes.io/serviceaccount/token';
    if (!fs.existsSync(saTokenPath)) {
      return null;
    }
    const kc = new k8s.KubeConfig();
    kc.loadFromCluster();
    cachedCoreApi = kc.makeApiClient(k8s.CoreV1Api);
    return cachedCoreApi;
  } catch {
    return null;
  }
}

function getStatusCode(err: any): number | undefined {
  return (
    err?.code ??
    err?.statusCode ??
    err?.response?.statusCode ??
    (typeof err?.body === 'string' && err.body.includes('"code":403') ? 403 : undefined)
  );
}

function withVaultTimeout<T>(promise: Promise<T>, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Kubernetes vault secret timeout (${KUBE_TIMEOUT_MS}ms) during ${label}`));
    }, KUBE_TIMEOUT_MS);
    promise
      .then((val) => {
        clearTimeout(timer);
        resolve(val);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

function logThrottledRbacWarning(operation: string, ns: string): void {
  const now = Date.now();
  if (now - lastRbacWarnAt < RBAC_WARN_INTERVAL_MS) return;
  lastRbacWarnAt = now;
  console.warn(
    `[K8sSecretVault] RBAC 403 Forbidden during ${operation} on secret "${SECRET_NAME}" in namespace "${ns}". ` +
      `Multi-replica Secret sync is disabled; falling back to local vault storage. Apply deploy/nextkube-rbac.yaml to enable shared cluster Secret persistence.`
  );
}

export function getKubeSecretVaultStatus(): KubeSecretVaultStatus {
  const client = getCoreApi();
  return {
    inCluster: Boolean(client),
    namespace: getVaultNamespace(),
    secretName: SECRET_NAME,
    rbacForbidden,
    lastError: lastVaultError,
  };
}

export async function readKubeSecretKey(key: string): Promise<string | null> {
  const client = getCoreApi();
  if (!client) return null;

  const ns = getVaultNamespace();
  try {
    const secret = await withVaultTimeout(
      client.readNamespacedSecret({ name: SECRET_NAME, namespace: ns }),
      `read/${key}`
    );
    rbacForbidden = false;
    lastVaultError = undefined;
    const rawB64 = secret.data?.[key];
    if (!rawB64) return null;
    return Buffer.from(rawB64, 'base64').toString('utf-8');
  } catch (err: any) {
    const code = getStatusCode(err);
    if (code === 404) return null;
    if (code === 403) {
      rbacForbidden = true;
      lastVaultError = `ServiceAccount in "${ns}" lacks RBAC permissions for Secret "${SECRET_NAME}" (403 Forbidden).`;
      logThrottledRbacWarning(`read/${key}`, ns);
      return null;
    }
    lastVaultError = err?.message || String(err);
    console.warn(`[K8sSecretVault] Could not read ${SECRET_NAME}/${key}:`, lastVaultError);
    return null;
  }
}

export async function writeKubeSecretKeyDetailed(key: string, value: string): Promise<KubeSecretWriteResult> {
  const client = getCoreApi();
  if (!client) {
    return { ok: false, inCluster: false };
  }

  const ns = getVaultNamespace();
  const b64 = Buffer.from(value, 'utf-8').toString('base64');

  try {
    let existingSecret: k8s.V1Secret | null = null;
    try {
      existingSecret = await withVaultTimeout(
        client.readNamespacedSecret({ name: SECRET_NAME, namespace: ns }),
        `read-before-write/${key}`
      );
    } catch (readErr: any) {
      const code = getStatusCode(readErr);
      if (code === 403) {
        rbacForbidden = true;
        lastVaultError = `ServiceAccount in "${ns}" lacks RBAC permissions to read/update Secret "${SECRET_NAME}" (403 Forbidden).`;
        logThrottledRbacWarning(`write/${key}`, ns);
        return { ok: false, inCluster: true, forbidden: true, error: lastVaultError };
      }
      if (code !== 404) {
        throw readErr;
      }
    }

    if (existingSecret) {
      const updatedData = { ...(existingSecret.data || {}), [key]: b64 };
      await withVaultTimeout(
        client.replaceNamespacedSecret({
          name: SECRET_NAME,
          namespace: ns,
          body: {
            ...existingSecret,
            data: updatedData,
          },
        }),
        `replace/${key}`
      );
    } else {
      await withVaultTimeout(
        client.createNamespacedSecret({
          namespace: ns,
          body: {
            apiVersion: 'v1',
            kind: 'Secret',
            metadata: {
              name: SECRET_NAME,
              namespace: ns,
              labels: {
                'app.kubernetes.io/managed-by': 'nextkube',
              },
            },
            type: 'Opaque',
            data: { [key]: b64 },
          },
        }),
        `create/${key}`
      );
    }

    rbacForbidden = false;
    lastVaultError = undefined;
    return { ok: true, inCluster: true };
  } catch (err: any) {
    const code = getStatusCode(err);
    if (code === 403) {
      rbacForbidden = true;
      lastVaultError = `ServiceAccount in "${ns}" lacks RBAC permissions to create/update Secret "${SECRET_NAME}" (403 Forbidden).`;
      logThrottledRbacWarning(`write/${key}`, ns);
      return { ok: false, inCluster: true, forbidden: true, error: lastVaultError };
    }
    const errMsg = err?.message || String(err);
    lastVaultError = errMsg;
    console.warn(`[K8sSecretVault] Could not write ${SECRET_NAME}/${key}:`, errMsg);
    return { ok: false, inCluster: true, error: errMsg };
  }
}

export async function writeKubeSecretKey(key: string, value: string): Promise<boolean> {
  const result = await writeKubeSecretKeyDetailed(key, value);
  return result.ok;
}
