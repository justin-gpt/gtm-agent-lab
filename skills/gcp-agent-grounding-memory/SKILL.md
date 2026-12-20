---
name: gcp-agent-grounding-memory
description: Ground a Google Cloud ADK agent on documents and data and give it memory. Covers Agent Search, RAG Engine, GraphRAG, agentic RAG, Google Search grounding, database tools, sessions and Memory Bank. Use when an agent needs company knowledge or must remember.
license: version 1.0.0
---

# GCP Agent Grounding and Memory

## Purpose

This skill connects an ADK agent to knowledge and memory on Google Cloud. It applies the data architecture and grounding sections of Google Cloud's "Startup technical guide: AI agents" (long-term knowledge, working memory, transactional memory; RAG, GraphRAG, agentic RAG) using the product names, APIs and ADK classes that are current today.

## When to Use This Skill

- "Ground the agent on our docs", "add RAG", "stop it making things up"
- Choosing between Agent Search, RAG Engine, Vector Search, BigQuery or a database tool
- Designing GraphRAG or agentic RAG
- Making conversations survive restarts, or making the agent remember a user across sessions
- Giving the agent safe access to Cloud SQL, AlloyDB, Spanner, Firestore or BigQuery

Writing the agent itself belongs to `gcp-adk-agent-builder`. Measuring whether grounding works belongs to `gcp-agentops`. Deploying belongs to `gcp-agent-deployment`.

**Currency note:** verified in December 2026 against `google-adk` 2.17.1, adk.dev and the Gemini platform docs. The Python blocks below were constructed against that release without calling Google Cloud. Product names in this area changed several times in 2026, so confirm a name on the docs page before quoting it to a customer.

## READ THIS FIRST: names that changed

| The guide and older material say | Current |
|---|---|
| Vertex AI Search | **Agent Search**. The console area is "AI Applications", the API is still Discovery Engine (`discoveryengine.googleapis.com`), and the ADK class is still `VertexAiSearchTool` |
| Vertex AI RAG Engine | **RAG Engine** in the Cloud docs. The ADK docs call the same service "Knowledge Engine". The ADK class is `VertexAiRagRetrieval` |
| Vertex AI Vector Search | Vector Search 2.0 |
| Agent Engine Sessions and Memory Bank (Preview) | Gemini platform Sessions and Memory Bank, attached to an Agent Runtime instance |
| Dataplex | Knowledge Catalog |
| MCP Toolbox at googleapis.github.io/genai-toolbox | Repo `googleapis/mcp-toolbox`, docs at mcp-toolbox.dev |
| Agent Starter Pack `agentic_rag` template | Removed. Study the `rag-agent-search` and `rag-vector-search` recipes in `google/adk-recipes` |
| `--memory_service_uri` and class names with "VertexAi" or "agentengine" | Still the real names in ADK 2.17. Do not "modernize" them |

## Step 1: Decide what the agent needs

Grounding is not tuning. Tuning changes how a model writes or reasons. Grounding gives it facts at run time. If the complaint is "it doesn't know our data" or "it's out of date", the answer is grounding.

| The agent needs | Use | ADK hook |
|---|---|---|
| Answers from company documents or a website, with little setup | Agent Search data store | `VertexAiSearchTool` |
| Control over chunking, embeddings and ranking | RAG Engine corpus, or Vector Search 2.0 | `VertexAiRagRetrieval`, or your own retrieval tool |
| Current public facts | Grounding with Google Search | `google_search` |
| Places, routes, opening hours | Grounding with Google Maps (Preview) | `google_maps_grounding` |
| Answers that depend on how entities relate | GraphRAG on Spanner Graph | Your own tool that runs vector search plus graph traversal |
| Analytics over warehouse data | BigQuery | `BigQueryToolset`, or the BigQuery remote MCP server |
| Rows from an operational database | MCP Toolbox for Databases | `ToolboxToolset` |
| To keep the thread of one conversation | Session state | `tool_context.state`, `output_key` |
| Conversations that survive a restart | A persistent session service | `VertexAiSessionService`, `DatabaseSessionService` |
| To remember a user across conversations | Memory Bank | `VertexAiMemoryBankService` with `preload_memory` |

The guide's three data layers map to services this way:

