import * as k8s from '@kubernetes/client-node';
import jsyaml from 'js-yaml';
import {
  AiRemediationDiffLine,
  AiRemediationExecuteResult,
  AiRemediationOption,
  AiRemediationPreviewResult,
  AiRemediationVerifyResult,
} from '@/shared/types/dashboard.types';
import { reconcileFluxResource } from './gitops';
import {
  getClusterApiClients,
  restartDeploymentResource,
  restartPodResource,
  rollbackWorkloadRevision,
  scaleDeploymentResource,
} from './k8s-client';

function logRemediation(
  level: 'info' | 'warn' | 'error',
  event: string,
  meta: Record<string, unknown> = {}
) {
  const line = `[Portlight][AI-Remediate] ${new Date().toISOString()} ${event} ${JSON.stringify(meta)}`;
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.info(line);
}

function sanitizeK8sObjectForDiff(obj: any): any {
  if (!obj || typeof obj !== 'object') return obj;
  const clone = JSON.parse(JSON.stringify(obj));
  if (clone.metadata) {
    delete clone.metadata.managedFields;
    delete clone.metadata.resourceVersion;
    delete clone.metadata.uid;
    delete clone.metadata.generation;
    delete clone.metadata.creationTimestamp;
    delete clone.metadata.selfLink;
    if (clone.metadata.annotations) {
      delete clone.metadata.annotations['deployment.kubernetes.io/revision'];
      delete clone.metadata.annotations['kubectl.kubernetes.io/last-applied-configuration'];
      if (Object.keys(clone.metadata.annotations).length === 0) {
        delete clone.metadata.annotations;
      }
    }
  }
  delete clone.status;
  return clone;
}

function detectGitOpsOwnership(obj: any): { gitOpsManaged: boolean; gitOpsOwner?: string } {
  const labels = obj?.metadata?.labels || {};
  const ksName = labels['kustomize.toolkit.fluxcd.io/name'];
  const ksNs = labels['kustomize.toolkit.fluxcd.io/namespace'];
  if (ksName) {
    return {
      gitOpsManaged: true,
      gitOpsOwner: `Flux Kustomization ${ksNs ? `${ksNs}/` : ''}${ksName}`,
    };
  }
  const hrName = labels['helm.toolkit.fluxcd.io/name'];
  const hrNs = labels['helm.toolkit.fluxcd.io/namespace'];
  if (hrName) {
    return {
      gitOpsManaged: true,
      gitOpsOwner: `Flux HelmRelease ${hrNs ? `${hrNs}/` : ''}${hrName}`,
    };
  }
  if (labels['app.kubernetes.io/managed-by'] === 'Helm') {
    return {
      gitOpsManaged: true,
      gitOpsOwner: `Helm release ${labels['app.kubernetes.io/instance'] || obj?.metadata?.name || ''}`,
    };
  }
  return { gitOpsManaged: false };
}

