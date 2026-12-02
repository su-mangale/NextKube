'use client';

import React, { useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Chip,
  IconButton,
  Paper,
  Tooltip,
  Typography,
  alpha,
  useTheme,
} from '@mui/material';
import FitScreenIcon from '@mui/icons-material/FitScreen';
import ZoomInIcon from '@mui/icons-material/ZoomIn';
import ZoomOutIcon from '@mui/icons-material/ZoomOut';
import { MONO_FONT_FAMILY } from '../theme/theme';
import type { FluxInspectTarget, FluxResourceKind } from './FluxInspectorDrawer';
import type { FluxClusterState, K8sPod } from '../types/dashboard.types';

export interface FluxDependencyGraphProps {
  fluxState?: FluxClusterState;
  selectedNamespace: string;
  hideSystemNamespaces: boolean;
  pods?: K8sPod[];
  selectedNodeId?: string | null;
  onSelectNode: (target: FluxInspectTarget) => void;
}

interface DagNode {
  id: string;
  lane: 0 | 1 | 2 | 3;
  kindLabel: string;
  fluxKind?: FluxResourceKind;
  name: string;
  namespace: string;
  subtitle: string;
  status: 'healthy' | 'warning' | 'error';
  x: number;
  y: number;
  raw?: any;
}

interface DagEdge {
  id: string;
  from: string;
  to: string;
  kind: 'flow' | 'dependsOn';
}

const NODE_W = 228;
const NODE_H = 68;
const LANE_X = [28, 308, 598, 892] as const;
const LANE_TITLES = [
  'Image Automation',
  'Sources of Truth',
  'Reconcilers (KS / HR)',
  'Managed Workloads',
];

function isSystemNamespace(ns: string): boolean {
  const n = (ns || '').toLowerCase();
  return n === 'kommander' || n === 'kommander-flux';
}

