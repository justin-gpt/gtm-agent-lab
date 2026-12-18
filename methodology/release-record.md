# Release decision for one workflow

Create a private copy for each proposed change in authority. A blank or disputed requirement stays open. Record a decision even when the answer is to wait.

**Workflow** ___ · **Release** ___ · **Date** ___ · **Decision owner** ___

**Current scope** ___ · **Requested action, segment and limit** ___ · **Out of scope** ___

**Job and business target** ___ · **Baseline period and source** ___ · **Workshop record** ___

## Agree on the bar before the test

Specify the eligible population, time window, minimum sample by segment and who resolves disagreements. Record counts alongside percentages. A blocked violation and an undetected violation have different consequences.

| Measure | Definition, threshold and stop condition | Current process | Candidate | Evidence and owner |
| --- | --- | --- | --- | --- |
| Correct decisions and permitted side effects | ___ | ___ | ___ | ___ |
| Unauthorized or duplicate writes | ___ | ___ | ___ | ___ |
| Cases with a complete decision and tool trace | ___ | ___ | ___ | ___ |
| Known faults detected and correctly contained | ___ | ___ | ___ | ___ |
| Interrupted requests recovered and time to recovery | ___ | ___ | ___ | ___ |
| Completed business outcomes and cycle time | ___ | ___ | ___ | ___ |
| Net cost per verified outcome | ___ | ___ | ___ | ___ |

Expert approving labels and thresholds ___ · System owner confirming access ___ · Additional approvers required ___

## Freeze the comparison

Record immutable version identifiers or digests. Keep actual inputs and restricted traces in an approved workspace.

| Evidence | Version or reference |
| --- | --- |
| Model, settings, instructions and tool contracts | ___ |
| Business rules, corrections and permission policy | ___ |
| Case set, label review, split and exclusions | ___ |
| Grader, executable, reference run and candidate run | ___ |
| Known failures and differences between test and production | ___ |

Freeze the set used for comparison. Put newly discovered cases in the next version. When labels change, grade both paths again against that version. Track results on unseen cases separately.

## Choose the smallest next permission

| Stage | Allowed behavior | Evidence required before moving on |
| --- | --- | --- |
| Offline | Replay in a sandbox with fictional or approved test data. | Reproducible results, fault tests and documented access boundaries. |
| Shadow | Read only approved inputs in the live environment. Suppress all writes and external sends. | A paired comparison with the incumbent, reviewed discrepancies, cost and latency by segment. |
| Assisted | A human checks each proposed action. Revalidate the approved scope and current record at execution. | Evidence from a limited cohort, a successful rollback drill and trained operators. |
| Limited automation | Permit only named, reversible internal actions within volume and spend limits. Keep customer-facing actions under human review. | Review the scorecard again before adding any new action, workspace or segment. |

**Shadow window and sample rule** ___ · **How writes were disabled and verified** ___

| Paired case reference | Incumbent action | Candidate proposal | Expert decision and reason | Elapsed time, cost and exception |
| --- | --- | --- | --- | --- |
| ___ | ___ | ___ | ___ | ___ |

**Rollback drill** · Trigger ___ · On-call owner ___ · Last approved version ___ · Maximum recovery time ___

1. Disable new writes and return incoming work to the previous owner or queue.
2. Inspect pending approvals and reconcile completed writes against destination records before retrying anything.
3. Restore the prior policy and release. Recheck permissions and confirm the affected records with the operator.
4. Record elapsed recovery time, remaining exceptions and the person authorized to resume.

**Drill result and unresolved risk** ___ · **Operator walkthrough and runbook** ___

## Record the decision

☐ Advance one stage ☐ Hold ☐ Roll back ☐ Retire

Reason and evidence ___ · Authorized scope ___ · Daily volume and cost caps ___

Decision owner and date ___ · Sponsor ___ · Expert ___ · Other sign-offs ___ · Next review ___

## Maintain the release

**Operating owner** ___ · **Backup** ___ · **Review cadence and sample rule** ___ · **Alert destination** ___

| Correction and cause | Scope, approval and expiry | Matching case and near miss | Updated rule and procedure | Regression result and release |
| --- | --- | --- | --- | --- |
| ___ | ___ | ___ | ___ | ___ |

Record the period and currency. Include the cost of failed attempts and retries once. Split measured charges from assumptions.

| Release and period | Model and tools | Runtime and allocated operations | Review and rework | Documented credits | Verified outcomes | Net cost per verified outcome |
| --- | --- | --- | --- | --- | --- | --- |
| ___ | ___ | ___ | ___ | ___ | ___ | ___ |

Add the first three cost columns, subtract documented credits and divide by the number of verified outcomes. With zero verified outcomes, report the total and mark the unit cost undefined. Show completed assignments separately when a correct decision can also be a hold or refusal.

Run the frozen evaluation after each change to the model, instructions, tools or policy. Reopen the release decision if the scope changes or a stop condition fires.
