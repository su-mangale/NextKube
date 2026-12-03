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
  Popover,
  ToggleButton,
  ToggleButtonGroup,
  Collapse,
  alpha,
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
import KeyboardArrowDownRoundedIcon from '@mui/icons-material/KeyboardArrowDownRounded';
import KeyboardArrowRightRoundedIcon from '@mui/icons-material/KeyboardArrowRightRounded';
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong';
import TerminalIcon from '@mui/icons-material/Terminal';
import CodeIcon from '@mui/icons-material/Code';
import ViewStreamRoundedIcon from '@mui/icons-material/ViewStreamRounded';
import AutorenewRoundedIcon from '@mui/icons-material/AutorenewRounded';
import WarningAmberRoundedIcon from '@mui/icons-material/WarningAmberRounded';
import RocketLaunchRoundedIcon from '@mui/icons-material/RocketLaunchRounded';
import DashboardRoundedIcon from '@mui/icons-material/DashboardRounded';
import AppsRoundedIcon from '@mui/icons-material/AppsRounded';
import AccountTreeRoundedIcon from '@mui/icons-material/AccountTreeRounded';
import { useQueryClient } from '@tanstack/react-query';
import {
  useGitOpsApps,
  useFluxClusterState,
  syncGitOpsAppRequest,
  rollbackGitOpsAppRequest,
  reconcileFluxResourceRequest,
  toggleSuspendFluxResourceRequest,
  createFluxSourceRequest,
} from '../api/dashboard.api';
import { GitOpsApp, K8sEvent, K8sPod } from '../types/dashboard.types';
import { MONO_FONT_FAMILY } from '../theme/theme';
import { FluxInspectorDrawer, FluxInspectTarget, FluxResourceKind } from './FluxInspectorDrawer';
import { FluxImageAutomationCard } from './FluxImageAutomationCard';
import { DeployGitOpsAppDialog } from './DeployGitOpsAppDialog';
import { GitOpsBentoCommandCenter } from './GitOpsBentoCommandCenter';
import { GitOpsUnifiedAppsGrid, GitOpsPipelineFlowView } from './GitOpsStudioViews';

export interface GitOpsDashboardProps {
  clusterId: string;
  namespaces?: string[];
  pods?: K8sPod[];
  events?: K8sEvent[];
  embedded?: boolean;
  initialTab?: number; // 30: overview, 33: git repos, 34: oci, 35: bucket, 36: helm repos, 37: kustomizations, 38: hr, 39: image automation
  onClose?: () => void;
  onSyncSidebarTab?: (tabIndex: number) => void;
  onOpenLogs?: (resource: any, kind: 'pods' | 'deployments') => void;
  onOpenExec?: (resource: any) => void;
  onViewYaml?: (resource: any) => void;
}

export type GitOpsActiveTab =
  | 'overview'
  | 'sources'
  | 'kustomizations'
  | 'helmreleases'
  | 'imageautomation'
  | 'history';

type OverviewSubView = 'bento' | 'apps' | 'pipeline' | 'stream' | 'imageloops';
type TriageStatusFilter = 'all' | 'failing' | 'reconciling' | 'suspended';

function isKommanderNs(ns: string): boolean {
  const n = (ns || '').toLowerCase();
  return n === 'kommander' || n === 'kommander-flux';
}

