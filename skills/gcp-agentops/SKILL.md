---
name: gcp-agentops
description: Make a Google Cloud ADK agent production-ready with AgentOps. Covers the four evaluation layers, adk eval and agents-cli eval, CI/CD gates, OpenTelemetry observability, guardrails, Model Armor and least-privilege identity. Use when testing, hardening or monitoring an agent.
license: version 1.0.0
---

# GCP AgentOps

## Purpose

This skill applies the AgentOps section of Google Cloud's "Startup technical guide: AI agents" with today's tooling. The guide's method still stands: evaluate in four layers, automate the path from commit to deploy, observe what the agent does in production, and build security in from the start. The tools it names have been replaced or renamed, and this skill maps each practice to the current one.

## When to Use This Skill

- Writing tests or evals for an ADK agent, or deciding what "good enough to ship" means
- An agent that works in a demo and fails on real inputs
- Setting up CI/CD with evaluation gates
- Adding tracing, logging, cost tracking or prompt-and-response capture
- A security or governance review: identity, guardrails, prompt injection, audit

Agent code belongs to `gcp-adk-agent-builder`. Deployment mechanics belong to `gcp-agent-deployment`. Grounding design belongs to `gcp-agent-grounding-memory`.

**Currency note:** verified in December 2026 against `google-adk` 2.17.1, Agents CLI 1.18.1, adk.dev and the Gemini platform docs. Metric names and flags were read from the installed tools. No evaluation was run against a live model, so confirm metric names with `agents-cli eval metric list` before quoting them.

## READ THIS FIRST

| The guide says | Current |
|---|---|
| Agent Starter Pack provides tests, CI/CD, Terraform and observability | **Agents CLI** does (`agents-cli create`, `eval`, `infra cicd`). Starter Pack was archived in November 2026 |
| `make test` | `uv run pytest tests/unit tests/integration`, and `agents-cli eval run` for evals |
| Vertex AI Gen AI evaluation service | Gen AI evaluation service on the Gemini platform. Agent evaluation is its own docs section |
| Cloud Build `cloudbuild.yaml` pipeline | `agents-cli infra cicd` with GitHub Actions or Cloud Build |
| Cloud Trace integration | OpenTelemetry export with `--otel_to_cloud` to Cloud Trace, Logging and Monitoring |
| Vertex AI Agent Engine | Agent Runtime |
| IAM service account per agent | Agent Identity, a per-agent principal, is the default |

Two eval toolchains exist and their files are not interchangeable:

| | ADK native | Agents CLI |
|---|---|---|
| Run with | `adk eval`, pytest `AgentEvaluator`, the `adk web` Eval tab | `agents-cli eval run` |
| Case files | `*.test.json` or `*.evalset.json` | `tests/eval/datasets/*.json` |
| Config | `test_config.json` | `tests/eval/eval_config.yaml` |
| Strength | Exact tool-trajectory regression tests | Multi-turn judges, thresholds, CI exit codes |

`agents-cli eval` does not read ADK evalset files. Port the cases and keep the originals. Use ADK trajectory tests for deterministic regression checks and Agents CLI evals for quality.

## The four evaluation layers

| Layer | Question | Tooling today |
|---|---|---|
| 1. Component | Do the non-LLM parts work? | pytest on tool functions, parsers and API clients |
| 2. Trajectory | Did the agent reason and act in a sensible order? | `tool_trajectory_avg_score`, `multi_turn_trajectory_quality`, `multi_turn_tool_use_quality` |
| 3. Outcome | Is the final answer right, grounded, helpful and complete? | `multi_turn_task_success`, `final_response_match`, rubric metrics, `hallucination`, `safety` |
| 4. System | Does it hold up in production? | Traces, logs, metrics, load tests, user feedback, online monitors |

Most failures blamed on "the model" turn out to be layer 1 bugs or layer 2 tool confusion. Test in order.

## Step 1: Unit-test the tools (layer 1)

Tools are plain functions, so test them without a model. Cover valid input, invalid input, edge cases, and the error path of every external call.

```python
from types import SimpleNamespace
from support_agent.agent import get_order

def test_get_order_found():
    ctx = SimpleNamespace(state={})
    result = get_order("A-1001", ctx)
    assert result["status"] == "success"
    assert ctx.state["last_order_id"] == "A-1001"

def test_get_order_unknown_returns_guidance():
    result = get_order("Z-9", SimpleNamespace(state={}))
    assert result["status"] == "error"
    assert "re-check" in result["message"]        # the message tells the model what to do next
```

