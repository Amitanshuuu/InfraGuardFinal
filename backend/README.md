# Crowdsourced Civic Issue Reporting Backend

Express.js backend for a crowdsourced civic issue reporting and resolution platform. Provides JWT-based authentication, role-aware issue management, and MongoDB persistence via Mongoose.

## Features

- User registration and login with hashed passwords and JWT tokens
- Citizen issue submissions with geo-tagged metadata
- Admin status updates and issue filtering by status
- Centralized validation and error handling
- Cloudinary-backed image uploads with multipart handling
- Hugging Face-powered automatic issue categorization and severity scoring (Inference Providers API)
- MongoDB connection helper and integration tests with an in-memory database

## Prerequisites

- Node.js 18+
- MongoDB instance (local or hosted)

## Environment & Security

**Important:** Environment variables are intentionally excluded from this repository for security reasons. This project is for code demonstration and academic submission only, not deployment-ready without proper configuration.

To run this project locally:

1. Create a `.env` file based on the provided template:
   ```bash
   cp .env.example .env
   ```

2. Populate the variables with your own credentials:
   ```
   MONGODB_URI=
   JWT_SECRET=
   PORT=4000
   CLOUDINARY_CLOUD_NAME=
   CLOUDINARY_API_KEY=
   CLOUDINARY_API_SECRET=
   CLOUDINARY_UPLOAD_FOLDER=
   HUGGINGFACE_API_KEY=
   ```

**Never commit `.env` files or hardcode credentials in your code.**

## Install Dependencies

```powershell
npm install
```

## Development

```powershell
npm run dev
```

The server listens on `http://localhost:4000` by default.

## API Overview

- `POST /api/auth/register`
- `POST /api/auth/login`
- `POST /api/upload` (auth required, multipart/form-data with `image` field)
- `POST /api/issues` (auth required, auto-categorizes using Hugging Face)
- `GET /api/issues`
- `GET /api/issues/:status`
- `PATCH /api/issues/:id` (admin auth required)
- `GET /api/admin/issues` (admin auth required)
- `PATCH /api/admin/issues/:id/status` (admin auth required)
- `GET /api/admin/analytics` (admin auth required)

Send the JWT token using the `Authorization: Bearer <token>` header.

## Testing

```powershell
npm test
```

Tests run against an in-memory MongoDB instance via `mongodb-memory-server`.
