# Data boundaries

The public exercise uses synthetic leads and recorded proposals. It has no sign-in, credential loader, network client, telemetry or real CRM integration. Keep it that way when contributing.

- Use a separate private project for live adapters, model credentials, account data, client policies, reviewer notes and traces. Keep secrets in a managed store there.
- Use fictional examples in issues, test cases and pull requests. Remove identifying details from logs and screenshots. Review staged files and history before sharing a fork. The ignore file is a convenience. It cannot protect an already tracked file.
- The local database simulates a trusted approval callback. The demo uses a fixture for permissions and a single worker. A public service needs independently authenticated reviewers, authorization bound to the exact operation, expiry, conditional writes, durable deduplication at the destination, reconciliation and a tested pause procedure.
- Record only the fields needed to reconstruct an action. Restrict retention and access to real traces and logs. Keep filled assessments outside a public checkout.

If a secret is exposed, revoke it at the issuer first. Report a vulnerability privately through the repository owner's [contact page](https://justingpt.ai/about) without sending affected data.
