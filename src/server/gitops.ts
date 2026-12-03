import * as k8s from '@kubernetes/client-node';
import { dump as dumpYaml } from 'js-yaml';
import { getClusterApiClients, formatAge } from './k8s-client';
import { logServer } from './logger';

const K8S_GITOPS_TIMEOUT_MS = 8000;

export interface FluxCondition {
  type: string;
  status: string;
  reason?: string;
  message?: string;
  lastTransitionTime?: string;
}

export interface FluxInventoryEntry {
  id: string;
  namespace: string;
  name: string;
  group: string;
  kind: string;
  version: string;
}

export interface FluxHelmReleaseHistoryEntry {
  version: number;
  status: string;
  chartVersion: string;
  appVersion?: string;
  lastDeployed?: string;
  digest?: string;
}

export interface FluxGitRepository {
  id: string;
  name: string;
  namespace: string;
  url: string;
  branch?: string;
  tag?: string;
  semver?: string;
  interval: string;
  latestCommitSha: string;
  latestCommitMsg: string;
  artifactDigest?: string;
  artifactTimestamp?: string;
  ready: boolean;
  reconciling?: boolean;
  suspended: boolean;
  statusMessage: string;
  age: string;
  conditions?: FluxCondition[];
}

export interface FluxOCIRepository {
  id: string;
  name: string;
  namespace: string;
  url: string;
  tag?: string;
  semver?: string;
  interval: string;
  latestDigest: string;
  artifactTimestamp?: string;
  ready: boolean;
  reconciling?: boolean;
  suspended: boolean;
  statusMessage: string;
  age: string;
  conditions?: FluxCondition[];
}

export interface FluxBucket {
  id: string;
  name: string;
  namespace: string;
  bucketName: string;
  endpoint: string;
  provider: 'generic' | 'aws' | 'gcp' | 'azure';
  interval: string;
  latestRevision: string;
  artifactTimestamp?: string;
  ready: boolean;
  reconciling?: boolean;
  suspended: boolean;
  statusMessage: string;
  age: string;
  conditions?: FluxCondition[];
}

export interface FluxHelmRepository {
  id: string;
  name: string;
  namespace: string;
  url: string;
  type: 'default' | 'oci';
  interval: string;
  indexRevision: string;
  ready: boolean;
  reconciling?: boolean;
  suspended: boolean;
  statusMessage: string;
  age: string;
  conditions?: FluxCondition[];
}

export interface FluxKustomization {
  id: string;
  name: string;
  namespace: string;
  sourceKind: 'GitRepository' | 'OCIRepository' | 'Bucket';
  sourceName: string;
  sourceRef: { kind: 'GitRepository' | 'OCIRepository' | 'Bucket'; name: string; namespace?: string };
  path: string;
  targetNamespace: string;
  interval: string;
  prune: boolean;
  force: boolean;
  dependsOn?: string[];
  lastAppliedRevision: string;
  lastAttemptedRevision: string;
  lastAppliedAt: string;
  lastReconciledAt: string;
  ready: boolean;
  reconciling?: boolean;
  suspended: boolean;
  statusMessage: string;
  inventoryCount: number;
  inventory?: FluxInventoryEntry[];
  conditions?: FluxCondition[];
  age: string;
}

export interface FluxHelmRelease {
  id: string;
  name: string;
  namespace: string;
  chartSourceKind: 'HelmRepository' | 'GitRepository' | 'OCIRepository';
  chartSourceName: string;
  chart: string;
  version: string;
  chartName: string;
  chartVersion: string;
  sourceRef: { kind: 'HelmRepository' | 'GitRepository' | 'Bucket'; name: string; namespace?: string };
  targetNamespace: string;
  interval: string;
  currentRevision: number;
  lastAppliedRevision: string;
  lastAppliedAt: string;
  lastReconciledAt: string;
  storageNamespace: string;
  upgradeRetries: number;
  valuesSummary: string;
  valuesYaml?: string;
  history?: FluxHelmReleaseHistoryEntry[];
  conditions?: FluxCondition[];
  ready: boolean;
  reconciling?: boolean;
  suspended: boolean;
  statusMessage: string;
  age: string;
}

export interface FluxImageRepository {
  id: string;
  name: string;
  namespace: string;
  image: string;
  interval: string;
  scanStatus: 'OK' | 'Scanning' | 'Failed';
  lastScannedAt: string;
  scannedTagsCount: number;
  lastScanTime: string;
  tagsCount: number;
  ready: boolean;
  reconciling?: boolean;
  suspended: boolean;
  statusMessage?: string;
  conditions?: FluxCondition[];
}

export interface FluxImagePolicy {
  id: string;
  name: string;
  namespace: string;
  imageRepoRef: string;
  policyType: 'semver' | 'numerical' | 'alphabetical' | 'regex';
  range: string;
  selectedTag: string;
  lastEvaluatedAt: string;
  policyRule: string;
  latestImage: string;
  ready: boolean;
  reconciling?: boolean;
  statusMessage?: string;
  conditions?: FluxCondition[];
}

export interface FluxImageUpdateAutomation {
  id: string;
  name: string;
  namespace: string;
  gitRepoRef: string;
  updatePath: string;
  checkoutBranch: string;
  commitMessage: string;
  lastPushedCommit: string;
  suspended: boolean;
  lastRunAt: string;
  ready?: boolean;
  reconciling?: boolean;
  statusMessage?: string;
  conditions?: FluxCondition[];
}

export interface FluxControllerStatus {
  name: string;
  namespace: string;
  podName?: string;
  ready: boolean;
  version: string;
  status: string;
  objects: string;
}

export interface FluxClusterState {
  clusterId: string;
  fluxInstalled: boolean;
  lastSyncedAt: string;
  error?: string;
  controllers: FluxControllerStatus[];
  gitRepositories: FluxGitRepository[];
  ociRepositories: FluxOCIRepository[];
  buckets: FluxBucket[];
  helmRepositories: FluxHelmRepository[];
  kustomizations: FluxKustomization[];
  helmReleases: FluxHelmRelease[];
  imageRepositories: FluxImageRepository[];
  imagePolicies: FluxImagePolicy[];
  imageUpdateAutomations: FluxImageUpdateAutomation[];
}

export interface GitOpsSyncHistoryItem {
  id: string;
  commitSha: string;
  commitMessage: string;
  author: string;
  syncedAt: string;
  status: 'SUCCESS' | 'FAILED' | 'IN_PROGRESS';
  duration: string;
}

export interface GitOpsDiffItem {
  kind: string;
  name: string;
  namespace: string;
  status: 'SYNCED' | 'DRIFTED' | 'MISSING';
  liveYaml: string;
  gitYaml: string;
}

export interface GitOpsApp {
  id: string;
  clusterId: string;
  name: string;
  repoUrl: string;
  targetRevision: string;
  path: string;
  destinationNamespace: string;
  syncStatus: 'Synced' | 'OutOfSync' | 'Progressing';
  healthStatus: 'Healthy' | 'Degraded' | 'Missing';
  autoSync: boolean;
  selfHeal: boolean;
  autoPrune: boolean;
  lastSyncedAt: string;
  lastSyncedCommit: {
    sha: string;
    author: string;
    message: string;
    date: string;
  };
  liveResourcesCount: number;
  syncHistory: GitOpsSyncHistoryItem[];
  diffItems?: GitOpsDiffItem[];
}

export interface CreateFluxSourceInput {
  sourceType: 'GitRepository' | 'OCIRepository' | 'Bucket' | 'HelmRepository';
  name: string;
  namespace?: string;
  url: string;
  branch?: string;
  interval?: string;
}

