# Portlight ☸️🚀

> **High-Performance Standalone Kubernetes Cluster Operations & Management Console**  
> *Built with Next.js 16 (App Router), React 19, TypeScript, and Material-UI v9.*

[![CI/CD Build](https://github.com/su-mangale/PortLight/actions/workflows/build-portlight.yml/badge.svg)](https://github.com/su-mangale/PortLight/actions/workflows/build-portlight.yml)
[![Docker Image](https://img.shields.io/badge/docker%20image-ghcr.io-blue?logo=docker)](https://github.com/su-mangale/PortLight/pkgs/container/portlight)
[![Next.js](https://img.shields.io/badge/Next.js-16.4-black?logo=next.js)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19.2-61DAFB?logo=react)](https://react.dev/)
[![Kubernetes](https://img.shields.io/badge/Kubernetes-Client%20v2-326CE5?logo=kubernetes)](https://kubernetes.io/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

---

## 📖 What is Portlight?

**Portlight** is an operator-first, modern web console designed to make day-to-day Kubernetes operations fast, visual, and secure. Unlike bloated legacy dashboards that require heavy in-cluster agents and complex ingress setups, Portlight operates as a **zero-dependency standalone engine**:
- It connects directly to your Kubernetes API servers (Kind, Minikube, or cloud-hosted EKS/GKE/AKS).
- Provides live workload telemetry, crash anomaly detection, and interactive container terminal execution right in your browser.
- Encrypts cluster access credentials at rest with **AES-256-GCM**, safeguarding your clusters.

---

## 📸 Visual Showcase

### 1. Secure Operator Authentication Portal
Enterprise login protected by signed JWT session tokens with quick feature overview cards:
![Login Screen](docs/images/07-login-screen.png)

### 2. Cluster Observability & Workload Matrix Dashboard
Real-time visibility into CPU and Memory capacity allocation, node fleet readiness, node capacity heatmap, needs-attention triage queue, cluster health anomaly detection, and collapsible mini-rail sidebar with live resource counts & quick nav filter:
![Cluster Overview](docs/images/01-cluster-overview.png)

### 3. Workload Management, Cozy/Compact Density & Hover-Reveal Actions
Seamless pod inspection with quick status filters (`All`, `Running`, `Issues`), Cozy/Compact table density toggle, and hover-reveal row actions for live logs, interactive terminal exec, AI diagnosis, and pod lifecycle restarts:
![Pods Management](docs/images/02-pods-management.png)

### 4. Real-Time Pod & Workload Logs Streaming
Multi-container log streaming with historical timeframe filters, local browser vs. UTC timezone toggles, live regex search, and instant clipboard export:
![Pod Logs](docs/images/08-pod-logs.png)

### 5. Deployments & Workload Scaling
Inspect replica readiness across your clusters with atomic replica scaling, image updates, and rolling update controls:
![Deployments Management](docs/images/03-deployments-scale.png)

### 6. Multi-Document In-Browser YAML Manifest IDE
Paste, edit, validate, and apply single or multi-document (`---`) Kubernetes YAML and JSON manifests across all resource kinds via Server-Side Apply:
![YAML Manifest Editor](docs/images/05-yaml-manifest-editor.png)

### 7. KubeConsole — Persistent In-Cluster Terminal
Dedicated, persistent in-cluster `kubectl` terminal with background session preservation (minimize & restore), tab auto-completion, quick resource query presets (`Pods`, `Nodes`, `Deployments`, `Services`, `Events`), and instant connection:
![KubeConsole](docs/images/10-kubeconsole.png)

### 8. Interactive Visual Topology & Dependency Graph ("Kubernetes Mind Map")
End-to-end visual dependency and live traffic map connecting Ingresses $\to$ Services $\to$ Workloads $\to$ Pods $\to$ Nodes & Storage:
![Topology Map](docs/images/11-topology-map.png)
- 60FPS fluid canvas with pan, zoom, auto-fit, and minimap radar.
- Flowing animated traffic particles on active routes and pod replica grouping.
- Node Inspector with 1-click Logs, Exec Shell, YAML editor, and scale/restart controls.

### 9. GitOps Studio (FluxCD)
Full visibility and lifecycle control over FluxCD sources (`GitRepositories`, `OCIRepositories`, `Buckets`, `HelmRepositories`), `Kustomizations`, `HelmReleases`, and `ImageAutomations`:
![GitOps Studio](docs/images/12-gitops-studio.png)

### 10. Visual Helm App Store & Package Hub
Comprehensive cloud-native app catalog (`ingress-nginx`, `cert-manager`, `kube-prometheus-stack`, `redis`, `argo-cd`, `ollama`) with visual config forms, `values.yaml` editor, revision history, and 1-click rollback:
![Helm App Store](docs/images/13-helm-app-store.png)

### 11. System Preferences, AI Providers & Customizable Shortcuts
Persistent theme toggling (Dark & Light modes), AI SRE Copilot provider configuration (OpenAI, Gemini, Ollama), user RBAC management, and customizable keyboard shortcuts:
![System Settings](docs/images/06-system-settings.png)

### 12. Interactive In-Pod Container Terminal (Exec Shell) & Replica Scaling
- **In-Pod Exec Shell**: Direct WebSocket terminal execution into any container with multi-session tabs, full-screen mode, and responsive cursor resizing.
- **Interactive Replica Scaling**: Scale Deployments, StatefulSets, and ReplicaSets with RFC 6902 JSON patch guarantees.

### 13. Portlight AI SRE Copilot & Root-Cause Analysis (RCA)
1-click SRE diagnosis for failing or crashing pods (`CrashLoopBackOff`, `OOMKilled`, `ImagePullBackOff`, `Pending`):
- Correlates termination exit codes, Kubernetes warning events, and container log crash dumps.
- Generates concrete, dry-run validated YAML remediation patches with visual diff preview and 1-click **"Apply Remediation Patch"** with audit trail logging.

### 14. Universal Command Palette Omnibar (`Ctrl+K` / `Cmd+K`)
Sub-50ms keyboard-driven command center to jump across clusters, namespaces, resources, and tools without touching the mouse.

### 15. In-Browser Port-Forwarding Manager & Microservice Tunnel
Direct TCP & HTTP forwarding into private pods and services (`localhost:<port>`) with live connection telemetry and 1-click **"Open Browser"** launch.

### 16. Visual YAML Diff & Historical Change Timeline ("GitOps Time Machine")
Interactive revision timeline, split/unified diff views, metadata noise sanitization, `.patch` export, and 1-click rollback.

### 17. ConfigMap & Secret Drift Detector & Security CIS Audit
- **Drift Detector**: Identifies pods running stale ConfigMaps/Secrets and triggers 1-click zero-downtime rolling syncs.
- **Security & CIS Audit**: Scans workloads and RBAC posture for privileged containers, missing resource limits, and cluster-admin risks.

---

## 🏗️ How Portlight Works

Portlight combines a server-rendered Next.js frontend with an intelligent backend proxy that interfaces directly with your Kubernetes API servers and container runtimes.

```mermaid
flowchart TD
    subgraph Browser["Operator Browser"]
        Dashboard["Portlight Web Console (Next.js 16 / React 19)"]
        Dock["Floating ActionDock (Shell, YAML, Settings)"]
        Terminal["Xterm.js Canvas Shell"]
    end

    subgraph Server["Portlight Standalone Container"]
        AuthMiddleware["JWT Session Middleware"]
        ClusterVault["AES-256-GCM Vault (.portlight)"]
        K8sEngine["@kubernetes/client-node Engine"]
        WSServer["WebSocket Terminal Multiplexer (node-pty)"]
    end

    subgraph Cluster["Kubernetes Control Plane"]
        APIServer["kube-apiserver"]
        Workloads["Pods / Deployments / StatefulSets"]
        KubeExec["SPDY / WebSocket Container Exec"]
    end

    Dashboard -->|HTTPS / REST| AuthMiddleware
    AuthMiddleware --> K8sEngine
    K8sEngine --> ClusterVault
    K8sEngine -->|RFC 6902 JSON Patch| APIServer
    APIServer --> Workloads

    Terminal -->|WSS / Interactive Terminal| WSServer
    WSServer -->|Container Exec| KubeExec
```

---

## 📚 Detailed Documentation

Explore dedicated, in-depth documentation in the [`docs/`](docs/) directory:

| Section | Document | Description |
|---|---|---|
| **Architecture** | [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | High-level system design, data flow diagrams, request lifecycles, and technical decisions. |
| **Features** | [docs/FEATURES.md](docs/FEATURES.md) | Comprehensive walkthrough of all 17+ resource types, logs streaming, and workload controls. |
| **Getting Started** | [docs/GETTING_STARTED.md](docs/GETTING_STARTED.md) | Step-by-step installation, local development guide, environment variables, and Kind/Minikube setup. |
| **Docker & Deployment** | [docs/DOCKER_AND_DEPLOYMENT.md](docs/DOCKER_AND_DEPLOYMENT.md) | Multi-stage Docker builds, GitHub Actions CI/CD workflows, FluxCD GitOps tagging, and K8s manifests. |
| **Security & RBAC** | [docs/SECURITY_AND_RBAC.md](docs/SECURITY_AND_RBAC.md) | AES-256-GCM encryption, JWT sessions, role privileges, and automated audit trails. |

---

## ⚡ Quick Start

### 1. Run with Node.js
```bash
# Clone the repository
git clone https://github.com/su-mangale/PortLight.git
cd Portlight

# Install dependencies
npm install

# Start development server
npm run dev
```

### 2. Run with Docker
```bash
# Run latest pre-built container from GitHub Container Registry
docker run -d --name portlight \
  -p 3000:3000 \
  -v portlight-vault:/app/.portlight \
  -e PORTLIGHT_AUTH_SECRET="$(openssl rand -hex 16)" \
  -e PORTLIGHT_ENCRYPTION_KEY="$(openssl rand -hex 16)" \
  ghcr.io/su-mangale/portlight:latest
```

> [!IMPORTANT]
> **Why are `PORTLIGHT_AUTH_SECRET` and `PORTLIGHT_ENCRYPTION_KEY` needed on Docker?**
> - **`PORTLIGHT_AUTH_SECRET`**: Signs and verifies HMAC-SHA256 operator JWT session cookies (`portlight_session`). Setting a unique key prevents forged session tokens and keeps operators logged in across container restarts.
> - **`PORTLIGHT_ENCRYPTION_KEY`**: Master key for AES-256-GCM encryption of attached cluster credentials (kubeconfigs and bearer tokens) stored in `.portlight/clusters.json`. A persistent key ensures the container can decrypt your saved cluster credentials across updates and volume mounts.
> - **Production Hardening**: Overriding the development fallback secrets ensures that no public default keys from the open-source repository can decrypt your vault or forge admin sessions.

Open [http://localhost:3000](http://localhost:3000) and log in with operator username `admin`.

---

## 🛠️ Tech Stack

- **Framework**: [Next.js 16](https://nextjs.org/) (Turbopack, App Router, Standalone output)
- **Library**: [React 19](https://react.dev/)
- **UI Components**: [Material-UI v9 (MUI)](https://mui.com/) & [Emotion](https://emotion.sh/)
- **State & Data Sync**: [TanStack React Query v5](https://tanstack.com/query/latest)
- **Terminal Emulator**: [Xterm.js v6](https://xtermjs.org/) with `@xterm/addon-fit`
- **Native Terminal PTY**: [node-pty](https://github.com/microsoft/node-pty)
- **Kubernetes Client**: [@kubernetes/client-node v2](https://github.com/kubernetes-client/javascript)
- **Security & Crypto**: [jose (JWT)](https://github.com/panva/jose) & Node crypto (AES-256-GCM)

---

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.