| Layer | Purpose | Services |
|---|---|---|
| Long-term knowledge | What the organization knows | Agent Search, RAG Engine, Vector Search 2.0, Cloud Storage, BigQuery, Firestore, Memory Bank |
| Working memory | Fast state for the task in hand | Session state, Memorystore |
| Transactional memory | Durable record of what happened | Cloud SQL, Spanner, AlloyDB |

## Step 2: Pick the grounding pattern

Climb only as far as an evaluation forces you to.

1. **RAG.** Retrieve passages by similarity, then answer from them. Right for "what does the policy say". Add retrieve-then-rerank when the top results are relevant but badly ordered.
2. **GraphRAG.** Store entities and relationships in a graph next to the embeddings, so retrieval can follow links. Right when the answer needs several hops ("which suppliers are affected if this part is recalled"). Google's reference architecture uses Spanner Graph for both the graph and the vectors, with ingestion through Cloud Storage, Pub/Sub and a Cloud Run function, and the agent on Agent Runtime.
3. **Agentic RAG.** The agent decides whether to search, what to search, reads the results, and searches again if they are thin. In ADK this is simply an LLM agent whose retrieval is a tool and whose instruction tells it to judge the results before answering. Right for research-style questions. It costs more model calls, so set a step limit.

## Step 3: Wire grounding into the agent

### Agent Search (managed)

Create the data store first: in the console open **AI Applications**, create a data store from a website or documents, and wait for indexing. AI Applications exists in `global` and the `us` and `eu` multi-regions. The caller needs Discovery Engine Viewer (`roles/discoveryengine.viewer`), and creating stores needs Discovery Engine Editor. One request can ground on at most 10 data sources.

```python
from google.adk.agents import Agent
from google.adk.tools import AgentTool, VertexAiSearchTool, google_search

DATA_STORE = "projects/my-project/locations/global/collections/default_collection/dataStores/support-docs"

docs_agent = Agent(
    name="docs_agent",
    model="gemini-4-hydrogen",
    description="Answers from the company's support documentation.",
    instruction=(
        "Search the documentation before answering. Quote the document title for each fact. "
        "If the documents do not contain the answer, say so. Do not answer from general knowledge."
    ),
    tools=[VertexAiSearchTool(data_store_id=DATA_STORE, max_results=5)],
)
```

### RAG Engine (your chunking and embeddings)

Create and fill the corpus first. Check the region table before choosing a location: `europe-west3` and `europe-west4` are GA, while `us-central1` and `us-east4` are GA but allowlisted.

```python
from google.adk.tools.retrieval.vertex_ai_rag_retrieval import VertexAiRagRetrieval

policy_retrieval = VertexAiRagRetrieval(
    name="retrieve_policy_passages",
    description="Retrieves passages from the HR policy corpus. Use for any policy question.",
    rag_corpora=["projects/my-project/locations/europe-west4/ragCorpora/1234567890"],
    similarity_top_k=8,
    vector_distance_threshold=0.6,
)
```

Passing `rag_corpora` as strings avoids the `vertexai.preview.rag` import that the ADK docs sample uses, which needs the older `google-cloud-aiplatform` package.

### The one-built-in-tool rule

`google_search`, `VertexAiSearchTool`, `VertexAiRagRetrieval` and the built-in code executor each have to be the only tool on their agent. Two ways to combine grounding with other tools:

```python
web_agent = Agent(
    name="web_research",
    model="gemini-4-hydrogen",
    description="Searches the public web for current facts.",
    instruction="Search, then answer with the source of each fact.",
    tools=[google_search],
)

root_agent = Agent(
    name="support_agent",
    model="gemini-4-neon",
    instruction=(
        "Use docs_agent for product and policy questions and web_research for current events. "
        "If neither finds the answer, say what is missing. Keep the sources in your answer."
    ),
    tools=[AgentTool(docs_agent), AgentTool(web_agent)],     # option 1: one agent per built-in tool
)

inline_search = VertexAiSearchTool(data_store_id=DATA_STORE, bypass_multi_tools_limit=True)   # option 2
```

Grounding with Google Search and Google Maps has display rules: show the search suggestions or the Maps attribution that comes back with the answer. Read the grounding page before shipping a UI.

### Structured data

For an operational database, run MCP Toolbox for Databases as its own service. It holds the connection and exposes named, parameterized queries, so the model never writes raw SQL against production.

```python
from google.adk.tools.toolbox_toolset import ToolboxToolset     # pip install "google-adk[toolbox]"

db_tools = ToolboxToolset(server_url="http://127.0.0.1:5000", toolset_name="support")
```

