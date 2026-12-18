# Context Engineering

**[Open the Context Engineering Template](https://github.com/justin-gpt/context-engineering-template)** · [Interactive walkthrough](https://justingpt.ai/context-layers) · [GTM Agent Lab](../README.md)

What does a routing agent need to know, who can change that information, and when should the agent check it again?

The template lives in its original repository. Use that repository for the setup tools, schemas, sample workspaces, plugins and updates. The exercise below works with the lab alone.

## Choose your starting point

| Goal | Start here |
| --- | --- |
| Give one team a shared set of approved definitions | [Business pattern](https://github.com/justin-gpt/context-engineering-template/blob/main/docs/01-business-pattern.md) |
| Keep policies and data separate across clients | [Consultancy pattern](https://github.com/justin-gpt/context-engineering-template/blob/main/docs/02-consultancy-pattern.md) |
| Configure a first use case | [Setup runbook](https://github.com/justin-gpt/context-engineering-template/blob/main/docs/07-setup-runbook.md) and [contract examples](https://github.com/justin-gpt/context-engineering-template/tree/main/templates/contracts) |

## Try the same referral in two workspaces

From the lab root run `node run.mjs` with Node.js 24 or newer. Open `out/cases.csv` and compare the direct, blanket (`globalCorrection`) and scoped (`scopedOnly`) results for these synthetic leads.

| Case | Fact that matters | Direct | Blanket rule | Scoped rule |
| --- | --- | --- | --- | --- |
| L03 | Workspace A during the approved window | West | Partners | Partners |
| L16 | Workspace B during the same window | West | Partners | West |
| L30 | Workspace A after expiry | West | Partners | West |

A reviewer approved a temporary exception for West partner referrals below 500 employees in workspace A, from day 8 through day 14. Dropping the workspace or end date gives the wrong team an assignment. See the [fixture and exception](../harness/scenarios.mjs) and [policy check](../harness/policy.mjs).

## Write a context contract for your workflow

Copy the table to a private workspace. Start with one action and pair every allowed case with a similar case that must stop or take a different path.

| Question | Example from the lab | Your workflow |
| --- | --- | --- |
| Who owns this definition and when does it expire? | RevOps lead, end of day 14 | ___ |
| Which instruction applies it? | Route only the approved subset of West referrals to Partners | ___ |
| Which fields must be fresh? | Workspace, owner, version, employee count, region and source | ___ |
| What grants permission to write? | The active grant for this workspace and destination | ___ |
| How will you catch a mistake? | Replay L03 beside L16 and L30 and inspect the writes | ___ |

Use the [harness](../harness/README.md) to exercise the rule, the [scorecard](../scorecard/README.md) to verify its effects and the [release record](../methodology/release-record.md) to document who approved a change.
