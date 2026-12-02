'use client';

import React from 'react';
import {
  Box,
  Button,
  Chip,
  Paper,
  Tooltip,
  Typography,
  alpha,
  useTheme,
} from '@mui/material';
import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded';
import AutoAwesomeMotionRoundedIcon from '@mui/icons-material/AutoAwesomeMotionRounded';
import CloudQueueRoundedIcon from '@mui/icons-material/CloudQueueRounded';
import GitHubIcon from '@mui/icons-material/GitHub';
import MemoryIcon from '@mui/icons-material/Memory';
import PolicyRoundedIcon from '@mui/icons-material/PolicyRounded';
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong';
import SyncRoundedIcon from '@mui/icons-material/SyncRounded';
import { MONO_FONT_FAMILY } from '../theme/theme';
import type { FluxInspectTarget } from './FluxInspectorDrawer';
import type { FluxClusterState, K8sPod } from '../types/dashboard.types';

export interface FluxImageAutomationCardProps {
  fluxState?: FluxClusterState;
  pods?: K8sPod[];
  syncingId?: string | null;
  onInspect: (target: FluxInspectTarget) => void;
  onReconcile: (kind: string, id: string, name: string, withSource?: boolean) => void;
  onOpenLogs?: (resource: any, kind: 'pods' | 'deployments') => void;
}

