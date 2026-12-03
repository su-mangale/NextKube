'use client';

import React, { useMemo, useState } from 'react';
import {
  Box,
  Typography,
  Paper,
  Button,
  Chip,
  IconButton,
  Tooltip,
  alpha,
  useTheme,
} from '@mui/material';
import SyncRoundedIcon from '@mui/icons-material/SyncRounded';
import PauseCircleOutlineRoundedIcon from '@mui/icons-material/PauseCircleOutlineRounded';
import PlayCircleOutlineRoundedIcon from '@mui/icons-material/PlayCircleOutlineRounded';
import CodeIcon from '@mui/icons-material/Code';
import GitHubIcon from '@mui/icons-material/GitHub';
import WidgetsRoundedIcon from '@mui/icons-material/WidgetsRounded';
import AutoAwesomeMotionRoundedIcon from '@mui/icons-material/AutoAwesomeMotionRounded';
import PublishedWithChangesRoundedIcon from '@mui/icons-material/PublishedWithChangesRounded';
import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded';
import { MONO_FONT_FAMILY, EASE_OUT } from '../theme/theme';
import { FluxInspectTarget } from './FluxInspectorDrawer';
import { GitOpsDeliveryRow } from './GitOpsBentoCommandCenter';

interface GitOpsStudioViewsProps {
  deliveryRows: GitOpsDeliveryRow[];
  fluxState: any;
  syncingId: string | null;
  onInspect: (target: FluxInspectTarget) => void;
  onReconcile: (kind: string, id: string, name: string, withSource?: boolean) => void;
  onToggleSuspend: (kind: string, id: string, name: string, currentlySuspended: boolean) => void;
}

/**
 * Unified Application Cards Grid (Idea 5):
 * Bundles each Kustomization/HelmRelease with its Source and ImagePolicy into one App Card.
 */
