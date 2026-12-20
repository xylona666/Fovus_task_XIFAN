# Serverless Direct-to-S3 Upload

[![ci](https://github.com/xylona666/Fovus_task_XIFAN/actions/workflows/ci.yml/badge.svg)](https://github.com/xylona666/Fovus_task_XIFAN/actions/workflows/ci.yml)

A React app that uploads files **straight from the browser to Amazon S3** using presigned URLs, then records each upload as a job in DynamoDB. File bytes never pass through a server, so the backend stays small and cheap however large the file is (up to S3's 5 GB single-upload limit).

Built as a take-home assignment for Fovus.

## Architecture
```
                 1. POST /generatePresignedUrl      ┌─────────────────────┐
  React app ───────────────────────────────────────►│ Lambda: presign      │──► signs a PUT URL (5 min)
     │      ◄─── { uploadUrl, key } ─────────────────└─────────────────────┘
     │
     │ 2. PUT file to uploadUrl  ───────────────────► S3 bucket (private, CORS for PUT only)
     │
     │ 3. POST /submitJob { fullName, key }          ┌─────────────────────┐
     └──────────────────────────────────────────────►│ Lambda: submitJob    │──► DynamoDB jobs table
            ◄─── { job: { id, status, … } } ─────────└─────────────────────┘
```

## Design decisions
- **Presigned URLs instead of proxying uploads** — Lambda payloads are capped at 6 MB and billed by time; letting the browser talk to S3 removes both limits.
- **Random key prefix** (`uploads/<uuid>/<name>`) — two people uploading `data.input` never overwrite each other.
- **Least-privilege IAM** — the presign function can only write to the bucket, the job function can only write to the table.
- **Validation on the server**, not only in the browser — file names must end in `.input` and can't contain path characters; job paths must be keys that the presign step created.
- **Private bucket** with public access blocked and a 30-day expiry rule; job rows expire at the same time (DynamoDB TTL), and the table has point-in-time recovery.

## Not done yet
- **No authentication or rate limiting** on the two endpoints — fine for a demo, not for a public deployment (next step: a Cognito or JWT authorizer plus API Gateway throttling).
- **No upload size cap** — a presigned POST policy with `content-length-range` would enforce one.
- **submitJob trusts the key** — it should `HeadObject` the file before saving the job, and accept a client idempotency key so retries can't create duplicates.

## Project layout
```
src/                   React frontend (Create React App)
backend/src/           Lambda handlers: presign.js, submitJob.js
backend/test/          unit tests (node:test) with mocked AWS clients
backend/template.yaml  AWS SAM: S3 bucket, DynamoDB table, HTTP API, both functions
```

## Run it
**Backend** (needs the AWS SAM CLI and AWS credentials)
```bash
cd backend && npm install && npm test
sam build && sam deploy --guided      # set AllowedOrigin to your frontend's origin; prints ApiUrl
cd ..
```
**Frontend**
```bash
cp .env.example .env                  # ApiUrl + /generatePresignedUrl and ApiUrl + /submitJob
npm install && npm start              # http://localhost:3000
```

## Problems I hit
- **The file picker greyed out every file.** `accept=".input"` isn't a MIME type, so some browsers matched nothing. I removed it and check the extension on submit (and on the server) instead.
- **Uploads failed with a CORS error.** S3 rejects a browser `PUT` unless the bucket has a CORS rule for that origin and method; the template now adds it.

## Tech stack
React · AWS Lambda (Node.js 20) · API Gateway (HTTP API) · Amazon S3 · DynamoDB · AWS SAM · GitHub Actions
