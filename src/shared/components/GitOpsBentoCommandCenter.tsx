'use client';

import React, { useMemo } from 'react';
import {
  Box,
  Typography,
  Paper,
  Button,
  Chip,
  LinearProgress,
  alpha,
  useTheme,
} from '@mui/material';
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded';
import WarningAmberRoundedIcon from '@mui/icons-material/WarningAmberRounded';
import SyncRoundedIcon from '@mui/icons-material/SyncRounded';
import AccountTreeRoundedIcon from '@mui/icons-material/AccountTreeRounded';
import PublishedWithChangesRoundedIcon from '@mui/icons-material/PublishedWithChangesRounded';
import GitHubIcon from '@mui/icons-material/GitHub';
import HistoryRoundedIcon from '@mui/icons-material/HistoryRounded';
import { MONO_FONT_FAMILY, EASE_OUT } from '../theme/theme';
import { FluxInspectTarget, FluxResourceKind } from './FluxInspectorDrawer';

export interface GitOpsAttentionItem {
  key: string;
  kind: FluxResourceKind;
  id: string;
  name: string;
  namespace: string;
  status: 'Failed' | 'Suspended';
  message: string;
  raw: any;
}

export interface GitOpsDeliveryRow {
  key: string;
  kind: 'Kustomization' | 'HelmRelease';
  raw: any;
  id: string;
  name: string;
  namespace: string;
  sourceLabel: string;
  detailLabel: string;
  ready: boolean;
  reconciling: boolean;
  suspended: boolean;
  lastReconciledAt?: string;
  hasDrift?: boolean;
  inventory?: any[];
  inventoryCount: number;
  dependsOn: string[];
}

export interface GitOpsBentoSummaryMetrics {
  totalSources: number;
  gitCount: number;
  ociCount: number;
  bucketCount: number;
  helmRepoCount: number;
  ksCount: number;
  hrCount: number;
  totalReconcilers: number;
  readyReconcilers: number;
  failingCount: number;
  reconcilingCount: number;
  suspendedCount: number;
  imageLoopCount: number;
}

interface GitOpsBentoCommandCenterProps {
  summaryMetrics: GitOpsBentoSummaryMetrics;
  attentionItems: GitOpsAttentionItem[];
  deliveryRows: GitOpsDeliveryRow[];
  fluxState: any;
  syncingId: string | null;
  onInspect: (target: FluxInspectTarget) => void;
  onReconcile: (kind: string, id: string, name: string, withSource?: boolean) => void;
  onSwitchView: (view: 'apps' | 'pipeline' | 'stream' | 'imageloops') => void;
}

/**
 * Bento Command Center overview for Portlight GitOps Studio.
 * Combines 4 top KPI cards with a 60/40 split of recent activity & drift triage.
 */
