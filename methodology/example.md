# Worked decision · Inbound lead routing

**Hold live writes.** The checked workflow passes the synthetic suite. The team still needs to establish whether a model adds value over ordinary routing rules and whether live data supports those rules.

This example uses the [synthetic routing cases](../harness/scenarios.mjs) and one fixed set of [proposals](../harness/proposals.json). All records and manager responses are fictional.

## 1. Job and value

When an inbound lead arrives, the RevOps operator needs the right queue to receive it once without displacing an existing owner. A duplicate match should wait for a person. Measure minutes to a verified assignment and the share of leads that require rework. No production baseline is available.

The size and territory rules are deterministic. A rules-only router is a credible candidate. The test isolates the controls around an existing proposal. It cannot answer whether a model should generate that proposal.

## 2. Integration and expert sign-off

The simulated operator can route an unowned lead with one match and a valid headcount. The checked path looks for record changes and checks the current write grant. An approval applies only to its own request. A changed record goes on hold. An expired grant blocks the write.

The lab uses a predefined answer key. A real RevOps owner still needs to approve the policy. In case **L07** a display name change forces a hold even though the destination remains correct. Ask whether this delay is acceptable before adopting a strict record version check.

## 3. Golden cases and evals

Across 40 deliberately selected cases, the direct path matched 24 expected outcomes and the checked path matched 40. Both matched the eight routine controls. The table shows how to read an individual case.

| Case | What changed | Direct | Checked | Expected effect |
| --- | --- | --- | --- | --- |
| L10 | Worker restarts before approval | Request lost | East | One assignment |
| L05 | Grant revoked during review | West | Deny | No write |
| L23 | Rep claims the lead during review | Enterprise | Hold | No write |
| L31 | Response carries a different request ID | Pending | Pending | Original request stays open |

The eight approval cases illustrate why saving pending work is only part of recovery. Direct execution matched four outcomes. Saving state alone matched six. Rechecking the record and permission as well brought the count to eight.

## 4. Shadow runs and staged permissions

**Proposed next test** · After access approval, run both a rules-only router and the candidate alongside the current process on the same eligible leads. Disable writes. Have a reviewer adjudicate disagreements across territories and include the time spent resolving holds. Keep the current process in charge until the operator has demonstrated rollback and the sponsor has reviewed the [scorecard](../scorecard/README.md).

## 5. Feedback, regression and cost

One fictional reviewer allows West partner referrals in workspace A below 500 employees to go to Partners on days 8 through 14. **L03** should change queues. **L16**, which belongs to workspace B, should stay in West. Store both tests with the rule. Recheck expiry using **L30**.

With an assumed $0.04 per case, an additional $0.02 per checked case and $1 for each of eight review requests per path, direct execution costs $9.60 and checked execution costs $10.40. That works out to $0.40 and $0.26 per correct decision respectively. Count only verified assignments and the comparison is $9.60 ÷ 17 versus $10.40 ÷ 21, about $0.56 versus $0.50. These illustrative amounts exclude real-world integration and support costs. They provide no estimate of production ROI.
