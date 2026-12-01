import type { ClusterTopology, TopologyEdge, TopologyKind, TopologyNode } from '../types/dashboard.types';

export type TopologyLayoutMode = 'tiered' | 'namespace-grid' | 'compact-tree';
export type TopologyLensMode = 'full' | 'traffic' | 'compute';

export interface LayoutNode extends TopologyNode {
  x: number;
  y: number;
  width: number;
  height: number;
  collapsedPods?: TopologyNode[];
}

export interface LayoutEdge extends TopologyEdge {
  sourceNode: LayoutNode;
  targetNode: LayoutNode;
}

export interface NamespaceGroup {
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  count: number;
  status: string;
}

export interface TierColumnGuide {
  tier: number;
  label: string;
  x: number;
  width: number;
  count: number;
}

export interface ComputedTopologyLayout {
  layoutNodes: LayoutNode[];
  layoutEdges: LayoutEdge[];
  namespaceGroups: NamespaceGroup[];
  tierGuides: TierColumnGuide[];
  bounds: { minX: number; maxX: number; minY: number; maxY: number };
}

export const NODE_WIDTH = 244;
export const NODE_HEIGHT = 86;
export const NODE_SPACING_Y = 102;

const TIER_LABELS: Record<number, string> = {
  0: '01 · Ingress & Edge',
  1: '02 · Services',
  2: '03 · Workloads',
  3: '04 · Pods & Replicas',
  4: '05 · Nodes & Storage',
};

const LENS_ALLOWED_KINDS: Record<TopologyLensMode, Set<TopologyKind> | null> = {
  full: null,
  traffic: new Set<TopologyKind>(['Ingress', 'Gateway', 'Service', 'Deployment', 'DaemonSet', 'StatefulSet', 'Job', 'Pod']),
  compute: new Set<TopologyKind>(['Deployment', 'DaemonSet', 'StatefulSet', 'Job', 'Pod', 'Node', 'PVC']),
};

export function isIssueStatus(status?: string): boolean {
  return (
    status === 'Warning' ||
    status === 'Error' ||
    status === 'CrashLoop' ||
    status === 'Pending' ||
    status === 'Failed'
  );
}

/**
 * Computes deterministic coordinates, groups, and column guides for the topology canvas.
 */
