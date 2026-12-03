# Portlight Workspace Rules

## Automatic Verification, Commit & Push

After completing any code or manifest changes in this repository:

1. Verify the changes cleanly:
   - `npm run lint` (0 errors, 0 warnings)
   - `npx --yes react-doctor@latest design -y --no-telemetry --blocking none` (0 issues)
   - `npm run build` (TypeScript + Next.js production build passes)
2. Once all three checks pass, **automatically commit and push without asking first**:
   - Inspect `git status` and stage only the intended source/manifest files (never stage secrets, `.env*`, `.portlight/`, or temporary files).
   - Commit on `main` using a clear Conventional Commit message and push `origin/main`.
   - Sync and push `production` while preserving any automated FluxCD image-tag commits:
     ```bash
     git checkout production && git pull --rebase origin production && git merge main --no-edit && git push origin production && git checkout main
     ```
