---
name: gcp-agent-deployment
description: Deploy an ADK agent to Google Cloud on Agent Runtime (formerly Vertex AI Agent Engine), Cloud Run or GKE with Agents CLI, the ADK CLI or the platform SDK. Covers identity, secrets, sessions, networking, testing and rollback. Use when taking an agent to dev or production.
license: version 1.0.0
---

# GCP Agent Deployment

## Purpose

This skill takes a working ADK agent to Google Cloud. It covers the runtime choice from Google Cloud's "Startup technical guide: AI agents" (Agent Engine, Cloud Run or GKE) and the deployment workflow that replaced the guide's Agent Starter Pack, using current names, commands and defaults.

## When to Use This Skill

- Choosing between Agent Runtime, Cloud Run and GKE
- Deploying, redeploying, testing or rolling back an agent
- Setting up the agent's identity, IAM roles, secrets, sessions or private networking
- Translating Agent Starter Pack or Agent Engine instructions into today's commands
- Explaining why a deployed agent returns 403, loses sessions or cannot reach a database

Agent code belongs to `gcp-adk-agent-builder`. Evaluation gates, CI/CD and observability belong to `gcp-agentops`. Publishing into Gemini Enterprise belongs to `gemini-enterprise-agent-builder`.

**Currency note:** verified in December 2026 against Agents CLI 1.18.1, `google-adk` 2.17.1, `google-cloud-agentplatform` 2.13.0 and the Gemini platform docs. Command flags were read from each tool's `--help`. Nothing here was run against a live project, so treat `--help` and `--dry-run` as the final word. Agents CLI 2.0 is in alpha, so re-check flags after an upgrade.

## READ THIS FIRST

**Never run a deploy, a `terraform apply`, an `infra ... --apply` or a push to a deploying branch without an explicit yes from the user in this conversation.** Show the plan or the dry run first. A standing "go ahead and ship it" from earlier does not cover a later redeploy.

Names and commands that changed since the guide:

| The guide and older material say | Current |
|---|---|
| Vertex AI Agent Engine | **Agent Runtime**. The resource is still `reasoningEngines`, and env vars still say `AGENT_ENGINE` |
| `adk deploy agent_engine` | Unchanged. There is no `adk deploy agent_runtime` |
| Agent Starter Pack | **Agents CLI** (`google-agents-cli`). Starter Pack was archived in November 2026 |
| `agent-starter-pack create ... -d agent_engine` | `agents-cli create ... -d agent_runtime` |
| `agent-starter-pack enhance` / `upgrade` | `agents-cli scaffold enhance` / `scaffold upgrade` |
| `agent-starter-pack setup-cicd` | `agents-cli infra cicd` |
| `register-gemini-enterprise` | `agents-cli publish gemini` |
| `import vertexai`, `client.agent_engines`, `vertexai.agent_engines.AdkApp` | `import agentplatform`, `client.runtimes`, `agentplatform.frameworks.AdkApp`. Google's own pages still mix both |
| A staging bucket is required | `--staging_bucket` is deprecated and ignored |
| Agents run as a shared service account | New agents default to **Agent Identity**, a per-agent principal |
| Vertex AI User role | Agent Platform User. The ID is still `roles/aiplatform.user` |

## Step 1: Choose the runtime

Recommend Agent Runtime unless a row below rules it out.

| | Agent Runtime | Cloud Run | GKE |
|---|---|---|---|
| Operations | Managed, built for agents | You own the Dockerfile, Terraform and networking | You own a cluster |
| Sessions and memory | Managed Sessions and Memory Bank | In-memory, Cloud SQL, or managed sessions | Same as Cloud Run |
| Networking | VPC-SC, Private Service Connect interface | Full VPC, ingress rules, IAP | Full Kubernetes networking |
| Rollback | Fix forward and redeploy | Shift traffic to an earlier revision | `kubectl rollout undo` |
| Cost shape | vCPU and memory hours, scales to zero | Instance time plus any minimum instances | Node pools |
| ADK languages (Agents CLI templates) | Python, Go | Python, Go, TypeScript, Java, Kotlin | Python, Go |

Choose Cloud Run when you need a custom UI behind IAP, public event triggers, or a language Agent Runtime does not take. Choose GKE when the organization already runs its services there or needs GPUs for self-hosted models. An agent that needs per-user OAuth consent (Drive, Calendar) belongs on Agent Runtime, registered with Gemini Enterprise.

## Step 2: Prepare the project

