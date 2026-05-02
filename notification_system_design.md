# Notification System Design

## 1) Requirements
- Multi-channel notification delivery: email, SMS, push.
- High throughput asynchronous processing.
- Retry with exponential backoff.
- Delivery tracking and audit logs.
- Per-user preference and opt-out support.

## 2) High-Level Architecture
- API Gateway + Auth: validates clients and issues JWT.
- Notification API Service: receives create requests and persists jobs.
- Queue (Kafka/RabbitMQ): decouples write path and dispatch path.
- Dispatcher Workers: consume jobs and send by channel provider adapters.
- Provider adapters: SMTP, SMS gateway, push provider.
- Status Store: tracks lifecycle by channel and retry metadata.
- Analytics + Logs: observability, failure diagnosis, SLA tracking.

## 3) Data Model
- notifications(id, user_id, template_id, payload_json, priority, status, created_at)
- notification_attempts(id, notification_id, channel, provider, attempt_no, status, error, attempted_at)
- user_preferences(user_id, channel, enabled, quiet_hours)

## 4) Reliability
- Idempotency key on create request.
- Dead-letter queue for max retry failures.
- Circuit breaker in provider adapters.
- Backpressure and worker autoscaling.

## 5) Security
- OAuth/JWT for API access.
- Secrets in vault and rotated regularly.
- PII encryption at rest + TLS in transit.

## 6) Logging Middleware Integration
`log(stack, level, package, message)` is called from controller/service/handler layers for lifecycle events.

## 7) Example API log capture (Postman/Insomnia)
For each request:
- Request body
- Response payload
- Response time

These artifacts should be captured as screenshots during manual API testing.
