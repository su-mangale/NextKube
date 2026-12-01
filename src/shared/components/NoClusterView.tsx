'use client';

import React, { useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import {
  Box,
  Typography,
  TextField,
  Button,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Alert,
  CircularProgress,
  IconButton,
  Paper,
  Tooltip,
  Divider,
  useTheme,
} from '@mui/material';
import CloudUploadIcon from '@mui/icons-material/CloudUpload';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import ErrorIcon from '@mui/icons-material/Error';
import HubIcon from '@mui/icons-material/Hub';
import NetworkCheckIcon from '@mui/icons-material/NetworkCheck';
import LogoutIcon from '@mui/icons-material/Logout';
import SettingsIcon from '@mui/icons-material/Settings';
import LightModeOutlinedIcon from '@mui/icons-material/LightModeOutlined';
import DarkModeOutlinedIcon from '@mui/icons-material/DarkModeOutlined';
import InsertDriveFileOutlinedIcon from '@mui/icons-material/InsertDriveFileOutlined';
import jsyaml from 'js-yaml';
import { useQueryClient } from '@tanstack/react-query';
import { AttachedClusterPayload, ClusterConnectionTestResult } from '../types/fleet.types';
import { useCluster, type ClusterInfo } from '../context/cluster-context';
import { useColorMode } from '../theme/theme-registry';
import { logout } from '../hooks/use-auth';
import { EASE_OUT, MONO_FONT_FAMILY } from '../theme/theme';
import { StatusBadge } from './StatusBadge';
import { connectClusterRequest, testClusterConnectionRequest } from '../utils/cluster-api';

export function NoClusterView() {
  const router = useRouter();
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  const { toggleColorMode } = useColorMode();
  const queryClient = useQueryClient();
  const { attachCluster, setActiveClusterId } = useCluster();

  const [clusterName, setClusterName] = useState('');
  const [provider, setProvider] = useState<'GCP' | 'AWS' | 'Azure' | 'Baremetal' | 'Kind' | 'Minikube' | 'OpenShift' | 'Custom'>('Custom');

  const [kubeconfigRaw, setKubeconfigRaw] = useState('');
  const [selectedContext, setSelectedContext] = useState('');
  const [parsedContexts, setParsedContexts] = useState<string[]>([]);
  const [kubeconfigFileName, setKubeconfigFileName] = useState<string | null>(null);

  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testResult, setTestResult] = useState<ClusterConnectionTestResult | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [warningMessage, setWarningMessage] = useState<string | null>(null);

  const handleKubeconfigChange = (yamlText: string) => {
    setKubeconfigRaw(yamlText);
    setTestResult(null);
    setErrorMessage(null);

    if (!yamlText.trim()) {
      setParsedContexts([]);
      setSelectedContext('');
      return;
    }

    try {
      const parsed: any = jsyaml.load(yamlText);
      if (parsed && Array.isArray(parsed.contexts)) {
        const contexts = parsed.contexts.map((c: any) => c.name).filter(Boolean);
        setParsedContexts(contexts);
        const currentContext = parsed['current-context'] || contexts[0] || '';
        setSelectedContext(currentContext);

        if (!clusterName && currentContext) {
          setClusterName(currentContext.replace(/[^a-zA-Z0-9-_]/g, '-'));
        }
      }
    } catch {
      // Ignore intermediate YAML typing syntax errors
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setKubeconfigFileName(file.name);
    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      handleKubeconfigChange(content);
    };
    reader.readAsText(file);
  };

  const handleTestConnection = async () => {
    setTesting(true);
    setTestResult(null);
    setErrorMessage(null);
    setWarningMessage(null);

    const payload: Partial<AttachedClusterPayload> = {
      method: 'kubeconfig',
      kubeconfigRaw,
      contextName: selectedContext || undefined,
    };

    try {
      const { ok, data } = await testClusterConnectionRequest(payload);
      setTestResult(data);

      if (!ok || !data.success) {
        setErrorMessage(data.error || 'Connection check failed. Verify cluster connectivity and credentials.');
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Network error executing connection pre-flight check.');
    } finally {
      setTesting(false);
    }
  };

  const handleSaveCluster = async () => {
    if (!clusterName.trim()) {
      setErrorMessage('Cluster name is required.');
      return;
    }

    if (!kubeconfigRaw.trim()) {
      setErrorMessage('Kubeconfig YAML file or text is required.');
      return;
    }

    setSaving(true);
    setErrorMessage(null);
    setWarningMessage(null);

    const payload: AttachedClusterPayload = {
      name: clusterName.trim(),
      provider,
      environment: 'production',
      fleetId: 'default',
      method: 'kubeconfig',
      kubeconfigRaw,
      contextName: selectedContext || undefined,
      version: testResult?.version,
      nodeCount: testResult?.nodeCount,
    };

    try {
      const { ok, data } = await connectClusterRequest(payload);
      if (!ok || !data.success) {
        setErrorMessage(data.error || 'Failed to save cluster to NextKube vault.');
        return;
      }

      if (data.warning) {
        setWarningMessage(data.warning);
      }

      const fallbackCluster = attachCluster(payload);
      const savedCluster = data.cluster || fallbackCluster;
      queryClient.setQueryData<ClusterInfo[]>(['clustersList'], (prev = []) => {
        const filtered = prev.filter((c) => c.id !== savedCluster.id);
        return [...filtered, savedCluster];
      });
      await queryClient.invalidateQueries({ queryKey: ['clustersList'] });

      const targetId = savedCluster.id;
      setActiveClusterId(targetId);
      router.replace(`/clusters/${targetId}`);
    } catch (err: any) {
      setErrorMessage(err.message || 'Error saving cluster to vault.');
    } finally {
      setSaving(false);
    }
  };

  const isFormValid = useMemo(() => {
    return Boolean(clusterName.trim() && kubeconfigRaw.trim());
  }, [clusterName, kubeconfigRaw]);

  return (
    <Box
      sx={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        bgcolor: 'background.default',
        backgroundImage: isDark
          ? 'radial-gradient(ellipse 75% 40% at 50% 0%, rgba(59, 130, 246, 0.09), transparent)'
          : 'radial-gradient(ellipse 75% 40% at 50% 0%, rgba(37, 99, 235, 0.06), transparent)',
      }}
    >
      {/* Top Header */}
      <Box
        component="header"
        sx={{
          py: 1.25,
          px: { xs: 2, sm: 3 },
          bgcolor: isDark ? '#0d1017' : '#ffffff',
          borderBottom: '1px solid',
          borderColor: 'divider',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexShrink: 0,
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
          <Box component="img" src="/icon.svg" alt="NextKube" sx={{ width: 24, height: 24, borderRadius: 0.75 }} />
          <Typography sx={{ fontWeight: 600, fontSize: '0.9rem', letterSpacing: '-0.02em', color: 'text.primary' }}>
            NextKube
          </Typography>
          <StatusBadge label="No cluster connected" tone="warning" />
        </Box>

        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <Tooltip title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}>
            <IconButton
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              onClick={toggleColorMode}
              size="small"
              sx={{
                border: '1px solid',
                borderColor: 'divider',
                borderRadius: 1.5,
                p: 0.7,
                color: 'text.secondary',
                '&:hover': { color: 'text.primary' },
              }}
            >
              {isDark ? <LightModeOutlinedIcon fontSize="small" /> : <DarkModeOutlinedIcon fontSize="small" />}
            </IconButton>
          </Tooltip>

          <Button
            variant="outlined"
            size="small"
            startIcon={<SettingsIcon aria-hidden="true" sx={{ fontSize: '1rem !important' }} />}
            onClick={() => router.push('/settings')}
            sx={{ height: 32, px: 1.5 }}
          >
            Settings
          </Button>

          <Tooltip title="Sign out of NextKube">
            <IconButton
              aria-label="Sign out of NextKube"
              onClick={() => logout()}
              size="small"
              sx={{
                border: '1px solid',
                borderColor: 'divider',
                borderRadius: 1.5,
                p: 0.7,
                color: 'text.secondary',
                '&:hover': { color: 'error.main', borderColor: 'error.main' },
              }}
            >
              <LogoutIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        </Box>
      </Box>

      {/* Main Structured Onboarding Workspace */}
      <Box sx={{ flexGrow: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', p: { xs: 2, md: 4 } }}>
        <Paper
          elevation={0}
          sx={{
            width: '100%',
            maxWidth: 960,
            borderRadius: 2.5,
            bgcolor: 'background.paper',
            border: '1px solid',
            borderColor: isDark ? 'rgba(255, 255, 255, 0.11)' : 'rgba(15, 23, 42, 0.1)',
            boxShadow: isDark
              ? 'inset 0 1px 0 rgba(255, 255, 255, 0.05), 0 24px 60px -12px rgba(0, 0, 0, 0.68)'
              : '0 20px 44px -12px rgba(15, 23, 42, 0.09)',
            overflow: 'hidden',
          }}
        >
          {/* Card Header */}
          <Box
            sx={{
              px: { xs: 2.5, sm: 3.5 },
              py: 2.25,
              borderBottom: '1px solid',
              borderColor: 'divider',
              bgcolor: isDark ? '#0d1017' : '#f9fafc',
              display: 'flex',
              alignItems: 'center',
              gap: 1.5,
            }}
          >
            <Box
              sx={{
                width: 38,
                height: 38,
                borderRadius: 1.75,
                bgcolor: isDark ? 'rgba(59, 130, 246, 0.14)' : 'rgba(37, 99, 235, 0.09)',
                border: '1px solid',
                borderColor: isDark ? 'rgba(59, 130, 246, 0.28)' : 'rgba(37, 99, 235, 0.22)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <HubIcon aria-hidden="true" sx={{ color: 'primary.main', fontSize: 21 }} />
            </Box>
            <Box>
              <Typography variant="h4" sx={{ fontWeight: 600, color: 'text.primary', letterSpacing: '-0.02em' }}>
                Connect a Kubernetes Cluster
              </Typography>
              <Typography variant="body2" sx={{ color: 'text.secondary', mt: 0.2 }}>
                Attach a cluster via <code style={{ fontFamily: MONO_FONT_FAMILY, fontWeight: 600 }}>kubeconfig</code> to inspect workloads, topology, logs, and FluxCD state.
              </Typography>
            </Box>
          </Box>

          {/* Split Body: Config Form + Verification Summary */}
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', md: '1.35fr 0.85fr' },
            }}
          >
            {/* Left Form Section */}
            <Box
              sx={{
                p: { xs: 2.5, sm: 3.5 },
                borderRight: { md: '1px solid' },
                borderBottom: { xs: '1px solid', md: 'none' },
                borderColor: 'divider',
                display: 'flex',
                flexDirection: 'column',
                gap: 2.25,
              }}
            >
              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1.6fr 1fr' }, gap: 2 }}>
                <TextField
                  label="Cluster Name"
                  placeholder="e.g. production-us-east"
                  size="small"
                  required
                  value={clusterName}
                  onChange={(e) => setClusterName(e.target.value)}
                  slotProps={{
                    input: {
                      sx: {
                        bgcolor: isDark ? '#0b0e14' : '#f9fafc',
                      },
                    },
                  }}
                />

                <FormControl size="small">
                  <InputLabel id="provider-select-label">Provider</InputLabel>
                  <Select
                    labelId="provider-select-label"
                    value={provider}
                    label="Provider"
                    onChange={(e) => setProvider(e.target.value as any)}
                    sx={{
                      bgcolor: isDark ? '#0b0e14' : '#f9fafc',
                    }}
                  >
                    <MenuItem value="GCP">GCP (GKE)</MenuItem>
                    <MenuItem value="AWS">AWS (EKS)</MenuItem>
                    <MenuItem value="Azure">Azure (AKS)</MenuItem>
                    <MenuItem value="Kind">KinD</MenuItem>
                    <MenuItem value="Minikube">Minikube</MenuItem>
                    <MenuItem value="Baremetal">Baremetal / K3s</MenuItem>
                    <MenuItem value="OpenShift">OpenShift</MenuItem>
                    <MenuItem value="Custom">Custom / Other</MenuItem>
                  </Select>
                </FormControl>
              </Box>

              {/* File Upload Drop Zone */}
              <Box
                component="label"
                sx={{
                  position: 'relative',
                  p: 2.5,
                  borderRadius: 2,
                  border: '1.5px dashed',
                  borderColor: isDark ? 'rgba(255, 255, 255, 0.16)' : 'rgba(15, 23, 42, 0.18)',
                  bgcolor: isDark ? '#0b0e14' : '#f9fafc',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexDirection: 'column',
                  cursor: 'pointer',
                  transition: `border-color 150ms ${EASE_OUT}, background-color 150ms ${EASE_OUT}`,
                  '&:focus-within': {
                    borderColor: isDark ? 'rgba(238, 241, 246, 0.45)' : 'rgba(15, 23, 42, 0.45)',
                    boxShadow: isDark
                      ? '0 0 0 3px rgba(255, 255, 255, 0.07)'
                      : '0 0 0 3px rgba(15, 23, 42, 0.07)',
                  },
                  '@media (hover: hover) and (pointer: fine)': {
                    '&:hover': {
                      borderColor: isDark ? 'rgba(255, 255, 255, 0.28)' : 'rgba(15, 23, 42, 0.3)',
                      bgcolor: isDark ? 'rgba(255, 255, 255, 0.025)' : '#f1f4f9',
                    },
                  },
                }}
              >
                <Box
                  component="input"
                  type="file"
                  accept=".yaml,.yml,.conf"
                  aria-label="Upload kubeconfig file"
                  onChange={handleFileUpload}
                  sx={{
                    position: 'absolute',
                    width: 1,
                    height: 1,
                    opacity: 0,
                    overflow: 'hidden',
                    pointerEvents: 'none',
                  }}
                />
                {kubeconfigFileName ? (
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, color: 'success.main' }}>
                    <InsertDriveFileOutlinedIcon aria-hidden="true" sx={{ fontSize: 22 }} />
                    <Typography variant="body2" sx={{ fontWeight: 600, fontFamily: MONO_FONT_FAMILY }}>
                      {kubeconfigFileName}
                    </Typography>
                  </Box>
                ) : (
                  <>
                    <CloudUploadIcon aria-hidden="true" sx={{ color: 'text.secondary', fontSize: 28, mb: 0.75 }} />
                    <Typography variant="body2" sx={{ fontWeight: 600, color: 'text.primary', mb: 0.25 }}>
                      Drop .kube/config here or click to browse
                    </Typography>
                  </>
                )}
                <Typography variant="caption" sx={{ color: 'text.secondary', mt: 0.25 }}>
                  Supports .yaml, .yml, and .conf kubeconfig files
                </Typography>
              </Box>

              {parsedContexts.length > 0 && (
                <FormControl size="small" fullWidth>
                  <InputLabel id="context-select-label">
                    Context ({parsedContexts.length} detected)
                  </InputLabel>
                  <Select
                    labelId="context-select-label"
                    value={selectedContext}
                    label={`Context (${parsedContexts.length} detected)`}
                    onChange={(e) => setSelectedContext(e.target.value)}
                    sx={{ bgcolor: isDark ? '#0b0e14' : '#f9fafc' }}
                  >
                    {parsedContexts.map((ctx) => (
                      <MenuItem key={ctx} value={ctx}>
                        {ctx}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              )}

              <Box>
                <Typography
                  component="label"
                  htmlFor="kubeconfig-yaml-input"
                  variant="caption"
                  sx={{ color: 'text.secondary', fontWeight: 500, mb: 0.65, display: 'block' }}
                >
                  Or paste kubeconfig YAML
                </Typography>
                <TextField
                  id="kubeconfig-yaml-input"
                  fullWidth
                  multiline
                  rows={7}
                  placeholder={`apiVersion: v1
kind: Config
clusters:
- cluster:
    server: https://127.0.0.1:6443
    certificate-authority-data: ...
  name: kubernetes
contexts:
- context:
    cluster: kubernetes
    user: admin
  name: default
current-context: default`}
                  value={kubeconfigRaw}
                  onChange={(e) => handleKubeconfigChange(e.target.value)}
                  slotProps={{
                    input: {
                      sx: {
                        fontFamily: MONO_FONT_FAMILY,
                        fontSize: '0.78rem',
                        bgcolor: isDark ? '#0b0e14' : '#f9fafc',
                      },
                    },
                  }}
                />
              </Box>
            </Box>

            {/* Right Summary & Verification Panel */}
            <Box
              sx={{
                p: { xs: 2.5, sm: 3.5 },
                bgcolor: isDark ? 'rgba(13, 16, 23, 0.55)' : '#f9fafc',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: 2.5,
              }}
            >
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <Typography variant="subtitle2" sx={{ fontWeight: 600, color: 'text.primary' }}>
                  Connection summary
                </Typography>

                <Box
                  sx={{
                    p: 1.75,
                    borderRadius: 2,
                    border: '1px solid',
                    borderColor: 'divider',
                    bgcolor: 'background.paper',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 1.25,
                  }}
                >
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Typography variant="caption" color="text.secondary">Cluster name</Typography>
                    <Typography variant="caption" sx={{ fontFamily: MONO_FONT_FAMILY, fontWeight: 600, color: 'text.primary' }}>
                      {clusterName.trim() || '—'}
                    </Typography>
                  </Box>
                  <Divider />
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Typography variant="caption" color="text.secondary">Provider</Typography>
                    <Typography variant="caption" sx={{ fontFamily: MONO_FONT_FAMILY, fontWeight: 600, color: 'text.primary' }}>
                      {provider}
                    </Typography>
                  </Box>
                  <Divider />
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Typography variant="caption" color="text.secondary">Context</Typography>
                    <Typography variant="caption" sx={{ fontFamily: MONO_FONT_FAMILY, fontWeight: 600, color: 'text.primary' }}>
                      {selectedContext || (parsedContexts.length > 0 ? parsedContexts[0] : 'Default')}
                    </Typography>
                  </Box>
                  <Divider />
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Typography variant="caption" color="text.secondary">Kubeconfig</Typography>
                    <StatusBadge
                      label={kubeconfigRaw.trim() ? 'Loaded' : 'Waiting'}
                      tone={kubeconfigRaw.trim() ? 'success' : 'neutral'}
                    />
                  </Box>
                </Box>

                {testResult && (
                  testResult.success ? (
                    <Alert
                      severity="success"
                      icon={<CheckCircleIcon fontSize="inherit" />}
                      sx={{
                        bgcolor: isDark ? 'rgba(16, 185, 129, 0.1)' : '#ecfdf5',
                        color: isDark ? '#34d399' : '#047857',
                        border: '1px solid',
                        borderColor: isDark ? 'rgba(16, 185, 129, 0.25)' : '#a7f3d0',
                        borderRadius: 1.75,
                      }}
                    >
                      <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.75 }}>
                        Pre-flight check passed
                      </Typography>
                      <Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap' }}>
                        {testResult.version && <StatusBadge label={`K8s ${testResult.version}`} tone="success" mono />}
                        {testResult.nodeCount !== undefined && (
                          <StatusBadge label={`${testResult.nodeCount} ${testResult.nodeCount === 1 ? 'node' : 'nodes'}`} tone="success" mono />
                        )}
                        {testResult.latencyMs !== undefined && (
                          <StatusBadge label={`${testResult.latencyMs}ms`} tone="info" mono dot={false} />
                        )}
                      </Box>
                    </Alert>
                  ) : (
                    <Alert
                      severity="error"
                      icon={<ErrorIcon fontSize="inherit" />}
                      sx={{
                        bgcolor: isDark ? 'rgba(239, 68, 68, 0.1)' : '#fef2f2',
                        color: isDark ? '#f87171' : '#b91c1c',
                        border: '1px solid',
                        borderColor: isDark ? 'rgba(239, 68, 68, 0.25)' : '#fecaca',
                        borderRadius: 1.75,
                      }}
                    >
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>
                        Connection failed
                      </Typography>
                      <Typography variant="caption">{testResult.error}</Typography>
                    </Alert>
                  )
                )}

                {warningMessage && (
                  <Alert severity="warning" sx={{ borderRadius: 1.75 }}>
                    {warningMessage}
                  </Alert>
                )}

                {errorMessage && !testResult && (
                  <Alert
                    severity="error"
                    sx={{
                      bgcolor: isDark ? 'rgba(239, 68, 68, 0.1)' : '#fef2f2',
                      color: isDark ? '#f87171' : '#b91c1c',
                      border: '1px solid',
                      borderColor: isDark ? 'rgba(239, 68, 68, 0.25)' : '#fecaca',
                      borderRadius: 1.75,
                    }}
                  >
                    {errorMessage}
                  </Alert>
                )}
              </Box>

              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
                <Button
                  fullWidth
                  variant="outlined"
                  onClick={handleTestConnection}
                  disabled={testing || !isFormValid}
                  startIcon={testing ? <CircularProgress size={15} color="inherit" /> : <NetworkCheckIcon aria-hidden="true" />}
                  sx={{ py: 0.95 }}
                >
                  {testing ? 'Testing connection...' : 'Test connection'}
                </Button>

                <Button
                  fullWidth
                  variant="contained"
                  color="primary"
                  onClick={handleSaveCluster}
                  disabled={saving || !isFormValid}
                  startIcon={saving ? <CircularProgress size={15} color="inherit" /> : <HubIcon aria-hidden="true" />}
                  sx={{ py: 1.05, fontWeight: 600 }}
                >
                  {saving ? 'Connecting...' : 'Connect cluster'}
                </Button>
              </Box>
            </Box>
          </Box>
        </Paper>
      </Box>
    </Box>
  );
}
