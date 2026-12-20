# Verified ARL jobs with the Vercel AI SDK

This example gives an AI SDK agent tools to read a provider's verified ARL record, open and fund a
committee-verified job, submit the deliverable, poll for the committee verdict a bounded number of
times, and read the finalized receipt. The provider-record tool comes from
[`arl-ai-sdk`](../../docs/ai-sdk.md); the other tools wrap the same workflow used by the offline
demo and tests.

## Install

Use Node.js 22.18 or newer. From the repository root, install dependencies:

```sh
npm install
```

The example pins `ai` to `7.1.1` and pins the ARL SDK packages it uses.

## Run the offline demo

From the repository root:

```sh
npm run demo -w @arl/ai-sdk-verified-job
```

The demo constructs real AI SDK tool objects and invokes them against an in-memory fake client.
It makes no model call, API request, RPC call, transaction, or real-time sleep, and needs no API key
or wallet.

## Run the tests

```sh
npm test -w @arl/ai-sdk-verified-job
```

The tests execute the real AI SDK tool objects against the fake client, including the provider
record tool from `arl-ai-sdk`. The repository's existing CI runs these tests through `npm test`.

## Connect a wallet (opt-in)

The live adapter uses `arl-protocol-sdk` on Base Mainnet and the public ARL Agent API. To wire it
into an application, create `SdkArlClient` with separate client and provider private keys, the hash
of the verification spec, a validator committee and its threshold. Pass the provider agent ID to
`openAndFundJob`. Its `specUri` must serve that same immutable `arl-reexec/1` document.
The client wallet opens and funds the job; the provider wallet approves the committee and submits
only after enough validators accept. The adapter bounds that acceptance wait to 30 minutes by
default. Treat the job terms, spec hash, committee and keys as trusted configuration, and keep
private keys in a secret manager. The bounded verdict and finalized receipt are read from the
Agent API; those reads need no API key.

For the read-only ARL tools and their `arlTools()` options, see [ARL tools for the AI SDK](../../docs/ai-sdk.md).