export function GitOpsBentoCommandCenter({
  summaryMetrics,
  attentionItems,
  deliveryRows,
  fluxState,
  syncingId,
  onInspect,
  onReconcile,
  onSwitchView,
}: GitOpsBentoCommandCenterProps) {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';

  const syncHealthPct = useMemo(() => {
    if (summaryMetrics.totalReconcilers === 0) return 100;
    return Math.round((summaryMetrics.readyReconcilers / summaryMetrics.totalReconcilers) * 100);
  }, [summaryMetrics.readyReconcilers, summaryMetrics.totalReconcilers]);

  const recentActivity = useMemo(() => {
    const events: Array<{
      key: string;
      kind: FluxResourceKind;
      name: string;
      namespace: string;
      status: 'Synced' | 'Failed' | 'Suspended' | 'Reconciling';
      detail: string;
      revision?: string;
      timestamp?: string;
      raw: any;
    }> = [];

    for (const row of deliveryRows) {
      const status = row.suspended
        ? 'Suspended'
        : row.reconciling
          ? 'Reconciling'
          : row.ready
            ? 'Synced'
            : 'Failed';
      events.push({
        key: row.key,
        kind: row.kind,
        name: row.name,
        namespace: row.namespace,
        status,
        detail: `${row.sourceLabel} · ${row.detailLabel}`,
        revision: row.raw?.lastAppliedRevision || row.raw?.lastAttemptedRevision,
        timestamp: row.lastReconciledAt,
        raw: row.raw,
      });
    }

    for (const auto of fluxState?.imageUpdateAutomations || []) {
      events.push({
        key: `ImageUpdateAutomation:${auto.id}`,
        kind: 'ImageUpdateAutomation',
        name: auto.name,
        namespace: auto.namespace || 'flux-system',
        status: auto.suspended ? 'Suspended' : auto.ready !== false ? 'Synced' : 'Failed',
        detail: auto.statusMessage || `Git write-back (${auto.gitBranch || 'main'})`,
        revision: auto.lastPushCommit,
        timestamp: auto.lastPushTime || auto.lastReconciledAt,
        raw: auto,
      });
    }

    return events
      .sort((a, b) => {
        const ta = a.timestamp ? new Date(a.timestamp).getTime() : 0;
        const tb = b.timestamp ? new Date(b.timestamp).getTime() : 0;
        return tb - ta;
      })
      .slice(0, 8);
  }, [deliveryRows, fluxState]);

  const cardSx = {
    p: 2,
    borderRadius: 2.25,
    borderColor: 'divider',
    transition: `border-color 150ms ${EASE_OUT}, transform 150ms ${EASE_OUT}`,
    '@media (hover: hover) and (pointer: fine)': {
      '&:hover': {
        borderColor: isDark ? 'rgba(96, 165, 250, 0.35)' : 'rgba(37, 99, 235, 0.28)',
      },
    },
  };

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      {/* 1. Top 4 Bento KPI Cards */}
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', xl: 'repeat(4, 1fr)' },
          gap: 1.75,
        }}
      >
        {/* Sync Health */}
        <Paper variant="outlined" sx={cardSx}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 0.75 }}>
            <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 500 }}>
              Sync health
            </Typography>
            <Chip
              size="small"
              label={summaryMetrics.failingCount === 0 ? 'Healthy' : `${summaryMetrics.failingCount} failing`}
              color={summaryMetrics.failingCount === 0 ? 'success' : 'error'}
              variant="outlined"
              sx={{ height: 22, fontSize: '0.7rem', fontWeight: 600 }}
            />
          </Box>
          <Typography
            sx={{
              fontSize: '1.65rem',
              fontWeight: 600,
              fontFamily: MONO_FONT_FAMILY,
              fontVariantNumeric: 'tabular-nums',
              letterSpacing: '-0.03em',
              lineHeight: 1.15,
            }}
          >
            {syncHealthPct}%
          </Typography>
          <LinearProgress
            variant="determinate"
            value={syncHealthPct}
            color={syncHealthPct >= 90 ? 'success' : syncHealthPct >= 60 ? 'warning' : 'error'}
            sx={{ mt: 1.25, height: 6 }}
          />
          <Typography
            variant="caption"
            color="text.secondary"
            sx={{ display: 'block', mt: 0.65, fontFamily: MONO_FONT_FAMILY, fontSize: '0.7rem' }}
          >
            {summaryMetrics.readyReconcilers}/{summaryMetrics.totalReconcilers} deployers ready
          </Typography>
        </Paper>

        {/* Sources */}
        <Paper
          variant="outlined"
          onClick={() => onSwitchView('pipeline')}
          sx={{ ...cardSx, cursor: 'pointer' }}
        >
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 0.75 }}>
            <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 500 }}>
              Flux sources
            </Typography>
            <GitHubIcon sx={{ fontSize: 17, color: 'text.secondary' }} />
          </Box>
          <Typography
            sx={{
              fontSize: '1.65rem',
              fontWeight: 600,
              fontFamily: MONO_FONT_FAMILY,
              fontVariantNumeric: 'tabular-nums',
              letterSpacing: '-0.03em',
              lineHeight: 1.15,
            }}
          >
            {summaryMetrics.totalSources}
          </Typography>
          <Typography
            variant="caption"
            color="text.secondary"
            sx={{ display: 'block', mt: 1.25, fontFamily: MONO_FONT_FAMILY, fontSize: '0.7rem' }}
          >
            {summaryMetrics.gitCount} Git · {summaryMetrics.ociCount} OCI · {summaryMetrics.helmRepoCount} Helm · {summaryMetrics.bucketCount} S3
          </Typography>
        </Paper>

        {/* Active Deployers */}
        <Paper
          variant="outlined"
          onClick={() => onSwitchView('apps')}
          sx={{ ...cardSx, cursor: 'pointer' }}
        >
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 0.75 }}>
            <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 500 }}>
              GitOps deployers
            </Typography>
            <AccountTreeRoundedIcon sx={{ fontSize: 17, color: 'primary.main' }} />
          </Box>
          <Typography
            sx={{
              fontSize: '1.65rem',
              fontWeight: 600,
              fontFamily: MONO_FONT_FAMILY,
              fontVariantNumeric: 'tabular-nums',
              letterSpacing: '-0.03em',
              lineHeight: 1.15,
            }}
          >
            {summaryMetrics.totalReconcilers}
          </Typography>
          <Typography
            variant="caption"
            color="text.secondary"
            sx={{ display: 'block', mt: 1.25, fontFamily: MONO_FONT_FAMILY, fontSize: '0.7rem' }}
          >
            {summaryMetrics.ksCount} Kustomizations · {summaryMetrics.hrCount} HelmReleases
          </Typography>
        </Paper>

        {/* Image Automation Loops */}
        <Paper
          variant="outlined"
          onClick={() => onSwitchView('imageloops')}
          sx={{ ...cardSx, cursor: 'pointer' }}
        >
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 0.75 }}>
            <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 500 }}>
              Image loops
            </Typography>
            <PublishedWithChangesRoundedIcon sx={{ fontSize: 17, color: '#10b981' }} />
          </Box>
          <Typography
            sx={{
              fontSize: '1.65rem',
              fontWeight: 600,
              fontFamily: MONO_FONT_FAMILY,
              fontVariantNumeric: 'tabular-nums',
              letterSpacing: '-0.03em',
              lineHeight: 1.15,
            }}
          >
            {summaryMetrics.imageLoopCount}
          </Typography>
          <Typography
            variant="caption"
            color="text.secondary"
            sx={{ display: 'block', mt: 1.25, fontFamily: MONO_FONT_FAMILY, fontSize: '0.7rem' }}
          >
            {summaryMetrics.suspendedCount} suspended · {summaryMetrics.reconcilingCount} syncing
          </Typography>
        </Paper>
      </Box>

      {/* 2. Asymmetric 60% / 40% Bento Grid */}
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', lg: '1.45fr 1fr' },
          gap: 2,
          alignItems: 'start',
        }}
      >
        {/* Left: Recent GitOps Activity & Image Commits */}
        <Paper variant="outlined" sx={{ p: 2.25, borderRadius: 2.25 }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1.5, gap: 1 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <HistoryRoundedIcon sx={{ fontSize: 18, color: 'text.secondary' }} />
              <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                Recent GitOps Activity &amp; Reconciliations
              </Typography>
            </Box>
            <Button
              size="small"
              variant="outlined"
              onClick={() => onSwitchView('stream')}
              sx={{ textTransform: 'none', fontWeight: 600, fontSize: '0.73rem', height: 27, borderRadius: 1.5 }}
            >
              Full Stream
            </Button>
          </Box>

          {recentActivity.length === 0 ? (
            <Box sx={{ py: 4, textAlign: 'center' }}>
              <Typography variant="body2" color="text.secondary">
                No FluxCD reconcilers or image automation events found in the current scope.
              </Typography>
            </Box>
          ) : (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.9 }}>
              {recentActivity.map((ev) => {
                const statusColor =
                  ev.status === 'Synced'
                    ? '#10b981'
                    : ev.status === 'Reconciling'
                      ? '#3b82f6'
                      : ev.status === 'Suspended'
                        ? '#f59e0b'
                        : '#ef4444';

                return (
                  <Paper
                    key={ev.key}
                    variant="outlined"
                    onClick={() => onInspect({ kind: ev.kind, item: ev.raw })}
                    sx={{
                      px: 1.5,
                      py: 1,
                      borderRadius: 1.75,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 1.25,
                      transition: `border-color 140ms ${EASE_OUT}, background-color 140ms ${EASE_OUT}`,
                      '&:hover': {
                        borderColor: 'primary.main',
                        bgcolor: isDark ? 'rgba(255, 255, 255, 0.02)' : 'rgba(15, 23, 42, 0.015)',
                      },
                    }}
                  >
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, minWidth: 0, flex: 1 }}>
                      <Box
                        sx={{
                          width: 8,
                          height: 8,
                          borderRadius: '50%',
                          bgcolor: statusColor,
                          flexShrink: 0,
                        }}
                      />
                      <Box sx={{ minWidth: 0, flex: 1 }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexWrap: 'wrap' }}>
                          <Typography
                            variant="body2"
                            sx={{ fontFamily: MONO_FONT_FAMILY, fontWeight: 600, fontSize: '0.78rem' }}
                          >
                            {ev.kind}/{ev.name}
                          </Typography>
                          <Typography
                            variant="caption"
                            color="text.secondary"
                            sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.7rem' }}
                          >
                            {ev.namespace}
                          </Typography>
                        </Box>
                        <Typography
                          variant="caption"
                          color="text.secondary"
                          sx={{
                            display: 'block',
                            fontSize: '0.72rem',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {ev.detail}
                        </Typography>
                      </Box>
                    </Box>

                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexShrink: 0 }}>
                      {ev.revision && (
                        <Chip
                          size="small"
                          label={String(ev.revision).slice(0, 14)}
                          variant="outlined"
                          sx={{
                            height: 22,
                            fontSize: '0.7rem',
                            fontFamily: MONO_FONT_FAMILY,
                            fontWeight: 500,
                          }}
                        />
                      )}
                      <Chip
                        size="small"
                        label={ev.status}
                        sx={{
                          height: 22,
                          fontSize: '0.7rem',
                          fontWeight: 600,
                          bgcolor: alpha(statusColor, isDark ? 0.14 : 0.1),
                          color: statusColor,
                        }}
                      />
                    </Box>
                  </Paper>
                );
              })}
            </Box>
          )}
        </Paper>

        {/* Right: Needs Attention / Drift Triage */}
        <Paper
          variant="outlined"
          sx={{
            p: 2.25,
            borderRadius: 2.25,
            borderColor: attentionItems.length > 0 ? alpha('#ef4444', 0.32) : alpha('#10b981', 0.32),
            bgcolor:
              attentionItems.length > 0
                ? alpha('#ef4444', isDark ? 0.04 : 0.02)
                : alpha('#10b981', isDark ? 0.04 : 0.025),
          }}
        >
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1.5 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.85 }}>
              {attentionItems.length > 0 ? (
                <WarningAmberRoundedIcon sx={{ fontSize: 18, color: '#ef4444' }} />
              ) : (
                <CheckCircleRoundedIcon sx={{ fontSize: 18, color: '#10b981' }} />
              )}
              <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                {attentionItems.length > 0
                  ? `Needs Attention (${attentionItems.length})`
                  : 'All Pipelines Synced'}
              </Typography>
            </Box>
            {attentionItems.length > 0 && (
              <Chip
                size="small"
                label={`${attentionItems.filter((a) => a.status === 'Failed').length} Failed`}
                color="error"
                variant="outlined"
                sx={{ height: 22, fontSize: '0.7rem', fontWeight: 600 }}
              />
            )}
          </Box>

          {attentionItems.length === 0 ? (
            <Typography variant="body2" color="text.secondary" sx={{ fontSize: '0.8rem', lineHeight: 1.55 }}>
              All {summaryMetrics.totalSources} sources and {summaryMetrics.totalReconcilers} deployers in this scope are reconciled and healthy with zero drift.
            </Typography>
          ) : (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.9 }}>
              {attentionItems.slice(0, 6).map((att) => (
                <Paper
                  key={att.key}
                  variant="outlined"
                  onClick={() => onInspect({ kind: att.kind, item: att.raw })}
                  sx={{
                    p: 1.25,
                    borderRadius: 1.75,
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 0.75,
                    '&:hover': { borderColor: 'primary.main' },
                  }}
                >
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
                    <Typography
                      variant="body2"
                      sx={{
                        fontFamily: MONO_FONT_FAMILY,
                        fontWeight: 600,
                        fontSize: '0.76rem',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {att.kind}/{att.name}
                    </Typography>
                    <Chip
                      size="small"
                      label={att.status}
                      color={att.status === 'Failed' ? 'error' : 'warning'}
                      sx={{ height: 20, fontSize: '0.7rem', fontWeight: 600 }}
                    />
                  </Box>
                  <Typography
                    variant="caption"
                    color="text.secondary"
                    sx={{
                      fontFamily: MONO_FONT_FAMILY,
                      fontSize: '0.7rem',
                      display: '-webkit-box',
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: 'vertical',
                      overflow: 'hidden',
                    }}
                  >
                    {att.message}
                  </Typography>
                  <Box
                    sx={{ display: 'flex', justifyContent: 'flex-end', gap: 0.75 }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <Button
                      size="small"
                      variant="outlined"
                      startIcon={<SyncRoundedIcon sx={{ fontSize: 14 }} />}
                      disabled={syncingId === att.id}
                      onClick={() =>
                        onReconcile(
                          att.kind,
                          att.id,
                          att.name,
                          att.kind === 'Kustomization' || att.kind === 'HelmRelease'
                        )
                      }
                      sx={{ textTransform: 'none', fontWeight: 600, fontSize: '0.7rem', height: 25, borderRadius: 1.25 }}
                    >
                      Reconcile
                    </Button>
                  </Box>
                </Paper>
              ))}
            </Box>
          )}
        </Paper>
      </Box>
    </Box>
  );
}
