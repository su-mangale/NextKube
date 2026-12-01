'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Dialog,
  Box,
  Typography,
  TextField,
  InputAdornment,
  Paper,
  Button,
  useTheme,
  alpha,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import HubIcon from '@mui/icons-material/Hub';
import DnsIcon from '@mui/icons-material/Dns';
import WidgetsIcon from '@mui/icons-material/Widgets';
import MemoryIcon from '@mui/icons-material/Memory';
import TerminalIcon from '@mui/icons-material/Terminal';
import SettingsIcon from '@mui/icons-material/Settings';
import SpeedIcon from '@mui/icons-material/Speed';
import AddCircleOutlineIcon from '@mui/icons-material/AddCircleOutlineRounded';
import DarkModeIcon from '@mui/icons-material/DarkMode';
import LightModeIcon from '@mui/icons-material/LightMode';
import RefreshIcon from '@mui/icons-material/Refresh';
import FolderIcon from '@mui/icons-material/Folder';
import StorageIcon from '@mui/icons-material/Storage';
import AltRouteIcon from '@mui/icons-material/AltRouteRounded';
import CompareArrowsIcon from '@mui/icons-material/CompareArrowsRounded';
import ShieldIcon from '@mui/icons-material/ShieldRounded';
import DynamicFeedIcon from '@mui/icons-material/DynamicFeedRounded';
import LayersIcon from '@mui/icons-material/LayersRounded';
import PrecisionManufacturingIcon from '@mui/icons-material/PrecisionManufacturingRounded';
import WorkOutlineIcon from '@mui/icons-material/WorkOutlineRounded';
import UpdateIcon from '@mui/icons-material/UpdateRounded';
import RouterIcon from '@mui/icons-material/RouterRounded';
import LanguageIcon from '@mui/icons-material/LanguageRounded';
import DeviceHubIcon from '@mui/icons-material/DeviceHubRounded';
import PolicyIcon from '@mui/icons-material/PolicyRounded';
import DescriptionIcon from '@mui/icons-material/DescriptionRounded';
import KeyIcon from '@mui/icons-material/KeyRounded';
import WarehouseIcon from '@mui/icons-material/WarehouseRounded';
import PeopleIcon from '@mui/icons-material/PeopleRounded';
import LockPersonIcon from '@mui/icons-material/LockPersonRounded';
import ExtensionIcon from '@mui/icons-material/ExtensionRounded';
import NotificationsIcon from '@mui/icons-material/NotificationsRounded';
import HistoryIcon from '@mui/icons-material/HistoryRounded';
import StorefrontIcon from '@mui/icons-material/StorefrontRounded';
import GitHubIcon from '@mui/icons-material/GitHub';
import CloudQueueRoundedIcon from '@mui/icons-material/CloudQueueRounded';
import FolderZipRoundedIcon from '@mui/icons-material/FolderZipRounded';
import StoreRoundedIcon from '@mui/icons-material/StoreRounded';
import AutoAwesomeMotionRoundedIcon from '@mui/icons-material/AutoAwesomeMotionRounded';
import PublishedWithChangesRoundedIcon from '@mui/icons-material/PublishedWithChangesRounded';
import { useColorMode } from '../theme/theme-registry';
import { MONO_FONT_FAMILY } from '../theme/theme';
import {
  K8sPod,
  K8sDeployment,
  K8sService,
  K8sIngress,
  K8sNode,
} from '../types/dashboard.types';

export interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  clusters?: Array<{ id: string; name: string }>;
  namespaces?: string[];
  currentClusterId?: string;
  pods?: K8sPod[];
  deployments?: K8sDeployment[];
  services?: K8sService[];
  ingresses?: K8sIngress[];
  nodes?: K8sNode[];
  onSwitchCluster?: (clusterId: string) => void;
  onSelectNamespace?: (namespace: string) => void;
  onNavigateTab?: (tabIndex: number) => void;
  onInspectResource?: (resource: any, kind: string, targetTab: number) => void;
  onOpenResourceLogs?: (resource: any, kind: 'pods' | 'deployments') => void;
  onOpenResourceExec?: (resource: any) => void;
  onOpenConsole?: () => void;
  onOpenCreate?: () => void;
  onOpenPortForward?: () => void;
  onOpenDiff?: () => void;
  onOpenSecurityPosture?: () => void;
  onOpenNamespaceCloner?: () => void;
  onOpenSettings?: () => void;
  onRefresh?: () => void;
  customItems?: Array<{
    id: string;
    title: string;
    subtitle?: string;
    category: string;
    shortcut?: string;
    action: () => void;
  }>;
}