export function computeTopologyLayout(params: {
  topologyData?: ClusterTopology;
  visibleKinds: Record<TopologyKind, boolean>;
  lensMode: TopologyLensMode;
  layoutMode: TopologyLayoutMode;
  groupReplicas: boolean;
  hidePods: boolean;
  showIssuesOnly: boolean;
}): ComputedTopologyLayout {
  const { topologyData, visibleKinds, lensMode, layoutMode, groupReplicas, hidePods, showIssuesOnly } = params;

  if (!topologyData || topologyData.nodes.length === 0) {
    return {
      layoutNodes: [],
      layoutEdges: [],
      namespaceGroups: [],
      tierGuides: [],
      bounds: { minX: 0, maxX: 1100, minY: 0, maxY: 640 },
    };
  }

  const allowedByLens = LENS_ALLOWED_KINDS[lensMode];
  const filteredNodes = topologyData.nodes.filter(
    (n) => visibleKinds[n.kind] && (!allowedByLens || allowedByLens.has(n.kind))
  );
  const rawEdges = topologyData.edges;

  // Map pods to owning workloads
  const podOwnerMap = new Map<string, string>();
  const workloadToPods = new Map<string, TopologyNode[]>();
  for (const e of rawEdges) {
    if (e.relation === 'manages') {
      podOwnerMap.set(e.target, e.source);
    }
  }
  for (const node of filteredNodes) {
    if (node.kind === 'Pod') {
      const ownerId = podOwnerMap.get(node.id);
      if (ownerId) {
        const list = workloadToPods.get(ownerId) || [];
        list.push(node);
        workloadToPods.set(ownerId, list);
      }
    }
  }

  let processedNodes: LayoutNode[] = [];
  const nodeLookup = new Map<string, LayoutNode>();

  if (hidePods) {
    for (const node of filteredNodes) {
      if (node.kind === 'Pod') continue;
      const pods = workloadToPods.get(node.id) || [];
      let detail = node.detail;
      if (pods.length > 0) {
        const healthyCount = pods.filter((p) => p.status === 'Healthy' || p.status === 'Running').length;
        detail = `${healthyCount}/${pods.length} Pods Ready`;
      }
      const ln: LayoutNode = {
        ...node,
        detail,
        collapsedPods: pods,
        x: 0,
        y: 0,
        width: NODE_WIDTH,
        height: NODE_HEIGHT,
      };
      processedNodes.push(ln);
      nodeLookup.set(ln.id, ln);
    }
  } else if (groupReplicas) {
    const standalonePods: TopologyNode[] = [];
    for (const node of filteredNodes) {
      if (node.kind === 'Pod') {
        if (!podOwnerMap.get(node.id)) {
          standalonePods.push(node);
        }
      } else {
        const pods = workloadToPods.get(node.id) || [];
        const ln: LayoutNode = {
          ...node,
          collapsedPods: pods.length > 0 ? pods : undefined,
          x: 0,
          y: 0,
          width: NODE_WIDTH,
          height: NODE_HEIGHT,
        };
        processedNodes.push(ln);
        nodeLookup.set(ln.id, ln);
      }
    }

    for (const pod of standalonePods) {
      const ln: LayoutNode = { ...pod, x: 0, y: 0, width: NODE_WIDTH, height: NODE_HEIGHT };
      processedNodes.push(ln);
      nodeLookup.set(ln.id, ln);
    }

    workloadToPods.forEach((pods, workloadId) => {
      if (!visibleKinds['Pod']) return;
      if (allowedByLens && !allowedByLens.has('Pod')) return;

      if (pods.length === 1) {
        const ln: LayoutNode = { ...pods[0], x: 0, y: 0, width: NODE_WIDTH, height: NODE_HEIGHT };
        processedNodes.push(ln);
        nodeLookup.set(ln.id, ln);
      } else if (pods.length > 1) {
        const first = pods[0];
        const hasError = pods.some((p) => p.status === 'Error' || p.status === 'CrashLoop' || p.status === 'Failed');
        const hasWarning = pods.some((p) => p.status === 'Warning' || p.status === 'Pending');
        const status = hasError ? 'Error' : hasWarning ? 'Warning' : 'Healthy';
        const totalRestarts = pods.reduce((sum, p) => sum + (p.restarts || 0), 0);
        const readyPods = pods.filter((p) => p.status === 'Healthy' || p.status === 'Running').length;
        const aggregatedId = `group:${workloadId}:pods`;
        const diagPod = pods.find((p) => p.diagnostic);

        const ln: LayoutNode = {
          id: aggregatedId,
          kind: 'Pod',
          name: `${first.name.replace(/-[a-z0-9]+-[a-z0-9]+$/, '')} (${pods.length} replicas)`,
          namespace: first.namespace,
          status,
          detail: `${readyPods}/${pods.length} Ready${totalRestarts > 0 ? ` · ${totalRestarts} Restarts` : ''}`,
          diagnostic: diagPod?.diagnostic,
          restarts: totalRestarts,
          readyReplicas: readyPods,
          desiredReplicas: pods.length,
          image: first.image,
          containers: first.containers,
          tier: 3,
          podCount: pods.length,
          collapsedPods: pods,
          x: 0,
          y: 0,
          width: NODE_WIDTH,
          height: NODE_HEIGHT,
        };
        processedNodes.push(ln);
        nodeLookup.set(aggregatedId, ln);
        for (const p of pods) {
          nodeLookup.set(p.id, ln);
        }
      }
    });
  } else {
    for (const n of filteredNodes) {
      const pods = workloadToPods.get(n.id) || [];
      const ln: LayoutNode = {
        ...n,
        collapsedPods: pods.length > 0 ? pods : undefined,
        x: 0,
        y: 0,
        width: NODE_WIDTH,
        height: NODE_HEIGHT,
      };
      processedNodes.push(ln);
      nodeLookup.set(ln.id, ln);
    }
  }

  // Remap edges to processed nodes
  const processedEdges: LayoutEdge[] = [];
  const edgeKeySet = new Set<string>();
  for (const e of rawEdges) {
    const srcNode = nodeLookup.get(e.source);
    const tgtNode = nodeLookup.get(e.target);
    if (!srcNode || !tgtNode || srcNode.id === tgtNode.id) continue;
    if (hidePods && (srcNode.kind === 'Pod' || tgtNode.kind === 'Pod')) continue;
    const key = `${srcNode.id}->${tgtNode.id}`;
    if (edgeKeySet.has(key)) continue;
    edgeKeySet.add(key);
    processedEdges.push({ ...e, sourceNode: srcNode, targetNode: tgtNode });
  }

  // Issues Only filter: keep full transitive upstream + downstream chain for all failing nodes
  if (showIssuesOnly) {
    const issueSeeds = new Set<string>(
      processedNodes.filter((n) => isIssueStatus(n.status) || Boolean(n.diagnostic)).map((n) => n.id)
    );
    const keepIds = traceConnectedNodeIds(issueSeeds, processedEdges);
    processedNodes = processedNodes.filter((n) => keepIds.has(n.id));
    for (let i = processedEdges.length - 1; i >= 0; i--) {
      if (!keepIds.has(processedEdges[i].sourceNode.id) || !keepIds.has(processedEdges[i].targetNode.id)) {
        processedEdges.splice(i, 1);
      }
    }
  }

  const groups: NamespaceGroup[] = [];
  const tierGuides: TierColumnGuide[] = [];

  if (layoutMode === 'namespace-grid') {
    const nsMap = new Map<string, LayoutNode[]>();
    for (const node of processedNodes) {
      const ns = node.namespace || 'cluster-scoped';
      const list = nsMap.get(ns) || [];
      list.push(node);
      nsMap.set(ns, list);
    }

    const nsList = Array.from(nsMap.entries()).sort((a, b) => b[1].length - a[1].length);
    const COLS = nsList.length > 3 ? 3 : nsList.length > 1 ? 2 : 1;
    let colX = 60;
    let rowY = 60;
    let maxRowHeight = 0;
    let colIndex = 0;

    for (const [nsName, nodes] of nsList) {
      const internalTiers: LayoutNode[][] = [[], [], [], [], []];
      for (const n of nodes) {
        internalTiers[Math.min(Math.max(n.tier, 0), 4)].push(n);
      }

      let innerX = colX + 24;
      let innerMaxHeight = 0;

      for (const tierNodes of internalTiers) {
        if (tierNodes.length === 0) continue;
        const tierCols = Math.max(1, Math.ceil(tierNodes.length / 5));
        const tierHeight = Math.min(tierNodes.length, 5) * (NODE_HEIGHT + 18);
        innerMaxHeight = Math.max(innerMaxHeight, tierHeight);

        tierNodes.forEach((node, idx) => {
          const c = Math.floor(idx / 5);
          const r = idx % 5;
          node.x = innerX + c * (NODE_WIDTH + 18);
          node.y = rowY + 56 + r * (NODE_HEIGHT + 18);
        });

        innerX += tierCols * (NODE_WIDTH + 18) + 32;
      }

      const clusterWidth = Math.max(380, innerX - colX + 16);
      const clusterHeight = Math.max(220, innerMaxHeight + 80);
      const hasError = nodes.some((n) => n.status === 'Error' || n.status === 'CrashLoop' || n.status === 'Failed');
      const hasWarning = nodes.some((n) => n.status === 'Warning' || n.status === 'Pending');

      groups.push({
        name: nsName,
        x: colX,
        y: rowY,
        width: clusterWidth,
        height: clusterHeight,
        count: nodes.length,
        status: hasError ? 'Error' : hasWarning ? 'Warning' : 'Healthy',
      });

      maxRowHeight = Math.max(maxRowHeight, clusterHeight);
      colIndex += 1;
      if (colIndex >= COLS) {
        colIndex = 0;
        colX = 60;
        rowY += maxRowHeight + 52;
        maxRowHeight = 0;
      } else {
        colX += clusterWidth + 52;
      }
    }
  } else if (layoutMode === 'compact-tree') {
    const visited = new Set<string>();
    const pipelines: LayoutNode[][] = [];
    const roots = processedNodes.filter(
      (n) => n.kind === 'Ingress' || n.kind === 'Gateway' || (n.kind === 'Service' && n.tier <= 1)
    );

    for (const root of roots) {
      if (visited.has(root.id)) continue;
      const pipeline: LayoutNode[] = [];
      const queue: LayoutNode[] = [root];
      visited.add(root.id);

      while (queue.length > 0) {
        const cur = queue.shift()!;
        pipeline.push(cur);
        for (const edge of processedEdges) {
          if (edge.sourceNode.id === cur.id && !visited.has(edge.targetNode.id)) {
            visited.add(edge.targetNode.id);
            queue.push(edge.targetNode);
          }
        }
      }
      pipelines.push(pipeline);
    }

    const orphanNodes = processedNodes.filter((n) => !visited.has(n.id));
    let currentY = 64;

    for (const pipeline of pipelines) {
      pipeline.sort((a, b) => a.tier - b.tier);
      const pipelineTiers: LayoutNode[][] = [[], [], [], [], []];
      for (const n of pipeline) {
        pipelineTiers[Math.min(Math.max(n.tier, 0), 4)].push(n);
      }

      let pMaxHeight = NODE_HEIGHT;
      let pCurrentX = 60;

      for (const tierNodes of pipelineTiers) {
        if (tierNodes.length === 0) continue;
        pMaxHeight = Math.max(pMaxHeight, tierNodes.length * (NODE_HEIGHT + 16));
        tierNodes.forEach((node, idx) => {
          node.x = pCurrentX;
          node.y = currentY + idx * (NODE_HEIGHT + 16);
        });
        pCurrentX += NODE_WIDTH + 76;
      }

      currentY += pMaxHeight + 48;
    }

    if (orphanNodes.length > 0) {
      const startY = currentY + 16;
      orphanNodes.forEach((node, idx) => {
        const c = idx % 5;
        const r = Math.floor(idx / 5);
        node.x = 60 + c * (NODE_WIDTH + 28);
        node.y = startY + r * (NODE_HEIGHT + 18);
      });
    }
  } else {
    // Tiered architectural flow with column header guides
    const tiers: LayoutNode[][] = [[], [], [], [], []];
    for (const n of processedNodes) {
      tiers[Math.min(Math.max(n.tier, 0), 4)].push(n);
    }

    // Sort issues first within each tier for faster operator triage
    for (const tierNodes of tiers) {
      tierNodes.sort((a, b) => {
        const aScore = isIssueStatus(a.status) ? 0 : 1;
        const bScore = isIssueStatus(b.status) ? 0 : 1;
        if (aScore !== bScore) return aScore - bScore;
        return a.name.localeCompare(b.name);
      });
    }

    const MAX_PER_COL = 6;
    const TOP_HEADER_OFFSET = 88;
    let currentTierX = 60;
    let maxTierVisualHeight = 0;

    for (const tierNodes of tiers) {
      const rows = Math.min(tierNodes.length, MAX_PER_COL);
      maxTierVisualHeight = Math.max(maxTierVisualHeight, rows * NODE_SPACING_Y);
    }

    tiers.forEach((tierNodes, tierIdx) => {
      if (tierNodes.length === 0) return;

      const cols = Math.max(1, Math.ceil(tierNodes.length / MAX_PER_COL));
      const rows = Math.min(tierNodes.length, MAX_PER_COL);
      const thisTierHeight = rows * NODE_SPACING_Y;
      const startY = Math.max(TOP_HEADER_OFFSET, (maxTierVisualHeight - thisTierHeight) / 2 + TOP_HEADER_OFFSET);
      const columnSpanWidth = cols * NODE_WIDTH + (cols - 1) * 26;

      tierGuides.push({
        tier: tierIdx,
        label: TIER_LABELS[tierIdx] || `Tier ${tierIdx}`,
        x: currentTierX,
        width: columnSpanWidth,
        count: tierNodes.length,
      });

      tierNodes.forEach((node, nodeIdx) => {
        const colIdx = Math.floor(nodeIdx / MAX_PER_COL);
        const rowIdx = nodeIdx % MAX_PER_COL;
        node.x = currentTierX + colIdx * (NODE_WIDTH + 26);
        node.y = startY + rowIdx * NODE_SPACING_Y;
      });

      currentTierX += columnSpanWidth + 72;
    });
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const n of processedNodes) {
    minX = Math.min(minX, n.x);
    maxX = Math.max(maxX, n.x + n.width);
    minY = Math.min(minY, n.y);
    maxY = Math.max(maxY, n.y + n.height);
  }
  for (const g of groups) {
    minX = Math.min(minX, g.x);
    maxX = Math.max(maxX, g.x + g.width);
    minY = Math.min(minY, g.y);
    maxY = Math.max(maxY, g.y + g.height);
  }

  if (minX === Infinity) {
    minX = 0;
    maxX = 1100;
    minY = 0;
    maxY = 640;
  }

  return {
    layoutNodes: processedNodes,
    layoutEdges: processedEdges,
    namespaceGroups: groups,
    tierGuides,
    bounds: {
      minX: Math.min(minX, 40),
      maxX: maxX + 100,
      minY: Math.min(minY, 24),
      maxY: maxY + 100,
    },
  };
}