export function FluxDependencyGraph({
  fluxState,
  selectedNamespace,
  hideSystemNamespaces,
  pods = [],
  selectedNodeId,
  onSelectNode,
}: FluxDependencyGraphProps) {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';

  const [zoom, setZoom] = useState<number>(0.92);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 16, y: 16 });
  const [dragging, setDragging] = useState<boolean>(false);
  const [dragOrigin, setDragOrigin] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [activeId, setActiveId] = useState<string | null>(selectedNodeId || null);

  const { nodes, edges, truncatedCount, canvasW, canvasH } = useMemo(() => {
    if (!fluxState) {
      return { nodes: [] as DagNode[], edges: [] as DagEdge[], truncatedCount: 0, canvasW: 1160, canvasH: 480 };
    }

    const nsAllowed = (ns: string) => {
      if (selectedNamespace !== 'all' && ns !== selectedNamespace) return false;
      if (hideSystemNamespaces && isSystemNamespace(ns)) return false;
      return true;
    };

    const rawFluxNodes: Array<Omit<DagNode, 'x' | 'y'> & { priority: number }> = [];

    (fluxState.imageRepositories || [])
      .filter((ir) => nsAllowed(ir.namespace))
      .forEach((ir) => {
        const err = ir.scanStatus === 'Failed' || ir.ready === false;
        rawFluxNodes.push({
          id: `ImageRepository:${ir.id}`,
          lane: 0,
          kindLabel: 'ImageRepository',
          fluxKind: 'ImageRepository',
          name: ir.name,
          namespace: ir.namespace,
          subtitle: `${ir.scannedTagsCount} tags · ${ir.interval}`,
          status: err ? 'error' : ir.reconciling ? 'warning' : 'healthy',
          raw: ir,
          priority: err ? 0 : 1,
        });
      });

    (fluxState.imagePolicies || [])
      .filter((ip) => nsAllowed(ip.namespace))
      .forEach((ip) => {
        const err = ip.ready === false;
        rawFluxNodes.push({
          id: `ImagePolicy:${ip.id}`,
          lane: 0,
          kindLabel: 'ImagePolicy',
          fluxKind: 'ImagePolicy',
          name: ip.name,
          namespace: ip.namespace,
          subtitle: ip.selectedTag || ip.range,
          status: err ? 'error' : 'healthy',
          raw: ip,
          priority: err ? 0 : 1,
        });
      });

    (fluxState.imageUpdateAutomations || [])
      .filter((ia) => nsAllowed(ia.namespace))
      .forEach((ia) => {
        const err = ia.ready === false;
        rawFluxNodes.push({
          id: `ImageUpdateAutomation:${ia.id}`,
          lane: 0,
          kindLabel: 'ImageUpdateAuto',
          fluxKind: 'ImageUpdateAutomation',
          name: ia.name,
          namespace: ia.namespace,
          subtitle: `${ia.checkoutBranch} · ${ia.lastPushedCommit || 'pending'}`,
          status: ia.suspended ? 'warning' : err ? 'error' : 'healthy',
          raw: ia,
          priority: err || ia.suspended ? 0 : 1,
        });
      });

    (fluxState.gitRepositories || [])
      .filter((g) => nsAllowed(g.namespace))
      .forEach((g) => {
        const err = !g.ready && !g.suspended;
        rawFluxNodes.push({
          id: `GitRepository:${g.id}`,
          lane: 1,
          kindLabel: 'GitRepository',
          fluxKind: 'GitRepository',
          name: g.name,
          namespace: g.namespace,
          subtitle: g.branch || g.tag || 'HEAD',
          status: g.suspended ? 'warning' : err ? 'error' : 'healthy',
          raw: g,
          priority: err || g.suspended ? 0 : isSystemNamespace(g.namespace) ? 4 : 2,
        });
      });

    (fluxState.ociRepositories || [])
      .filter((o) => nsAllowed(o.namespace))
      .forEach((o) => {
        const err = !o.ready && !o.suspended;
        rawFluxNodes.push({
          id: `OCIRepository:${o.id}`,
          lane: 1,
          kindLabel: 'OCIRepository',
          fluxKind: 'OCIRepository',
          name: o.name,
          namespace: o.namespace,
          subtitle: o.tag || 'latest',
          status: o.suspended ? 'warning' : err ? 'error' : 'healthy',
          raw: o,
          priority: err || o.suspended ? 0 : isSystemNamespace(o.namespace) ? 5 : 2,
        });
      });

    (fluxState.buckets || [])
      .filter((b) => nsAllowed(b.namespace))
      .forEach((b) => {
        const err = !b.ready && !b.suspended;
        rawFluxNodes.push({
          id: `Bucket:${b.id}`,
          lane: 1,
          kindLabel: 'Bucket',
          fluxKind: 'Bucket',
          name: b.name,
          namespace: b.namespace,
          subtitle: b.bucketName,
          status: b.suspended ? 'warning' : err ? 'error' : 'healthy',
          raw: b,
          priority: err || b.suspended ? 0 : 3,
        });
      });

    (fluxState.helmRepositories || [])
      .filter((hr) => nsAllowed(hr.namespace))
      .forEach((hr) => {
        const err = !hr.ready && !hr.suspended;
        rawFluxNodes.push({
          id: `HelmRepository:${hr.id}`,
          lane: 1,
          kindLabel: 'HelmRepository',
          fluxKind: 'HelmRepository',
          name: hr.name,
          namespace: hr.namespace,
          subtitle: hr.type,
          status: hr.suspended ? 'warning' : err ? 'error' : 'healthy',
          raw: hr,
          priority: err || hr.suspended ? 0 : isSystemNamespace(hr.namespace) ? 5 : 2,
        });
      });

    (fluxState.kustomizations || [])
      .filter((k) => nsAllowed(k.namespace))
      .forEach((k) => {
        const err = !k.ready && !k.suspended;
        rawFluxNodes.push({
          id: `Kustomization:${k.id}`,
          lane: 2,
          kindLabel: 'Kustomization',
          fluxKind: 'Kustomization',
          name: k.name,
          namespace: k.namespace,
          subtitle: `${k.path || './'} · ${k.inventoryCount ?? 0} obj`,
          status: k.suspended || k.reconciling ? 'warning' : err ? 'error' : 'healthy',
          raw: k,
          priority: err || k.suspended ? 0 : isSystemNamespace(k.namespace) ? 4 : 1,
        });
      });

    (fluxState.helmReleases || [])
      .filter((hr) => nsAllowed(hr.namespace))
      .forEach((hr) => {
        const err = !hr.ready && !hr.suspended;
        rawFluxNodes.push({
          id: `HelmRelease:${hr.id}`,
          lane: 2,
          kindLabel: 'HelmRelease',
          fluxKind: 'HelmRelease',
          name: hr.name,
          namespace: hr.namespace,
          subtitle: `${hr.chart} (${hr.version})`,
          status: hr.suspended || hr.reconciling ? 'warning' : err ? 'error' : 'healthy',
          raw: hr,
          priority: err || hr.suspended ? 0 : isSystemNamespace(hr.namespace) ? 4 : 2,
        });
      });

    const MAX_FLUX_NODES = 45;
    let truncated = 0;
    let selectedFluxNodes = rawFluxNodes;
    if (selectedNamespace === 'all' && rawFluxNodes.length > MAX_FLUX_NODES) {
      const sorted = [...rawFluxNodes].sort((a, b) => a.priority - b.priority);
      truncated = sorted.length - MAX_FLUX_NODES;
      selectedFluxNodes = sorted.slice(0, MAX_FLUX_NODES);
    }

    const nodeById = new Map<string, Omit<DagNode, 'x' | 'y'>>();
    selectedFluxNodes.forEach((n) => nodeById.set(n.id, n));

    const builtEdges: DagEdge[] = [];
    const addEdge = (from: string, to: string, kind: DagEdge['kind'] = 'flow') => {
      if (nodeById.has(from) && nodeById.has(to)) {
        builtEdges.push({ id: `${from}->${to}:${kind}`, from, to, kind });
      }
    };

    // Image automation links
    selectedFluxNodes.forEach((n) => {
      if (n.fluxKind === 'ImagePolicy') {
        const targetRepo = selectedFluxNodes.find(
          (r) =>
            r.fluxKind === 'ImageRepository' &&
            r.name === n.raw?.imageRepoRef &&
            r.namespace === n.namespace
        );
        if (targetRepo) addEdge(targetRepo.id, n.id);
      }
      if (n.fluxKind === 'ImageUpdateAutomation') {
        const linkedPolicy = selectedFluxNodes.find(
          (p) => p.fluxKind === 'ImagePolicy' && p.namespace === n.namespace
        );
        if (linkedPolicy) addEdge(linkedPolicy.id, n.id);

        const targetGit = selectedFluxNodes.find(
          (g) =>
            g.fluxKind === 'GitRepository' &&
            g.name === n.raw?.gitRepoRef &&
            g.namespace === n.namespace
        );
        if (targetGit) addEdge(n.id, targetGit.id);
      }
      if (n.fluxKind === 'Kustomization') {
        const src = selectedFluxNodes.find(
          (s) =>
            s.fluxKind === n.raw?.sourceKind &&
            s.name === n.raw?.sourceName
        );
        if (src) addEdge(src.id, n.id);

        if (Array.isArray(n.raw?.dependsOn)) {
          n.raw.dependsOn.forEach((dep: string) => {
            const depName = dep.includes('/') ? dep.split('/')[1] : dep;
            const depNs = dep.includes('/') ? dep.split('/')[0] : n.namespace;
            const depNode = selectedFluxNodes.find(
              (d) => d.fluxKind === 'Kustomization' && d.name === depName && d.namespace === depNs
            );
            if (depNode) addEdge(depNode.id, n.id, 'dependsOn');
          });
        }
      }
      if (n.fluxKind === 'HelmRelease') {
        const src = selectedFluxNodes.find(
          (s) =>
            s.fluxKind === n.raw?.chartSourceKind &&
            s.name === n.raw?.chartSourceName
        );
        if (src) addEdge(src.id, n.id);
      }
    });

    // Lane 4: Key Managed Workloads (Deployments / StatefulSets / DaemonSets / Services) up to 16
    const workloadNodes: Array<Omit<DagNode, 'x' | 'y'>> = [];
    for (const ksNode of selectedFluxNodes) {
      if (ksNode.fluxKind !== 'Kustomization') continue;
      const entries = Array.isArray(ksNode.raw?.inventory) ? ksNode.raw.inventory : [];
      for (const entry of entries) {
        if (!['Deployment', 'StatefulSet', 'DaemonSet', 'Service'].includes(entry.kind)) continue;
        if (workloadNodes.length >= 16) break;
        const wId = `Workload:${entry.namespace}/${entry.kind}/${entry.name}`;
        if (nodeById.has(wId)) {
          addEdge(ksNode.id, wId);
          continue;
        }
        const nsPods = pods.filter(
          (p) => p.namespace === (entry.namespace || ksNode.namespace) && p.name.startsWith(entry.name)
        );
        const healthyCount = nsPods.filter((p) => p.status === 'Running').length;
        const wStatus: DagNode['status'] =
          nsPods.length === 0
            ? 'healthy'
            : healthyCount === nsPods.length
              ? 'healthy'
              : 'warning';
        const wNode: Omit<DagNode, 'x' | 'y'> = {
          id: wId,
          lane: 3,
          kindLabel: entry.kind,
          name: entry.name,
          namespace: entry.namespace || ksNode.namespace,
          subtitle: nsPods.length > 0 ? `${healthyCount}/${nsPods.length} pods Running` : `ns: ${entry.namespace || ksNode.namespace}`,
          status: wStatus,
          raw: { ...entry, parentKs: ksNode.raw },
        };
        workloadNodes.push(wNode);
        nodeById.set(wId, wNode);
        addEdge(ksNode.id, wId);
      }
    }

    const allUntyped = [...selectedFluxNodes, ...workloadNodes];
    const laneBuckets: Record<0 | 1 | 2 | 3, Array<Omit<DagNode, 'x' | 'y'>>> = {
      0: [],
      1: [],
      2: [],
      3: [],
    };
    allUntyped.forEach((n) => laneBuckets[n.lane].push(n));

    const positionedNodes: DagNode[] = [];
    let maxRows = 1;
    ([0, 1, 2, 3] as const).forEach((lane) => {
      const list = laneBuckets[lane];
      maxRows = Math.max(maxRows, list.length);
      list.forEach((item, idx) => {
        positionedNodes.push({
          ...item,
          x: LANE_X[lane],
          y: 52 + idx * (NODE_H + 18),
        });
      });
    });

    return {
      nodes: positionedNodes,
      edges: builtEdges,
      truncatedCount: truncated,
      canvasW: 1150,
      canvasH: Math.max(380, 76 + maxRows * (NODE_H + 18)),
    };
  }, [fluxState, selectedNamespace, hideSystemNamespaces, pods]);

  const connectedSet = useMemo(() => {
    const focus = selectedNodeId || activeId;
    if (!focus) return null;
    const set = new Set<string>([focus]);
    // BFS forward + backward so full upstream/downstream chain lights up
    let changed = true;
    while (changed) {
      changed = false;
      for (const e of edges) {
        if (set.has(e.from) && !set.has(e.to)) {
          set.add(e.to);
          changed = true;
        }
        if (set.has(e.to) && !set.has(e.from)) {
          set.add(e.from);
          changed = true;
        }
      }
    }
    return set;
  }, [edges, selectedNodeId, activeId]);

  const nodePos = useMemo(() => {
    const map = new Map<string, DagNode>();
    nodes.forEach((n) => map.set(n.id, n));
    return map;
  }, [nodes]);

  const statusColor = (status: DagNode['status']) =>
    status === 'error' ? '#ef4444' : status === 'warning' ? '#f59e0b' : '#10b981';

  return (
    <Paper
      variant="outlined"
      sx={{
        position: 'relative',
        width: '100%',
        height: 490,
        borderRadius: 2,
        overflow: 'hidden',
        bgcolor: isDark ? '#070a11' : '#f8fafc',
        userSelect: dragging ? 'none' : 'auto',
      }}
      onMouseDown={(e) => {
        if ((e.target as HTMLElement).closest('[data-dag-node="true"]')) return;
        setDragging(true);
        setDragOrigin({ x: e.clientX - pan.x, y: e.clientY - pan.y });
      }}
      onMouseMove={(e) => {
        if (!dragging) return;
        setPan({ x: e.clientX - dragOrigin.x, y: e.clientY - dragOrigin.y });
      }}
      onMouseUp={() => setDragging(false)}
      onMouseLeave={() => setDragging(false)}
    >
      {/* Top Floating Controls */}
      <Box
        sx={{
          position: 'absolute',
          top: 10,
          left: 12,
          right: 12,
          zIndex: 5,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          pointerEvents: 'none',
          gap: 1,
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, pointerEvents: 'auto' }}>
          <Chip
            size="small"
            label={`${nodes.length} nodes · ${edges.length} links`}
            sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.7rem', fontWeight: 700, bgcolor: isDark ? 'rgba(15,23,42,0.9)' : '#ffffff' }}
          />
          {truncatedCount > 0 && (
            <Alert severity="info" sx={{ py: 0, px: 1.25, borderRadius: 1.5, fontSize: '0.72rem' }}>
              Showing prioritized nodes ({truncatedCount} hidden — pick a namespace to expand all)
            </Alert>
          )}
        </Box>

        <Paper
          variant="outlined"
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: 0.25,
            p: 0.35,
            borderRadius: 1.5,
            pointerEvents: 'auto',
            bgcolor: isDark ? 'rgba(15,23,42,0.92)' : '#ffffff',
          }}
        >
          <Tooltip title="Zoom in">
            <IconButton
              size="small"
              aria-label="Zoom in Flux dependency graph"
              onClick={() => setZoom((z) => Math.min(1.6, Number((z + 0.12).toFixed(2))))}
            >
              <ZoomInIcon sx={{ fontSize: 16 }} />
            </IconButton>
          </Tooltip>
          <Tooltip title="Zoom out">
            <IconButton
              size="small"
              aria-label="Zoom out Flux dependency graph"
              onClick={() => setZoom((z) => Math.max(0.45, Number((z - 0.12).toFixed(2))))}
            >
              <ZoomOutIcon sx={{ fontSize: 16 }} />
            </IconButton>
          </Tooltip>
          <Tooltip title="Reset view">
            <IconButton
              size="small"
              aria-label="Reset Flux dependency graph view"
              onClick={() => {
                setZoom(0.92);
                setPan({ x: 16, y: 16 });
                setActiveId(null);
              }}
            >
              <FitScreenIcon sx={{ fontSize: 16 }} />
            </IconButton>
          </Tooltip>
        </Paper>
      </Box>

      {/* Pan + Zoom Surface */}
      <Box
        sx={{
          width: canvasW,
          height: canvasH,
          position: 'relative',
          transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
          transformOrigin: '0 0',
          pt: 1,
        }}
      >
        {/* Lane Column Headers */}
        {LANE_TITLES.map((title, idx) => (
          <Typography
            key={title}
            variant="caption"
            color="text.secondary"
            sx={{
              position: 'absolute',
              left: LANE_X[idx as 0 | 1 | 2 | 3],
              top: 24,
              width: NODE_W,
              fontFamily: MONO_FONT_FAMILY,
              fontSize: '0.72rem',
              fontWeight: 700,
              borderBottom: '1px solid',
              borderColor: 'divider',
              pb: 0.5,
            }}
          >
            {title}
          </Typography>
        ))}

        {/* Bezier SVG Edges */}
        <Box
          component="svg"
          width={canvasW}
          height={canvasH}
          sx={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
        >
          {edges.map((e) => {
            const fromNode = nodePos.get(e.from);
            const toNode = nodePos.get(e.to);
            if (!fromNode || !toNode) return null;

            const isSameLane = fromNode.lane === toNode.lane;
            const x1 = isSameLane ? fromNode.x + NODE_W / 2 : fromNode.x + NODE_W;
            const y1 = isSameLane ? fromNode.y + NODE_H : fromNode.y + NODE_H / 2;
            const x2 = isSameLane ? toNode.x + NODE_W / 2 : toNode.x;
            const y2 = isSameLane ? toNode.y : toNode.y + NODE_H / 2;

            const dx = Math.max(40, Math.abs(x2 - x1) * 0.45);
            const d = isSameLane
              ? `M ${x1} ${y1} C ${x1 + 36} ${y1 + 20}, ${x2 + 36} ${y2 - 20}, ${x2} ${y2}`
              : `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;

            const highlighted = !connectedSet || (connectedSet.has(e.from) && connectedSet.has(e.to));
            const edgeStroke =
              fromNode.status === 'error'
                ? '#ef4444'
                : e.kind === 'dependsOn'
                  ? '#a855f7'
                  : isDark
                    ? '#38bdf8'
                    : '#0284c7';

            return (
              <path
                key={e.id}
                d={d}
                fill="none"
                stroke={edgeStroke}
                strokeWidth={highlighted ? 2 : 1.2}
                strokeDasharray={e.kind === 'dependsOn' ? '5 4' : undefined}
                opacity={highlighted ? 0.85 : 0.16}
              />
            );
          })}
        </Box>

        {/* Interactive Nodes */}
        {nodes.map((node) => {
          const focusId = selectedNodeId || activeId;
          const isSelected = focusId === node.id;
          const isDimmed = Boolean(connectedSet && !connectedSet.has(node.id));
          const accent = statusColor(node.status);

          return (
            <Paper
              key={node.id}
              data-dag-node="true"
              variant="outlined"
              onClick={() => {
                setActiveId(node.id);
                if (node.fluxKind && node.raw) {
                  onSelectNode({ kind: node.fluxKind, item: node.raw });
                } else if (node.raw?.parentKs) {
                  onSelectNode({ kind: 'Kustomization', item: node.raw.parentKs });
                }
              }}
              sx={{
                position: 'absolute',
                left: node.x,
                top: node.y,
                width: NODE_W,
                height: NODE_H,
                px: 1.35,
                py: 1,
                borderRadius: 1.5,
                cursor: 'pointer',
                opacity: isDimmed ? 0.3 : 1,
                borderColor: isSelected ? 'primary.main' : alpha(accent, 0.55),
                borderLeft: `3.5px solid ${accent}`,
                bgcolor: isSelected
                  ? isDark
                    ? '#172033'
                    : '#eff6ff'
                  : isDark
                    ? '#0f1420'
                    : '#ffffff',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                '&:hover': {
                  borderColor: 'primary.main',
                },
              }}
            >
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 0.5 }}>
                <Typography
                  variant="caption"
                  sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.7rem', color: 'text.secondary', fontWeight: 700 }}
                >
                  {node.kindLabel}
                </Typography>
                <Typography
                  variant="caption"
                  sx={{
                    fontFamily: MONO_FONT_FAMILY,
                    fontSize: '0.7rem',
                    color: 'text.secondary',
                    maxWidth: 96,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {node.namespace}
                </Typography>
              </Box>

              <Tooltip title={`${node.name} (${node.namespace})`}>
                <Typography
                  variant="body2"
                  sx={{
                    fontFamily: MONO_FONT_FAMILY,
                    fontWeight: 700,
                    fontSize: '0.76rem',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {node.name}
                </Typography>
              </Tooltip>

              <Typography
                variant="caption"
                color="text.secondary"
                sx={{
                  fontFamily: MONO_FONT_FAMILY,
                  fontSize: '0.7rem',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {node.subtitle}
              </Typography>
            </Paper>
          );
        })}
      </Box>
    </Paper>
  );
}
