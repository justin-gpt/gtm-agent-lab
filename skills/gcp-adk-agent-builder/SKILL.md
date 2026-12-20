---
name: gcp-adk-agent-builder
description: Build AI agents in code with Google's Agent Development Kit (ADK 2.x) on Google Cloud. Covers LLM agents, tools, graph workflows, sub-agent teams, MCP and A2A. Use when writing, reviewing or migrating ADK agent code.
license: version 1.0.0
---

# GCP ADK Agent Builder

## Purpose

This skill builds agents in code with Google's Agent Development Kit (ADK) the way Google's current documentation describes it. It follows the build path in Google Cloud's "Startup technical guide: AI agents" (define the agent, give it tools, choose an orchestration pattern, connect it with MCP and A2A) and corrects the parts of that guide that ADK 2.0 and the 2026 platform renames made stale.

## When to Use This Skill

- Writing a new ADK agent, tool, workflow or multi-agent system in Python
- Reviewing or debugging ADK code, especially code written from tutorials older than mid-2026
- Migrating ADK 1.x code (`SequentialAgent`, `ParallelAgent`, `LoopAgent`, custom `BaseAgent` subclasses) to ADK 2.x
- Connecting an ADK agent to MCP servers or to other agents over A2A

If one of these sibling skills is installed, use it for its own question:

| Question | Skill |
|---|---|
| Should this be ADK at all, or a no-code tier? | `gcp-agent-advisor` |
| Ground the agent on documents or data, or give it memory | `gcp-agent-grounding-memory` |
| Deploy to Agent Runtime, Cloud Run or GKE | `gcp-agent-deployment` |
| Evaluate, set up CI/CD, observe, secure | `gcp-agentops` |
| Build without code, or publish into Gemini Enterprise | `gemini-enterprise-agent-builder` |
| A2A protocol details or cross-vendor wiring | `a2a-agent-integration` |

**Currency note:** verified in December 2026 against `google-adk` 2.17.1 (requires Python 3.11+), the ADK docs at adk.dev, and Agents CLI 1.18.1. The Python blocks below were run or constructed against that release. ADK ships often, so check `pip show google-adk` and adk.dev before relying on a signature. Python is the reference SDK; TypeScript, Go, Java and Kotlin SDKs exist and their workflow APIs differ.

## READ THIS FIRST: what changed since the guide

The guide is a November 2025 snapshot. Most ADK tutorials and model memory are older still. Translate before writing code.

| Older material says | Current |
|---|---|
| Vertex AI, Vertex AI Agent Builder | Gemini platform. Docs also say "Gemini Enterprise Agent Platform" and "Agent Platform". The API is still `aiplatform.googleapis.com` |
| Vertex AI Agent Engine | Agent Runtime. The resource is still `reasoningEngines` and the ADK CLI target is still `adk deploy agent_engine` |
| Agent Starter Pack (`uvx agent-starter-pack create`) | Agents CLI (`agents-cli create`). The Starter Pack repo was archived in November 2026 |
| `google/adk-samples` | Renamed `google/adk-recipes` |
| Docs at google.github.io/adk-docs | adk.dev |
| `GOOGLE_GENAI_USE_VERTEXAI=TRUE` | `GOOGLE_GENAI_USE_ENTERPRISE=TRUE` (the old name still works) |
| `SequentialAgent`, `ParallelAgent`, `LoopAgent` | Emit a `DeprecationWarning` in Python. Use the graph `Workflow` |
| Custom agent: subclass `BaseAgent`, override `_run_async_impl` | The workflow engine bypasses those overrides silently. Use function nodes, callbacks or plugins |
| `AgentTool(agent=...)` for delegation | `sub_agents` with a `mode`. Keep `AgentTool` for the built-in-tool workaround |
| `MCPToolset` | `McpToolset` (the old name still imports) |
| `global_instruction=` on the agent | `GlobalInstructionPlugin` on the `App` |
| `gemini-2.5-flash`, Gemini 3 Pro | Gemini 4 family. See the model table |
| Agentspace, Agent Designer | Gemini Enterprise, Workflow Builder |

