#!/usr/bin/env node

const { startServer } = require('../lib/server');
const { startMcpServer } = require('../lib/mcp');

const VERSION = '1.0.0';

function printHelp() {
  console.log(`
\x1b[1m\x1b[36mChatPlayground Proxy & MCP Server\x1b[0m (v${VERSION})

Local OpenAI-Compatible Proxy and Model Context Protocol (MCP) Server for ChatPlayground AI.

\x1b[1mUSAGE:\x1b[0m
  chatplayground-proxy [command] [options]

\x1b[1mCOMMANDS:\x1b[0m
  server                     Run local OpenAI-compatible HTTP proxy (default)
  mcp                        Run Model Context Protocol (MCP) server over stdio

\x1b[1mSERVER OPTIONS:\x1b[0m
  -p, --port <number>        Port to listen on (default: 8080)
  -h, --host <address>       Host address to bind (default: 127.0.0.1)
  --help                     Show this help message
  -v, --version              Show version

\x1b[1mEXAMPLES:\x1b[0m
  # 1. Start OpenAI-compatible proxy daemon for Aider, Cline, Continue.dev:
  chatplayground-proxy server --port 8080

  # 2. Run MCP server for Claude Desktop / Cursor / Antigravity:
  chatplayground-proxy mcp

  # 3. Configure Aider:
  aider --openai-api-base http://127.0.0.1:8080/v1 --openai-api-key none --model claude-sonnet-5-l
`);
}

async function main() {
  const args = process.argv.slice(2);
  const command = args[0] || 'server';

  if (command === '-h' || command === '--help') {
    printHelp();
    process.exit(0);
  }
  if (command === '-v' || command === '--version') {
    console.log(`chatplayground-proxy v${VERSION}`);
    process.exit(0);
  }

  if (command === 'mcp') {
    startMcpServer();
    return;
  }

  let port = 8080;
  let host = '127.0.0.1';

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '-p' || arg === '--port') {
      port = parseInt(args[++i], 10) || 8080;
    } else if (arg === '-h' || arg === '--host') {
      host = args[++i];
    }
  }

  await startServer({ port, host });
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