export interface DeployFluxApplicationInput {
  name: string;
  fluxNamespace?: string;
  targetNamespace?: string;
  createNamespaces?: boolean;
  sourceType?: 'GitRepository' | 'OCIRepository' | 'Bucket';
  sourceUrl: string;
  branchOrTag?: string;
  path: string;
  interval?: string;
  prune?: boolean;
  wait?: boolean;
  force?: boolean;
  gitAuth?: {
    username?: string;
    token?: string;
    secretName?: string;
  };
  imageAutomation?: {
    enabled: boolean;
    imageRepository: string;
    imageInterval?: string;
    policyType?: 'semver' | 'alphabetical' | 'numerical';
    policyPattern?: string;
    gitBranch?: string;
    commitAuthorName?: string;
    commitAuthorEmail?: string;
  };
}

export interface DeployFluxApplicationResult {
  success: boolean;
  error?: string;
  appName?: string;
  fluxNamespace?: string;
  targetNamespace?: string;
  createdResources?: Array<{ kind: string; name: string; namespace: string; action: 'created' | 'updated' | 'reused' }>;
}

interface CrdSpec {
  group: string;
  versions: string[];
  plural: string;
  apiKind: string;
}

const FLUX_CRD_SPECS: Record<string, CrdSpec> = {
  GitRepository: {
    group: 'source.toolkit.fluxcd.io',
    versions: ['v1', 'v1beta2', 'v1beta1'],
    plural: 'gitrepositories',
    apiKind: 'GitRepository',
  },
  OCIRepository: {
    group: 'source.toolkit.fluxcd.io',
    versions: ['v1beta2', 'v1'],
    plural: 'ocirepositories',
    apiKind: 'OCIRepository',
  },
  Bucket: {
    group: 'source.toolkit.fluxcd.io',
    versions: ['v1beta2', 'v1', 'v1beta1'],
    plural: 'buckets',
    apiKind: 'Bucket',
  },
  HelmRepository: {
    group: 'source.toolkit.fluxcd.io',
    versions: ['v1', 'v1beta2', 'v1beta1'],
    plural: 'helmrepositories',
    apiKind: 'HelmRepository',
  },
  Kustomization: {
    group: 'kustomize.toolkit.fluxcd.io',
    versions: ['v1', 'v1beta2', 'v1beta1'],
    plural: 'kustomizations',
    apiKind: 'Kustomization',
  },
  HelmRelease: {
    group: 'helm.toolkit.fluxcd.io',
    versions: ['v2', 'v2beta2', 'v2beta1'],
    plural: 'helmreleases',
    apiKind: 'HelmRelease',
  },
  ImageRepository: {
    group: 'image.toolkit.fluxcd.io',
    versions: ['v1', 'v1beta2', 'v1beta1'],
    plural: 'imagerepositories',
    apiKind: 'ImageRepository',
  },
  ImagePolicy: {
    group: 'image.toolkit.fluxcd.io',
    versions: ['v1', 'v1beta2', 'v1beta1'],
    plural: 'imagepolicies',
    apiKind: 'ImagePolicy',
  },
  ImageUpdateAutomation: {
    group: 'image.toolkit.fluxcd.io',
    versions: ['v1', 'v1beta2', 'v1beta1'],
    plural: 'imageupdateautomations',
    apiKind: 'ImageUpdateAutomation',
  },
};

