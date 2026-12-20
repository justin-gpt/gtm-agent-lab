---
name: gemini-enterprise-agent-builder
description: Build agents on Google Cloud without code and get custom agents in front of employees. Covers Gemini Enterprise Workflow Builder (formerly Agentspace Agent Designer), the studio's Agent builder, registering ADK and A2A agents, and skills and MCP servers on the new Gemini plans.
license: version 1.0.0
---

# Gemini Enterprise Agent Builder

## Purpose

This skill covers the no-code and low-code half of Google Cloud's "Startup technical guide: AI agents" (Google Agentspace, Agent Designer, Agent Gallery) and the step the guide leaves short: putting a custom agent where employees can use it. Every product name in that part of the guide has changed, so this skill maps each to what exists now and gives the current steps.

## When to Use This Skill

- A business user wants an agent or an automated workflow without writing code
- A cloud team wants to prototype an agent visually and take the code afterward
- An ADK or A2A agent has to appear in the Gemini Enterprise web app
- Someone asks about Agentspace, Agent Designer or Agent Gallery
- Adding skills or a custom MCP server to the newer Gemini for business plans

Choosing between a no-code tier and ADK is the job of `gcp-agent-advisor`. Writing ADK code is `gcp-adk-agent-builder`. Deploying is `gcp-agent-deployment`.

**Currency note:** verified in December 2026 against the Gemini Enterprise and Gemini platform docs and Agents CLI 1.18.1. Console steps were read from the docs, not clicked through, and consoles change faster than docs. If a button is missing, look for a renamed one before concluding the feature is gone.

## READ THIS FIRST

| The guide says | Current |
|---|---|
| Google Agentspace | **Gemini Enterprise** |
| Agent Designer | **Workflow Builder** (chat agents and workflows) |
| Agent Gallery | Still Agent Gallery, inside the Gemini Enterprise web app |
| Vertex AI Studio | **The studio** on the Gemini platform. Its visual agent designer is **Agent builder** (Preview) under **Build > Agents** |
| Agent Garden | Still Agent Garden: prebuilt agents and samples on the Gemini platform |
| Vertex AI Agent Engine | Agent Runtime |
| Vertex AI Search data stores | Agent Search data stores |
| Agent Starter Pack `register-gemini-enterprise` | `agents-cli publish gemini` |

**Two products carry the Gemini Enterprise name. Find out which one the customer has before giving any steps.**

| | Classic Gemini Enterprise | Gemini for business plans |
|---|---|---|
| Plans | Gemini Enterprise app in a Google Cloud project | Enterprise, Enterprise Plus, Pay-as-you-go |
| Shape | An app with assistants, data stores and an Agent Gallery | A personal agent that carries out tasks |
| You extend it with | Workflow Builder agents, registered ADK, A2A and Dialogflow agents | Skills, plugins, connectors, custom MCP servers |
| Admin surface | Google Cloud console, Gemini Enterprise page | Gemini admin console |
| Docs path | `docs.cloud.google.com/gemini/enterprise/docs/` | `docs.cloud.google.com/gemini-enterprise/client/enterprise` |

A third name collision: "Agent builder" in the studio is a developer tool on the Gemini platform. It is not Workflow Builder, and what it deploys lands on Agent Runtime, not in the Gemini Enterprise app, until someone registers it.

## Step 1: Pick the path

| Situation | Path |
|---|---|
| Business user, conversational helper over connected data | A. Workflow Builder chat agent |
| Business user, multi-step process with a trigger, schedule or approval | B. Workflow Builder workflow |
| Developer or cloud team, visual prototype that becomes ADK code | C. Studio Agent builder |
| An ADK agent already exists and employees need it | D. Deploy to Agent Runtime, then register it |
| The agent runs on Cloud Run, GKE or another vendor's platform | E. Register it over A2A |
| A repeatable personal task on the newer Gemini plans | F. A skill |
| An internal system the newer Gemini plans must reach | F. A custom MCP server |

Move from no-code to ADK when the agent needs custom tools, strict control over the order of steps, its own evaluation suite, or CI/CD.

## Path A: Workflow Builder chat agent

