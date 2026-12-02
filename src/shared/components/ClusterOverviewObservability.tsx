'use client';

import React, { useMemo } from 'react';
import {
  Box,
  Typography,
  Card,
  LinearProgress,
  Button,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tooltip,
  useTheme,
} from '@mui/material';
import DnsIcon from '@mui/icons-material/Dns';
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import LayersOutlinedIcon from '@mui/icons-material/LayersOutlined';
import StorageRoundedIcon from '@mui/icons-material/StorageRounded';
import DnsRoundedIcon from '@mui/icons-material/DnsRounded';
import LanRoundedIcon from '@mui/icons-material/LanRounded';
import LanguageRoundedIcon from '@mui/icons-material/LanguageRounded';
import SdCardRoundedIcon from '@mui/icons-material/SdCardRounded';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import AutoAwesomeRoundedIcon from '@mui/icons-material/AutoAwesomeRounded';
import CompareArrowsRoundedIcon from '@mui/icons-material/CompareArrowsRounded';
import StorefrontRoundedIcon from '@mui/icons-material/StorefrontRounded';
import AltRouteRoundedIcon from '@mui/icons-material/AltRouteRounded';
import HubRoundedIcon from '@mui/icons-material/HubRounded';
import {
  K8sPod,
  K8sDeployment,
  K8sDaemonSet,
  K8sStatefulSet,
  K8sNode,
  K8sEvent,
  K8sPVC,
  K8sService,
  K8sIngress,
} from '../types/dashboard.types';
import { ClusterInfo } from '../context/cluster-context';
import { EASE_OUT, MONO_FONT_FAMILY } from '../theme/theme';
import { formatK8sMemory, formatMiddleTruncate } from '../utils/formatters';
import { StatusBadge } from './StatusBadge';

export interface ClusterOverviewObservabilityProps {
  clusterMeta: ClusterInfo | null;
  dashboardInfo?: any;
  healthData?: any;
  pods: K8sPod[];
  deployments: K8sDeployment[];
  daemonSets: K8sDaemonSet[];
  statefulSets: K8sStatefulSet[];
  nodes: K8sNode[];
  events: K8sEvent[];
  namespaces: string[];
  pvcs: K8sPVC[];
  services: K8sService[];
  ingresses: K8sIngress[];
  onNavigateTab: (tabIndex: number) => void;
  onOpenConsole?: () => void;
  onOpenLogs?: (resource: any, kind: string) => void;
  onRefresh?: () => void;
  onApplyYaml?: () => void;
  onAskAiCluster?: () => void;
}

interface RadialGaugeProps {
  percent: number;
  label: string;
  color: string;
  trackColor: string;
}

function RadialGauge({ percent, label, color, trackColor }: RadialGaugeProps) {
  const radius = 26;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, percent));
  const strokeDashoffset = circumference - (clamped / 100) * circumference;

  return (
    <Box sx={{ position: 'relative', width: 66, height: 66, flexShrink: 0 }}>
      <svg width="66" height="66" viewBox="0 0 66 66" aria-hidden="true">
        <circle
          cx="33"
          cy="33"
          r={radius}
          fill="none"
          stroke={trackColor}
          strokeWidth="5.5"
        />
        <circle
          cx="33"
          cy="33"
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth="5.5"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          transform="rotate(-90 33 33)"
          style={{ transition: `stroke-dashoffset 320ms ${EASE_OUT}` }}
        />
      </svg>
      <Box
        sx={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Typography
          sx={{
            fontSize: '0.74rem',
            fontWeight: 600,
            fontFamily: MONO_FONT_FAMILY,
            fontVariantNumeric: 'tabular-nums',
            color: 'text.primary',
          }}
        >
          {label}
        </Typography>
      </Box>
    </Box>
  );
}

