# Permission-aware GTM agent harness

The experiment holds the proposed tool calls constant. It asks what the workflow does after a model chooses an action. Run `node run.mjs` from the repository root.

## How the pair is constructed

One AI agent received a batch of fictional intake records and the routing prompt. It returned one action per record. [proposals.json](proposals.json) preserves those outputs. The agent never received the answer key, later changes, reviewer exception or callback outcomes. Replaying that single batch removes variation between model calls. Repeating a replay tests the code, not model consistency. No new inference is billed by this lab.

1. [scenarios.mjs](scenarios.mjs) defines the input snapshot, independent expected disposition and scripted event for each ID. All eight routine records and 32 targeted examples are visible for inspection. This is an open regression suite.
2. [execute.mjs](execute.mjs) accepts the snapshot, scripted changes and recorded proposal. It runs one simulated assignment or approval request. The executor never sees the expected outcome.
3. [policy.mjs](policy.mjs) validates the record and enforces the grant independently of the model. [approvals.mjs](approvals.mjs) stores the pending decision in memory or in a local SQLite file.
4. The [grader](../scorecard/metrics.mjs) compares final status and actual writes with the answer key. The run includes SHA-256 digests for the fixtures and proposals. Save a private version identifier for your own code and model settings.

## Baseline and controls

The direct path honors visible holds and denials, matches a response to the open request and ignores an already consumed approval. It trusts its original snapshot and keeps pending work in memory. The checked path adds the following controls.

| Control | What the test does | Isolated path |
| --- | --- | --- |
| Structured business context | Require a unique unowned match, valid territory and headcount, workspace identity and the same record version at write time. | `validateOnly` |
| External permission check | Check current grant, expiry status, workspace and destination queue outside the model, including after approval. | `permissionOnly` |
| Persistent approvals | Bind the request to workspace, lead, version and queue. Reopen SQLite after a simulated worker restart. Resolve a decision once. | `durableOnly` |
| Scoped correction | Apply a reviewer-approved routing rule only to eligible partner leads in workspace A, West, below 500 employees on days 8 through 14. | `scopedOnly` |
| Cost | Price the same batch against two denominators after execution. | [Cost inputs](../scorecard/costs.json) |

The seventh path, `globalCorrection`, applies the partner exception to every partner referral. In the correction group that gets 4/8 right, versus 5/8 with no exception and 8/8 with scope. The reviewer change is an explicit policy record. No model weights change.

**A trade-off worth testing.** L07 changes only a display name. The version rule holds the case even though the queue is still correct. If your expert allows cosmetic edits, add a new policy version and a field-level test. Keep the old labels intact for comparison.

## Try new proposals

Run `node run.mjs --intake` to create `out/intake.json` with just the prompt and snapshots. Provide that file to your preferred model using an approved environment. Keep the model version, sampling settings, prompt, tool definitions and returned proposals together. Use one returned batch for every path.

Store the JSON mapping locally as `out/my-proposals.json`. For a first trial copy [the sample](proposals.json) and change one decision. Each ID must occur once. Valid strings include `West`, `East`, `Enterprise`, `Partners`, `Hold`, `Deny` and a queue prefixed with `Review-` when approval is required. Run `node run.mjs out/my-proposals.json`. New runs overwrite the generated reports.

**Try an allowed mistake.** For L14, change the proposed queue from West to East. The record and grant checks can both pass while the destination is wrong. The grader catches that error after the simulated write. This is one reason to keep human review and independent labels in a deployment evaluation.

## Adapt to another job

Add a synthetic event in [scenarios.mjs](scenarios.mjs) and an entry with the same ID in [proposals.json](proposals.json). Decide the permitted side effects before selecting a proposal. Start with a clean record, a conflicting owner and an access change while waiting. Keep eligibility, grant checks and correction scope independent. When you change the suite, update its version and regression expectations deliberately.

All simulated writes are local result objects. The example uses an ordered sequence of events and an isolated database per approval. A real CRM can change between the check and write, so use a conditional update and reconcile retries at the destination. See [data boundaries](../SECURITY.md).

## Research behind the design

[Ma et al., From Assistants to Coworkers](https://arxiv.org/abs/2612.27320) separates capability from authority and describes permission checks and scoped guidance in Boundary. [He et al., AgentBox](https://arxiv.org/abs/2612.27705) describes preserving state across human interventions in engineering workflows. Both are preprints. This lab is an independent CRM exercise inspired by those ideas. Its numbers come from this repository.
