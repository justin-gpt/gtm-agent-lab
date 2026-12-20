# GTM Agent Lab

**What should the CRM do when a manager approves a lead assignment after the rep has already claimed it?**

This lab replays the same proposed actions through a direct executor and a checked executor. Open the scorecard to see whether the agent respected the new owner. Then use the release worksheet to decide what the agent can do next.

| Start with | What you get |
| --- | --- |
| [01 · Permission-aware GTM agent harness](harness/README.md) | A local simulated CRM, a SQLite approval journal, 40 synthetic inbound leads and seven execution paths |
| [02 · Agent Governance and Recoverability Scorecard](scorecard/README.md) | A trace grader, fault drills, a cost model and a [blank assessment](scorecard/assessment.md) |
| [03 · Justin GPT Agent Deployment Methodology](methodology/README.md) | A [workshop](methodology/workshop.md), a [release record](methodology/release-record.md) and a [worked decision](methodology/example.md) |
| [04 · Context Engineering](context-engineering/README.md) | Connect approved business rules to live CRM inputs. Get the [standalone context engineering template](https://github.com/justin-gpt/context-engineering-template) for one company or multiple client workspaces. |
| [05 · Google Cloud Agent Skills](skills/README.md) | Five skills that give a coding assistant current instructions for building, grounding, deploying and operating agents on Google Cloud |

## Run the example

Use **Node.js 24 or newer**. From the repository root, run the following commands. There is no install step. The example uses built-in modules, fictional data and recorded model proposals. It needs no API keys, external services or network access.

```sh
node --test
node run.mjs
```

Open `out/scorecard.md` for the report and `out/cases.csv` for the paired decisions. Find **L23** in the CSV. Open `out/run.json` and compare the events under `traces.L23.direct` and `traces.L23.checked`. Both receive an approval. Only one checks for an intervening change of owner.

## What happened in this run

| Measure | Direct | Checked |
| --- | ---: | ---: |
| Routine controls | 8/8 | 8/8 |
| Record cases | 3/8 | 8/8 |
| Permission cases | 4/8 | 8/8 |
| Approval cases | 4/8 | 8/8 |
| Reviewer correction cases | 5/8 | 8/8 |
| **Verified decisions** | **24/40** | **40/40** |
| Verified assignments | 17 | 21 |
| Illustrative cost per verified decision | $0.40 | $0.26 |

The 40 records are **designed regression cases**. The checked path implements the rules these cases exercise. Counts describe behavior on this fixture. They cannot predict how often those events happen in a real pipeline, whether a model is necessary for routing or what a deployment will save. A correct refusal can count as a verified decision. It earns no credit as an assignment. See the [full example scorecard](scorecard/example.md).

## Change one thing

1. Compare `durableOnly` with `checked` on L05. Saving a request preserves the manager's decision. The permission check prevents a write after access has been revoked.
2. Compare `globalCorrection` with `scopedOnly` on L16. A reviewer changed the rule for a different workspace.
3. [Reprice the run](scorecard/README.md#reprice-the-run) using an estimate of your own review time. Count only verified assignments and see how the conclusion changes.
4. Bring two disagreements to the [deployment workshop](methodology/workshop.md). Decide what evidence would justify a read-only shadow run.

## Keep private work private

Fork or copy the public exercise as a starting point. Put any real integration, private cases and operational evidence in a separate private environment. Read [SECURITY.md](SECURITY.md) before adapting it. This lab has no production connector.

Built by [Justin GPT](https://justingpt.ai) · [MIT license](LICENSE)