One gap to know: a `Workflow` cannot yet be listed in an LLM agent's `sub_agents` (it fails validation). To hang a fixed pipeline under an LLM coordinator today, either make the workflow the root and put the LLM agents inside it, or accept the deprecation warning on a prebuilt workflow agent.

## Step 0: Set up

```bash
python -m venv .venv && source .venv/bin/activate     # Python 3.11 or later
pip install "google-adk[gcp,mcp,a2a]"                 # extras as needed: toolbox, db, eval, extensions
gcloud auth application-default login
adk create support_agent --model gemini-4-hydrogen \
    --project your-project-id --region global         # writes agent.py, __init__.py, .env, .gitignore
```

Passing `--model`, `--project` and `--region` skips the prompts. The `.env` it writes for models on Google Cloud (keep it out of git):

```
GOOGLE_GENAI_USE_ENTERPRISE=TRUE
GOOGLE_CLOUD_PROJECT=your-project-id
GOOGLE_CLOUD_LOCATION=global
```

For a quick prototype with no Cloud project, set `GOOGLE_API_KEY` from AI Studio instead. The only thing ADK requires in the project is a module named `agent` that exposes `root_agent`.

**For anything headed to production, scaffold with Agents CLI instead of `adk create`.** It generates the same agent plus a FastAPI server, tests, an eval set, a Dockerfile and optional Terraform:

```bash
uvx google-agents-cli setup --dry-run     # shows what setup would install, changes nothing
uvx google-agents-cli setup               # installs agents-cli and Google's own coding-agent skills
agents-cli create support-agent --agent adk_python --prototype -y
agents-cli playground                     # local web UI for the project
```

Tell the user what `setup` installs before running it: it adds a CLI and seven `google-agents-cli-*` skills to their coding agents. Inside a scaffolded project those Google skills are the authority on CLI flags.

## Step 1: Define the agent

An LLM agent is three things: an identity (name, description, model), an instruction, and tools. The whole definition is a prompt: the model reads the names, the description, the instruction and every tool docstring.

```python
from google.adk.agents import Agent
from google.adk.apps import App
from google.adk.models import Gemini
from google.adk.tools import ToolContext
from google.genai import types

ORDERS = {"A-1001": {"status": "shipped", "total": 42.50}}   # stand-in for a real system

def get_order(order_id: str, tool_context: ToolContext) -> dict:
    """Looks up one order by its ID.

    Use when the user asks about the status or contents of a specific order.

    Args:
        order_id: The order ID exactly as the user gave it, for example "A-1001".

    Returns:
        dict with "status" ("success" or "error"). On success, "order" holds the
        shipping status and total. On error, "message" says what to ask the user.
    """
    order = ORDERS.get(order_id)
    if order is None:
        return {"status": "error", "message": f"No order {order_id}. Ask the user to re-check the number."}
    tool_context.state["last_order_id"] = order_id
    return {"status": "success", "order": order}

root_agent = Agent(
    name="support_agent",                                  # unique, a valid Python identifier
    description="Answers questions about a customer's orders.",   # other agents route on this
    model=Gemini(model="gemini-4-hydrogen", retry_options=types.HttpRetryOptions(attempts=3)),
    instruction=(
        "You help customers with their orders. Customer tier: {customer_tier?}.\n"
        "Call get_order before stating anything about an order. If it returns an error, "
        "ask the user for the missing detail. Never guess an order's status."
    ),
    tools=[get_order],
    output_key="last_reply",                               # saves the final text to state
)

app = App(name="support_agent", root_agent=root_agent)     # name must match the agent folder
```

Instruction rules:
- Say what the agent is for, which tool to call when, and what to do when a tool fails.
- `{key}` inserts a session-state value and fails if the key is missing. `{key?}` is optional.
- Put large fixed text in `static_instruction` so context caching can reuse it. Keep `instruction` for the dynamic part.
- `output_schema` (a Pydantic model) forces structured output and works together with `tools`.
- Set reasoning depth with `generate_content_config=types.GenerateContentConfig(thinking_config=types.ThinkingConfig(thinking_level="low"))`. Gemini 3 and 4 take `thinking_level`. The `thinking_budget` examples still in the ADK docs belong to the 2.5 family.

