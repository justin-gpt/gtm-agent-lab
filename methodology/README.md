# Justin GPT Agent Deployment Methodology

**What is the next action this agent should be allowed to take, and what evidence would change that decision?**

A routing agent can pick the right queue and still overwrite a rep's work. Use these five decisions to take one job from a first walkthrough to a reversible deployment. Each decision applies to a particular workflow, version and scope of authority.

| Start here | What you leave with |
| --- | --- |
| [Run the workshop](workshop.md) | A job worth doing, a baseline and an expert's definition of success |
| [Copy the release record](release-record.md) | One place to capture the test evidence, approvers, rollback and cost for a proposed change |
| [Read the routing example](example.md) | A worked decision explaining why a perfect synthetic run still leaves a release on hold |

Copy the worksheets to a private workspace before filling them in. Keep real records, internal references and access details there. Use fictional examples in public forks.

## What changes in the consulting process

Justin GPT's [AI Pod loop](https://justingpt.ai/ai-pods) pairs an engineer with a domain expert. Its seven steps describe how the team works. The five decisions below describe what evidence the team should carry forward. They fit into the existing work, including the first week.

The comparison uses Abby Sticha's [How Anthropic's engineers turn ideas into AI agents](https://claude.com/resources/articles/how-anthropics-engineers-turn-ideas-into-ai-agents), published December 7, 2026. The step numbers refer to that practitioner guide. This is a comparison of published processes. It does not measure the effectiveness of either practice or describe private engagements.

| Decision | Existing Justin GPT practice | Anthropic steps | Evidence this template adds |
| --- | --- | --- | --- |
| 1. Job and value | Observe the work and rank the friction by business impact. | 1–2, selection and discovery | Show where judgment matters. Price a rules-only alternative against the same baseline. |
| 2. Integration and expert sign-off | Build alongside the operator under existing access controls. | 3–5, architecture and acceptance | Record which identity can perform each action and agree on hard stops before looking at results. |
| 3. Golden cases and evals | Try a small batch, find exceptions and compare outcomes. | 6–8, prototype and evaluation | Freeze inputs, labels and graders. Keep unseen cases separate from examples used to tune the workflow. |
| 4. Shadow runs and staged permissions | Pilot with a small group and widen access in steps. | 9–12, live comparison and launch | Compare proposals with current decisions on the same live cases with writes disabled. Require a rollback drill before the first write. |
| 5. Feedback, regression and cost | Train a named owner and turn corrections into reusable instructions. | 13, upkeep | Log the scope and expiry of a correction. Run its counterexample and track spend per verified outcome by release. |

## The five decisions

### 1. Job and value

Watch the operator complete one case and undo one mistake. Name the trigger, what the operator needs to accomplish and where the result can be checked. Ask what existing rules or software could handle. When all decisions are deterministic, use that simpler path. A sponsor should be able to describe the value of fixing the remaining problem in units the team already tracks.

### 2. Integration and expert sign-off

Follow the [context layers](https://justingpt.ai/context-layers) from approved guidance through the workflow to live records. Identify which fields take precedence and what happens when they disagree. Test a permitted action and a refused action in a sandbox. A subject matter expert sets the expected response, including when the correct action is to stop. The system owner confirms the access boundary.

### 3. Golden cases and evals

A golden case pairs the information available at decision time with an independently reviewed outcome and allowed side effects. Keep later events and answer keys out of the model's input. Include routine work and deliberately difficult cases. Report those groups separately. Use the [harness](../harness/README.md) to replay the same proposals through different controls. To test the model itself, run a separate evaluation on unseen inputs.

### 4. Shadow runs and staged permissions

Shadowing a rep teaches the engineer how the job works. Running a candidate in shadow mode tests what it would have done on that same work. Keep the incumbent process in charge. Have an expert resolve disagreements without assuming the incumbent was right. Advance one permission at a time using the [release record](release-record.md). Preserve [human review for customer-facing actions](https://justingpt.ai/how-we-work).

### 5. Feedback, regression and cost

Ask the operator to demonstrate how to pause the workflow and reconcile unfinished cases. Review exceptions with the expert. Add one positive and one out-of-scope test for each rule change, then rerun the frozen set. Use the [governance and recoverability scorecard](../scorecard/README.md) to revisit risk and cost before expanding. A critical failure stops expansion even when the average improves.