export function ClusterOverviewObservability({
  clusterMeta: _clusterMeta,
  dashboardInfo,
  healthData: _healthData,
  pods = [],
  deployments = [],
  daemonSets = [],
  statefulSets = [],
  nodes = [],
  events = [],
  namespaces: _namespaces = [],
  pvcs = [],
  services = [],
  ingresses = [],
  onNavigateTab,
  onOpenConsole: _onOpenConsole,
  onOpenLogs,
  onRefresh: _onRefresh,
  onApplyYaml,
  onAskAiCluster,
}: ClusterOverviewObservabilityProps) {
  const muiTheme = useTheme();
  const isDark = muiTheme.palette.mode === 'dark';

  const {
    runningPods,
    pendingPods,
    failedPods,
    succeededPods,
    healthyDeployments,
    healthyDaemonSets,
    healthyStatefulSets,
    readyNodes,
    pressuredNodesCount,
    boundPvcs,
    warningEvents,
    podsByNode,
  } = useMemo(() => {
    const running: K8sPod[] = [];
    const pending: K8sPod[] = [];
    const failed: K8sPod[] = [];
    const succeeded: K8sPod[] = [];
    const nodePodCounts: Record<string, number> = {};

    for (const p of pods) {
      if (!p) continue;
      if (p.node) {
        nodePodCounts[p.node] = (nodePodCounts[p.node] || 0) + 1;
      }
      if (p.status === 'Running') running.push(p);
      else if (p.status === 'Pending') pending.push(p);
      else if (p.status === 'Succeeded' || p.status === 'Completed') succeeded.push(p);
      else if (
        p.status === 'Failed' ||
        p.status === 'CrashLoopBackOff' ||
        (typeof p.status === 'string' && p.status.includes('Error'))
      ) {
        failed.push(p);
      }
    }

    const pressured = nodes.filter(
      (n) => n && (n.cpuPressure || n.memoryPressure || n.diskPressure || n.pidPressure || n.unschedulable)
    ).length;

    return {
      runningPods: running,
      pendingPods: pending,
      failedPods: failed,
      succeededPods: succeeded,
      healthyDeployments: deployments.filter((d) => d && (d.readyReplicas || 0) >= (d.replicas || 1)),
      healthyDaemonSets: daemonSets.filter((ds) => ds && (ds.numberReady || 0) >= (ds.desiredNumberScheduled || 1)),
      healthyStatefulSets: statefulSets.filter((sts) => sts && (sts.readyReplicas || 0) >= (sts.replicas || 1)),
      readyNodes: nodes.filter((n) => n && n.status === 'Ready'),
      pressuredNodesCount: pressured,
      boundPvcs: pvcs.filter((p) => p && p.status === 'Bound'),
      warningEvents: events.filter((e) => e && e.type === 'Warning'),
      podsByNode: nodePodCounts,
    };
  }, [pods, deployments, daemonSets, statefulSets, nodes, pvcs, events]);

  const metrics = dashboardInfo?.metrics || {};
  const hasRealCpu = metrics.cpuUsagePercent !== undefined && metrics.cpuUsagePercent !== null;
  const hasRealMem = metrics.memoryUsagePercent !== undefined && metrics.memoryUsagePercent !== null;
  const cpuPercent = metrics.cpuUsagePercent ?? 0;
  const memPercent = metrics.memoryUsagePercent ?? 0;

  const totalCpuCores = nodes.reduce((acc, n) => acc + (parseInt(n.cpuCapacity || '0', 10) || 0), 0);
  const totalMemGib = nodes.reduce((sum, n) => sum + (parseFloat(formatK8sMemory(n.memoryCapacity)) || 0), 0);

  const cpuCoresUsed = metrics.cpuCoresUsed ?? '—';
  const cpuCoresTotal = metrics.cpuCoresTotal ?? (totalCpuCores || '—');
  const memGibUsed = metrics.memoryGibUsed ?? '—';
  const memGibTotal = metrics.memoryGibTotal ?? (totalMemGib > 0 ? totalMemGib.toFixed(0) : '—');

  const trackColor = isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(15, 23, 42, 0.08)';
  const podTotalSafe = Math.max(pods.length, 1);
  const runningPct = (runningPods.length / podTotalSafe) * 100;
  const pendingPct = (pendingPods.length / podTotalSafe) * 100;
  const failedPct = (failedPods.length / podTotalSafe) * 100;
  const donePct = (succeededPods.length / podTotalSafe) * 100;

  const nodeTotalSafe = Math.max(nodes.length, 1);
  const nodeReadyPct = (readyNodes.length / nodeTotalSafe) * 100;

  const triageItems = useMemo(() => {
    const items: Array<{
      id: string;
      kind: 'pods' | 'deployments' | 'events';
      severity: 'error' | 'warning';
      name: string;
      subtitle: string;
      resource?: any;
      tabIndex: number;
    }> = [];

    for (const pod of failedPods) {
      items.push({
        id: `pod-${pod.namespace}-${pod.name}`,
        kind: 'pods',
        severity: 'error',
        name: pod.name,
        subtitle: `${pod.namespace} · ${pod.status} (${pod.restarts} restarts)`,
        resource: pod,
        tabIndex: 1,
      });
    }
    for (const pod of pendingPods) {
      items.push({
        id: `pend-${pod.namespace}-${pod.name}`,
        kind: 'pods',
        severity: 'warning',
        name: pod.name,
        subtitle: `${pod.namespace} · Pending scheduling`,
        resource: pod,
        tabIndex: 1,
      });
    }
    for (const dep of deployments) {
      if ((dep.readyReplicas || 0) < (dep.replicas || 0)) {
        items.push({
          id: `dep-${dep.namespace}-${dep.name}`,
          kind: 'deployments',
          severity: dep.readyReplicas === 0 ? 'error' : 'warning',
          name: dep.name,
          subtitle: `${dep.namespace} · ${dep.readyReplicas}/${dep.replicas} ready`,
          resource: dep,
          tabIndex: 2,
        });
      }
    }
    for (const ev of warningEvents.slice(0, 4)) {
      items.push({
        id: `ev-${ev.id || ev.object}-${ev.reason}`,
        kind: 'events',
        severity: 'warning',
        name: ev.object || ev.reason || 'Warning',
        subtitle: `${ev.reason}: ${(ev.message || '').slice(0, 64)}`,
        tabIndex: 20,
      });
    }

    return items.slice(0, 6);
  }, [failedPods, pendingPods, deployments, warningEvents]);

  const matrixItems = [
    {
      label: 'Deployments',
      count: deployments.length,
      summary: `${healthyDeployments.length}/${deployments.length} ready`,
      healthy: healthyDeployments.length === deployments.length,
      tabIndex: 2,
      icon: <LayersOutlinedIcon aria-hidden="true" sx={{ fontSize: 17 }} />,
    },
    {
      label: 'DaemonSets',
      count: daemonSets.length,
      summary: `${healthyDaemonSets.length}/${daemonSets.length} ready`,
      healthy: healthyDaemonSets.length === daemonSets.length,
      tabIndex: 3,
      icon: <DnsRoundedIcon aria-hidden="true" sx={{ fontSize: 17 }} />,
    },
    {
      label: 'StatefulSets',
      count: statefulSets.length,
      summary: `${healthyStatefulSets.length}/${statefulSets.length} ready`,
      healthy: healthyStatefulSets.length === statefulSets.length,
      tabIndex: 4,
      icon: <StorageRoundedIcon aria-hidden="true" sx={{ fontSize: 17 }} />,
    },
    {
      label: 'Services',
      count: services.length,
      summary: `${services.filter((s) => s.type === 'LoadBalancer').length} LB / ${services.filter((s) => s.type === 'ClusterIP').length} ClusterIP`,
      healthy: true,
      tabIndex: 8,
      icon: <LanRoundedIcon aria-hidden="true" sx={{ fontSize: 17 }} />,
    },
    {
      label: 'Ingresses',
      count: ingresses.length,
      summary: `${ingresses.length} active routes`,
      healthy: true,
      tabIndex: 9,
      icon: <LanguageRoundedIcon aria-hidden="true" sx={{ fontSize: 17 }} />,
    },
    {
      label: 'Persistent Claims',
      count: pvcs.length,
      summary: `${boundPvcs.length}/${pvcs.length} bound`,
      healthy: boundPvcs.length === pvcs.length,
      tabIndex: 13,
      icon: <SdCardRoundedIcon aria-hidden="true" sx={{ fontSize: 17 }} />,
    },
  ];

  return (
    <Box sx={{ p: { xs: 0.5, sm: 0.5 }, display: 'flex', flexDirection: 'column', gap: 2.25 }}>
      {/* 0. SRE Quick Actions Bar */}
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 1,
          px: 1.75,
          py: 1,
          borderRadius: 2.25,
          border: '1px solid',
          borderColor: 'divider',
          bgcolor: isDark ? 'rgba(255, 255, 255, 0.018)' : 'rgba(255, 255, 255, 0.78)',
          backdropFilter: 'blur(8px)',
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
          <Typography
            variant="caption"
            color="text.secondary"
            sx={{ fontWeight: 600, letterSpacing: '0.02em', mr: 0.5 }}
          >
            Quick Actions
          </Typography>
          {onApplyYaml && (
            <Button
              size="small"
              variant="contained"
              color="primary"
              startIcon={<AddRoundedIcon aria-hidden="true" sx={{ fontSize: 16 }} />}
              onClick={onApplyYaml}
              sx={{ height: 28, px: 1.35, fontSize: '0.75rem', borderRadius: 1.5 }}
            >
              Apply YAML
            </Button>
          )}
          {onAskAiCluster && (
            <Button
              size="small"
              variant="outlined"
              color="secondary"
              startIcon={<AutoAwesomeRoundedIcon aria-hidden="true" sx={{ fontSize: 15 }} />}
              onClick={onAskAiCluster}
              sx={{ height: 28, px: 1.35, fontSize: '0.75rem', borderRadius: 1.5 }}
            >
              Ask NextKube AI
            </Button>
          )}
          <Button
            size="small"
            variant="outlined"
            color="inherit"
            startIcon={<CompareArrowsRoundedIcon aria-hidden="true" sx={{ fontSize: 15 }} />}
            onClick={() => onNavigateTab(30)}
            sx={{ height: 28, px: 1.25, fontSize: '0.75rem', borderRadius: 1.5, borderColor: 'divider' }}
          >
            GitOps Studio
          </Button>
          <Button
            size="small"
            variant="outlined"
            color="inherit"
            startIcon={<StorefrontRoundedIcon aria-hidden="true" sx={{ fontSize: 15 }} />}
            onClick={() => onNavigateTab(25)}
            sx={{ height: 28, px: 1.25, fontSize: '0.75rem', borderRadius: 1.5, borderColor: 'divider' }}
          >
            Helm Catalog
          </Button>
          <Button
            size="small"
            variant="outlined"
            color="inherit"
            startIcon={<AltRouteRoundedIcon aria-hidden="true" sx={{ fontSize: 15 }} />}
            onClick={() => onNavigateTab(28)}
            sx={{ height: 28, px: 1.25, fontSize: '0.75rem', borderRadius: 1.5, borderColor: 'divider' }}
          >
            Port-Forward
          </Button>
          <Button
            size="small"
            variant="outlined"
            color="inherit"
            startIcon={<HubRoundedIcon aria-hidden="true" sx={{ fontSize: 15 }} />}
            onClick={() => onNavigateTab(26)}
            sx={{ height: 28, px: 1.25, fontSize: '0.75rem', borderRadius: 1.5, borderColor: 'divider' }}
          >
            Topology Map
          </Button>
        </Box>
      </Box>

      {/* 1. 4-Card Visual Telemetry Grid */}
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', xl: 'repeat(4, 1fr)' },
          gap: 2,
        }}
      >
        {/* CPU Allocation with SVG Gauge */}
        <Card variant="outlined" sx={{ p: 2.25, borderRadius: 2.25, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2 }}>
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 500, mb: 0.5 }}>
              CPU allocation
            </Typography>
            <Typography
              sx={{
                fontSize: '1.6rem',
                fontWeight: 600,
                fontFamily: MONO_FONT_FAMILY,
                fontVariantNumeric: 'tabular-nums',
                letterSpacing: '-0.03em',
                color: 'text.primary',
                lineHeight: 1.15,
              }}
            >
              {hasRealCpu ? `${cpuPercent}%` : `${cpuCoresTotal} vCPU`}
            </Typography>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.65, fontFamily: MONO_FONT_FAMILY, fontSize: '0.72rem' }}>
              {hasRealCpu ? `${cpuCoresUsed} / ${cpuCoresTotal} cores reserved` : 'Allocatable cluster capacity'}
            </Typography>
          </Box>
          <RadialGauge
            percent={hasRealCpu ? cpuPercent : 0}
            label={hasRealCpu ? `${cpuPercent}%` : `${cpuCoresTotal}c`}
            color={cpuPercent > 85 ? '#ef4444' : cpuPercent > 70 ? '#f59e0b' : '#3b82f6'}
            trackColor={trackColor}
          />
        </Card>

        {/* Memory Allocation with SVG Gauge */}
        <Card variant="outlined" sx={{ p: 2.25, borderRadius: 2.25, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2 }}>
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 500, mb: 0.5 }}>
              Memory allocation
            </Typography>
            <Typography
              sx={{
                fontSize: '1.6rem',
                fontWeight: 600,
                fontFamily: MONO_FONT_FAMILY,
                fontVariantNumeric: 'tabular-nums',
                letterSpacing: '-0.03em',
                color: 'text.primary',
                lineHeight: 1.15,
              }}
            >
              {hasRealMem ? `${memPercent}%` : `${memGibTotal} GiB`}
            </Typography>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.65, fontFamily: MONO_FONT_FAMILY, fontSize: '0.72rem' }}>
              {hasRealMem ? `${memGibUsed} / ${memGibTotal} GiB in use` : 'Allocatable memory pool'}
            </Typography>
          </Box>
          <RadialGauge
            percent={hasRealMem ? memPercent : 0}
            label={hasRealMem ? `${memPercent}%` : `${memGibTotal}G`}
            color={memPercent > 85 ? '#ef4444' : memPercent > 70 ? '#f59e0b' : '#10b981'}
            trackColor={trackColor}
          />
        </Card>

        {/* Pod Fleet Distribution with Segmented Health Bar */}
        <Card
          variant="outlined"
          onClick={() => onNavigateTab(1)}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onNavigateTab(1);
            }
          }}
          sx={{
            p: 2.25,
            borderRadius: 2.25,
            cursor: 'pointer',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            transition: `border-color 150ms ${EASE_OUT}, background-color 150ms ${EASE_OUT}, transform 150ms ${EASE_OUT}, box-shadow 150ms ${EASE_OUT}`,
            '@media (hover: hover) and (pointer: fine)': {
              '&:hover': {
                borderColor: isDark ? 'rgba(96, 165, 250, 0.36)' : 'rgba(37, 99, 235, 0.3)',
                transform: 'translateY(-1px)',
                boxShadow: isDark ? '0 8px 24px rgba(0, 0, 0, 0.35)' : '0 8px 24px rgba(15, 23, 42, 0.06)',
              },
            },
          }}
        >
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', mb: 0.5 }}>
            <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 500 }}>
              Pod fleet
            </Typography>
            <StatusBadge
              label={failedPods.length > 0 ? `${failedPods.length} failing` : 'Healthy'}
              tone={failedPods.length > 0 ? 'error' : 'success'}
            />
          </Box>
          <Typography
            sx={{
              fontSize: '1.6rem',
              fontWeight: 600,
              fontFamily: MONO_FONT_FAMILY,
              fontVariantNumeric: 'tabular-nums',
              letterSpacing: '-0.03em',
              color: 'text.primary',
              lineHeight: 1.15,
            }}
          >
            {runningPods.length}
            <Box component="span" sx={{ color: 'text.secondary', fontWeight: 400, fontSize: '1.15rem' }}>
              {' / '}
              {pods.length}
            </Box>
          </Typography>

          <Box sx={{ mt: 1.25 }}>
            <Box
              sx={{
                display: 'flex',
                height: 6,
                borderRadius: 99,
                overflow: 'hidden',
                bgcolor: trackColor,
                gap: '1px',
              }}
            >
              {runningPct > 0 && <Box sx={{ width: `${runningPct}%`, bgcolor: '#10b981' }} />}
              {pendingPct > 0 && <Box sx={{ width: `${pendingPct}%`, bgcolor: '#f59e0b' }} />}
              {failedPct > 0 && <Box sx={{ width: `${failedPct}%`, bgcolor: '#ef4444' }} />}
              {donePct > 0 && <Box sx={{ width: `${donePct}%`, bgcolor: '#64748b' }} />}
            </Box>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.65, fontFamily: MONO_FONT_FAMILY, fontSize: '0.7rem' }}>
              {runningPods.length} run / {pendingPods.length} pend / {failedPods.length} err / {succeededPods.length} done
            </Typography>
          </Box>
        </Card>

        {/* Node Fleet Readiness */}
        <Card
          variant="outlined"
          onClick={() => onNavigateTab(15)}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onNavigateTab(15);
            }
          }}
          sx={{
            p: 2.25,
            borderRadius: 2.25,
            cursor: 'pointer',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            transition: `border-color 150ms ${EASE_OUT}, background-color 150ms ${EASE_OUT}, transform 150ms ${EASE_OUT}, box-shadow 150ms ${EASE_OUT}`,
            '@media (hover: hover) and (pointer: fine)': {
              '&:hover': {
                borderColor: isDark ? 'rgba(96, 165, 250, 0.36)' : 'rgba(37, 99, 235, 0.3)',
                transform: 'translateY(-1px)',
                boxShadow: isDark ? '0 8px 24px rgba(0, 0, 0, 0.35)' : '0 8px 24px rgba(15, 23, 42, 0.06)',
              },
            },
          }}
        >
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', mb: 0.5 }}>
            <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 500 }}>
              Node fleet
            </Typography>
            <StatusBadge
              label={pressuredNodesCount > 0 ? `${pressuredNodesCount} alert` : 'No pressure'}
              tone={pressuredNodesCount > 0 ? 'warning' : 'success'}
            />
          </Box>
          <Typography
            sx={{
              fontSize: '1.6rem',
              fontWeight: 600,
              fontFamily: MONO_FONT_FAMILY,
              fontVariantNumeric: 'tabular-nums',
              letterSpacing: '-0.03em',
              color: 'text.primary',
              lineHeight: 1.15,
            }}
          >
            {readyNodes.length}
            <Box component="span" sx={{ color: 'text.secondary', fontWeight: 400, fontSize: '1.15rem' }}>
              {' / '}
              {nodes.length}
            </Box>
          </Typography>

          <Box sx={{ mt: 1.25 }}>
            <Box sx={{ height: 6, borderRadius: 99, overflow: 'hidden', bgcolor: trackColor }}>
              <Box
                sx={{
                  width: `${nodes.length > 0 ? nodeReadyPct : 100}%`,
                  height: '100%',
                  bgcolor: readyNodes.length < nodes.length ? '#f59e0b' : '#10b981',
                }}
              />
            </Box>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.65, fontFamily: MONO_FONT_FAMILY, fontSize: '0.7rem' }}>
              {readyNodes.length} ready / {nodes.length - readyNodes.length} not ready
            </Typography>
          </Box>
        </Card>
      </Box>

      {/* 3. Asymmetric 65% / 35% Bento: Node Capacity Heatmap + Needs Attention Triage */}
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', lg: '1.75fr 1fr' },
          gap: 2,
        }}
      >
        {/* Left: Interactive Node Capacity Heatmap */}
        <Card variant="outlined" sx={{ p: 2.25, borderRadius: 2.25, display: 'flex', flexDirection: 'column', gap: 1.5 }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <DnsIcon aria-hidden="true" sx={{ color: 'text.secondary', fontSize: 18 }} />
              <Typography variant="subtitle1" sx={{ fontWeight: 600, color: 'text.primary' }}>
                Node Capacity Heatmap
              </Typography>
              <StatusBadge label={`${readyNodes.length}/${nodes.length} ready`} tone={readyNodes.length === nodes.length ? 'success' : 'warning'} mono />
            </Box>
            <Button
              size="small"
              variant="outlined"
              endIcon={<ArrowForwardIcon aria-hidden="true" sx={{ fontSize: 14 }} />}
              onClick={() => onNavigateTab(15)}
              sx={{ height: 28, px: 1.2 }}
            >
              Nodes
            </Button>
          </Box>

          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', xl: 'repeat(3, 1fr)' },
              gap: 1.25,
            }}
          >
            {nodes.slice(0, 6).map((node) => {
              const isReady = node.status === 'Ready';
              const scheduled = node.podCount ?? podsByNode[node.name] ?? 0;
              const podCap = parseInt(node.podsCapacity || '110', 10) || 110;
              const podPct = Math.min(Math.round((scheduled / podCap) * 100), 100);
              return (
                <Box
                  key={node.name}
                  onClick={() => onNavigateTab(15)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onNavigateTab(15);
                    }
                  }}
                  sx={{
                    p: 1.5,
                    borderRadius: 1.75,
                    border: '1px solid',
                    borderColor: isReady ? 'divider' : 'error.main',
                    bgcolor: isDark ? '#0d1017' : '#f9fafc',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 0.9,
                    transition: `border-color 140ms ${EASE_OUT}, background-color 140ms ${EASE_OUT}`,
                    '@media (hover: hover) and (pointer: fine)': {
                      '&:hover': {
                        bgcolor: isDark ? '#161b26' : '#f1f4f9',
                        borderColor: isDark ? 'rgba(255,255,255,0.2)' : 'rgba(15,23,42,0.22)',
                      },
                    },
                  }}
                >
                  <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 0.75 }}>
                    <Tooltip title={node.name}>
                      <Typography
                        variant="caption"
                        sx={{
                          fontFamily: MONO_FONT_FAMILY,
                          fontWeight: 650,
                          fontSize: '0.76rem',
                          color: 'text.primary',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {formatMiddleTruncate(node.name, 22)}
                      </Typography>
                    </Tooltip>
                    <Box
                      sx={{
                        width: 7,
                        height: 7,
                        borderRadius: '50%',
                        flexShrink: 0,
                        bgcolor: isReady ? '#10b981' : '#ef4444',
                      }}
                    />
                  </Box>

                  <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.71rem', fontFamily: MONO_FONT_FAMILY }}>
                    {node.roles || 'worker'} · {node.cpuAllocatable || node.cpuCapacity || '—'}c · {formatK8sMemory(node.memoryAllocatable || node.memoryCapacity)}
                  </Typography>

                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <LinearProgress
                      variant="determinate"
                      value={podPct}
                      color={podPct > 85 ? 'error' : podPct > 70 ? 'warning' : 'primary'}
                      sx={{ flexGrow: 1, height: 5, borderRadius: 99, bgcolor: trackColor }}
                    />
                    <Typography variant="caption" sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.71rem', color: 'text.secondary', fontVariantNumeric: 'tabular-nums' }}>
                      {scheduled}/{podCap}
                    </Typography>
                  </Box>
                </Box>
              );
            })}
          </Box>
        </Card>

        {/* Right: Needs Attention Triage Queue */}
        <Card variant="outlined" sx={{ p: 2.25, borderRadius: 2.25, display: 'flex', flexDirection: 'column', gap: 1.5 }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <WarningAmberIcon aria-hidden="true" sx={{ color: triageItems.length > 0 ? 'warning.main' : 'success.main', fontSize: 18 }} />
              <Typography variant="subtitle1" sx={{ fontWeight: 600, color: 'text.primary' }}>
                Needs Attention
              </Typography>
            </Box>
            <StatusBadge
              label={triageItems.length === 0 ? 'Nominal' : `${triageItems.length} queued`}
              tone={triageItems.length === 0 ? 'success' : 'warning'}
              mono
            />
          </Box>

          {triageItems.length === 0 ? (
            <Box
              sx={{
                flex: 1,
                display: 'flex',
                alignItems: 'center',
                gap: 1.25,
                p: 1.75,
                borderRadius: 1.75,
                border: '1px solid',
                borderColor: isDark ? 'rgba(16, 185, 129, 0.24)' : 'rgba(5, 150, 105, 0.2)',
                bgcolor: isDark ? 'rgba(16, 185, 129, 0.08)' : 'rgba(5, 150, 105, 0.05)',
              }}
            >
              <CheckCircleRoundedIcon aria-hidden="true" sx={{ color: 'success.main', fontSize: 20, flexShrink: 0 }} />
              <Typography variant="body2" sx={{ fontWeight: 500, color: 'text.primary' }}>
                All workloads & nodes nominal. No failing pods or degraded rollouts detected.
              </Typography>
            </Box>
          ) : (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.85 }}>
              {triageItems.map((item) => (
                <Box
                  key={item.id}
                  sx={{
                    px: 1.25,
                    py: 0.9,
                    borderRadius: 1.5,
                    border: '1px solid',
                    borderColor: 'divider',
                    bgcolor: isDark ? '#0d1017' : '#f9fafc',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 1,
                  }}
                >
                  <Box sx={{ minWidth: 0, flex: 1 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                      <Box
                        sx={{
                          width: 7,
                          height: 7,
                          borderRadius: '50%',
                          flexShrink: 0,
                          bgcolor: item.severity === 'error' ? '#ef4444' : '#f59e0b',
                        }}
                      />
                      <Typography
                        variant="caption"
                        sx={{
                          fontFamily: MONO_FONT_FAMILY,
                          fontWeight: 650,
                          fontSize: '0.74rem',
                          color: 'text.primary',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {item.name}
                      </Typography>
                    </Box>
                    <Typography
                      variant="caption"
                      color="text.secondary"
                      sx={{
                        display: 'block',
                        pl: 1.65,
                        fontSize: '0.7rem',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {item.subtitle}
                    </Typography>
                  </Box>

                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, flexShrink: 0 }}>
                    {item.resource && onOpenLogs && (item.kind === 'pods' || item.kind === 'deployments') && (
                      <Button
                        size="small"
                        variant="outlined"
                        onClick={() => onOpenLogs(item.resource, item.kind)}
                        sx={{ minWidth: 'auto', height: 24, px: 0.9, fontSize: '0.71rem' }}
                      >
                        Logs
                      </Button>
                    )}
                    <Button
                      size="small"
                      onClick={() => onNavigateTab(item.tabIndex)}
                      sx={{ minWidth: 'auto', height: 24, px: 0.85, fontSize: '0.71rem' }}
                    >
                      View
                    </Button>
                  </Box>
                </Box>
              ))}
            </Box>
          )}
        </Card>
      </Box>

      {/* 4. Workload & Network Inventory */}
      <Card variant="outlined" sx={{ p: 2.25, borderRadius: 2.25 }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1.75, flexWrap: 'wrap', gap: 1 }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 600, color: 'text.primary' }}>
            Workload & Network Inventory
          </Typography>
          <Button
            size="small"
            variant="outlined"
            endIcon={<ArrowForwardIcon aria-hidden="true" sx={{ fontSize: 14 }} />}
            onClick={() => onNavigateTab(1)}
            sx={{ height: 30, px: 1.25 }}
          >
            Inspect pods
          </Button>
        </Box>

        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: 'repeat(2, 1fr)', sm: 'repeat(3, 1fr)', md: 'repeat(6, 1fr)' },
            gap: 1.25,
          }}
        >
          {matrixItems.map((item) => (
            <Box
              key={item.label}
              onClick={() => onNavigateTab(item.tabIndex)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onNavigateTab(item.tabIndex);
                }
              }}
              sx={{
                p: 1.6,
                borderRadius: 2,
                border: '1px solid',
                borderColor: 'divider',
                bgcolor: isDark ? '#0d1017' : '#f9fafc',
                cursor: 'pointer',
                transition: `border-color 140ms ${EASE_OUT}, background-color 140ms ${EASE_OUT}`,
                '@media (hover: hover) and (pointer: fine)': {
                  '&:hover': {
                    bgcolor: isDark ? '#161b26' : '#f1f4f9',
                    borderColor: isDark ? 'rgba(255, 255, 255, 0.18)' : 'rgba(15, 23, 42, 0.2)',
                  },
                },
              }}
            >
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 500, fontSize: '0.75rem' }}>
                  {item.label}
                </Typography>
                <Box sx={{ color: 'text.secondary', display: 'flex' }}>{item.icon}</Box>
              </Box>
              <Typography
                sx={{
                  fontSize: '1.45rem',
                  fontWeight: 600,
                  fontFamily: MONO_FONT_FAMILY,
                  fontVariantNumeric: 'tabular-nums',
                  color: 'text.primary',
                  lineHeight: 1.1,
                  mb: 0.85,
                }}
              >
                {item.count}
              </Typography>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.65 }}>
                <Box
                  sx={{
                    width: 6,
                    height: 6,
                    borderRadius: '50%',
                    flexShrink: 0,
                    bgcolor: item.healthy ? 'success.main' : 'warning.main',
                  }}
                />
                <Typography
                  variant="caption"
                  color="text.secondary"
                  sx={{
                    fontSize: '0.7rem',
                    fontFamily: MONO_FONT_FAMILY,
                    fontVariantNumeric: 'tabular-nums',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {item.summary}
                </Typography>
              </Box>
            </Box>
          ))}
        </Box>
      </Card>

      {/* 4. Cluster Warning Events & Alerts Feed */}
      <Card variant="outlined" sx={{ p: 2.25, borderRadius: 2.25 }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1.75 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <WarningAmberIcon aria-hidden="true" sx={{ color: warningEvents.length > 0 ? 'warning.main' : 'success.main', fontSize: 18 }} />
            <Typography variant="subtitle1" sx={{ fontWeight: 600, color: 'text.primary' }}>
              Cluster Alerts & Warning Events
            </Typography>
            <StatusBadge
              label={`${warningEvents.length} ${warningEvents.length === 1 ? 'warning' : 'warnings'}`}
              tone={warningEvents.length > 0 ? 'warning' : 'success'}
              mono
            />
          </Box>
          <Button
            size="small"
            variant="outlined"
            endIcon={<ArrowForwardIcon aria-hidden="true" sx={{ fontSize: 14 }} />}
            onClick={() => onNavigateTab(20)}
            sx={{ height: 30, px: 1.25 }}
          >
            All events
          </Button>
        </Box>

        {warningEvents.length === 0 ? (
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 1.25,
              px: 1.75,
              py: 1.35,
              borderRadius: 1.75,
              border: '1px solid',
              borderColor: isDark ? 'rgba(16, 185, 129, 0.24)' : 'rgba(5, 150, 105, 0.2)',
              bgcolor: isDark ? 'rgba(16, 185, 129, 0.08)' : 'rgba(5, 150, 105, 0.05)',
            }}
          >
            <CheckCircleRoundedIcon aria-hidden="true" sx={{ color: 'success.main', fontSize: 18, flexShrink: 0 }} />
            <Typography variant="body2" sx={{ fontWeight: 500, color: 'text.primary' }}>
              Zero warning events active. Controllers, nodes, and scheduler queues are healthy.
            </Typography>
          </Box>
        ) : (
          <TableContainer sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 1.75 }}>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Reason</TableCell>
                  <TableCell>Object</TableCell>
                  <TableCell>Namespace</TableCell>
                  <TableCell>Last seen</TableCell>
                  <TableCell>Message</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {warningEvents.slice(0, 6).map((ev, i) => (
                  <TableRow key={ev.id || `${ev.namespace}-${ev.object}-${ev.reason}-${i}`} hover>
                    <TableCell>
                      <StatusBadge label={ev.reason || 'Warning'} tone="warning" />
                    </TableCell>
                    <TableCell sx={{ fontWeight: 500, fontFamily: MONO_FONT_FAMILY, fontSize: '0.78rem', color: 'text.primary' }}>
                      {ev.object || 'ClusterResource'}
                    </TableCell>
                    <TableCell sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.75rem', color: 'text.secondary' }}>
                      {ev.namespace || 'default'}
                    </TableCell>
                    <TableCell sx={{ color: 'text.secondary', fontFamily: MONO_FONT_FAMILY, fontVariantNumeric: 'tabular-nums', fontSize: '0.75rem', whiteSpace: 'nowrap' }}>
                      {ev.lastSeen || 'Recent'}
                    </TableCell>
                    <TableCell sx={{ color: 'text.secondary', fontSize: '0.78rem', maxWidth: 460, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      <Tooltip title={ev.message || ''} arrow>
                        <span>{ev.message}</span>
                      </Tooltip>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Card>

      {/* 5. Node Fleet Health & Capacity */}
      <Card variant="outlined" sx={{ p: 2.25, borderRadius: 2.25 }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1.75 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <DnsIcon aria-hidden="true" sx={{ color: 'text.secondary', fontSize: 18 }} />
            <Typography variant="subtitle1" sx={{ fontWeight: 600, color: 'text.primary' }}>
              Node Fleet Health & Capacity
            </Typography>
            <StatusBadge label={`${nodes.length} nodes`} tone="neutral" dot={false} mono />
          </Box>
          <Button
            size="small"
            variant="outlined"
            endIcon={<ArrowForwardIcon aria-hidden="true" sx={{ fontSize: 14 }} />}
            onClick={() => onNavigateTab(15)}
            sx={{ height: 30, px: 1.25 }}
          >
            Manage nodes
          </Button>
        </Box>

        <TableContainer sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 1.75 }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Node</TableCell>
                <TableCell>Status</TableCell>
                <TableCell>Role</TableCell>
                <TableCell>Scheduled pods</TableCell>
                <TableCell>CPU capacity</TableCell>
                <TableCell>Memory capacity</TableCell>
                <TableCell>Kubelet</TableCell>
                <TableCell>Internal IP</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {nodes.map((node) => {
                const isReady = node.status === 'Ready';
                const scheduled = node.podCount ?? podsByNode[node.name] ?? 0;
                const podCap = parseInt(node.podsCapacity || '110', 10) || 110;
                const podPct = Math.min(Math.round((scheduled / podCap) * 100), 100);
                return (
                  <TableRow
                    key={node.name}
                    hover
                    onClick={() => onNavigateTab(15)}
                    sx={{ cursor: 'pointer' }}
                  >
                    <TableCell sx={{ fontWeight: 500, fontFamily: MONO_FONT_FAMILY, color: 'primary.light', fontSize: '0.8rem' }}>
                      {node.name}
                    </TableCell>
                    <TableCell>
                      <StatusBadge label={node.status || 'Ready'} tone={isReady ? 'success' : 'error'} />
                    </TableCell>
                    <TableCell sx={{ fontSize: '0.76rem', color: 'text.secondary' }}>
                      {node.roles || 'worker'}
                    </TableCell>
                    <TableCell sx={{ minWidth: 160 }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <LinearProgress
                          variant="determinate"
                          value={podPct}
                          color={podPct > 85 ? 'error' : podPct > 70 ? 'warning' : 'primary'}
                          sx={{ flexGrow: 1, height: 5, borderRadius: 99, bgcolor: trackColor }}
                        />
                        <Typography
                          variant="caption"
                          sx={{
                            fontFamily: MONO_FONT_FAMILY,
                            fontVariantNumeric: 'tabular-nums',
                            fontWeight: 500,
                            fontSize: '0.72rem',
                            color: 'text.secondary',
                          }}
                        >
                          {scheduled}/{podCap}
                        </Typography>
                      </Box>
                    </TableCell>
                    <TableCell sx={{ fontFamily: MONO_FONT_FAMILY, fontVariantNumeric: 'tabular-nums', fontSize: '0.76rem', color: 'text.primary' }}>
                      {node.cpuAllocatable || node.cpuCapacity || '—'}
                      {node.cpuAllocatable && node.cpuCapacity && node.cpuAllocatable !== node.cpuCapacity ? (
                        <Box component="span" sx={{ color: 'text.secondary' }}>{` / ${node.cpuCapacity}`}</Box>
                      ) : null}
                    </TableCell>
                    <TableCell sx={{ fontFamily: MONO_FONT_FAMILY, fontVariantNumeric: 'tabular-nums', fontSize: '0.76rem', color: 'text.primary' }}>
                      {formatK8sMemory(node.memoryAllocatable || node.memoryCapacity)}
                    </TableCell>
                    <TableCell sx={{ color: 'text.secondary', fontFamily: MONO_FONT_FAMILY, fontSize: '0.75rem' }}>
                      {node.version || '—'}
                    </TableCell>
                    <TableCell sx={{ color: 'text.secondary', fontFamily: MONO_FONT_FAMILY, fontVariantNumeric: 'tabular-nums', fontSize: '0.75rem' }}>
                      {node.internalIp || '—'}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      </Card>
    </Box>
  );
}
