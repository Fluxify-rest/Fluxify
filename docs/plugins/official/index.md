---
title: Official Plugins
description: First-party plugins maintained by the Fluxify team, what each one adds, and where to find its package, repository and documentation.
---

# Official plugins

Official plugins are packages built and maintained by the Fluxify team. Each one lives in its own repository with its own documentation site, and ships outside the core platform so you only add what your project needs.

They work like any other plugin: you add one from **Settings → Plugins**, and a creator still approves it before its blocks can run ([approval and permissions](../approving)).

## Available plugins

| Plugin | What it does | npm package | Repository | Docs |
| :--- | :--- | :--- | :--- | :--- |
| [fluxify/ai](./ai) | AI blocks: LLM Call, Agent, Tool, MCP Tools, Memory and Memory Migration | `@fluxify/ai` | [Fluxify-rest/ai](https://github.com/Fluxify-rest/ai) | [fluxify-rest.github.io/ai](https://fluxify-rest.github.io/ai/) ([`llms.txt`](https://fluxify-rest.github.io/ai/llms.txt)) |

## Installing and approving

1. Open **Settings → Plugins** in your project and select **Add plugin**.
2. Install from **npm** with an exact version, or upload the plugin's `.tgz` archive ([all ways to add a plugin](../installing)).
3. Select the plugin and press **Review & approve** to grant the permissions it asks for and enable its blocks.
