# ADR 0001: Separate Xitos AI Bridge

## Status

Accepted

## Decision

The AI Bridge is implemented as a separate `bridge/` module.
It does not replace or import the existing Xitos console server.

## Reason

The console must remain available when GitHub or Copilot integration is unavailable.
The bridge requires different lifecycle, credentials and recovery behavior.

## Consequences

- The bridge has its own database and environment.
- The console remains independently testable.
- A future UI integration can be optional and read-only.
