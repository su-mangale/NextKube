'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  IconButton,
  Paper,
  Tab,
  Tabs,
  Tooltip,
  Typography,
  alpha,
  useTheme,
} from '@mui/material';
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import CheckIcon from '@mui/icons-material/Check';
import ErrorOutlineRoundedIcon from '@mui/icons-material/ErrorOutlineRounded';
import PauseCircleOutlineRoundedIcon from '@mui/icons-material/PauseCircleOutlineRounded';
import PlayCircleOutlineRoundedIcon from '@mui/icons-material/PlayCircleOutlineRounded';
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong';
import SyncRoundedIcon from '@mui/icons-material/SyncRounded';
import TerminalIcon from '@mui/icons-material/Terminal';
import CodeIcon from '@mui/icons-material/Code';
import { fetchFluxResourceYaml } from '../api/dashboard.api';
import { copyTextToClipboard } from '../utils/clipboard';
import { MONO_FONT_FAMILY } from '../theme/theme';
import type {
  FluxCondition,
  FluxHelmReleaseHistoryEntry,
  FluxInventoryEntry,
  K8sEvent,
  K8sPod,
} from '../types/dashboard.types';

export type FluxResourceKind =
  | 'GitRepository'
  | 'OCIRepository'
  | 'Bucket'
  | 'HelmRepository'
  | 'Kustomization'
  | 'HelmRelease'
  | 'ImageRepository'
  | 'ImagePolicy'
  | 'ImageUpdateAutomation';

export interface FluxInspectTarget {
  kind: FluxResourceKind;
  item: any;
}

export interface FluxInspectorDrawerProps {
  clusterId: string;
  target: FluxInspectTarget | null;
  pods?: K8sPod[];
  events?: K8sEvent[];
  syncingId?: string | null;
  onClose: () => void;
  onReconcile: (kind: string, id: string, name: string, withSource?: boolean) => void;
  onToggleSuspend?: (kind: string, id: string, name: string) => void;
  onOpenLogs?: (resource: any, kind: 'pods' | 'deployments') => void;
  onOpenExec?: (resource: any) => void;
  onViewYaml?: (resource: any) => void;
}

type InspectorTab = 'overview' | 'inventory' | 'events' | 'yaml';

function cliKindAlias(kind: FluxResourceKind): string {
  switch (kind) {
    case 'GitRepository':
      return 'source git';
    case 'OCIRepository':
      return 'source oci';
    case 'Bucket':
      return 'source bucket';
    case 'HelmRepository':
      return 'source helm';
    case 'Kustomization':
      return 'ks';
    case 'HelmRelease':
      return 'hr';
    case 'ImageRepository':
      return 'image repository';
    case 'ImagePolicy':
      return 'image policy';
    case 'ImageUpdateAutomation':
      return 'image update';
  }
}

