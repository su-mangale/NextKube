import React from 'react';
import PublicIcon from '@mui/icons-material/Public';
import LanIcon from '@mui/icons-material/Lan';
import WidgetsIcon from '@mui/icons-material/Widgets';
import AllInclusiveIcon from '@mui/icons-material/AllInclusive';
import DnsIcon from '@mui/icons-material/Dns';
import MemoryIcon from '@mui/icons-material/Memory';
import ComputerIcon from '@mui/icons-material/Computer';
import StorageIcon from '@mui/icons-material/Storage';
import HubIcon from '@mui/icons-material/Hub';
import type { TopologyKind } from '../types/dashboard.types';

const KIND_ACCENTS: Record<TopologyKind, string> = {
  Ingress: '#0ea5e9',
  Gateway: '#06b6d4',
  Service: '#6366f1',
  Deployment: '#8b5cf6',
  DaemonSet: '#ec4899',
  StatefulSet: '#10b981',
  Job: '#f97316',
  Pod: '#3b82f6',
  Node: '#64748b',
  PVC: '#14b8a6',
  ConfigMap: '#a855f7',
  Secret: '#eab308',
};

export function getTopologyKindAccent(kind: TopologyKind): string {
  return KIND_ACCENTS[kind] || '#3b82f6';
}

export function getTopologyKindIcon(kind: TopologyKind, size = 16): React.ReactElement {
  const color = getTopologyKindAccent(kind);
  switch (kind) {
    case 'Ingress':
    case 'Gateway':
      return <PublicIcon sx={{ fontSize: size, color }} aria-hidden="true" />;
    case 'Service':
      return <LanIcon sx={{ fontSize: size, color }} aria-hidden="true" />;
    case 'Deployment':
      return <WidgetsIcon sx={{ fontSize: size, color }} aria-hidden="true" />;
    case 'DaemonSet':
      return <AllInclusiveIcon sx={{ fontSize: size, color }} aria-hidden="true" />;
    case 'StatefulSet':
      return <DnsIcon sx={{ fontSize: size, color }} aria-hidden="true" />;
    case 'Pod':
      return <MemoryIcon sx={{ fontSize: size, color }} aria-hidden="true" />;
    case 'Node':
      return <ComputerIcon sx={{ fontSize: size, color }} aria-hidden="true" />;
    case 'PVC':
      return <StorageIcon sx={{ fontSize: size, color }} aria-hidden="true" />;
    default:
      return <HubIcon sx={{ fontSize: size, color }} aria-hidden="true" />;
  }
}

export function getTopologyStatusColor(status?: string): string {
  switch (status) {
    case 'Healthy':
    case 'Bound':
    case 'Running':
      return '#10b981';
    case 'Warning':
    case 'Pending':
      return '#f59e0b';
    case 'Error':
    case 'CrashLoop':
    case 'Failed':
      return '#ef4444';
    default:
      return '#94a3b8';
  }
}
