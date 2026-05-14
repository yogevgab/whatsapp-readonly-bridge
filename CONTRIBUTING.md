# Contributing to whatsapp-readonly-bridge

Thank you for your interest in contributing. Please read this guide before opening a pull request.

## Fork & PR workflow

1. Fork the repository and create a feature branch from `main`.
2. Make your changes, following the conventions below.
3. Open a pull request against `main`. Include a clear description of what changed and why.

## Code style

- TypeScript strict mode (`strict: true` in `tsconfig.json`). All code must pass `npm run typecheck` without errors.
- ESM imports with `.js` extensions (required for NodeNext module resolution).
- No `any` types without an explicit comment explaining why it is unavoidable.
- Format consistently with the existing code (no separate formatter config yet; match surrounding style).

## Test requirements

All pull requests must include tests. Specifically:

- New pipeline stages: unit tests covering the happy path and edge cases (null input, disabled config).
- New API routes: integration tests using `fastify.inject()`.
- New repository functions: integration tests using in-memory SQLite (`createDb(':memory:')`).
- Bug fixes: a regression test that fails before the fix and passes after.

Run `npm test` and ensure all tests pass before submitting.

## No send-message code policy

This project is **read-only by design**. Pull requests that add any capability to send, delete, react to, or otherwise mutate WhatsApp messages will be rejected without review.

This includes:

- Adding `send*` methods to any adapter class or interface.
- Adding POST/PUT/PATCH/DELETE HTTP routes.
- Adding helper functions that construct outbound WhatsApp payloads.

The read-only invariant is enforced at the server level (the `onRoute` hook rejects write-method routes at registration time), but the policy applies to code intent, not just technical enforcement.

## Legal note

By contributing, you agree to license your contribution under the MIT license. You confirm that you have the right to do so and that your contribution does not violate any third-party rights.

This project uses the unofficial WhatsApp Web protocol through Baileys. This may be restricted by WhatsApp's current terms and could put linked accounts at risk. Contributors are responsible for reviewing applicable terms and using accounts they control for development and testing.