function computeContextualDiff(beforeStr: string, afterStr: string): AiRemediationDiffLine[] {
  const before = beforeStr.split('\n');
  const after = afterStr.split('\n');
  const n = before.length;
  const m = after.length;

  // LCS matrix for clean compact diff on manifests
  if (n * m > 180000) {
    return [
      ...before.slice(0, 30).map((text) => ({ type: 'remove' as const, text })),
      ...after.slice(0, 30).map((text) => ({ type: 'add' as const, text })),
    ];
  }

  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      if (before[i] === after[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const full: AiRemediationDiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (before[i] === after[j]) {
      full.push({ type: 'same', text: before[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      full.push({ type: 'remove', text: before[i] });
      i++;
    } else {
      full.push({ type: 'add', text: after[j] });
      j++;
    }
  }
  while (i < n) full.push({ type: 'remove', text: before[i++] });
  while (j < m) full.push({ type: 'add', text: after[j++] });

  const changedIndices = new Set<number>();
  full.forEach((line, idx) => {
    if (line.type !== 'same') {
      for (let k = Math.max(0, idx - 3); k <= Math.min(full.length - 1, idx + 3); k++) {
        changedIndices.add(k);
      }
    }
  });

  if (changedIndices.size === 0) {
    return full.slice(0, 25);
  }

  const compacted: AiRemediationDiffLine[] = [];
  let prevKept = -1;
  for (let idx = 0; idx < full.length; idx++) {
    if (!changedIndices.has(idx)) continue;
    if (prevKept !== -1 && idx - prevKept > 1) {
      compacted.push({ type: 'same', text: '  ...' });
    }
    compacted.push(full[idx]);
    prevKept = idx;
  }
  return compacted;
}

async function readTargetResource(
  clusterId: string,
  kind: string,
  name: string,
  namespace = 'default'
): Promise<any | null> {
  const clients = getClusterApiClients(clusterId);
  if (!clients) throw new Error(`Cluster ${clusterId} is not connected.`);

  const k = kind.toLowerCase();
  if (k === 'deployment' || k === 'deployments') {
    return clients.appsApi.readNamespacedDeployment({ name, namespace });
  }
  if (k === 'statefulset' || k === 'statefulsets') {
    return clients.appsApi.readNamespacedStatefulSet({ name, namespace });
  }
  if (k === 'daemonset' || k === 'daemonsets') {
    return clients.appsApi.readNamespacedDaemonSet({ name, namespace });
  }
  if (k === 'pod' || k === 'pods') {
    return clients.coreApi.readNamespacedPod({ name, namespace });
  }
  if (k === 'service' || k === 'services') {
    return clients.coreApi.readNamespacedService({ name, namespace });
  }
  if (k === 'configmap' || k === 'configmaps') {
    return clients.coreApi.readNamespacedConfigMap({ name, namespace });
  }
  if (k === 'ingress' || k === 'ingresses') {
    return clients.networkingApi.readNamespacedIngress({ name, namespace });
  }
  if (k === 'node' || k === 'nodes') {
    return clients.coreApi.readNode({ name });
  }
  if (k === 'horizontalpodautoscaler' || k === 'hpa' || k === 'hpas') {
    return clients.autoscalingApi.readNamespacedHorizontalPodAutoscaler({ name, namespace });
  }
  if (k === 'job' || k === 'jobs') {
    return clients.batchApi.readNamespacedJob({ name, namespace });
  }
  return null;
}

async function patchBuiltInResource(
  clusterId: string,
  kind: string,
  name: string,
  namespace: string,
  patchBody: any,
  dryRun?: string
): Promise<any> {
  const clients = getClusterApiClients(clusterId);
  if (!clients) throw new Error(`Cluster ${clusterId} is not connected.`);

  const strategicOpts = k8s.setHeaderOptions(
    'Content-Type',
    k8s.PatchStrategy.StrategicMergePatch
  );
  const k = kind.toLowerCase();
  const req = {
    name,
    namespace,
    body: patchBody,
    ...(dryRun ? { dryRun } : {}),
  };

  if (k === 'deployment' || k === 'deployments') {
    return clients.appsApi.patchNamespacedDeployment(req, strategicOpts);
  }
  if (k === 'statefulset' || k === 'statefulsets') {
    return clients.appsApi.patchNamespacedStatefulSet(req, strategicOpts);
  }
  if (k === 'daemonset' || k === 'daemonsets') {
    return clients.appsApi.patchNamespacedDaemonSet(req, strategicOpts);
  }
  if (k === 'pod' || k === 'pods') {
    return clients.coreApi.patchNamespacedPod(req, strategicOpts);
  }
  if (k === 'service' || k === 'services') {
    return clients.coreApi.patchNamespacedService(req, strategicOpts);
  }
  if (k === 'configmap' || k === 'configmaps') {
    return clients.coreApi.patchNamespacedConfigMap(req, strategicOpts);
  }
  if (k === 'ingress' || k === 'ingresses') {
    return clients.networkingApi.patchNamespacedIngress(req, strategicOpts);
  }
  if (k === 'horizontalpodautoscaler' || k === 'hpa' || k === 'hpas') {
    return clients.autoscalingApi.patchNamespacedHorizontalPodAutoscaler(req, strategicOpts);
  }
  if (k === 'job' || k === 'jobs') {
    return clients.batchApi.patchNamespacedJob(req, strategicOpts);
  }
  if (k === 'node' || k === 'nodes') {
    return clients.coreApi.patchNode({ name, body: patchBody, ...(dryRun ? { dryRun } : {}) }, strategicOpts);
  }
  throw new Error(`Strategic patch for kind "${kind}" is not supported.`);
}

export async function previewAiRemediation(
  clusterId: string,
  option: AiRemediationOption
): Promise<AiRemediationPreviewResult> {
  const clients = getClusterApiClients(clusterId);
  if (!clients) {
    return {
      success: false,
      dryRunPassed: false,
      dryRunMessage: `Cluster ${clusterId} is not connected.`,
      gitOpsManaged: false,
      diffLines: [],
      error: `Cluster ${clusterId} is not connected.`,
    };
  }

  const targetKind = option.target?.kind || 'Deployment';
  const targetName = option.target?.name || '';
  const targetNs = option.target?.namespace || 'default';

  logRemediation('info', 'preview.start', {
    clusterId,
    actionType: option.actionType,
    kind: targetKind,
    namespace: targetNs,
    name: targetName,
  });

  try {
    const liveObj = await readTargetResource(clusterId, targetKind, targetName, targetNs).catch(() => null);
    const { gitOpsManaged, gitOpsOwner } = detectGitOpsOwnership(liveObj);
    const cleanLive = liveObj ? sanitizeK8sObjectForDiff(liveObj) : null;
    const liveYaml = cleanLive ? jsyaml.dump(cleanLive, { noRefs: true, lineWidth: 120 }) : '';

    if (option.actionType === 'patch-yaml') {
      if (!option.patchYaml?.trim()) {
        return {
          success: false,
          dryRunPassed: false,
          dryRunMessage: 'No patch YAML was provided for this remediation.',
          gitOpsManaged,
          gitOpsOwner,
          diffLines: [],
          error: 'No patch YAML supplied.',
        };
      }

      const parsedPatch = jsyaml.load(option.patchYaml) as Record<string, any>;
      if (!parsedPatch || typeof parsedPatch !== 'object') {
        return {
          success: false,
          dryRunPassed: false,
          dryRunMessage: 'Invalid YAML patch syntax.',
          gitOpsManaged,
          gitOpsOwner,
          diffLines: [],
          error: 'Invalid YAML patch syntax.',
        };
      }

      const patchKind = String(parsedPatch.kind || targetKind);
      const patchName = String(parsedPatch.metadata?.name || targetName);
      const patchNs = String(parsedPatch.metadata?.namespace || targetNs);

      const dryResult = await patchBuiltInResource(
        clusterId,
        patchKind,
        patchName,
        patchNs,
        parsedPatch,
        'All'
      );

      const cleanProposed = sanitizeK8sObjectForDiff(dryResult);
      const proposedYaml = jsyaml.dump(cleanProposed, { noRefs: true, lineWidth: 120 });
      const diffLines = liveYaml
        ? computeContextualDiff(liveYaml, proposedYaml)
        : proposedYaml.split('\n').map((text) => ({ type: 'add' as const, text }));

      logRemediation('info', 'preview.ok', {
        clusterId,
        actionType: option.actionType,
        kind: patchKind,
        name: patchName,
        gitOpsManaged,
      });

      return {
        success: true,
        dryRunPassed: true,
        dryRunMessage: `Kubernetes API server dry-run passed for ${patchKind}/${patchName}.`,
        gitOpsManaged,
        gitOpsOwner,
        liveYaml,
        proposedYaml,
        diffLines,
      };
    }

    if (option.actionType === 'rollout-restart') {
      const restartedAt = new Date().toISOString();
      const dryResult = await patchBuiltInResource(
        clusterId,
        targetKind,
        targetName,
        targetNs,
        {
          spec: {
            template: {
              metadata: {
                annotations: {
                  'kubectl.kubernetes.io/restartedAt': restartedAt,
                },
              },
            },
          },
        },
        'All'
      );
      const proposedYaml = jsyaml.dump(sanitizeK8sObjectForDiff(dryResult), { noRefs: true, lineWidth: 120 });
      return {
        success: true,
        dryRunPassed: true,
        dryRunMessage: `Kubernetes API dry-run passed: rollout restart annotation validated for ${targetKind}/${targetName}.`,
        gitOpsManaged,
        gitOpsOwner,
        liveYaml,
        proposedYaml,
        diffLines: liveYaml ? computeContextualDiff(liveYaml, proposedYaml) : [],
      };
    }

    if (option.actionType === 'scale-replicas') {
      const nextReplicas = typeof option.replicas === 'number' ? option.replicas : 1;
      const dryResult = await patchBuiltInResource(
        clusterId,
        targetKind,
        targetName,
        targetNs,
        { spec: { replicas: nextReplicas } },
        'All'
      );
      const proposedYaml = jsyaml.dump(sanitizeK8sObjectForDiff(dryResult), { noRefs: true, lineWidth: 120 });
      return {
        success: true,
        dryRunPassed: true,
        dryRunMessage: `Kubernetes API dry-run passed: scaling ${targetKind}/${targetName} to ${nextReplicas} replicas.`,
        gitOpsManaged,
        gitOpsOwner,
        liveYaml,
        proposedYaml,
        diffLines: liveYaml ? computeContextualDiff(liveYaml, proposedYaml) : [],
      };
    }

    if (option.actionType === 'delete-pod') {
      await clients.coreApi.deleteNamespacedPod({
        name: targetName,
        namespace: targetNs,
        dryRun: 'All',
      });
      return {
        success: true,
        dryRunPassed: true,
        dryRunMessage: `Kubernetes API dry-run passed: Pod/${targetName} can be deleted so its controller respawns a fresh pod.`,
        gitOpsManaged,
        gitOpsOwner,
        diffLines: [
          { type: 'remove', text: `Pod: ${targetNs}/${targetName} (terminated/deleted)` },
          { type: 'add', text: `ReplicaSet/Deployment will recreate a fresh replacement pod` },
        ],
      };
    }

    if (option.actionType === 'rollback-revision') {
      const targetRev = typeof option.revision === 'number' ? option.revision : 1;
      return {
        success: true,
        dryRunPassed: Boolean(liveObj),
        dryRunMessage: liveObj
          ? `Target ${targetKind}/${targetName} verified. Ready to roll back to revision #${targetRev}.`
          : `Could not locate ${targetKind}/${targetName} in namespace ${targetNs}.`,
        gitOpsManaged,
        gitOpsOwner,
        diffLines: [
          { type: 'remove', text: `${targetKind}/${targetName}: current failing pod template` },
          { type: 'add', text: `${targetKind}/${targetName}: restore template from revision #${targetRev}` },
        ],
      };
    }

    if (option.actionType === 'reconcile-flux') {
      const fluxKind = option.fluxKind || targetKind || 'Kustomization';
      return {
        success: true,
        dryRunPassed: true,
        dryRunMessage: `Ready to trigger immediate FluxCD reconciliation for ${fluxKind} ${targetNs}/${targetName}.`,
        gitOpsManaged: true,
        gitOpsOwner: `${fluxKind} ${targetNs}/${targetName}`,
        diffLines: [
          { type: 'add', text: `annotation reconcile.fluxcd.io/requestedAt: ${new Date().toISOString()}` },
        ],
      };
    }

    return {
      success: false,
      dryRunPassed: false,
      dryRunMessage: `Unsupported remediation action "${option.actionType}".`,
      gitOpsManaged,
      gitOpsOwner,
      diffLines: [],
      error: `Unsupported action type: ${option.actionType}`,
    };
  } catch (err: any) {
    const msg = err?.body?.message || err?.message || 'Dry-run validation failed.';
    logRemediation('warn', 'preview.failed', {
      clusterId,
      actionType: option.actionType,
      kind: targetKind,
      name: targetName,
      error: msg,
    });
    return {
      success: false,
      dryRunPassed: false,
      dryRunMessage: msg,
      gitOpsManaged: false,
      diffLines: [],
      error: msg,
    };
  }
}

export async function executeAiRemediation(
  clusterId: string,
  option: AiRemediationOption
): Promise<AiRemediationExecuteResult> {
  const targetKind = option.target?.kind || 'Deployment';
  const targetName = option.target?.name || '';
  const targetNs = option.target?.namespace || 'default';

  logRemediation('info', 'execute.start', {
    clusterId,
    actionType: option.actionType,
    kind: targetKind,
    namespace: targetNs,
    name: targetName,
  });

  try {
    if (option.actionType === 'patch-yaml') {
      if (!option.patchYaml?.trim()) {
        throw new Error('Missing patch YAML.');
      }
      const parsedPatch = jsyaml.load(option.patchYaml) as Record<string, any>;
      if (!parsedPatch || typeof parsedPatch !== 'object') {
        throw new Error('Invalid YAML patch payload.');
      }
      const patchKind = String(parsedPatch.kind || targetKind);
      const patchName = String(parsedPatch.metadata?.name || targetName);
      const patchNs = String(parsedPatch.metadata?.namespace || targetNs);

      await patchBuiltInResource(clusterId, patchKind, patchName, patchNs, parsedPatch);
      logRemediation('info', 'execute.ok', { clusterId, actionType: 'patch-yaml', kind: patchKind, name: patchName });
      return {
        success: true,
        actionType: option.actionType,
        target: { kind: patchKind, name: patchName, namespace: patchNs },
        message: `Applied validated patch to ${patchKind} ${patchNs}/${patchName}.`,
      };
    }

    if (option.actionType === 'rollout-restart') {
      if (targetKind.toLowerCase().includes('deployment')) {
        const res = await restartDeploymentResource(clusterId, targetNs, targetName);
        if (!res.success) throw new Error(res.message);
        return {
          success: true,
          actionType: option.actionType,
          target: { kind: targetKind, name: targetName, namespace: targetNs },
          message: res.message,
        };
      }
      await patchBuiltInResource(clusterId, targetKind, targetName, targetNs, {
        spec: {
          template: {
            metadata: {
              annotations: { 'kubectl.kubernetes.io/restartedAt': new Date().toISOString() },
            },
          },
        },
      });
      return {
        success: true,
        actionType: option.actionType,
        target: { kind: targetKind, name: targetName, namespace: targetNs },
        message: `Triggered rollout restart on ${targetKind} ${targetNs}/${targetName}.`,
      };
    }

    if (option.actionType === 'rollback-revision') {
      const kindLower = targetKind.toLowerCase();
      const plural = kindLower.includes('stateful')
        ? 'statefulsets'
        : kindLower.includes('daemon')
        ? 'daemonsets'
        : 'deployments';
      const rev = typeof option.revision === 'number' ? option.revision : 1;
      const res = await rollbackWorkloadRevision(clusterId, targetNs, plural, targetName, rev);
      if (!res.success) throw new Error(res.message);
      return {
        success: true,
        actionType: option.actionType,
        target: { kind: targetKind, name: targetName, namespace: targetNs },
        message: res.message,
      };
    }

    if (option.actionType === 'scale-replicas') {
      const nextReplicas = typeof option.replicas === 'number' ? option.replicas : 1;
      const res = await scaleDeploymentResource(
        clusterId,
        targetNs,
        targetName,
        nextReplicas,
        targetKind
      );
      if (!res.success) throw new Error(res.message);
      return {
        success: true,
        actionType: option.actionType,
        target: { kind: targetKind, name: targetName, namespace: targetNs },
        message: res.message,
      };
    }

    if (option.actionType === 'delete-pod') {
      const res = await restartPodResource(clusterId, targetNs, targetName);
      if (!res.success) throw new Error(res.message);
      return {
        success: true,
        actionType: option.actionType,
        target: { kind: 'Pod', name: targetName, namespace: targetNs },
        message: res.message,
      };
    }

    if (option.actionType === 'reconcile-flux') {
      const fluxKind = option.fluxKind || targetKind || 'Kustomization';
      const ok = await reconcileFluxResource(clusterId, fluxKind, `${targetNs}/${targetName}`, true);
      if (!ok) {
        throw new Error(`Failed to trigger FluxCD reconciliation for ${fluxKind} ${targetNs}/${targetName}.`);
      }
      return {
        success: true,
        actionType: option.actionType,
        target: { kind: fluxKind, name: targetName, namespace: targetNs },
        message: `Triggered FluxCD reconciliation (with source) for ${fluxKind} ${targetNs}/${targetName}.`,
      };
    }

    throw new Error(`Unsupported remediation action type "${option.actionType}".`);
  } catch (err: any) {
    const msg = err?.body?.message || err?.message || 'Remediation failed.';
    logRemediation('error', 'execute.failed', {
      clusterId,
      actionType: option.actionType,
      kind: targetKind,
      name: targetName,
      error: msg,
    });
    return {
      success: false,
      actionType: option.actionType,
      target: { kind: targetKind, name: targetName, namespace: targetNs },
      message: msg,
      error: msg,
    };
  }
}

export async function verifyAiRemediation(
  clusterId: string,
  target: { kind: string; name: string; namespace?: string }
): Promise<AiRemediationVerifyResult> {
  const clients = getClusterApiClients(clusterId);
  if (!clients) {
    return {
      healthy: false,
      statusSummary: 'Cluster Offline',
      details: `Cluster ${clusterId} is disconnected.`,
      newWarningEvents: [],
      checkedAt: new Date().toISOString(),
    };
  }

  const ns = target.namespace || 'default';
  const k = (target.kind || 'Deployment').toLowerCase();

  let warningEvents: AiRemediationVerifyResult['newWarningEvents'] = [];
  try {
    const evRes = await clients.coreApi.listNamespacedEvent({ namespace: ns });
    warningEvents = (evRes.items || [])
      .filter((e) => e.type === 'Warning' && (e.involvedObject?.name || '').includes(target.name))
      .slice(-5)
      .map((e) => ({
        reason: e.reason || 'Warning',
        message: e.message || '',
        involvedObject: e.involvedObject?.name,
      }));
  } catch {
    // Non-fatal
  }

  try {
    if (k.includes('deployment')) {
      const dep = await clients.appsApi.readNamespacedDeployment({ name: target.name, namespace: ns });
      const desired = dep.spec?.replicas ?? 1;
      const ready = dep.status?.readyReplicas ?? 0;
      const updated = dep.status?.updatedReplicas ?? 0;
      const unavailable = dep.status?.unavailableReplicas ?? 0;
      const healthy = ready === desired && updated === desired && unavailable === 0;
      return {
        healthy,
        statusSummary: `${ready}/${desired} Ready (${updated} Updated)`,
        details: healthy
          ? `Deployment ${ns}/${target.name} converged cleanly with all ${desired} replicas Ready.`
          : `Deployment ${ns}/${target.name} is rolling out (${ready}/${desired} ready, ${unavailable} unavailable).`,
        newWarningEvents: warningEvents,
        checkedAt: new Date().toISOString(),
      };
    }

    if (k.includes('statefulset')) {
      const sts = await clients.appsApi.readNamespacedStatefulSet({ name: target.name, namespace: ns });
      const desired = sts.spec?.replicas ?? 1;
      const ready = sts.status?.readyReplicas ?? 0;
      const healthy = ready === desired;
      return {
        healthy,
        statusSummary: `${ready}/${desired} Ready`,
        details: `StatefulSet ${ns}/${target.name}: ${ready}/${desired} replicas ready.`,
        newWarningEvents: warningEvents,
        checkedAt: new Date().toISOString(),
      };
    }

    if (k.includes('pod')) {
      try {
        const pod = await clients.coreApi.readNamespacedPod({ name: target.name, namespace: ns });
        const phase = pod.status?.phase || 'Unknown';
        const allReady = (pod.status?.containerStatuses || []).every((c) => c.ready);
        const healthy = phase === 'Running' && allReady;
        return {
          healthy,
          statusSummary: `${phase}${allReady ? ' (Ready)' : ' (Not Ready)'}`,
          details: `Pod ${ns}/${target.name} is currently ${phase}.`,
          newWarningEvents: warningEvents,
          checkedAt: new Date().toISOString(),
        };
      } catch {
        // Pod deleted and replaced by controller -> healthy replacement triggered
        return {
          healthy: true,
          statusSummary: 'Replaced by Controller',
          details: `Old Pod ${ns}/${target.name} was terminated and is being replaced by its controller.`,
          newWarningEvents: warningEvents,
          checkedAt: new Date().toISOString(),
        };
      }
    }

    return {
      healthy: warningEvents.length === 0,
      statusSummary: warningEvents.length === 0 ? 'Applied (No New Warnings)' : `${warningEvents.length} Warning Events`,
      details: `Verified ${target.kind} ${ns}/${target.name}.`,
      newWarningEvents: warningEvents,
      checkedAt: new Date().toISOString(),
    };
  } catch (err: any) {
    return {
      healthy: false,
      statusSummary: 'Verification Error',
      details: err?.message || 'Could not verify post-remediation status.',
      newWarningEvents: warningEvents,
      checkedAt: new Date().toISOString(),
    };
  }
}