export function GitOpsUnifiedAppsGrid({
  deliveryRows,
  fluxState,
  syncingId,
  onInspect,
  onReconcile,
  onToggleSuspend,
}: GitOpsStudioViewsProps) {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';

  const sourceMap = useMemo(() => {
    const map = new Map<string, any>();
    for (const g of fluxState?.gitRepositories || []) map.set(`GitRepository/${g.name}`, g);
    for (const o of fluxState?.ociRepositories || []) map.set(`OCIRepository/${o.name}`, o);
    for (const b of fluxState?.buckets || []) map.set(`Bucket/${b.name}`, b);
    for (const h of fluxState?.helmRepositories || []) map.set(`HelmRepository/${h.name}`, h);
    return map;
  }, [fluxState]);

  if (deliveryRows.length === 0) {
    return (
      <Paper variant="outlined" sx={{ p: 4, borderRadius: 2.25, textAlign: 'center' }}>
        <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>
          No GitOps applications match the current filters
        </Typography>
        <Typography variant="caption" color="text.secondary">
          Deploy a GitOps app or clear namespace/status filters to view unified application cards.
        </Typography>
      </Paper>
    );
  }

  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: { xs: '1fr', md: 'repeat(2, 1fr)', xl: 'repeat(3, 1fr)' },
        gap: 1.75,
      }}
    >
      {deliveryRows.map((row) => {
        const linkedSource = sourceMap.get(row.sourceLabel);
        const statusColor = row.suspended
          ? '#f59e0b'
          : row.reconciling
            ? '#3b82f6'
            : row.ready
              ? '#10b981'
              : '#ef4444';
        const statusLabel = row.suspended
          ? 'Suspended'
          : row.reconciling
            ? 'Syncing'
            : row.ready
              ? 'Healthy'
              : 'Failed';
        const revision = row.raw?.lastAppliedRevision || row.raw?.lastAttemptedRevision || 'pending';

        return (
          <Paper
            key={row.key}
            variant="outlined"
            onClick={() => onInspect({ kind: row.kind, item: row.raw })}
            sx={{
              p: 2,
              borderRadius: 2.25,
              cursor: 'pointer',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: 1.5,
              transition: `border-color 150ms ${EASE_OUT}, transform 150ms ${EASE_OUT}, box-shadow 150ms ${EASE_OUT}`,
              '@media (hover: hover) and (pointer: fine)': {
                '&:hover': {
                  borderColor: isDark ? 'rgba(96, 165, 250, 0.4)' : 'rgba(37, 99, 235, 0.35)',
                  transform: 'translateY(-1px)',
                  boxShadow: isDark ? '0 8px 24px rgba(0,0,0,0.35)' : '0 6px 20px rgba(15,23,42,0.06)',
                },
              },
            }}
          >
            {/* Header */}
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 1 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}>
                <Box
                  sx={{
                    width: 32,
                    height: 32,
                    borderRadius: 1.5,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    bgcolor: alpha(statusColor, isDark ? 0.14 : 0.1),
                    color: statusColor,
                    flexShrink: 0,
                  }}
                >
                  {row.kind === 'Kustomization' ? (
                    <AutoAwesomeMotionRoundedIcon sx={{ fontSize: 18 }} />
                  ) : (
                    <WidgetsRoundedIcon sx={{ fontSize: 18 }} />
                  )}
                </Box>
                <Box sx={{ minWidth: 0 }}>
                  <Typography
                    variant="subtitle2"
                    sx={{
                      fontWeight: 700,
                      fontSize: '0.88rem',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {row.name}
                  </Typography>
                  <Typography
                    variant="caption"
                    color="text.secondary"
                    sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.7rem' }}
                  >
                    {row.kind} · ns/{row.namespace}
                  </Typography>
                </Box>
              </Box>

              <Chip
                size="small"
                label={statusLabel}
                sx={{
                  height: 22,
                  fontSize: '0.7rem',
                  fontWeight: 600,
                  bgcolor: alpha(statusColor, isDark ? 0.15 : 0.1),
                  color: statusColor,
                }}
              />
            </Box>

            {/* Linked Source & Revision */}
            <Box
              sx={{
                p: 1.15,
                borderRadius: 1.5,
                bgcolor: isDark ? 'rgba(255,255,255,0.025)' : 'rgba(15,23,42,0.025)',
                border: '1px solid',
                borderColor: 'divider',
                display: 'flex',
                flexDirection: 'column',
                gap: 0.45,
              }}
            >
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.6, minWidth: 0 }}>
                  <GitHubIcon sx={{ fontSize: 13, color: 'text.secondary', flexShrink: 0 }} />
                  <Typography
                    variant="caption"
                    sx={{
                      fontFamily: MONO_FONT_FAMILY,
                      fontSize: '0.72rem',
                      fontWeight: 600,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {row.sourceLabel}
                  </Typography>
                </Box>
                {linkedSource?.branch && (
                  <Chip
                    size="small"
                    label={linkedSource.branch}
                    variant="outlined"
                    sx={{ height: 20, fontSize: '0.7rem', fontFamily: MONO_FONT_FAMILY }}
                  />
                )}
              </Box>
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
                {row.detailLabel} · rev: {String(revision).slice(0, 18)}
              </Typography>
            </Box>

            {/* Footer Quick Actions */}
            <Box
              sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1 }}
              onClick={(e) => e.stopPropagation()}
            >
              <Typography variant="caption" color="text.secondary" sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.7rem' }}>
                {row.inventoryCount > 0 ? `${row.inventoryCount} objects` : 'Managed'}
              </Typography>

              <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<SyncRoundedIcon sx={{ fontSize: 14 }} />}
                  disabled={syncingId === row.id}
                  onClick={() => onReconcile(row.kind, row.id, row.name, true)}
                  sx={{ textTransform: 'none', fontWeight: 600, fontSize: '0.72rem', height: 26, borderRadius: 1.25 }}
                >
                  Sync
                </Button>
                <Tooltip title={row.suspended ? 'Resume reconciliation' : 'Suspend reconciliation'}>
                  <IconButton
                    size="small"
                    aria-label={row.suspended ? `Resume ${row.name}` : `Suspend ${row.name}`}
                    disabled={syncingId === row.id}
                    onClick={() => onToggleSuspend(row.kind, row.id, row.name, row.suspended)}
                  >
                    {row.suspended ? (
                      <PlayCircleOutlineRoundedIcon sx={{ fontSize: 17 }} />
                    ) : (
                      <PauseCircleOutlineRoundedIcon sx={{ fontSize: 17 }} />
                    )}
                  </IconButton>
                </Tooltip>
                <Tooltip title="Inspect Conditions & YAML">
                  <IconButton
                    size="small"
                    aria-label={`Inspect ${row.name}`}
                    onClick={() => onInspect({ kind: row.kind, item: row.raw })}
                  >
                    <CodeIcon sx={{ fontSize: 17 }} />
                  </IconButton>
                </Tooltip>
              </Box>
            </Box>
          </Paper>
        );
      })}
    </Box>
  );
}

