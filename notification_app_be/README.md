# Notification App Backend

Event-driven notification backend with channels and retry workflow.

## Endpoints
- `POST /notifications` create notification job.
- `GET /notifications/:id` fetch status.
- `POST /notifications/:id/dispatch` simulate dispatch to all channels.

## Run
```bash
npm install
npm run start
```