For Google services, the hosted remote MCP servers need nothing deployed. Grant the runtime identity `roles/mcp.toolUser` plus the data roles the tools need, and send a Google access token on each request:

```python
import asyncio
import google.auth
from google.auth.transport.requests import Request
from google.adk.tools.mcp_tool import McpToolset, StreamableHTTPConnectionParams

_credentials = None

async def google_auth_headers(context) -> dict:
    global _credentials
    if _credentials is None:
        _credentials, _ = await asyncio.to_thread(
            google.auth.default, scopes=["https://www.googleapis.com/auth/cloud-platform"])
    if not _credentials.valid:
        await asyncio.to_thread(_credentials.refresh, Request())
    return {"Authorization": f"Bearer {_credentials.token}", "x-goog-user-project": "my-project"}

bigquery_tools = McpToolset(
    connection_params=StreamableHTTPConnectionParams(url="https://bigquery.googleapis.com/mcp"),
    header_provider=google_auth_headers,
)
```

Give the data agent read-only roles. IAM is the control that holds when the prompt fails.

## Step 4: Add memory

Three layers, three mechanisms. Do not use one for another's job.

**Within a conversation: session state.** Tools write `tool_context.state["key"]`, agents write `output_key`. Prefix `user:` to share a value across that user's sessions and `temp:` for one invocation.

**Across restarts: a persistent session service.** With no session URI, ADK connects to managed sessions on Agent Runtime, uses local `.adk` storage on a laptop, and falls back to in-memory when that folder is not writable, which is the usual case on Cloud Run and GKE. In-memory loses every conversation on restart.

| Service | Use | URI for `--session_service_uri` |
|---|---|---|
| `InMemorySessionService` | Tests | `memory://` |
| `VertexAiSessionService` | Managed sessions on an Agent Runtime instance | `agentengine://<id or full resource name>` |
| `DatabaseSessionService` (needs `google-adk[db]`) | Your own Cloud SQL or AlloyDB | A SQLAlchemy URL with an async driver |

**Across conversations: Memory Bank.** It extracts facts from finished conversations, consolidates them with what it already holds, and returns them by similarity search, scoped per user. It needs an Agent Runtime instance, but the agent does not have to be deployed there.

```python
from google.adk.agents.callback_context import CallbackContext
from google.adk.memory import VertexAiMemoryBankService
from google.adk.sessions import VertexAiSessionService
from google.adk.tools import preload_memory

async def save_session_to_memory(callback_context: CallbackContext) -> None:
    await callback_context.add_session_to_memory()

assistant = Agent(
    name="assistant",
    model="gemini-4-hydrogen",
    instruction="Use what you remember about the user to personalize the answer.",
    tools=[preload_memory],                          # loads relevant memories at the start of each turn
    after_agent_callback=save_session_to_memory,     # sends the session for memory extraction
)

session_service = VertexAiSessionService(project="my-project", location="us-central1", agent_engine_id="1234567890")
memory_service = VertexAiMemoryBankService(project="my-project", location="us-central1", agent_engine_id="1234567890")
# Runner(app=app, session_service=session_service, memory_service=memory_service)
```

From the CLI: `adk web --session_service_uri="agentengine://1234567890" --memory_service_uri="agentengine://1234567890"`.

- Use `load_memory` instead of `preload_memory` when the agent should decide when to look things up.
- Without a memory service on the runner, `preload_memory` and `add_session_to_memory` quietly use in-memory storage. The Agents CLI ADK scaffold wires none (its `--memory-bank` flag belongs to a different template), so follow the `cross-session-memory` recipe.
- Prefer the full resource name, `agentengine://projects/P/locations/L/reasoningEngines/ID`. A bare ID takes its region from `GOOGLE_CLOUD_LOCATION`, which the scaffold sets to `global`.
- `roles/aiplatform.user` does not cover sessions or memories. Direct access needs `roles/aiplatform.sessionUser` and `roles/aiplatform.memoryUser`.
- Memory is a prompt-injection target: a stored "fact" is replayed into later prompts. Scope memories per user, and never let tool output be saved as a memory unreviewed.

## Step 5: Prove the grounding works