## Step 2: Write tools

A tool is an API contract the model reads. Each function needs four things: a signature with type hints, a docstring that says what it does and when to use it, a documented `dict` return with a `status` key, and (optionally) `tool_context: ToolContext` for state, artifacts and auth. Never describe `tool_context` in the docstring.

- Keep names brief and distinct. Two tools the model cannot tell apart is the most common cause of wrong tool calls.
- Few parameters, simple types. A parameter with a default is optional to the model.
- Return business failures as `{"status": "error", "message": ...}` with a message that tells the model what to do next.
- **Do not wrap the body in `except Exception`.** ADK 2.x catches exceptions itself to drive retries and human-in-the-loop pauses, and a broad handler hides the failure from it. Never catch `BaseException`.

| Need | Use | Import from |
|---|---|---|
| Your own code or API | A plain function in `tools=[...]` | n/a |
| Approval before a risky call | `FunctionTool(fn, require_confirmation=True)` or a predicate | `google.adk.tools` |
| A job that finishes later | `LongRunningFunctionTool(fn)` | `google.adk.tools` |
| Delegate to a local agent | `sub_agents=[...]` with a `mode` | n/a |
| Delegate to a remote agent | `RemoteA2aAgent` | `google.adk.agents.remote_a2a_agent` |
| Web grounding | `google_search`, `url_context` | `google.adk.tools` |
| Search over your own data | `VertexAiSearchTool` (Agent Search) | `google.adk.tools` |
| Run generated code | `code_executor=BuiltInCodeExecutor()` | `google.adk.code_executors` |
| Tools from an MCP server | `McpToolset` | `google.adk.tools.mcp_tool` |
| Database tools | `ToolboxToolset` (needs the `toolbox` extra) | `google.adk.tools.toolbox_toolset` |
| BigQuery | `BigQueryToolset` | `google.adk.integrations.bigquery` |
| A REST API with an OpenAPI spec | `OpenAPIToolset` | `google.adk.tools.openapi_tool` |
| LangChain or CrewAI tools | `LangchainTool`, `CrewaiTool` (need the `extensions` extra) | `google.adk.integrations.langchain`, `.crewai` |

**One built-in tool per agent.** Google Search, Agent Search and the built-in code executor cannot share an agent with other tools. Either put the built-in tool on its own agent and expose that agent with `AgentTool`, or construct `GoogleSearchTool(bypass_multi_tools_limit=True)` or `VertexAiSearchTool(..., bypass_multi_tools_limit=True)` yourself. The shared `google_search` instance leaves the bypass off.

```python
from google.adk.tools import FunctionTool

def refund_order(order_id: str, amount: float) -> dict:
    """Refunds part or all of an order.

    Args:
        order_id: The order to refund, for example "A-1001".
        amount: Amount to refund in the order's currency.

    Returns:
        dict with "status" and, on success, "refunded" (the amount).
    """
    return {"status": "success", "refunded": amount}

def needs_approval(amount: float, **kwargs) -> bool:
    return amount > 100                       # the user must confirm refunds over 100

refund_tool = FunctionTool(refund_order, require_confirmation=needs_approval)
```

## Step 3: Choose the orchestration shape

Start with one agent. Add structure only when a single agent with good tools fails an evaluation.

| Shape | Use when | How |
|---|---|---|
| Single LLM agent | The model can decide the steps (ReAct: reason, act, observe) | `Agent(tools=[...])` |
| Coordinator and sub-agents | Distinct specialisms, order decided at run time | `sub_agents=[...]`, each with a `mode` |
| Graph workflow | The order is known and must be deterministic | `Workflow(edges=[...])` |
| Dynamic workflow | Loops or branching too tangled for a static graph | `@node` functions calling `await ctx.run_node(...)` |
| Remote agent | The specialist is owned by another team or vendor | `RemoteA2aAgent` |

### Sub-agent modes

