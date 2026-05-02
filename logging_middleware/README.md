# Logging Middleware

Reusable logger client for posting logs to the evaluation logging API.

## API

`log(stack, level, pkg, message)`

- stack: backend | frontend
- level: debug | info | warn | error | fatal
- pkg: one of allowed package names
- message: string

The module validates all fields and sends logs with bearer token authentication.
