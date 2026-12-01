'use client';

import React, { useMemo } from 'react';
import {
  Box,
  Typography,
  LinearProgress,
  Button,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  Tooltip,
  useTheme,
} from '@mui/material';
import SpeedIcon from '@mui/icons-material/Speed';
import MemoryIcon from '@mui/icons-material/Memory';
import DnsIcon from '@mui/icons-material/Dns';
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import LayersOutlinedIcon from '@mui/icons-material/LayersOutlined';
import HubIcon from '@mui/icons-material/Hub';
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
  onRefresh?: () => void;
}

function formatK8sMemory(raw?: string): string {
  if (!raw) return '—';
  const kiMatch = raw.match(/^(\d+)Ki$/);
  if (kiMatch) {
    const gib = Number(kiMatch[1]) / (1024 * 1024);
    return `${gib.toFixed(1)} GiB`;
  }
  const miMatch = raw.match(/^(\d+)Mi$/);
  if (miMatch) {
    const gib = Number(miMatch[1]) / 1024;
    return `${gib.toFixed(1)} GiB`;
  }
  return raw;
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
  onRefresh: _onRefresh,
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

    return {
      runningPods: running,
      pendingPods: pending,
      failedPods: failed,
      succeededPods: succeeded,
      healthyDeployments: deployments.filter((d) => d && (d.readyReplicas || 0) >= (d.replicas || 1)),
      healthyDaemonSets: daemonSets.filter((ds) => ds && (ds.numberReady || 0) >= (ds.desiredNumberScheduled || 1)),
      healthyStatefulSets: statefulSets.filter((sts) => sts && (sts.readyReplicas || 0) >= (sts.replicas || 1)),
      readyNodes: nodes.filter((n) => n && n.status === 'Ready'),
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

  const cpuCoresUsed = metrics.cpuCoresUsed ?? '—';
  const cpuCoresTotal = metrics.cpuCoresTotal ?? (nodes.length > 0 ? nodes.reduce((acc, n) => acc + (parseInt(n.cpuCapacity || '0', 10) || 0), 0) || '—' : '—');
  const memGibUsed = metrics.memoryGibUsed ?? '—';
  const memGibTotal = metrics.memoryGibTotal ?? '—';

  const matrixItems = [
    {
      label: 'Deployments',
      count: deployments.length,
      summary: `${healthyDeployments.length}/${deployments.length} ready`,
      healthy: healthyDeployments.length === deployments.length,
      tabIndex: 2,
    },
    {
      label: 'DaemonSets',
      count: daemonSets.length,
      summary: `${healthyDaemonSets.length}/${daemonSets.length} ready`,
      healthy: healthyDaemonSets.length === daemonSets.length,
      tabIndex: 3,
    },
    {
      label: 'StatefulSets',
      count: statefulSets.length,
      summary: `${healthyStatefulSets.length}/${statefulSets.length} ready`,
      healthy: healthyStatefulSets.length === statefulSets.length,
      tabIndex: 4,
    },
    {
      label: 'Services',
      count: services.length,
      summary: `${services.filter((s) => s.type === 'LoadBalancer').length} LB / ${services.filter((s) => s.type === 'ClusterIP').length} ClusterIP`,
      healthy: true,
      tabIndex: 8,
    },
    {
      label: 'Ingresses',
      count: ingresses.length,
      summary: `${ingresses.length} active routes`,
      healthy: true,
      tabIndex: 9,
    },
    {
      label: 'Persistent Claims',
      count: pvcs.length,
      summary: `${boundPvcs.length}/${pvcs.length} bound`,
      healthy: boundPvcs.length === pvcs.length,
      tabIndex: 13,
    },
  ];

  return (
    <Box sx={{ p: { xs: 1.5, sm: 2.5 }, display: 'flex', flexDirection: 'column', gap: 2.5 }}>
      {/* 1. Unified 4-Cell Operational Telemetry Strip */}
      <Paper
        variant="outlined"
        sx={{
          borderRadius: 2,
          bgcolor: 'background.paper',
          borderColor: 'divider',
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', lg: 'repeat(4, 1fr)' },
          overflow: 'hidden',
        }}
      >
        {/* CPU Allocation */}
        <Box
          sx={{
            p: 2.25,
            borderBottom: { xs: '1px solid', lg: 'none' },
            borderRight: { sm: '1px solid' },
            borderColor: 'divider',
          }}
        >
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
            <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 500, fontSize: '0.8rem' }}>
              CPU allocation
            </Typography>
            <SpeedIcon sx={{ fontSize: 17, color: hasRealCpu && cpuPercent > 80 ? 'error.main' : 'text.secondary' }} />
          </Box>
          <Typography
            sx={{
              fontSize: '1.65rem',
              fontWeight: 600,
              fontFamily: MONO_FONT_FAMILY,
              fontVariantNumeric: 'tabular-nums',
              letterSpacing: '-0.03em',
              lineHeight: 1.15,
              color: hasRealCpu && cpuPercent > 80 ? 'error.main' : 'text.primary',
            }}
          >
            {hasRealCpu ? `${cpuPercent}%` : `${cpuCoresTotal} cores`}
          </Typography>
          <Typography
            variant="caption"
            color="text.secondary"
            sx={{ display: 'block', mt: 0.6, mb: 1.4, fontFamily: MONO_FONT_FAMILY, fontSize: '0.72rem' }}
          >
            {hasRealCpu ? `${cpuCoresUsed} / ${cpuCoresTotal} cores reserved` : `Allocatable across ${nodes.length} nodes`}
          </Typography>
          <LinearProgress
            variant="determinate"
            value={hasRealCpu ? Math.min(cpuPercent, 100) : nodes.length > 0 ? 100 : 0}
            color={cpuPercent > 85 ? 'error' : cpuPercent > 70 ? 'warning' : 'primary'}
            sx={{ height: 3, borderRadius: 1, bgcolor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.07)' }}
          />
        </Box>

        {/* Memory Allocation */}
        <Box
          sx={{
            p: 2.25,
            borderBottom: { xs: '1px solid', lg: 'none' },
            borderRight: { lg: '1px solid' },
            borderColor: 'divider',
          }}
        >
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
            <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 500, fontSize: '0.8rem' }}>
              Memory allocation
            </Typography>
            <MemoryIcon sx={{ fontSize: 17, color: hasRealMem && memPercent > 80 ? 'error.main' : 'text.secondary' }} />
          </Box>
          <Typography
            sx={{
              fontSize: '1.65rem',
              fontWeight: 600,
              fontFamily: MONO_FONT_FAMILY,
              fontVariantNumeric: 'tabular-nums',
              letterSpacing: '-0.03em',
              lineHeight: 1.15,
              color: hasRealMem && memPercent > 80 ? 'error.main' : 'text.primary',
            }}
          >
            {hasRealMem ? `${memPercent}%` : `${nodes.reduce((sum, n) => sum + parseFloat(formatK8sMemory(n.memoryCapacity)) || sum, 0).toFixed(0)} GiB`}
          </Typography>
          <Typography
            variant="caption"
            color="text.secondary"
            sx={{ display: 'block', mt: 0.6, mb: 1.4, fontFamily: MONO_FONT_FAMILY, fontSize: '0.72rem' }}
          >
            {hasRealMem ? `${memGibUsed} / ${memGibTotal} GiB in use` : `Cluster RAM capacity across ${nodes.length} nodes`}
          </Typography>
          <LinearProgress
            variant="determinate"
            value={hasRealMem ? Math.min(memPercent, 100) : nodes.length > 0 ? 100 : 0}
            color={memPercent > 85 ? 'error' : memPercent > 70 ? 'warning' : 'primary'}
            sx={{ height: 3, borderRadius: 1, bgcolor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.07)' }}
          />
        </Box>

        {/* Pod Fleet */}
        <Box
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
            borderBottom: { xs: '1px solid', sm: 'none' },
            borderRight: { sm: '1px solid' },
            borderColor: 'divider',
            cursor: 'pointer',
            transition: `background-color 140ms ${EASE_OUT}`,
            '@media (hover: hover) and (pointer: fine)': {
              '&:hover': {
                bgcolor: isDark ? 'rgba(255, 255, 255, 0.025)' : 'rgba(15, 23, 42, 0.02)',
              },
            },
          }}
        >
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
            <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 500, fontSize: '0.8rem' }}>
              Pod fleet
            </Typography>
            <LayersOutlinedIcon sx={{ fontSize: 17, color: failedPods.length > 0 ? 'error.main' : 'success.main' }} />
          </Box>
          <Typography
            sx={{
              fontSize: '1.65rem',
              fontWeight: 600,
              fontFamily: MONO_FONT_FAMILY,
              fontVariantNumeric: 'tabular-nums',
              letterSpacing: '-0.03em',
              lineHeight: 1.15,
              color: 'text.primary',
            }}
          >
            {runningPods.length}
            <Box component="span" sx={{ color: 'text.secondary', fontWeight: 400 }}>
              {' / '}
              {pods.length}
            </Box>
          </Typography>
          <Typography
            variant="caption"
            color="text.secondary"
            sx={{ display: 'block', mt: 0.6, mb: 1.4, fontFamily: MONO_FONT_FAMILY, fontSize: '0.72rem' }}
          >
            {runningPods.length} running / {pendingPods.length} pending / {failedPods.length} failed / {succeededPods.length} done
          </Typography>
          <LinearProgress
            variant="determinate"
            value={pods.length > 0 ? (runningPods.length / pods.length) * 100 : 100}
            color={failedPods.length > 0 ? 'warning' : 'success'}
            sx={{ height: 3, borderRadius: 1, bgcolor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.07)' }}
          />
        </Box>

        {/* Node Fleet */}
        <Box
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
            cursor: 'pointer',
            transition: `background-color 140ms ${EASE_OUT}`,
            '@media (hover: hover) and (pointer: fine)': {
              '&:hover': {
                bgcolor: isDark ? 'rgba(255, 255, 255, 0.025)' : 'rgba(15, 23, 42, 0.02)',
              },
            },
          }}
        >
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
            <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 500, fontSize: '0.8rem' }}>
              Node fleet
            </Typography>
            <DnsIcon sx={{ fontSize: 17, color: readyNodes.length < nodes.length ? 'warning.main' : 'success.main' }} />
          </Box>
          <Typography
            sx={{
              fontSize: '1.65rem',
              fontWeight: 600,
              fontFamily: MONO_FONT_FAMILY,
              fontVariantNumeric: 'tabular-nums',
              letterSpacing: '-0.03em',
              lineHeight: 1.15,
              color: 'text.primary',
            }}
          >
            {readyNodes.length}
            <Box component="span" sx={{ color: 'text.secondary', fontWeight: 400 }}>
              {' / '}
              {nodes.length}
            </Box>
          </Typography>
          <Typography
            variant="caption"
            color="text.secondary"
            sx={{ display: 'block', mt: 0.6, mb: 1.4, fontFamily: MONO_FONT_FAMILY, fontSize: '0.72rem' }}
          >
            {readyNodes.length} ready / {nodes.length - readyNodes.length} not ready
          </Typography>
          <LinearProgress
            variant="determinate"
            value={nodes.length > 0 ? (readyNodes.length / nodes.length) * 100 : 100}
            color={readyNodes.length < nodes.length ? 'warning' : 'success'}
            sx={{ height: 3, borderRadius: 1, bgcolor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.07)' }}
          />
        </Box>
      </Paper>

      {/* 2. Workload & Network Inventory */}
      <Paper
        variant="outlined"
        sx={{
          p: 2.25,
          borderRadius: 2,
          borderColor: 'divider',
          bgcolor: 'background.paper',
        }}
      >
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1.75, flexWrap: 'wrap', gap: 1 }}>
          <Typography variant="subtitle2" sx={{ fontWeight: 600, color: 'text.primary', fontSize: '0.875rem' }}>
            Workload & Network Inventory
          </Typography>
          <Button
            size="small"
            variant="outlined"
            startIcon={<HubIcon sx={{ fontSize: 15 }} />}
            onClick={() => onNavigateTab(26)}
            sx={{
              borderRadius: 1.5,
              fontWeight: 500,
              fontSize: '0.78rem',
              borderColor: 'divider',
              color: 'text.primary',
            }}
          >
            Open Topology Map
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
                p: 1.5,
                borderRadius: 1.75,
                border: '1px solid',
                borderColor: 'divider',
                bgcolor: isDark ? 'rgba(255, 255, 255, 0.015)' : '#fafbfc',
                cursor: 'pointer',
                transition: `border-color 140ms ${EASE_OUT}, background-color 140ms ${EASE_OUT}`,
                '@media (hover: hover) and (pointer: fine)': {
                  '&:hover': {
                    bgcolor: isDark ? 'rgba(255, 255, 255, 0.035)' : '#f3f5f8',
                    borderColor: isDark ? 'rgba(255, 255, 255, 0.16)' : 'rgba(15, 23, 42, 0.2)',
                  },
                },
              }}
            >
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 500, fontSize: '0.74rem' }}>
                {item.label}
              </Typography>
              <Typography
                sx={{
                  fontSize: '1.35rem',
                  fontWeight: 600,
                  fontFamily: MONO_FONT_FAMILY,
                  fontVariantNumeric: 'tabular-nums',
                  my: 0.4,
                  color: 'text.primary',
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
      </Paper>

      {/* 3. Cluster Warning Events & Alerts Feed */}
      <Paper
        variant="outlined"
        sx={{
          p: 2.25,
          borderRadius: 2,
          borderColor: 'divider',
          bgcolor: 'background.paper',
        }}
      >
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1.75 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <WarningAmberIcon sx={{ color: warningEvents.length > 0 ? 'warning.main' : 'success.main', fontSize: 18 }} />
            <Typography variant="subtitle2" sx={{ fontWeight: 600, color: 'text.primary', fontSize: '0.875rem' }}>
              Cluster Alerts & Warning Events
            </Typography>
            <Typography
              variant="caption"
              sx={{
                fontFamily: MONO_FONT_FAMILY,
                fontVariantNumeric: 'tabular-nums',
                px: 0.85,
                py: 0.15,
                borderRadius: 1,
                fontSize: '0.7rem',
                fontWeight: 600,
                bgcolor:
                  warningEvents.length > 0
                    ? isDark ? 'rgba(217, 119, 6, 0.16)' : 'rgba(217, 119, 6, 0.1)'
                    : isDark ? 'rgba(16, 185, 129, 0.14)' : 'rgba(5, 150, 105, 0.1)',
                color: warningEvents.length > 0 ? 'warning.main' : 'success.main',
              }}
            >
              {warningEvents.length} {warningEvents.length === 1 ? 'warning' : 'warnings'}
            </Typography>
          </Box>
          <Button
            size="small"
            endIcon={<ArrowForwardIcon sx={{ fontSize: 14 }} />}
            onClick={() => onNavigateTab(20)}
            sx={{ fontWeight: 500, fontSize: '0.78rem' }}
          >
            View all events
          </Button>
        </Box>

        {warningEvents.length === 0 ? (
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 1.25,
              px: 1.75,
              py: 1.25,
              borderRadius: 1.5,
              border: '1px solid',
              borderColor: isDark ? 'rgba(16, 185, 129, 0.24)' : 'rgba(5, 150, 105, 0.2)',
              bgcolor: isDark ? 'rgba(16, 185, 129, 0.08)' : 'rgba(5, 150, 105, 0.05)',
            }}
          >
            <CheckCircleRoundedIcon sx={{ color: 'success.main', fontSize: 18, flexShrink: 0 }} />
            <Typography variant="body2" sx={{ fontWeight: 500, fontSize: '0.82rem', color: 'text.primary' }}>
              No active warning events in this cluster. Controllers, nodes, and scheduler queues are operating normally.
            </Typography>
          </Box>
        ) : (
          <TableContainer sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 1.5 }}>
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
                      <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75 }}>
                        <Box sx={{ width: 6, height: 6, borderRadius: '50%', bgcolor: 'warning.main' }} />
                        <Typography sx={{ fontSize: '0.78rem', fontWeight: 600, color: 'warning.main' }}>
                          {ev.reason || 'Warning'}
                        </Typography>
                      </Box>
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
      </Paper>

      {/* 4. Node Fleet Health & Capacity */}
      <Paper
        variant="outlined"
        sx={{
          p: 2.25,
          borderRadius: 2,
          borderColor: 'divider',
          bgcolor: 'background.paper',
        }}
      >
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1.75 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <DnsIcon sx={{ color: 'text.secondary', fontSize: 18 }} />
            <Typography variant="subtitle2" sx={{ fontWeight: 600, color: 'text.primary', fontSize: '0.875rem' }}>
              Node Fleet Health & Capacity
            </Typography>
            <Typography
              variant="caption"
              sx={{
                fontFamily: MONO_FONT_FAMILY,
                fontVariantNumeric: 'tabular-nums',
                color: 'text.secondary',
                fontSize: '0.74rem',
              }}
            >
              ({nodes.length})
            </Typography>
          </Box>
          <Button
            size="small"
            endIcon={<ArrowForwardIcon sx={{ fontSize: 14 }} />}
            onClick={() => onNavigateTab(15)}
            sx={{ fontWeight: 500, fontSize: '0.78rem' }}
          >
            Manage nodes
          </Button>
        </Box>

        <TableContainer sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 1.5 }}>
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
                    <TableCell sx={{ fontWeight: 500, fontFamily: MONO_FONT_FAMILY, color: 'primary.main', fontSize: '0.8rem' }}>
                      {node.name}
                    </TableCell>
                    <TableCell>
                      <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.7 }}>
                        <Box
                          sx={{
                            width: 6,
                            height: 6,
                            borderRadius: '50%',
                            bgcolor: isReady ? 'success.main' : 'error.main',
                          }}
                        />
                        <Typography sx={{ fontSize: '0.78rem', fontWeight: 500, color: isReady ? 'success.main' : 'error.main' }}>
                          {node.status || 'Ready'}
                        </Typography>
                      </Box>
                    </TableCell>
                    <TableCell sx={{ fontSize: '0.76rem', color: 'text.secondary' }}>
                      {node.roles || 'worker'}
                    </TableCell>
                    <TableCell sx={{ minWidth: 150 }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <LinearProgress
                          variant="determinate"
                          value={podPct}
                          color={podPct > 85 ? 'error' : podPct > 70 ? 'warning' : 'primary'}
                          sx={{ flexGrow: 1, height: 4, borderRadius: 1, bgcolor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.07)' }}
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
      </Paper>
    </Box>
  );
}