| | `chat` (default) | `task` | `single_turn` |
|---|---|---|---|
| Talks to the user | Freely | Only to clarify | Never |
| Returns to parent | Manual transfer | Automatic when done | Automatic with the result |
| Runs in parallel | No | No | Yes |

Set `mode` only on sub-agents, never on the root. An agent instance can have one parent, so build reusable sub-agents with factory functions.

```python
def make_researcher() -> Agent:
    return Agent(name="policy_researcher", mode="single_turn", model="gemini-4-hydrogen",
                 description="Looks up return and warranty policy for a product category.",
                 instruction="Answer only from the policy text you are given.")

def make_refund_agent() -> Agent:
    return Agent(name="refund_agent", mode="task", model="gemini-4-hydrogen",
                 description="Collects what a refund needs and issues it.",
                 instruction="Confirm the order ID and amount with the user, then call refund_order.",
                 tools=[refund_tool])

coordinator = Agent(
    name="support_coordinator", model="gemini-4-neon",
    instruction="Send policy questions to policy_researcher and refunds to refund_agent.",
    sub_agents=[make_researcher(), make_refund_agent()],   # delegation tools are added for you
)
```

### Graph workflow

Nodes are functions, agents or other workflows. Edges are tuples. A dict routes on the `route` a node emits.

```python
from pydantic import BaseModel
from google.adk import Event, Workflow
from google.adk.workflow import DEFAULT_ROUTE

class Triage(BaseModel):
    category: str
    summary: str

classify = Agent(name="classify", model="gemini-3.5-flash-lite", output_schema=Triage,
                 instruction="Classify the request as billing, shipping or other and summarize it in one sentence.")

def route(node_input: Triage):
    return Event(output=node_input, route=node_input.category)

def billing_queue(node_input: Triage) -> dict:
    return {"queue": "billing", "summary": node_input.summary}

def shipping_queue(node_input: Triage) -> dict:
    return {"queue": "shipping", "summary": node_input.summary}

def general_queue(node_input: Triage) -> dict:
    return {"queue": "general", "summary": node_input.summary}

draft_reply = Agent(name="draft_reply", model="gemini-4-hydrogen",
                    instruction="Write a two-sentence reply using the queue and summary you receive.")

triage_workflow = Workflow(
    name="support_triage",
    edges=[
        ("START", classify, route),
        (route, {"billing": billing_queue, "shipping": shipping_queue, DEFAULT_ROUTE: general_queue}),
        (billing_queue, draft_reply), (shipping_queue, draft_reply), (general_queue, draft_reply),
    ],
)
```

Function-node rules:
- `node_input` is the previous node's output. After `"START"` it is the user message as `types.Content`.
- `ctx: Context` gives state and `ctx.run_node`. Any other parameter name is read from session state.
- Return a value, or `Event(output=..., route=..., state={...}, message=...)`. `message` goes to the user, `output` to the next node. One `output` per node run.
- An LLM agent used as a node sees only its `node_input`, not earlier turns. Pass what it needs through the output or state.
- Fan out and join: `(START, (a, b)), ((a, b), JoinNode(name="join")), (join, merge)`. The join output is a dict keyed by node name.
- Loop: route back to an earlier node, for example `(check, {"again": work, "done": finish})`.
- Pause for a person: a node yields `RequestInput(message="...")` from `google.adk.events`. Run the workflow in an `App` with `ResumabilityConfig(is_resumable=True)`.
- Retries: decorate with `@node(retry_config=RetryConfig(max_attempts=3, initial_delay=1.0), timeout=10.0)` from `google.adk.workflow`. Nodes without a policy are not retried.

## Step 4: State, callbacks and plugins

- **State** lives on the session. Prefixes set the scope: none is this session, `user:` follows the user across sessions, `app:` is shared by all users, `temp:` lasts one invocation. Write it from tools (`tool_context.state[...]`), `output_key`, or `Event(state={...})`. Never append events to `session.events` yourself.
- **Callbacks** (`before_agent_callback`, `before_model_callback`, `before_tool_callback` and their `after_` twins) belong to one agent. Returning a value from a `before_` callback skips the step, which is how guardrails and caches work.
- **Plugins** do the same across every agent in an `App`: `App(name=..., root_agent=..., plugins=[...])`. Plugin hooks take keyword-only arguments, and the tool hook names its argument `tool_args` where the agent callback uses `args`.

