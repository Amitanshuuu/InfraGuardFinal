# Safe GitHub Submission Guide

## ⚠️ Security Checklist

This repository is configured to **never expose sensitive credentials**. Follow this guide carefully to maintain security for your academic submission.

---

## 📋 Pre-Push Verification

### 1. Verify `.gitignore` is Working

Run these commands to confirm environment files are properly excluded:

```powershell
git check-ignore -v backend/.env
git check-ignore -v frontend/.env.local
```

**Expected output:** Each command should show the matching pattern from `.gitignore`.

### 2. Check What Will Be Committed

```powershell
git status
```

**⛔ STOP if you see any of these:**
- `backend/.env`
- `frontend/.env.local`
- `node_modules/`
- `dist/`
- Any file containing actual API keys, JWT secrets, or MongoDB URIs

---

## 🔒 Environment Variables (DO NOT COMMIT)

### Backend Variables (`backend/.env`)
```
MONGODB_URI=<your-mongodb-connection-string>
JWT_SECRET=<your-secret-key>
PORT=4000
CLOUDINARY_CLOUD_NAME=<your-cloudinary-name>
CLOUDINARY_API_KEY=<your-api-key>
CLOUDINARY_API_SECRET=<your-api-secret>
CLOUDINARY_UPLOAD_FOLDER=<optional-folder-name>
HUGGINGFACE_API_KEY=<your-hf-token>
```

### Frontend Variables (`frontend/.env.local`)
```
VITE_API_URL=http://localhost:4000
```

**✅ Safe to commit:** `backend/.env.example` and `frontend/.env.example` (contain only variable names, no values)

**❌ NEVER commit:** `backend/.env` or `frontend/.env.local` (contain actual credentials)

---

## 📦 What's Excluded from Git

The `.gitignore` file prevents these from being tracked:

### Dependencies & Build Artifacts
- `node_modules/` - Package dependencies (install via `npm install`)
- `dist/` - Production builds
- `.vite/` - Vite cache
- `.cache/` - Build cache
- `coverage/` - Test coverage reports

### Sensitive Files
- `.env`, `.env.*` - All environment variable files
- `backend/.env` - Backend secrets
- `frontend/.env`, `frontend/.env.local` - Frontend configs

### Project-Specific
- `uploads/` - User-uploaded files
- `logs/` - Application logs
- `backend/ml/models/` - ML model files
- `backend/ml/data/` - Training data
- `backend/ml/.venv-ml/` - Python virtual environment

### OS Files
- `.DS_Store` - macOS metadata
- `Thumbs.db` - Windows thumbnails
- `.vscode/` - Editor settings

---

## 🚀 Safe Push Workflow

### Step 1: Stage Only Safe Files

```powershell
# From project root
git add .
```

### Step 2: Verify Staging

```powershell
git status
```

**Double-check:** No `.env` files or `node_modules` should appear in "Changes to be committed"

### Step 3: Commit Changes

```powershell
git commit -m "Clean project submission (no env files)"
```

### Step 4: Set Up Remote (First Time Only)

```powershell
git branch -M main
git remote add origin https://github.com/Amitanshuuu/InfraGuardFinal.git
```

### Step 5: Push to GitHub

```powershell
git push -u origin main
```

---

## 🎓 For Evaluators / Contributors

This is an **academic project** for code demonstration purposes. To run locally:

### 1. Clone the Repository

```powershell
git clone https://github.com/Amitanshuuu/InfraGuardFinal.git
cd InfraGuardFinal
```

### 2. Create Environment Files

#### Backend Setup
```powershell
cd backend
copy .env.example .env
# Edit .env and fill in your own credentials
npm install
npm run dev
```

#### Frontend Setup
```powershell
cd frontend
copy .env.example .env.local
# Edit .env.local and set VITE_API_URL
npm install
npm run dev
```

### 3. Required Services

- **MongoDB**: Cloud (MongoDB Atlas) or local instance
- **Cloudinary**: Account for image uploads
- **Hugging Face**: API token for AI categorization

---

## ⚡ Quick Reference

### Verify Files Are Ignored
```powershell
git check-ignore -v backend/.env
git check-ignore -v frontend/.env.local
```

### See What's Staged
```powershell
git status --short
```

### Unstage Everything (if needed)
```powershell
git reset
```

### Check Remote
```powershell
git remote -v
```

---

## 🚨 Security Reminders

1. **Never** upload `.env` files to GitHub
2. **Never** hardcode credentials in source code
3. **Always** run `git status` before committing
4. **Always** use `.env.example` files with placeholders only
5. **Always** add new sensitive files to `.gitignore` immediately

---

## 📧 Notes

- This repository is **not deployment-ready** without configuring environment variables
- The `.env.example` files show required variable names but contain no actual secrets
- Dependencies must be installed via `npm install` (not committed to Git)
- For production deployment, configure environment variables in your hosting platform

---

**Last Updated:** November 2025  
**Project:** InfraGuard - Crowdsourced Civic Issue Reporting Platform