1. A Google Cloud project with billing. Use a sandbox project for first runs: the CLI acts with every role the signed-in user holds.
2. Enable the Gemini platform API (`aiplatform.googleapis.com`) and Cloud Resource Manager. Agent Runtime also uses Cloud Storage, Logging, Monitoring, Telemetry and Trace.
3. The deployer needs Agent Platform User (`roles/aiplatform.user`). That role does not include direct access to sessions or memories.
4. Authenticate: `gcloud auth login` and `gcloud auth application-default login`.
5. Remove secrets from the project `.env`. **Agents CLI copies every `.env` entry into the deployed service's environment.**

## Step 3: Deploy

### Path A: Agents CLI (recommended)

Works on a project created with `agents-cli create`. To add a target to a prototype, run `agents-cli scaffold enhance --deployment-target agent_runtime` first.

```bash
agents-cli info                                   # language, target, root agent name
agents-cli deploy --project my-dev-project --dry-run    # prints the plan after read-only checks
# show the plan, get an explicit yes, then:
agents-cli deploy --project my-dev-project
agents-cli deploy --status                        # after a timeout or --no-wait
```

- Always pass `--project`. Without it the CLI takes the project from `gcloud config`.
- A deploy takes 5 to 10 minutes and continues server-side if the command is interrupted. Check with `--status` instead of starting a second deploy.
- `deploy` writes `deployment_metadata.json`. Keep it out of git: a committed dev ID makes CI update the dev agent.
- Sizing: `--cpu`, `--memory`, `--concurrency`, `--min-instances`, `--max-instances`. Raise memory together with concurrency. `--min-instances` defaults to 0, so the first request after idle is a cold start.
- `--update-only` fails instead of creating a second agent. Use it when Terraform created the resource.

### Path B: ADK CLI

For an agent folder with no scaffold.

```bash
adk deploy agent_engine --project=my-dev-project --region=us-central1 \
    --display_name="Support agent" support_agent

adk deploy cloud_run --project=my-dev-project --region=us-central1 \
    --service_name=support-agent --a2a support_agent

adk deploy gke --project=my-dev-project --region=us-central1 \
    --cluster_name=agents support_agent
```

Useful flags: `--otel_to_cloud` (traces and logs to Cloud Observability), `--session_service_uri`, `--memory_service_uri`, `--service_account`, and on Cloud Run `--with_ui` to ship the dev UI (not for production).

### Path C: Platform SDK

Use when deployment must happen from Python, for example in a notebook or a custom pipeline.

```python
import agentplatform
from agentplatform import types
from agentplatform.frameworks import AdkApp

client = agentplatform.Client(project="my-dev-project", location="us-central1")

def deploy_to_agent_runtime(root_agent):
    return client.runtimes.create(
        agent=AdkApp(agent=root_agent),
        config={
            "display_name": "support-agent",
            "requirements": ["google-adk==2.17.1", "google-cloud-agentplatform==2.13.0"],
            "identity_type": types.IdentityType.AGENT_IDENTITY,
            "min_instances": 1,
            "max_instances": 10,
            "resource_limits": {"cpu": "4", "memory": "8Gi"},
            "container_concurrency": 9,          # recommended: 2 x cpu + 1
        },
    )
```

- Pin the same package versions in `requirements` that you run locally.
- CPU accepts 1, 2, 4, 6 or 8. Memory accepts 1Gi to 32Gi.
- Other sources exist: local source files (`source_packages`, `entrypoint_module`, `entrypoint_object`, `class_methods`), a Dockerfile, a container image, a public Git repository, or a Developer Connect link.
- If the project already uses `import vertexai` and `client.agent_engines`, stay consistent with it. Both SDKs reach the same service. Do not mix them in one file.

### Path D: Console

Agents designed in the studio's Agent builder deploy from its **Deploy** button to an Agent Runtime instance. See `gemini-enterprise-agent-builder`.

## Step 4: Identity, roles and secrets

**Identity.** With Agent Identity each agent runs as its own `principal://...`, which `deploy` prints. By default it holds only logging, model calling and access to its own sessions, memories and sandboxes. Grant it exactly the extra roles its tools need (for example BigQuery Data Viewer). The alternative is a custom service account passed with `--service-account`. Avoid adding roles to the shared default service agent, because every agent in the project inherits them.

**Secrets.** Never accept a secret value in chat and never put one in `.env`, code or a flag. The user creates it in their own shell, then the agent reads it by name:

```bash
echo -n "$API_KEY" | gcloud secrets create ORDERS_API_KEY --project="$PROJECT_ID" --data-file=-
gcloud secrets add-iam-policy-binding ORDERS_API_KEY --project="$PROJECT_ID" \
    --member="principal://AGENT_IDENTITY_PRINCIPAL" --role="roles/secretmanager.secretAccessor"
agents-cli deploy --project "$PROJECT_ID" --secrets "ORDERS_API_KEY=ORDERS_API_KEY"
```

- Grant `secretAccessor` on the one secret, not project-wide.
- With Agent Identity the principal exists only after the first deploy, and on that first deploy the container starts once before env vars and secrets apply. So the code must start without its secrets: read them when a tool runs, not at import. Deploy, grant the role, then redeploy with `--secrets`.
- On Agent Runtime `--secrets` replaces the agent's secret list. On Cloud Run it adds to it. GKE pods read secrets through Kubernetes Secrets or Workload Identity.
- A 403 straight after a grant is usually IAM propagation. Wait a few minutes and retry.
- Anyone who can update the agent can run code as its identity. Restrict `aiplatform.reasoningEngines.update`.

## Step 5: Sessions, networking and gateways

- **Sessions.** Agent Runtime gives managed sessions with no code. On Cloud Run and GKE choose at scaffold time with `--session-type`: `in_memory` (lost on restart, prototypes only), `cloud_sql`, or `agent_platform_sessions`.
- **Model location.** `GOOGLE_CLOUD_LOCATION` is where the model runs. The scaffold sets `global`. For data residency set a region or `eu` / `us` in both `.env` and the Terraform `service.tf`.
- **Private networks.** Agent Runtime cannot reach a VPC by default. Create a network attachment and deploy with `--network-attachment`. Private Service Connect settings are fixed at creation: changing them means deleting the agent, which loses its ID and managed sessions.
- **Cloud Run access.** Every Cloud Run deploy is private (`--no-allow-unauthenticated`). Callers need an identity token. Use `--ingress internal` to keep it inside the VPC, or `--iap` to put a Google sign-in in front.
- **Agent Gateway.** The governed entry and exit point for agent traffic. Bind an Agent Runtime agent with `--agent-gateway-egress` and `--agent-gateway-ingress`. It requires Agent Identity, and the gateway itself is created with Terraform or the console.

## Step 6: Test the deployed agent

```bash
agents-cli run --url "https://us-central1-aiplatform.googleapis.com/v1/projects/my-dev-project/locations/us-central1/reasoningEngines/1234567890" \
    --mode a2a "What can you do?"
```

`run --url` handles auth, sessions and streaming. Without Agents CLI, an ADK agent on Agent Runtime takes two REST calls: create a session, then stream a query.

```bash
BASE="https://us-central1-aiplatform.googleapis.com/v1/projects/my-dev-project/locations/us-central1/reasoningEngines/1234567890"
curl -H "Authorization: Bearer $(gcloud auth print-access-token)" -H "Content-Type: application/json" \
    "${BASE}:query" -d '{"class_method": "async_create_session", "input": {"user_id": "u_123"}}'
curl -H "Authorization: Bearer $(gcloud auth print-access-token)" -H "Content-Type: application/json" \
    "${BASE}:streamQuery?alt=sse" \
    -d '{"class_method": "async_stream_query", "input": {"user_id": "u_123", "session_id": "SESSION_ID", "message": "Where is order A-1001?"}}'
```

- Cloud Run: send `Authorization: Bearer $(gcloud auth print-identity-token)`, or tunnel with `gcloud run services proxy`.
- GKE: the service is internal. `kubectl port-forward svc/SERVICE 8080:8080 -n NAMESPACE`, then call `http://127.0.0.1:8080`.
- Logs: `gcloud logging read "resource.type=aiplatform.googleapis.com/ReasoningEngine" --project=PROJECT --limit=50`.
- The deploy is done when the deployed agent answers a real prompt, not when the command exits.

## Step 7: Expose and register

- **A2A.** Scaffolded agents serve an agent card. Python and TypeScript serve it at `/a2a/{app_name}/.well-known/agent-card.json`. Go, Java and Kotlin serve it at `/.well-known/agent-card.json`. On Agent Runtime the container's routes sit behind an `/api` passthrough.
- **Agent Registry (Preview).** Agent Runtime agents register automatically on deploy. Manage entries with `gcloud agent-registry`.
- **Gemini Enterprise.** `agents-cli publish gemini --gemini-app-id ...` after the dev deploy. See `gemini-enterprise-agent-builder`.

