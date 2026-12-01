'use client';

import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import {
  Box,
  Paper,
  Typography,
  Chip,
  IconButton,
  Button,
  Tooltip,
  TextField,
  InputAdornment,
  MenuItem,
  Select,
  FormControl,
  CircularProgress,
  Divider,
  Switch,
  FormControlLabel,
  ToggleButton,
  ToggleButtonGroup,
  useMediaQuery,
  useTheme,
  alpha,
} from '@mui/material';
import ZoomInIcon from '@mui/icons-material/ZoomIn';
import ZoomOutIcon from '@mui/icons-material/ZoomOut';
import FitScreenIcon from '@mui/icons-material/FitScreen';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import RefreshIcon from '@mui/icons-material/Refresh';
import SearchIcon from '@mui/icons-material/Search';
import ClearIcon from '@mui/icons-material/Clear';
import FullscreenIcon from '@mui/icons-material/Fullscreen';
import FullscreenExitIcon from '@mui/icons-material/FullscreenExit';
import HubIcon from '@mui/icons-material/Hub';
import ViewColumnRoundedIcon from '@mui/icons-material/ViewColumnRounded';
import GridViewRoundedIcon from '@mui/icons-material/GridViewRounded';
import AccountTreeRoundedIcon from '@mui/icons-material/AccountTreeRounded';
import WarningAmberRoundedIcon from '@mui/icons-material/WarningAmberRounded';
import LayersClearRoundedIcon from '@mui/icons-material/LayersClearRounded';
import RouteIcon from '@mui/icons-material/Route';
import ErrorOutlineRoundedIcon from '@mui/icons-material/ErrorOutlineRounded';
import { useClusterTopology } from '../api/dashboard.api';
import type { TopologyKind } from '../types/dashboard.types';
import {
  computeTopologyLayout,
  isIssueStatus,
  traceConnectedNodeIds,
  type TopologyLayoutMode,
  type TopologyLensMode,
} from '../utils/topology-layout';
import {
  getTopologyKindAccent,
  getTopologyKindIcon,
  getTopologyStatusColor,
} from '../utils/topology-meta';
import { TopologyInspectorPanel } from './TopologyInspectorPanel';
import { MONO_FONT_FAMILY } from '../theme/theme';
import { formatMiddleTruncate } from '../utils/formatters';

export type { TopologyLayoutMode, TopologyLensMode };

export interface ClusterTopologyGraphProps {
  clusterId: string;
  initialNamespace?: string;
  availableNamespaces?: string[];
  onOpenLogs?: (resource: any, kind: string) => void;
  onOpenExec?: (resource: any) => void;
  onViewYaml?: (resource: any) => void;
  onScale?: (resource: any) => void;
  onRestart?: (resource: any) => void;
}

const LAYER_ORDER: TopologyKind[] = [
  'Ingress',
  'Service',
  'Deployment',
  'DaemonSet',
  'StatefulSet',
  'Pod',
  'Node',
  'PVC',
];