interface PaletteActionItem {
  id: string;
  title: string;
  subtitle?: string;
  category: string;
  shortcut?: string;
  icon: React.ReactNode;
  statusTone?: 'success' | 'warning' | 'error' | 'neutral';
  quickActions?: Array<{ label: string; onClick: () => void }>;
  action: () => void;
}

export function CommandPalette({
  open,
  onClose,
  clusters = [],
  namespaces = [],
  currentClusterId,
  pods = [],
  deployments = [],
  services = [],
  ingresses = [],
  nodes = [],
  onSwitchCluster,
  onSelectNamespace,
  onNavigateTab,
  onInspectResource,
  onOpenResourceLogs,
  onOpenResourceExec,
  onOpenConsole,
  onOpenCreate,
  onOpenPortForward,
  onOpenDiff,
  onOpenSecurityPosture,
  onOpenNamespaceCloner,
  onOpenSettings,
  onRefresh,
  customItems = [],
}: CommandPaletteProps) {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  const { toggleColorMode } = useColorMode();

  const [query, setQuery] = useState<string>('');
  const [selectedIndex, setSelectedIndex] = useState<number>(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const itemRefs = useRef<Array<HTMLDivElement | null>>([]);

  // Focus input when modal opens
  useEffect(() => {
    if (!open) return;
    setQuery('');
    setSelectedIndex(0);
    const timer = setTimeout(() => inputRef.current?.focus(), 20);
    return () => clearTimeout(timer);
  }, [open]);

  // Build unified item list
  const allItems: PaletteActionItem[] = useMemo(() => {
    const list: PaletteActionItem[] = [];

    // 1. Navigation items (All 33 Kubernetes Objects & Views)
    const navItems = [
      // Platform & Observability
      { id: 'nav-overview', title: 'Cluster Overview & Observability', subtitle: 'Capacity gauges, resource saturation & fleet matrix', tab: 0, category: 'Platform Tools', shortcut: 'Alt+O', icon: <SpeedIcon fontSize="small" sx={{ color: '#38bdf8' }} /> },
      { id: 'nav-topology', title: 'Visual Topology Map', subtitle: 'Live architecture graph, workloads & network flows', tab: 26, category: 'Platform Tools', shortcut: 'Alt+T', icon: <HubIcon fontSize="small" sx={{ color: '#818cf8' }} /> },
      { id: 'nav-helm', title: 'Helm App Store & Releases', subtitle: 'Browse catalog charts and manage installed releases', tab: 25, category: 'Platform Tools', shortcut: 'Alt+H', icon: <StorefrontIcon fontSize="small" sx={{ color: '#ec4899' }} /> },
      { id: 'nav-audit', title: 'Audit Trail & Cluster Events', subtitle: 'Audit log timeline and control-plane activity', tab: 24, category: 'Platform Tools', icon: <HistoryIcon fontSize="small" sx={{ color: '#64748b' }} /> },
      { id: 'nav-settings', title: 'Workspace & System Settings', subtitle: 'Configure appearance, user profiles, and keyboard shortcuts', tab: 27, category: 'Platform Tools', shortcut: 'Alt+,', icon: <SettingsIcon fontSize="small" sx={{ color: '#94a3b8' }} /> },
      { id: 'nav-port-forward', title: 'Port-Forward Manager', subtitle: 'Active TCP/HTTP tunnels into private pods & services', tab: 28, category: 'Platform Tools', shortcut: 'Alt+P', icon: <AltRouteIcon fontSize="small" sx={{ color: '#38bdf8' }} /> },
      { id: 'nav-gitops', title: 'GitOps Overview (FluxCD)', subtitle: 'FluxCD reconciliation status, sources, and sync state', tab: 30, category: 'GitOps (FluxCD)', shortcut: 'Alt+G', icon: <CompareArrowsIcon fontSize="small" sx={{ color: '#a855f7' }} /> },
      { id: 'nav-gitops-git', title: 'Git Sources (SOT)', subtitle: 'FluxCD GitRepository sources of truth', tab: 33, category: 'GitOps (FluxCD)', icon: <GitHubIcon fontSize="small" sx={{ color: '#64748b' }} /> },
      { id: 'nav-gitops-oci', title: 'OCI Repositories', subtitle: 'FluxCD OCIRepository artifact sources', tab: 34, category: 'GitOps (FluxCD)', icon: <CloudQueueRoundedIcon fontSize="small" sx={{ color: '#3b82f6' }} /> },
      { id: 'nav-gitops-buckets', title: 'Buckets (S3)', subtitle: 'FluxCD S3-compatible Bucket sources', tab: 35, category: 'GitOps (FluxCD)', icon: <FolderZipRoundedIcon fontSize="small" sx={{ color: '#f59e0b' }} /> },
      { id: 'nav-gitops-helmrepos', title: 'Helm Repositories', subtitle: 'FluxCD HelmRepository chart sources', tab: 36, category: 'GitOps (FluxCD)', icon: <StoreRoundedIcon fontSize="small" sx={{ color: '#10b981' }} /> },
      { id: 'nav-gitops-kustomizations', title: 'Kustomizations', subtitle: 'FluxCD Kustomization reconciliation pipelines', tab: 37, category: 'GitOps (FluxCD)', icon: <AutoAwesomeMotionRoundedIcon fontSize="small" sx={{ color: '#3b82f6' }} /> },
      { id: 'nav-gitops-hr', title: 'Helm Releases (HR)', subtitle: 'FluxCD HelmRelease deployments and values', tab: 38, category: 'GitOps (FluxCD)', icon: <WidgetsIcon fontSize="small" sx={{ color: '#10b981' }} /> },
      { id: 'nav-gitops-images', title: 'Image Automations', subtitle: 'FluxCD ImageRepository, ImagePolicy & UpdateAutomation', tab: 39, category: 'GitOps (FluxCD)', icon: <PublishedWithChangesRoundedIcon fontSize="small" sx={{ color: '#a855f7' }} /> },
      { id: 'nav-security', title: 'Security Posture & CIS Audit', subtitle: 'Audit Pod Security Standards (PSS), CIS benchmark & RBAC policies', tab: 32, category: 'Platform Tools', shortcut: 'Alt+S', icon: <ShieldIcon fontSize="small" sx={{ color: '#ef4444' }} /> },

      // Workloads
      { id: 'nav-pods', title: 'Pods Fleet', subtitle: 'Inspect, diagnose, and manage all running pods', tab: 1, category: 'Workloads', icon: <MemoryIcon fontSize="small" sx={{ color: '#f59e0b' }} /> },
      { id: 'nav-deployments', title: 'Deployments', subtitle: 'Scale, restart, and rollout application controllers', tab: 2, category: 'Workloads', shortcut: 'Alt+E', icon: <LayersIcon fontSize="small" sx={{ color: '#a855f7' }} /> },
      { id: 'nav-daemonsets', title: 'DaemonSets', subtitle: 'Manage node agent and infrastructure daemon workloads', tab: 3, category: 'Workloads', icon: <WidgetsIcon fontSize="small" sx={{ color: '#6366f1' }} /> },
      { id: 'nav-statefulsets', title: 'StatefulSets', subtitle: 'Manage stateful clustered workloads and persistent storage', tab: 4, category: 'Workloads', icon: <WarehouseIcon fontSize="small" sx={{ color: '#06b6d4' }} /> },
      { id: 'nav-replicasets', title: 'ReplicaSets', subtitle: 'Inspect underlying deployment replica controllers', tab: 5, category: 'Workloads', icon: <PrecisionManufacturingIcon fontSize="small" sx={{ color: '#14b8a6' }} /> },
      { id: 'nav-jobs', title: 'Batch Jobs', subtitle: 'Run-to-completion batch execution tasks', tab: 6, category: 'Workloads', icon: <WorkOutlineIcon fontSize="small" sx={{ color: '#84cc16' }} /> },
      { id: 'nav-cronjobs', title: 'CronJobs', subtitle: 'Automated scheduled tasks and recurring executions', tab: 7, category: 'Workloads', icon: <UpdateIcon fontSize="small" sx={{ color: '#eab308' }} /> },

      // Networking
      { id: 'nav-services', title: 'Services (Core DNS & LB)', subtitle: 'ClusterIP, NodePort, and LoadBalancer discovery endpoints', tab: 8, category: 'Networking', icon: <RouterIcon fontSize="small" sx={{ color: '#38bdf8' }} /> },
      { id: 'nav-ingresses', title: 'Ingresses', subtitle: 'HTTP/HTTPS external routing rules and SSL/TLS ingress', tab: 9, category: 'Networking', icon: <LanguageIcon fontSize="small" sx={{ color: '#0ea5e9' }} /> },
      { id: 'nav-gateway-api', title: 'Gateway API (Gateways & Routes)', subtitle: 'Next-gen Gateway API listeners and HTTPRoute routing', tab: 23, category: 'Networking', icon: <DeviceHubIcon fontSize="small" sx={{ color: '#6366f1' }} /> },
      { id: 'nav-network-policies', title: 'Network Policies', subtitle: 'Zero-trust egress and ingress packet isolation policies', tab: 10, category: 'Networking', icon: <PolicyIcon fontSize="small" sx={{ color: '#ec4899' }} /> },

      // Config & Storage
      { id: 'nav-configmaps', title: 'ConfigMaps', subtitle: 'Manage non-confidential configuration key-value pairs', tab: 11, category: 'Config & Storage', icon: <DescriptionIcon fontSize="small" sx={{ color: '#3b82f6' }} /> },
      { id: 'nav-secrets', title: 'Secrets', subtitle: 'Encrypted certificates, tokens, and confidential keys', tab: 12, category: 'Config & Storage', icon: <KeyIcon fontSize="small" sx={{ color: '#f43f5e' }} /> },
      { id: 'nav-pvcs', title: 'PersistentVolumeClaims (PVC)', subtitle: 'Storage volume allocations claimed by workloads', tab: 13, category: 'Config & Storage', icon: <StorageIcon fontSize="small" sx={{ color: '#10b981' }} /> },
      { id: 'nav-pvs', title: 'PersistentVolumes (PV)', subtitle: 'Underlying physical and cloud persistent disk volumes', tab: 22, category: 'Config & Storage', icon: <StorageIcon fontSize="small" sx={{ color: '#059669' }} /> },
      { id: 'nav-storageclasses', title: 'Storage Classes', subtitle: 'Dynamic volume provisioners and retention profiles', tab: 14, category: 'Config & Storage', icon: <StorageIcon fontSize="small" sx={{ color: '#14b8a6' }} /> },

      // Cluster & Access
      { id: 'nav-nodes', title: 'Nodes Fleet', subtitle: 'Bare-metal & cloud worker node capacity and health', tab: 15, category: 'Cluster & Access', icon: <DnsIcon fontSize="small" sx={{ color: '#06b6d4' }} /> },
      { id: 'nav-serviceaccounts', title: 'Service Accounts', subtitle: 'In-cluster identities for workload automation', tab: 16, category: 'Cluster & Access', icon: <PeopleIcon fontSize="small" sx={{ color: '#8b5cf6' }} /> },
      { id: 'nav-roles', title: 'Roles & ClusterRoles', subtitle: 'RBAC resource permission rules and verbs', tab: 17, category: 'Cluster & Access', icon: <KeyIcon fontSize="small" sx={{ color: '#a855f7' }} /> },
      { id: 'nav-rolebindings', title: 'Role Bindings', subtitle: 'RBAC subject and group authorization assignments', tab: 18, category: 'Cluster & Access', icon: <LockPersonIcon fontSize="small" sx={{ color: '#d946ef' }} /> },
      { id: 'nav-hpa', title: 'Autoscalers (HPA)', subtitle: 'Horizontal Pod Autoscalers based on CPU and memory', tab: 21, category: 'Cluster & Access', icon: <SpeedIcon fontSize="small" sx={{ color: '#22c55e' }} /> },
      { id: 'nav-crds', title: 'Custom Resource Definitions (CRD)', subtitle: 'Custom operator schema extensions and custom resources', tab: 19, category: 'Cluster & Access', icon: <ExtensionIcon fontSize="small" sx={{ color: '#f97316' }} /> },
      { id: 'nav-events', title: 'Cluster Events', subtitle: 'Real-time warning and informational cluster event stream', tab: 20, category: 'Cluster & Access', icon: <NotificationsIcon fontSize="small" sx={{ color: '#eab308' }} /> },
    ];

    navItems.forEach((n) => {
      let resolvedAction = () => {
        onClose();
        onNavigateTab?.(n.tab);
      };
      if (n.tab === 27 && onOpenSettings) {
        resolvedAction = () => {
          onClose();
          onOpenSettings();
        };
      } else if (n.tab === 28 && onOpenPortForward) {
        resolvedAction = () => {
          onClose();
          onOpenPortForward();
        };
      } else if (n.tab === 30 && onOpenDiff) {
        resolvedAction = () => {
          onClose();
          onOpenDiff();
        };
      } else if (n.tab === 32 && onOpenSecurityPosture) {
        resolvedAction = () => {
          onClose();
          onOpenSecurityPosture();
        };
      }

      list.push({
        id: n.id,
        title: n.title,
        subtitle: n.subtitle,
        category: n.category,
        shortcut: n.shortcut,
        icon: n.icon,
        action: resolvedAction,
      });
    });

    // 2. Global Actions
    list.push({
      id: 'action-console',
      title: 'Open KubeConsole (Persistent Terminal)',
      subtitle: 'Instant in-cluster shell',
      category: 'Actions',
      shortcut: 'Ctrl+\\',
      icon: <TerminalIcon fontSize="small" sx={{ color: '#06b6d4' }} />,
      action: () => {
        onClose();
        onOpenConsole?.();
      },
    });

    list.push({
      id: 'action-create',
      title: 'Apply / Create Kubernetes Manifest',
      subtitle: 'Open in-browser YAML IDE',
      category: 'Actions',
      shortcut: 'Alt+A',
      icon: <AddCircleOutlineIcon fontSize="small" sx={{ color: '#10b981' }} />,
      action: () => {
        onClose();
        onOpenCreate?.();
      },
    });

    list.push({
      id: 'action-clone-namespace',
      title: 'Clone Namespace & Export Multi-Doc YAML',
      subtitle: 'Duplicate environments, sanitize cluster metadata & export GitOps bundles',
      category: 'Actions',
      shortcut: 'Alt+N',
      icon: <DynamicFeedIcon fontSize="small" sx={{ color: '#38bdf8' }} />,
      action: () => {
        onClose();
        onOpenNamespaceCloner?.();
      },
    });

    list.push({
      id: 'action-theme',
      title: `Switch to ${isDark ? 'Light' : 'Dark'} Mode`,
      subtitle: 'Toggle theme display appearance',
      category: 'Actions',
      shortcut: 'Alt+M',
      icon: isDark ? <LightModeIcon fontSize="small" sx={{ color: '#f59e0b' }} /> : <DarkModeIcon fontSize="small" sx={{ color: '#6366f1' }} />,
      action: () => {
        onClose();
        toggleColorMode();
      },
    });

    list.push({
      id: 'action-refresh',
      title: 'Refresh All Cluster Telemetry',
      subtitle: 'Sync live Kubernetes API state',
      category: 'Actions',
      shortcut: 'Alt+R',
      icon: <RefreshIcon fontSize="small" sx={{ color: '#64748b' }} />,
      action: () => {
        onClose();
        onRefresh?.();
      },
    });

    // 3. Attached Clusters
    clusters.forEach((c) => {
      const isCurrent = c.id === currentClusterId;
      list.push({
        id: `cluster-${c.id}`,
        title: `Switch to Cluster: ${c.name}`,
        subtitle: isCurrent ? 'Currently active cluster' : `Cluster ID: ${c.id}`,
        category: 'Clusters',
        icon: <DnsIcon fontSize="small" sx={{ color: isCurrent ? '#10b981' : '#64748b' }} />,
        action: () => {
          onClose();
          onSwitchCluster?.(c.id);
        },
      });
    });

    // 4. Cluster Namespaces
    namespaces.forEach((ns) => {
      list.push({
        id: `ns-${ns}`,
        title: `Filter Namespace: ${ns}`,
        subtitle: 'Switch active namespace view',
        category: 'Namespaces',
        icon: <FolderIcon fontSize="small" sx={{ color: '#38bdf8' }} />,
        action: () => {
          onClose();
          onSelectNamespace?.(ns);
        },
      });
    });

    // 5. Custom Items
    customItems.forEach((ci) => {
      list.push({
        id: ci.id,
        title: ci.title,
        subtitle: ci.subtitle,
        category: ci.category as any,
        shortcut: ci.shortcut,
        icon: <WidgetsIcon fontSize="small" sx={{ color: '#8b5cf6' }} />,
        action: () => {
          onClose();
          ci.action();
        },
      });
    });

    return list;
  }, [
    clusters,
    namespaces,
    currentClusterId,
    isDark,
    customItems,
    onClose,
    onNavigateTab,
    onOpenConsole,
    onOpenCreate,
    onOpenPortForward,
    onOpenDiff,
    onOpenSecurityPosture,
    onOpenNamespaceCloner,
    onOpenSettings,
    onRefresh,
    onSelectNamespace,
    onSwitchCluster,
    toggleColorMode,
  ]);

  // Scroll active result into view on keyboard navigation
  useEffect(() => {
    if (!open) return;
    itemRefs.current[selectedIndex]?.scrollIntoView({ block: 'nearest' });
  }, [selectedIndex, open]);

  // Live Kubernetes resource matches surfaced when the user types a search query
  const liveResourceItems: PaletteActionItem[] = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];

    const results: PaletteActionItem[] = [];

    const openInspected = (resource: any, kind: string, targetTab: number) => {
      onClose();
      if (onInspectResource) {
        onInspectResource(resource, kind, targetTab);
      } else {
        onNavigateTab?.(targetTab);
      }
    };

    const podMatches = (pods || [])
      .filter((p) =>
        p.name.toLowerCase().includes(q) ||
        (p.namespace && p.namespace.toLowerCase().includes(q)) ||
        (p.status && p.status.toLowerCase().includes(q)) ||
        (p.node && p.node.toLowerCase().includes(q)) ||
        (p.ip && p.ip.toLowerCase().includes(q))
      )
      .slice(0, 8);

    podMatches.forEach((pod) => {
      const st = (pod.status || '').toLowerCase();
      const statusTone: PaletteActionItem['statusTone'] =
        st === 'running' || st === 'completed' || st === 'succeeded'
          ? 'success'
          : st === 'pending' || st === 'containercreating'
            ? 'warning'
            : 'error';
      results.push({
        id: `live-pod-${pod.namespace}-${pod.name}`,
        title: pod.name,
        subtitle: `${pod.namespace} · ${pod.status}${pod.node ? ` · ${pod.node}` : ''}`,
        category: 'Pod',
        statusTone,
        icon: <MemoryIcon fontSize="small" sx={{ color: '#f59e0b' }} />,
        quickActions: [
          ...(onOpenResourceLogs
            ? [{
                label: 'Logs',
                onClick: () => {
                  onClose();
                  onOpenResourceLogs(pod, 'pods');
                },
              }]
            : []),
          ...(onOpenResourceExec
            ? [{
                label: 'Shell',
                onClick: () => {
                  onClose();
                  onOpenResourceExec(pod);
                },
              }]
            : []),
        ],
        action: () => openInspected(pod, 'Pod', 1),
      });
    });

    const deployMatches = (deployments || [])
      .filter((d) =>
        d.name.toLowerCase().includes(q) ||
        (d.namespace && d.namespace.toLowerCase().includes(q)) ||
        (d.image && d.image.toLowerCase().includes(q))
      )
      .slice(0, 5);

    deployMatches.forEach((dep) => {
      const ready = dep.readyReplicas ?? 0;
      const desired = dep.replicas ?? 0;
      results.push({
        id: `live-deploy-${dep.namespace}-${dep.name}`,
        title: dep.name,
        subtitle: `${dep.namespace} · ${ready}/${desired} ready${dep.image ? ` · ${dep.image}` : ''}`,
        category: 'Deployment',
        statusTone: ready === desired && desired > 0 ? 'success' : 'warning',
        icon: <LayersIcon fontSize="small" sx={{ color: '#a855f7' }} />,
        quickActions: onOpenResourceLogs
          ? [{
              label: 'Logs',
              onClick: () => {
                onClose();
                onOpenResourceLogs(dep, 'deployments');
              },
            }]
          : undefined,
        action: () => openInspected(dep, 'Deployment', 2),
      });
    });

    const serviceMatches = (services || [])
      .filter((s) =>
        s.name.toLowerCase().includes(q) ||
        (s.namespace && s.namespace.toLowerCase().includes(q)) ||
        (s.type && s.type.toLowerCase().includes(q)) ||
        ((s.clusterIP || s.clusterIp || '').toLowerCase().includes(q))
      )
      .slice(0, 4);

    serviceMatches.forEach((svc) => {
      const clusterIp = svc.clusterIP || svc.clusterIp || 'ClusterIP';
      results.push({
        id: `live-svc-${svc.namespace}-${svc.name}`,
        title: svc.name,
        subtitle: `${svc.namespace} · ${svc.type} · ${clusterIp}${svc.ports ? ` (${svc.ports})` : ''}`,
        category: 'Service',
        statusTone: 'success',
        icon: <RouterIcon fontSize="small" sx={{ color: '#38bdf8' }} />,
        action: () => openInspected(svc, 'Service', 8),
      });
    });

    const nodeMatches = (nodes || [])
      .filter((n) =>
        n.name.toLowerCase().includes(q) ||
        (n.status && n.status.toLowerCase().includes(q)) ||
        (n.internalIp && n.internalIp.toLowerCase().includes(q))
      )
      .slice(0, 4);

    nodeMatches.forEach((node) => {
      results.push({
        id: `live-node-${node.name}`,
        title: node.name,
        subtitle: `${node.status} · ${node.roles || node.role || 'worker'} · ${node.internalIp || node.version}`,
        category: 'Node',
        statusTone: node.status === 'Ready' ? 'success' : 'error',
        icon: <DnsIcon fontSize="small" sx={{ color: '#06b6d4' }} />,
        action: () => openInspected(node, 'Node', 15),
      });
    });

    const ingressMatches = (ingresses || [])
      .filter((ing) =>
        ing.name.toLowerCase().includes(q) ||
        (ing.namespace && ing.namespace.toLowerCase().includes(q)) ||
        (ing.hosts && ing.hosts.toLowerCase().includes(q))
      )
      .slice(0, 3);

    ingressMatches.forEach((ing) => {
      results.push({
        id: `live-ing-${ing.namespace}-${ing.name}`,
        title: ing.name,
        subtitle: `${ing.namespace} · ${ing.hosts || ing.address || 'Ingress rule'}`,
        category: 'Ingress',
        statusTone: 'neutral',
        icon: <LanguageIcon fontSize="small" sx={{ color: '#0ea5e9' }} />,
        action: () => openInspected(ing, 'Ingress', 9),
      });
    });

    return results;
  }, [
    query,
    pods,
    deployments,
    services,
    nodes,
    ingresses,
    onClose,
    onInspectResource,
    onNavigateTab,
    onOpenResourceLogs,
    onOpenResourceExec,
  ]);

  // Filter items by search query (live resources appear first when searching)
  const filteredItems = useMemo(() => {
    if (!query.trim()) return allItems;
    const q = query.toLowerCase();
    const matchedCommands = allItems.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        (item.subtitle && item.subtitle.toLowerCase().includes(q)) ||
        item.category.toLowerCase().includes(q)
    );
    return [...liveResourceItems, ...matchedCommands];
  }, [allItems, liveResourceItems, query]);

  // Keyboard navigation inside palette
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % Math.max(filteredItems.length, 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev - 1 + filteredItems.length) % Math.max(filteredItems.length, 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (filteredItems[selectedIndex]) {
        filteredItems[selectedIndex].action();
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="sm"
      fullWidth
      transitionDuration={0}
      slotProps={{
        paper: {
          sx: {
            borderRadius: 2.5,
            bgcolor: isDark ? '#101319' : '#ffffff',
            backgroundImage: 'none',
            boxShadow: isDark ? '0 24px 64px rgba(0, 0, 0, 0.7)' : '0 20px 48px rgba(15, 23, 42, 0.16)',
            border: `1px solid ${isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(15, 23, 42, 0.12)'}`,
            overflow: 'hidden',
            mt: -12,
          },
        },
      }}
    >
      {/* SEARCH INPUT BAR */}
      <Box sx={{ p: 1.75, pb: 1.25, borderBottom: `1px solid ${theme.palette.divider}` }}>
        <TextField
          inputRef={inputRef}
          fullWidth
          size="small"
          placeholder="Search pods, deployments, services, nodes, or commands..."
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setSelectedIndex(0);
          }}
          onKeyDown={handleKeyDown}
          slotProps={{
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon sx={{ color: 'text.secondary', fontSize: 19 }} />
                </InputAdornment>
              ),
              endAdornment: (
                <InputAdornment position="end">
                  <Box
                    component="kbd"
                    sx={{
                      px: 0.75,
                      py: 0.2,
                      fontSize: '0.68rem',
                      fontFamily: MONO_FONT_FAMILY,
                      fontWeight: 500,
                      borderRadius: 1,
                      border: `1px solid ${theme.palette.divider}`,
                      bgcolor: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(15,23,42,0.04)',
                      color: 'text.secondary',
                    }}
                  >
                    Esc
                  </Box>
                </InputAdornment>
              ),
            },
          }}
          sx={{
            '& .MuiInputBase-root': {
              fontSize: '0.9rem',
              borderRadius: 1.5,
              bgcolor: isDark ? 'rgba(255,255,255,0.03)' : '#f6f7f9',
            },
          }}
        />
      </Box>

      {/* RESULTS LIST */}
      <Box sx={{ position: 'relative' }}>
        <Box sx={{ maxHeight: 420, overflowY: 'auto', p: 1, pb: filteredItems.length > 6 ? 3 : 1 }}>
          {filteredItems.length === 0 ? (
            <Box sx={{ py: 6, textAlign: 'center' }}>
              <Typography variant="body2" color="text.secondary">
                No matching commands or resources for &ldquo;{query}&rdquo;
              </Typography>
            </Box>
          ) : (
            filteredItems.map((item, index) => {
              const isSelected = selectedIndex === index;
              const statusDotColor =
                item.statusTone === 'success'
                  ? '#10b981'
                  : item.statusTone === 'warning'
                    ? '#f59e0b'
                    : item.statusTone === 'error'
                      ? '#ef4444'
                      : '#64748b';
              return (
                <Paper
                  key={item.id}
                  ref={(el) => {
                    itemRefs.current[index] = el;
                  }}
                  elevation={0}
                  onClick={() => item.action()}
                  onMouseEnter={() => setSelectedIndex(index)}
                  sx={{
                    p: 1,
                    px: 1.25,
                    mb: 0.35,
                    borderRadius: 1.5,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 1,
                    cursor: 'pointer',
                    bgcolor: isSelected
                      ? isDark
                        ? alpha(theme.palette.primary.main, 0.15)
                        : alpha(theme.palette.primary.main, 0.08)
                      : 'transparent',
                    border: `1px solid ${isSelected ? alpha(theme.palette.primary.main, 0.35) : 'transparent'}`,
                  }}
                >
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, minWidth: 0 }}>
                    <Box
                      sx={{
                        position: 'relative',
                        width: 28,
                        height: 28,
                        borderRadius: 1.25,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                        bgcolor: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(15,23,42,0.04)',
                      }}
                    >
                      {item.icon}
                      {item.statusTone && (
                        <Box
                          sx={{
                            position: 'absolute',
                            top: -2,
                            right: -2,
                            width: 7,
                            height: 7,
                            borderRadius: '50%',
                            bgcolor: statusDotColor,
                            border: `1.5px solid ${isDark ? '#101319' : '#ffffff'}`,
                          }}
                        />
                      )}
                    </Box>
                    <Box sx={{ minWidth: 0 }}>
                      <Typography
                        variant="body2"
                        sx={{
                          fontWeight: 600,
                          fontSize: '0.82rem',
                          fontFamily: item.statusTone ? MONO_FONT_FAMILY : 'inherit',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {item.title}
                      </Typography>
                      {item.subtitle && (
                        <Typography
                          variant="caption"
                          color="text.secondary"
                          sx={{
                            fontSize: '0.72rem',
                            display: 'block',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {item.subtitle}
                        </Typography>
                      )}
                    </Box>
                  </Box>

                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexShrink: 0 }}>
                    {item.quickActions && item.quickActions.length > 0 && (
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                        {item.quickActions.map((qa) => (
                          <Button
                            key={qa.label}
                            size="small"
                            variant="outlined"
                            onClick={(e) => {
                              e.stopPropagation();
                              qa.onClick();
                            }}
                            sx={{
                              minWidth: 0,
                              px: 0.85,
                              py: 0.15,
                              fontSize: '0.7rem',
                              fontWeight: 600,
                              textTransform: 'none',
                              borderRadius: 1,
                              lineHeight: 1.35,
                              borderColor: theme.palette.divider,
                              color: 'text.primary',
                              '&:hover': {
                                borderColor: theme.palette.primary.main,
                                color: 'primary.main',
                                bgcolor: alpha(theme.palette.primary.main, 0.08),
                              },
                            }}
                          >
                            {qa.label}
                          </Button>
                        ))}
                      </Box>
                    )}
                    <Typography
                      variant="caption"
                      sx={{
                        fontSize: '0.7rem',
                        color: 'text.secondary',
                        fontWeight: 500,
                        px: 0.75,
                        py: 0.2,
                        borderRadius: 1,
                        bgcolor: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(15,23,42,0.04)',
                      }}
                    >
                      {item.category}
                    </Typography>
                    {item.shortcut && (
                      <Box
                        component="kbd"
                        sx={{
                          px: 0.65,
                          py: 0.15,
                          fontSize: '0.7rem',
                          fontFamily: MONO_FONT_FAMILY,
                          fontWeight: 500,
                          borderRadius: 1,
                          border: `1px solid ${theme.palette.divider}`,
                          bgcolor: isDark ? 'rgba(255,255,255,0.05)' : 'rgba(15,23,42,0.04)',
                          color: 'text.secondary',
                        }}
                      >
                        {item.shortcut}
                      </Box>
                    )}
                  </Box>
                </Paper>
              );
            })
          )}
        </Box>
        {filteredItems.length > 6 && (
          <Box
            sx={{
              position: 'absolute',
              bottom: 0,
              left: 0,
              right: 0,
              height: 24,
              pointerEvents: 'none',
              background: isDark
                ? 'linear-gradient(to bottom, rgba(16,19,25,0), rgba(16,19,25,0.92))'
                : 'linear-gradient(to bottom, rgba(255,255,255,0), rgba(255,255,255,0.95))',
            }}
          />
        )}
      </Box>

      {/* FOOTER HELPER */}
      <Box
        sx={{
          py: 1,
          px: 2,
          borderTop: `1px solid ${theme.palette.divider}`,
          bgcolor: isDark ? '#0c0f14' : '#f6f7f9',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
          <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.7rem' }}>
            Use ↑ ↓ to navigate
          </Typography>
          <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.7rem' }}>
            Enter to open
          </Typography>
        </Box>
        <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.7rem', fontFamily: MONO_FONT_FAMILY }}>
          {filteredItems.length} results
        </Typography>
      </Box>
    </Dialog>
  );
}