```python
from google.adk.agents.callback_context import CallbackContext
from google.adk.tools import BaseTool

async def init_state(callback_context: CallbackContext) -> None:
    if "customer_tier" not in callback_context.state:
        callback_context.state["customer_tier"] = "standard"

async def block_large_refunds(tool: BaseTool, args: dict, tool_context: ToolContext) -> dict | None:
    if tool.name == "refund_order" and args.get("amount", 0) > 1000:
        return {"status": "error", "message": "Refunds over 1000 need a human agent."}
    return None                                # None lets the tool run

guarded_agent = Agent(name="guarded_support_agent", model="gemini-4-hydrogen",
                      instruction="Help with orders and refunds. Tier: {customer_tier}.",
                      tools=[get_order, refund_tool],
                      before_agent_callback=init_state, before_tool_callback=block_large_refunds)
```

## Step 5: Connect MCP servers and other agents

MCP gives the agent tools. A2A gives it peers.

```python
from google.adk.tools.mcp_tool import McpToolset, StreamableHTTPConnectionParams
from google.adk.agents.remote_a2a_agent import RemoteA2aAgent, AGENT_CARD_WELL_KNOWN_PATH
from google.adk.a2a.utils.agent_to_a2a import to_a2a

docs_tools = McpToolset(
    connection_params=StreamableHTTPConnectionParams(url="https://mcp.example.com/mcp"),
    tool_filter=["search_docs"],              # expose only the tools this agent needs
)

pricing_agent = RemoteA2aAgent(
    name="pricing_agent",
    description="Quotes prices and discounts for a product and quantity.",
    agent_card=f"http://localhost:8001{AGENT_CARD_WELL_KNOWN_PATH}",
)

a2a_app = to_a2a(root_agent, port=8001)       # serve your own agent over A2A (a Starlette app)
```

- Define `McpToolset` at module level in `agent.py`. Deployment needs it constructed synchronously.
- For a local stdio server use `StdioConnectionParams(server_params=StdioServerParameters(command="npx", args=[...]))`.
- Always pass `tool_filter`. Every exposed tool costs context and widens what a prompt injection can reach.
- Google hosts remote MCP servers for its own services, for example `https://bigquery.googleapis.com/mcp`. They need the `roles/mcp.toolUser` role and a `header_provider` that supplies a Google access token.
- The agent card is served at `/.well-known/agent-card.json`. The guide's "agent.json" is the older name.

## Step 6: Run it locally

```bash
adk web --port 8000        # chat UI with event and trace views. Run from the parent folder
adk run support_agent      # terminal chat
adk api_server             # REST server for integration tests
```

In a scaffolded project use `agents-cli playground` and `agents-cli run "your prompt"`. `adk web` is a development tool, not a production server.

## Models

| Workload | Model ID |
|---|---|
| Fast everyday tool use, worker sub-agents (scaffold default) | `gemini-4-hydrogen` |
| Complex reasoning, coding, coordinators | `gemini-4-neon` |
| Hardest long-horizon analysis | `gemini-4-carbon` |
| Deep reasoning with wider regional availability | `gemini-4-argon` |
| Needs fine-tuning or explicit caching | `gemini-3.8-flash` |
| High-volume routing, classification, extraction | `gemini-3.5-flash-lite` |

Neon and Carbon are limited to verified enterprise customers in select regions, so confirm access before choosing them. The ADK docs use aliases such as `gemini-flash-latest`, which may not resolve on regional endpoints: use `global` or pin an ID. Claude and other partner models are supported, and a Model Garden endpoint path can be passed straight to `model=`. Model lineups change within months, so check the model page before recommending one.

## Examples

✅ Tool the model can use correctly:

```python
def get_weather(city: str) -> dict:
    """Returns today's forecast for a city. Use for any weather question.

    Args:
        city: City name, for example "Lisbon".

    Returns:
        dict with "status" and, on success, "forecast" (a short text).
    """
    return {"status": "success", "forecast": "Sunny, 24 C"}
```

