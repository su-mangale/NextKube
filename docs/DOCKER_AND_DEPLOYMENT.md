# Docker & CI/CD Deployment Guide

Portlight is designed from the ground up for containerized deployment, featuring a multi-stage Alpine Docker build and automated GitHub Actions CI/CD with GitOps FluxCD tagging.

---

## 🐳 Production Docker Build

The Portlight [Dockerfile](file:///Users/mangale/Downloads/github/Portlight/Dockerfile) leverages a 3-stage build to produce a compact, production-ready runner image:

1. **`base`**: Node 24 Alpine with `libc6-compat` for musl compatibility.
2. **`deps`**: Installs build essentials (`python3 make g++`) required for native `node-pty` compilation and runs `npm ci`.
3. **`builder`**: Compiles the Next.js standalone application with Turbopack and copies static assets.
4. **`runner`**: Minimal unprivileged runtime running as non-root `nextjs` user.

### Building Locally

```bash
docker build -t portlight:latest .
```

### Running Locally

```bash
docker run -d --name portlight \
  -p 3000:3000 \
  -v portlight-vault:/app/.portlight \
  -e PORTLIGHT_AUTH_SECRET="$(openssl rand -hex 16)" \
  -e PORTLIGHT_ENCRYPTION_KEY="$(openssl rand -hex 16)" \
  portlight:latest
```

---

## 🔐 Environment Security Variables (Why They Are Needed on Docker)

When running Portlight in Docker, two environment variables are essential for security and state persistence:

| Variable | Cryptographic Purpose | Minimum Length | Default / Fallback |
|---|---|---|---|
| **`PORTLIGHT_AUTH_SECRET`** | Signs & verifies HMAC-SHA256 (`HS256`) operator session cookies (`portlight_session`). | 32 characters | Hardcoded repo fallback string |
| **`PORTLIGHT_ENCRYPTION_KEY`** | Master key for **AES-256-GCM** encryption of cluster credentials (kubeconfig/tokens) in `.portlight/clusters.json`. | 32 characters | Falls back to `PORTLIGHT_AUTH_SECRET` or repo default |

### Why They Are Critical on Docker

1. **State Persistence Across Container Lifecycles & Restarts**:
   - Portlight stores connected Kubernetes cluster credentials (raw kubeconfigs, Bearer tokens, CA certs) inside `.portlight/clusters.json` on a persistent volume (`-v portlight-vault:/app/.portlight`).
   - Every credential is encrypted with **AES-256-GCM**.
   - If a container is recreated, restarted, or upgraded to a new image version, it **must be provided with the exact same `PORTLIGHT_ENCRYPTION_KEY`** to decrypt and connect to your attached clusters. If this key is missing or changes, the vault cannot decrypt your saved clusters (`Failed to decrypt cluster payload`).

2. **Preventing Exploitation of Public Open-Source Defaults**:
   - In local development, Portlight falls back to built-in development keys.
   - Because Portlight is open source, anyone on the network can see the repository's fallback strings. If you deploy a Docker container without overriding these variables:
     - An attacker could forge a JWT session cookie with `role: "admin"` and gain full control of your clusters.
     - An attacker with access to a backup or volume snapshot of `.portlight/clusters.json` could decrypt all sensitive kubeconfigs and cluster tokens.

3. **Session Continuity Across Deployments**:
   - A consistent `PORTLIGHT_AUTH_SECRET` prevents active operators from having their session cookies invalidated and getting unexpectedly logged out every time the container restarts or scales.

### Docker Compose Example

```yaml
services:
  portlight:
    image: ghcr.io/su-mangale/portlight:latest
    container_name: portlight
    restart: unless-stopped
    ports:
      - "3000:3000"
    volumes:
      - portlight-vault:/app/.portlight
    environment:
      - PORT=3000
      - HOSTNAME=0.0.0.0
      - PORTLIGHT_AUTH_SECRET=${PORTLIGHT_AUTH_SECRET}
      - PORTLIGHT_ENCRYPTION_KEY=${PORTLIGHT_ENCRYPTION_KEY}

volumes:
  portlight-vault:
    driver: local
```

---

## 🚀 GitHub Actions Automated CI/CD Pipeline

The repository includes a reusable GitHub Actions workflow configured in [.github/workflows/build-portlight.yml](file:///Users/mangale/Downloads/github/Portlight/.github/workflows/build-portlight.yml) and [.github/workflows/_reusable-build.yml](file:///Users/mangale/Downloads/github/Portlight/.github/workflows/_reusable-build.yml).

### Workflow Triggers
- **Pushes to `production`**: Automatically initiates quality checks, multi-platform Docker compilation, and pushes images to GitHub Container Registry (`ghcr.io`).
- **Pushes to version tags (`v*`)**: Automatically builds and publishes release images.
- **Pull Requests targeting `production`**: Runs all quality gates and builds the container image to verify compilation without pushing.
- **Manual Trigger**: Can be manually initiated at any time via GitHub Actions `workflow_dispatch`.

```mermaid
flowchart LR
    Push["git push origin production"] --> Trigger["GitHub Actions Trigger"]
    Trigger --> Lint["npm run lint"]
    Trigger --> Types["npx tsc --noEmit"]
    Trigger --> Test["npm test --if-present"]
    
    Lint --> Buildx["Docker Buildx (Multi-Arch)"]
    Types --> Buildx
    Test --> Buildx
    
    Buildx --> Tag["FluxCD Timestamp & SHA Tagging"]
    Tag --> PushGHCR["Push to ghcr.io/<owner>/portlight"]
    PushGHCR --> FluxCD["FluxCD ImageUpdateAutomation"]
```

### Image Tagging Format
Every successful production build publishes image tags formatted for automated GitOps reconcilers:
- **FluxCD Tag**: `<TIMESTAMP>-sha-<7-char-sha>` (e.g. `20261118T055304Z-sha-35ebb3b`)
- **Latest Tag**: `latest` (assigned automatically to the tip of `production`)
- **Semantic Tag**: Corresponds directly to git tags when tags are pushed (`v0.1.1`).

---

## ☸️ In-Cluster Kubernetes Deployment Manifest

To deploy Portlight inside your Kubernetes cluster:

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: portlight
  namespace: portlight-system
  labels:
    app.kubernetes.io/name: portlight
spec:
  replicas: 1
  selector:
    matchLabels:
      app.kubernetes.io/name: portlight
  template:
    metadata:
      labels:
        app.kubernetes.io/name: portlight
    spec:
      containers:
        - name: portlight
          image: ghcr.io/su-mangale/portlight:latest
          imagePullPolicy: IfNotPresent
          ports:
            - containerPort: 3000
              name: http
          env:
            - name: PORT
              value: "3000"
            - name: HOSTNAME
              value: "0.0.0.0"
            - name: PORTLIGHT_AUTH_SECRET
              valueFrom:
                secretKeyRef:
                  name: portlight-secrets
                  key: auth-secret
            - name: PORTLIGHT_ENCRYPTION_KEY
              valueFrom:
                secretKeyRef:
                  name: portlight-secrets
                  key: encryption-key
          resources:
            requests:
              cpu: 100m
              memory: 128Mi
            limits:
              cpu: 500m
              memory: 512Mi
---
apiVersion: v1
kind: Service
metadata:
  name: portlight
  namespace: portlight-system
spec:
  type: ClusterIP
  selector:
    app.kubernetes.io/name: portlight
  ports:
    - name: http
      port: 80
      targetPort: 3000
```
