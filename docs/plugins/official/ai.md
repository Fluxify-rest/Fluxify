---
title: fluxify/ai
description: Official AI plugin for Fluxify adding LLM Call, Agent, Tool, MCP Tools, Memory and Memory Migration blocks, with install steps and links to its docs.
---

# fluxify/ai

`fluxify/ai` is the official AI plugin for Fluxify. It adds model calls, tool-using agents, remote MCP tools and database-backed conversation memory as blocks on the canvas.

Every block returns its full result (text, token usage and agent steps) and traces model and tool calls in your run's trace. Conversation memory stays in tables or collections in your own database.

- **Docs site:** [fluxify-rest.github.io/ai](https://fluxify-rest.github.io/ai/) ([`llms.txt`](https://fluxify-rest.github.io/ai/llms.txt) for AI agents)
- **Repository:** [Fluxify-rest/ai](https://github.com/Fluxify-rest/ai)
- **npm package:** `@fluxify/ai`

## What it gives

| Block | What it does |
| :--- | :--- |
| [LLM Call](https://fluxify-rest.github.io/ai/blocks/llm-call) | Single model call returning text or a JSON object validated against a schema, with optional SSE streaming |
| [Agent](https://fluxify-rest.github.io/ai/blocks/agent) | Model loop with **tools**, **memory** and **onStep** handles, plus optional SSE streaming |
| [Tool](https://fluxify-rest.github.io/ai/blocks/tool) | Defines a tool for an Agent whose **execute** chain runs your own blocks |
| [MCP Tools](https://fluxify-rest.github.io/ai/blocks/mcp-tools) | Exposes tools from an MCP server integration to an Agent |
| [Memory](https://fluxify-rest.github.io/ai/blocks/memory) | Loads and saves a thread's conversation messages in PostgreSQL, MySQL or MongoDB |
| [Memory Migration](https://fluxify-rest.github.io/ai/blocks/memory-migration) | Creates the database tables (or MongoDB collections and indexes) that Memory uses |

## Requirements

- **Fluxify version:** a release whose plugin SDK is **2026.12.1001 or newer** (Fluxify v0.5.0-alpha.1 and older are refused when adding the plugin).
- **AI integration:** an integration in the **AI** group (such as OpenAI, Anthropic, Google Gemini, Mistral or an OpenAI-compatible provider) for **LLM Call** and **Agent**. See [AI Models](/integrations/ai-models).
- **Database integration:** a **PostgreSQL**, **MySQL** or **MongoDB** integration if you use **Memory** and **Memory Migration**. See [Databases](/integrations/databases).
- **MCP server integration:** an **MCP** integration if you use **MCP Tools**. See [MCP Servers](/integrations/mcp-servers).

## How to install

1. Open **Settings → Plugins** in your project and select **Add plugin** (Creator role required).
2. Add the plugin using one of:
   - **npm:** enter `@fluxify/ai` and an exact version (for example `0.1.0`; version ranges and tags like `latest` are not accepted).
   - **Upload:** upload the plugin's `.tgz` archive (such as `fluxify-ai-<version>.tgz`).
3. Select `fluxify/ai` in the plugin list and press **Review & approve**. Approving grants it permission to use AI, MCP and database integrations — each block only uses the specific integration you select in its settings.

For more on installing and approving plugins, see [Adding a plugin](../installing) and [Approval and permissions](../approving).

## Reference

See the [fluxify/ai documentation](https://fluxify-rest.github.io/ai/) for the [Getting Started guide](https://fluxify-rest.github.io/ai/getting-started), full per-block settings and outputs, [Memory Schema](https://fluxify-rest.github.io/ai/concepts/memory-schema), [Tracing](https://fluxify-rest.github.io/ai/concepts/tracing) and [Events and Transparency](https://fluxify-rest.github.io/ai/concepts/events).
