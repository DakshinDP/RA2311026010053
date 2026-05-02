# Vehicle Maintenance Scheduler

Optimization microservice for selecting vehicle maintenance tasks.

## Problem
Given a list of tasks (Duration, Impact) and depot mechanic hours,
choose tasks with total duration <= capacity and maximum impact.

## Endpoints
- `GET /health`
- `GET /schedule/:depotId`
- `GET /schedule`

## Notes
- Uses dynamic programming (0/1 knapsack).
- Fetches input from evaluation APIs `/depots` and `/vehicles`.
- Integrates required logging middleware.
