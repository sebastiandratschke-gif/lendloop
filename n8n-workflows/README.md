# LendLoop – n8n Workflows

Three directly importable workflows for the LendLoop automation.
**No secrets are hard-coded** – all credentials come from n8n
environment variables (in the Docker setup loaded via `env_file: .env`)
or from n8n credentials.

## Prerequisites

n8n runs via `docker compose up -d` at http://localhost:5678.
The following environment variables must be present in `.env`
(see `.env.example` in the project root):

| Variable                 | Purpose                                           | Required? |
| ------------------------ | ------------------------------------------------- | -------- |
| `N8N_SHARED_HMAC_SECRET` | HMAC secret (identical to Convex)                 | ✅       |
| `CONVEX_SITE_URL`        | Base URL of the Convex HTTP actions               | ✅ (02)  |
| `N8N_NOTIFY_WEBHOOK_URL` | Notification target (email proxy, Slack, custom endpoint) | optional |
| `N8N_ALERT_WEBHOOK_URL`  | Alert target for the error handler (Slack/Teams/…) | optional |

> After changing `.env`, run `docker compose up -d --force-recreate`
> so the container picks up the new values.

## Import

1. Open n8n: http://localhost:5678
2. **Workflows → Import from File** (or “…” top right → Import)
3. Select the desired JSON file, optionally rename it, click **Import**.
4. Open the workflow and flip the active toggle.

## Workflow Overview

| File                          | Purpose                                                                                     |
| ----------------------------- | ------------------------------------------------------------------------------------------- |
| `01_request_notifications.json` | Webhook `POST /webhook/loan-event`: verifies the HMAC-SHA256 signature, responds 200/401, notifies with minimal fields (HTTP endpoint or log). |
| `02_overdue_reminders.json`    | Daily 08:00 Europe/Berlin: fetches overdue loans from Convex (signed GET), writes `loan_overdue` + `reminder_sent` back idempotently (signed POSTs), retry-on-fail enabled. |
| `03_error_handler.json`        | Error workflow: catches failed executions, logs them and optionally reports to an alert endpoint. |

## Testing

- **01:** Production URL: `POST http://localhost:5678/webhook/loan-event`;
  test without activation: `http://localhost:5678/webhook-test/loan-event`
  (create the signature manually, e.g. with the code from the root README).
- **02:** In the workflow editor, trigger the Schedule node manually via
  “Execute workflow” (requires a real `CONVEX_SITE_URL`).
- **03:** In a LendLoop workflow, select the Error Handler under
  Settings → “Error Workflow” and provoke a failure.

## Email Notifications Instead of Webhooks

In workflows 01/02, replace the HTTP node with an email node
(e.g. “Send Email” with an SMTP credential). The required minimal fields
(`toolName`, `eventType`, `status`, period, IDs) are already in the
payload – `borrowerEmail` is provided by the GET endpoint in workflow 02.