/**
 * Live Reconciliation Pipeline Flow (Idea 1):
 * 4-column interactive swimlanes: Sources -> Deployers -> Image Automation -> Managed Workloads.
 */
export function GitOpsPipelineFlowView({
  deliveryRows,
  fluxState,
  syncingId,
  onInspect,
  onReconcile,
}: Omit<GitOpsStudioViewsProps, 'onToggleSuspend'>) {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  const [selectedSourceKey, setSelectedSourceKey] = useState<string | null>(null);

  const sources = useMemo(() => {
    const list: Array<{ key: string; kind: 'GitRepository' | 'OCIRepository' | 'Bucket' | 'HelmRepository'; item: any }> = [];
    for (const g of fluxState?.gitRepositories || []) list.push({ key: `GitRepository/${g.name}`, kind: 'GitRepository', item: g });
    for (const o of fluxState?.ociRepositories || []) list.push({ key: `OCIRepository/${o.name}`, kind: 'OCIRepository', item: o });
    for (const b of fluxState?.buckets || []) list.push({ key: `Bucket/${b.name}`, kind: 'Bucket', item: b });
    for (const h of fluxState?.helmRepositories || []) list.push({ key: `HelmRepository/${h.name}`, kind: 'HelmRepository', item: h });
    return list;
  }, [fluxState]);

  const imageAutomations = useMemo(() => fluxState?.imageUpdateAutomations || [], [fluxState]);

  const colHeaderSx = {
    px: 1.5,
    py: 1,
    borderBottom: '1px solid',
    borderColor: 'divider',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    bgcolor: isDark ? 'rgba(255,255,255,0.02)' : 'rgba(15,23,42,0.02)',
  };

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}>
        <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.75rem' }}>
          Click a Source in Column 1 to highlight its downstream Deployers, or click any node to inspect YAML &amp; Events.
        </Typography>
        {selectedSourceKey && (
          <Button
            size="small"
            variant="text"
            onClick={() => setSelectedSourceKey(null)}
            sx={{ textTransform: 'none', fontSize: '0.73rem', fontWeight: 600 }}
          >
            Clear Highlight ({selectedSourceKey})
          </Button>
        )}
      </Box>

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', md: 'repeat(2, 1fr)', xl: 'repeat(4, 1fr)' },
          gap: 1.5,
          alignItems: 'start',
        }}
      >
        {/* Column 1: Sources */}
        <Paper variant="outlined" sx={{ borderRadius: 2.25, overflow: 'hidden' }}>
          <Box sx={colHeaderSx}>
            <Typography variant="caption" sx={{ fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              1. Sources ({sources.length})
            </Typography>
            <ArrowForwardRoundedIcon sx={{ fontSize: 15, color: 'text.secondary' }} />
          </Box>
          <Box sx={{ p: 1.25, display: 'flex', flexDirection: 'column', gap: 0.9, maxHeight: 520, overflowY: 'auto' }}>
            {sources.map(({ key, kind, item }) => {
              const isSelected = selectedSourceKey === key;
              const ok = item.ready !== false;
              return (
                <Paper
                  key={`${kind}:${item.id}`}
                  variant="outlined"
                  onClick={() => setSelectedSourceKey((prev) => (prev === key ? null : key))}
                  sx={{
                    p: 1.15,
                    borderRadius: 1.5,
                    cursor: 'pointer',
                    borderColor: isSelected ? 'primary.main' : 'divider',
                    bgcolor: isSelected ? alpha(theme.palette.primary.main, isDark ? 0.14 : 0.08) : 'transparent',
                  }}
                >
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 0.75 }}>
                    <Typography variant="body2" sx={{ fontFamily: MONO_FONT_FAMILY, fontWeight: 600, fontSize: '0.76rem' }}>
                      {item.name}
                    </Typography>
                    <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: ok ? '#10b981' : '#ef4444' }} />
                  </Box>
                  <Typography variant="caption" color="text.secondary" sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.7rem' }}>
                    {kind} · {item.branch || item.namespace}
                  </Typography>
                </Paper>
              );
            })}
          </Box>
        </Paper>

        {/* Column 2: Deployers */}
        <Paper variant="outlined" sx={{ borderRadius: 2.25, overflow: 'hidden' }}>
          <Box sx={colHeaderSx}>
            <Typography variant="caption" sx={{ fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              2. Deployers ({deliveryRows.length})
            </Typography>
            <ArrowForwardRoundedIcon sx={{ fontSize: 15, color: 'text.secondary' }} />
          </Box>
          <Box sx={{ p: 1.25, display: 'flex', flexDirection: 'column', gap: 0.9, maxHeight: 520, overflowY: 'auto' }}>
            {deliveryRows.map((row) => {
              const highlighted = !selectedSourceKey || row.sourceLabel === selectedSourceKey;
              const dotColor = row.suspended ? '#f59e0b' : row.ready ? '#10b981' : '#ef4444';
              return (
                <Paper
                  key={row.key}
                  variant="outlined"
                  onClick={() => onInspect({ kind: row.kind, item: row.raw })}
                  sx={{
                    p: 1.15,
                    borderRadius: 1.5,
                    cursor: 'pointer',
                    opacity: highlighted ? 1 : 0.35,
                    borderColor: selectedSourceKey && row.sourceLabel === selectedSourceKey ? 'primary.main' : 'divider',
                    transition: `opacity 150ms ${EASE_OUT}, border-color 150ms ${EASE_OUT}`,
                  }}
                >
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 0.75 }}>
                    <Typography variant="body2" sx={{ fontFamily: MONO_FONT_FAMILY, fontWeight: 600, fontSize: '0.76rem' }}>
                      {row.name}
                    </Typography>
                    <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: dotColor }} />
                  </Box>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', fontFamily: MONO_FONT_FAMILY, fontSize: '0.7rem' }}>
                    {row.kind} ← {row.sourceLabel}
                  </Typography>
                  <Box sx={{ mt: 0.6, display: 'flex', justifyContent: 'flex-end' }} onClick={(e) => e.stopPropagation()}>
                    <Button
                      size="small"
                      variant="text"
                      disabled={syncingId === row.id}
                      onClick={() => onReconcile(row.kind, row.id, row.name, false)}
                      sx={{ textTransform: 'none', fontSize: '0.7rem', fontWeight: 600, minWidth: 'auto', py: 0 }}
                    >
                      Reconcile
                    </Button>
                  </Box>
                </Paper>
              );
            })}
          </Box>
        </Paper>

        {/* Column 3: Image Automation */}
        <Paper variant="outlined" sx={{ borderRadius: 2.25, overflow: 'hidden' }}>
          <Box sx={colHeaderSx}>
            <Typography variant="caption" sx={{ fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              3. Image Loops ({imageAutomations.length})
            </Typography>
            <ArrowForwardRoundedIcon sx={{ fontSize: 15, color: 'text.secondary' }} />
          </Box>
          <Box sx={{ p: 1.25, display: 'flex', flexDirection: 'column', gap: 0.9, maxHeight: 520, overflowY: 'auto' }}>
            {imageAutomations.length === 0 ? (
              <Typography variant="caption" color="text.secondary" sx={{ p: 1 }}>
                No ImageUpdateAutomation resources detected.
              </Typography>
            ) : (
              imageAutomations.map((auto: any) => (
                <Paper
                  key={auto.id}
                  variant="outlined"
                  onClick={() => onInspect({ kind: 'ImageUpdateAutomation', item: auto })}
                  sx={{ p: 1.15, borderRadius: 1.5, cursor: 'pointer' }}
                >
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 0.75 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.6 }}>
                      <PublishedWithChangesRoundedIcon sx={{ fontSize: 15, color: '#10b981' }} />
                      <Typography variant="body2" sx={{ fontFamily: MONO_FONT_FAMILY, fontWeight: 600, fontSize: '0.76rem' }}>
                        {auto.name}
                      </Typography>
                    </Box>
                    <Chip
                      size="small"
                      label={auto.ready !== false ? 'Active' : 'Failed'}
                      color={auto.ready !== false ? 'success' : 'error'}
                      sx={{ height: 20, fontSize: '0.7rem', fontWeight: 600 }}
                    />
                  </Box>
                  <Typography variant="caption" color="text.secondary" sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.7rem' }}>
                    {auto.gitBranch || 'production'} · {auto.lastPushCommit ? String(auto.lastPushCommit).slice(0, 12) : 'watching'}
                  </Typography>
                </Paper>
              ))
            )}
          </Box>
        </Paper>

        {/* Column 4: Live Workloads Inventory */}
        <Paper variant="outlined" sx={{ borderRadius: 2.25, overflow: 'hidden' }}>
          <Box sx={colHeaderSx}>
            <Typography variant="caption" sx={{ fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              4. Live Workloads
            </Typography>
          </Box>
          <Box sx={{ p: 1.25, display: 'flex', flexDirection: 'column', gap: 0.9, maxHeight: 520, overflowY: 'auto' }}>
            {deliveryRows.map((row) => {
              const highlighted = !selectedSourceKey || row.sourceLabel === selectedSourceKey;
              return (
                <Paper
                  key={`inv:${row.key}`}
                  variant="outlined"
                  onClick={() => onInspect({ kind: row.kind, item: row.raw })}
                  sx={{
                    p: 1.15,
                    borderRadius: 1.5,
                    cursor: 'pointer',
                    opacity: highlighted ? 1 : 0.35,
                    transition: `opacity 150ms ${EASE_OUT}`,
                  }}
                >
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Typography variant="body2" sx={{ fontFamily: MONO_FONT_FAMILY, fontWeight: 600, fontSize: '0.76rem' }}>
                      {row.name}
                    </Typography>
                    <Chip
                      size="small"
                      label={row.inventoryCount > 0 ? `${row.inventoryCount} objs` : row.ready ? 'Ready' : 'Pending'}
                      variant="outlined"
                      color={row.ready ? 'success' : 'warning'}
                      sx={{ height: 20, fontSize: '0.7rem', fontWeight: 600 }}
                    />
                  </Box>
                  <Typography variant="caption" color="text.secondary" sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.7rem' }}>
                    ns/{row.namespace}
                  </Typography>
                </Paper>
              );
            })}
          </Box>
        </Paper>
      </Box>
    </Box>
  );
}