Prerequisites: a Gemini Enterprise app with data sources connected, and an admin has turned on **Enable Agent Gallery** and **Enable chat agents** in the app's feature settings.

1. Open the Gemini Enterprise web app. Click **+ New agent > Chat agent**.
2. Describe the agent's purpose and behavior in the prompt.
3. Optional: **Manage your data** to choose which connected sources it may use, and **Add files** for reference material.
4. Submit. Test in the **Preview** tab and refine by chatting in the left pane.
5. Open the **Flow** tab to edit the main agent and add subagents by hand.
6. Publish and share with specific users or groups.

- Give each subagent one job. Start with the core task and add complexity after it works.
- Uploaded knowledge files load into the model's context on every turn, up to 800,000 tokens combined. Put large libraries (long manuals, documents over about 100 pages) in a connected data store and enable it under **Manage your data**.
- The agent can only use the connectors, tools and permissions the admin has provisioned. That is the governance model, not a bug.

## Path B: Workflow Builder workflow

Prerequisite: an admin has turned on **Enable Workflow Builder**.

1. **+ New agent > Workflow**. Describe it in natural language, or click **Build manually** for the visual editor.
2. Set the trigger. The default is manual with optional **Input fields**. Change it to a schedule or event in the configuration pane.
3. **+ Add step** for each action. A **Gemini Agent** step can carry reusable skills.
4. Run it in the **Test** tab.
5. Click **Turn on** to make it live.

Use a chat agent when the user's input drives what happens next. Use a workflow when the sequence is fixed, when it must run on a schedule, or when a person has to approve a step.

## Path C: Studio Agent builder (Preview)

For people with a Google Cloud project and the Agent Platform User role (`roles/aiplatform.user`).

1. In the Google Cloud console open the studio and select **Build > Agents**.
2. Describe the agent in the prompt composer, start from a template, or open a blank canvas.
3. Use the **Flow** tab to shape it and the **Preview** tab to test. **Save** before adding tools that need it.
4. Click **Get code** to copy the generated `agent.py`, or **Deploy** to create an Agent Runtime instance.

Limits to state up front:
- One root agent and a single level of subagents. Subagents can be local or agents published in Agent Registry.
- Tools: Google Search and URL Context toggles, plus MCP servers from Agent Registry (available after the first save). Direct MCP servers and direct Agent Search data stores are deprecated here in favor of the registry.
- Knowledge files: up to 10 files of 2 MB each, PDF or plain text, on the root agent only.
- The deploy region is fixed to `us-west1`. Select **Deploy as A2A** if other agents should call it.
- Agents with 3-legged OAuth tools or legacy tools cannot deploy from the UI. Use **Get code** and deploy by hand.
- A deployed agent has its own identity. The deploy dialog offers to grant missing roles.

The generated code is ADK, so a prototype can continue in `gcp-adk-agent-builder` once it outgrows the canvas.

## Path D: Register an ADK agent hosted on Agent Runtime

Prerequisites: the Gemini Enterprise Admin role, the Discovery Engine API enabled, an existing Gemini Enterprise app, and the agent deployed on Agent Runtime.

**Check locations first.** A mismatch is an error.

| App location | Allowed Agent Runtime regions |
|---|---|
| `global` | Any supported region |
| `us` | Regions starting `us-` |
| `eu` | Regions starting `europe-` |

With Agents CLI, from the project that holds `deployment_metadata.json`:

```bash
agents-cli publish gemini --list          # shows the Gemini Enterprise apps in the project
agents-cli publish gemini \
    --gemini-app-id projects/123456/locations/global/collections/default_collection/engines/my-app
```

In the console: **Gemini Enterprise > your app > Agents > Add agent > Custom agent via Agent Runtime**. Add an authorization if the agent needs one, then enter the agent name, a description, and the resource path `projects/PROJECT_ID/locations/LOCATION/reasoningEngines/RESOURCE_ID`. Then share the agent with users or groups.

