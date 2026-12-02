'use client';

import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Box,
  Typography,
  Paper,
  Button,
  Chip,
  IconButton,
  TextField,
  InputAdornment,
  Table,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  CircularProgress,
  Tooltip,
  useTheme,
  Tabs,
  Tab,
  Snackbar,
  Alert,
} from '@mui/material';
import SyncRoundedIcon from '@mui/icons-material/SyncRounded';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded';
import CompareArrowsRoundedIcon from '@mui/icons-material/CompareArrowsRounded';
import HistoryRoundedIcon from '@mui/icons-material/HistoryRounded';
import GitHubIcon from '@mui/icons-material/GitHub';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import CloudQueueRoundedIcon from '@mui/icons-material/CloudQueueRounded';
import FolderZipRoundedIcon from '@mui/icons-material/FolderZipRounded';
import StoreRoundedIcon from '@mui/icons-material/StoreRounded';
import AutoAwesomeMotionRoundedIcon from '@mui/icons-material/AutoAwesomeMotionRounded';
import WidgetsRoundedIcon from '@mui/icons-material/WidgetsRounded';
import PublishedWithChangesRoundedIcon from '@mui/icons-material/PublishedWithChangesRounded';
import PauseCircleOutlineRoundedIcon from '@mui/icons-material/PauseCircleOutlineRounded';
import PlayCircleOutlineRoundedIcon from '@mui/icons-material/PlayCircleOutlineRounded';
import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded';
import { useQueryClient } from '@tanstack/react-query';
import { MONO_FONT_FAMILY } from '../theme/theme';
import {
  useGitOpsApps,
  useFluxClusterState,
  syncGitOpsAppRequest,
  rollbackGitOpsAppRequest,
  reconcileFluxResourceRequest,
  toggleSuspendFluxResourceRequest,
  createFluxSourceRequest,
} from '../api/dashboard.api';
import { GitOpsApp, FluxKustomization } from '../types/dashboard.types';

export interface GitOpsDashboardProps {
  clusterId: string;
  namespaces?: string[];
  embedded?: boolean;
  initialTab?: number; // 30: overview, 33: git repos, 34: oci, 35: bucket, 36: helm repos, 37: kustomizations, 38: hr, 39: image automation
  onClose?: () => void;
  onSyncSidebarTab?: (tabIndex: number) => void;
}

export type GitOpsActiveTab = 'overview' | 'sources' | 'kustomizations' | 'helmreleases' | 'imageautomation' | 'history';

