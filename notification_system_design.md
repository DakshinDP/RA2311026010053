# Notification System Design

## Stage 1: API Design
### Headers
- `Authorization: Bearer <token>`
- `Content-Type: application/json`
- `X-Request-ID: <uuid>`

### Endpoints
1. `POST /api/v1/notifications`
```json
{
  "studentId": 1042,
  "type": "Placement",
  "message": "Company drive",
  "priority": 3,
  "channels": ["in_app", "email"]
}
```
Response `202 Accepted`
```json
{ "notificationId": "uuid", "status": "queued" }
```

2. `GET /api/v1/notifications?studentId=1042&unread=true&limit=20&cursor=...`
Response `200 OK` with paginated data.

3. `PATCH /api/v1/notifications/{id}/read`
Response `200 OK`.

4. `GET /api/v1/notifications/stream` (SSE)
- Pushes near real-time notification events.

## Stage 2: Database Design (SQL)
### Tables
- notifications(id PK, student_id, type, priority, message, created_at, is_read)
- notification_delivery(id PK, notification_id FK, channel, status, attempt, last_error, updated_at)
- student_preferences(student_id, channel, enabled, quiet_hours_json)
- outbox_events(id PK, aggregate_id, event_type, payload_json, published_at, status)

### Scalability Strategy
- Partition `notifications` by month.
- Read replicas for inbox reads.
- Message queue for asynchronous fanout.

### Trade-offs
- SQL gives strong consistency and rich query support.
- Requires shard/partition planning for very large scale.

## Stage 3: Query Optimization
Given query:
```sql
SELECT * FROM notifications
WHERE studentID = 1042 AND isRead = false
ORDER BY createdAt DESC;
```

### Issues
- `SELECT *` pulls unnecessary data.
- Without composite index, may scan/sort large rows.

### Improved Query
```sql
SELECT id, type, message, createdAt
FROM notifications
WHERE studentID = $1 AND isRead = false
ORDER BY createdAt DESC
LIMIT $2;
```

### Indexes
```sql
CREATE INDEX idx_notifications_student_unread_created
ON notifications(studentID, isRead, createdAt DESC);

CREATE INDEX idx_notifications_type_created
ON notifications(type, createdAt DESC);
```

Indexing every column is not recommended due to write amplification and storage overhead.

### Placement in last 7 days
```sql
SELECT DISTINCT studentID
FROM notifications
WHERE type = 'Placement'
  AND createdAt >= NOW() - INTERVAL '7 days';
```

## Stage 4: Performance Improvement
- Redis cache for unread list (`student:{id}:unread`) with TTL.
- ETag/If-None-Match to avoid full payload transfer.
- Incremental fetch with `since` token.
- SSE/WebSocket to push updates and reduce repeated DB polling.

Trade-off: higher infra complexity and cache invalidation logic.

## Stage 5: Bulk Notification Redesign
Problem in provided code: serial synchronous workflow; provider failures break batch.

Improved flow:
1. Persist notification + recipient list.
2. Write outbox event in same DB transaction.
3. Publisher sends events to queue.
4. Worker pool dispatches per channel with retries + exponential backoff.
5. Dead-letter queue for terminal failures.

DB and email should not be tightly coupled in one blocking loop; use eventual consistency with outbox pattern.

## Stage 6: Priority Inbox Algorithm
Priority order: Placement > Result > Event, then newest timestamp.

Implementation is available in backend endpoint `GET /priority-inbox?n=5`.