- **At build time:** add eval cases whose answers exist only in the data, plus cases whose answers are not there at all. The agent must cite on the first kind and decline on the second. Use the hallucination or grounding metrics in `gcp-agentops`.
- **At run time:** the check grounding API scores an answer against the facts it was given. `POST https://discoveryengine.googleapis.com/v1/projects/PROJECT_ID/locations/global/groundingConfigs/default_grounding_config:check` returns a support score from 0 to 1 and the cited chunk for each claim. The default citation threshold is 0.6.
- **In the UI:** built-in grounding tools fill `grounding_metadata` on the final event. Custom retrieval tools should fill it too if the answer is shown in Gemini Enterprise, which renders it as citations.

## Examples

✅ Retrieval as a tool, with an instruction that covers the empty case:

```text
instruction: Search the documentation before answering. If the documents do not
contain the answer, say so. Do not answer from general knowledge.
```

❌ Pasting documents into the instruction. It hits the context limit, goes stale, and cannot cite.

✅ `tools=[AgentTool(docs_agent), AgentTool(web_agent)]`
❌ `tools=[google_search, get_order]` on one agent. Built-in tools cannot share an agent.

✅ Memory Bank for "the user prefers email and is on the enterprise plan".
❌ Memory Bank as a document store, or session state as long-term memory.

## Troubleshooting

| Symptom | Cause and fix |
|---|---|
| Error when a search tool is combined with function tools | One built-in tool per agent. Wrap with `AgentTool` or set `bypass_multi_tools_limit=True` |
| Agent Search returns nothing | Wrong data store path or location, indexing not finished, or the identity lacks `discoveryengine.servingConfigs.search` |
| `ModuleNotFoundError: vertexai` with the RAG sample | Pass `rag_corpora=[...]` as strings, or install `google-cloud-aiplatform` |
| RAG corpus cannot be created in a US region | `us-central1` and `us-east4` are allowlisted. Request access or use another region |
| Agent answers from general knowledge | The instruction never forbids it, or retrieval returned weak passages. Fix the instruction, then the chunking |
| Conversations vanish after a redeploy | In-memory sessions. Configure a session service |
| The agent remembers nothing across sessions | No memory service on the runner, or `add_session_to_memory` is never called |
| 403 on sessions or memories | Missing `roles/aiplatform.sessionUser` or `roles/aiplatform.memoryUser` |
| `ImportError` naming sqlalchemy or toolbox | Install `google-adk[db]` or `google-adk[toolbox]` |
| Remote Google MCP server returns 403 | Missing `roles/mcp.toolUser`, the service API is not enabled, or the token expired without a `header_provider` |

## Quality Checklist

- [ ] The need was classified first: documents, structured data, public web, relationships, or memory
- [ ] The simplest pattern that passes evaluation was chosen (RAG before GraphRAG before agentic RAG)
- [ ] Current product names are used with the customer, and the real ADK class names in code
- [ ] Built-in grounding tools are isolated on their own agents or use the bypass flag
- [ ] The instruction says to search first, cite, and decline when the data has no answer
- [ ] Data store or corpus location is compatible with the model location and data-residency needs
- [ ] The runtime identity has read-only data roles and nothing broader
- [ ] Session storage is persistent in every deployed environment
- [ ] Memory Bank is scoped per user and only receives conversation content
- [ ] Eval cases cover both "answer is in the data" and "answer is not in the data"
- [ ] Search and Maps attribution requirements are met in the UI

## Reference links

- Grounding with Agent Search: `https://docs.cloud.google.com/gemini/platform/models/tools/grounding/grounding-with-agent-search`
- RAG Engine overview and regions: `https://docs.cloud.google.com/gemini/platform/build/rag-engine/rag-overview`
- Check grounding: `https://docs.cloud.google.com/generative-ai-app-builder/docs/check-grounding`
- GraphRAG reference architecture: `https://docs.cloud.google.com/architecture/gen-ai-graphrag-spanner`
- Memory Bank: `https://docs.cloud.google.com/gemini/platform/scale/memory-bank`
- ADK memory and sessions: `https://adk.dev/sessions/memory/`
- ADK integrations (Agent Search, Knowledge Engine, Google MCP, MCP Toolbox, BigQuery): `https://adk.dev/integrations/`
- MCP Toolbox for Databases: `https://mcp-toolbox.dev` and `https://github.com/googleapis/mcp-toolbox`
- Recipes: `https://github.com/google/adk-recipes` (`rag-agent-search`, `rag-vector-search`, `cross-session-memory`)
- Source guide: Google Cloud, "Startup technical guide: AI agents" (2025)
