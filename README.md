# ChatPlayground Proxy & MCP Server (`chatplayground-proxy`)

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Protocol: MCP](https://img.shields.io/badge/Protocol-MCP%202024--11--05-purple.svg)](https://modelcontextprotocol.io/)
[![API: OpenAI-Compatible](https://img.shields.io/badge/API-OpenAI%20Compatible-green.svg)](https://platform.openai.com/docs/api-reference)

> Turn [ChatPlayground AI](https://web.chatplayground.ai/) into a local **OpenAI-compatible API proxy server** and a **Model Context Protocol (MCP) server**. Unlocks frontier models (**Claude Sonnet 5**, **DeepSeek R1**, **GPT-5.6 Sol**, **GPT Image 2**) for coding agents like **Aider**, **Cline**, **Continue.dev**, and **Antigravity** without per-token API charges.

---

## ⚡ Architecture Overview

```
                          ┌───────────────────────────┐
                          │   ChatPlayground Proxy    │
                          └─────────────┬─────────────┘
                                        │
           ┌────────────────────────────┴────────────────────────────┐
           ▼                                                         ▼
[OpenAI-Compatible Daemon]                                [MCP Stdio Server]
http://127.0.0.1:8080/v1                                  JSON-RPC 2.0 Stdio
• /v1/chat/completions (SSE streaming)                    • query_coder (Claude Sonnet 5)
• /v1/models (36+ models discovery)                       • query_reasoner (DeepSeek R1)
           │                                              • generate_ui_mockup (GPT Image 2)
           ▼                                                         │
[Aider / Continue.dev / Cline]                                       ▼
                                                      [Antigravity / Claude Desktop / Cursor]
```

---

## 🚀 Quick Start

### 1. Installation
```bash
git clone https://github.com/shaoyanji/chatplayground-proxy.git
cd chatplayground-proxy
npm install -g .
```

---

## 🌐 1. OpenAI-Compatible Proxy Server

Start the local proxy daemon:
```bash
chatplayground-proxy server --port 8080
```
*Proxy runs at `http://127.0.0.1:8080/v1` with full streaming SSE (`text/event-stream`) and CORS enabled.*

### Integrating with Coding Agents

#### Aider
```bash
aider --openai-api-base http://127.0.0.1:8080/v1 \
      --openai-api-key sk-chatplayground \
      --model claude-sonnet-5-l
```

#### Continue.dev (`config.json`)
```json
{
  "models": [
    {
      "title": "ChatPlayground Claude Sonnet 5",
      "provider": "openai",
      "model": "claude-sonnet-5-l",
      "apiBase": "http://127.0.0.1:8080/v1",
      "apiKey": "none"
    },
    {
      "title": "ChatPlayground DeepSeek R1",
      "provider": "openai",
      "model": "deepseek-r1",
      "apiBase": "http://127.0.0.1:8080/v1",
      "apiKey": "none"
    }
  ]
}
```

#### Cline / Roo-Code (VS Code Extension)
1. Provider: **OpenAI Compatible**
2. Base URL: `http://127.0.0.1:8080/v1`
3. API Key: `sk-chatplayground`
4. Model ID: `claude-sonnet-5-l`

---

## 🔌 2. Model Context Protocol (MCP) Server

Run as an MCP server over standard I/O:
```bash
chatplayground-proxy mcp
```

### Provided MCP Tools

| Tool | Model Target | Purpose |
| :--- | :--- | :--- |
| `query_coder` | `claude-sonnet-5-l` | Fast coding, refactoring, bug-fixing, and syntax implementation. |
| `query_reasoner` | `deepseek-r1` | Deep algorithmic reasoning, architecture planning, and verification. |
| `generate_ui_mockup` | `gpt-image-2` | Generates UI wireframes, design mockups, and image assets. |
| `query_model` | Any model (36+) | General queries with optional image attachments. |

### MCP Configuration for Claude Desktop / Cursor / Antigravity

Add to your MCP configuration file (`claude_desktop_config.json` or Antigravity MCP settings):

```json
{
  "mcpServers": {
    "chatplayground": {
      "command": "node",
      "args": ["C:/Users/root/chatplayground-proxy/bin/cli.js", "mcp"]
    }
  }
}
```

---

## 🔑 Authentication

Uses credentials saved by `chatplayground login` in `~/.chatplayground/auth.json`. If unauthenticated:
```bash
# Log in via stealth browser:
chatplayground login

# Or pass token:
chatplayground login <token>
```

---

## 📄 License

[MIT License](LICENSE)
