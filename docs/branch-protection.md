# GitHub Branch Protection Rules for `main`

To prevent accidental deployments and protect production integrity, configure the following branch protection rule in GitHub:

**Repository URL**: `https://github.com/Melke41/Schoolpay`  
**Location**: **Settings** $\rightarrow$ **Branches** $\rightarrow$ **Add branch protection rule** (or edit existing rule for `main`)

---

## 1. Branch Name Pattern
- **Branch name pattern**: `main`

---

## 2. Protection Settings to Enable (Checked)

### A. Protect Matching Branches
- [x] **Require a pull request before merging**
  - [x] **Require approvals**: Set to at least **1 approval**
  - [x] **Dismiss stale pull request approvals when new commits are pushed**
  - [x] **Require review from Code Owners** (optional if CODEOWNERS is configured)

### B. Required Status Checks
- [x] **Require status checks to pass before merging**
  - [x] **Require branches to be up to date before merging** (ensures testing against latest base)
  - **Status checks that must pass**:
    - `Release Controls` (from `.github/workflows/ci.yml`)
    - `Backend Tests` (from `.github/workflows/ci.yml`)
    - `Frontend Build & TypeScript Check` (from `.github/workflows/ci.yml`)
    - `Docker Build & Trivy Scan` (from `.github/workflows/ci.yml`)
    - `Security Scan` (from `.github/workflows/ci.yml`)
    - `Frontend Dependency Audit` (from `.github/workflows/ci.yml`)

### C. Restrict Pushes & Deletions
- [x] **Do not allow bypassing the above settings** (Enforce for administrators)
- [x] **Restrict who can push to matching branches**
  - Leave list empty or restrict to repository owner, effectively blocking direct `git push origin main`.
- [x] **Do not allow force pushes** (Blocks `git push --force` or `--force-with-lease`)
- [x] **Do not allow deletions** (Prevents deleting the `main` branch)

---

## 3. How This Protects SchoolPay Production
1. **Zero Direct Pushes**: Direct pushes to `main` are rejected by GitHub. All changes must arrive via a Pull Request.
2. **Automated CI Gating**: A Pull Request cannot be merged until all automated tests, TypeScript checks, and Docker builds pass.
3. **Deployment review**. Verify the [release gates](cicd.md#release-evidence-and-manual-gates) for the exact SHA before approval, including manual dispatch and rollback.
4. **Audit Trail**: Every change landing on `main` is linked to a Pull Request with complete conversation history and CI verification.