## Step 2: Regression-test the trajectory (layer 2)

Record a conversation in `adk web`, save it from the Eval tab, or write the file by hand. Each case holds the user turn, the expected tool calls and a reference answer.

```json
{
  "eval_set_id": "order_lookup",
  "eval_cases": [
    {
      "eval_id": "known_order",
      "conversation": [
        {
          "invocation_id": "inv-1",
          "user_content": {"role": "user", "parts": [{"text": "Where is order A-1001?"}]},
          "final_response": {"role": "model", "parts": [{"text": "Order A-1001 has shipped."}]},
          "intermediate_data": {
            "tool_uses": [{"name": "get_order", "args": {"order_id": "A-1001"}}],
            "intermediate_responses": []
          }
        }
      ],
      "session_input": {"app_name": "support_agent", "user_id": "test_user", "state": {}}
    }
  ]
}
```

A `test_config.json` in the same folder sets the bar:

```json
{
  "criteria": {
    "tool_trajectory_avg_score": {"threshold": 1.0, "match_type": "IN_ORDER"},
    "response_match_score": 0.8
  }
}
```

`EXACT` fails on any extra call. `IN_ORDER` requires the listed calls in order and allows others between. `ANY_ORDER` only requires that they happen. Without a config the defaults are an exact trajectory at 1.0 and a response match of 0.8. Install the eval extra (`pip install "google-adk[eval]"`), then run it from pytest so CI picks it up:

```python
import pytest
from google.adk.evaluation.agent_evaluator import AgentEvaluator

@pytest.mark.asyncio
async def test_order_lookup_trajectory():
    await AgentEvaluator.evaluate(
        agent_module="support_agent",
        eval_dataset_file_path_or_dir="tests/integration/order_lookup.test.json",
        num_runs=2,
    )
```

Or from the shell: `adk eval support_agent tests/integration/order_lookup.test.json --config_file_path=tests/integration/test_config.json --print_detailed_results`.

## Step 3: Judge the outcome (layer 3)

In a scaffolded project the dataset and config already exist under `tests/eval/`. Replace the sample cases with your own.

```json
{
  "eval_cases": [
    {
      "eval_case_id": "known_order",
      "prompt": {"role": "user", "parts": [{"text": "Where is order A-1001?"}]},
      "reference": {"response": {"role": "model", "parts": [{"text": "Order A-1001 has shipped."}]}}
    },
    {
      "eval_case_id": "unknown_order_asks_again",
      "prompt": {"role": "user", "parts": [{"text": "Where is order Z-9?"}]}
    }
  ]
}
```

```yaml
metrics_to_run:
  - multi_turn_task_success
  - multi_turn_tool_use_quality
  - grounded_and_honest
thresholds:                      # eval run exits 1 below these
  multi_turn_task_success: 0.8
  grounded_and_honest: 0.9
custom_metrics:
  - name: grounded_and_honest
    prompt_template: |
      Check the final response against each claim. A claim passes only if clearly met.
      1. Every order fact in the response appears in a tool result in the trace.
      2. If the tool returned an error, the response asks the user to re-check the order number.
      Prompt: {prompt}
      Final response: {response}
      Trace: {agent_data}
      Return JSON: {"score": <fraction of claims met, 0 to 1>, "explanation": "<failed claims>"}
```

```bash
agents-cli eval run                       # runs the agent, grades, prints RESULT: PASS or FAIL
agents-cli eval run --fail-under multi_turn_task_success=0.8
agents-cli eval metric list               # current built-in metrics
```

Picking metrics:

| Goal | Metric |
|---|---|
| Did the agent achieve the user's goal? Start here | `multi_turn_task_success` |
| Was the path logical and efficient | `multi_turn_trajectory_quality` |
| Were the tool calls right | `multi_turn_tool_use_quality` |
| Claims supported by tool output | `hallucination`, or `grounding` when the case carries `context` |
| Matches a golden answer | `final_response_match` (the case needs a `reference`) |
| Policy compliance | `safety` |
| Anything else | A custom judge or a code metric |

Only the three `multi_turn_*` built-ins accept traces with more than one turn. Write a judge as a short list of pass or fail claims rather than a 1 to 5 scale, because judges check claims more consistently.

### The loop

1. Write one or two cases for the agent's core task and agree the pass bar with the user.
2. Run, then read every case's score, not just the mean. A passing mean can hide a failing case.
3. Read the judge's rationale for each failure and fix the agent.
4. Rerun. Confirm the target improved and nothing else regressed.
5. Add cases only after the core ones pass. Past about ten cases, hold a few back and grade them only at the end.