export function FluxInspectorDrawer({
  clusterId,
  target,
  pods = [],
  events = [],
  syncingId,
  onClose,
  onReconcile,
  onToggleSuspend,
  onOpenLogs,
  onOpenExec,
  onViewYaml,
}: FluxInspectorDrawerProps) {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';

  const [tab, setTab] = useState<InspectorTab>('overview');
  const [yamlText, setYamlText] = useState<string>('');
  const [yamlLoading, setYamlLoading] = useState<boolean>(false);
  const [yamlError, setYamlError] = useState<string | null>(null);
  const [cliCopied, setCliCopied] = useState<boolean>(false);
  const [yamlCopied, setYamlCopied] = useState<boolean>(false);

  const item = target?.item;
  const kind = target?.kind;
  const targetKey = target ? `${target.kind}:${target.item?.id || target.item?.name}` : '';

  useEffect(() => {
    setYamlText('');
    setYamlError(null);
    if (tab === 'inventory' && kind !== 'Kustomization' && kind !== 'HelmRelease') {
      setTab('overview');
    }
  }, [targetKey, kind, tab]);

  useEffect(() => {
    if (!target || tab !== 'yaml' || yamlText || yamlLoading) return;
    let active = true;
    setYamlLoading(true);
    setYamlError(null);
    fetchFluxResourceYaml(clusterId, target.kind, target.item.id)
      .then((content) => {
        if (active) setYamlText(content || '# Empty manifest');
      })
      .catch((err: any) => {
        if (active) setYamlError(err?.message || 'Unable to load Flux resource YAML');
      })
      .finally(() => {
        if (active) setYamlLoading(false);
      });
    return () => {
      active = false;
    };
  }, [tab, target, clusterId, yamlText, yamlLoading]);

  const matchingEvents = useMemo(() => {
    if (!item?.name) return [];
    const nameLower = String(item.name).toLowerCase();
    return (events || [])
      .filter((e) => {
        const obj = String(e.object || '').toLowerCase();
        const msg = String(e.message || '').toLowerCase();
        return obj.includes(nameLower) || msg.includes(nameLower);
      })
      .slice(0, 30);
  }, [events, item]);

  const inventoryList: FluxInventoryEntry[] = useMemo(() => {
    if (kind !== 'Kustomization' || !Array.isArray(item?.inventory)) return [];
    return item.inventory;
  }, [kind, item]);

  const helmHistory: FluxHelmReleaseHistoryEntry[] = useMemo(() => {
    if (kind !== 'HelmRelease' || !Array.isArray(item?.history)) return [];
    return item.history;
  }, [kind, item]);

  const conditions: FluxCondition[] = useMemo(() => {
    return Array.isArray(item?.conditions) ? item.conditions : [];
  }, [item]);

  if (!target || !item || !kind) return null;

  const isSuspended = Boolean(item.suspended);
  const isReconciling = Boolean(item.reconciling);
  const isReady = item.ready !== false && (item.ready === true || item.scanStatus === 'OK');
  const statusLabel = isSuspended
    ? 'Suspended'
    : isReconciling
      ? 'Reconciling'
      : isReady
        ? 'Synced'
        : 'Failed';
  const statusColor: 'warning' | 'info' | 'success' | 'error' = isSuspended
    ? 'warning'
    : isReconciling
      ? 'info'
      : isReady
        ? 'success'
        : 'error';

  const hasWithSource = kind === 'Kustomization' || kind === 'HelmRelease';
  const canSuspend = kind !== 'ImagePolicy';
  const isBusy = syncingId === item.id;
  const hasRevisionDrift =
    kind === 'Kustomization' &&
    item.lastAttemptedRevision &&
    item.lastAppliedRevision &&
    item.lastAttemptedRevision !== 'pending' &&
    item.lastAttemptedRevision !== item.lastAppliedRevision;

  const fluxCliCommand = `flux reconcile ${cliKindAlias(kind)} ${item.name} -n ${item.namespace}${hasWithSource ? ' --with-source' : ''}`;

  const metadataRows: Array<{ label: string; value: string }> = [
    { label: 'Namespace', value: item.namespace || '—' },
    ...(item.targetNamespace ? [{ label: 'Target Namespace', value: item.targetNamespace }] : []),
    ...(item.sourceKind ? [{ label: 'Source Ref', value: `${item.sourceKind}/${item.sourceName}` }] : []),
    ...(item.chartSourceKind ? [{ label: 'Chart Source', value: `${item.chartSourceKind}/${item.chartSourceName}` }] : []),
    ...(item.path ? [{ label: 'Path', value: item.path }] : []),
    ...(item.url ? [{ label: 'URL', value: item.url }] : []),
    ...(item.image ? [{ label: 'Image', value: item.image }] : []),
    ...(item.imageRepoRef ? [{ label: 'ImageRepository', value: item.imageRepoRef }] : []),
    ...(item.gitRepoRef ? [{ label: 'GitRepository', value: item.gitRepoRef }] : []),
    ...(item.branch ? [{ label: 'Branch', value: item.branch }] : []),
    ...(item.checkoutBranch ? [{ label: 'Checkout Branch', value: item.checkoutBranch }] : []),
    ...(item.interval ? [{ label: 'Interval', value: item.interval }] : []),
    ...(item.selectedTag ? [{ label: 'Selected Tag', value: item.selectedTag }] : []),
    ...(item.lastAppliedRevision ? [{ label: 'Last Applied', value: item.lastAppliedRevision }] : []),
    ...(item.lastAttemptedRevision ? [{ label: 'Last Attempted', value: item.lastAttemptedRevision }] : []),
    ...(item.lastPushedCommit ? [{ label: 'Last Pushed Commit', value: item.lastPushedCommit }] : []),
  ];

  const findPodsForEntry = (entry: FluxInventoryEntry): K8sPod[] => {
    if (entry.kind === 'Pod') {
      return pods.filter(
        (p) => p.name === entry.name && (!entry.namespace || p.namespace === entry.namespace)
      );
    }
    if (['Deployment', 'StatefulSet', 'DaemonSet'].includes(entry.kind)) {
      return pods.filter(
        (p) =>
          (!entry.namespace || p.namespace === entry.namespace) &&
          (p.name === entry.name || p.name.startsWith(`${entry.name}-`))
      );
    }
    return [];
  };

  return (
    <Box
      component="aside"
      aria-label={`Flux inspector for ${item.name}`}
      sx={{
        width: { xs: '100%', md: 420 },
        flexShrink: 0,
        height: '100%',
        borderLeft: '1px solid',
        borderColor: 'divider',
        bgcolor: isDark ? '#0d111a' : '#ffffff',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
      }}
    >
      {/* Header */}
      <Box
        sx={{
          px: 2,
          py: 1.5,
          borderBottom: '1px solid',
          borderColor: 'divider',
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: 1,
        }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, mb: 0.5, flexWrap: 'wrap' }}>
            <Chip
              size="small"
              label={kind}
              sx={{
                height: 20,
                fontSize: '0.7rem',
                fontFamily: MONO_FONT_FAMILY,
                fontWeight: 700,
                bgcolor: isDark ? 'rgba(56,189,248,0.14)' : 'rgba(2,132,199,0.1)',
                color: isDark ? '#38bdf8' : '#0284c7',
              }}
            />
            <Chip
              size="small"
              label={statusLabel}
              color={statusColor}
              sx={{ height: 20, fontSize: '0.7rem', fontWeight: 700 }}
            />
          </Box>
          <Typography
            variant="subtitle1"
            sx={{
              fontFamily: MONO_FONT_FAMILY,
              fontWeight: 700,
              fontSize: '0.92rem',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {item.name}
          </Typography>
          <Typography variant="caption" color="text.secondary" sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.72rem' }}>
            ns: {item.namespace}
          </Typography>
        </Box>

        <IconButton size="small" aria-label="Close Flux inspector" onClick={onClose}>
          <CloseRoundedIcon fontSize="small" />
        </IconButton>
      </Box>

      {/* Action Controls Bar */}
      <Box
        sx={{
          px: 2,
          py: 1,
          borderBottom: '1px solid',
          borderColor: 'divider',
          display: 'flex',
          alignItems: 'center',
          gap: 0.75,
          flexWrap: 'wrap',
          bgcolor: isDark ? 'rgba(255,255,255,0.015)' : '#f8fafc',
        }}
      >
        <Button
          size="small"
          variant="contained"
          disabled={isBusy}
          startIcon={<SyncRoundedIcon sx={{ fontSize: 15 }} />}
          onClick={() => onReconcile(kind, item.id, item.name, false)}
          sx={{ textTransform: 'none', fontWeight: 700, fontSize: '0.72rem', borderRadius: 1.25 }}
        >
          Reconcile
        </Button>

        {hasWithSource && (
          <Button
            size="small"
            variant="outlined"
            disabled={isBusy}
            onClick={() => onReconcile(kind, item.id, item.name, true)}
            sx={{ textTransform: 'none', fontWeight: 700, fontSize: '0.72rem', borderRadius: 1.25 }}
          >
            + With Source
          </Button>
        )}

        {canSuspend && onToggleSuspend && (
          <Button
            size="small"
            variant="outlined"
            color={isSuspended ? 'warning' : 'inherit'}
            disabled={isBusy}
            startIcon={
              isSuspended ? (
                <PlayCircleOutlineRoundedIcon sx={{ fontSize: 15 }} />
              ) : (
                <PauseCircleOutlineRoundedIcon sx={{ fontSize: 15 }} />
              )
            }
            onClick={() => onToggleSuspend(kind, item.id, item.name)}
            sx={{ textTransform: 'none', fontWeight: 700, fontSize: '0.72rem', borderRadius: 1.25 }}
          >
            {isSuspended ? 'Resume' : 'Suspend'}
          </Button>
        )}

        <Tooltip title={cliCopied ? 'Copied flux CLI command' : fluxCliCommand}>
          <Button
            size="small"
            variant="text"
            startIcon={cliCopied ? <CheckIcon sx={{ fontSize: 14 }} /> : <ContentCopyIcon sx={{ fontSize: 14 }} />}
            onClick={async () => {
              const ok = await copyTextToClipboard(fluxCliCommand);
              if (ok) {
                setCliCopied(true);
                setTimeout(() => setCliCopied(false), 1800);
              }
            }}
            sx={{ ml: 'auto', textTransform: 'none', fontWeight: 600, fontSize: '0.7rem', color: 'text.secondary' }}
          >
            {cliCopied ? 'Copied CLI' : 'CLI'}
          </Button>
        </Tooltip>
      </Box>

      {/* Sub-Tabs */}
      <Tabs
        value={tab}
        onChange={(_, v) => setTab(v as InspectorTab)}
        variant="scrollable"
        scrollButtons="auto"
        sx={{
          minHeight: 38,
          px: 1,
          borderBottom: '1px solid',
          borderColor: 'divider',
          flexShrink: 0,
          '& .MuiTab-root': {
            minHeight: 38,
            py: 0.5,
            px: 1.25,
            textTransform: 'none',
            fontSize: '0.74rem',
            fontWeight: 700,
          },
        }}
      >
        <Tab value="overview" label="Overview" />
        {(kind === 'Kustomization' || kind === 'HelmRelease') && (
          <Tab
            value="inventory"
            label={
              kind === 'Kustomization'
                ? `Inventory (${inventoryList.length || item.inventoryCount || 0})`
                : `History (${helmHistory.length})`
            }
          />
        )}
        <Tab value="events" label={`Events (${matchingEvents.length})`} />
        <Tab value="yaml" label="YAML" />
      </Tabs>

      {/* Tab Body */}
      <Box sx={{ flex: 1, minHeight: 0, overflowY: 'auto', p: 2 }}>
        {tab === 'overview' && (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.75 }}>
            {hasRevisionDrift && (
              <Alert severity="warning" sx={{ borderRadius: 1.5, py: 0.75 }}>
                Attempted revision <b>{item.lastAttemptedRevision}</b> has not converged onto applied revision{' '}
                <b>{item.lastAppliedRevision}</b>.
              </Alert>
            )}

            {item.statusMessage && (
              <Paper
                variant="outlined"
                sx={{
                  p: 1.5,
                  borderRadius: 1.5,
                  bgcolor: !isReady && !isSuspended
                    ? alpha('#ef4444', isDark ? 0.1 : 0.06)
                    : isDark
                      ? 'rgba(255,255,255,0.02)'
                      : '#f8fafc',
                  borderColor: !isReady && !isSuspended ? alpha('#ef4444', 0.4) : 'divider',
                }}
              >
                <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, display: 'block', mb: 0.4 }}>
                  Controller Status Message
                </Typography>
                <Typography
                  variant="body2"
                  sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.74rem', wordBreak: 'break-word' }}
                >
                  {item.statusMessage}
                </Typography>
              </Paper>
            )}

            {/* Metadata Grid */}
            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1 }}>
              {metadataRows.map((row) => (
                <Paper
                  key={row.label}
                  variant="outlined"
                  sx={{ p: 1.1, borderRadius: 1.5, bgcolor: isDark ? 'rgba(255,255,255,0.015)' : '#ffffff', minWidth: 0 }}
                >
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', fontSize: '0.7rem' }}>
                    {row.label}
                  </Typography>
                  <Typography
                    variant="body2"
                    sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.74rem', fontWeight: 600, wordBreak: 'break-all' }}
                  >
                    {row.value}
                  </Typography>
                </Paper>
              ))}
            </Box>

            {/* Dependencies */}
            {Array.isArray(item.dependsOn) && item.dependsOn.length > 0 && (
              <Box>
                <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, display: 'block', mb: 0.75 }}>
                  Depends On
                </Typography>
                <Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap' }}>
                  {item.dependsOn.map((dep: string) => (
                    <Chip
                      key={dep}
                      size="small"
                      variant="outlined"
                      label={dep}
                      sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.7rem' }}
                    />
                  ))}
                </Box>
              </Box>
            )}

            {/* Conditions Timeline */}
            <Box>
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, display: 'block', mb: 0.75 }}>
                Conditions ({conditions.length})
              </Typography>
              {conditions.length === 0 ? (
                <Typography variant="body2" color="text.secondary" sx={{ fontSize: '0.78rem' }}>
                  No Kubernetes conditions recorded on this resource yet.
                </Typography>
              ) : (
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                  {conditions.map((cond) => {
                    const isTrue = cond.status === 'True';
                    const isErrorCond = !isTrue && cond.type === 'Ready';
                    return (
                      <Paper key={`${cond.type}-${cond.lastTransitionTime}`} variant="outlined" sx={{ p: 1.25, borderRadius: 1.5 }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, mb: 0.4 }}>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.6 }}>
                            {isTrue ? (
                              <CheckCircleRoundedIcon sx={{ fontSize: 15, color: 'success.main' }} />
                            ) : (
                              <ErrorOutlineRoundedIcon sx={{ fontSize: 15, color: isErrorCond ? 'error.main' : 'warning.main' }} />
                            )}
                            <Typography variant="caption" sx={{ fontWeight: 700, fontFamily: MONO_FONT_FAMILY, fontSize: '0.74rem' }}>
                              {cond.type} = {cond.status}
                            </Typography>
                          </Box>
                          {cond.reason && (
                            <Chip size="small" label={cond.reason} sx={{ height: 18, fontSize: '0.7rem', fontFamily: MONO_FONT_FAMILY }} />
                          )}
                        </Box>
                        {cond.message && (
                          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', fontSize: '0.72rem', wordBreak: 'break-word' }}>
                            {cond.message}
                          </Typography>
                        )}
                        {cond.lastTransitionTime && (
                          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', fontSize: '0.7rem', fontFamily: MONO_FONT_FAMILY, mt: 0.4 }}>
                            {new Date(cond.lastTransitionTime).toLocaleString()}
                          </Typography>
                        )}
                      </Paper>
                    );
                  })}
                </Box>
              )}
            </Box>
          </Box>
        )}

        {tab === 'inventory' && kind === 'Kustomization' && (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            {inventoryList.length === 0 ? (
              <Alert severity="info" sx={{ borderRadius: 1.5 }}>
                No inventory entries recorded yet for this Kustomization.
              </Alert>
            ) : (
              inventoryList.map((entry) => {
                const matchedPods = findPodsForEntry(entry);
                const ns = entry.namespace || item.targetNamespace || item.namespace;
                const pluralResource =
                  entry.kind === 'Deployment'
                    ? 'deployments'
                    : entry.kind === 'StatefulSet'
                      ? 'statefulsets'
                      : entry.kind === 'DaemonSet'
                        ? 'daemonsets'
                        : entry.kind === 'Service'
                          ? 'services'
                          : entry.kind === 'ServiceAccount'
                            ? 'serviceaccounts'
                            : entry.kind === 'RoleBinding'
                              ? 'rolebindings'
                              : `${entry.kind.toLowerCase()}s`;

                return (
                  <Paper key={entry.id} variant="outlined" sx={{ p: 1.25, borderRadius: 1.5 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
                      <Box sx={{ minWidth: 0 }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexWrap: 'wrap' }}>
                          <Chip
                            size="small"
                            label={entry.kind}
                            sx={{ height: 20, fontSize: '0.7rem', fontFamily: MONO_FONT_FAMILY, fontWeight: 700 }}
                          />
                          <Typography
                            variant="body2"
                            sx={{ fontFamily: MONO_FONT_FAMILY, fontWeight: 700, fontSize: '0.78rem', wordBreak: 'break-all' }}
                          >
                            {entry.name}
                          </Typography>
                        </Box>
                        <Typography variant="caption" color="text.secondary" sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.7rem' }}>
                          {entry.namespace ? `ns: ${entry.namespace}` : 'cluster-scoped'}
                          {entry.group ? ` · ${entry.group}` : ''}
                        </Typography>
                      </Box>

                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.4, flexShrink: 0 }}>
                        {onViewYaml && (
                          <Tooltip title={`Inspect ${entry.kind} YAML`}>
                            <IconButton
                              size="small"
                              aria-label={`View YAML for ${entry.kind} ${entry.name}`}
                              onClick={() => onViewYaml({ name: entry.name, namespace: ns, kind: pluralResource })}
                            >
                              <CodeIcon sx={{ fontSize: 15 }} />
                            </IconButton>
                          </Tooltip>
                        )}
                        {entry.kind === 'Deployment' && onOpenLogs && (
                          <Tooltip title="View Deployment Logs">
                            <IconButton
                              size="small"
                              aria-label={`View logs for ${entry.name}`}
                              onClick={() => onOpenLogs({ name: entry.name, namespace: ns }, 'deployments')}
                            >
                              <ReceiptLongIcon sx={{ fontSize: 15 }} />
                            </IconButton>
                          </Tooltip>
                        )}
                      </Box>
                    </Box>

                    {matchedPods.length > 0 && (
                      <Box sx={{ mt: 1, pt: 0.75, borderTop: '1px dashed', borderColor: 'divider', display: 'flex', flexDirection: 'column', gap: 0.5 }}>
                        {matchedPods.slice(0, 4).map((p) => {
                          const podHealthy = p.status === 'Running' || p.status === 'Completed' || p.status === 'Succeeded';
                          return (
                            <Box key={`${p.namespace}/${p.name}`} sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 0.75 }}>
                              <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.6, minWidth: 0 }}>
                                <Box
                                  sx={{
                                    width: 7,
                                    height: 7,
                                    borderRadius: '50%',
                                    flexShrink: 0,
                                    bgcolor: podHealthy ? '#10b981' : p.status === 'Pending' ? '#f59e0b' : '#ef4444',
                                  }}
                                />
                                <Typography
                                  variant="caption"
                                  sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.72rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                                >
                                  {p.name}
                                </Typography>
                              </Box>
                              <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.4, flexShrink: 0 }}>
                                <Chip size="small" label={p.status} sx={{ height: 18, fontSize: '0.7rem' }} />
                                {onOpenLogs && (
                                  <IconButton
                                    size="small"
                                    aria-label={`View pod logs for ${p.name}`}
                                    onClick={() => onOpenLogs(p, 'pods')}
                                  >
                                    <ReceiptLongIcon sx={{ fontSize: 14 }} />
                                  </IconButton>
                                )}
                                {onOpenExec && (
                                  <IconButton
                                    size="small"
                                    aria-label={`Open shell in ${p.name}`}
                                    onClick={() => onOpenExec(p)}
                                  >
                                    <TerminalIcon sx={{ fontSize: 14 }} />
                                  </IconButton>
                                )}
                              </Box>
                            </Box>
                          );
                        })}
                      </Box>
                    )}
                  </Paper>
                );
              })
            )}
          </Box>
        )}

        {tab === 'inventory' && kind === 'HelmRelease' && (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <Box>
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, display: 'block', mb: 0.75 }}>
                Helm Release Revisions ({helmHistory.length})
              </Typography>
              {helmHistory.length === 0 ? (
                <Alert severity="info" sx={{ borderRadius: 1.5 }}>
                  No Helm revision history recorded on this HelmRelease yet.
                </Alert>
              ) : (
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.85 }}>
                  {helmHistory.map((h) => (
                    <Paper key={`${h.version}-${h.chartVersion}`} variant="outlined" sx={{ p: 1.15, borderRadius: 1.5 }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
                        <Typography variant="body2" sx={{ fontFamily: MONO_FONT_FAMILY, fontWeight: 700, fontSize: '0.78rem' }}>
                          Rev v{h.version} · {h.chartVersion}
                        </Typography>
                        <Chip
                          size="small"
                          label={h.status}
                          color={h.status === 'deployed' ? 'success' : h.status === 'superseded' ? 'default' : 'warning'}
                          sx={{ height: 20, fontSize: '0.7rem', fontWeight: 700 }}
                        />
                      </Box>
                      <Typography variant="caption" color="text.secondary" sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.7rem' }}>
                        {h.appVersion ? `App ${h.appVersion} · ` : ''}
                        {h.lastDeployed ? new Date(h.lastDeployed).toLocaleString() : '—'}
                      </Typography>
                    </Paper>
                  ))}
                </Box>
              )}
            </Box>

            <Box>
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, display: 'block', mb: 0.75 }}>
                Live Helm Values
              </Typography>
              {item.valuesYaml ? (
                <Paper
                  variant="outlined"
                  sx={{
                    p: 1.25,
                    borderRadius: 1.5,
                    bgcolor: isDark ? '#080b12' : '#f8fafc',
                    overflowX: 'auto',
                  }}
                >
                  <Box component="pre" sx={{ m: 0, fontFamily: MONO_FONT_FAMILY, fontSize: '0.74rem', lineHeight: 1.5 }}>
                    {item.valuesYaml}
                  </Box>
                </Paper>
              ) : (
                <Typography variant="body2" color="text.secondary" sx={{ fontSize: '0.78rem' }}>
                  Using default chart values (no inline <code>spec.values</code> overrides).
                </Typography>
              )}
            </Box>
          </Box>
        )}

        {tab === 'events' && (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            {matchingEvents.length === 0 ? (
              <Alert severity="info" sx={{ borderRadius: 1.5 }}>
                No recent Kubernetes events match <b>{item.name}</b>.
              </Alert>
            ) : (
              matchingEvents.map((ev, idx) => (
                <Paper key={`${ev.reason}-${idx}`} variant="outlined" sx={{ p: 1.25, borderRadius: 1.5 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, mb: 0.4 }}>
                    <Chip
                      size="small"
                      label={ev.reason || ev.type}
                      color={ev.type === 'Warning' ? 'warning' : 'success'}
                      sx={{ height: 20, fontSize: '0.7rem', fontWeight: 700 }}
                    />
                    <Typography variant="caption" color="text.secondary" sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.7rem' }}>
                      {ev.lastSeen || 'recent'}
                    </Typography>
                  </Box>
                  <Typography variant="body2" sx={{ fontSize: '0.76rem', wordBreak: 'break-word' }}>
                    {ev.message}
                  </Typography>
                </Paper>
              ))
            )}
          </Box>
        )}

        {tab === 'yaml' && (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <Typography variant="caption" color="text.secondary" sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.72rem' }}>
                {kind}/{item.namespace}/{item.name}
              </Typography>
              {yamlText && (
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={yamlCopied ? <CheckIcon sx={{ fontSize: 14 }} /> : <ContentCopyIcon sx={{ fontSize: 14 }} />}
                  onClick={async () => {
                    const ok = await copyTextToClipboard(yamlText);
                    if (ok) {
                      setYamlCopied(true);
                      setTimeout(() => setYamlCopied(false), 1800);
                    }
                  }}
                  sx={{ textTransform: 'none', fontSize: '0.7rem', fontWeight: 700 }}
                >
                  {yamlCopied ? 'Copied' : 'Copy YAML'}
                </Button>
              )}
            </Box>

            {yamlLoading ? (
              <Box sx={{ py: 4, display: 'flex', justifyContent: 'center' }}>
                <CircularProgress size={24} />
              </Box>
            ) : yamlError ? (
              <Alert severity="error" sx={{ borderRadius: 1.5 }}>
                {yamlError}
              </Alert>
            ) : (
              <Paper
                variant="outlined"
                sx={{
                  p: 1.5,
                  borderRadius: 1.5,
                  bgcolor: isDark ? '#080b12' : '#f8fafc',
                  overflowX: 'auto',
                }}
              >
                <Box component="pre" sx={{ m: 0, fontFamily: MONO_FONT_FAMILY, fontSize: '0.72rem', lineHeight: 1.55 }}>
                  {yamlText}
                </Box>
              </Paper>
            )}
          </Box>
        )}
      </Box>
    </Box>
  );
}
