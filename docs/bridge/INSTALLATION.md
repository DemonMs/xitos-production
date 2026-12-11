# Installation

## Prerequisites

- Node.js 22 or newer.
- A repository checkout.
- Optional GitHub credentials for dispatch.
- Optional webhook secret.

## Install

```bash
cd bridge
npm test
npm run check
```

No third-party runtime package is required for the MVP.

## Start

```bash
cd bridge
cp .env.example .env
# Edit .env locally. Never commit the result.
node apps/controller/server.js
```

The default port is 4174 and the default bind address is `127.0.0.1`.