export default function ClusterTopologyGraph({
  clusterId,
  initialNamespace = 'all',
  availableNamespaces = [],
  onOpenLogs,
  onOpenExec,
  onViewYaml,
  onScale,
  onRestart,
}: ClusterTopologyGraphProps) {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  const prefersReducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');

  const [selectedNamespace, setSelectedNamespace] = useState<string>(initialNamespace);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  // Operator Lenses & Layout Modes
  const [layoutMode, setLayoutMode] = useState<TopologyLayoutMode>('tiered');
  const [lensMode, setLensMode] = useState<TopologyLensMode>('full');
  const [groupReplicas, setGroupReplicas] = useState<boolean>(true);
  const [hidePods, setHidePods] = useState<boolean>(false);
  const [showIssuesOnly, setShowIssuesOnly] = useState<boolean>(false);

  const [visibleKinds, setVisibleKinds] = useState<Record<TopologyKind, boolean>>({
    Ingress: true,
    Gateway: true,
    Service: true,
    Deployment: true,
    StatefulSet: true,
    DaemonSet: true,
    Job: true,
    Pod: true,
    Node: true,
    PVC: true,
    ConfigMap: true,
    Secret: true,
  });

  // Canvas viewport (pan & zoom)
  const [transform, setTransform] = useState<{ x: number; y: number; k: number }>({
    x: 60,
    y: 40,
    k: 0.9,
  });
  const [viewportSize, setViewportSize] = useState<{ width: number; height: number }>({
    width: 1200,
    height: 700,
  });
  const [isPanning, setIsPanning] = useState<boolean>(false);
  const panStartRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const canvasRef = useRef<HTMLDivElement>(null);

  const { data: topologyData, isLoading, isFetching, refetch } = useClusterTopology(
    clusterId,
    selectedNamespace
  );

  // Keep initialNamespace synced if parent changes global namespace filter
  useEffect(() => {
    if (initialNamespace) {
      setSelectedNamespace(initialNamespace);
    }
  }, [initialNamespace]);

  // Measure canvas size for fit-view and minimap viewport rect
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setViewportSize({ width: rect.width, height: rect.height });
      }
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, [selectedNodeId, isFullscreen]);

  // Escape key closes inspector or exits fullscreen
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (selectedNodeId) {
        setSelectedNodeId(null);
      } else if (isFullscreen) {
        setIsFullscreen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedNodeId, isFullscreen]);

  // Count per Kubernetes kind from live API graph
  const kindCounts = useMemo(() => {
    const map: Partial<Record<TopologyKind, number>> = {};
    for (const n of topologyData?.nodes || []) {
      map[n.kind] = (map[n.kind] || 0) + 1;
    }
    return map;
  }, [topologyData]);

  const issueCounts = useMemo(() => {
    if (!topologyData) return 0;
    return topologyData.nodes.filter(
      (n) => isIssueStatus(n.status) || Boolean(n.diagnostic)
    ).length;
  }, [topologyData]);

  const { layoutNodes, layoutEdges, namespaceGroups, tierGuides, bounds } = useMemo(
    () =>
      computeTopologyLayout({
        topologyData,
        visibleKinds,
        lensMode,
        layoutMode,
        groupReplicas,
        hidePods,
        showIssuesOnly,
      }),
    [topologyData, visibleKinds, lensMode, layoutMode, groupReplicas, hidePods, showIssuesOnly]
  );

  const selectedNode = useMemo(() => {
    if (!selectedNodeId) return null;
    return layoutNodes.find((n) => n.id === selectedNodeId) || null;
  }, [selectedNodeId, layoutNodes]);

  // Full transitive upstream + downstream trace for hover or selection
  const tracedNodeIds = useMemo(() => {
    const activeId = hoveredNodeId || selectedNodeId;
    if (!activeId) return null;
    return traceConnectedNodeIds(new Set([activeId]), layoutEdges);
  }, [hoveredNodeId, selectedNodeId, layoutEdges]);

  // Search matching IDs for fast lookup + Enter-to-jump
  const searchMatchedNodes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return layoutNodes.filter(
      (n) =>
        n.name.toLowerCase().includes(q) ||
        (n.image && n.image.toLowerCase().includes(q)) ||
        (n.ip && n.ip.toLowerCase().includes(q)) ||
        (n.diagnostic && n.diagnostic.toLowerCase().includes(q))
    );
  }, [layoutNodes, searchQuery]);

  const searchMatchedSet = useMemo(
    () => new Set(searchMatchedNodes.map((n) => n.id)),
    [searchMatchedNodes]
  );

  // Canvas Fit & Smooth Focus Helpers
  const handleFitView = useCallback(() => {
    const width = viewportSize.width || 1100;
    const height = viewportSize.height || 660;
    const graphWidth = bounds.maxX - bounds.minX;
    const graphHeight = bounds.maxY - bounds.minY;
    if (graphWidth <= 0 || graphHeight <= 0) return;

    const scaleX = (width - 96) / graphWidth;
    const scaleY = (height - 96) / graphHeight;
    const k = Math.min(Math.max(Math.min(scaleX, scaleY), 0.25), 1.05);
    const x = (width - graphWidth * k) / 2 - bounds.minX * k;
    const y = (height - graphHeight * k) / 2 - bounds.minY * k;
    setTransform({ x, y, k });
  }, [bounds, viewportSize.width, viewportSize.height]);

  useEffect(() => {
    if (layoutNodes.length > 0) {
      const timer = setTimeout(() => {
        handleFitView();
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [layoutNodes.length, selectedNamespace, layoutMode, lensMode, hidePods, showIssuesOnly, handleFitView]);

  const focusNodeOnCanvas = useCallback(
    (targetId: string) => {
      const target = layoutNodes.find((n) => n.id === targetId);
      if (!target) return;
      setSelectedNodeId(target.id);
      const targetScale = Math.max(transform.k, 0.85);
      const cx = target.x + target.width / 2;
      const cy = target.y + target.height / 2;
      setTransform({
        k: targetScale,
        x: viewportSize.width / 2 - cx * targetScale,
        y: viewportSize.height / 2 - cy * targetScale,
      });
    },
    [layoutNodes, transform.k, viewportSize.width, viewportSize.height]
  );

  // Pan & Zoom handlers
  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest('.interactive-node-element')) return;
    setIsPanning(true);
    panStartRef.current = { x: e.clientX - transform.x, y: e.clientY - transform.y };
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isPanning) return;
    setTransform((prev) => ({
      ...prev,
      x: e.clientX - panStartRef.current.x,
      y: e.clientY - panStartRef.current.y,
    }));
  };

  const handleMouseUp = () => setIsPanning(false);

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const zoomFactor = e.deltaY < 0 ? 1.08 : 0.92;
    const newK = Math.min(Math.max(transform.k * zoomFactor, 0.22), 2.2);
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;
    setTransform((prev) => ({
      k: newK,
      x: mouseX - (mouseX - prev.x) * (newK / prev.k),
      y: mouseY - (mouseY - prev.y) * (newK / prev.k),
    }));
  };

  const handleMinimapClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const svg = e.currentTarget;
    const rect = svg.getBoundingClientRect();
    const totalW = Math.max(bounds.maxX - bounds.minX, 1);
    const totalH = Math.max(bounds.maxY - bounds.minY, 1);
    const relX = (e.clientX - rect.left) / rect.width;
    const relY = (e.clientY - rect.top) / rect.height;
    const graphX = bounds.minX + relX * totalW;
    const graphY = bounds.minY + relY * totalH;

    setTransform((prev) => ({
      ...prev,
      x: viewportSize.width / 2 - graphX * prev.k,
      y: viewportSize.height / 2 - graphY * prev.k,
    }));
  };

  const toggleKind = (kind: TopologyKind) => {
    setVisibleKinds((prev) => ({ ...prev, [kind]: !prev[kind] }));
  };

  const hasActiveFocus = Boolean(hoveredNodeId || selectedNodeId);

  // Viewport rectangle inside minimap SVG coords
  const minimapViewRect = useMemo(() => {
    const vx = -transform.x / transform.k;
    const vy = -transform.y / transform.k;
    const vw = viewportSize.width / transform.k;
    const vh = viewportSize.height / transform.k;
    return { x: vx, y: vy, width: vw, height: vh };
  }, [transform, viewportSize]);

  return (
    <Box
      sx={{
        position: isFullscreen ? 'fixed' : 'relative',
        inset: isFullscreen ? 0 : 'auto',
        width: '100%',
        height: isFullscreen ? '100vh' : 'calc(100vh - 175px)',
        minHeight: 580,
        zIndex: isFullscreen ? 1400 : 1,
        bgcolor: isDark ? '#090d14' : '#f8fafc',
        color: 'text.primary',
        borderRadius: isFullscreen ? 0 : 2,
        overflow: 'hidden',
        border: isFullscreen ? 'none' : `1px solid ${theme.palette.divider}`,
        display: 'flex',
        flexDirection: 'column',
        userSelect: 'none',
      }}
    >
      {/* TIER 1: OPERATOR STUDIO TOOLBAR */}
      <Paper
        elevation={0}
        sx={{
          px: 2,
          py: 1.1,
          borderBottom: `1px solid ${theme.palette.divider}`,
          bgcolor: isDark ? '#0e131e' : '#ffffff',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 1.25,
          zIndex: 15,
          borderRadius: 0,
        }}
      >
        {/* Left: Brand Title, Namespace Scope, Layout & Lens */}
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.1, flexWrap: 'wrap' }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.9 }}>
            <Box
              sx={{
                width: 28,
                height: 28,
                borderRadius: 1.25,
                bgcolor: alpha(theme.palette.primary.main, 0.12),
                border: `1px solid ${alpha(theme.palette.primary.main, 0.25)}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <HubIcon sx={{ color: theme.palette.primary.main, fontSize: 17 }} aria-hidden="true" />
            </Box>
            <Box>
              <Typography variant="subtitle2" sx={{ fontWeight: 750, lineHeight: 1.15 }}>
                Cluster Topology
              </Typography>
              <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.67rem', display: 'block' }}>
                {layoutNodes.length} nodes · {layoutEdges.length} links
              </Typography>
            </Box>
          </Box>

          <Divider orientation="vertical" flexItem sx={{ height: 22, my: 'auto' }} />

          <FormControl size="small" sx={{ minWidth: 148 }}>
            <Select
              aria-label="Filter topology by namespace"
              value={selectedNamespace}
              onChange={(e) => setSelectedNamespace(e.target.value)}
              displayEmpty
              sx={{
                height: 30,
                fontSize: '0.76rem',
                fontWeight: 600,
                borderRadius: 1.25,
                bgcolor: isDark ? 'rgba(255,255,255,0.03)' : '#f8fafc',
              }}
            >
              <MenuItem value="all">All Namespaces</MenuItem>
              {availableNamespaces.map((ns) => (
                <MenuItem key={ns} value={ns}>
                  {ns}
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          {/* Layout selector */}
          <ToggleButtonGroup
            value={layoutMode}
            exclusive
            onChange={(_, val) => val && setLayoutMode(val)}
            size="small"
            aria-label="Topology layout mode"
            sx={{
              height: 30,
              bgcolor: isDark ? 'rgba(255,255,255,0.03)' : '#f1f5f9',
              '& .MuiToggleButton-root': {
                px: 1.1,
                py: 0.25,
                textTransform: 'none',
                fontSize: '0.73rem',
                fontWeight: 650,
                gap: 0.5,
              },
            }}
          >
            <ToggleButton value="tiered" aria-label="Tiered flow layout">
              <ViewColumnRoundedIcon sx={{ fontSize: 15 }} aria-hidden="true" />
              <span>Tiered</span>
            </ToggleButton>
            <ToggleButton value="namespace-grid" aria-label="Namespace map layout">
              <GridViewRoundedIcon sx={{ fontSize: 15 }} aria-hidden="true" />
              <span>Namespaces</span>
            </ToggleButton>
            <ToggleButton value="compact-tree" aria-label="Service pipeline layout">
              <AccountTreeRoundedIcon sx={{ fontSize: 15 }} aria-hidden="true" />
              <span>Pipelines</span>
            </ToggleButton>
          </ToggleButtonGroup>

          {/* Operator Lens Presets */}
          <ToggleButtonGroup
            value={lensMode}
            exclusive
            onChange={(_, val) => val && setLensMode(val)}
            size="small"
            aria-label="Operator view lens"
            sx={{
              height: 30,
              bgcolor: isDark ? 'rgba(255,255,255,0.03)' : '#f1f5f9',
              '& .MuiToggleButton-root': {
                px: 1,
                py: 0.25,
                textTransform: 'none',
                fontSize: '0.72rem',
                fontWeight: 650,
                gap: 0.45,
              },
            }}
          >
            <ToggleButton value="full">All Layers</ToggleButton>
            <ToggleButton value="traffic">
              <RouteIcon sx={{ fontSize: 14 }} aria-hidden="true" />
              <span>Traffic Path</span>
            </ToggleButton>
            <ToggleButton value="compute">Compute & Disk</ToggleButton>
          </ToggleButtonGroup>
        </Box>

        {/* Right: Issues Triage, Search, Refresh, Zoom Controls */}
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.85, flexWrap: 'wrap' }}>
          <Button
            size="small"
            variant={showIssuesOnly ? 'contained' : 'outlined'}
            color={showIssuesOnly || issueCounts > 0 ? 'warning' : 'inherit'}
            onClick={() => setShowIssuesOnly((v) => !v)}
            startIcon={<WarningAmberRoundedIcon sx={{ fontSize: 15 }} aria-hidden="true" />}
            sx={{
              height: 30,
              fontSize: '0.73rem',
              fontWeight: 700,
              borderRadius: 1.25,
              textTransform: 'none',
              borderColor: showIssuesOnly ? undefined : theme.palette.divider,
            }}
          >
            Issues ({issueCounts})
          </Button>

          <TextField
            size="small"
            placeholder="Find node, image, IP..."
            aria-label="Search topology resources"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && searchMatchedNodes.length > 0) {
                focusNodeOnCanvas(searchMatchedNodes[0].id);
              }
            }}
            slotProps={{
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon sx={{ fontSize: 15, color: 'text.secondary' }} />
                  </InputAdornment>
                ),
                endAdornment: searchQuery ? (
                  <InputAdornment position="end">
                    <Chip
                      size="small"
                      label={searchMatchedNodes.length}
                      sx={{ height: 17, fontSize: '0.62rem', fontWeight: 700, mr: 0.25 }}
                    />
                    <IconButton
                      aria-label="Clear search"
                      size="small"
                      onClick={() => setSearchQuery('')}
                      sx={{ p: 0.2 }}
                    >
                      <ClearIcon sx={{ fontSize: 13 }} />
                    </IconButton>
                  </InputAdornment>
                ) : null,
              },
            }}
            sx={{
              '& .MuiInputBase-root': { height: 30, fontSize: '0.75rem', borderRadius: 1.25, width: 195 },
            }}
          />

          <Divider orientation="vertical" flexItem sx={{ height: 18, my: 'auto' }} />

          <Tooltip title="Refresh live cluster topology">
            <IconButton
              aria-label="Refresh topology"
              size="small"
              onClick={() => refetch()}
              disabled={isFetching}
              sx={{ border: `1px solid ${theme.palette.divider}`, borderRadius: 1.25, width: 28, height: 28 }}
            >
              <RefreshIcon sx={{ fontSize: 15 }} />
            </IconButton>
          </Tooltip>

          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              border: `1px solid ${theme.palette.divider}`,
              borderRadius: 1.25,
              height: 28,
              px: 0.25,
              gap: 0.15,
            }}
          >
            <Tooltip title="Zoom Out">
              <IconButton
                aria-label="Zoom out"
                size="small"
                onClick={() => setTransform((p) => ({ ...p, k: Math.max(p.k / 1.2, 0.22) }))}
                sx={{ width: 24, height: 24 }}
              >
                <ZoomOutIcon sx={{ fontSize: 15 }} />
              </IconButton>
            </Tooltip>
            <Typography
              variant="caption"
              sx={{
                fontFamily: MONO_FONT_FAMILY,
                fontSize: '0.68rem',
                fontWeight: 600,
                px: 0.5,
                minWidth: 38,
                textAlign: 'center',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {Math.round(transform.k * 100)}%
            </Typography>
            <Tooltip title="Zoom In">
              <IconButton
                aria-label="Zoom in"
                size="small"
                onClick={() => setTransform((p) => ({ ...p, k: Math.min(p.k * 1.2, 2.2) }))}
                sx={{ width: 24, height: 24 }}
              >
                <ZoomInIcon sx={{ fontSize: 15 }} />
              </IconButton>
            </Tooltip>
          </Box>

          <Tooltip title="Fit graph to screen">
            <IconButton
              aria-label="Fit graph to screen"
              size="small"
              onClick={handleFitView}
              sx={{ border: `1px solid ${theme.palette.divider}`, borderRadius: 1.25, width: 28, height: 28 }}
            >
              <FitScreenIcon sx={{ fontSize: 15 }} />
            </IconButton>
          </Tooltip>

          <Tooltip title="Reset zoom & selection">
            <IconButton
              aria-label="Reset topology view"
              size="small"
              onClick={() => {
                setSelectedNodeId(null);
                handleFitView();
              }}
              sx={{ border: `1px solid ${theme.palette.divider}`, borderRadius: 1.25, width: 28, height: 28 }}
            >
              <RestartAltIcon sx={{ fontSize: 15 }} />
            </IconButton>
          </Tooltip>

          <Tooltip title={isFullscreen ? 'Exit Fullscreen (Esc)' : 'Fullscreen Canvas'}>
            <IconButton
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
              size="small"
              onClick={() => setIsFullscreen((v) => !v)}
              sx={{ border: `1px solid ${theme.palette.divider}`, borderRadius: 1.25, width: 28, height: 28 }}
            >
              {isFullscreen ? <FullscreenExitIcon sx={{ fontSize: 15 }} /> : <FullscreenIcon sx={{ fontSize: 15 }} />}
            </IconButton>
          </Tooltip>
        </Box>
      </Paper>

      {/* TIER 2: LAYER FILTERS + POD COLLAPSE CONTROLS */}
      <Box
        sx={{
          px: 2,
          py: 0.65,
          borderBottom: `1px solid ${theme.palette.divider}`,
          bgcolor: isDark ? 'rgba(14, 19, 30, 0.72)' : 'rgba(255, 255, 255, 0.75)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 1,
          zIndex: 14,
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.65, flexWrap: 'wrap' }}>
          {LAYER_ORDER.map((kind) => {
            if (hidePods && kind === 'Pod') return null;
            const count = kindCounts[kind] || 0;
            const isVisible = visibleKinds[kind];
            const accent = getTopologyKindAccent(kind);
            return (
              <Chip
                key={kind}
                size="small"
                icon={getTopologyKindIcon(kind, 13)}
                label={`${kind} (${count})`}
                onClick={() => toggleKind(kind)}
                variant={isVisible ? 'filled' : 'outlined'}
                sx={{
                  height: 22,
                  fontSize: '0.68rem',
                  fontWeight: 650,
                  opacity: isVisible ? 1 : 0.45,
                  borderColor: isVisible ? alpha(accent, 0.35) : theme.palette.divider,
                  bgcolor: isVisible ? alpha(accent, isDark ? 0.14 : 0.09) : 'transparent',
                  cursor: 'pointer',
                  transition: 'opacity 150ms cubic-bezier(0.23, 1, 0.32, 1), background-color 150ms cubic-bezier(0.23, 1, 0.32, 1)',
                }}
              />
            );
          })}
        </Box>

        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
          <FormControlLabel
            control={<Switch size="small" checked={hidePods} onChange={(e) => setHidePods(e.target.checked)} />}
            label={
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.4 }}>
                <LayersClearRoundedIcon sx={{ fontSize: 14, color: hidePods ? 'primary.main' : 'text.secondary' }} aria-hidden="true" />
                <Typography variant="caption" sx={{ fontWeight: 650, fontSize: '0.7rem', color: hidePods ? 'primary.main' : 'text.secondary' }}>
                  Controllers Only
                </Typography>
              </Box>
            }
            sx={{ m: 0 }}
          />

          {!hidePods && (
            <FormControlLabel
              control={<Switch size="small" checked={groupReplicas} onChange={(e) => setGroupReplicas(e.target.checked)} />}
              label={
                <Typography variant="caption" sx={{ fontWeight: 650, fontSize: '0.7rem', color: 'text.secondary' }}>
                  Group Replicas
                </Typography>
              }
              sx={{ m: 0 }}
            />
          )}

          {hasActiveFocus && (
            <Chip
              size="small"
              label={`Tracing ${tracedNodeIds?.size || 0} connected`}
              onDelete={() => {
                setSelectedNodeId(null);
                setHoveredNodeId(null);
              }}
              sx={{
                height: 20,
                fontSize: '0.67rem',
                fontWeight: 700,
                bgcolor: alpha(theme.palette.primary.main, 0.15),
                color: theme.palette.primary.main,
              }}
            />
          )}
        </Box>
      </Box>

      {/* MAIN SPLIT WORKSPACE: CANVAS + DOCKED NON-BLOCKING INSPECTOR */}
      <Box sx={{ flex: 1, minHeight: 0, display: 'flex', position: 'relative', overflow: 'hidden' }}>
        {/* INTERACTIVE GRAPH CANVAS */}
        <Box
          ref={canvasRef}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          onWheel={handleWheel}
          sx={{
            flex: 1,
            minWidth: 0,
            position: 'relative',
            cursor: isPanning ? 'grabbing' : 'grab',
            overflow: 'hidden',
            backgroundImage: isDark
              ? 'radial-gradient(rgba(148, 163, 184, 0.11) 1px, transparent 1px)'
              : 'radial-gradient(rgba(15, 23, 42, 0.08) 1px, transparent 1px)',
            backgroundSize: '24px 24px',
          }}
        >
          {isLoading && (
            <Box
              sx={{
                position: 'absolute',
                inset: 0,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 1.5,
                bgcolor: isDark ? 'rgba(9, 13, 20, 0.72)' : 'rgba(248, 250, 252, 0.78)',
                backdropFilter: 'blur(4px)',
                zIndex: 25,
              }}
            >
              <CircularProgress size={32} />
              <Typography variant="body2" sx={{ fontWeight: 600, color: 'text.secondary' }}>
                Mapping live cluster services, workloads, and pods...
              </Typography>
            </Box>
          )}

          {!isLoading && layoutNodes.length === 0 && (
            <Box
              sx={{
                position: 'absolute',
                inset: 0,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 1.5,
                p: 3,
              }}
            >
              <HubIcon sx={{ fontSize: 48, color: 'text.disabled' }} />
              <Typography variant="subtitle1" sx={{ fontWeight: 700, color: 'text.secondary' }}>
                {showIssuesOnly ? 'All workloads in scope are healthy' : 'No resources match current filters'}
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 420, textAlign: 'center' }}>
                {showIssuesOnly
                  ? 'Zero degraded pods, broken services, or unbound PVCs detected in this scope.'
                  : `Adjust layer filters or switch away from namespace "${selectedNamespace}".`}
              </Typography>
              <Box sx={{ display: 'flex', gap: 1 }}>
                {showIssuesOnly && (
                  <Button variant="outlined" size="small" onClick={() => setShowIssuesOnly(false)}>
                    Show Healthy Resources
                  </Button>
                )}
                {selectedNamespace !== 'all' && (
                  <Button variant="outlined" size="small" onClick={() => setSelectedNamespace('all')}>
                    Switch to All Namespaces
                  </Button>
                )}
              </Box>
            </Box>
          )}

          {/* TRANSFORMED CANVAS LAYER */}
          <div
            style={{
              transform: `translate(${transform.x}px, ${transform.y}px) scale(${transform.k})`,
              transformOrigin: '0 0',
              position: 'absolute',
              top: 0,
              left: 0,
              width: '100%',
              height: '100%',
              pointerEvents: 'none',
            }}
          >
            {/* TIERED COLUMN HEADER GUIDES */}
            {layoutMode === 'tiered' &&
              tierGuides.map((guide) => (
                <div
                  key={guide.tier}
                  style={{
                    position: 'absolute',
                    left: `${guide.x}px`,
                    top: '28px',
                    width: `${guide.width}px`,
                    pointerEvents: 'none',
                  }}
                >
                  <Box
                    sx={{
                      px: 1.25,
                      py: 0.6,
                      borderRadius: 1.25,
                      bgcolor: isDark ? 'rgba(30, 41, 59, 0.5)' : 'rgba(226, 232, 240, 0.72)',
                      border: `1px solid ${theme.palette.divider}`,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                    }}
                  >
                    <Typography
                      variant="caption"
                      sx={{
                        fontWeight: 750,
                        fontSize: '0.69rem',
                        letterSpacing: '0.04em',
                        textTransform: 'uppercase',
                        color: 'text.secondary',
                      }}
                    >
                      {guide.label}
                    </Typography>
                    <Typography
                      variant="caption"
                      sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.67rem', color: 'text.disabled', fontWeight: 600 }}
                    >
                      {guide.count}
                    </Typography>
                  </Box>
                </div>
              ))}

            {/* SVG LAYER: NAMESPACE GROUPS + BEZIER EDGES + FOCUSED FLOW */}
            <svg
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                width: bounds.maxX + 600,
                height: bounds.maxY + 600,
                overflow: 'visible',
                pointerEvents: 'none',
              }}
            >
              <defs>
                <marker id="topo-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto-start-reverse">
                  <path d="M 0 1 L 9 5 L 0 9 z" fill={isDark ? '#475569' : '#94a3b8'} />
                </marker>
                <marker id="topo-arrow-active" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M 0 1 L 9 5 L 0 9 z" fill="#38bdf8" />
                </marker>
                <marker id="topo-arrow-warning" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M 0 1 L 9 5 L 0 9 z" fill="#f59e0b" />
                </marker>
                <marker id="topo-arrow-error" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M 0 1 L 9 5 L 0 9 z" fill="#ef4444" />
                </marker>
              </defs>

              {/* Namespace Cluster Bento Boxes */}
              {layoutMode === 'namespace-grid' &&
                namespaceGroups.map((g) => (
                  <g key={g.name}>
                    <rect
                      x={g.x}
                      y={g.y}
                      width={g.width}
                      height={g.height}
                      rx={14}
                      fill={isDark ? 'rgba(15, 23, 42, 0.55)' : 'rgba(241, 245, 249, 0.8)'}
                      stroke={
                        g.status === 'Error'
                          ? 'rgba(239, 68, 68, 0.45)'
                          : g.status === 'Warning'
                          ? 'rgba(245, 158, 11, 0.45)'
                          : theme.palette.divider
                      }
                      strokeWidth={1.4}
                    />
                    <rect
                      x={g.x}
                      y={g.y}
                      width={g.width}
                      height={36}
                      rx={14}
                      fill={isDark ? 'rgba(30, 41, 59, 0.7)' : 'rgba(226, 232, 240, 0.9)'}
                    />
                    <circle cx={g.x + 18} cy={g.y + 18} r={4.5} fill={getTopologyStatusColor(g.status)} />
                    <text
                      x={g.x + 30}
                      y={g.y + 22}
                      fill={isDark ? '#f1f5f9' : '#0f172a'}
                      fontSize={12}
                      fontWeight={700}
                      fontFamily="var(--font-sans), sans-serif"
                    >
                      {g.name}
                    </text>
                    <text
                      x={g.x + g.width - 14}
                      y={g.y + 22}
                      textAnchor="end"
                      fill={isDark ? '#94a3b8' : '#64748b'}
                      fontSize={11}
                      fontWeight={600}
                      fontFamily="var(--font-mono), monospace"
                    >
                      {g.count}
                    </text>
                  </g>
                ))}

              {/* Smooth Cubic Bezier Connections */}
              {layoutEdges.map((edge) => {
                const src = edge.sourceNode;
                const tgt = edge.targetNode;
                const x1 = src.x + src.width;
                const y1 = src.y + src.height / 2;
                const x2 = tgt.x;
                const y2 = tgt.y + tgt.height / 2;
                const dx = Math.max(Math.abs(x2 - x1) * 0.44, 38);
                const pathD = `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;

                const inTracedPath =
                  tracedNodeIds === null ||
                  (tracedNodeIds.has(src.id) && tracedNodeIds.has(tgt.id));

                const isError =
                  edge.status === 'error' ||
                  src.status === 'Error' ||
                  tgt.status === 'Error' ||
                  src.status === 'CrashLoop';
                const isWarning =
                  edge.status === 'warning' ||
                  src.status === 'Warning' ||
                  tgt.status === 'Warning';

                let stroke = isDark ? 'rgba(100, 116, 139, 0.32)' : 'rgba(100, 116, 139, 0.35)';
                let marker = 'url(#topo-arrow)';

                if (inTracedPath && hasActiveFocus) {
                  if (isError) {
                    stroke = '#ef4444';
                    marker = 'url(#topo-arrow-error)';
                  } else if (isWarning) {
                    stroke = '#f59e0b';
                    marker = 'url(#topo-arrow-warning)';
                  } else {
                    stroke = '#38bdf8';
                    marker = 'url(#topo-arrow-active)';
                  }
                } else if (isError) {
                  stroke = 'rgba(239, 68, 68, 0.65)';
                  marker = 'url(#topo-arrow-error)';
                }

                const midX = (x1 + x2) / 2;
                const midY = (y1 + y2) / 2;
                const labelText = edge.label || edge.relation;

                return (
                  <g key={edge.id} opacity={inTracedPath ? 1 : 0.12}>
                    <path
                      d={pathD}
                      fill="none"
                      stroke={stroke}
                      strokeWidth={inTracedPath && hasActiveFocus ? 2.4 : 1.4}
                      strokeDasharray={isError ? '5,4' : undefined}
                      markerEnd={marker}
                    />

                    {/* Show directional flow pulse ONLY on active focused path & non-reduced motion */}
                    {inTracedPath && hasActiveFocus && !prefersReducedMotion && (
                      <circle r="3.2" fill={isError ? '#ef4444' : isWarning ? '#f59e0b' : '#38bdf8'}>
                        <animateMotion dur="2s" repeatCount="indefinite" path={pathD} />
                      </circle>
                    )}

                    {/* Edge protocol/port label shown cleanly on focused trace */}
                    {inTracedPath && hasActiveFocus && labelText && (
                      <g transform={`translate(${midX}, ${midY})`}>
                        <rect
                          x={-34}
                          y={-10}
                          width={68}
                          height={18}
                          rx={5}
                          fill={isDark ? '#0e131e' : '#ffffff'}
                          stroke={stroke}
                          strokeWidth={1}
                        />
                        <text
                          x={0}
                          y={2.5}
                          textAnchor="middle"
                          fill={isDark ? '#e2e8f0' : '#1e293b'}
                          fontSize={9.5}
                          fontWeight={600}
                          fontFamily="var(--font-mono), monospace"
                        >
                          {labelText.slice(0, 11)}
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}
            </svg>

            {/* HTML INTERACTIVE NODE CARDS */}
            {layoutNodes.map((node) => {
              const isSelected = selectedNodeId === node.id;
              const isHovered = hoveredNodeId === node.id;
              const isInTrace = tracedNodeIds === null || tracedNodeIds.has(node.id);
              const matchesSearch = !searchQuery.trim() || searchMatchedSet.has(node.id);

              const statusColor = getTopologyStatusColor(node.status);
              const kindAccent = getTopologyKindAccent(node.kind);
              const hasReplicaBar =
                typeof node.readyReplicas === 'number' &&
                typeof node.desiredReplicas === 'number' &&
                node.desiredReplicas > 0;
              const replicaPct = hasReplicaBar
                ? Math.min(100, Math.round((node.readyReplicas! / node.desiredReplicas!) * 100))
                : 0;

              return (
                <div
                  key={node.id}
                  role="button"
                  tabIndex={0}
                  aria-pressed={isSelected}
                  aria-label={`${node.kind} ${node.name}, status ${node.status}`}
                  className="interactive-node-element"
                  onClick={() => setSelectedNodeId(node.id)}
                  onMouseEnter={() => setHoveredNodeId(node.id)}
                  onMouseLeave={() => setHoveredNodeId(null)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedNodeId(node.id);
                    }
                  }}
                  style={{
                    position: 'absolute',
                    left: `${node.x}px`,
                    top: `${node.y}px`,
                    width: `${node.width}px`,
                    height: `${node.height}px`,
                    pointerEvents: 'auto',
                    opacity: !matchesSearch ? 0.18 : isInTrace ? 1 : 0.2,
                    transform: isHovered || isSelected ? 'translateY(-1px) scale(1.02)' : 'scale(1)',
                    transition:
                      'transform 160ms cubic-bezier(0.23, 1, 0.32, 1), opacity 160ms cubic-bezier(0.23, 1, 0.32, 1)',
                    zIndex: isSelected ? 30 : isHovered ? 25 : 15,
                    borderRadius: '8px',
                  }}
                >
                  <Paper
                    elevation={0}
                    sx={{
                      width: '100%',
                      height: '100%',
                      px: 1.35,
                      py: 1,
                      boxSizing: 'border-box',
                      borderRadius: 1.75,
                      bgcolor: isDark
                        ? isSelected
                          ? '#151e30'
                          : '#0f1623'
                        : '#ffffff',
                      border: `1.5px solid ${
                        isSelected
                          ? theme.palette.primary.main
                          : node.diagnostic && isIssueStatus(node.status)
                          ? alpha(statusColor, 0.55)
                          : isHovered
                          ? alpha(kindAccent, 0.65)
                          : theme.palette.divider
                      }`,
                      borderLeft: `3.5px solid ${kindAccent}`,
                      boxShadow: isSelected
                        ? `0 0 0 3px ${alpha(theme.palette.primary.main, 0.2)}, 0 12px 24px -8px rgba(0,0,0,0.4)`
                        : isDark
                        ? '0 4px 14px -4px rgba(0,0,0,0.45)'
                        : '0 4px 12px -4px rgba(15,23,42,0.08)',
                      cursor: 'pointer',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                    }}
                  >
                    {/* Top Row: Kind + Diagnostic Alert Icon + Status Indicator */}
                    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 0.75 }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.65, minWidth: 0 }}>
                        {getTopologyKindIcon(node.kind, 15)}
                        <Typography
                          variant="caption"
                          sx={{
                            fontWeight: 750,
                            fontSize: '0.64rem',
                            color: 'text.secondary',
                            textTransform: 'uppercase',
                            letterSpacing: '0.05em',
                          }}
                        >
                          {node.kind}
                        </Typography>
                      </Box>

                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.6 }}>
                        {node.diagnostic && (
                          <Tooltip title={node.diagnostic}>
                            <ErrorOutlineRoundedIcon
                              sx={{ fontSize: 14, color: statusColor }}
                              aria-label={node.diagnostic}
                            />
                          </Tooltip>
                        )}
                        <Tooltip title={`Status: ${node.status}`}>
                          <Box
                            sx={{
                              width: 8,
                              height: 8,
                              borderRadius: '50%',
                              bgcolor: statusColor,
                              boxShadow: `0 0 6px ${alpha(statusColor, 0.7)}`,
                            }}
                          />
                        </Tooltip>
                      </Box>
                    </Box>

                    {/* Middle Row: Resource Name */}
                    <Tooltip title={node.name}>
                      <Typography
                        variant="body2"
                        sx={{
                          fontWeight: 700,
                          fontSize: '0.82rem',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                          color: 'text.primary',
                        }}
                      >
                        {formatMiddleTruncate(node.name, 26)}
                      </Typography>
                    </Tooltip>

                    {/* Bottom Row: Readiness Bar or Telemetry + Namespace */}
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.35 }}>
                      {hasReplicaBar && (
                        <Box
                          sx={{
                            width: '100%',
                            height: 3,
                            borderRadius: 1,
                            bgcolor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)',
                            overflow: 'hidden',
                          }}
                        >
                          <Box
                            sx={{
                              width: `${replicaPct}%`,
                              height: '100%',
                              bgcolor: statusColor,
                              transition: 'width 200ms cubic-bezier(0.23, 1, 0.32, 1)',
                            }}
                          />
                        </Box>
                      )}

                      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 0.75 }}>
                        <Typography
                          variant="caption"
                          sx={{
                            fontSize: '0.67rem',
                            fontFamily: MONO_FONT_FAMILY,
                            color: node.diagnostic && isIssueStatus(node.status) ? statusColor : 'text.secondary',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                            fontWeight: 600,
                          }}
                        >
                          {node.detail || node.ip || '-'}
                        </Typography>

                        {node.namespace && (
                          <Chip
                            size="small"
                            label={node.namespace}
                            sx={{
                              height: 16,
                              fontSize: '0.59rem',
                              fontWeight: 650,
                              borderRadius: 0.75,
                              flexShrink: 0,
                              bgcolor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.05)',
                            }}
                          />
                        )}
                      </Box>
                    </Box>
                  </Paper>
                </div>
              );
            })}
          </div>

          {/* INTERACTIVE RADAR MINIMAP WITH LIVE VIEWPORT FRAME */}
          <Paper
            elevation={0}
            sx={{
              position: 'absolute',
              bottom: 14,
              right: 14,
              width: 168,
              height: 106,
              bgcolor: isDark ? 'rgba(14, 19, 30, 0.9)' : 'rgba(255, 255, 255, 0.92)',
              backdropFilter: 'blur(8px)',
              borderRadius: 1.5,
              border: `1px solid ${theme.palette.divider}`,
              overflow: 'hidden',
              p: 0.5,
              display: { xs: 'none', sm: 'block' },
              zIndex: 10,
            }}
          >
            <svg
              width="100%"
              height="100%"
              viewBox={`${bounds.minX} ${bounds.minY} ${Math.max(bounds.maxX - bounds.minX, 1)} ${Math.max(bounds.maxY - bounds.minY, 1)}`}
              onClick={handleMinimapClick}
              style={{ cursor: 'crosshair', display: 'block' }}
            >
              {layoutNodes.map((n) => (
                <rect
                  key={n.id}
                  x={n.x}
                  y={n.y}
                  width={n.width}
                  height={n.height}
                  rx={16}
                  fill={getTopologyStatusColor(n.status)}
                  opacity={selectedNodeId === n.id ? 1 : 0.68}
                />
              ))}
              {/* Live Viewport Indicator */}
              <rect
                x={minimapViewRect.x}
                y={minimapViewRect.y}
                width={minimapViewRect.width}
                height={minimapViewRect.height}
                fill={alpha(theme.palette.primary.main, 0.08)}
                stroke={theme.palette.primary.main}
                strokeWidth={Math.max((bounds.maxX - bounds.minX) * 0.008, 6)}
                rx={12}
              />
            </svg>
          </Paper>

          {/* CANVAS QUICK HINT BAR (Bottom Left) */}
          <Box
            sx={{
              position: 'absolute',
              bottom: 14,
              left: 14,
              px: 1.25,
              py: 0.55,
              borderRadius: 1.25,
              bgcolor: isDark ? 'rgba(14, 19, 30, 0.85)' : 'rgba(255, 255, 255, 0.88)',
              border: `1px solid ${theme.palette.divider}`,
              display: { xs: 'none', md: 'flex' },
              alignItems: 'center',
              gap: 1.25,
              pointerEvents: 'none',
              zIndex: 10,
            }}
          >
            <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.67rem' }}>
              Click any resource to trace request path & inspect live pods · Drag to pan · Scroll to zoom
            </Typography>
          </Box>
        </Box>

        {/* DOCKED NON-BLOCKING OPERATOR INSPECTOR */}
        {selectedNode && (
          <TopologyInspectorPanel
            node={selectedNode}
            edges={layoutEdges}
            tracedCount={tracedNodeIds?.size || 1}
            onClose={() => setSelectedNodeId(null)}
            onFocusNode={focusNodeOnCanvas}
            onOpenLogs={onOpenLogs}
            onOpenExec={onOpenExec}
            onViewYaml={onViewYaml}
            onScale={onScale}
            onRestart={onRestart}
          />
        )}
      </Box>
    </Box>
  );
}