**When a case fails, change the agent, not the bar or the expected answer.**

| Failure | Fix |
|---|---|
| Task success low | Missing or wrong tool calls, stopping early. Tighten the instruction and tool set |
| Tool use low | Tool names and docstrings overlap or under-describe parameters |
| Trajectory low | Redundant calls, wrong order. Reorder the instruction or move fixed steps into a `Workflow` |
| Hallucination | The instruction does not require tool results before claims, or the tool returned less than assumed |
| Flaky case | Use a rubric judge, raise the judge's sample count, and keep the case |

## Step 4: Gate deployment and automate

The guide's workflow is bootstrap, develop, commit, evaluate, deploy. Today:

1. **Bootstrap** with `agents-cli create`, or add pieces to a prototype with `agents-cli scaffold enhance --cicd-runner github_actions --deployment-target agent_runtime`.
2. **Develop** with ADK. Run `agents-cli lint`, the unit tests and the evals locally.
3. **Commit.** Pull requests run unit and integration tests. A merge to `main` deploys to staging and runs a load test. Production follows, usually behind a manual approval.
4. **Evaluate continuously.** The scaffolded pipelines in Agents CLI 1.18.1 do not run evals. Add an `agents-cli eval run` step with `thresholds` if evals should block merges, and `agents-cli eval submit` for large datasets on the managed service.
5. **Deploy** only after the evals pass on a run made after the last code change, and the user approves.

```bash
agents-cli infra cicd --staging-project my-staging --prod-project my-prod \
    --repository-name support-agent --cicd-runner github_actions      # plan only
```

Ask before running it. Even without `--apply` it creates a Terraform state bucket and rewrites `backend.tf`. `--apply` runs `terraform apply -auto-approve`, so show the plan and wait for a yes. It deploys nothing by itself: pushing to `main` does, and that push needs the same approval. Secrets created for dev do not reach staging or prod. Create them in each project and add `--secrets` to the pipeline's deploy steps.

## Step 5: Observe (layer 4)

ADK emits OpenTelemetry traces, logs and metrics. A trace shows the agent run, each model call with token counts, and each tool call.

