const readline = require('readline');
const { ChatPlaygroundApi } = require('./api');
const { generateImage } = require('./image_gen');
const { resolveModel } = require('./models');

const TOOLS = [
  {
    name: 'query_coder',
    description: 'Query Claude Sonnet 5 (claude-sonnet-5-l) for advanced code generation, debugging, refactoring, and technical implementation.',
    inputSchema: {
      type: 'object',
      properties: {
        prompt: {
          type: 'string',
          description: 'The code task, bug report, or technical question.'
        }
      },
      required: ['prompt']
    }
  },
  {
    name: 'query_reasoner',
    description: 'Query DeepSeek V4 Pro (deepseek-v4-pro) for deep architectural planning, algorithmic problem-solving, mathematics, and high-performance logic verification.',
    inputSchema: {
      type: 'object',
      properties: {
        prompt: {
          type: 'string',
          description: 'The complex problem, architectural requirements, or algorithmic question.'
        }
      },
      required: ['prompt']
    }
  },
  {
    name: 'query_frontier',
    description: 'Query GLM 5.3 Flash (glm-5.3-flash) on the Pareto frontier for high-speed multi-objective reasoning and multimodal comprehension.',
    inputSchema: {
      type: 'object',
      properties: {
        prompt: {
          type: 'string',
          description: 'The task, reasoning challenge, or question.'
        },
        image: {
          type: 'string',
          description: 'Optional local image file path or image URL.'
        }
      },
      required: ['prompt']
    }
  },
  {
    name: 'generate_ui_mockup',
    description: 'Generate UI mockups, interface wireframes, and concept art using GPT Image 2.',
    inputSchema: {
      type: 'object',
      properties: {
        prompt: {
          type: 'string',
          description: 'Description of the UI interface, mockup, or graphic.'
        },
        size: {
          type: 'string',
          enum: ['1024x1024', '1536x1024', '1024x1536'],
          default: '1024x1024',
          description: 'Aspect ratio: square (1024x1024), landscape (1536x1024), or portrait (1024x1536).'
        }
      },
      required: ['prompt']
    }
  },
  {
    name: 'query_model',
    description: 'Query any of the 36 ChatPlayground AI models (Claude Sonnet 5, Gemini 3.8 Flash, GPT-5.6, Grok, etc.) with optional vision/image input.',
    inputSchema: {
      type: 'object',
      properties: {
        model: {
          type: 'string',
          description: 'Model bot ID or alias (default: claude-sonnet-5-l).'
        },
        prompt: {
          type: 'string',
          description: 'Text prompt.'
        },
        image: {
          type: 'string',
          description: 'Optional local image file path or image URL for vision models.'
        }
      },
      required: ['prompt']
    }
  }
];

function sendRpcResponse(id, result, error = null) {
  const msg = { jsonrpc: '2.0', id };
  if (error) {
    msg.error = error;
  } else {
    msg.result = result;
  }
  process.stdout.write(JSON.stringify(msg) + '\n');
}

async function handleToolCall(name, args) {
  switch (name) {
    case 'query_coder': {
      const api = new ChatPlaygroundApi({ model: 'claude-sonnet-5-l' });
      const answer = await api.sendQuery(args.prompt);
      return { content: [{ type: 'text', text: answer }] };
    }
    case 'query_reasoner': {
      const api = new ChatPlaygroundApi({ model: 'deepseek-v4-pro' });
      const answer = await api.sendQuery(args.prompt);
      return { content: [{ type: 'text', text: answer }] };
    }
    case 'query_frontier': {
      const api = new ChatPlaygroundApi({ model: 'glm-5.3-flash' });
      const answer = await api.sendQuery(args.prompt, { image: args.image });
      return { content: [{ type: 'text', text: answer }] };
    }
    case 'generate_ui_mockup': {
      const res = await generateImage(args.prompt, {
        model: 'gpt-image-2',
        size: args.size || '1024x1024'
      });
      return {
        content: [
          { type: 'text', text: `Generated UI Mockup with GPT Image 2:\nURL: ${res.url}` },
          { type: 'image', data: res.url, mimeType: 'image/png' }
        ]
      };
    }
    case 'query_model': {
      const resolved = await resolveModel(args.model || 'claude-sonnet-5-l');
      const api = new ChatPlaygroundApi({ model: resolved.botId });
      const answer = await api.sendQuery(args.prompt, { image: args.image });
      return { content: [{ type: 'text', text: answer }] };
    }
    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

function startMcpServer() {
  const rl = readline.createInterface({
    input: process.stdin,
    crlfDelay: Infinity
  });

  rl.on('line', async (line) => {
    if (!line.trim()) return;
    let req;
    try {
      req = JSON.parse(line);
    } catch {
      return;
    }

    const { id, method, params } = req;

    if (method === 'initialize') {
      sendRpcResponse(id, {
        protocolVersion: '2024-11-05',
        capabilities: {
          tools: {}
        },
        serverInfo: {
          name: 'chatplayground-mcp',
          version: '1.0.0'
        }
      });
      return;
    }

    if (method === 'notifications/initialized') {
      return;
    }

    if (method === 'ping') {
      sendRpcResponse(id, {});
      return;
    }

    if (method === 'tools/list') {
      sendRpcResponse(id, { tools: TOOLS });
      return;
    }

    if (method === 'tools/call') {
      const { name, arguments: toolArgs } = params || {};
      try {
        const result = await handleToolCall(name, toolArgs || {});
        sendRpcResponse(id, result);
      } catch (err) {
        sendRpcResponse(id, {
          content: [{ type: 'text', text: `Error: ${err.message}` }],
          isError: true
        });
      }
      return;
    }

    // Default error for unsupported methods
    if (id !== undefined) {
      sendRpcResponse(id, null, { code: -32601, message: `Method not found: ${method}` });
    }
  });
}

module.exports = {
  startMcpServer,
  TOOLS
};