- **Write the description for a router.** A model reads it to decide whether to invoke the agent for a user's request. Say what the agent does and when to use it.
- **OAuth.** If the agent acts on a user's data, create an OAuth client (web application) with the redirect URIs `https://vertexaisearch.cloud.google.com/oauth-redirect` and `https://vertexaisearch.cloud.google.com/static/oauth/oauth.html`, and add it as an authorization. The domain is still the old one. The user creates the client and enters its secret in the console themselves.
- **Identity.** The agent receives the user's email address, so it can personalize and enforce per-user permissions.
- **Citations.** Built-in grounding tools show sources automatically. Custom retrieval tools must fill `grounding_metadata` on the final event to get citation links.
- **Speed.** Avoid deep chains of sub-agents, set `min_instances` so users do not wait on cold starts, call models on the `global` endpoint, and put timeouts on tool calls.
- Voice and live agents cannot be published. The app has no live transport.
- Registering needs an explicit yes from the user: it puts the agent in front of other people.

## Path E: Register an A2A agent

For agents on Cloud Run, GKE or outside Google Cloud. Prerequisites as in Path D, plus a reachable A2A endpoint.

```bash
agents-cli publish gemini \
    --agent-card-url https://support-agent-abc123.us-east1.run.app/a2a/app/.well-known/agent-card.json \
    --gemini-app-id projects/123456/locations/global/collections/default_collection/engines/my-app
```

In the console: **Agents > Add agent > Custom agent via A2A**, then paste the agent card JSON. Google's minimal example has these fields, including an icon as a data URI:

```json
{
  "protocolVersion": "0.3",
  "name": "Support agent",
  "description": "Answers order and refund questions for the support team.",
  "url": "https://support-agent.example.com/a2a",
  "iconUrl": "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciLz4=",
  "version": "1.0.0",
  "capabilities": {},
  "skills": [
    {"id": "order-status", "name": "Order status", "description": "Looks up the status of an order.", "tags": []}
  ],
  "defaultInputModes": ["text/plain"],
  "defaultOutputModes": ["text/plain"]
}
```

- **Protocol version.** Gemini Enterprise speaks the A2A v0.3 streaming mechanism. An agent built on A2A 1.0 or later must use the SDK's compatibility layer (`a2a.compat.v0_3` in Python).
- **Cloud Run.** If the agent uses a default `run.app` URL and requires authentication, grant Cloud Run Invoker (`roles/run.invoker`) on the service to `service-PROJECT_NUMBER@gcp-sa-discoveryengine.iam.gserviceaccount.com`.
- Card paths: Python and TypeScript scaffolds serve `/a2a/{app_name}/.well-known/agent-card.json`. Go, Java and Kotlin serve `/.well-known/agent-card.json`.
- An ADK agent on Agent Runtime can register either way. Prefer the ADK registration in Path D.
- A2A agents already listed in Agent Registry can be imported into an app instead of pasted.

## Path F: Skills and MCP servers on the newer Gemini plans

**Skills** make Gemini follow the same instructions each time for a repeatable task. In Gemini on the web: **Customize > Skills > Add skill**, then create with Gemini, fill in the form, or upload.

Upload format:

| Rule | Limit |
|---|---|
| `name` | Required. 1 to 64 characters, lowercase letters, digits and hyphens, no leading, trailing or double hyphen |
| `description` | Required. 1 to 1,024 characters. Says what the skill does and when to use it |
| `license`, `metadata` | Optional |
| Body | Markdown, up to 500,000 characters |
| Zip package | 500 KB compressed, 10 MB uncompressed, 1 MB per file, 100 files, 10 folder levels |

- Uploaded and created skills are security-scanned unless the admin turned scanning off. A skill that fails the scan is blocked.
- Write the description with the words users actually type, and keep one workflow per skill.
- A `SKILL.md` written for another agent platform uploads unchanged if its frontmatter meets these rules.

**Custom MCP servers** connect internal systems when no prebuilt connector exists. An admin adds them in the Gemini admin console under **Library > Connectors > Add MCP Server**.

- StreamableHTTP transport only. Legacy SSE is not supported.
- The server needs a public HTTPS endpoint, and with OAuth the identity provider must be reachable from the internet.
- OAuth uses the authorization-code flow with a client secret. Set the redirect URI to `https://vertexaisearch.cloud.google.com/oauth-redirect`.
- On Cloud Run with authentication, grant Cloud Run Invoker to the Gemini service agent.