export default function GitOpsDashboard({
  clusterId,
  namespaces: _namespaces = [],
  pods = [],
  events = [],
  embedded = true,
  initialTab = 30,
  onClose,
  onSyncSidebarTab,
  onOpenLogs,
  onOpenExec,
  onViewYaml,
}: GitOpsDashboardProps) {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  const queryClient = useQueryClient();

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
  const [overviewSubView, setOverviewSubView] = useState<OverviewSubView>('bento');
  const [fluxNamespace, setFluxNamespace] = useState<string>('all');
  const [hideKommander, setHideKommander] = useState<boolean>(false);
  const [statusTriage, setStatusTriage] = useState<TriageStatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [showAllDelivery, setShowAllDelivery] = useState<boolean>(false);
  const [expandedRows, setExpandedRows] = useState<Record<string, boolean>>({});
  const [controllersAnchorEl, setControllersAnchorEl] = useState<null | HTMLElement>(null);
  const [inspectedTarget, setInspectedTarget] = useState<FluxInspectTarget | null>(null);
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
    if (nextTab === 'overview') mappedTab = 30;
    else if (nextTab === 'sources') {
      if (resolvedSource === 'OCIRepository') mappedTab = 34;
      else if (resolvedSource === 'Bucket') mappedTab = 35;
      else if (resolvedSource === 'HelmRepository') mappedTab = 36;
      else mappedTab = 33;
    } else if (nextTab === 'kustomizations') mappedTab = 37;
    else if (nextTab === 'helmreleases') mappedTab = 38;
    else if (nextTab === 'imageautomation') mappedTab = 39;
    if (mappedTab !== null) {
      internalSyncRef.current = mappedTab;
      onSyncSidebarTab(mappedTab);
    }
  };

  // Loading & modal states
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [deployDialogOpen, setDeployDialogOpen] = useState<boolean>(false);
  const [createDialogOpen, setCreateDialogOpen] = useState<boolean>(false);
  const [createSourceSubmitting, setCreateSourceSubmitting] = useState<boolean>(false);
  const [createSourceType, setCreateSourceType] = useState<'GitRepository' | 'OCIRepository' | 'Bucket' | 'HelmRepository'>('GitRepository');

  const [newSourceName, setNewSourceName] = useState<string>('');
  const [newSourceUrl, setNewSourceUrl] = useState<string>('');
  const [newSourceBranch, setNewSourceBranch] = useState<string>('main');
  const [newSourceInterval, setNewSourceInterval] = useState<string>('1m');
  const [newSourceNamespace, setNewSourceNamespace] = useState<string>('flux-system');

  const [rollbackModalApp, setRollbackModalApp] = useState<GitOpsApp | null>(null);
  const [selectedRollbackSha, setSelectedRollbackSha] = useState<string>('');
  const [rollbackLoading, setRollbackLoading] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const { data: apps = [] } = useGitOpsApps(clusterId);
  const { data: fluxState } = useFluxClusterState(clusterId);

  const handleReconcileFlux = async (kind: string, id: string, name: string, withSource = false) => {
    try {
      setSyncingId(id);
      const updated = await reconcileFluxResourceRequest(clusterId, kind, id, withSource);
      queryClient.setQueryData(['fluxClusterState', clusterId], updated);
      await queryClient.invalidateQueries({ queryKey: ['auditLogs', clusterId] });
      setToastMessage(
        `Triggered reconciliation for ${kind}: ${name}${withSource ? ' (with source)' : ''}`
      );
    } catch (err: any) {
      setToastMessage(err?.message || 'Reconciliation failed');
    } finally {
      setSyncingId(null);
    }
  };

  const handleToggleSuspend = async (kind: string, id: string, name: string) => {
    try {
      setSyncingId(id);
      const updated = await toggleSuspendFluxResourceRequest(clusterId, kind, id);
      queryClient.setQueryData(['fluxClusterState', clusterId], updated);
      await queryClient.invalidateQueries({ queryKey: ['auditLogs', clusterId] });
      setToastMessage(`Updated suspension state for ${name}`);
    } catch (err: any) {
      setToastMessage(err?.message || 'Failed to toggle suspension');
    } finally {
      setSyncingId(null);
    }
  };

  const handleSyncLegacyApp = async (appId: string) => {
    try {
      setSyncingId(appId);
      await syncGitOpsAppRequest(clusterId, appId);
      await queryClient.invalidateQueries({ queryKey: ['gitopsApps', clusterId] });
      await queryClient.invalidateQueries({ queryKey: ['auditLogs', clusterId] });
      setToastMessage('GitOps application reconciled successfully!');
    } catch (err: any) {
      setToastMessage(err?.message || 'Sync failed');
    } finally {
      setSyncingId(null);
    }
  };

  const handleExecuteRollback = async () => {
    if (!rollbackModalApp || !selectedRollbackSha) return;
    try {
      setRollbackLoading(true);
      await rollbackGitOpsAppRequest(clusterId, rollbackModalApp.id, selectedRollbackSha);
      await queryClient.invalidateQueries({ queryKey: ['gitopsApps', clusterId] });
      await queryClient.invalidateQueries({ queryKey: ['auditLogs', clusterId] });
      setRollbackModalApp(null);
      setToastMessage(`Re-reconciled ${rollbackModalApp.name} at ${selectedRollbackSha}`);
    } catch (err: any) {
      setToastMessage(err?.message || 'Rollback failed');
    } finally {
      setRollbackLoading(false);
    }
  };

  // Distinct namespaces present in Flux resources
  const availableFluxNamespaces = useMemo(() => {
    const nsSet = new Set<string>();
    const addAll = (items?: Array<{ namespace?: string }>) => {
      (items || []).forEach((i) => {
        if (i.namespace) nsSet.add(i.namespace);
      });
    };
    addAll(fluxState?.gitRepositories);
    addAll(fluxState?.ociRepositories);
    addAll(fluxState?.buckets);
    addAll(fluxState?.helmRepositories);
    addAll(fluxState?.kustomizations);
    addAll(fluxState?.helmReleases);
    addAll(fluxState?.imageRepositories);
    addAll(fluxState?.imagePolicies);
    addAll(fluxState?.imageUpdateAutomations);
    return Array.from(nsSet).sort((a, b) => a.localeCompare(b));
  }, [fluxState]);

  const hasKommanderNamespaces = useMemo(
    () => availableFluxNamespaces.some((ns) => isKommanderNs(ns)),
    [availableFluxNamespaces]
  );

  // Scope summary & triage counters (after Namespace + Hide kommander filters, before Status filter)
  const summaryMetrics = useMemo(() => {
    const nsScope = (ns?: string) => {
      const val = ns || '';
      if (fluxNamespace !== 'all' && val !== fluxNamespace) return false;
      if (hideKommander && isKommanderNs(val)) return false;
      return true;
    };

    const gits = (fluxState?.gitRepositories || []).filter((r) => nsScope(r.namespace));
    const ocis = (fluxState?.ociRepositories || []).filter((o) => nsScope(o.namespace));
    const bkts = (fluxState?.buckets || []).filter((b) => nsScope(b.namespace));
    const hRepos = (fluxState?.helmRepositories || []).filter((h) => nsScope(h.namespace));
    const ksList = (fluxState?.kustomizations || []).filter((k) => nsScope(k.namespace));
    const hrList = (fluxState?.helmReleases || []).filter((h) => nsScope(h.namespace));
    const imgAuto = (fluxState?.imageUpdateAutomations || []).filter((ia) => nsScope(ia.namespace));
    const imgPol = (fluxState?.imagePolicies || []).filter((ip) => nsScope(ip.namespace));
    const imgRepo = (fluxState?.imageRepositories || []).filter((ir) => nsScope(ir.namespace));

    const allChecked = [
      ...gits.map((x) => ({ ready: x.ready, suspended: x.suspended, reconciling: x.reconciling })),
      ...ocis.map((x) => ({ ready: x.ready, suspended: x.suspended, reconciling: x.reconciling })),
      ...bkts.map((x) => ({ ready: x.ready, suspended: x.suspended, reconciling: x.reconciling })),
      ...hRepos.map((x) => ({ ready: x.ready, suspended: x.suspended, reconciling: x.reconciling })),
      ...ksList.map((x) => ({ ready: x.ready, suspended: x.suspended, reconciling: x.reconciling })),
      ...hrList.map((x) => ({ ready: x.ready, suspended: x.suspended, reconciling: x.reconciling })),
      ...imgRepo.map((x) => ({ ready: x.scanStatus === 'OK', suspended: false, reconciling: x.reconciling })),
      ...imgPol.map((x) => ({ ready: x.ready !== false, suspended: false, reconciling: x.reconciling })),
      ...imgAuto.map((x) => ({ ready: x.ready !== false, suspended: x.suspended, reconciling: x.reconciling })),
    ];

    const failingCount = allChecked.filter((x) => !x.ready && !x.suspended).length;
    const suspendedCount = allChecked.filter((x) => x.suspended).length;
    const reconcilingCount = allChecked.filter((x) => x.reconciling).length;
    const readyReconcilers =
      ksList.filter((k) => k.ready).length + hrList.filter((h) => h.ready).length;

    return {
      gitCount: gits.length,
      ociCount: ocis.length,
      bucketCount: bkts.length,
      helmRepoCount: hRepos.length,
      totalSources: gits.length + ocis.length + bkts.length + hRepos.length,
      ksCount: ksList.length,
      hrCount: hrList.length,
      totalReconcilers: ksList.length + hrList.length,
      readyReconcilers,
      imageLoopCount: imgAuto.length + imgPol.length,
      failingCount,
      suspendedCount,
      reconcilingCount,
    };
  }, [fluxState, fluxNamespace, hideKommander]);

  // Unified filter helper across all collections
  const filteredFlux = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const matchItem = (
      ns: string | undefined,
      statusFlags: { ready?: boolean; suspended?: boolean; reconciling?: boolean },
      ...fields: Array<string | undefined | null>
    ) => {
      const valNs = ns || '';
      if (fluxNamespace !== 'all' && valNs !== fluxNamespace) return false;
      if (hideKommander && isKommanderNs(valNs)) return false;
      if (statusTriage === 'failing' && (statusFlags.ready !== false || statusFlags.suspended)) return false;
      if (statusTriage === 'reconciling' && !statusFlags.reconciling) return false;
      if (statusTriage === 'suspended' && !statusFlags.suspended) return false;
      return !q || fields.some((f) => Boolean(f && f.toLowerCase().includes(q)));
    };

    return {
      gitRepositories: (fluxState?.gitRepositories || []).filter((r) =>
        matchItem(r.namespace, r, r.name, r.namespace, r.url, r.branch, r.statusMessage)
      ),
      ociRepositories: (fluxState?.ociRepositories || []).filter((o) =>
        matchItem(o.namespace, o, o.name, o.namespace, o.url, o.tag, o.statusMessage)
      ),
      buckets: (fluxState?.buckets || []).filter((b) =>
        matchItem(b.namespace, b, b.name, b.namespace, b.bucketName, b.endpoint, b.provider)
      ),
      helmRepositories: (fluxState?.helmRepositories || []).filter((hr) =>
        matchItem(hr.namespace, hr, hr.name, hr.namespace, hr.url, hr.type)
      ),
      kustomizations: (fluxState?.kustomizations || []).filter((k) =>
        matchItem(k.namespace, k, k.name, k.namespace, k.sourceName, k.path, k.targetNamespace, k.statusMessage)
      ),
      helmReleases: (fluxState?.helmReleases || []).filter((hr) =>
        matchItem(hr.namespace, hr, hr.name, hr.namespace, hr.chart, hr.chartSourceName, hr.targetNamespace, hr.statusMessage)
      ),
      imageRepositories: (fluxState?.imageRepositories || []).filter((ir) =>
        matchItem(
          ir.namespace,
          { ready: ir.scanStatus === 'OK', suspended: false, reconciling: ir.reconciling },
          ir.name,
          ir.namespace,
          ir.image,
          ir.scanStatus
        )
      ),
      imagePolicies: (fluxState?.imagePolicies || []).filter((ip) =>
        matchItem(ip.namespace, { ready: ip.ready !== false, reconciling: ip.reconciling }, ip.name, ip.namespace, ip.imageRepoRef, ip.range, ip.selectedTag)
      ),
      imageUpdateAutomations: (fluxState?.imageUpdateAutomations || []).filter((ia) =>
        matchItem(ia.namespace, { ready: ia.ready !== false, suspended: ia.suspended, reconciling: ia.reconciling }, ia.name, ia.namespace, ia.gitRepoRef, ia.updatePath, ia.checkoutBranch)
      ),
      apps: (apps || []).filter((app) =>
        matchItem(
          app.destinationNamespace,
          { ready: app.syncStatus === 'Synced', suspended: !app.autoSync },
          app.name,
          app.repoUrl,
          app.destinationNamespace,
          app.syncStatus
        )
      ),
    };
  }, [fluxState, apps, searchQuery, fluxNamespace, hideKommander, statusTriage]);

  // Attention Queue items (failing / suspended across Flux objects)
  const attentionItems = useMemo(() => {
    const items: Array<{
      key: string;
      kind: FluxResourceKind;
      id: string;
      name: string;
      namespace: string;
      status: 'Failed' | 'Suspended';
      message: string;
      raw: any;
    }> = [];

    const checkList = (kind: FluxResourceKind, list: any[] | undefined, isReadyFn: (x: any) => boolean) => {
      (list || []).forEach((x) => {
        const ns = x.namespace || '';
        if (fluxNamespace !== 'all' && ns !== fluxNamespace) return;
        if (hideKommander && isKommanderNs(ns)) return;
        const ok = isReadyFn(x);
        if (x.suspended) {
          items.push({
            key: `${kind}:${x.id}`,
            kind,
            id: x.id,
            name: x.name,
            namespace: ns,
            status: 'Suspended',
            message: x.statusMessage || 'Reconciliation suspended',
            raw: x,
          });
        } else if (!ok) {
          items.push({
            key: `${kind}:${x.id}`,
            kind,
            id: x.id,
            name: x.name,
            namespace: ns,
            status: 'Failed',
            message: x.statusMessage || 'Reconciliation failed',
            raw: x,
          });
        }
      });
    };

    checkList('ImageUpdateAutomation', fluxState?.imageUpdateAutomations, (x) => x.ready !== false);
    checkList('ImagePolicy', fluxState?.imagePolicies, (x) => x.ready !== false);
    checkList('ImageRepository', fluxState?.imageRepositories, (x) => x.scanStatus === 'OK');
    checkList('GitRepository', fluxState?.gitRepositories, (x) => x.ready);
    checkList('Kustomization', fluxState?.kustomizations, (x) => x.ready);
    checkList('HelmRelease', fluxState?.helmReleases, (x) => x.ready);
    checkList('OCIRepository', fluxState?.ociRepositories, (x) => x.ready);
    checkList('Bucket', fluxState?.buckets, (x) => x.ready);
    checkList('HelmRepository', fluxState?.helmRepositories, (x) => x.ready);

    return items.sort((a, b) => (a.status === 'Failed' && b.status !== 'Failed' ? -1 : 1));
  }, [fluxState, fluxNamespace, hideKommander]);

  // Unified Delivery Stream combining Kustomizations & HelmReleases (failing & user apps sorted to top)
  const deliveryRows = useMemo(() => {
    const combined = [
      ...filteredFlux.kustomizations.map((k) => ({
        key: `Kustomization:${k.id}`,
        kind: 'Kustomization' as const,
        raw: k,
        id: k.id,
        name: k.name,
        namespace: k.namespace,
        sourceLabel: `${k.sourceKind}/${k.sourceName}`,
        detailLabel: k.path || './',
        ready: k.ready,
        reconciling: Boolean(k.reconciling),
        suspended: k.suspended,
        lastReconciledAt: k.lastReconciledAt,
        hasDrift:
          Boolean(k.lastAttemptedRevision) &&
          k.lastAttemptedRevision !== 'pending' &&
          k.lastAttemptedRevision !== k.lastAppliedRevision,
        inventory: k.inventory || [],
        inventoryCount: k.inventoryCount ?? 0,
        dependsOn: k.dependsOn || [],
      })),
      ...filteredFlux.helmReleases.map((hr) => ({
        key: `HelmRelease:${hr.id}`,
        kind: 'HelmRelease' as const,
        raw: hr,
        id: hr.id,
        name: hr.name,
        namespace: hr.namespace,
        sourceLabel: `${hr.chartSourceKind}/${hr.chartSourceName}`,
        detailLabel: hr.chart ? `${hr.chart}@${hr.version}` : 'Helm chart',
        ready: hr.ready,
        reconciling: Boolean(hr.reconciling),
        suspended: hr.suspended,
        lastReconciledAt: hr.lastReconciledAt,
        hasDrift: false,
        inventory: [],
        inventoryCount: 0,
        dependsOn: [] as string[],
      })),
    ];

    return combined.sort((a, b) => {
      const score = (r: typeof a) =>
        (!r.ready && !r.suspended ? 0 : r.suspended ? 1 : isKommanderNs(r.namespace) ? 4 : 2);
      const diff = score(a) - score(b);
      if (diff !== 0) return diff;
      return a.name.localeCompare(b.name);
    });
  }, [filteredFlux]);

  const controllers = fluxState?.controllers || [];
  const readyControllersCount = controllers.filter((c) => c.ready).length;

  const selectedInspectorKey = inspectedTarget
    ? `${inspectedTarget.kind}:${inspectedTarget.item?.id || inspectedTarget.item?.name}`
    : null;

  return (
    <Box
      sx={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        bgcolor: isDark ? '#0b101b' : '#f8fafc',
        borderRadius: embedded ? 2 : 0,
        overflow: 'hidden',
        border: embedded ? `1px solid ${theme.palette.divider}` : 'none',
      }}
    >
      {/* STUDIO HEADER BAR */}
      <Paper
        elevation={0}
        sx={{
          px: 2.5,
          py: 1.4,
          borderBottom: `1px solid ${theme.palette.divider}`,
          bgcolor: isDark ? '#0e1422' : '#ffffff',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 1.5,
          flexShrink: 0,
        }}
      >
        {/* Left: Studio Identity + Interactive Controller Health Popover Trigger */}
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, flexWrap: 'wrap' }}>
          <Box
            sx={{
              width: 32,
              height: 32,
              borderRadius: 1.5,
              bgcolor: alpha('#38bdf8', isDark ? 0.14 : 0.1),
              color: isDark ? '#38bdf8' : '#0284c7',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <CompareArrowsRoundedIcon sx={{ fontSize: 19 }} />
          </Box>
          <Typography variant="h6" sx={{ fontWeight: 800, letterSpacing: '-0.02em', fontSize: '1rem' }}>
            GitOps Studio
          </Typography>

          <Tooltip title="Inspect FluxCD controllers and view live controller logs">
            <Button
              size="small"
              variant="outlined"
              onClick={(e) => setControllersAnchorEl(e.currentTarget)}
              sx={{
                height: 26,
                px: 1.1,
                borderRadius: 1.5,
                textTransform: 'none',
                fontFamily: MONO_FONT_FAMILY,
                fontSize: '0.72rem',
                fontWeight: 700,
                gap: 0.65,
                borderColor:
                  controllers.length > 0 && readyControllersCount === controllers.length
                    ? alpha('#10b981', 0.4)
                    : alpha('#f59e0b', 0.45),
                color:
                  controllers.length > 0 && readyControllersCount === controllers.length
                    ? '#10b981'
                    : '#f59e0b',
              }}
            >
              <Box
                component="span"
                sx={{
                  width: 7,
                  height: 7,
                  borderRadius: '50%',
                  bgcolor: 'currentColor',
                }}
              />
              <span>
                {controllers.length > 0
                  ? `${readyControllersCount}/${controllers.length} Controllers`
                  : 'Controllers'}
              </span>
            </Button>
          </Tooltip>
        </Box>

        {/* Right: Namespace, System Noise Filter, Search, Add SOT */}
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
          <FormControl size="small" sx={{ minWidth: 155 }}>
            <Select
              aria-label="Filter GitOps resources by namespace"
              value={fluxNamespace}
              onChange={(e) => setFluxNamespace(e.target.value)}
              renderValue={(val) => (
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, fontSize: '0.76rem' }}>
                  <Box component="span" sx={{ color: 'text.secondary', fontFamily: MONO_FONT_FAMILY, fontSize: '0.7rem' }}>
                    ns:
                  </Box>
                  <Box component="span" sx={{ fontWeight: 700 }}>
                    {val === 'all' ? 'All Namespaces' : val}
                  </Box>
                </Box>
              )}
              sx={{ height: 30, borderRadius: 1.5, fontSize: '0.76rem' }}
            >
              <MenuItem value="all">All Namespaces</MenuItem>
              {availableFluxNamespaces.map((ns) => (
                <MenuItem key={ns} value={ns}>
                  {ns}
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          {hasKommanderNamespaces && (
            <Tooltip title="Hide kommander & kommander-flux platform objects to focus on application GitOps pipelines">
              <Chip
                size="small"
                clickable
                label={hideKommander ? 'Hiding kommander' : 'Hide kommander'}
                color={hideKommander ? 'primary' : 'default'}
                variant={hideKommander ? 'filled' : 'outlined'}
                onClick={() => setHideKommander((v) => !v)}
                sx={{ height: 30, borderRadius: 1.5, fontWeight: 700, fontSize: '0.72rem' }}
              />
            </Tooltip>
          )}

          <TextField
            size="small"
            placeholder="Filter Flux resources..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            slotProps={{
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchRoundedIcon sx={{ fontSize: 15, color: 'text.secondary' }} />
                  </InputAdornment>
                ),
              },
            }}
            sx={{
              '& .MuiInputBase-root': { height: 30, fontSize: '0.76rem', borderRadius: 1.5, width: 195 },
            }}
          />

          <Button
            size="small"
            variant="outlined"
            color="primary"
            startIcon={<AddRoundedIcon sx={{ fontSize: 16 }} />}
            onClick={() => setCreateDialogOpen(true)}
            sx={{
              height: 30,
              fontSize: '0.74rem',
              fontWeight: 700,
              borderRadius: 1.5,
              textTransform: 'none',
              px: 1.3,
            }}
          >
            Add Source
          </Button>

          <Button
            size="small"
            variant="contained"
            color="success"
            startIcon={<RocketLaunchRoundedIcon sx={{ fontSize: 15 }} />}
            onClick={() => setDeployDialogOpen(true)}
            sx={{
              height: 30,
              fontSize: '0.74rem',
              fontWeight: 700,
              borderRadius: 1.5,
              textTransform: 'none',
              px: 1.4,
            }}
          >
            Deploy App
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

      {/* NAVIGATION TABS + STATUS TRIAGE BAR */}
      <Box
        sx={{
          borderBottom: 1,
          borderColor: 'divider',
          px: 2.5,
          bgcolor: isDark ? '#0f172a' : '#ffffff',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 1,
          flexShrink: 0,
        }}
      >
        <Tabs
          value={activeTab}
          onChange={(_, val) => handleTabSwitch(val as GitOpsActiveTab)}
          variant="scrollable"
          scrollButtons="auto"
          sx={{
            minHeight: 42,
            '& .MuiTab-root': {
              minHeight: 42,
              textTransform: 'none',
              fontWeight: 700,
              fontSize: '0.8rem',
              px: 1.6,
              gap: 0.7,
            },
          }}
        >
          <Tab value="overview" label="Overview" icon={<CheckCircleRoundedIcon sx={{ fontSize: 16 }} />} iconPosition="start" />
          <Tab
            value="sources"
            label={`Sources (${summaryMetrics.totalSources})`}
            icon={<GitHubIcon sx={{ fontSize: 15 }} />}
            iconPosition="start"
          />
          <Tab
            value="kustomizations"
            label={`Kustomizations (${summaryMetrics.ksCount})`}
            icon={<AutoAwesomeMotionRoundedIcon sx={{ fontSize: 16 }} />}
            iconPosition="start"
          />
          <Tab
            value="helmreleases"
            label={`Helm Releases (${summaryMetrics.hrCount})`}
            icon={<WidgetsRoundedIcon sx={{ fontSize: 16 }} />}
            iconPosition="start"
          />
          <Tab
            value="imageautomation"
            label={`Image Loops (${summaryMetrics.imageLoopCount})`}
            icon={<PublishedWithChangesRoundedIcon sx={{ fontSize: 16 }} />}
            iconPosition="start"
          />
          <Tab
            value="history"
            label="Sync Audit"
            icon={<HistoryRoundedIcon sx={{ fontSize: 16 }} />}
            iconPosition="start"
          />
        </Tabs>

        {/* Triage Status Chips */}
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.65, py: 0.6 }}>
          {(
            [
              { id: 'all', label: 'All', color: 'primary' as const },
              { id: 'failing', label: `Failing (${summaryMetrics.failingCount})`, color: 'error' as const },
              { id: 'reconciling', label: `Reconciling (${summaryMetrics.reconcilingCount})`, color: 'info' as const },
              { id: 'suspended', label: `Suspended (${summaryMetrics.suspendedCount})`, color: 'warning' as const },
            ] as const
          ).map((pill) => (
            <Chip
              key={pill.id}
              size="small"
              clickable
              label={pill.label}
              color={statusTriage === pill.id ? pill.color : 'default'}
              variant={statusTriage === pill.id ? 'filled' : 'outlined'}
              onClick={() => setStatusTriage(pill.id)}
              sx={{ height: 24, fontSize: '0.7rem', fontWeight: 700 }}
            />
          ))}
        </Box>
      </Box>

      {/* COMPACT ARCHITECTURAL TELEMETRY RIBBON */}
      <Box
        sx={{
          px: 2.5,
          py: 0.85,
          borderBottom: '1px solid',
          borderColor: 'divider',
          bgcolor: isDark ? '#0b101b' : '#f1f5f9',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 1.5,
          flexShrink: 0,
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
          <Typography variant="caption" sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.72rem', color: 'text.secondary' }}>
            <Box component="strong" sx={{ color: 'text.primary' }}>{summaryMetrics.totalSources}</Box> Sources (
            {summaryMetrics.gitCount} Git · {summaryMetrics.ociCount} OCI · {summaryMetrics.bucketCount} S3 · {summaryMetrics.helmRepoCount} Helm)
          </Typography>
          <Typography variant="caption" sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.72rem', color: 'text.secondary' }}>
            <Box component="strong" sx={{ color: summaryMetrics.readyReconcilers === summaryMetrics.totalReconcilers ? '#10b981' : '#f59e0b' }}>
              {summaryMetrics.readyReconcilers}/{summaryMetrics.totalReconcilers}
            </Box>{' '}
            Reconcilers Healthy
          </Typography>
          <Typography variant="caption" sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.72rem', color: 'text.secondary' }}>
            <Box component="strong" sx={{ color: summaryMetrics.failingCount > 0 ? '#ef4444' : 'text.primary' }}>
              {summaryMetrics.failingCount}
            </Box>{' '}
            Failing
          </Typography>
          <Typography variant="caption" sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.72rem', color: 'text.secondary' }}>
            <Box component="strong" sx={{ color: summaryMetrics.suspendedCount > 0 ? '#f59e0b' : 'text.primary' }}>
              {summaryMetrics.suspendedCount}
            </Box>{' '}
            Suspended
          </Typography>
        </Box>

        {fluxState?.lastSyncedAt && (
          <Typography variant="caption" color="text.secondary" sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.7rem' }}>
            Synced {new Date(fluxState.lastSyncedAt).toLocaleTimeString()}
          </Typography>
        )}
      </Box>

      {/* MAIN SPLIT WORKBENCH (Stage Left + Non-Blocking Flux Inspector Right) */}
      <Box sx={{ flex: 1, minHeight: 0, display: 'flex', overflow: 'hidden' }}>
        <Box sx={{ flex: 1, minWidth: 0, overflowY: 'auto', p: 2.5 }}>
          {fluxState?.error && (
            <Alert severity="warning" sx={{ mb: 2, borderRadius: 1.5 }}>
              {fluxState.error}
            </Alert>
          )}

          {/* ======================================================== */}
          {/* TAB 0: OVERVIEW STUDIO (STREAM / IMAGE LOOPS) */}
          {/* ======================================================== */}
          {activeTab === 'overview' && (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              {/* Mode Bar */}
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}>
                <ToggleButtonGroup
                  size="small"
                  exclusive
                  value={overviewSubView}
                  onChange={(_, val) => {
                    if (val) setOverviewSubView(val as OverviewSubView);
                  }}
                >
                  <ToggleButton value="bento" sx={{ textTransform: 'none', fontWeight: 700, fontSize: '0.74rem', gap: 0.6, px: 1.4 }}>
                    <DashboardRoundedIcon sx={{ fontSize: 16 }} />
                    Command Center
                  </ToggleButton>
                  <ToggleButton value="apps" sx={{ textTransform: 'none', fontWeight: 700, fontSize: '0.74rem', gap: 0.6, px: 1.4 }}>
                    <AppsRoundedIcon sx={{ fontSize: 16 }} />
                    Unified Apps ({deliveryRows.length})
                  </ToggleButton>
                  <ToggleButton value="pipeline" sx={{ textTransform: 'none', fontWeight: 700, fontSize: '0.74rem', gap: 0.6, px: 1.4 }}>
                    <AccountTreeRoundedIcon sx={{ fontSize: 16 }} />
                    Pipeline Flow
                  </ToggleButton>
                  <ToggleButton value="stream" sx={{ textTransform: 'none', fontWeight: 700, fontSize: '0.74rem', gap: 0.6, px: 1.4 }}>
                    <ViewStreamRoundedIcon sx={{ fontSize: 16 }} />
                    Delivery Stream
                  </ToggleButton>
                  <ToggleButton value="imageloops" sx={{ textTransform: 'none', fontWeight: 700, fontSize: '0.74rem', gap: 0.6, px: 1.4 }}>
                    <AutorenewRoundedIcon sx={{ fontSize: 16 }} />
                    Image Loops ({fluxState?.imageUpdateAutomations.length || 0})
                  </ToggleButton>
                </ToggleButtonGroup>

                <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.74rem' }}>
                  Click any Flux object to inspect Conditions, Managed Pods, Events &amp; Live YAML
                </Typography>
              </Box>

              {overviewSubView === 'bento' ? (
                <GitOpsBentoCommandCenter
                  summaryMetrics={summaryMetrics}
                  attentionItems={attentionItems}
                  deliveryRows={deliveryRows}
                  fluxState={fluxState}
                  syncingId={syncingId}
                  onInspect={(target) => setInspectedTarget(target)}
                  onReconcile={handleReconcileFlux}
                  onSwitchView={(v) => setOverviewSubView(v)}
                />
              ) : overviewSubView === 'apps' ? (
                <GitOpsUnifiedAppsGrid
                  deliveryRows={deliveryRows}
                  fluxState={fluxState}
                  syncingId={syncingId}
                  onInspect={(target) => setInspectedTarget(target)}
                  onReconcile={handleReconcileFlux}
                  onToggleSuspend={(kind, id, name) => handleToggleSuspend(kind, id, name)}
                />
              ) : overviewSubView === 'pipeline' ? (
                <GitOpsPipelineFlowView
                  deliveryRows={deliveryRows}
                  fluxState={fluxState}
                  syncingId={syncingId}
                  onInspect={(target) => setInspectedTarget(target)}
                  onReconcile={handleReconcileFlux}
                />
              ) : overviewSubView === 'imageloops' ? (
                fluxState && (fluxState.imageUpdateAutomations || []).length > 0 ? (
                  <FluxImageAutomationCard
                    fluxState={fluxState}
                    pods={pods}
                    syncingId={syncingId}
                    onInspect={(target) => setInspectedTarget(target)}
                    onReconcile={handleReconcileFlux}
                    onOpenLogs={onOpenLogs}
                  />
                ) : (
                  <Paper variant="outlined" sx={{ p: 3, borderRadius: 2, textAlign: 'center' }}>
                    <Typography variant="body2" sx={{ fontWeight: 700, mb: 0.5 }}>
                      No FluxCD ImageUpdateAutomation pipelines detected yet
                    </Typography>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1.5 }}>
                      Apply <code>deploy/flux/</code> manifests to visualize Registry Scan → Policy → Git Write-Back → Running Pod loops live.
                    </Typography>
                    <Button
                      size="small"
                      variant="outlined"
                      onClick={() => handleTabSwitch('imageautomation')}
                      sx={{ textTransform: 'none', fontWeight: 700 }}
                    >
                      Open Image Automation Tables
                    </Button>
                  </Paper>
                )
              ) : (
                <>
                  {/* ATTENTION QUEUE (Auto-collapses to 1-line green banner when 0 issues) */}
                  {attentionItems.length === 0 ? (
                    <Paper
                      variant="outlined"
                      sx={{
                        px: 2,
                        py: 1,
                        borderRadius: 1.5,
                        borderColor: alpha('#10b981', 0.35),
                        bgcolor: alpha('#10b981', isDark ? 0.08 : 0.05),
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 1,
                      }}
                    >
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <CheckCircleRoundedIcon sx={{ fontSize: 18, color: '#10b981' }} />
                        <Typography variant="body2" sx={{ fontWeight: 700, fontSize: '0.8rem' }}>
                          All {summaryMetrics.totalSources} sources and {summaryMetrics.totalReconcilers} reconcilers in scope are synced and healthy.
                        </Typography>
                      </Box>
                      <Chip size="small" label="0 Attention Items" color="success" sx={{ fontSize: '0.7rem', fontWeight: 700 }} />
                    </Paper>
                  ) : (
                    <Paper
                      variant="outlined"
                      sx={{
                        p: 1.75,
                        borderRadius: 2,
                        borderColor: alpha('#ef4444', 0.4),
                        bgcolor: alpha('#ef4444', isDark ? 0.06 : 0.03),
                      }}
                    >
                      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1.1 }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.85 }}>
                          <WarningAmberRoundedIcon sx={{ fontSize: 18, color: '#ef4444' }} />
                          <Typography variant="subtitle2" sx={{ fontWeight: 800, fontSize: '0.84rem' }}>
                            Needs Attention ({attentionItems.length})
                          </Typography>
                        </Box>
                      </Box>
                      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75 }}>
                        {attentionItems.slice(0, 6).map((att) => (
                          <Paper
                            key={att.key}
                            variant="outlined"
                            onClick={() => setInspectedTarget({ kind: att.kind, item: att.raw })}
                            sx={{
                              px: 1.5,
                              py: 1,
                              borderRadius: 1.5,
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              flexWrap: 'wrap',
                              gap: 1,
                              '&:hover': { borderColor: 'primary.main' },
                            }}
                          >
                            <Box sx={{ minWidth: 0, flex: 1 }}>
                              <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexWrap: 'wrap' }}>
                                <Chip
                                  size="small"
                                  label={att.status}
                                  color={att.status === 'Failed' ? 'error' : 'warning'}
                                  sx={{ height: 20, fontSize: '0.7rem', fontWeight: 700 }}
                                />
                                <Typography variant="body2" sx={{ fontFamily: MONO_FONT_FAMILY, fontWeight: 700, fontSize: '0.78rem' }}>
                                  {att.kind}/{att.name}
                                </Typography>
                                <Typography variant="caption" color="text.secondary" sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.7rem' }}>
                                  ns: {att.namespace}
                                </Typography>
                              </Box>
                              <Typography
                                variant="caption"
                                color="text.secondary"
                                sx={{
                                  display: 'block',
                                  fontFamily: MONO_FONT_FAMILY,
                                  fontSize: '0.72rem',
                                  mt: 0.3,
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {att.message}
                              </Typography>
                            </Box>

                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.6 }} onClick={(e) => e.stopPropagation()}>
                              <Button
                                size="small"
                                variant="outlined"
                                disabled={syncingId === att.id}
                                onClick={() => handleReconcileFlux(att.kind, att.id, att.name, att.kind === 'Kustomization' || att.kind === 'HelmRelease')}
                                sx={{ textTransform: 'none', fontWeight: 700, fontSize: '0.7rem', borderRadius: 1.25 }}
                              >
                                {att.kind === 'Kustomization' || att.kind === 'HelmRelease' ? 'Reconcile + Source' : 'Reconcile'}
                              </Button>
                            </Box>
                          </Paper>
                        ))}
                      </Box>
                    </Paper>
                  )}

                  {/* CLOSED-LOOP IMAGE AUTOMATION VISUALIZER */}
                  <FluxImageAutomationCard
                    fluxState={fluxState}
                    pods={pods}
                    syncingId={syncingId}
                    onInspect={(target) => setInspectedTarget(target)}
                    onReconcile={handleReconcileFlux}
                    onOpenLogs={onOpenLogs}
                  />

                  {/* CAPACITOR-STYLE EXPANDABLE DELIVERY STREAM */}
                  <Paper variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1, mb: 1.5 }}>
                      <Box>
                        <Typography variant="subtitle2" sx={{ fontWeight: 800 }}>
                          Delivery Pipelines &amp; Managed Inventory ({deliveryRows.length})
                        </Typography>
                        <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.74rem' }}>
                          Expand any Kustomization to inspect its managed Kubernetes Deployments, Services, Pods &amp; live logs
                        </Typography>
                      </Box>
                      {deliveryRows.length > 20 && (
                        <Button
                          size="small"
                          variant="outlined"
                          onClick={() => setShowAllDelivery((v) => !v)}
                          sx={{ textTransform: 'none', fontWeight: 700, fontSize: '0.72rem', borderRadius: 1.5 }}
                        >
                          {showAllDelivery ? 'Show Top 20' : `Show All (${deliveryRows.length})`}
                        </Button>
                      )}
                    </Box>

                    {deliveryRows.length === 0 ? (
                      <Alert severity="info" sx={{ borderRadius: 1.5 }}>
                        No GitOps Kustomizations or HelmReleases match your current namespace/status filters.
                      </Alert>
                    ) : (
                      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.9 }}>
                        {(showAllDelivery ? deliveryRows : deliveryRows.slice(0, 20)).map((row) => {
                          const isExpanded = Boolean(expandedRows[row.key]);
                          const isSelected = selectedInspectorKey === row.key;
                          const canExpand = row.kind === 'Kustomization' && row.inventory.length > 0;

                          return (
                            <Paper
                              key={row.key}
                              variant="outlined"
                              sx={{
                                borderRadius: 1.5,
                                borderColor: isSelected
                                  ? 'primary.main'
                                  : !row.ready && !row.suspended
                                    ? alpha('#ef4444', 0.4)
                                    : 'divider',
                                bgcolor: isSelected
                                  ? alpha(theme.palette.primary.main, isDark ? 0.08 : 0.04)
                                  : isDark
                                    ? 'rgba(255,255,255,0.018)'
                                    : '#ffffff',
                              }}
                            >
                              <Box
                                onClick={() => setInspectedTarget({ kind: row.kind, item: row.raw })}
                                sx={{
                                  px: 1.5,
                                  py: 1,
                                  cursor: 'pointer',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  flexWrap: 'wrap',
                                  gap: 1,
                                }}
                              >
                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0, flexWrap: 'wrap' }}>
                                  {canExpand ? (
                                    <IconButton
                                      size="small"
                                      aria-label={`${isExpanded ? 'Collapse' : 'Expand'} inventory for ${row.name}`}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setExpandedRows((prev) => ({ ...prev, [row.key]: !prev[row.key] }));
                                      }}
                                      sx={{ p: 0.3 }}
                                    >
                                      {isExpanded ? <KeyboardArrowDownRoundedIcon fontSize="small" /> : <KeyboardArrowRightRoundedIcon fontSize="small" />}
                                    </IconButton>
                                  ) : (
                                    <Box sx={{ width: 26 }} />
                                  )}

                                  <Chip
                                    size="small"
                                    label={row.kind === 'Kustomization' ? 'KS' : 'HR'}
                                    sx={{
                                      height: 20,
                                      fontSize: '0.7rem',
                                      fontFamily: MONO_FONT_FAMILY,
                                      fontWeight: 700,
                                      bgcolor: row.kind === 'Kustomization'
                                        ? alpha('#3b82f6', isDark ? 0.16 : 0.1)
                                        : alpha('#a855f7', isDark ? 0.16 : 0.1),
                                    }}
                                  />

                                  <Box sx={{ minWidth: 0 }}>
                                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexWrap: 'wrap' }}>
                                      <Typography variant="body2" sx={{ fontFamily: MONO_FONT_FAMILY, fontWeight: 700, fontSize: '0.8rem' }}>
                                        {row.name}
                                      </Typography>
                                      <Typography variant="caption" color="text.secondary" sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.7rem' }}>
                                        ({row.namespace})
                                      </Typography>
                                      {row.hasDrift && (
                                        <Chip size="small" color="warning" label="Revision Drift" sx={{ height: 18, fontSize: '0.7rem', fontWeight: 700 }} />
                                      )}
                                      {row.dependsOn.length > 0 && (
                                        <Chip
                                          size="small"
                                          variant="outlined"
                                          label={`dependsOn: ${row.dependsOn.length}`}
                                          sx={{ height: 18, fontSize: '0.7rem', fontFamily: MONO_FONT_FAMILY }}
                                        />
                                      )}
                                    </Box>
                                    <Typography variant="caption" color="text.secondary" sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.7rem', display: 'block' }}>
                                      {row.sourceLabel} → {row.detailLabel}
                                      {row.inventoryCount > 0 ? ` · ${row.inventoryCount} managed objects` : ''}
                                    </Typography>
                                  </Box>
                                </Box>

                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.65, flexShrink: 0 }} onClick={(e) => e.stopPropagation()}>
                                  <Chip
                                    size="small"
                                    label={row.suspended ? 'Suspended' : row.reconciling ? 'Reconciling' : row.ready ? 'Synced' : 'Failed'}
                                    color={row.suspended ? 'warning' : row.reconciling ? 'info' : row.ready ? 'success' : 'error'}
                                    sx={{ height: 22, fontSize: '0.7rem', fontWeight: 700 }}
                                  />
                                  <Tooltip title="Reconcile">
                                    <span>
                                      <IconButton
                                        size="small"
                                        aria-label={`Reconcile ${row.kind} ${row.name}`}
                                        disabled={syncingId === row.id}
                                        onClick={() => handleReconcileFlux(row.kind, row.id, row.name, false)}
                                      >
                                        <SyncRoundedIcon sx={{ fontSize: 16 }} />
                                      </IconButton>
                                    </span>
                                  </Tooltip>
                                  <Tooltip title={row.suspended ? 'Resume' : 'Suspend'}>
                                    <span>
                                      <IconButton
                                        size="small"
                                        aria-label={`${row.suspended ? 'Resume' : 'Suspend'} ${row.kind} ${row.name}`}
                                        disabled={syncingId === row.id}
                                        onClick={() => handleToggleSuspend(row.kind, row.id, row.name)}
                                      >
                                        {row.suspended ? (
                                          <PlayCircleOutlineRoundedIcon sx={{ fontSize: 16 }} />
                                        ) : (
                                          <PauseCircleOutlineRoundedIcon sx={{ fontSize: 16 }} />
                                        )}
                                      </IconButton>
                                    </span>
                                  </Tooltip>
                                </Box>
                              </Box>

                              {/* Inline Capacitor-Style Inventory + Live Pods Drawer */}
                              {canExpand && (
                                <Collapse in={isExpanded} timeout="auto" unmountOnExit>
                                  <Box
                                    sx={{
                                      px: 2,
                                      pb: 1.25,
                                      pt: 0.75,
                                      borderTop: '1px dashed',
                                      borderColor: 'divider',
                                      bgcolor: isDark ? 'rgba(0,0,0,0.18)' : '#f8fafc',
                                      display: 'flex',
                                      flexDirection: 'column',
                                      gap: 0.6,
                                    }}
                                  >
                                    {row.inventory.slice(0, 12).map((inv) => {
                                      const invNs = inv.namespace || row.raw?.targetNamespace || row.namespace;
                                      const matchedPods =
                                        ['Deployment', 'StatefulSet', 'DaemonSet'].includes(inv.kind)
                                          ? pods.filter((p) => p.namespace === invNs && p.name.startsWith(`${inv.name}-`))
                                          : [];
                                      const primaryPod = matchedPods[0];

                                      return (
                                        <Box
                                          key={inv.id}
                                          sx={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'space-between',
                                            gap: 1,
                                            flexWrap: 'wrap',
                                          }}
                                        >
                                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, minWidth: 0 }}>
                                            <Chip size="small" label={inv.kind} sx={{ height: 18, fontSize: '0.7rem', fontFamily: MONO_FONT_FAMILY }} />
                                            <Typography variant="caption" sx={{ fontFamily: MONO_FONT_FAMILY, fontWeight: 600, fontSize: '0.73rem' }}>
                                              {inv.name}
                                            </Typography>
                                            {inv.namespace && (
                                              <Typography variant="caption" color="text.secondary" sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.7rem' }}>
                                                ({inv.namespace})
                                              </Typography>
                                            )}
                                            {matchedPods.length > 0 && (
                                              <Chip
                                                size="small"
                                                color={matchedPods.every((p) => p.status === 'Running') ? 'success' : 'warning'}
                                                label={`${matchedPods.filter((p) => p.status === 'Running').length}/${matchedPods.length} pods`}
                                                sx={{ height: 18, fontSize: '0.7rem', fontFamily: MONO_FONT_FAMILY }}
                                              />
                                            )}
                                          </Box>

                                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.4 }}>
                                            {onViewYaml && (
                                              <IconButton
                                                size="small"
                                                aria-label={`Inspect YAML for ${inv.kind} ${inv.name}`}
                                                onClick={() => onViewYaml({ name: inv.name, namespace: invNs, kind: `${inv.kind.toLowerCase()}s` })}
                                              >
                                                <CodeIcon sx={{ fontSize: 14 }} />
                                              </IconButton>
                                            )}
                                            {primaryPod && onOpenLogs && (
                                              <Button
                                                size="small"
                                                variant="outlined"
                                                startIcon={<ReceiptLongIcon sx={{ fontSize: 13 }} />}
                                                onClick={() => onOpenLogs(primaryPod, 'pods')}
                                                sx={{ minWidth: 0, px: 0.85, py: 0.1, fontSize: '0.7rem', textTransform: 'none', borderRadius: 1 }}
                                              >
                                                Logs
                                              </Button>
                                            )}
                                            {primaryPod && onOpenExec && (
                                              <IconButton
                                                size="small"
                                                aria-label={`Exec shell into ${primaryPod.name}`}
                                                onClick={() => onOpenExec(primaryPod)}
                                              >
                                                <TerminalIcon sx={{ fontSize: 14 }} />
                                              </IconButton>
                                            )}
                                          </Box>
                                        </Box>
                                      );
                                    })}
                                    {row.inventory.length > 12 && (
                                      <Button
                                        size="small"
                                        onClick={() => setInspectedTarget({ kind: row.kind, item: row.raw })}
                                        sx={{ alignSelf: 'flex-start', textTransform: 'none', fontSize: '0.72rem', fontWeight: 700 }}
                                      >
                                        View all {row.inventory.length} managed objects in Inspector
                                      </Button>
                                    )}
                                  </Box>
                                </Collapse>
                              )}
                            </Paper>
                          );
                        })}
                      </Box>
                    )}
                  </Paper>
                </>
              )}
            </Box>
          )}

          {/* ======================================================== */}
          {/* TAB 1: SOURCES OF TRUTH (SOT) */}
          {/* ======================================================== */}
          {activeTab === 'sources' && (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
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

              <Paper variant="outlined" sx={{ borderRadius: 2, overflowX: 'auto' }}>
                <Table size="small">
                  <TableHead sx={{ bgcolor: 'action.hover' }}>
                    <TableRow>
                      <TableCell>Kind</TableCell>
                      <TableCell>Source Name</TableCell>
                      <TableCell>Namespace</TableCell>
                      <TableCell>Target URL / Bucket</TableCell>
                      <TableCell>Ref / Tag</TableCell>
                      <TableCell>Interval</TableCell>
                      <TableCell>Status</TableCell>
                      <TableCell align="right">Actions</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {(sourceFilter === 'all' || sourceFilter === 'GitRepository') &&
                      filteredFlux.gitRepositories.map((r) => (
                        <TableRow key={r.id} hover sx={{ cursor: 'pointer' }} onClick={() => setInspectedTarget({ kind: 'GitRepository', item: r })}>
                          <TableCell><Chip label="GitRepository" size="small" icon={<GitHubIcon sx={{ fontSize: 14 }} />} sx={{ fontSize: '0.7rem', fontWeight: 700 }} /></TableCell>
                          <TableCell sx={{ fontWeight: 700, color: 'primary.main', fontFamily: MONO_FONT_FAMILY }}>{r.name}</TableCell>
                          <TableCell><Chip label={r.namespace} size="small" sx={{ fontSize: '0.7rem' }} /></TableCell>
                          <TableCell sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.74rem', color: 'text.secondary', maxWidth: 320, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.url}</TableCell>
                          <TableCell><Chip label={r.branch || r.tag || r.semver || 'HEAD'} size="small" variant="outlined" sx={{ fontSize: '0.7rem' }} /></TableCell>
                          <TableCell sx={{ fontSize: '0.74rem', fontFamily: MONO_FONT_FAMILY }}>{r.interval}</TableCell>
                          <TableCell><Chip label={r.suspended ? 'Suspended' : r.ready ? 'Ready' : 'Failed'} size="small" color={r.suspended ? 'warning' : r.ready ? 'success' : 'error'} sx={{ fontSize: '0.7rem', fontWeight: 700 }} /></TableCell>
                          <TableCell align="right" onClick={(e) => e.stopPropagation()}>
                            <Box sx={{ display: 'inline-flex', gap: 0.5 }}>
                              <IconButton size="small" aria-label={`Reconcile GitRepository ${r.name}`} disabled={syncingId === r.id} onClick={() => handleReconcileFlux('GitRepository', r.id, r.name)}>
                                <SyncRoundedIcon sx={{ fontSize: 17 }} />
                              </IconButton>
                              <IconButton size="small" aria-label={`${r.suspended ? 'Resume' : 'Suspend'} GitRepository ${r.name}`} onClick={() => handleToggleSuspend('GitRepository', r.id, r.name)}>
                                {r.suspended ? <PlayCircleOutlineRoundedIcon sx={{ fontSize: 17 }} /> : <PauseCircleOutlineRoundedIcon sx={{ fontSize: 17 }} />}
                              </IconButton>
                            </Box>
                          </TableCell>
                        </TableRow>
                      ))}

                    {(sourceFilter === 'all' || sourceFilter === 'OCIRepository') &&
                      filteredFlux.ociRepositories.map((o) => (
                        <TableRow key={o.id} hover sx={{ cursor: 'pointer' }} onClick={() => setInspectedTarget({ kind: 'OCIRepository', item: o })}>
                          <TableCell><Chip label="OCIRepository" size="small" icon={<CloudQueueRoundedIcon sx={{ fontSize: 14 }} />} sx={{ fontSize: '0.7rem', fontWeight: 700 }} /></TableCell>
                          <TableCell sx={{ fontWeight: 700, color: 'primary.main', fontFamily: MONO_FONT_FAMILY }}>{o.name}</TableCell>
                          <TableCell><Chip label={o.namespace} size="small" sx={{ fontSize: '0.7rem' }} /></TableCell>
                          <TableCell sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.74rem', color: 'text.secondary', maxWidth: 320, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{o.url}</TableCell>
                          <TableCell><Chip label={o.tag || 'latest'} size="small" variant="outlined" sx={{ fontSize: '0.7rem' }} /></TableCell>
                          <TableCell sx={{ fontSize: '0.74rem', fontFamily: MONO_FONT_FAMILY }}>{o.interval}</TableCell>
                          <TableCell><Chip label={o.suspended ? 'Suspended' : o.ready ? 'Ready' : 'Failed'} size="small" color={o.suspended ? 'warning' : o.ready ? 'success' : 'error'} sx={{ fontSize: '0.7rem', fontWeight: 700 }} /></TableCell>
                          <TableCell align="right" onClick={(e) => e.stopPropagation()}>
                            <Box sx={{ display: 'inline-flex', gap: 0.5 }}>
                              <IconButton size="small" aria-label={`Reconcile OCIRepository ${o.name}`} disabled={syncingId === o.id} onClick={() => handleReconcileFlux('OCIRepository', o.id, o.name)}>
                                <SyncRoundedIcon sx={{ fontSize: 17 }} />
                              </IconButton>
                              <IconButton size="small" aria-label={`${o.suspended ? 'Resume' : 'Suspend'} OCIRepository ${o.name}`} onClick={() => handleToggleSuspend('OCIRepository', o.id, o.name)}>
                                {o.suspended ? <PlayCircleOutlineRoundedIcon sx={{ fontSize: 17 }} /> : <PauseCircleOutlineRoundedIcon sx={{ fontSize: 17 }} />}
                              </IconButton>
                            </Box>
                          </TableCell>
                        </TableRow>
                      ))}

                    {(sourceFilter === 'all' || sourceFilter === 'Bucket') &&
                      filteredFlux.buckets.map((b) => (
                        <TableRow key={b.id} hover sx={{ cursor: 'pointer' }} onClick={() => setInspectedTarget({ kind: 'Bucket', item: b })}>
                          <TableCell><Chip label="Bucket (S3)" size="small" icon={<FolderZipRoundedIcon sx={{ fontSize: 14 }} />} sx={{ fontSize: '0.7rem', fontWeight: 700 }} /></TableCell>
                          <TableCell sx={{ fontWeight: 700, color: 'primary.main', fontFamily: MONO_FONT_FAMILY }}>{b.name}</TableCell>
                          <TableCell><Chip label={b.namespace} size="small" sx={{ fontSize: '0.7rem' }} /></TableCell>
                          <TableCell sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.74rem', color: 'text.secondary' }}>{b.bucketName} ({b.endpoint})</TableCell>
                          <TableCell><Chip label={b.provider} size="small" variant="outlined" sx={{ fontSize: '0.7rem' }} /></TableCell>
                          <TableCell sx={{ fontSize: '0.74rem', fontFamily: MONO_FONT_FAMILY }}>{b.interval}</TableCell>
                          <TableCell><Chip label={b.suspended ? 'Suspended' : b.ready ? 'Ready' : 'Failed'} size="small" color={b.suspended ? 'warning' : b.ready ? 'success' : 'error'} sx={{ fontSize: '0.7rem', fontWeight: 700 }} /></TableCell>
                          <TableCell align="right" onClick={(e) => e.stopPropagation()}>
                            <Box sx={{ display: 'inline-flex', gap: 0.5 }}>
                              <IconButton size="small" aria-label={`Reconcile Bucket ${b.name}`} disabled={syncingId === b.id} onClick={() => handleReconcileFlux('Bucket', b.id, b.name)}>
                                <SyncRoundedIcon sx={{ fontSize: 17 }} />
                              </IconButton>
                              <IconButton size="small" aria-label={`${b.suspended ? 'Resume' : 'Suspend'} Bucket ${b.name}`} onClick={() => handleToggleSuspend('Bucket', b.id, b.name)}>
                                {b.suspended ? <PlayCircleOutlineRoundedIcon sx={{ fontSize: 17 }} /> : <PauseCircleOutlineRoundedIcon sx={{ fontSize: 17 }} />}
                              </IconButton>
                            </Box>
                          </TableCell>
                        </TableRow>
                      ))}

                    {(sourceFilter === 'all' || sourceFilter === 'HelmRepository') &&
                      filteredFlux.helmRepositories.map((hr) => (
                        <TableRow key={hr.id} hover sx={{ cursor: 'pointer' }} onClick={() => setInspectedTarget({ kind: 'HelmRepository', item: hr })}>
                          <TableCell><Chip label="HelmRepository" size="small" icon={<StoreRoundedIcon sx={{ fontSize: 14 }} />} sx={{ fontSize: '0.7rem', fontWeight: 700 }} /></TableCell>
                          <TableCell sx={{ fontWeight: 700, color: 'primary.main', fontFamily: MONO_FONT_FAMILY }}>{hr.name}</TableCell>
                          <TableCell><Chip label={hr.namespace} size="small" sx={{ fontSize: '0.7rem' }} /></TableCell>
                          <TableCell sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.74rem', color: 'text.secondary', maxWidth: 320, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{hr.url}</TableCell>
                          <TableCell><Chip label={hr.type} size="small" variant="outlined" sx={{ fontSize: '0.7rem' }} /></TableCell>
                          <TableCell sx={{ fontSize: '0.74rem', fontFamily: MONO_FONT_FAMILY }}>{hr.interval}</TableCell>
                          <TableCell><Chip label={hr.suspended ? 'Suspended' : hr.ready ? 'Ready' : 'Failed'} size="small" color={hr.suspended ? 'warning' : hr.ready ? 'success' : 'error'} sx={{ fontSize: '0.7rem', fontWeight: 700 }} /></TableCell>
                          <TableCell align="right" onClick={(e) => e.stopPropagation()}>
                            <Box sx={{ display: 'inline-flex', gap: 0.5 }}>
                              <IconButton size="small" aria-label={`Reconcile HelmRepository ${hr.name}`} disabled={syncingId === hr.id} onClick={() => handleReconcileFlux('HelmRepository', hr.id, hr.name)}>
                                <SyncRoundedIcon sx={{ fontSize: 17 }} />
                              </IconButton>
                              <IconButton size="small" aria-label={`${hr.suspended ? 'Resume' : 'Suspend'} HelmRepository ${hr.name}`} onClick={() => handleToggleSuspend('HelmRepository', hr.id, hr.name)}>
                                {hr.suspended ? <PlayCircleOutlineRoundedIcon sx={{ fontSize: 17 }} /> : <PauseCircleOutlineRoundedIcon sx={{ fontSize: 17 }} />}
                              </IconButton>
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
                            No matching {sourceFilter === 'all' ? 'FluxCD sources' : sourceFilter} found for the current filters.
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
            <Paper variant="outlined" sx={{ borderRadius: 2, overflowX: 'auto' }}>
              <Table size="small">
                <TableHead sx={{ bgcolor: 'action.hover' }}>
                  <TableRow>
                    <TableCell>Kustomization</TableCell>
                    <TableCell>Namespace</TableCell>
                    <TableCell>Source Ref</TableCell>
                    <TableCell>Target Path</TableCell>
                    <TableCell>Objects</TableCell>
                    <TableCell>Last Applied</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell align="right">Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {filteredFlux.kustomizations.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} sx={{ py: 4, textAlign: 'center', color: 'text.secondary' }}>
                        No Kustomizations found for the current filters.
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredFlux.kustomizations.map((k) => (
                      <TableRow key={k.id} hover sx={{ cursor: 'pointer' }} onClick={() => setInspectedTarget({ kind: 'Kustomization', item: k })}>
                        <TableCell sx={{ fontWeight: 700, color: 'primary.main', fontFamily: MONO_FONT_FAMILY, maxWidth: 210, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {k.name}
                        </TableCell>
                        <TableCell><Chip label={k.namespace} size="small" sx={{ fontSize: '0.7rem' }} /></TableCell>
                        <TableCell><Chip label={`${k.sourceKind}/${k.sourceName}`} size="small" variant="outlined" sx={{ fontSize: '0.7rem', fontFamily: MONO_FONT_FAMILY }} /></TableCell>
                        <TableCell sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.74rem', maxWidth: 190, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{k.path}</TableCell>
                        <TableCell sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.74rem' }}>{k.inventoryCount ?? 0}</TableCell>
                        <TableCell sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.72rem', color: 'text.secondary', whiteSpace: 'nowrap' }}>{k.lastAppliedRevision}</TableCell>
                        <TableCell><Chip label={k.suspended ? 'Suspended' : k.ready ? 'Applied' : 'Failed'} size="small" color={k.suspended ? 'warning' : k.ready ? 'success' : 'error'} sx={{ fontSize: '0.7rem', fontWeight: 700 }} /></TableCell>
                        <TableCell align="right" sx={{ whiteSpace: 'nowrap' }} onClick={(e) => e.stopPropagation()}>
                          <Box sx={{ display: 'inline-flex', gap: 0.4 }}>
                            <Tooltip title="Reconcile Kustomization">
                              <IconButton size="small" aria-label={`Reconcile Kustomization ${k.name}`} disabled={syncingId === k.id} onClick={() => handleReconcileFlux('Kustomization', k.id, k.name, false)}>
                                <SyncRoundedIcon sx={{ fontSize: 17 }} />
                              </IconButton>
                            </Tooltip>
                            <Tooltip title={k.suspended ? 'Resume' : 'Suspend'}>
                              <IconButton size="small" aria-label={`${k.suspended ? 'Resume' : 'Suspend'} Kustomization ${k.name}`} onClick={() => handleToggleSuspend('Kustomization', k.id, k.name)}>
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
          )}

          {/* ======================================================== */}
          {/* TAB 3: HELM RELEASES (HR) */}
          {/* ======================================================== */}
          {activeTab === 'helmreleases' && (
            <Paper variant="outlined" sx={{ borderRadius: 2, overflowX: 'auto' }}>
              <Table size="small">
                <TableHead sx={{ bgcolor: 'action.hover' }}>
                  <TableRow>
                    <TableCell>HelmRelease</TableCell>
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
                        No Flux HelmReleases found for the current filters.
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredFlux.helmReleases.map((hr) => (
                      <TableRow key={hr.id} hover sx={{ cursor: 'pointer' }} onClick={() => setInspectedTarget({ kind: 'HelmRelease', item: hr })}>
                        <TableCell sx={{ fontWeight: 700, color: 'primary.main', fontFamily: MONO_FONT_FAMILY }}>{hr.name}</TableCell>
                        <TableCell><Chip label={hr.namespace} size="small" sx={{ fontSize: '0.7rem' }} /></TableCell>
                        <TableCell><Chip label={`${hr.chartSourceKind}/${hr.chartSourceName}`} size="small" variant="outlined" sx={{ fontSize: '0.7rem', fontFamily: MONO_FONT_FAMILY }} /></TableCell>
                        <TableCell sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.74rem' }}>{hr.chart} ({hr.version})</TableCell>
                        <TableCell sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.74rem' }}>{hr.targetNamespace || hr.namespace}</TableCell>
                        <TableCell sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.74rem' }}>{hr.interval}</TableCell>
                        <TableCell><Chip label={hr.suspended ? 'Suspended' : hr.ready ? 'Deployed' : 'Failed'} size="small" color={hr.suspended ? 'warning' : hr.ready ? 'success' : 'error'} sx={{ fontSize: '0.7rem', fontWeight: 700 }} /></TableCell>
                        <TableCell align="right" sx={{ whiteSpace: 'nowrap' }} onClick={(e) => e.stopPropagation()}>
                          <Box sx={{ display: 'inline-flex', gap: 0.4 }}>
                            <IconButton size="small" aria-label={`Reconcile HelmRelease ${hr.name}`} disabled={syncingId === hr.id} onClick={() => handleReconcileFlux('HelmRelease', hr.id, hr.name, false)}>
                              <SyncRoundedIcon sx={{ fontSize: 17 }} />
                            </IconButton>
                            <IconButton size="small" aria-label={`${hr.suspended ? 'Resume' : 'Suspend'} HelmRelease ${hr.name}`} onClick={() => handleToggleSuspend('HelmRelease', hr.id, hr.name)}>
                              {hr.suspended ? <PlayCircleOutlineRoundedIcon sx={{ fontSize: 17 }} /> : <PauseCircleOutlineRoundedIcon sx={{ fontSize: 17 }} />}
                            </IconButton>
                          </Box>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </Paper>
          )}

          {/* ======================================================== */}
          {/* TAB 4: IMAGE AUTOMATION & POLICIES */}
          {/* ======================================================== */}
          {activeTab === 'imageautomation' && (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
              <FluxImageAutomationCard
                fluxState={fluxState}
                pods={pods}
                syncingId={syncingId}
                onInspect={(target) => setInspectedTarget(target)}
                onReconcile={handleReconcileFlux}
                onOpenLogs={onOpenLogs}
              />

              <Box>
                <Typography variant="subtitle2" sx={{ fontWeight: 800, mb: 1.1 }}>
                  1. Scanned Image Repositories (ImageRepository)
                </Typography>
                <Paper variant="outlined" sx={{ borderRadius: 2, overflowX: 'auto' }}>
                  <Table size="small">
                    <TableHead sx={{ bgcolor: 'action.hover' }}>
                      <TableRow>
                        <TableCell>Name</TableCell>
                        <TableCell>Namespace</TableCell>
                        <TableCell>Registry Image</TableCell>
                        <TableCell>Interval</TableCell>
                        <TableCell>Discovered Tags</TableCell>
                        <TableCell>Status</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {filteredFlux.imageRepositories.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={6} sx={{ py: 3, textAlign: 'center', color: 'text.secondary', fontSize: '0.8rem' }}>
                            No ImageRepository CRs detected. Apply <code>deploy/flux/</code> to scan container registries.
                          </TableCell>
                        </TableRow>
                      ) : (
                        filteredFlux.imageRepositories.map((ir) => (
                          <TableRow key={ir.id} hover sx={{ cursor: 'pointer' }} onClick={() => setInspectedTarget({ kind: 'ImageRepository', item: ir })}>
                            <TableCell sx={{ fontWeight: 700, color: 'primary.main', fontFamily: MONO_FONT_FAMILY }}>{ir.name}</TableCell>
                            <TableCell><Chip label={ir.namespace} size="small" sx={{ fontSize: '0.7rem' }} /></TableCell>
                            <TableCell sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.75rem' }}>{ir.image}</TableCell>
                            <TableCell sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.75rem' }}>{ir.interval}</TableCell>
                            <TableCell><Chip label={`${ir.scannedTagsCount} tags`} size="small" variant="outlined" sx={{ fontSize: '0.7rem' }} /></TableCell>
                            <TableCell><Chip label={ir.scanStatus} size="small" color={ir.scanStatus === 'OK' ? 'success' : 'warning'} sx={{ fontSize: '0.7rem', fontWeight: 700 }} /></TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </Paper>
              </Box>

              <Box>
                <Typography variant="subtitle2" sx={{ fontWeight: 800, mb: 1.1 }}>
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
                        <TableCell>Filter / Range</TableCell>
                        <TableCell>Selected Tag</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {filteredFlux.imagePolicies.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={6} sx={{ py: 3, textAlign: 'center', color: 'text.secondary', fontSize: '0.8rem' }}>
                            No ImagePolicy CRs configured in this cluster yet.
                          </TableCell>
                        </TableRow>
                      ) : (
                        filteredFlux.imagePolicies.map((ip) => (
                          <TableRow key={ip.id} hover sx={{ cursor: 'pointer' }} onClick={() => setInspectedTarget({ kind: 'ImagePolicy', item: ip })}>
                            <TableCell sx={{ fontWeight: 700, color: 'primary.main', fontFamily: MONO_FONT_FAMILY }}>{ip.name}</TableCell>
                            <TableCell><Chip label={ip.namespace} size="small" sx={{ fontSize: '0.7rem' }} /></TableCell>
                            <TableCell sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.75rem' }}>{ip.imageRepoRef}</TableCell>
                            <TableCell><Chip label={ip.policyType} size="small" sx={{ fontSize: '0.7rem' }} /></TableCell>
                            <TableCell sx={{ fontFamily: MONO_FONT_FAMILY, fontWeight: 700, color: '#38bdf8' }}>{ip.range}</TableCell>
                            <TableCell><Chip label={ip.selectedTag} size="small" color="success" sx={{ fontSize: '0.7rem', fontWeight: 700, fontFamily: MONO_FONT_FAMILY }} /></TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </Paper>
              </Box>

              <Box>
                <Typography variant="subtitle2" sx={{ fontWeight: 800, mb: 1.1 }}>
                  3. Automated Git Write-Back (ImageUpdateAutomation)
                </Typography>
                <Paper variant="outlined" sx={{ borderRadius: 2, overflowX: 'auto' }}>
                  <Table size="small">
                    <TableHead sx={{ bgcolor: 'action.hover' }}>
                      <TableRow>
                        <TableCell>Name</TableCell>
                        <TableCell>Namespace</TableCell>
                        <TableCell>GitRepository</TableCell>
                        <TableCell>Path</TableCell>
                        <TableCell>Branch</TableCell>
                        <TableCell>Last Push Commit</TableCell>
                        <TableCell>Status</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {filteredFlux.imageUpdateAutomations.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={7} sx={{ py: 3, textAlign: 'center', color: 'text.secondary', fontSize: '0.8rem' }}>
                            No ImageUpdateAutomation CRs active yet. Apply <code>deploy/flux/imageupdateautomation.yaml</code> to automate Git commits.
                          </TableCell>
                        </TableRow>
                      ) : (
                        filteredFlux.imageUpdateAutomations.map((ia) => (
                          <TableRow key={ia.id} hover sx={{ cursor: 'pointer' }} onClick={() => setInspectedTarget({ kind: 'ImageUpdateAutomation', item: ia })}>
                            <TableCell sx={{ fontWeight: 700, color: 'primary.main', fontFamily: MONO_FONT_FAMILY }}>{ia.name}</TableCell>
                            <TableCell><Chip label={ia.namespace} size="small" sx={{ fontSize: '0.7rem' }} /></TableCell>
                            <TableCell sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.75rem' }}>{ia.gitRepoRef}</TableCell>
                            <TableCell sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.74rem' }}>{ia.updatePath}</TableCell>
                            <TableCell><Chip label={ia.checkoutBranch} size="small" variant="outlined" sx={{ fontSize: '0.7rem' }} /></TableCell>
                            <TableCell sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.72rem', color: 'text.secondary' }}>{ia.lastPushedCommit}</TableCell>
                            <TableCell>
                              <Chip
                                label={ia.suspended ? 'Suspended' : ia.ready === false ? 'Failed' : 'Active'}
                                size="small"
                                color={ia.suspended ? 'warning' : ia.ready === false ? 'error' : 'success'}
                                sx={{ fontSize: '0.7rem', fontWeight: 700 }}
                              />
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
          {/* TAB 5: SYNC AUDIT HISTORY */}
          {/* ======================================================== */}
          {activeTab === 'history' && (
            <Paper variant="outlined" sx={{ borderRadius: 2, overflowX: 'auto' }}>
              <Table size="small">
                <TableHead sx={{ bgcolor: 'action.hover' }}>
                  <TableRow>
                    <TableCell>Application</TableCell>
                    <TableCell>Revision</TableCell>
                    <TableCell>Controller</TableCell>
                    <TableCell>Reconciliation Message</TableCell>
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
                        No FluxCD sync audit entries match your current filters.
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredFlux.apps.flatMap((app) =>
                      (app.syncHistory || []).map((h) => (
                        <TableRow key={h.id} hover>
                          <TableCell sx={{ fontWeight: 700, color: 'primary.main', fontFamily: MONO_FONT_FAMILY }}>{app.name}</TableCell>
                          <TableCell sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.74rem', fontWeight: 700 }}>{h.commitSha}</TableCell>
                          <TableCell sx={{ fontSize: '0.75rem' }}>{h.author}</TableCell>
                          <TableCell sx={{ maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            <Tooltip title={h.commitMessage}><span>{h.commitMessage}</span></Tooltip>
                          </TableCell>
                          <TableCell sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.74rem' }}>{h.duration}</TableCell>
                          <TableCell><Chip label={h.status} size="small" color={h.status === 'SUCCESS' ? 'success' : 'error'} sx={{ fontSize: '0.7rem', fontWeight: 700 }} /></TableCell>
                          <TableCell sx={{ fontSize: '0.72rem', color: 'text.secondary', fontFamily: MONO_FONT_FAMILY, whiteSpace: 'nowrap' }}>
                            {new Date(h.syncedAt).toLocaleString()}
                          </TableCell>
                          <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                            <Box sx={{ display: 'inline-flex', gap: 0.75 }}>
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
          )}
        </Box>

        {/* NON-BLOCKING RIGHT-DOCKED FLUX INSPECTOR */}
        <FluxInspectorDrawer
          clusterId={clusterId}
          target={inspectedTarget}
          pods={pods}
          events={events}
          syncingId={syncingId}
          onClose={() => setInspectedTarget(null)}
          onReconcile={handleReconcileFlux}
          onToggleSuspend={handleToggleSuspend}
          onOpenLogs={onOpenLogs}
          onOpenExec={onOpenExec}
          onViewYaml={onViewYaml}
        />
      </Box>

      {/* POPOVER: FLUX CONTROLLERS + 1-CLICK LOGS */}
      <Popover
        open={Boolean(controllersAnchorEl)}
        anchorEl={controllersAnchorEl}
        onClose={() => setControllersAnchorEl(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
        transformOrigin={{ vertical: 'top', horizontal: 'left' }}
        slotProps={{
          paper: {
            sx: {
              mt: 0.75,
              width: 440,
              maxWidth: '92vw',
              p: 2,
              borderRadius: 2,
              border: '1px solid',
              borderColor: 'divider',
              bgcolor: isDark ? '#0f1422' : '#ffffff',
            },
          },
        }}
      >
        <Typography variant="subtitle2" sx={{ fontWeight: 800, mb: 1.25 }}>
          In-Cluster FluxCD Controllers ({readyControllersCount}/{controllers.length} Ready)
        </Typography>
        {controllers.length === 0 ? (
          <Alert severity="info" sx={{ borderRadius: 1.5 }}>
            No FluxCD controller pods detected in accessible namespaces.
          </Alert>
        ) : (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            {controllers.map((c) => (
              <Paper key={`${c.namespace}-${c.name}`} variant="outlined" sx={{ p: 1.15, borderRadius: 1.5, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
                <Box sx={{ minWidth: 0 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                    <Typography variant="body2" sx={{ fontFamily: MONO_FONT_FAMILY, fontWeight: 700, fontSize: '0.76rem', color: 'primary.main' }}>
                      {c.name}
                    </Typography>
                    <Chip size="small" label={c.ready ? 'Ready' : c.status} color={c.ready ? 'success' : 'warning'} sx={{ height: 18, fontSize: '0.7rem', fontWeight: 700 }} />
                  </Box>
                  <Typography variant="caption" color="text.secondary" sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.7rem' }}>
                    {c.version} · {c.namespace} · {c.objects}
                  </Typography>
                </Box>
                {c.podName && onOpenLogs && (
                  <Button
                    size="small"
                    variant="outlined"
                    startIcon={<ReceiptLongIcon sx={{ fontSize: 13 }} />}
                    onClick={() => {
                      setControllersAnchorEl(null);
                      onOpenLogs({ name: c.podName, namespace: c.namespace }, 'pods');
                    }}
                    sx={{ textTransform: 'none', fontWeight: 700, fontSize: '0.7rem', flexShrink: 0 }}
                  >
                    Logs
                  </Button>
                )}
              </Paper>
            ))}
          </Box>
        )}
      </Popover>

      {/* MODAL: ADD SOURCE OF TRUTH (SOT) */}
      <Dialog
        open={createDialogOpen}
        onClose={() => setCreateDialogOpen(false)}
        maxWidth="sm"
        fullWidth
        slotProps={{
          paper: {
            sx: { borderRadius: 2.5, bgcolor: isDark ? '#0f1422' : '#ffffff' },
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
          <Button onClick={() => setCreateDialogOpen(false)} disabled={createSourceSubmitting}>
            Cancel
          </Button>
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

      {/* MODAL: RE-RECONCILE */}
      <Dialog
        open={Boolean(rollbackModalApp)}
        onClose={() => setRollbackModalApp(null)}
        maxWidth="xs"
        fullWidth
        slotProps={{
          paper: { sx: { borderRadius: 2.5, bgcolor: isDark ? '#0f1422' : '#ffffff' } },
        }}
      >
        <DialogTitle sx={{ fontWeight: 800, color: 'warning.main', display: 'flex', alignItems: 'center', gap: 1 }}>
          <HistoryRoundedIcon /> Re-Reconcile Application
        </DialogTitle>
        <DialogContent>
          <Typography variant="body2" sx={{ mb: 2 }}>
            Trigger Flux reconciliation for <b>{rollbackModalApp?.name}</b>:
          </Typography>
          <FormControl size="small" fullWidth>
            <InputLabel>Target Revision</InputLabel>
            <Select
              value={selectedRollbackSha}
              label="Target Revision"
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
            {rollbackLoading ? <CircularProgress size={20} color="inherit" /> : 'Confirm'}
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar
        open={Boolean(toastMessage)}
        autoHideDuration={4000}
        onClose={() => setToastMessage(null)}
        message={toastMessage}
      />

      <DeployGitOpsAppDialog
        open={deployDialogOpen}
        onClose={() => setDeployDialogOpen(false)}
        clusterId={clusterId}
        onDeployed={(updatedState) => {
          queryClient.setQueryData(['fluxClusterState', clusterId], updatedState);
          queryClient.invalidateQueries({ queryKey: ['fluxClusterState', clusterId] });
          queryClient.invalidateQueries({ queryKey: ['gitopsApps', clusterId] });
          queryClient.invalidateQueries({ queryKey: ['auditLogs', clusterId] });
          const appLabel = updatedState.deployResult?.appName || 'application';
          const count = updatedState.deployResult?.createdResources?.length || 0;
          setToastMessage(
            `Bootstrapped GitOps app "${appLabel}" (${count} Flux resources created & reconciling)`
          );
        }}
      />
    </Box>
  );
}