- **Turn it on.** `adk web --otel_to_cloud`, `adk deploy ... --otel_to_cloud`, or the scaffold's `fast_api_app.py`. On Agent Runtime the switch is `GOOGLE_CLOUD_AGENT_ENGINE_ENABLE_TELEMETRY=true`, which `agents-cli deploy` sets.
- **Permission.** The runtime identity needs `roles/cloudtrace.agent`. Terraform grants it. An Agent Identity deploy without Terraform does not.
- **Decide what content is stored before the first deploy.** Three tiers: metadata only; full prompts and responses in Cloud Storage and BigQuery with spans kept free of text (the ADK Python scaffold's Terraform default); or content in log events and spans as well. Ask who may read transcripts, whether they hold personal data, and how long to keep them. `ADK_CAPTURE_MESSAGE_CONTENT_IN_SPANS=false` keeps text out of spans.
- **Verify, do not assume.** Exporters fail silently. Send a marked request such as `telemetry-check-1766102400: what can you do?`, then find that trace. Done means a trace with agent, model and tool spans, and a `service.name` that is not `unknown_service`.
- **Analyze.** `BigQueryAgentAnalyticsPlugin` (needs `google-adk[bigquery-analytics]`) writes agent events to BigQuery for cost and quality queries. `LoggingPlugin` prints the same events locally.
- **Close the loop.** Turn production failures into eval cases. That is how the dataset comes to reflect real traffic.

Also watch CPU and memory. Resource limits explain many latency problems that look like model problems.

## Step 6: Secure and govern

Use Google's Secure AI Framework (SAIF) as the reference and apply controls in layers, because no single one survives a determined prompt injection.

| Layer | Control |
|---|---|
| Identity | Agent Identity per agent, least-privilege roles. A read-only role holds even when the prompt does not |
| Tool design | Narrow tools with validated parameters. No generic "run SQL" or "call URL" tools |
| Tool guardrails | `before_tool_callback` to check arguments against policy, `FunctionTool(require_confirmation=...)` for risky actions |
| Model guardrails | Gemini safety settings, plus Model Armor to screen prompts, responses and tool output |
| Code execution | Only in a sandbox (built-in code execution or an Agent Runtime sandbox) |
| Network | VPC Service Controls, private egress, Agent Gateway policies for agent-to-tool traffic |
| Audit | Cloud Audit Logs for admin and data access, traces for what the agent did |
| UI | Escape model output before rendering it |

```python
from google.adk.integrations.model_armor import ModelArmorConfig, ModelArmorPlugin

TEMPLATE = "projects/my-project/locations/us-central1/templates/support-agent"

model_armor = ModelArmorPlugin(config=ModelArmorConfig(
    prompt_template_name=TEMPLATE,           # screens user input
    response_template_name=TEMPLATE,         # screens model output
    tool_output_template_name=TEMPLATE,      # screens what tools return, where injections hide
))
# App(name="support_agent", root_agent=root_agent, plugins=[model_armor])
```

Treat everything a tool returns (web pages, emails, documents, retrieved memories) as untrusted data. Tool output is the usual injection path. Add adversarial cases to the eval set and run the `safety` metric with the rest.

## Examples

✅ A judge with checkable claims: "Every order fact in the response appears in a tool result."
❌ "Rate the response quality from 1 to 5."

✅ A failing case leads to a changed instruction, then a rerun of every case.
❌ A failing case leads to a lower threshold or an edited expected answer.

✅ Unit tests for tools, trajectory tests for the core flows, judged evals for quality, and a marked request to prove telemetry.
❌ Shipping after a few manual chats in `adk web` looked fine.

## Troubleshooting

| Symptom | Cause and fix |
|---|---|
| `agents-cli eval` ignores an ADK evalset | Different format. Port the cases into `tests/eval/datasets/` |
| A built-in metric returns 400 on a conversation | It is single-turn. Use a `multi_turn_*` metric |
| A case is missing from the results | Its inference failed and it was dropped with a warning. Check stderr |
| Mean passes, users still complain | Read per-case scores, and add the complaints as cases |
| Trajectory test fails after a harmless reorder | `EXACT` is too strict. Use `IN_ORDER` or a tool-use rubric |
| LLM-judged criteria error out | They call the evaluation service. Set `GOOGLE_CLOUD_PROJECT` and `GOOGLE_CLOUD_LOCATION` with ADC, or an API key |
| 403 or session errors during a local eval | Local evals use the configured session store. Grant access or switch to in-memory sessions for evals |
| No traces | Telemetry flag off, `roles/cloudtrace.agent` missing, or looking in the wrong project |
| Traces appear, the BigQuery transcript table is empty | The store was not provisioned by Terraform before the first deploy, or the tier is metadata only |
| `ModuleNotFoundError: Eval module is not installed` | Install `google-adk[eval]` |
| `ImportError: pyarrow` | Install `google-adk[bigquery-analytics]` |
| Pipeline deploys the dev agent | `deployment_metadata.json` was committed. Remove it and gitignore it |

## Quality Checklist

- [ ] Every tool has unit tests for success, bad input and the external-failure path
- [ ] Core flows have a trajectory test with a deliberately chosen match type
- [ ] An eval dataset covers the main tasks, refusals, missing-data cases and at least one adversarial case
- [ ] Thresholds are agreed with the user and recorded in the config
- [ ] Evals were rerun after the last code change, and per-case scores were read
- [ ] CI runs tests on pull requests, and evals gate merges if the team wants that
- [ ] Deploys and `--apply` commands happened only after an explicit yes
- [ ] Telemetry was verified with a marked request, not assumed
- [ ] The content-capture tier and retention were chosen on purpose
- [ ] The agent runs as its own identity with least-privilege roles
- [ ] Risky tools require confirmation or pass a `before_tool_callback` check
- [ ] Tool output is screened or treated as untrusted
- [ ] Production failures flow back into the eval set

## Reference links

- ADK evaluation: `https://adk.dev/evaluate/` and criteria: `https://adk.dev/evaluate/criteria/`
- Agent evaluation on the Gemini platform: `https://docs.cloud.google.com/gemini/platform/optimize/evaluation/agent-evaluation`
- ADK observability: `https://adk.dev/observability/` and safety: `https://adk.dev/safety/`
- Agents CLI guides (evaluation, CI/CD, observability, security): `https://google.github.io/agents-cli/`
- Agents CLI eval and observability skills: `https://github.com/google/agents-cli/tree/main/skills`
- Governance policies and Agent Gateway: `https://docs.cloud.google.com/gemini/platform/govern/policies/overview`
- Secure AI Framework: `https://safety.google/cybersecurity-advancements/saif/`
- Source guide: Google Cloud, "Startup technical guide: AI agents" (2025)