**Governance.** Admins review agents, skills, plugins and MCP servers under **Library** in the Gemini admin console, and can suspend or delete an agent there. Suspending stops its running tasks and keeps its settings.

## Examples

✅ "Which Gemini Enterprise do you have: an app in a Google Cloud project, or the Enterprise or Enterprise Plus plan with the Gemini admin console?"
❌ Giving Workflow Builder steps to a customer on the newer plans, where the extension points are skills and MCP servers.

✅ Agent description: "Looks up order status and issues refunds under 100 USD for the support team. Use for questions about a specific order."
❌ Agent description: "Support agent."

✅ A 300-page policy manual in a connected data store.
❌ The same manual uploaded as a knowledge file and loaded into context on every turn.

## Troubleshooting

| Symptom | Cause and fix |
|---|---|
| No **+ New agent** option, or no Workflow choice | The admin has not enabled Agent Gallery, chat agents or Workflow Builder for the app |
| The agent cannot see a data source | The source is not connected to the app, or not enabled under **Manage your data** |
| Location error when registering | App and Agent Runtime locations are incompatible. See the table in Path D |
| HTTP 403 on `publish gemini` | Missing Discovery Engine Editor on the app's project, or the Cloud Run invoker grant |
| "Gemini app ID is required" | Pass `--gemini-app-id` or set `GEMINI_APP_ID` |
| `--registration-type is required` | No `deployment_metadata.json`. Pass `--registration-type adk` or `a2a` |
| "Could not fetch agent card" | Wrong card path for the language, the service is down, or auth is missing |
| "Session not found" after registering | The agent image has an old platform SDK. Upgrade it, redeploy, register again |
| Registered agent is never chosen | The description does not say when to use it |
| A2A agent connects, then streaming fails | The agent speaks A2A 1.0 only. Add the v0.3 compatibility layer |
| Studio **Deploy** button is missing | The agent uses 3-legged OAuth or legacy tools, or it is unsaved. Use **Get code** |
| Skill upload is rejected | Frontmatter rule broken, a size limit exceeded, or the security scan failed |
| Custom MCP server will not connect | SSE transport, a private endpoint, or a public-client OAuth flow without a secret |

## Quality Checklist

- [ ] Confirmed which Gemini Enterprise product and plan the customer has
- [ ] Used current names with the customer and mapped any old names they use
- [ ] Chose the lightest path that meets the need, and said when ADK becomes the better choice
- [ ] Admin feature toggles and roles were checked before building
- [ ] Large reference material sits in a data store, not in knowledge files
- [ ] App location and Agent Runtime region are compatible
- [ ] The agent's description tells a router what it does and when to use it
- [ ] OAuth clients and secrets were created and entered by the user, not passed through chat
- [ ] Publishing, registering and sharing happened only after an explicit yes
- [ ] The agent was tested as an ordinary user would reach it
- [ ] A2A agents meet the v0.3 streaming requirement
- [ ] Limits of Preview features were stated plainly

## Reference links

- Gemini Enterprise agents overview: `https://docs.cloud.google.com/gemini/enterprise/docs/agents-overview`
- Workflow Builder: `https://docs.cloud.google.com/gemini/enterprise/docs/workflow-builder`
- Register ADK agents: `https://docs.cloud.google.com/gemini/enterprise/docs/register-and-manage-an-adk-agent`
- Register A2A agents: `https://docs.cloud.google.com/gemini/enterprise/docs/register-and-manage-an-a2a-agent`
- Studio and Agent builder: `https://docs.cloud.google.com/gemini/platform/studio/design-agents`
- Gemini for business plans: `https://docs.cloud.google.com/gemini-enterprise/client/enterprise`
- Create skills: `https://docs.cloud.google.com/gemini-enterprise/client/enterprise/web/create-skills`
- Custom MCP servers: `https://docs.cloud.google.com/gemini-enterprise/client/enterprise/admin/custom-mcp-server`
- Agents CLI publish skill: `https://github.com/google/agents-cli/tree/main/skills/google-agents-cli-publish`
- Source guide: Google Cloud, "Startup technical guide: AI agents" (2025)