/**
 * Full directional BFS upstream + downstream trace from seed node IDs.
 * Allows operators to see the entire live request path & blast radius on click or hover.
 */
export function traceConnectedNodeIds(
  seeds: Set<string>,
  edges: LayoutEdge[]
): Set<string> {
  if (seeds.size === 0) return new Set();

  const upstreamAdj = new Map<string, string[]>();
  const downstreamAdj = new Map<string, string[]>();

  for (const e of edges) {
    const s = e.sourceNode.id;
    const t = e.targetNode.id;
    const dList = downstreamAdj.get(s) || [];
    dList.push(t);
    downstreamAdj.set(s, dList);

    const uList = upstreamAdj.get(t) || [];
    uList.push(s);
    upstreamAdj.set(t, uList);
  }

  const visited = new Set<string>(seeds);

  // Walk downstream from seeds
  const downQueue = Array.from(seeds);
  const downSeen = new Set<string>(seeds);
  while (downQueue.length > 0) {
    const cur = downQueue.shift()!;
    for (const next of downstreamAdj.get(cur) || []) {
      visited.add(next);
      if (!downSeen.has(next)) {
        downSeen.add(next);
        downQueue.push(next);
      }
    }
  }

  // Walk upstream from seeds
  const upQueue = Array.from(seeds);
  const upSeen = new Set<string>(seeds);
  while (upQueue.length > 0) {
    const cur = upQueue.shift()!;
    for (const prev of upstreamAdj.get(cur) || []) {
      visited.add(prev);
      if (!upSeen.has(prev)) {
        upSeen.add(prev);
        upQueue.push(prev);
      }
    }
  }

  return visited;
}