## Updating and rolling back

- Redeploys go through the same approval gate, after the evals pass again.
- Agent Runtime: Google's Agents CLI guidance is to fix forward and redeploy. The SDK exposes `client.runtimes.revisions`, so check the current docs before promising a revision rollback.
- Cloud Run: `gcloud run services update-traffic SERVICE --to-revisions=REVISION=100 --region=REGION`.
- GKE: `kubectl rollout undo deployment/NAME -n NAMESPACE`.
- If Terraform owns the agent, provision with `agents-cli infra single-project` before the first deploy. Deploying first and applying Terraform later leaves two agents.

## Examples

✅ Dry run, show the plan, wait for a yes, deploy to a named project, test with a real prompt.
❌ `agents-cli deploy --no-confirm-project` on whatever project `gcloud` points at.

✅ `--secrets "ORDERS_API_KEY=ORDERS_API_KEY"` with `secretAccessor` on that one secret.
❌ `ORDERS_API_KEY=sk-...` in `.env`, which is copied into the service's environment.

✅ `-d agent_runtime` with Agents CLI and `adk deploy agent_engine` with the ADK CLI.
❌ `uvx agent-starter-pack create` in new work.

## Troubleshooting

| Symptom | Cause and fix |
|---|---|
| `No such command 'agent_runtime'` from `adk deploy` | The ADK subcommand is still `agent_engine` |
| Deploy command timed out | It is still running server-side. Poll `agents-cli deploy --status` |
| A second agent appeared | `deployment_metadata.json` was missing or Terraform was applied after a manual deploy. Use `--update-only`, delete the duplicate with the user's consent |
| 403 from a tool in production, fine locally | Locally you ran as yourself. Grant the role to the agent's identity |
| 403 reading a secret | `secretAccessor` missing on that secret for the runtime identity, or granted before the principal existed |
| 403 calling Cloud Run | Missing identity token. The service is private by default |
| Sessions lost after a redeploy on Cloud Run or GKE | `in_memory` session type. Move to `cloud_sql` or `agent_platform_sessions` |
| Agent cannot reach an internal API or database | No network attachment on Agent Runtime, or no VPC egress on Cloud Run |
| Slow first response | Cold start. Set `--min-instances 1` and accept the idle cost |
| Out-of-memory restarts under load | Concurrency raised without memory. Scale both |
| "Session not found" after registering with Gemini Enterprise | Old platform SDK in the image. Upgrade, redeploy, re-register |
| Deployed agent behaves differently from local | Unpinned dependencies or a different model location. Pin versions and compare env vars |

## Quality Checklist

- [ ] Runtime chosen for a stated reason, not by habit
- [ ] Target project named explicitly and confirmed by the user
- [ ] Evals and tests passed after the last code change
- [ ] Dry run or Terraform plan shown, and an explicit yes received for this deploy
- [ ] No secrets in `.env`, code, flags, logs or chat
- [ ] The agent runs as its own identity with only the roles its tools need
- [ ] Secrets come from Secret Manager, granted per secret
- [ ] Session storage is persistent outside prototypes
- [ ] Model location and data residency set in both `.env` and Terraform
- [ ] `deployment_metadata.json` and `*.tfstate` are gitignored
- [ ] The deployed agent answered a real prompt, and logs and traces show it
- [ ] The rollback path for this runtime is written down

## Reference links

- Agent Runtime setup: `https://docs.cloud.google.com/gemini/platform/build/runtime/setup`
- Deploy an agent (SDK sources, sizing, secrets): `https://docs.cloud.google.com/gemini/platform/scale/runtime/deploy-an-agent`
- Agent Identity: `https://docs.cloud.google.com/gemini-enterprise-agent-platform/scale/runtime/agent-identity`
- Agent Gateway: `https://docs.cloud.google.com/gemini-enterprise-agent-platform/govern/gateways/agent-gateway-overview`
- ADK deployment guides: `https://adk.dev/deploy/`
- Agents CLI docs: `https://google.github.io/agents-cli/` and deploy skill source: `https://github.com/google/agents-cli/tree/main/skills/google-agents-cli-deploy`
- Agent Registry: `https://docs.cloud.google.com/agent-registry/manage-agents`
- Source guide: Google Cloud, "Startup technical guide: AI agents" (2025)