export function FluxImageAutomationCard({
  fluxState,
  pods = [],
  syncingId,
  onInspect,
  onReconcile,
  onOpenLogs,
}: FluxImageAutomationCardProps) {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';

  const automations = fluxState?.imageUpdateAutomations || [];
  if (automations.length === 0) return null;

  const toneColor = (ready?: boolean, suspended?: boolean) =>
    suspended ? '#f59e0b' : ready === false ? '#ef4444' : '#10b981';

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
      {automations.map((auto) => {
        const gitRepo = (fluxState?.gitRepositories || []).find(
          (g) => g.name === auto.gitRepoRef && g.namespace === auto.namespace
        ) || (fluxState?.gitRepositories || []).find((g) => g.name === auto.gitRepoRef);

        const imgPolicy =
          (fluxState?.imagePolicies || []).find(
            (p) => p.namespace === auto.namespace && (p.name === auto.name || p.name.startsWith(auto.name))
          ) || (fluxState?.imagePolicies || []).find((p) => p.namespace === auto.namespace);

        const imgRepo = imgPolicy
          ? (fluxState?.imageRepositories || []).find(
              (r) => r.name === imgPolicy.imageRepoRef && r.namespace === imgPolicy.namespace
            ) || (fluxState?.imageRepositories || []).find((r) => r.name === imgPolicy.imageRepoRef)
          : (fluxState?.imageRepositories || []).find((r) => r.namespace === auto.namespace);

        const downstreamKs =
          (fluxState?.kustomizations || []).find(
            (k) => k.sourceName === auto.gitRepoRef && k.namespace === auto.namespace
          ) || (fluxState?.kustomizations || []).find((k) => k.sourceName === auto.gitRepoRef);

        const targetNs = downstreamKs?.targetNamespace || downstreamKs?.namespace || auto.namespace;
        const appPods = pods.filter((p) => p.namespace === targetNs);
        const runningPods = appPods.filter(
          (p) => p.status === 'Running' || p.status === 'Completed' || p.status === 'Succeeded'
        );
        const primaryPod = appPods.find((p) => p.name.includes(auto.name)) || appPods[0];

        const stages: Array<{
          key: string;
          label: string;
          title: string;
          meta: string;
          icon: React.ReactNode;
          dotColor: string;
          onClick?: () => void;
        }> = [
          {
            key: 'scan',
            label: '1. Registry Scan',
            title: imgRepo ? imgRepo.image : 'ImageRepository',
            meta: imgRepo ? `${imgRepo.scannedTagsCount} tags · ${imgRepo.interval}` : 'Not linked',
            icon: <CloudQueueRoundedIcon sx={{ fontSize: 15, color: '#38bdf8' }} />,
            dotColor: imgRepo ? toneColor(imgRepo.scanStatus === 'OK', false) : '#64748b',
            onClick: imgRepo ? () => onInspect({ kind: 'ImageRepository', item: imgRepo }) : undefined,
          },
          {
            key: 'policy',
            label: '2. Image Policy',
            title: imgPolicy ? imgPolicy.selectedTag : 'pending',
            meta: imgPolicy ? imgPolicy.range : 'ImagePolicy',
            icon: <PolicyRoundedIcon sx={{ fontSize: 15, color: '#a855f7' }} />,
            dotColor: imgPolicy ? toneColor(imgPolicy.ready, false) : '#64748b',
            onClick: imgPolicy ? () => onInspect({ kind: 'ImagePolicy', item: imgPolicy }) : undefined,
          },
          {
            key: 'git',
            label: '3. Git Write-Back',
            title: `${auto.checkoutBranch} @ ${auto.lastPushedCommit || 'pending'}`,
            meta: auto.ready === false && auto.statusMessage ? auto.statusMessage : `path: ${auto.updatePath}`,
            icon: <GitHubIcon sx={{ fontSize: 15, color: '#60a5fa' }} />,
            dotColor: toneColor(auto.ready, auto.suspended),
            onClick: () => onInspect({ kind: 'ImageUpdateAutomation', item: auto }),
          },
          {
            key: 'ks',
            label: '4. Kustomization',
            title: downstreamKs ? downstreamKs.name : 'Unlinked',
            meta: downstreamKs
              ? `${downstreamKs.inventoryCount ?? 0} objects · ${downstreamKs.ready ? 'Applied' : 'Failed'}`
              : gitRepo?.name || 'No Kustomization',
            icon: <AutoAwesomeMotionRoundedIcon sx={{ fontSize: 15, color: '#10b981' }} />,
            dotColor: downstreamKs ? toneColor(downstreamKs.ready, downstreamKs.suspended) : '#64748b',
            onClick: downstreamKs ? () => onInspect({ kind: 'Kustomization', item: downstreamKs }) : undefined,
          },
          {
            key: 'pods',
            label: '5. Live Workloads',
            title: appPods.length > 0 ? `${runningPods.length}/${appPods.length} Running` : `ns: ${targetNs}`,
            meta: primaryPod ? primaryPod.name : 'No pods matched yet',
            icon: <MemoryIcon sx={{ fontSize: 15, color: '#f59e0b' }} />,
            dotColor:
              appPods.length === 0
                ? '#64748b'
                : runningPods.length === appPods.length
                  ? '#10b981'
                  : '#f59e0b',
            onClick:
              primaryPod && onOpenLogs ? () => onOpenLogs(primaryPod, 'pods') : undefined,
          },
        ];

        return (
          <Paper
            key={auto.id}
            variant="outlined"
            sx={{
              p: 2,
              borderRadius: 2,
              bgcolor: isDark ? '#0f1420' : '#ffffff',
              borderColor: auto.ready === false ? alpha('#ef4444', 0.45) : 'divider',
            }}
          >
            {/* Header */}
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1, mb: 1.5 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}>
                <Chip
                  size="small"
                  label="Closed-Loop CI/CD"
                  sx={{
                    height: 20,
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    bgcolor: alpha('#38bdf8', isDark ? 0.14 : 0.1),
                    color: isDark ? '#38bdf8' : '#0284c7',
                  }}
                />
                <Typography variant="subtitle2" sx={{ fontFamily: MONO_FONT_FAMILY, fontWeight: 700, fontSize: '0.84rem' }}>
                  {auto.name}
                </Typography>
                <Typography variant="caption" color="text.secondary" sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.72rem' }}>
                  ns: {auto.namespace}
                </Typography>
              </Box>

              <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                {primaryPod && onOpenLogs && (
                  <Button
                    size="small"
                    variant="outlined"
                    startIcon={<ReceiptLongIcon sx={{ fontSize: 14 }} />}
                    onClick={() => onOpenLogs(primaryPod, 'pods')}
                    sx={{ textTransform: 'none', fontWeight: 700, fontSize: '0.72rem', borderRadius: 1.25 }}
                  >
                    Pod Logs
                  </Button>
                )}
                <Button
                  size="small"
                  variant="contained"
                  disabled={syncingId === auto.id || syncingId === imgRepo?.id}
                  startIcon={<SyncRoundedIcon sx={{ fontSize: 14 }} />}
                  onClick={() => {
                    if (imgRepo) onReconcile('ImageRepository', imgRepo.id, imgRepo.name, false);
                    onReconcile('ImageUpdateAutomation', auto.id, auto.name, false);
                  }}
                  sx={{ textTransform: 'none', fontWeight: 700, fontSize: '0.72rem', borderRadius: 1.25 }}
                >
                  Scan &amp; Reconcile
                </Button>
              </Box>
            </Box>

            {/* 5-Stage Horizontal Pipeline */}
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', md: 'repeat(5, minmax(0, 1fr))' },
                gap: 1,
              }}
            >
              {stages.map((st, idx) => (
                <Box key={st.key} sx={{ display: 'flex', alignItems: 'stretch', gap: 0.75, minWidth: 0 }}>
                  <Paper
                    variant="outlined"
                    onClick={st.onClick}
                    sx={{
                      flex: 1,
                      minWidth: 0,
                      p: 1.2,
                      borderRadius: 1.5,
                      cursor: st.onClick ? 'pointer' : 'default',
                      bgcolor: isDark ? 'rgba(255,255,255,0.02)' : '#f8fafc',
                      '&:hover': st.onClick ? { borderColor: 'primary.main' } : undefined,
                    }}
                  >
                    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 0.5, mb: 0.5 }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, minWidth: 0 }}>
                        {st.icon}
                        <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, fontSize: '0.7rem', whiteSpace: 'nowrap' }}>
                          {st.label}
                        </Typography>
                      </Box>
                      <Box sx={{ width: 7, height: 7, borderRadius: '50%', bgcolor: st.dotColor, flexShrink: 0 }} />
                    </Box>

                    <Tooltip title={st.title}>
                      <Typography
                        variant="body2"
                        sx={{
                          fontFamily: MONO_FONT_FAMILY,
                          fontWeight: 700,
                          fontSize: '0.75rem',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {st.title}
                      </Typography>
                    </Tooltip>

                    <Tooltip title={st.meta}>
                      <Typography
                        variant="caption"
                        color="text.secondary"
                        sx={{
                          display: 'block',
                          fontFamily: MONO_FONT_FAMILY,
                          fontSize: '0.7rem',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {st.meta}
                      </Typography>
                    </Tooltip>
                  </Paper>

                  {idx < stages.length - 1 && (
                    <Box sx={{ display: { xs: 'none', md: 'flex' }, alignItems: 'center', flexShrink: 0 }}>
                      <ArrowForwardRoundedIcon sx={{ fontSize: 14, color: 'text.secondary', opacity: 0.6 }} />
                    </Box>
                  )}
                </Box>
              ))}
            </Box>
          </Paper>
        );
      })}
    </Box>
  );
}