❌ Tool that fails in ADK 2.x:

```text
def do_stuff(data, mode="x"):            # no type hints, vague name
    try:
        return call_api(data)            # returns a bare string, no status
    except Exception:                    # hides the error from ADK's retry and pause logic
        return "error"
```

✅ `Workflow(edges=[("START", classify, route), ...])` for a fixed pipeline.
❌ `SequentialAgent(sub_agents=[...])` in new code, or a `BaseAgent` subclass that overrides `_run_async_impl`.

## Troubleshooting

| Symptom | Cause and fix |
|---|---|
| `DeprecationWarning: SequentialAgent is deprecated` | Rebuild the pipeline as a `Workflow` |
| Custom agent logic never runs after upgrading | `_run_async_impl` overrides are bypassed. Move the logic to a function node or callback |
| `ValidationError ... already has a parent agent` | One instance was reused under two parents. Use a factory function |
| `ValidationError` on `sub_agents` naming a `Workflow` | Not supported yet. Make the workflow the root |
| Error when Google Search is combined with other tools | One built-in tool per agent. Use the `AgentTool` wrapper or the bypass flag |
| Agent calls the wrong tool or none | Tool names or docstrings overlap, or the instruction never says when to call it |
| `KeyError` rendering the instruction | A `{key}` is missing from state. Seed it in `before_agent_callback` or use `{key?}` |
| Model call returns 404 | Alias or model not available in that region. Set `GOOGLE_CLOUD_LOCATION=global` or pin a model ID |
| Agent ignores Google Cloud and asks for an API key | Env var not set, or an old ADK. Set `GOOGLE_GENAI_USE_ENTERPRISE=TRUE`, or `GOOGLE_GENAI_USE_VERTEXAI` on old versions |
| Retries or human-input pauses never fire | A tool swallows exceptions. Remove the broad `except` |
| `ImportError` naming an extra | Install it: `google-adk[db]`, `[toolbox]`, `[extensions]`, `[eval]`, `[agent-identity]`, `[bigquery-analytics]` |

## Quality Checklist

- [ ] Python 3.11+, `google-adk` 2.x, and the version noted in the project
- [ ] `agent.py` exposes `root_agent`, and an `App` wraps it when plugins, caching or resumability are needed
- [ ] Every agent has a unique name and a description another agent could route on
- [ ] The instruction says when to call each tool and what to do on a tool error
- [ ] Every tool has type hints, a docstring with Args and Returns, and a `status` in its return
- [ ] No broad `except Exception` in tools, and nothing catches `BaseException`
- [ ] No new `SequentialAgent`, `ParallelAgent`, `LoopAgent` or `_run_async_impl` override
- [ ] Built-in tools are isolated or use the bypass flag
- [ ] `McpToolset` is defined at module level with a `tool_filter`
- [ ] Risky tools use `require_confirmation` or a `before_tool_callback` guard
- [ ] Model IDs are current and available in the target region
- [ ] No credentials in code or in a committed `.env`
- [ ] The agent runs in `adk web` or `agents-cli playground` and has at least one eval case before anyone deploys it

## Reference links

- ADK docs: `https://adk.dev`
- ADK Python 2.0 release and breaking changes: `https://adk.dev/2.0/adk-python/`
- Graph workflows: `https://adk.dev/graphs/` and collaboration modes: `https://adk.dev/workflows/collaboration/`
- Tool limitations: `https://adk.dev/tools/limitations/`
- Connect to Google Cloud: `https://adk.dev/get-started/google-cloud/`
- Agents CLI: `https://google.github.io/agents-cli/` and `https://github.com/google/agents-cli`
- Recipes: `https://github.com/google/adk-recipes`
- Choosing a Gemini model: `https://docs.cloud.google.com/gemini/platform/models/gemini/choosing-a-model`
- Source guide: Google Cloud, "Startup technical guide: AI agents" (2025)

If a Google Cloud docs link redirects or 404s, search the page title. The docs moved twice during 2026.
