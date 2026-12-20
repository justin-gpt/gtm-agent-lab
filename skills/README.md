# Google Cloud Agent Skills

**[GTM Agent Lab](../README.md)** · [Agent Development Kit docs](https://adk.dev) · [Agents CLI](https://google.github.io/agents-cli/)

What does a coding agent need to know to build an agent on Google Cloud today, when most of what it learned has been renamed?

Google Cloud's "Startup technical guide: AI agents" lays out a sound method: define the agent, ground it, deploy it, then evaluate and secure it. The guide dates from late 2025. Since then ADK 2.x deprecated the workflow agents it teaches, Agent Engine became Agent Runtime, Agents CLI replaced the Agent Starter Pack and Agentspace became Gemini Enterprise. These five skills keep the guide's method and give an assistant the current names, commands and code.

| Skill | Use it to |
| --- | --- |
| [gcp-adk-agent-builder](gcp-adk-agent-builder/SKILL.md) | Write ADK 2.x agents, tools, graph workflows and sub-agent teams, and connect them over MCP and A2A |
| [gcp-agent-grounding-memory](gcp-agent-grounding-memory/SKILL.md) | Ground an agent with Agent Search, RAG Engine or GraphRAG, and add sessions and Memory Bank |
| [gcp-agent-deployment](gcp-agent-deployment/SKILL.md) | Deploy to Agent Runtime, Cloud Run or GKE with a per-agent identity, managed secrets and a rollback path |
| [gcp-agentops](gcp-agentops/SKILL.md) | Evaluate in four layers, gate releases, verify telemetry and add guardrails |
| [gemini-enterprise-agent-builder](gemini-enterprise-agent-builder/SKILL.md) | Build without code in Workflow Builder or the studio, and register ADK and A2A agents |

Each skill opens with a table that maps the guide's names to the current ones, then gives steps, a troubleshooting table and a checklist.

## Use a skill

Each folder holds one `SKILL.md` with `name`, `description` and `license` frontmatter. Copy the folder into the skills directory your assistant reads, or zip the folder and upload it where your assistant accepts skills. The frontmatter also fits the `SKILL.md` upload format Google documents for its Gemini for business plans. That upload has not been tested.

The skills point to each other by name. Two of them also mention `gcp-agent-advisor` and `a2a-agent-integration` for neighboring questions. Those two are not in this repository, and the five here work without them.

## What was checked

Checked in December 2026 against `google-adk` 2.17.1, Agents CLI 1.18.1, `google-cloud-agentplatform` 2.13.0 and Google's public documentation.

| Check | Result |
| --- | --- |
| Python blocks | All 17 ran offline against that ADK release |
| Agent behavior | An agent turn, a graph workflow run and a trajectory evaluation ran with a scripted model in place of Gemini |
| Evaluation files | The ADK sample test file and config load in ADK's own schemas |
| Command flags | Read from each tool's `--help` |
| Live Google Cloud | Not tested. No deploys, no model calls, no hosted evaluations |
| Console steps | Taken from the documentation, not clicked through |

Product names and flags in this area changed several times in 2026. Treat `--help`, `--dry-run` and the linked pages as the final word.

## Data boundaries

Every example uses made-up projects, orders and URLs, in line with [SECURITY.md](../SECURITY.md). The skills tell an assistant to ask before any deploy or Terraform apply, and to keep secrets out of chat, code and `.env` files. Keep it that way if you adapt them: put real project IDs, customer names and policies in a private copy.

These are independent notes drawn from Google's public documentation. Google does not endorse or maintain them. A few short code samples are adapted from the ADK documentation and the Agents CLI repository, both published under Apache 2.0.