export default function GitOpsDashboard({
  clusterId,
  namespaces: _namespaces = [],
  embedded = true,
  initialTab = 30,
  onClose,
  onSyncSidebarTab,
}: GitOpsDashboardProps) {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  const queryClient = useQueryClient();

  // Map initialTab to top tab & source sub-type
  const resolveTabFromProps = (tabNum: number): { topTab: GitOpsActiveTab; sourceFilter: string } => {
    switch (tabNum) {
      case 33:
        return { topTab: 'sources', sourceFilter: 'GitRepository' };
      case 34:
        return { topTab: 'sources', sourceFilter: 'OCIRepository' };
      case 35:
        return { topTab: 'sources', sourceFilter: 'Bucket' };
      case 36:
        return { topTab: 'sources', sourceFilter: 'HelmRepository' };
      case 37:
        return { topTab: 'kustomizations', sourceFilter: 'all' };
      case 38:
        return { topTab: 'helmreleases', sourceFilter: 'all' };
      case 39:
        return { topTab: 'imageautomation', sourceFilter: 'all' };
      default:
        return { topTab: 'overview', sourceFilter: 'all' };
    }
  };

  const initial = resolveTabFromProps(initialTab);
  const [activeTab, setActiveTab] = useState<GitOpsActiveTab>(initial.topTab);
  const [sourceFilter, setSourceFilter] = useState<string>(initial.sourceFilter);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const internalSyncRef = useRef<number | null>(null);

  useEffect(() => {
    if (internalSyncRef.current !== null && internalSyncRef.current === initialTab) {
      internalSyncRef.current = null;
      return;
    }
    internalSyncRef.current = null;
    const res = resolveTabFromProps(initialTab);
    setActiveTab(res.topTab);
    setSourceFilter(res.sourceFilter);
  }, [initialTab]);

  const handleTabSwitch = (nextTab: GitOpsActiveTab, nextSource?: string) => {
    setActiveTab(nextTab);
    const resolvedSource =
      nextTab === 'sources' ? (nextSource !== undefined ? nextSource : 'all') : nextSource;
    if (resolvedSource !== undefined) {
      setSourceFilter(resolvedSource);
    }
    if (!onSyncSidebarTab) return;
    let mappedTab: number | null = null;
    if (nextTab === 'overview') {
      mappedTab = 30;
    } else if (nextTab === 'sources') {
      if (resolvedSource === 'OCIRepository') mappedTab = 34;
      else if (resolvedSource === 'Bucket') mappedTab = 35;
      else if (resolvedSource === 'HelmRepository') mappedTab = 36;
      else mappedTab = 33;
    } else if (nextTab === 'kustomizations') {
      mappedTab = 37;
    } else if (nextTab === 'helmreleases') {
      mappedTab = 38;
    } else if (nextTab === 'imageautomation') {
      mappedTab = 39;
    }
    if (mappedTab !== null) {
      internalSyncRef.current = mappedTab;
      onSyncSidebarTab(mappedTab);
    }
  };

  // Loading states
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [createDialogOpen, setCreateDialogOpen] = useState<boolean>(false);
  const [createSourceSubmitting, setCreateSourceSubmitting] = useState<boolean>(false);
  const [createSourceType, setCreateSourceType] = useState<'GitRepository' | 'OCIRepository' | 'Bucket' | 'HelmRepository'>('GitRepository');

  // New Source form state
  const [newSourceName, setNewSourceName] = useState<string>('');
  const [newSourceUrl, setNewSourceUrl] = useState<string>('');
  const [newSourceBranch, setNewSourceBranch] = useState<string>('main');
  const [newSourceInterval, setNewSourceInterval] = useState<string>('1m');
  const [newSourceNamespace, setNewSourceNamespace] = useState<string>('flux-system');

  // Live Kustomization Inspector Modal state
  const [inspectKustomization, setInspectKustomization] = useState<FluxKustomization | null>(null);

  // Rollback Modal state
  const [rollbackModalApp, setRollbackModalApp] = useState<GitOpsApp | null>(null);
  const [selectedRollbackSha, setSelectedRollbackSha] = useState<string>('');
  const [rollbackLoading, setRollbackLoading] = useState<boolean>(false);

  // Notification toast
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const { data: apps = [], isLoading: _appsLoading } = useGitOpsApps(clusterId);
  const { data: fluxState, isLoading: _fluxLoading } = useFluxClusterState(clusterId);

  // Reconcile Handler for FluxCD Items
  const handleReconcileFlux = async (kind: string, id: string, name: string) => {
    try {
      setSyncingId(id);
      await reconcileFluxResourceRequest(clusterId, kind, id);
      await queryClient.invalidateQueries({ queryKey: ['fluxClusterState', clusterId] });
      await queryClient.invalidateQueries({ queryKey: ['auditLogs', clusterId] });
      setToastMessage(`Triggered reconciliation for ${kind}: ${name}`);
    } catch (err: any) {
      alert(err?.message || 'Reconciliation failed');
    } finally {
      setSyncingId(null);
    }
  };

  // Toggle Suspend / Resume on a FluxCD item
  const handleToggleSuspend = async (kind: string, id: string, name: string) => {
    try {
      setSyncingId(id);
      await toggleSuspendFluxResourceRequest(clusterId, kind, id);
      await queryClient.invalidateQueries({ queryKey: ['fluxClusterState', clusterId] });
      await queryClient.invalidateQueries({ queryKey: ['auditLogs', clusterId] });
      setToastMessage(`Updated reconciliation status for ${name}`);
    } catch (err: any) {
      alert(err?.message || 'Failed to update suspension');
    } finally {
      setSyncingId(null);
    }
  };

  // Legacy sync for custom GitOps app
  const handleSyncLegacyApp = async (appId: string) => {
    try {
      setSyncingId(appId);
      await syncGitOpsAppRequest(clusterId, appId);
      await queryClient.invalidateQueries({ queryKey: ['gitopsApps', clusterId] });
      await queryClient.invalidateQueries({ queryKey: ['auditLogs', clusterId] });
      setToastMessage('GitOps application synchronized successfully!');
    } catch (err: any) {
      alert(err?.message || 'Sync failed');
    } finally {
      setSyncingId(null);
    }
  };

  // Rollback Execution
  const handleExecuteRollback = async () => {
    if (!rollbackModalApp || !selectedRollbackSha) return;
    try {
      setRollbackLoading(true);
      await rollbackGitOpsAppRequest(clusterId, rollbackModalApp.id, selectedRollbackSha);
      await queryClient.invalidateQueries({ queryKey: ['gitopsApps', clusterId] });
      await queryClient.invalidateQueries({ queryKey: ['auditLogs', clusterId] });
      setRollbackModalApp(null);
      setToastMessage(`Rolled back ${rollbackModalApp.name} to revision ${selectedRollbackSha}`);
    } catch (err: any) {
      alert(err?.message || 'Rollback failed');
    } finally {
      setRollbackLoading(false);
    }
  };

  // Summary Metrics
  const summaryMetrics = useMemo(() => {
    const gitCount = fluxState?.gitRepositories.length || 0;
    const ociCount = fluxState?.ociRepositories.length || 0;
    const bucketCount = fluxState?.buckets.length || 0;
    const helmRepoCount = fluxState?.helmRepositories.length || 0;
    const totalSources = gitCount + ociCount + bucketCount + helmRepoCount;

    const ksCount = fluxState?.kustomizations.length || 0;
    const hrCount = fluxState?.helmReleases.length || 0;
    const totalReconcilers = ksCount + hrCount;

    const readyReconcilers =
      (fluxState?.kustomizations.filter((k) => k.ready).length || 0) +
      (fluxState?.helmReleases.filter((h) => h.ready).length || 0);

    const totalSuspended =
      (fluxState?.gitRepositories.filter((r) => r.suspended).length || 0) +
      (fluxState?.ociRepositories.filter((o) => o.suspended).length || 0) +
      (fluxState?.buckets.filter((b) => b.suspended).length || 0) +
      (fluxState?.helmRepositories.filter((h) => h.suspended).length || 0) +
      (fluxState?.kustomizations.filter((k) => k.suspended).length || 0) +
      (fluxState?.helmReleases.filter((h) => h.suspended).length || 0);

    return {
      gitCount,
      ociCount,
      bucketCount,
      helmRepoCount,
      totalSources,
      totalReconcilers,
      readyReconcilers,
      totalSuspended,
      appsCount: apps.length,
    };
  }, [fluxState, apps]);

  // Filtered GitOps collections by live searchQuery
  const filteredFlux = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const matchText = (...fields: Array<string | undefined | null>) =>
      !q || fields.some((f) => Boolean(f && f.toLowerCase().includes(q)));

    return {
      gitRepositories: (fluxState?.gitRepositories || []).filter((r) =>
        matchText(r.name, r.namespace, r.url, r.branch, r.statusMessage)
      ),
      ociRepositories: (fluxState?.ociRepositories || []).filter((o) =>
        matchText(o.name, o.namespace, o.url, o.tag, o.statusMessage)
      ),
      buckets: (fluxState?.buckets || []).filter((b) =>
        matchText(b.name, b.namespace, b.bucketName, b.endpoint, b.provider)
      ),
      helmRepositories: (fluxState?.helmRepositories || []).filter((hr) =>
        matchText(hr.name, hr.namespace, hr.url, hr.type)
      ),
      kustomizations: (fluxState?.kustomizations || []).filter((k) =>
        matchText(k.name, k.namespace, k.sourceName, k.path, k.targetNamespace, k.statusMessage)
      ),
      helmReleases: (fluxState?.helmReleases || []).filter((hr) =>
        matchText(hr.name, hr.namespace, hr.chart, hr.chartSourceName, hr.targetNamespace, hr.statusMessage)
      ),
      imageRepositories: (fluxState?.imageRepositories || []).filter((ir) =>
        matchText(ir.name, ir.namespace, ir.image, ir.scanStatus)
      ),
      imagePolicies: (fluxState?.imagePolicies || []).filter((ip) =>
        matchText(ip.name, ip.namespace, ip.imageRepoRef, ip.range, ip.selectedTag)
      ),
      imageUpdateAutomations: (fluxState?.imageUpdateAutomations || []).filter((ia) =>
        matchText(ia.name, ia.namespace, ia.gitRepoRef, ia.updatePath, ia.checkoutBranch)
      ),
      apps: (apps || []).filter((app) =>
        matchText(app.name, app.repoUrl, app.destinationNamespace, app.syncStatus)
      ),
    };
  }, [fluxState, apps, searchQuery]);

  return (
    <Box
      sx={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        bgcolor: isDark ? '#0b1120' : '#f8fafc',
        borderRadius: embedded ? 2 : 0,
        overflow: 'hidden',
        border: embedded ? `1px solid ${theme.palette.divider}` : 'none',
      }}
    >
      {/* HEADER BAR */}
      <Paper
        elevation={0}
        sx={{
          p: 2,
          px: 3,
          borderBottom: `1px solid ${theme.palette.divider}`,
          bgcolor: isDark ? 'rgba(15, 23, 42, 0.95)' : 'rgba(255, 255, 255, 0.95)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 2,
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
          <Box
            sx={{
              width: 38,
              height: 38,
              borderRadius: 2,
              bgcolor: isDark ? 'rgba(168, 85, 247, 0.15)' : 'rgba(168, 85, 247, 0.1)',
              color: isDark ? '#c084fc' : '#9333ea',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <CompareArrowsRoundedIcon sx={{ fontSize: 22 }} />
          </Box>
          <Box>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <Typography variant="h6" sx={{ fontWeight: 800, letterSpacing: -0.3, fontSize: '1.05rem' }}>
                GitOps Console
              </Typography>
              <Chip
                label="FluxCD v2.x Ready"
                size="small"
                sx={{
                  height: 20,
                  fontSize: '0.65rem',
                  fontWeight: 750,
                  bgcolor: isDark ? 'rgba(168, 85, 247, 0.2)' : 'rgba(147, 51, 234, 0.1)',
                  color: isDark ? '#c084fc' : '#9333ea',
                }}
              />
            </Box>
            <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 500 }}>
              Declarative Continuous Delivery · Sources of Truth · Kustomize & Helm Controllers · Image Automation
            </Typography>
          </Box>
        </Box>

        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <TextField
            size="small"
            placeholder="Search GitOps objects..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            slotProps={{
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchRoundedIcon sx={{ fontSize: 16, color: 'text.secondary' }} />
                  </InputAdornment>
                ),
              },
            }}
            sx={{
              '& .MuiInputBase-root': { height: 32, fontSize: '0.78rem', borderRadius: 1.5, width: 210 },
            }}
          />

          <Button
            size="small"
            variant="contained"
            color="primary"
            startIcon={<AddRoundedIcon sx={{ fontSize: 17 }} />}
            onClick={() => setCreateDialogOpen(true)}
            sx={{
              height: 32,
              fontSize: '0.75rem',
              fontWeight: 750,
              borderRadius: 1.5,
              textTransform: 'none',
              px: 1.6,
            }}
          >
            Add Source (SOT)
          </Button>

          {!embedded && onClose && (
            <IconButton
              size="small"
              aria-label="Close GitOps view"
              onClick={onClose}
              sx={{ border: `1px solid ${theme.palette.divider}` }}
            >
              <CloseRoundedIcon fontSize="small" />
            </IconButton>
          )}
        </Box>
      </Paper>

      {/* NAVIGATION TABS */}
      <Box sx={{ borderBottom: 1, borderColor: 'divider', px: 3, bgcolor: isDark ? '#0f172a' : '#ffffff' }}>
        <Tabs
          value={activeTab}
          onChange={(_, val) => handleTabSwitch(val as GitOpsActiveTab)}
          sx={{
            minHeight: 44,
            '& .MuiTab-root': {
              minHeight: 44,
              textTransform: 'none',
              fontWeight: 700,
              fontSize: '0.82rem',
              px: 2,
              gap: 0.8,
            },
          }}
        >
          <Tab value="overview" label="Overview & Health" icon={<CheckCircleRoundedIcon sx={{ fontSize: 17 }} />} iconPosition="start" />
          <Tab
            value="sources"
            label={`Sources of Truth (${summaryMetrics.totalSources})`}
            icon={<GitHubIcon sx={{ fontSize: 16 }} />}
            iconPosition="start"
          />
          <Tab
            value="kustomizations"
            label={`Kustomizations (${fluxState?.kustomizations.length || 0})`}
            icon={<AutoAwesomeMotionRoundedIcon sx={{ fontSize: 17 }} />}
            iconPosition="start"
          />
          <Tab
            value="helmreleases"
            label={`Helm Releases HR (${fluxState?.helmReleases.length || 0})`}
            icon={<WidgetsRoundedIcon sx={{ fontSize: 17 }} />}
            iconPosition="start"
          />
          <Tab
            value="imageautomation"
            label="Image Automations"
            icon={<PublishedWithChangesRoundedIcon sx={{ fontSize: 17 }} />}
            iconPosition="start"
          />
          <Tab
            value="history"
            label="Sync Audit"
            icon={<HistoryRoundedIcon sx={{ fontSize: 17 }} />}
            iconPosition="start"
          />
        </Tabs>
      </Box>

      {/* TAB CONTENT CONTAINER */}
      <Box sx={{ flexGrow: 1, overflowY: 'auto', p: 3 }}>
        {/* ======================================================== */}
        {/* TAB 0: OVERVIEW & ARCHITECTURE */}
        {/* ======================================================== */}
        {activeTab === 'overview' && (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            {/* KPI STATS ROW */}
            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 2 }}>
              <Paper
                variant="outlined"
                onClick={() => handleTabSwitch('sources', 'all')}
                sx={{
                  p: 2,
                  borderRadius: 2,
                  bgcolor: isDark ? 'rgba(15, 23, 42, 0.7)' : '#ffffff',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 1.5,
                  cursor: 'pointer',
                  '&:hover': { borderColor: 'primary.main' },
                }}
              >
                <Box sx={{ p: 1, borderRadius: 1.5, bgcolor: 'rgba(59, 130, 246, 0.1)', color: '#3b82f6' }}>
                  <GitHubIcon sx={{ fontSize: 24 }} />
                </Box>
                <Box sx={{ minWidth: 0 }}>
                  <Typography variant="h5" sx={{ fontWeight: 800, fontFamily: MONO_FONT_FAMILY }}>
                    {summaryMetrics.totalSources}
                  </Typography>
                  <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600, display: 'block' }}>
                    Sources of Truth (SOT)
                  </Typography>
                  <Typography variant="caption" sx={{ color: 'text.secondary', fontFamily: MONO_FONT_FAMILY, fontSize: '0.7rem' }}>
                    {summaryMetrics.gitCount} Git · {summaryMetrics.ociCount} OCI · {summaryMetrics.bucketCount} S3 · {summaryMetrics.helmRepoCount} Helm
                  </Typography>
                </Box>
              </Paper>

              <Paper
                variant="outlined"
                onClick={() => handleTabSwitch('kustomizations')}
                sx={{
                  p: 2,
                  borderRadius: 2,
                  bgcolor: isDark ? 'rgba(15, 23, 42, 0.7)' : '#ffffff',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 1.5,
                  cursor: 'pointer',
                  '&:hover': { borderColor: 'success.main' },
                }}
              >
                <Box sx={{ p: 1, borderRadius: 1.5, bgcolor: 'rgba(16, 185, 129, 0.1)', color: '#10b981' }}>
                  <CheckCircleRoundedIcon sx={{ fontSize: 24 }} />
                </Box>
                <Box>
                  <Typography variant="h5" sx={{ fontWeight: 800, fontFamily: MONO_FONT_FAMILY }}>
                    {summaryMetrics.readyReconcilers}/{summaryMetrics.totalReconcilers}
                  </Typography>
                  <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600 }}>
                    Healthy Reconcilers (KS &amp; HR)
                  </Typography>
                </Box>
              </Paper>

              <Paper
                variant="outlined"
                onClick={() => handleTabSwitch('helmreleases')}
                sx={{
                  p: 2,
                  borderRadius: 2,
                  bgcolor: isDark ? 'rgba(15, 23, 42, 0.7)' : '#ffffff',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 1.5,
                  cursor: 'pointer',
                  '&:hover': { borderColor: 'secondary.main' },
                }}
              >
                <Box sx={{ p: 1, borderRadius: 1.5, bgcolor: 'rgba(168, 85, 247, 0.1)', color: '#a855f7' }}>
                  <AutoAwesomeMotionRoundedIcon sx={{ fontSize: 24 }} />
                </Box>
                <Box>
                  <Typography variant="h5" sx={{ fontWeight: 800, fontFamily: MONO_FONT_FAMILY }}>
                    {summaryMetrics.totalReconcilers}
                  </Typography>
                  <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600 }}>
                    Active Reconcilers ({fluxState?.kustomizations.length || 0} KS · {fluxState?.helmReleases.length || 0} HR)
                  </Typography>
                </Box>
              </Paper>

              <Paper
                variant="outlined"
                sx={{
                  p: 2,
                  borderRadius: 2,
                  bgcolor: isDark ? 'rgba(15, 23, 42, 0.7)' : '#ffffff',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 1.5,
                }}
              >
                <Box sx={{ p: 1, borderRadius: 1.5, bgcolor: 'rgba(245, 158, 11, 0.1)', color: '#f59e0b' }}>
                  <PauseCircleOutlineRoundedIcon sx={{ fontSize: 24 }} />
                </Box>
                <Box>
                  <Typography variant="h5" sx={{ fontWeight: 800, fontFamily: MONO_FONT_FAMILY }}>
                    {summaryMetrics.totalSuspended}
                  </Typography>
                  <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600 }}>
                    Suspended Sync Objects
                  </Typography>
                </Box>
              </Paper>
            </Box>

            {/* FLUX CONTROLLERS HEALTH STRIP */}
            <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1.5, gap: 1 }}>
                <Typography variant="subtitle2" sx={{ fontWeight: 800 }}>
                  In-Cluster FluxCD Controllers Status
                </Typography>
                {fluxState?.lastSyncedAt && (
                  <Typography variant="caption" color="text.secondary">
                    Live cluster query · {new Date(fluxState.lastSyncedAt).toLocaleTimeString()}
                  </Typography>
                )}
              </Box>
              {fluxState?.error ? (
                <Alert severity="warning" sx={{ borderRadius: 1.5 }}>
                  {fluxState.error}
                </Alert>
              ) : (fluxState?.controllers || []).length === 0 ? (
                <Alert severity="info" sx={{ borderRadius: 1.5 }}>
                  {fluxState?.fluxInstalled
                    ? 'FluxCD Custom Resource Definitions are present on this cluster, but controller pods were not detected in accessible namespaces.'
                    : 'FluxCD controllers and GitOps CRDs (source.toolkit.fluxcd.io, kustomize.toolkit.fluxcd.io) were not detected on this cluster.'}
                </Alert>
              ) : (
                <Box
                  sx={{
                    display: 'grid',
                    gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(3, 1fr)' },
                    gap: 1.5,
                  }}
                >
                  {(fluxState?.controllers || []).map((c) => (
                    <Paper
                      key={`${c.namespace}-${c.name}`}
                      variant="outlined"
                      sx={{ p: 1.5, borderRadius: 1.5, bgcolor: isDark ? 'rgba(255,255,255,0.02)' : 'rgba(0,0,0,0.01)', minWidth: 0 }}
                    >
                      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 0.5, gap: 1, minWidth: 0 }}>
                        <Tooltip title={c.name}>
                          <Typography
                            variant="caption"
                            sx={{
                              fontWeight: 700,
                              fontFamily: MONO_FONT_FAMILY,
                              fontSize: '0.74rem',
                              color: 'primary.main',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                              minWidth: 0,
                            }}
                          >
                            {c.name}
                          </Typography>
                        </Tooltip>
                        <Chip
                          label={c.ready ? 'Ready' : c.status}
                          size="small"
                          color={c.ready ? 'success' : 'warning'}
                          sx={{ height: 20, fontSize: '0.7rem', fontWeight: 700, flexShrink: 0 }}
                        />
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
                        {c.version} · {c.namespace} · {c.objects}
                      </Typography>
                    </Paper>
                  ))}
                </Box>
              )}
            </Paper>

            {/* ACTIVE DELIVERY PIPELINES */}
            <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1.75, gap: 1, flexWrap: 'wrap' }}>
                <Box>
                  <Typography variant="subtitle2" sx={{ fontWeight: 800 }}>
                    Active Delivery Pipelines
                  </Typography>
                  <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.74rem' }}>
                    Live Source → Reconciler delivery chains with direct reconcile and suspend controls
                  </Typography>
                </Box>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <Button
                    variant="outlined"
                    size="small"
                    onClick={() => handleTabSwitch('sources', 'all')}
                    sx={{ textTransform: 'none', fontWeight: 700, fontSize: '0.74rem', borderRadius: 1.5 }}
                  >
                    All Sources ({summaryMetrics.totalSources})
                  </Button>
                  <Button
                    variant="outlined"
                    size="small"
                    onClick={() => handleTabSwitch('kustomizations')}
                    sx={{ textTransform: 'none', fontWeight: 700, fontSize: '0.74rem', borderRadius: 1.5 }}
                  >
                    Kustomizations ({fluxState?.kustomizations.length || 0})
                  </Button>
                </Box>
              </Box>

              {(() => {
                const pipelines = [
                  ...(fluxState?.kustomizations || []).map((k) => ({
                    key: `ks-${k.id}`,
                    id: k.id,
                    kind: 'Kustomization' as const,
                    name: k.name,
                    namespace: k.namespace,
                    sourceLabel: `${k.sourceKind}/${k.sourceName}`,
                    detailLabel: k.path || './',
                    ready: k.ready,
                    suspended: k.suspended,
                    lastReconciledAt: k.lastReconciledAt,
                  })),
                  ...(fluxState?.helmReleases || []).map((hr) => ({
                    key: `hr-${hr.id}`,
                    id: hr.id,
                    kind: 'HelmRelease' as const,
                    name: hr.name,
                    namespace: hr.namespace,
                    sourceLabel: `${hr.chartSourceKind}/${hr.chartSourceName}`,
                    detailLabel: hr.chart ? `${hr.chart}${hr.version ? `@${hr.version}` : ''}` : 'Helm chart',
                    ready: hr.ready,
                    suspended: hr.suspended,
                    lastReconciledAt: hr.lastReconciledAt,
                  })),
                ].slice(0, 6);

                if (pipelines.length === 0) {
                  return (
                    <Box
                      sx={{
                        p: 2.5,
                        borderRadius: 1.5,
                        border: `1px dashed ${theme.palette.divider}`,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: 2,
                      }}
                    >
                      <Box>
                        <Typography variant="body2" sx={{ fontWeight: 700 }}>
                          No active delivery pipelines detected yet
                        </Typography>
                        <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.74rem' }}>
                          Connect a GitRepository, OCIRepository, or HelmRepository source to begin continuous reconciliation.
                        </Typography>
                      </Box>
                      <Button
                        size="small"
                        variant="contained"
                        startIcon={<AddRoundedIcon sx={{ fontSize: 16 }} />}
                        onClick={() => setCreateDialogOpen(true)}
                        sx={{ textTransform: 'none', fontWeight: 700, borderRadius: 1.5 }}
                      >
                        Add Source (SOT)
                      </Button>
                    </Box>
                  );
                }

                return (
                  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                    {pipelines.map((p) => (
                      <Paper
                        key={p.key}
                        variant="outlined"
                        sx={{
                          px: 1.75,
                          py: 1.15,
                          borderRadius: 1.5,
                          bgcolor: isDark ? 'rgba(255,255,255,0.02)' : '#ffffff',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          flexWrap: 'wrap',
                          gap: 1.5,
                        }}
                      >
                        {/* Stage 1 -> Stage 2 */}
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, minWidth: 0, flexWrap: 'wrap' }}>
                          <Chip
                            size="small"
                            label={p.sourceLabel}
                            sx={{
                              height: 22,
                              fontFamily: MONO_FONT_FAMILY,
                              fontSize: '0.72rem',
                              fontWeight: 600,
                              bgcolor: isDark ? 'rgba(59,130,246,0.12)' : 'rgba(37,99,235,0.08)',
                              color: isDark ? '#93c5fd' : '#1d4ed8',
                              borderRadius: 1,
                            }}
                          />
                          <ArrowForwardRoundedIcon sx={{ fontSize: 15, color: 'text.secondary' }} />
                          <Box sx={{ minWidth: 0 }}>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                              <Typography
                                variant="body2"
                                sx={{ fontFamily: MONO_FONT_FAMILY, fontWeight: 700, fontSize: '0.78rem' }}
                              >
                                {p.kind}: {p.name}
                              </Typography>
                              <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.72rem' }}>
                                ({p.namespace})
                              </Typography>
                            </Box>
                            <Typography
                              variant="caption"
                              color="text.secondary"
                              sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.7rem', display: 'block' }}
                            >
                              {p.detailLabel}
                            </Typography>
                          </Box>
                        </Box>

                        {/* Stage 3: Status + Controls */}
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexShrink: 0 }}>
                          <Chip
                            size="small"
                            label={p.suspended ? 'Suspended' : p.ready ? 'Synced' : 'Reconciling'}
                            color={p.suspended ? 'warning' : p.ready ? 'success' : 'info'}
                            sx={{ height: 22, fontSize: '0.7rem', fontWeight: 700 }}
                          />
                          {p.lastReconciledAt && (
                            <Typography
                              variant="caption"
                              color="text.secondary"
                              sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.7rem' }}
                            >
                              {p.lastReconciledAt}
                            </Typography>
                          )}
                          <Tooltip title="Trigger Reconcile">
                            <span>
                              <IconButton
                                size="small"
                                aria-label={`Reconcile ${p.kind} ${p.name}`}
                                disabled={syncingId === p.id}
                                onClick={() => handleReconcileFlux(p.kind, p.id, p.name)}
                                sx={{ border: `1px solid ${theme.palette.divider}`, borderRadius: 1 }}
                              >
                                <SyncRoundedIcon sx={{ fontSize: 15 }} />
                              </IconButton>
                            </span>
                          </Tooltip>
                          <Tooltip title={p.suspended ? 'Resume Reconciliation' : 'Suspend Reconciliation'}>
                            <span>
                              <IconButton
                                size="small"
                                aria-label={`${p.suspended ? 'Resume' : 'Suspend'} ${p.kind} ${p.name}`}
                                disabled={syncingId === p.id}
                                onClick={() => handleToggleSuspend(p.kind, p.id, p.name)}
                                sx={{ border: `1px solid ${theme.palette.divider}`, borderRadius: 1 }}
                              >
                                {p.suspended ? (
                                  <PlayCircleOutlineRoundedIcon sx={{ fontSize: 15 }} />
                                ) : (
                                  <PauseCircleOutlineRoundedIcon sx={{ fontSize: 15 }} />
                                )}
                              </IconButton>
                            </span>
                          </Tooltip>
                        </Box>
                      </Paper>
                    ))}
                  </Box>
                );
              })()}
            </Paper>

            {/* QUICK ACTIONS OVERVIEW */}
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 2 }}>
              <Paper variant="outlined" sx={{ p: 2.25, borderRadius: 2 }}>
                <Typography variant="subtitle2" sx={{ fontWeight: 800, mb: 0.75 }}>
                  Source of Truth (SOT) Status
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 1.75, fontSize: '0.8rem' }}>
                  Manage Git repositories, OCI artifacts, and S3 buckets feeding your cluster state.
                </Typography>
                <Button
                  variant="outlined"
                  size="small"
                  onClick={() => handleTabSwitch('sources', 'all')}
                  sx={{ textTransform: 'none', fontWeight: 700, borderRadius: 1.5 }}
                >
                  View All Sources ({summaryMetrics.totalSources})
                </Button>
              </Paper>

              <Paper variant="outlined" sx={{ p: 2.25, borderRadius: 2 }}>
                <Typography variant="subtitle2" sx={{ fontWeight: 800, mb: 0.75 }}>
                  Helm Releases &amp; Image Automation
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 1.75, fontSize: '0.8rem' }}>
                  Monitor declarative Helm releases, inspect diffs, and manage automated tag policies.
                </Typography>
                <Button
                  variant="outlined"
                  size="small"
                  onClick={() => handleTabSwitch('helmreleases')}
                  sx={{ textTransform: 'none', fontWeight: 700, borderRadius: 1.5 }}
                >
                  Inspect Helm Releases ({fluxState?.helmReleases.length || 0})
                </Button>
              </Paper>
            </Box>
          </Box>
        )}

        {/* ======================================================== */}
        {/* TAB 1: SOURCES OF TRUTH (SOT) */}
        {/* ======================================================== */}
        {activeTab === 'sources' && (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            {/* Filter pills row with live counts */}
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
              {[
                { id: 'all', label: `All Sources (${summaryMetrics.totalSources})` },
                { id: 'GitRepository', label: `Git Repositories (${summaryMetrics.gitCount})` },
                { id: 'OCIRepository', label: `OCI Repositories (${summaryMetrics.ociCount})` },
                { id: 'Bucket', label: `Buckets (${summaryMetrics.bucketCount})` },
                { id: 'HelmRepository', label: `Helm Repositories (${summaryMetrics.helmRepoCount})` },
              ].map((pill) => (
                <Chip
                  key={pill.id}
                  label={pill.label}
                  size="small"
                  clickable
                  onClick={() => handleTabSwitch('sources', pill.id)}
                  color={sourceFilter === pill.id ? 'primary' : 'default'}
                  variant={sourceFilter === pill.id ? 'filled' : 'outlined'}
                  sx={{ fontWeight: 700, fontSize: '0.72rem' }}
                />
              ))}
            </Box>

            {/* Sources Table */}
            <Paper variant="outlined" sx={{ borderRadius: 2, overflowX: 'auto' }}>
              <Table size="small">
                <TableHead sx={{ bgcolor: 'action.hover' }}>
                  <TableRow>
                    <TableCell>Kind</TableCell>
                    <TableCell>Source Name</TableCell>
                    <TableCell>Namespace</TableCell>
                    <TableCell>Target URL / Bucket</TableCell>
                    <TableCell>Reference / Branch</TableCell>
                    <TableCell>Interval</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell align="right">Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {/* GitRepositories */}
                  {(sourceFilter === 'all' || sourceFilter === 'GitRepository') &&
                    filteredFlux.gitRepositories.map((r) => (
                      <TableRow key={r.id} hover>
                        <TableCell>
                          <Chip label="GitRepository" size="small" icon={<GitHubIcon sx={{ fontSize: 14 }} />} sx={{ fontSize: '0.7rem', fontWeight: 700 }} />
                        </TableCell>
                        <TableCell sx={{ fontWeight: 700, color: 'primary.main', fontFamily: MONO_FONT_FAMILY }}>{r.name}</TableCell>
                        <TableCell><Chip label={r.namespace} size="small" sx={{ fontSize: '0.7rem' }} /></TableCell>
                        <TableCell sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.75rem', color: 'text.secondary', maxWidth: 340, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.url}</TableCell>
                        <TableCell><Chip label={r.branch || r.tag || r.semver || 'HEAD'} size="small" variant="outlined" sx={{ fontSize: '0.7rem' }} /></TableCell>
                        <TableCell sx={{ fontSize: '0.75rem', fontFamily: MONO_FONT_FAMILY }}>{r.interval}</TableCell>
                        <TableCell>
                          <Chip
                            label={r.suspended ? 'Suspended' : r.ready ? 'Ready' : 'Failed'}
                            size="small"
                            color={r.suspended ? 'warning' : r.ready ? 'success' : 'error'}
                            sx={{ fontSize: '0.7rem', fontWeight: 700 }}
                          />
                        </TableCell>
                        <TableCell align="right">
                          <Box sx={{ display: 'flex', gap: 0.5, justifyContent: 'flex-end' }}>
                            <Tooltip title="Trigger Reconcile Now">
                              <IconButton
                                size="small"
                                aria-label={`Reconcile GitRepository ${r.name}`}
                                onClick={() => handleReconcileFlux('GitRepository', r.id, r.name)}
                                disabled={syncingId === r.id}
                              >
                                <SyncRoundedIcon sx={{ fontSize: 17 }} />
                              </IconButton>
                            </Tooltip>
                            <Tooltip title={r.suspended ? 'Resume Reconciliation' : 'Suspend Reconciliation'}>
                              <IconButton
                                size="small"
                                aria-label={`${r.suspended ? 'Resume' : 'Suspend'} GitRepository ${r.name}`}
                                onClick={() => handleToggleSuspend('GitRepository', r.id, r.name)}
                                color={r.suspended ? 'warning' : 'default'}
                              >
                                {r.suspended ? <PlayCircleOutlineRoundedIcon sx={{ fontSize: 17 }} /> : <PauseCircleOutlineRoundedIcon sx={{ fontSize: 17 }} />}
                              </IconButton>
                            </Tooltip>
                          </Box>
                        </TableCell>
                      </TableRow>
                    ))}

                  {/* OCIRepositories */}
                  {(sourceFilter === 'all' || sourceFilter === 'OCIRepository') &&
                    filteredFlux.ociRepositories.map((o) => (
                      <TableRow key={o.id} hover>
                        <TableCell>
                          <Chip label="OCIRepository" size="small" icon={<CloudQueueRoundedIcon sx={{ fontSize: 14 }} />} sx={{ fontSize: '0.7rem', fontWeight: 700 }} />
                        </TableCell>
                        <TableCell sx={{ fontWeight: 700, color: 'primary.main', fontFamily: MONO_FONT_FAMILY }}>{o.name}</TableCell>
                        <TableCell><Chip label={o.namespace} size="small" sx={{ fontSize: '0.7rem' }} /></TableCell>
                        <TableCell sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.75rem', color: 'text.secondary', maxWidth: 340, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{o.url}</TableCell>
                        <TableCell><Chip label={o.tag || 'latest'} size="small" variant="outlined" sx={{ fontSize: '0.7rem' }} /></TableCell>
                        <TableCell sx={{ fontSize: '0.75rem', fontFamily: MONO_FONT_FAMILY }}>{o.interval}</TableCell>
                        <TableCell>
                          <Chip
                            label={o.suspended ? 'Suspended' : o.ready ? 'Ready' : 'Failed'}
                            size="small"
                            color={o.suspended ? 'warning' : o.ready ? 'success' : 'error'}
                            sx={{ fontSize: '0.7rem', fontWeight: 700 }}
                          />
                        </TableCell>
                        <TableCell align="right">
                          <Box sx={{ display: 'flex', gap: 0.5, justifyContent: 'flex-end' }}>
                            <Tooltip title="Trigger Reconcile Now">
                              <IconButton
                                size="small"
                                aria-label={`Reconcile OCIRepository ${o.name}`}
                                onClick={() => handleReconcileFlux('OCIRepository', o.id, o.name)}
                                disabled={syncingId === o.id}
                              >
                                <SyncRoundedIcon sx={{ fontSize: 17 }} />
                              </IconButton>
                            </Tooltip>
                            <Tooltip title={o.suspended ? 'Resume Reconciliation' : 'Suspend Reconciliation'}>
                              <IconButton
                                size="small"
                                aria-label={`${o.suspended ? 'Resume' : 'Suspend'} OCIRepository ${o.name}`}
                                onClick={() => handleToggleSuspend('OCIRepository', o.id, o.name)}
                                color={o.suspended ? 'warning' : 'default'}
                              >
                                {o.suspended ? <PlayCircleOutlineRoundedIcon sx={{ fontSize: 17 }} /> : <PauseCircleOutlineRoundedIcon sx={{ fontSize: 17 }} />}
                              </IconButton>
                            </Tooltip>
                          </Box>
                        </TableCell>
                      </TableRow>
                    ))}

                  {/* Buckets */}
                  {(sourceFilter === 'all' || sourceFilter === 'Bucket') &&
                    filteredFlux.buckets.map((b) => (
                      <TableRow key={b.id} hover>
                        <TableCell>
                          <Chip label="Bucket (S3)" size="small" icon={<FolderZipRoundedIcon sx={{ fontSize: 14 }} />} sx={{ fontSize: '0.7rem', fontWeight: 700 }} />
                        </TableCell>
                        <TableCell sx={{ fontWeight: 700, color: 'primary.main', fontFamily: MONO_FONT_FAMILY }}>{b.name}</TableCell>
                        <TableCell><Chip label={b.namespace} size="small" sx={{ fontSize: '0.7rem' }} /></TableCell>
                        <TableCell sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.75rem', color: 'text.secondary' }}>{b.bucketName} ({b.endpoint})</TableCell>
                        <TableCell><Chip label={b.provider} size="small" variant="outlined" sx={{ fontSize: '0.7rem' }} /></TableCell>
                        <TableCell sx={{ fontSize: '0.75rem', fontFamily: MONO_FONT_FAMILY }}>{b.interval}</TableCell>
                        <TableCell>
                          <Chip
                            label={b.suspended ? 'Suspended' : b.ready ? 'Ready' : 'Failed'}
                            size="small"
                            color={b.suspended ? 'warning' : b.ready ? 'success' : 'error'}
                            sx={{ fontSize: '0.7rem', fontWeight: 700 }}
                          />
                        </TableCell>
                        <TableCell align="right">
                          <Box sx={{ display: 'flex', gap: 0.5, justifyContent: 'flex-end' }}>
                            <Tooltip title="Trigger Reconcile Now">
                              <IconButton
                                size="small"
                                aria-label={`Reconcile Bucket ${b.name}`}
                                onClick={() => handleReconcileFlux('Bucket', b.id, b.name)}
                                disabled={syncingId === b.id}
                              >
                                <SyncRoundedIcon sx={{ fontSize: 17 }} />
                              </IconButton>
                            </Tooltip>
                            <Tooltip title={b.suspended ? 'Resume Reconciliation' : 'Suspend Reconciliation'}>
                              <IconButton
                                size="small"
                                aria-label={`${b.suspended ? 'Resume' : 'Suspend'} Bucket ${b.name}`}
                                onClick={() => handleToggleSuspend('Bucket', b.id, b.name)}
                                color={b.suspended ? 'warning' : 'default'}
                              >
                                {b.suspended ? <PlayCircleOutlineRoundedIcon sx={{ fontSize: 17 }} /> : <PauseCircleOutlineRoundedIcon sx={{ fontSize: 17 }} />}
                              </IconButton>
                            </Tooltip>
                          </Box>
                        </TableCell>
                      </TableRow>
                    ))}

                  {/* HelmRepositories */}
                  {(sourceFilter === 'all' || sourceFilter === 'HelmRepository') &&
                    filteredFlux.helmRepositories.map((hr) => (
                      <TableRow key={hr.id} hover>
                        <TableCell>
                          <Chip label="HelmRepository" size="small" icon={<StoreRoundedIcon sx={{ fontSize: 14 }} />} sx={{ fontSize: '0.7rem', fontWeight: 700 }} />
                        </TableCell>
                        <TableCell sx={{ fontWeight: 700, color: 'primary.main', fontFamily: MONO_FONT_FAMILY }}>{hr.name}</TableCell>
                        <TableCell><Chip label={hr.namespace} size="small" sx={{ fontSize: '0.7rem' }} /></TableCell>
                        <TableCell sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.75rem', color: 'text.secondary', maxWidth: 340, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{hr.url}</TableCell>
                        <TableCell><Chip label={hr.type} size="small" variant="outlined" sx={{ fontSize: '0.7rem' }} /></TableCell>
                        <TableCell sx={{ fontSize: '0.75rem', fontFamily: MONO_FONT_FAMILY }}>{hr.interval}</TableCell>
                        <TableCell>
                          <Chip
                            label={hr.suspended ? 'Suspended' : hr.ready ? 'Ready' : 'Failed'}
                            size="small"
                            color={hr.suspended ? 'warning' : hr.ready ? 'success' : 'error'}
                            sx={{ fontSize: '0.7rem', fontWeight: 700 }}
                          />
                        </TableCell>
                        <TableCell align="right">
                          <Box sx={{ display: 'flex', gap: 0.5, justifyContent: 'flex-end' }}>
                            <Tooltip title="Trigger Reconcile Now">
                              <IconButton
                                size="small"
                                aria-label={`Reconcile HelmRepository ${hr.name}`}
                                onClick={() => handleReconcileFlux('HelmRepository', hr.id, hr.name)}
                                disabled={syncingId === hr.id}
                              >
                                <SyncRoundedIcon sx={{ fontSize: 17 }} />
                              </IconButton>
                            </Tooltip>
                            <Tooltip title={hr.suspended ? 'Resume Reconciliation' : 'Suspend Reconciliation'}>
                              <IconButton
                                size="small"
                                aria-label={`${hr.suspended ? 'Resume' : 'Suspend'} HelmRepository ${hr.name}`}
                                onClick={() => handleToggleSuspend('HelmRepository', hr.id, hr.name)}
                                color={hr.suspended ? 'warning' : 'default'}
                              >
                                {hr.suspended ? <PlayCircleOutlineRoundedIcon sx={{ fontSize: 17 }} /> : <PauseCircleOutlineRoundedIcon sx={{ fontSize: 17 }} />}
                              </IconButton>
                            </Tooltip>
                          </Box>
                        </TableCell>
                      </TableRow>
                    ))}

                  {(() => {
                    const visibleCount =
                      ((sourceFilter === 'all' || sourceFilter === 'GitRepository') ? filteredFlux.gitRepositories.length : 0) +
                      ((sourceFilter === 'all' || sourceFilter === 'OCIRepository') ? filteredFlux.ociRepositories.length : 0) +
                      ((sourceFilter === 'all' || sourceFilter === 'Bucket') ? filteredFlux.buckets.length : 0) +
                      ((sourceFilter === 'all' || sourceFilter === 'HelmRepository') ? filteredFlux.helmRepositories.length : 0);
                    if (visibleCount > 0) return null;
                    return (
                      <TableRow>
                        <TableCell colSpan={8} sx={{ py: 4, textAlign: 'center', color: 'text.secondary' }}>
                          No matching {sourceFilter === 'all' ? 'FluxCD sources' : sourceFilter} found in this cluster.
                        </TableCell>
                      </TableRow>
                    );
                  })()}
                </TableBody>
              </Table>
            </Paper>
          </Box>
        )}

        {/* ======================================================== */}
        {/* TAB 2: KUSTOMIZATIONS */}
        {/* ======================================================== */}
        {activeTab === 'kustomizations' && (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <Paper variant="outlined" sx={{ borderRadius: 2, overflowX: 'auto' }}>
              <Table size="small">
                <TableHead sx={{ bgcolor: 'action.hover' }}>
                  <TableRow>
                    <TableCell>Kustomization Name</TableCell>
                    <TableCell>Namespace</TableCell>
                    <TableCell>Source Ref</TableCell>
                    <TableCell>Target Path</TableCell>
                    <TableCell>Target Namespace</TableCell>
                    <TableCell>Prune</TableCell>
                    <TableCell>Last Applied</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell align="right">Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {filteredFlux.kustomizations.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={9} sx={{ py: 4, textAlign: 'center', color: 'text.secondary' }}>
                        No Kustomization resources found matching your filter.
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredFlux.kustomizations.map((k) => (
                      <TableRow key={k.id} hover>
                        <TableCell sx={{ fontWeight: 700, color: 'primary.main', fontFamily: MONO_FONT_FAMILY, maxWidth: 210, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          <Tooltip title={k.name}><span>{k.name}</span></Tooltip>
                        </TableCell>
                        <TableCell><Chip label={k.namespace} size="small" sx={{ fontSize: '0.7rem' }} /></TableCell>
                        <TableCell>
                          <Chip
                            label={`${k.sourceKind}/${k.sourceName}`}
                            size="small"
                            variant="outlined"
                            sx={{ fontSize: '0.7rem', fontWeight: 600, fontFamily: MONO_FONT_FAMILY }}
                          />
                        </TableCell>
                        <TableCell sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.74rem', maxWidth: 210, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          <Tooltip title={k.path}><span>{k.path}</span></Tooltip>
                        </TableCell>
                        <TableCell sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.74rem' }}>{k.targetNamespace || 'default'}</TableCell>
                        <TableCell>
                          <Chip
                            label={k.prune ? 'Enabled' : 'Disabled'}
                            size="small"
                            color={k.prune ? 'success' : 'default'}
                            sx={{ fontSize: '0.7rem', height: 20 }}
                          />
                        </TableCell>
                        <TableCell sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.72rem', color: 'text.secondary', whiteSpace: 'nowrap' }}>
                          {k.lastAppliedRevision}
                        </TableCell>
                        <TableCell>
                          <Chip
                            label={k.suspended ? 'Suspended' : k.ready ? 'Applied' : 'Failed'}
                            size="small"
                            color={k.suspended ? 'warning' : k.ready ? 'success' : 'error'}
                            sx={{ fontSize: '0.7rem', fontWeight: 700 }}
                          />
                        </TableCell>
                        <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                          <Box sx={{ display: 'inline-flex', gap: 0.5, justifyContent: 'flex-end' }}>
                            <Tooltip title="Reconcile Kustomization">
                              <IconButton
                                size="small"
                                aria-label={`Reconcile Kustomization ${k.name}`}
                                onClick={() => handleReconcileFlux('Kustomization', k.id, k.name)}
                                disabled={syncingId === k.id}
                              >
                                <SyncRoundedIcon sx={{ fontSize: 17 }} />
                              </IconButton>
                            </Tooltip>
                            <Tooltip title="Inspect Live Status & Revision Details">
                              <IconButton
                                size="small"
                                aria-label={`Inspect Kustomization ${k.name}`}
                                onClick={() => setInspectKustomization(k)}
                              >
                                <CompareArrowsRoundedIcon sx={{ fontSize: 17, color: 'secondary.main' }} />
                              </IconButton>
                            </Tooltip>
                            <Tooltip title={k.suspended ? 'Resume' : 'Suspend'}>
                              <IconButton
                                size="small"
                                aria-label={`${k.suspended ? 'Resume' : 'Suspend'} Kustomization ${k.name}`}
                                onClick={() => handleToggleSuspend('Kustomization', k.id, k.name)}
                                color={k.suspended ? 'warning' : 'default'}
                              >
                                {k.suspended ? <PlayCircleOutlineRoundedIcon sx={{ fontSize: 17 }} /> : <PauseCircleOutlineRoundedIcon sx={{ fontSize: 17 }} />}
                              </IconButton>
                            </Tooltip>
                          </Box>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </Paper>
          </Box>
        )}

        {/* ======================================================== */}
        {/* TAB 3: HELM RELEASES (HR) */}
        {/* ======================================================== */}
        {activeTab === 'helmreleases' && (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <Paper variant="outlined" sx={{ borderRadius: 2, overflowX: 'auto' }}>
              <Table size="small">
                <TableHead sx={{ bgcolor: 'action.hover' }}>
                  <TableRow>
                    <TableCell>Helm Release (HR)</TableCell>
                    <TableCell>Namespace</TableCell>
                    <TableCell>Chart Source</TableCell>
                    <TableCell>Chart &amp; Version</TableCell>
                    <TableCell>Target Namespace</TableCell>
                    <TableCell>Interval</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell align="right">Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {filteredFlux.helmReleases.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} sx={{ py: 4, textAlign: 'center', color: 'text.secondary' }}>
                        No Flux HelmRelease resources found matching your filter.
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredFlux.helmReleases.map((hr) => (
                      <TableRow key={hr.id} hover>
                        <TableCell sx={{ fontWeight: 700, color: 'primary.main', fontFamily: MONO_FONT_FAMILY }}>{hr.name}</TableCell>
                        <TableCell><Chip label={hr.namespace} size="small" sx={{ fontSize: '0.7rem' }} /></TableCell>
                        <TableCell>
                          <Chip
                            label={`${hr.chartSourceKind}/${hr.chartSourceName}`}
                            size="small"
                            variant="outlined"
                            sx={{ fontSize: '0.7rem', fontFamily: MONO_FONT_FAMILY }}
                          />
                        </TableCell>
                        <TableCell sx={{ fontWeight: 600, fontFamily: MONO_FONT_FAMILY, fontSize: '0.75rem' }}>{hr.chart} ({hr.version})</TableCell>
                        <TableCell sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.74rem' }}>{hr.targetNamespace || hr.namespace}</TableCell>
                        <TableCell sx={{ fontSize: '0.75rem', fontFamily: MONO_FONT_FAMILY }}>{hr.interval}</TableCell>
                        <TableCell>
                          <Chip
                            label={hr.suspended ? 'Suspended' : hr.ready ? 'Deployed' : 'Failed'}
                            size="small"
                            color={hr.suspended ? 'warning' : hr.ready ? 'success' : 'error'}
                            sx={{ fontSize: '0.7rem', fontWeight: 700 }}
                          />
                        </TableCell>
                        <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                          <Box sx={{ display: 'inline-flex', gap: 0.5, justifyContent: 'flex-end' }}>
                            <Tooltip title="Trigger Reconcile Now">
                              <IconButton
                                size="small"
                                aria-label={`Reconcile HelmRelease ${hr.name}`}
                                onClick={() => handleReconcileFlux('HelmRelease', hr.id, hr.name)}
                                disabled={syncingId === hr.id}
                              >
                                <SyncRoundedIcon sx={{ fontSize: 17 }} />
                              </IconButton>
                            </Tooltip>
                            <Tooltip title={hr.suspended ? 'Resume' : 'Suspend'}>
                              <IconButton
                                size="small"
                                aria-label={`${hr.suspended ? 'Resume' : 'Suspend'} HelmRelease ${hr.name}`}
                                onClick={() => handleToggleSuspend('HelmRelease', hr.id, hr.name)}
                                color={hr.suspended ? 'warning' : 'default'}
                              >
                                {hr.suspended ? <PlayCircleOutlineRoundedIcon sx={{ fontSize: 17 }} /> : <PauseCircleOutlineRoundedIcon sx={{ fontSize: 17 }} />}
                              </IconButton>
                            </Tooltip>
                          </Box>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </Paper>
          </Box>
        )}

        {/* ======================================================== */}
        {/* TAB 4: IMAGE AUTOMATION & POLICIES */}
        {/* ======================================================== */}
        {activeTab === 'imageautomation' && (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            {/* 1. Image Repositories */}
            <Box>
              <Typography variant="subtitle2" sx={{ fontWeight: 800, mb: 1.2 }}>
                1. Scanned Image Repositories (ImageRepository)
              </Typography>
              <Paper variant="outlined" sx={{ borderRadius: 2, overflowX: 'auto' }}>
                <Table size="small">
                  <TableHead sx={{ bgcolor: 'action.hover' }}>
                    <TableRow>
                      <TableCell>Name</TableCell>
                      <TableCell>Namespace</TableCell>
                      <TableCell>Image Registry Path</TableCell>
                      <TableCell>Scan Interval</TableCell>
                      <TableCell>Discovered Tags</TableCell>
                      <TableCell>Status</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {filteredFlux.imageRepositories.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={6} sx={{ py: 3, textAlign: 'center', color: 'text.secondary', fontSize: '0.8rem' }}>
                          No FluxCD ImageRepository CRs deployed yet. Apply manifests from <code>deploy/flux/</code> to scan container registries.
                        </TableCell>
                      </TableRow>
                    ) : (
                      filteredFlux.imageRepositories.map((ir) => (
                        <TableRow key={ir.id} hover>
                          <TableCell sx={{ fontWeight: 700, color: 'primary.main', fontFamily: MONO_FONT_FAMILY }}>{ir.name}</TableCell>
                          <TableCell><Chip label={ir.namespace} size="small" sx={{ fontSize: '0.7rem' }} /></TableCell>
                          <TableCell sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.75rem' }}>{ir.image}</TableCell>
                          <TableCell sx={{ fontSize: '0.75rem', fontFamily: MONO_FONT_FAMILY }}>{ir.interval}</TableCell>
                          <TableCell><Chip label={`${ir.scannedTagsCount} tags`} size="small" variant="outlined" sx={{ fontSize: '0.7rem' }} /></TableCell>
                          <TableCell>
                            <Chip label={ir.scanStatus} size="small" color={ir.scanStatus === 'OK' ? 'success' : 'warning'} sx={{ fontSize: '0.7rem', fontWeight: 700 }} />
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </Paper>
            </Box>

            {/* 2. Image Policies */}
            <Box>
              <Typography variant="subtitle2" sx={{ fontWeight: 800, mb: 1.2 }}>
                2. Tag Selection Policies (ImagePolicy)
              </Typography>
              <Paper variant="outlined" sx={{ borderRadius: 2, overflowX: 'auto' }}>
                <Table size="small">
                  <TableHead sx={{ bgcolor: 'action.hover' }}>
                    <TableRow>
                      <TableCell>Policy Name</TableCell>
                      <TableCell>Namespace</TableCell>
                      <TableCell>Target ImageRepository</TableCell>
                      <TableCell>Rule Type</TableCell>
                      <TableCell>Policy Filter / Range</TableCell>
                      <TableCell>Active Tag Picked</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {filteredFlux.imagePolicies.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={6} sx={{ py: 3, textAlign: 'center', color: 'text.secondary', fontSize: '0.8rem' }}>
                          No FluxCD ImagePolicy CRs configured in this cluster yet.
                        </TableCell>
                      </TableRow>
                    ) : (
                      filteredFlux.imagePolicies.map((ip) => (
                        <TableRow key={ip.id} hover>
                          <TableCell sx={{ fontWeight: 700, color: 'primary.main', fontFamily: MONO_FONT_FAMILY }}>{ip.name}</TableCell>
                          <TableCell><Chip label={ip.namespace} size="small" sx={{ fontSize: '0.7rem' }} /></TableCell>
                          <TableCell sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.75rem' }}>{ip.imageRepoRef}</TableCell>
                          <TableCell><Chip label={ip.policyType} size="small" sx={{ fontSize: '0.7rem' }} /></TableCell>
                          <TableCell sx={{ fontFamily: MONO_FONT_FAMILY, fontWeight: 700, color: '#38bdf8' }}>{ip.range}</TableCell>
                          <TableCell>
                            <Chip label={ip.selectedTag} size="small" color="success" sx={{ fontSize: '0.7rem', fontWeight: 700, fontFamily: MONO_FONT_FAMILY }} />
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </Paper>
            </Box>

            {/* 3. Image Update Automations */}
            <Box>
              <Typography variant="subtitle2" sx={{ fontWeight: 800, mb: 1.2 }}>
                3. Automated Git Write-Back (ImageUpdateAutomation)
              </Typography>
              <Paper variant="outlined" sx={{ borderRadius: 2, overflowX: 'auto' }}>
                <Table size="small">
                  <TableHead sx={{ bgcolor: 'action.hover' }}>
                    <TableRow>
                      <TableCell>Automation Name</TableCell>
                      <TableCell>Namespace</TableCell>
                      <TableCell>Target Git Repository</TableCell>
                      <TableCell>Update Path</TableCell>
                      <TableCell>Checkout Branch</TableCell>
                      <TableCell>Last Git Commit Push</TableCell>
                      <TableCell>Status</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {filteredFlux.imageUpdateAutomations.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={7} sx={{ py: 3, textAlign: 'center', color: 'text.secondary', fontSize: '0.8rem' }}>
                          No FluxCD ImageUpdateAutomation CRs active yet. Apply <code>deploy/flux/imageupdateautomation.yaml</code> to enable automated Git commits.
                        </TableCell>
                      </TableRow>
                    ) : (
                      filteredFlux.imageUpdateAutomations.map((ia) => (
                        <TableRow key={ia.id} hover>
                          <TableCell sx={{ fontWeight: 700, color: 'primary.main', fontFamily: MONO_FONT_FAMILY }}>{ia.name}</TableCell>
                          <TableCell><Chip label={ia.namespace} size="small" sx={{ fontSize: '0.7rem' }} /></TableCell>
                          <TableCell sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.75rem' }}>{ia.gitRepoRef}</TableCell>
                          <TableCell sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.74rem' }}>{ia.updatePath}</TableCell>
                          <TableCell><Chip label={ia.checkoutBranch} size="small" variant="outlined" sx={{ fontSize: '0.7rem' }} /></TableCell>
                          <TableCell sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.72rem', color: 'text.secondary' }}>
                            {ia.lastPushedCommit}
                          </TableCell>
                          <TableCell>
                            <Chip label={ia.suspended ? 'Suspended' : 'Active'} size="small" color={ia.suspended ? 'warning' : 'success'} sx={{ fontSize: '0.7rem', fontWeight: 700 }} />
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </Paper>
            </Box>
          </Box>
        )}

        {/* ======================================================== */}
        {/* TAB 5: SYNC AUDIT HISTORY & APPLICATIONS */}
        {/* ======================================================== */}
        {activeTab === 'history' && (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <Paper variant="outlined" sx={{ borderRadius: 2, overflowX: 'auto' }}>
              <Table size="small">
                <TableHead sx={{ bgcolor: 'action.hover' }}>
                  <TableRow>
                    <TableCell>Application</TableCell>
                    <TableCell>Revision Commit</TableCell>
                    <TableCell>Controller</TableCell>
                    <TableCell>Reconciliation Status</TableCell>
                    <TableCell>Interval</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell>Synced At</TableCell>
                    <TableCell align="right">Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {filteredFlux.apps.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} sx={{ py: 4, textAlign: 'center', color: 'text.secondary' }}>
                        No FluxCD sync audit entries match your search.
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredFlux.apps.flatMap((app) =>
                      (app.syncHistory || []).map((h) => (
                        <TableRow key={h.id} hover>
                          <TableCell sx={{ fontWeight: 700, color: 'primary.main', fontFamily: MONO_FONT_FAMILY }}>{app.name}</TableCell>
                          <TableCell sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.75rem', fontWeight: 700 }}>
                            {h.commitSha}
                          </TableCell>
                          <TableCell sx={{ fontSize: '0.76rem' }}>{h.author}</TableCell>
                          <TableCell sx={{ maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            <Tooltip title={h.commitMessage}><span>{h.commitMessage}</span></Tooltip>
                          </TableCell>
                          <TableCell sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.75rem' }}>{h.duration}</TableCell>
                          <TableCell>
                            <Chip label={h.status} size="small" color={h.status === 'SUCCESS' ? 'success' : 'error'} sx={{ fontSize: '0.7rem', fontWeight: 700 }} />
                          </TableCell>
                          <TableCell sx={{ fontSize: '0.72rem', color: 'text.secondary', fontFamily: MONO_FONT_FAMILY, whiteSpace: 'nowrap' }}>
                            {new Date(h.syncedAt).toLocaleString()}
                          </TableCell>
                          <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                            <Box sx={{ display: 'inline-flex', gap: 0.75, justifyContent: 'flex-end' }}>
                              <Button
                                size="small"
                                variant="outlined"
                                color="primary"
                                disabled={syncingId === app.id}
                                onClick={() => handleSyncLegacyApp(app.id)}
                                sx={{ height: 24, fontSize: '0.7rem', textTransform: 'none', px: 1 }}
                              >
                                Sync
                              </Button>
                              <Button
                                size="small"
                                variant="outlined"
                                color="warning"
                                onClick={() => {
                                  setRollbackModalApp(app);
                                  setSelectedRollbackSha(h.commitSha);
                                }}
                                sx={{ height: 24, fontSize: '0.7rem', textTransform: 'none', px: 1 }}
                              >
                                Re-reconcile
                              </Button>
                            </Box>
                          </TableCell>
                        </TableRow>
                      ))
                    )
                  )}
                </TableBody>
              </Table>
            </Paper>
          </Box>
        )}
      </Box>

      {/* MODAL: ADD SOURCE OF TRUTH (SOT) */}
      <Dialog
        open={createDialogOpen}
        onClose={() => setCreateDialogOpen(false)}
        maxWidth="sm"
        fullWidth
        slotProps={{
          paper: {
            sx: { borderRadius: 3, bgcolor: isDark ? '#0f1422' : '#ffffff' },
          },
        }}
      >
        <DialogTitle sx={{ fontWeight: 800 }}>Connect New Source of Truth (SOT)</DialogTitle>
        <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 2 }}>
          <FormControl size="small" fullWidth>
            <InputLabel>Source Type</InputLabel>
            <Select
              value={createSourceType}
              label="Source Type"
              onChange={(e) => setCreateSourceType(e.target.value as any)}
            >
              <MenuItem value="GitRepository">Git Repository (GitHub, GitLab, Bitbucket)</MenuItem>
              <MenuItem value="OCIRepository">OCI Artifact Registry (ghcr.io, ECR, Artifact Registry)</MenuItem>
              <MenuItem value="Bucket">S3 / MinIO Storage Bucket</MenuItem>
              <MenuItem value="HelmRepository">Helm Chart Repository</MenuItem>
            </Select>
          </FormControl>

          <TextField
            label="Source Name"
            size="small"
            fullWidth
            value={newSourceName}
            onChange={(e) => setNewSourceName(e.target.value)}
            placeholder="e.g. production-manifests"
          />

          <TextField
            label={createSourceType === 'Bucket' ? 'Bucket Name & Endpoint' : 'Target URL'}
            size="small"
            fullWidth
            value={newSourceUrl}
            onChange={(e) => setNewSourceUrl(e.target.value)}
            placeholder={
              createSourceType === 'OCIRepository'
                ? 'oci://ghcr.io/my-org/manifests'
                : createSourceType === 'Bucket'
                ? 's3.amazonaws.com/my-bucket'
                : 'https://github.com/my-org/gitops-deployments.git'
            }
          />

          {createSourceType === 'GitRepository' && (
            <TextField
              label="Target Branch / Tag"
              size="small"
              fullWidth
              value={newSourceBranch}
              onChange={(e) => setNewSourceBranch(e.target.value)}
            />
          )}

          <Box sx={{ display: 'flex', gap: 2 }}>
            <TextField
              label="Sync Interval"
              size="small"
              fullWidth
              value={newSourceInterval}
              onChange={(e) => setNewSourceInterval(e.target.value)}
            />
            <TextField
              label="Namespace"
              size="small"
              fullWidth
              value={newSourceNamespace}
              onChange={(e) => setNewSourceNamespace(e.target.value)}
            />
          </Box>
        </DialogContent>
        <DialogActions sx={{ p: 2, px: 3 }}>
          <Button onClick={() => setCreateDialogOpen(false)} disabled={createSourceSubmitting}>Cancel</Button>
          <Button
            variant="contained"
            onClick={async () => {
              setCreateSourceSubmitting(true);
              try {
                const targetName = (newSourceName || 'custom-source').trim();
                const updatedState = await createFluxSourceRequest(clusterId, {
                  sourceType: createSourceType,
                  name: targetName,
                  namespace: newSourceNamespace.trim() || 'flux-system',
                  url: newSourceUrl.trim(),
                  branch: newSourceBranch.trim() || 'main',
                  interval: newSourceInterval.trim() || '1m',
                });
                queryClient.setQueryData(['fluxClusterState', clusterId], updatedState);
                await queryClient.invalidateQueries({ queryKey: ['fluxClusterState', clusterId] });
                setCreateDialogOpen(false);
                setToastMessage(`Created ${createSourceType} "${targetName}" on cluster`);
              } catch (err: any) {
                setToastMessage(err?.message || `Failed to create ${createSourceType}`);
              } finally {
                setCreateSourceSubmitting(false);
              }
            }}
            disabled={createSourceSubmitting || !newSourceUrl.trim()}
          >
            {createSourceSubmitting ? <CircularProgress size={18} color="inherit" /> : 'Create Source'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* MODAL: LIVE KUSTOMIZATION REVISION & STATUS INSPECTOR */}
      <Dialog
        open={Boolean(inspectKustomization)}
        onClose={() => setInspectKustomization(null)}
        maxWidth="sm"
        fullWidth
        slotProps={{
          paper: { sx: { borderRadius: 2.5, bgcolor: isDark ? '#0f1422' : '#ffffff', backgroundImage: 'none' } },
        }}
      >
        <DialogTitle sx={{ fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}>
            <CompareArrowsRoundedIcon sx={{ color: 'secondary.main' }} />
            <Box component="span" sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.95rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {inspectKustomization?.name}
            </Box>
          </Box>
          {inspectKustomization && (
            <Chip
              size="small"
              label={inspectKustomization.suspended ? 'Suspended' : inspectKustomization.ready ? 'Applied' : 'Failed'}
              color={inspectKustomization.suspended ? 'warning' : inspectKustomization.ready ? 'success' : 'error'}
              sx={{ fontSize: '0.7rem', fontWeight: 700 }}
            />
          )}
        </DialogTitle>
        <DialogContent dividers>
          {inspectKustomization && (
            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5 }}>
              {[
                { label: 'Namespace', value: inspectKustomization.namespace },
                { label: 'Target Namespace', value: inspectKustomization.targetNamespace || 'default' },
                { label: 'Source Ref', value: `${inspectKustomization.sourceKind}/${inspectKustomization.sourceName}` },
                { label: 'Path', value: inspectKustomization.path || './' },
                { label: 'Interval', value: inspectKustomization.interval },
                { label: 'Prune', value: inspectKustomization.prune ? 'Enabled' : 'Disabled' },
                { label: 'Last Applied Revision', value: inspectKustomization.lastAppliedRevision || 'pending' },
                { label: 'Last Attempted Revision', value: inspectKustomization.lastAttemptedRevision || 'pending' },
                { label: 'Managed Objects', value: String(inspectKustomization.inventoryCount ?? 0) },
                { label: 'Last Reconciled', value: inspectKustomization.lastReconciledAt ? new Date(inspectKustomization.lastReconciledAt).toLocaleString() : '—' },
              ].map((row) => (
                <Paper key={row.label} variant="outlined" sx={{ p: 1.25, borderRadius: 1.5, bgcolor: isDark ? 'rgba(255,255,255,0.02)' : '#f8fafc' }}>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', fontSize: '0.7rem', fontWeight: 600 }}>
                    {row.label}
                  </Typography>
                  <Typography variant="body2" sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.78rem', fontWeight: 600, wordBreak: 'break-word' }}>
                    {row.value}
                  </Typography>
                </Paper>
              ))}
              <Paper variant="outlined" sx={{ p: 1.25, borderRadius: 1.5, gridColumn: '1 / -1', bgcolor: isDark ? 'rgba(255,255,255,0.02)' : '#f8fafc' }}>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', fontSize: '0.7rem', fontWeight: 600, mb: 0.4 }}>
                  Live Controller Message
                </Typography>
                <Typography variant="body2" sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.76rem', wordBreak: 'break-word' }}>
                  {inspectKustomization.statusMessage || 'No controller status message reported.'}
                </Typography>
              </Paper>
            </Box>
          )}
        </DialogContent>
        <DialogActions sx={{ p: 2, px: 3 }}>
          <Button onClick={() => setInspectKustomization(null)}>Close</Button>
          <Button
            variant="contained"
            color="primary"
            startIcon={<SyncRoundedIcon />}
            onClick={() => {
              if (inspectKustomization) {
                handleReconcileFlux('Kustomization', inspectKustomization.id, inspectKustomization.name);
              }
              setInspectKustomization(null);
            }}
          >
            Trigger Reconcile
          </Button>
        </DialogActions>
      </Dialog>

      {/* MODAL: ROLLBACK */}
      <Dialog
        open={Boolean(rollbackModalApp)}
        onClose={() => setRollbackModalApp(null)}
        maxWidth="xs"
        fullWidth
        slotProps={{
          paper: { sx: { borderRadius: 3, bgcolor: isDark ? '#0f1422' : '#ffffff' } },
        }}
      >
        <DialogTitle sx={{ fontWeight: 800, color: 'warning.main', display: 'flex', alignItems: 'center', gap: 1 }}>
          <HistoryRoundedIcon /> Rollback Application
        </DialogTitle>
        <DialogContent>
          <Typography variant="body2" sx={{ mb: 2 }}>
            Rollback <b>{rollbackModalApp?.name}</b> to target Git commit:
          </Typography>
          <FormControl size="small" fullWidth>
            <InputLabel>Target Commit Revision</InputLabel>
            <Select
              value={selectedRollbackSha}
              label="Target Commit Revision"
              onChange={(e) => setSelectedRollbackSha(e.target.value)}
            >
              {(rollbackModalApp?.syncHistory || []).map((h) => (
                <MenuItem key={h.id} value={h.commitSha}>
                  {h.commitSha} — {h.commitMessage}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        </DialogContent>
        <DialogActions sx={{ p: 2, px: 3 }}>
          <Button onClick={() => setRollbackModalApp(null)}>Cancel</Button>
          <Button
            variant="contained"
            color="warning"
            onClick={handleExecuteRollback}
            disabled={rollbackLoading || !selectedRollbackSha}
          >
            {rollbackLoading ? <CircularProgress size={20} color="inherit" /> : 'Confirm Rollback'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Toast Snackbar */}
      <Snackbar
        open={Boolean(toastMessage)}
        autoHideDuration={4000}
        onClose={() => setToastMessage(null)}
        message={toastMessage}
      />
    </Box>
  );
}