function withTimeout<T>(promise: Promise<T>, label: string, ms = K8S_GITOPS_TIMEOUT_MS): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Timed out after ${Math.round(ms / 1000)}s querying ${label}`));
    }, ms);
    promise
      .then((res) => {
        clearTimeout(timer);
        resolve(res);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

function getHttpCode(err: any): number | undefined {
  return err?.code ?? err?.statusCode ?? err?.response?.statusCode;
}

function parseCondition(statusObj: any): {
  ready: boolean;
  reconciling: boolean;
  message: string;
  lastTransitionTime?: string;
  conditions: FluxCondition[];
} {
  const conditions: FluxCondition[] = Array.isArray(statusObj?.conditions)
    ? statusObj.conditions.map((c: any) => ({
        type: String(c.type || 'Condition'),
        status: String(c.status || 'Unknown'),
        reason: c.reason,
        message: c.message,
        lastTransitionTime: c.lastTransitionTime,
      }))
    : [];
  const readyCond = conditions.find((c) => c.type === 'Ready') || conditions[0];
  const reconciling = conditions.some((c) => c.type === 'Reconciling' && c.status === 'True');
  if (!readyCond) {
    return {
      ready: false,
      reconciling,
      message: 'Awaiting initial controller reconciliation',
      conditions,
    };
  }
  return {
    ready: readyCond.status === 'True',
    reconciling,
    message: readyCond.message || readyCond.reason || (readyCond.status === 'True' ? 'Ready' : 'NotReady'),
    lastTransitionTime: readyCond.lastTransitionTime,
    conditions,
  };
}

function parseFluxInventoryEntry(entry: { id?: string; v?: string }): FluxInventoryEntry | null {
  const rawId = entry?.id;
  if (!rawId || typeof rawId !== 'string') return null;
  const parts = rawId.split('_');
  if (parts.length < 4) {
    return {
      id: rawId,
      namespace: parts[0] || '',
      name: parts[1] || rawId,
      group: '',
      kind: parts[parts.length - 1] || 'Resource',
      version: entry?.v || '',
    };
  }
  return {
    id: rawId,
    namespace: parts[0] || '',
    name: parts[1] || '',
    group: parts.slice(2, -1).join('_'),
    kind: parts[parts.length - 1] || 'Resource',
    version: entry?.v || '',
  };
}

function shortRevision(rev?: string): string {
  if (!rev) return 'pending';
  // Flux Git artifact revision format is often "<branch>@sha1:<hash>" or "sha256:<hash>"
  const shaMatch = rev.match(/sha\d*:([a-zA-Z0-9]+)/);
  if (shaMatch?.[1]) {
    return shaMatch[1].slice(0, 12);
  }
  if (rev.includes('@')) {
    return rev.split('@')[1]?.slice(0, 12) || rev;
  }
  return rev.length > 24 ? rev.slice(0, 24) : rev;
}

async function listCustomResources(
  customApi: k8s.CustomObjectsApi,
  spec: CrdSpec
): Promise<{ items: any[]; versionUsed: string | null; crdExists: boolean }> {
  for (const version of spec.versions) {
    try {
      const res: any = await withTimeout(
        customApi.listCustomObjectForAllNamespaces({
          group: spec.group,
          version,
          resourcePlural: spec.plural,
        }),
        `${spec.group}/${version}/${spec.plural}`
      );
      const items = Array.isArray(res?.items) ? res.items : Array.isArray(res?.body?.items) ? res.body.items : [];
      return { items, versionUsed: version, crdExists: true };
    } catch (err: any) {
      const code = getHttpCode(err);
      if (code === 404) {
        continue;
      }
      // 403 / timeout / network errors: log once cleanly and stop checking older versions
      console.warn(`[FluxGitOps] Query ${spec.group}/${version}/${spec.plural} failed:`, err?.message || err);
      return { items: [], versionUsed: null, crdExists: code === 403 };
    }
  }
  return { items: [], versionUsed: null, crdExists: false };
}

async function detectFluxControllers(
  coreApi: k8s.CoreV1Api,
  counts: {
    sources: number;
    kustomizations: number;
    helmReleases: number;
    imagePipelines: number;
  }
): Promise<FluxControllerStatus[]> {
  const knownControllers: Array<{ key: string; objectText: string }> = [
    { key: 'source-controller', objectText: `${counts.sources} sources` },
    { key: 'kustomize-controller', objectText: `${counts.kustomizations} kustomizations` },
    { key: 'helm-controller', objectText: `${counts.helmReleases} releases` },
    { key: 'image-reflector-controller', objectText: `${counts.imagePipelines} image scans` },
    { key: 'image-automation-controller', objectText: `${counts.imagePipelines} automations` },
    { key: 'notification-controller', objectText: 'Event & webhook alerts' },
  ];

  try {
    const podsRes = await withTimeout(coreApi.listPodForAllNamespaces({}), 'Flux controller pods');
    const pods = podsRes.items || [];
    const results: FluxControllerStatus[] = [];

    for (const ctrl of knownControllers) {
      const matchedPod = pods.find((p) => {
        const podName = p.metadata?.name || '';
        const appLabel = p.metadata?.labels?.app || p.metadata?.labels?.['app.kubernetes.io/name'] || '';
        return podName.startsWith(`${ctrl.key}-`) || appLabel === ctrl.key;
      });

      if (!matchedPod) continue;

      const container = matchedPod.spec?.containers?.[0];
      const image = container?.image || '';
      const tagMatch = image.match(/:([^:@]+)(?:@|$)/);
      const version = tagMatch?.[1] || 'running';
      const statuses = matchedPod.status?.containerStatuses || [];
      const ready =
        matchedPod.status?.phase === 'Running' &&
        statuses.length > 0 &&
        statuses.every((c) => c.ready);

      results.push({
        name: ctrl.key,
        namespace: matchedPod.metadata?.namespace || 'flux-system',
        podName: matchedPod.metadata?.name || '',
        ready,
        version,
        status: matchedPod.status?.phase || 'Unknown',
        objects: ctrl.objectText,
      });
    }

    return results;
  } catch (err: any) {
    console.warn('[FluxGitOps] Controller pod detection failed:', err?.message || err);
    return [];
  }
}

export async function getFluxClusterState(clusterId: string): Promise<FluxClusterState> {
  const nowIso = new Date().toISOString();
  const emptyState: FluxClusterState = {
    clusterId,
    fluxInstalled: false,
    lastSyncedAt: nowIso,
    controllers: [],
    gitRepositories: [],
    ociRepositories: [],
    buckets: [],
    helmRepositories: [],
    kustomizations: [],
    helmReleases: [],
    imageRepositories: [],
    imagePolicies: [],
    imageUpdateAutomations: [],
  };

  const clients = getClusterApiClients(clusterId);
  if (!clients) {
    return {
      ...emptyState,
      error: `Cluster "${clusterId}" has no active Kubernetes credentials loaded in vault.`,
    };
  }

  try {
    const [
      gitRes,
      ociRes,
      bucketRes,
      helmRepoRes,
      ksRes,
      hrRes,
      imgRepoRes,
      imgPolicyRes,
      imgAutoRes,
    ] = await Promise.all([
      listCustomResources(clients.customApi, FLUX_CRD_SPECS.GitRepository),
      listCustomResources(clients.customApi, FLUX_CRD_SPECS.OCIRepository),
      listCustomResources(clients.customApi, FLUX_CRD_SPECS.Bucket),
      listCustomResources(clients.customApi, FLUX_CRD_SPECS.HelmRepository),
      listCustomResources(clients.customApi, FLUX_CRD_SPECS.Kustomization),
      listCustomResources(clients.customApi, FLUX_CRD_SPECS.HelmRelease),
      listCustomResources(clients.customApi, FLUX_CRD_SPECS.ImageRepository),
      listCustomResources(clients.customApi, FLUX_CRD_SPECS.ImagePolicy),
      listCustomResources(clients.customApi, FLUX_CRD_SPECS.ImageUpdateAutomation),
    ]);

    const gitRepositories: FluxGitRepository[] = gitRes.items.map((item) => {
      const ns = item.metadata?.namespace || 'flux-system';
      const name = item.metadata?.name || 'git-repo';
      const cond = parseCondition(item.status);
      const artifact = item.status?.artifact;
      return {
        id: `${ns}/${name}`,
        name,
        namespace: ns,
        url: item.spec?.url || '',
        branch: item.spec?.ref?.branch,
        tag: item.spec?.ref?.tag,
        semver: item.spec?.ref?.semver,
        interval: item.spec?.interval || '1m',
        latestCommitSha: shortRevision(artifact?.revision),
        latestCommitMsg: cond.message,
        artifactDigest: artifact?.digest,
        artifactTimestamp: artifact?.lastUpdateTime || cond.lastTransitionTime,
        ready: cond.ready,
        reconciling: cond.reconciling,
        suspended: Boolean(item.spec?.suspend),
        statusMessage: cond.message,
        age: formatAge(item.metadata?.creationTimestamp),
        conditions: cond.conditions,
      };
    });

    const ociRepositories: FluxOCIRepository[] = ociRes.items.map((item) => {
      const ns = item.metadata?.namespace || 'flux-system';
      const name = item.metadata?.name || 'oci-repo';
      const cond = parseCondition(item.status);
      const artifact = item.status?.artifact;
      return {
        id: `${ns}/${name}`,
        name,
        namespace: ns,
        url: item.spec?.url || '',
        tag: item.spec?.ref?.tag,
        semver: item.spec?.ref?.semver,
        interval: item.spec?.interval || '5m',
        latestDigest: shortRevision(artifact?.digest || artifact?.revision),
        artifactTimestamp: artifact?.lastUpdateTime || cond.lastTransitionTime,
        ready: cond.ready,
        reconciling: cond.reconciling,
        suspended: Boolean(item.spec?.suspend),
        statusMessage: cond.message,
        age: formatAge(item.metadata?.creationTimestamp),
        conditions: cond.conditions,
      };
    });

    const buckets: FluxBucket[] = bucketRes.items.map((item) => {
      const ns = item.metadata?.namespace || 'flux-system';
      const name = item.metadata?.name || 'bucket';
      const cond = parseCondition(item.status);
      const artifact = item.status?.artifact;
      const rawProv = item.spec?.provider;
      const provider: FluxBucket['provider'] =
        rawProv === 'aws' || rawProv === 'gcp' || rawProv === 'azure' ? rawProv : 'generic';
      return {
        id: `${ns}/${name}`,
        name,
        namespace: ns,
        bucketName: item.spec?.bucketName || name,
        endpoint: item.spec?.endpoint || '',
        provider,
        interval: item.spec?.interval || '5m',
        latestRevision: shortRevision(artifact?.revision),
        artifactTimestamp: artifact?.lastUpdateTime || cond.lastTransitionTime,
        ready: cond.ready,
        reconciling: cond.reconciling,
        suspended: Boolean(item.spec?.suspend),
        statusMessage: cond.message,
        age: formatAge(item.metadata?.creationTimestamp),
        conditions: cond.conditions,
      };
    });

    const helmRepositories: FluxHelmRepository[] = helmRepoRes.items.map((item) => {
      const ns = item.metadata?.namespace || 'flux-system';
      const name = item.metadata?.name || 'helm-repo';
      const cond = parseCondition(item.status);
      const artifact = item.status?.artifact;
      return {
        id: `${ns}/${name}`,
        name,
        namespace: ns,
        url: item.spec?.url || '',
        type: item.spec?.type === 'oci' ? 'oci' : 'default',
        interval: item.spec?.interval || '10m',
        indexRevision: shortRevision(artifact?.revision || artifact?.digest),
        ready: cond.ready,
        reconciling: cond.reconciling,
        suspended: Boolean(item.spec?.suspend),
        statusMessage: cond.message,
        age: formatAge(item.metadata?.creationTimestamp),
        conditions: cond.conditions,
      };
    });

    const kustomizations: FluxKustomization[] = ksRes.items.map((item) => {
      const ns = item.metadata?.namespace || 'flux-system';
      const name = item.metadata?.name || 'kustomization';
      const cond = parseCondition(item.status);
      const srcRef = item.spec?.sourceRef || {};
      const sourceKind: FluxKustomization['sourceKind'] =
        srcRef.kind === 'OCIRepository' || srcRef.kind === 'Bucket'
          ? srcRef.kind
          : 'GitRepository';
      const sourceName = srcRef.name || 'unknown';
      const reconciledAt = cond.lastTransitionTime || item.metadata?.creationTimestamp || nowIso;
      const rawEntries = Array.isArray(item.status?.inventory?.entries)
        ? item.status.inventory.entries
        : [];
      const inventory = rawEntries
        .map((e: any) => parseFluxInventoryEntry(e))
        .filter((x: FluxInventoryEntry | null): x is FluxInventoryEntry => Boolean(x));
      return {
        id: `${ns}/${name}`,
        name,
        namespace: ns,
        sourceKind,
        sourceName,
        sourceRef: {
          kind: sourceKind,
          name: sourceName,
          namespace: srcRef.namespace || ns,
        },
        path: item.spec?.path || './',
        targetNamespace: item.spec?.targetNamespace || ns,
        interval: item.spec?.interval || '10m',
        prune: Boolean(item.spec?.prune),
        force: Boolean(item.spec?.force),
        dependsOn: Array.isArray(item.spec?.dependsOn)
          ? item.spec.dependsOn.map((d: any) => (d.namespace ? `${d.namespace}/${d.name}` : d.name)).filter(Boolean)
          : undefined,
        lastAppliedRevision: shortRevision(item.status?.lastAppliedRevision),
        lastAttemptedRevision: shortRevision(item.status?.lastAttemptedRevision),
        lastAppliedAt: reconciledAt,
        lastReconciledAt: reconciledAt,
        ready: cond.ready,
        reconciling: cond.reconciling,
        suspended: Boolean(item.spec?.suspend),
        statusMessage: cond.message,
        inventoryCount: rawEntries.length,
        inventory,
        conditions: cond.conditions,
        age: formatAge(item.metadata?.creationTimestamp),
      };
    });

    const helmReleases: FluxHelmRelease[] = hrRes.items.map((item) => {
      const ns = item.metadata?.namespace || 'flux-system';
      const name = item.metadata?.name || 'helm-release';
      const cond = parseCondition(item.status);
      const chartSpec = item.spec?.chart?.spec || {};
      const srcRef = chartSpec.sourceRef || item.spec?.chartRef || {};
      const historyList = Array.isArray(item.status?.history) ? item.status.history : [];
      const latestHist = historyList[0];
      const chartName = chartSpec.chart || srcRef.name || name;
      const chartVersion = String(latestHist?.chartVersion || chartSpec.version || 'latest');
      const chartSourceKind: FluxHelmRelease['chartSourceKind'] =
        srcRef.kind === 'GitRepository' || srcRef.kind === 'OCIRepository'
          ? srcRef.kind
          : 'HelmRepository';
      const chartSourceName = srcRef.name || 'unknown';
      const reconciledAt =
        latestHist?.lastDeployed || cond.lastTransitionTime || item.metadata?.creationTimestamp || nowIso;

      let valuesYaml: string | undefined;
      if (item.spec?.values && typeof item.spec.values === 'object' && Object.keys(item.spec.values).length > 0) {
        try {
          valuesYaml = dumpYaml(item.spec.values, { noRefs: true, lineWidth: 120 });
        } catch {
          valuesYaml = undefined;
        }
      }

      const history: FluxHelmReleaseHistoryEntry[] = historyList.slice(0, 10).map((h: any) => ({
        version: Number(h.version ?? 0),
        status: String(h.status || 'unknown'),
        chartVersion: String(h.chartVersion || ''),
        appVersion: h.appVersion ? String(h.appVersion) : undefined,
        lastDeployed: h.lastDeployed ? String(h.lastDeployed) : undefined,
        digest: h.digest ? String(h.digest).slice(0, 16) : undefined,
      }));

      return {
        id: `${ns}/${name}`,
        name,
        namespace: ns,
        chartSourceKind,
        chartSourceName,
        chart: chartName,
        version: chartVersion,
        chartName,
        chartVersion,
        sourceRef: {
          kind:
            srcRef.kind === 'GitRepository' || srcRef.kind === 'Bucket'
              ? srcRef.kind
              : 'HelmRepository',
          name: chartSourceName,
          namespace: srcRef.namespace || ns,
        },
        targetNamespace: item.spec?.targetNamespace || ns,
        interval: item.spec?.interval || '10m',
        currentRevision: Number(latestHist?.version || item.status?.lastReleaseRevision || historyList.length || 0),
        lastAppliedRevision: String(
          latestHist?.chartVersion || item.status?.lastAppliedRevision || 'pending'
        ),
        lastAppliedAt: reconciledAt,
        lastReconciledAt: reconciledAt,
        storageNamespace: item.spec?.storageNamespace || ns,
        upgradeRetries: Number(item.spec?.upgrade?.remediation?.retries ?? 0),
        valuesSummary: item.spec?.values
          ? `${Object.keys(item.spec.values).length} custom keys`
          : 'Default chart values',
        valuesYaml,
        history,
        conditions: cond.conditions,
        ready: cond.ready,
        reconciling: cond.reconciling,
        suspended: Boolean(item.spec?.suspend),
        statusMessage: cond.message,
        age: formatAge(item.metadata?.creationTimestamp),
      };
    });

    const imageRepositories: FluxImageRepository[] = imgRepoRes.items.map((item) => {
      const ns = item.metadata?.namespace || 'flux-system';
      const name = item.metadata?.name || 'image-repo';
      const cond = parseCondition(item.status);
      const scanTime = item.status?.lastScanResult?.scanTime || cond.lastTransitionTime || nowIso;
      const tagCount = Number(item.status?.lastScanResult?.tagCount ?? 0);
      return {
        id: `${ns}/${name}`,
        name,
        namespace: ns,
        image: item.spec?.image || '',
        interval: item.spec?.interval || '5m',
        scanStatus: cond.reconciling ? 'Scanning' : cond.ready ? 'OK' : 'Failed',
        lastScannedAt: scanTime,
        scannedTagsCount: tagCount,
        lastScanTime: scanTime,
        tagsCount: tagCount,
        ready: cond.ready,
        reconciling: cond.reconciling,
        suspended: Boolean(item.spec?.suspend),
        statusMessage: cond.message,
        conditions: cond.conditions,
      };
    });

    const imagePolicies: FluxImagePolicy[] = imgPolicyRes.items.map((item) => {
      const ns = item.metadata?.namespace || 'flux-system';
      const name = item.metadata?.name || 'image-policy';
      const cond = parseCondition(item.status);
      const policySpec = item.spec?.policy || {};
      const policyType: FluxImagePolicy['policyType'] = policySpec.semver
        ? 'semver'
        : policySpec.numerical
        ? 'numerical'
        : policySpec.alphabetical
        ? 'alphabetical'
        : 'regex';
      const policyRule = policySpec.semver?.range
        ? `semver: ${policySpec.semver.range}`
        : policySpec.alphabetical
        ? `alphabetical (${policySpec.alphabetical.order || 'asc'})`
        : policySpec.numerical
        ? `numerical (${policySpec.numerical.order || 'asc'})`
        : 'configured';
      const range =
        policySpec.semver?.range ||
        (item.spec?.filterTags?.pattern
          ? `${item.spec.filterTags.pattern} (${policyType})`
          : policyRule);
      const latestImg = item.status?.latestImage || '';
      const selectedTag =
        item.status?.latestRef?.tag ||
        (latestImg.includes(':') ? latestImg.split(':').slice(1).join(':') : latestImg) ||
        'pending';
      return {
        id: `${ns}/${name}`,
        name,
        namespace: ns,
        imageRepoRef: item.spec?.imageRepositoryRef?.name || 'unknown',
        policyType,
        range,
        selectedTag,
        lastEvaluatedAt: cond.lastTransitionTime || item.metadata?.creationTimestamp || nowIso,
        policyRule,
        latestImage: latestImg || 'pending',
        ready: cond.ready,
        reconciling: cond.reconciling,
        statusMessage: cond.message,
        conditions: cond.conditions,
      };
    });

    const imageUpdateAutomations: FluxImageUpdateAutomation[] = imgAutoRes.items.map((item) => {
      const ns = item.metadata?.namespace || 'flux-system';
      const name = item.metadata?.name || 'image-update';
      const cond = parseCondition(item.status);
      return {
        id: `${ns}/${name}`,
        name,
        namespace: ns,
        gitRepoRef: item.spec?.sourceRef?.name || 'unknown',
        updatePath: item.spec?.update?.path || './',
        checkoutBranch: item.spec?.git?.checkout?.ref?.branch || 'main',
        commitMessage: item.spec?.git?.commit?.messageTemplate || 'chore: update image tags',
        lastPushedCommit: shortRevision(item.status?.lastPushCommit),
        suspended: Boolean(item.spec?.suspend),
        lastRunAt: item.status?.lastPushTime || cond.lastTransitionTime || nowIso,
        ready: cond.ready,
        reconciling: cond.reconciling,
        statusMessage: cond.message,
        conditions: cond.conditions,
      };
    });

    const totalSources =
      gitRepositories.length +
      ociRepositories.length +
      buckets.length +
      helmRepositories.length;

    const controllers = await detectFluxControllers(clients.coreApi, {
      sources: totalSources,
      kustomizations: kustomizations.length,
      helmReleases: helmReleases.length,
      imagePipelines: imageUpdateAutomations.length || imagePolicies.length,
    });

    const anyCrdExists =
      gitRes.crdExists ||
      ociRes.crdExists ||
      bucketRes.crdExists ||
      helmRepoRes.crdExists ||
      ksRes.crdExists ||
      hrRes.crdExists ||
      imgRepoRes.crdExists;

    return {
      clusterId,
      fluxInstalled: anyCrdExists || controllers.length > 0,
      lastSyncedAt: nowIso,
      controllers,
      gitRepositories,
      ociRepositories,
      buckets,
      helmRepositories,
      kustomizations,
      helmReleases,
      imageRepositories,
      imagePolicies,
      imageUpdateAutomations,
    };
  } catch (err: any) {
    console.warn(`[FluxGitOps] Failed to query live Flux state for cluster ${clusterId}:`, err?.message || err);
    return {
      ...emptyState,
      error: err?.message || 'Failed to query FluxCD resources from Kubernetes cluster.',
    };
  }
}

function parseNamespaceAndName(id: string): { namespace?: string; name: string } {
  const parts = id.split('/');
  if (parts.length >= 2) {
    return { namespace: parts[0], name: parts.slice(1).join('/') };
  }
  return { name: id };
}

async function resolveCustomObjectTarget(
  customApi: k8s.CustomObjectsApi,
  spec: CrdSpec,
  id: string
): Promise<{ version: string; namespace: string; name: string; raw: any } | null> {
  const parsed = parseNamespaceAndName(id);
  for (const version of spec.versions) {
    try {
      if (parsed.namespace) {
        const res: any = await withTimeout(
          customApi.getNamespacedCustomObject({
            group: spec.group,
            version,
            namespace: parsed.namespace,
            plural: spec.plural,
            name: parsed.name,
          }),
          `get ${spec.apiKind} ${id}`
        );
        const obj = res?.body || res;
        return { version, namespace: parsed.namespace, name: parsed.name, raw: obj };
      }

      const listRes: any = await withTimeout(
        customApi.listCustomObjectForAllNamespaces({
          group: spec.group,
          version,
          resourcePlural: spec.plural,
        }),
        `list ${spec.apiKind}`
      );
      const items: any[] = Array.isArray(listRes?.items)
        ? listRes.items
        : Array.isArray(listRes?.body?.items)
        ? listRes.body.items
        : [];
      const found = items.find((item) => item.metadata?.name === parsed.name);
      if (found) {
        return {
          version,
          namespace: found.metadata?.namespace || 'flux-system',
          name: parsed.name,
          raw: found,
        };
      }
    } catch (err: any) {
      if (getHttpCode(err) === 404) continue;
    }
  }
  return null;
}

export async function reconcileFluxResource(
  clusterId: string,
  kind: string,
  id: string,
  withSource = false
): Promise<boolean> {
  const clients = getClusterApiClients(clusterId);
  const spec = FLUX_CRD_SPECS[kind];
  if (!clients || !spec) return false;

  const target = await resolveCustomObjectTarget(clients.customApi, spec, id);
  if (!target) return false;

  // Optionally reconcile the upstream sourceRef first (equivalent to flux reconcile --with-source)
  if (withSource && (kind === 'Kustomization' || kind === 'HelmRelease')) {
    const sourceRef =
      kind === 'Kustomization'
        ? target.raw?.spec?.sourceRef
        : target.raw?.spec?.chart?.spec?.sourceRef || target.raw?.spec?.chartRef;
    if (sourceRef?.kind && sourceRef?.name && FLUX_CRD_SPECS[sourceRef.kind]) {
      const sourceNs = sourceRef.namespace || target.namespace;
      await reconcileFluxResource(clusterId, sourceRef.kind, `${sourceNs}/${sourceRef.name}`, false);
    }
  }

  try {
    await withTimeout(
      clients.customApi.patchNamespacedCustomObject(
        {
          group: spec.group,
          version: target.version,
          namespace: target.namespace,
          plural: spec.plural,
          name: target.name,
          body: {
            metadata: {
              annotations: {
                'reconcile.fluxcd.io/requestedAt': new Date().toISOString(),
              },
            },
          },
        },
        k8s.setHeaderOptions('Content-Type', k8s.PatchStrategy.MergePatch)
      ),
      `reconcile ${kind} ${target.namespace}/${target.name}`
    );
    return true;
  } catch (err: any) {
    console.warn(`[FluxGitOps] Reconcile failed for ${kind} ${id}:`, err?.message || err);
    return false;
  }
}

export async function getFluxResourceYaml(
  clusterId: string,
  kind: string,
  id: string
): Promise<string | null> {
  const clients = getClusterApiClients(clusterId);
  const spec = FLUX_CRD_SPECS[kind];
  if (!clients || !spec) return null;

  const target = await resolveCustomObjectTarget(clients.customApi, spec, id);
  if (!target?.raw) return null;

  const cleaned = {
    ...target.raw,
    metadata: target.raw.metadata
      ? {
          ...target.raw.metadata,
          managedFields: undefined,
        }
      : undefined,
  };
  if (cleaned.metadata && 'managedFields' in cleaned.metadata) {
    delete cleaned.metadata.managedFields;
  }

  try {
    return dumpYaml(cleaned, { noRefs: true, lineWidth: 120 });
  } catch {
    return null;
  }
}

export async function toggleSuspendFluxResource(
  clusterId: string,
  kind: string,
  id: string
): Promise<boolean> {
  const clients = getClusterApiClients(clusterId);
  const spec = FLUX_CRD_SPECS[kind];
  if (!clients || !spec) return false;

  const target = await resolveCustomObjectTarget(clients.customApi, spec, id);
  if (!target) return false;

  const nextSuspend = !target.raw?.spec?.suspend;
  try {
    await withTimeout(
      clients.customApi.patchNamespacedCustomObject(
        {
          group: spec.group,
          version: target.version,
          namespace: target.namespace,
          plural: spec.plural,
          name: target.name,
          body: {
            spec: {
              suspend: nextSuspend,
            },
          },
        },
        k8s.setHeaderOptions('Content-Type', k8s.PatchStrategy.MergePatch)
      ),
      `suspend=${nextSuspend} ${kind} ${target.namespace}/${target.name}`
    );
    return true;
  } catch (err: any) {
    console.warn(`[FluxGitOps] Suspend toggle failed for ${kind} ${id}:`, err?.message || err);
    return false;
  }
}

export async function createFluxSource(
  clusterId: string,
  input: CreateFluxSourceInput
): Promise<{ success: boolean; error?: string; name?: string; namespace?: string }> {
  const clients = getClusterApiClients(clusterId);
  if (!clients) {
    return { success: false, error: `No active Kubernetes connection for cluster "${clusterId}".` };
  }

  const specDef = FLUX_CRD_SPECS[input.sourceType];
  if (!specDef) {
    return { success: false, error: `Unsupported Flux source type: ${input.sourceType}` };
  }

  const namespace = input.namespace?.trim() || 'flux-system';
  const name = input.name.trim().toLowerCase().replace(/[^a-z0-9-]/g, '-');
  const interval = input.interval?.trim() || '1m';

  let specBody: Record<string, any>;
  if (input.sourceType === 'GitRepository') {
    specBody = {
      interval,
      url: input.url.trim(),
      ref: { branch: input.branch?.trim() || 'main' },
    };
  } else if (input.sourceType === 'OCIRepository') {
    specBody = {
      interval,
      url: input.url.trim(),
      ref: { tag: input.branch?.trim() || 'latest' },
    };
  } else if (input.sourceType === 'Bucket') {
    const raw = input.url.trim();
    const slashIdx = raw.indexOf('/');
    const endpoint = slashIdx > -1 ? raw.slice(0, slashIdx) : raw;
    const bucketName = slashIdx > -1 ? raw.slice(slashIdx + 1) : name;
    specBody = {
      interval,
      provider: 'generic',
      endpoint,
      bucketName,
    };
  } else {
    specBody = {
      interval,
      url: input.url.trim(),
      ...(input.url.trim().startsWith('oci://') ? { type: 'oci' } : {}),
    };
  }

  let lastError = 'FluxCD CRD API not installed on cluster.';
  for (const version of specDef.versions) {
    try {
      await withTimeout(
        clients.customApi.createNamespacedCustomObject({
          group: specDef.group,
          version,
          namespace,
          plural: specDef.plural,
          body: {
            apiVersion: `${specDef.group}/${version}`,
            kind: specDef.apiKind,
            metadata: {
              name,
              namespace,
            },
            spec: specBody,
          },
        }),
        `create ${specDef.apiKind} ${namespace}/${name}`
      );
      return { success: true, name, namespace };
    } catch (err: any) {
      const code = getHttpCode(err);
      lastError = err?.message || String(err);
      if (code === 404) continue;
      return { success: false, error: lastError };
    }
  }

  return { success: false, error: lastError };
}

function sanitizeK8sName(raw: string, fallback = 'flux-app'): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 63);
  return cleaned || fallback;
}

async function ensureNamespace(
  coreApi: k8s.CoreV1Api,
  namespace: string
): Promise<'created' | 'reused'> {
  try {
    await withTimeout(coreApi.readNamespace({ name: namespace }), `read Namespace ${namespace}`);
    return 'reused';
  } catch (err: any) {
    if (getHttpCode(err) !== 404) {
      throw err;
    }
  }

  try {
    await withTimeout(
      coreApi.createNamespace({
        body: {
          apiVersion: 'v1',
          kind: 'Namespace',
          metadata: {
            name: namespace,
            labels: {
              'app.kubernetes.io/managed-by': 'portlight-gitops',
            },
          },
        },
      }),
      `create Namespace ${namespace}`
    );
    return 'created';
  } catch (err: any) {
    if (getHttpCode(err) === 409) {
      return 'reused';
    }
    throw err;
  }
}

async function upsertGitAuthSecret(
  coreApi: k8s.CoreV1Api,
  namespace: string,
  secretName: string,
  username: string,
  token: string
): Promise<'created' | 'updated'> {
  const secretBody: k8s.V1Secret = {
    apiVersion: 'v1',
    kind: 'Secret',
    type: 'Opaque',
    metadata: {
      name: secretName,
      namespace,
      labels: {
        'app.kubernetes.io/managed-by': 'portlight-gitops',
      },
    },
    stringData: {
      username: username.trim() || 'x-access-token',
      password: token,
    },
  };

  try {
    await withTimeout(
      coreApi.createNamespacedSecret({ namespace, body: secretBody }),
      `create Secret ${namespace}/${secretName}`
    );
    return 'created';
  } catch (err: any) {
    if (getHttpCode(err) !== 409) {
      throw err;
    }
    await withTimeout(
      coreApi.replaceNamespacedSecret({
        name: secretName,
        namespace,
        body: secretBody,
      }),
      `replace Secret ${namespace}/${secretName}`
    );
    return 'updated';
  }
}

async function upsertFluxCustomResource(
  customApi: k8s.CustomObjectsApi,
  specDef: CrdSpec,
  namespace: string,
  name: string,
  specBody: Record<string, any>
): Promise<{ action: 'created' | 'updated'; version: string }> {
  let lastError: any = new Error(`FluxCD CRD ${specDef.apiKind} not installed on cluster.`);

  for (const version of specDef.versions) {
    try {
      await withTimeout(
        customApi.createNamespacedCustomObject({
          group: specDef.group,
          version,
          namespace,
          plural: specDef.plural,
          body: {
            apiVersion: `${specDef.group}/${version}`,
            kind: specDef.apiKind,
            metadata: {
              name,
              namespace,
              labels: {
                'app.kubernetes.io/managed-by': 'portlight-gitops',
                'app.kubernetes.io/name': name,
              },
            },
            spec: specBody,
          },
        }),
        `create ${specDef.apiKind} ${namespace}/${name}`
      );
      return { action: 'created', version };
    } catch (err: any) {
      const code = getHttpCode(err);
      if (code === 409) {
        await withTimeout(
          customApi.patchNamespacedCustomObject(
            {
              group: specDef.group,
              version,
              namespace,
              plural: specDef.plural,
              name,
              body: { spec: specBody },
            },
            k8s.setHeaderOptions('Content-Type', k8s.PatchStrategy.MergePatch)
          ),
          `patch ${specDef.apiKind} ${namespace}/${name}`
        );
        return { action: 'updated', version };
      }
      lastError = err;
      if (code === 404) continue;
      throw err;
    }
  }

  throw lastError;
}

export async function deployFluxApplication(
  clusterId: string,
  input: DeployFluxApplicationInput
): Promise<DeployFluxApplicationResult> {
  const clients = getClusterApiClients(clusterId);
  if (!clients) {
    return { success: false, error: `No active Kubernetes connection for cluster "${clusterId}".` };
  }

  const rawName = input.name?.trim();
  const sourceUrl = input.sourceUrl?.trim();
  if (!rawName || !sourceUrl) {
    return { success: false, error: 'Application name and Source URL are required.' };
  }

  const appName = sanitizeK8sName(rawName);
  const fluxNamespace = sanitizeK8sName(input.fluxNamespace || 'flux-system', 'flux-system');
  const targetNamespace = input.targetNamespace?.trim()
    ? sanitizeK8sName(input.targetNamespace)
    : undefined;
  const sourceType = input.sourceType || 'GitRepository';
  const branchOrTag = input.branchOrTag?.trim() || (sourceType === 'OCIRepository' ? 'latest' : 'main');
  const interval = input.interval?.trim() || '1m';
  const manifestPath = input.path?.trim() || './deploy';
  const normalizedPath =
    manifestPath === '.' || manifestPath.startsWith('./') || manifestPath.startsWith('/')
      ? manifestPath
      : `./${manifestPath}`;

  const createdResources: DeployFluxApplicationResult['createdResources'] = [];

  try {
    const fluxNsAction = await ensureNamespace(clients.coreApi, fluxNamespace);
    createdResources.push({ kind: 'Namespace', name: fluxNamespace, namespace: fluxNamespace, action: fluxNsAction });

    if (input.createNamespaces && targetNamespace && targetNamespace !== fluxNamespace) {
      const targetNsAction = await ensureNamespace(clients.coreApi, targetNamespace);
      createdResources.push({
        kind: 'Namespace',
        name: targetNamespace,
        namespace: targetNamespace,
        action: targetNsAction,
      });
    }

    let secretRefName: string | undefined;
    if (input.gitAuth?.token?.trim()) {
      secretRefName = sanitizeK8sName(input.gitAuth.secretName || `${appName}-git-auth`);
      const secretAction = await upsertGitAuthSecret(
        clients.coreApi,
        fluxNamespace,
        secretRefName,
        input.gitAuth.username || 'x-access-token',
        input.gitAuth.token
      );
      createdResources.push({
        kind: 'Secret',
        name: secretRefName,
        namespace: fluxNamespace,
        action: secretAction,
      });
    } else if (input.gitAuth?.secretName?.trim()) {
      secretRefName = sanitizeK8sName(input.gitAuth.secretName);
    }

    const sourceSpecDef = FLUX_CRD_SPECS[sourceType];
    if (!sourceSpecDef) {
      return { success: false, error: `Unsupported source type: ${sourceType}` };
    }

    let sourceSpecBody: Record<string, any>;
    if (sourceType === 'GitRepository') {
      sourceSpecBody = {
        interval,
        url: sourceUrl,
        ref: { branch: branchOrTag },
        ...(secretRefName ? { secretRef: { name: secretRefName } } : {}),
      };
    } else if (sourceType === 'OCIRepository') {
      sourceSpecBody = {
        interval,
        url: sourceUrl,
        ref: { tag: branchOrTag },
        ...(secretRefName ? { secretRef: { name: secretRefName } } : {}),
      };
    } else {
      const slashIdx = sourceUrl.indexOf('/');
      const endpoint = slashIdx > -1 ? sourceUrl.slice(0, slashIdx) : sourceUrl;
      const bucketName = slashIdx > -1 ? sourceUrl.slice(slashIdx + 1) : appName;
      sourceSpecBody = {
        interval,
        provider: 'generic',
        endpoint,
        bucketName,
        ...(secretRefName ? { secretRef: { name: secretRefName } } : {}),
      };
    }

    const sourceRes = await upsertFluxCustomResource(
      clients.customApi,
      sourceSpecDef,
      fluxNamespace,
      appName,
      sourceSpecBody
    );
    createdResources.push({
      kind: sourceType,
      name: appName,
      namespace: fluxNamespace,
      action: sourceRes.action,
    });

    const ksSpecBody: Record<string, any> = {
      interval,
      path: normalizedPath,
      prune: input.prune ?? true,
      wait: input.wait ?? true,
      force: input.force ?? false,
      timeout: '5m',
      sourceRef: {
        kind: sourceType,
        name: appName,
        namespace: fluxNamespace,
      },
      ...(targetNamespace ? { targetNamespace } : {}),
    };

    const ksRes = await upsertFluxCustomResource(
      clients.customApi,
      FLUX_CRD_SPECS.Kustomization,
      fluxNamespace,
      appName,
      ksSpecBody
    );
    createdResources.push({
      kind: 'Kustomization',
      name: appName,
      namespace: fluxNamespace,
      action: ksRes.action,
    });

    if (
      sourceType === 'GitRepository' &&
      input.imageAutomation?.enabled &&
      input.imageAutomation.imageRepository?.trim()
    ) {
      const imgInterval = input.imageAutomation.imageInterval?.trim() || '2m';
      const imgRepoAction = await upsertFluxCustomResource(
        clients.customApi,
        FLUX_CRD_SPECS.ImageRepository,
        fluxNamespace,
        appName,
        {
          image: input.imageAutomation.imageRepository.trim(),
          interval: imgInterval,
        }
      );
      createdResources.push({
        kind: 'ImageRepository',
        name: appName,
        namespace: fluxNamespace,
        action: imgRepoAction.action,
      });

      const policyType = input.imageAutomation.policyType || 'semver';
      const policyPattern = input.imageAutomation.policyPattern?.trim();
      const policySpec: Record<string, any> = {
        imageRepositoryRef: { name: appName },
        policy:
          policyType === 'alphabetical'
            ? { alphabetical: { order: policyPattern === 'asc' ? 'asc' : 'desc' } }
            : policyType === 'numerical'
            ? { numerical: { order: policyPattern === 'asc' ? 'asc' : 'desc' } }
            : { semver: { range: policyPattern || '>=0.0.0' } },
      };

      const imgPolicyAction = await upsertFluxCustomResource(
        clients.customApi,
        FLUX_CRD_SPECS.ImagePolicy,
        fluxNamespace,
        appName,
        policySpec
      );
      createdResources.push({
        kind: 'ImagePolicy',
        name: appName,
        namespace: fluxNamespace,
        action: imgPolicyAction.action,
      });

      const gitBranch = input.imageAutomation.gitBranch?.trim() || branchOrTag;
      const updateAutoAction = await upsertFluxCustomResource(
        clients.customApi,
        FLUX_CRD_SPECS.ImageUpdateAutomation,
        fluxNamespace,
        appName,
        {
          interval: imgInterval,
          sourceRef: {
            kind: 'GitRepository',
            name: appName,
          },
          git: {
            checkout: {
              ref: { branch: gitBranch },
            },
            commit: {
              author: {
                name: input.imageAutomation.commitAuthorName?.trim() || 'fluxcdbot',
                email:
                  input.imageAutomation.commitAuthorEmail?.trim() ||
                  'fluxcdbot@users.noreply.github.com',
              },
              messageTemplate:
                'chore(gitops): update {{ .AutomationObject.Name }} image\n\n{{ range .Changed.Changes -}}\n- {{ .OldValue }} -> {{ .NewValue }}\n{{ end -}}\n',
            },
            push: { branch: gitBranch },
          },
          update: {
            path: normalizedPath,
            strategy: 'Setters',
          },
        }
      );
      createdResources.push({
        kind: 'ImageUpdateAutomation',
        name: appName,
        namespace: fluxNamespace,
        action: updateAutoAction.action,
      });
    }

    // Best-effort immediate reconciliation so the UI reflects Syncing right away
    await Promise.allSettled([
      reconcileFluxResource(clusterId, sourceType, `${fluxNamespace}/${appName}`, false),
      reconcileFluxResource(clusterId, 'Kustomization', `${fluxNamespace}/${appName}`, false),
    ]);

    logServer('GitOps', 'info', 'deploy.app.ok', {
      clusterId,
      appName,
      fluxNamespace,
      targetNamespace,
      resourcesCount: createdResources.length,
    });
    return {
      success: true,
      appName,
      fluxNamespace,
      targetNamespace,
      createdResources,
    };
  } catch (err: any) {
    logServer('GitOps', 'error', 'deploy.app.failed', {
      clusterId,
      appName,
      fluxNamespace,
      error: err?.message || String(err),
    });
    return {
      success: false,
      error: err?.message || 'Failed to deploy GitOps application manifests.',
      createdResources,
    };
  }
}

export async function getGitOpsApps(clusterId: string): Promise<GitOpsApp[]> {
  if (!clusterId || clusterId === 'all') {
    return [];
  }

  const fluxState = await getFluxClusterState(clusterId);
  const gitRepoByKey = new Map<string, FluxGitRepository>();
  for (const repo of fluxState.gitRepositories) {
    gitRepoByKey.set(`${repo.namespace}/${repo.name}`, repo);
  }
  const helmRepoByKey = new Map<string, FluxHelmRepository>();
  for (const repo of fluxState.helmRepositories) {
    helmRepoByKey.set(`${repo.namespace}/${repo.name}`, repo);
  }

  const apps: GitOpsApp[] = [];

  for (const ks of fluxState.kustomizations) {
    const srcNs = ks.sourceRef.namespace || ks.namespace;
    const repo = gitRepoByKey.get(`${srcNs}/${ks.sourceRef.name}`);
    const synced = ks.ready && !ks.suspended;
    const syncStatus: GitOpsApp['syncStatus'] = ks.ready
      ? 'Synced'
      : ks.suspended
      ? 'OutOfSync'
      : 'Progressing';
    const healthStatus: GitOpsApp['healthStatus'] = ks.ready
      ? 'Healthy'
      : ks.statusMessage.toLowerCase().includes('not found')
      ? 'Missing'
      : 'Degraded';

    apps.push({
      id: `ks/${ks.namespace}/${ks.name}`,
      clusterId,
      name: ks.name,
      repoUrl: repo?.url || `${ks.sourceRef.kind}:${srcNs}/${ks.sourceRef.name}`,
      targetRevision: repo?.branch || repo?.tag || 'HEAD',
      path: ks.path,
      destinationNamespace: ks.targetNamespace,
      syncStatus,
      healthStatus,
      autoSync: !ks.suspended,
      selfHeal: ks.force,
      autoPrune: ks.prune,
      lastSyncedAt: ks.lastAppliedAt,
      lastSyncedCommit: {
        sha: ks.lastAppliedRevision || ks.lastAttemptedRevision || 'pending',
        author: 'flux-kustomize-controller',
        message: ks.statusMessage,
        date: ks.lastAppliedAt,
      },
      liveResourcesCount: ks.inventoryCount,
      syncHistory: [
        {
          id: `${ks.id}-latest`,
          commitSha: ks.lastAppliedRevision || 'pending',
          commitMessage: ks.statusMessage,
          author: 'kustomize-controller',
          syncedAt: ks.lastAppliedAt,
          status: synced ? 'SUCCESS' : ks.ready ? 'SUCCESS' : 'FAILED',
          duration: ks.interval,
        },
      ],
    });
  }

  for (const hr of fluxState.helmReleases) {
    const srcNs = hr.sourceRef.namespace || hr.namespace;
    const helmRepo = helmRepoByKey.get(`${srcNs}/${hr.sourceRef.name}`);
    const synced = hr.ready && !hr.suspended;

    apps.push({
      id: `hr/${hr.namespace}/${hr.name}`,
      clusterId,
      name: hr.name,
      repoUrl: helmRepo?.url || `${hr.sourceRef.kind}:${srcNs}/${hr.sourceRef.name}`,
      targetRevision: hr.chartVersion,
      path: hr.chartName,
      destinationNamespace: hr.targetNamespace,
      syncStatus: hr.ready ? 'Synced' : hr.suspended ? 'OutOfSync' : 'Progressing',
      healthStatus: hr.ready ? 'Healthy' : 'Degraded',
      autoSync: !hr.suspended,
      selfHeal: hr.upgradeRetries > 0,
      autoPrune: true,
      lastSyncedAt: hr.lastAppliedAt,
      lastSyncedCommit: {
        sha: `v${hr.chartVersion} (rev ${hr.currentRevision})`,
        author: 'flux-helm-controller',
        message: hr.statusMessage,
        date: hr.lastAppliedAt,
      },
      liveResourcesCount: hr.currentRevision,
      syncHistory: [
        {
          id: `${hr.id}-latest`,
          commitSha: hr.lastAppliedRevision || hr.chartVersion,
          commitMessage: hr.statusMessage,
          author: 'helm-controller',
          syncedAt: hr.lastAppliedAt,
          status: synced ? 'SUCCESS' : 'FAILED',
          duration: hr.interval,
        },
      ],
    });
  }

  return apps;
}

export async function syncGitOpsApp(clusterId: string, appId: string): Promise<GitOpsApp | null> {
  const isHelm = appId.startsWith('hr/');
  const cleanId = appId.replace(/^(ks|hr)\//, '');
  const ok = await reconcileFluxResource(clusterId, isHelm ? 'HelmRelease' : 'Kustomization', cleanId);
  if (!ok) return null;

  const apps = await getGitOpsApps(clusterId);
  return apps.find((a) => a.id === appId) || null;
}

export async function rollbackGitOpsApp(
  clusterId: string,
  appId: string,
  commitSha: string
): Promise<GitOpsApp | null> {
  const isHelm = appId.startsWith('hr/');
  const cleanId = appId.replace(/^(ks|hr)\//, '');
  if (!commitSha) return null;

  const ok = await reconcileFluxResource(clusterId, isHelm ? 'HelmRelease' : 'Kustomization', cleanId);
  if (!ok) return null;

  const apps = await getGitOpsApps(clusterId);
  return apps.find((a) => a.id === appId) || null;
}

export async function deleteGitOpsApp(clusterId: string, appId: string): Promise<boolean> {
  const clients = getClusterApiClients(clusterId);
  if (!clients) return false;

  const isHelm = appId.startsWith('hr/');
  const cleanId = appId.replace(/^(ks|hr)\//, '');
  const spec = FLUX_CRD_SPECS[isHelm ? 'HelmRelease' : 'Kustomization'];
  const target = await resolveCustomObjectTarget(clients.customApi, spec, cleanId);
  if (!target) return false;

  try {
    await withTimeout(
      clients.customApi.deleteNamespacedCustomObject({
        group: spec.group,
        version: target.version,
        namespace: target.namespace,
        plural: spec.plural,
        name: target.name,
      }),
      `delete ${spec.apiKind} ${target.namespace}/${target.name}`
    );
    return true;
  } catch (err: any) {
    console.warn(`[FluxGitOps] Delete failed for ${appId}:`, err?.message || err);
    return false;
  }
}
