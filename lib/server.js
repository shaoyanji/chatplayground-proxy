const http = require('http');
const { ChatPlaygroundApi } = require('./api');
const { getModels, resolveModel } = require('./models');

function sendJson(res, statusCode, data) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-api-key'
  });
  res.end(JSON.stringify(data));
}

function handleCors(res) {
  res.writeHead(204, {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-api-key',
    'Access-Control-Max-Age': '86400'
  });
  res.end();
}

async function startServer(options = {}) {
  const port = options.port || 8080;
  const host = options.host || '127.0.0.1';

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = url.pathname;

    if (req.method === 'OPTIONS') {
      return handleCors(res);
    }

    // Health check
    if (pathname === '/' || pathname === '/health') {
      return sendJson(res, 200, {
        status: 'ok',
        service: 'chatplayground-proxy',
        version: '1.0.0',
        openai_compatible: true
      });
    }

    // Models endpoint: GET /v1/models or GET /models
    if ((pathname === '/v1/models' || pathname === '/models') && req.method === 'GET') {
      try {
        const rawModels = await getModels();
        const openaiModels = rawModels.map(m => ({
          id: m.botId,
          object: 'model',
          created: 1790000000,
          owned_by: m.provider || 'chatplayground',
          permission: [],
          root: m.botId,
          parent: null
        }));

        // Also add standard aliases for coding agents (Aider, Cline)
        const codingAliases = ['gpt-4o', 'claude-3-5-sonnet', 'claude-3-7-sonnet', 'o1', 'deepseek-coder'];
        for (const alias of codingAliases) {
          openaiModels.push({
            id: alias,
            object: 'model',
            created: 1790000000,
            owned_by: 'alias',
            permission: [],
            root: 'claude-sonnet-5-l',
            parent: null
          });
        }

        return sendJson(res, 200, { object: 'list', data: openaiModels });
      } catch (err) {
        return sendJson(res, 500, { error: { message: err.message, type: 'server_error' } });
      }
    }

    // Chat completions: POST /v1/chat/completions or POST /chat/completions
    if ((pathname === '/v1/chat/completions' || pathname === '/chat/completions') && req.method === 'POST') {
      let bodyData = '';
      req.on('data', chunk => { bodyData += chunk; });
      req.on('end', async () => {
        try {
          const body = JSON.parse(bodyData || '{}');
          let requestedModel = body.model || 'gemini-3.8-flash-l';

          // Map common coding agent model names to ChatPlayground models
          if (requestedModel.includes('deepseek') || requestedModel.includes('v4')) {
            requestedModel = 'deepseek-v4-pro';
          } else if (requestedModel.includes('r1')) {
            requestedModel = 'deepseek-r1';
          } else if (requestedModel.includes('glm')) {
            requestedModel = 'glm-5.3-flash';
          } else if (requestedModel.includes('claude') || requestedModel.includes('sonnet')) {
            requestedModel = 'claude-sonnet-5-l';
          } else if (requestedModel.includes('gpt-5') || requestedModel.includes('sol')) {
            requestedModel = 'gpt-5.6-sol';
          } else if (requestedModel.includes('gemini') || requestedModel.includes('flash')) {
            requestedModel = 'gemini-3.8-flash-l';
          } else {
            requestedModel = 'gemini-3.8-flash-l';
          }

          const stream = body.stream === true;
          const messages = body.messages || [];

          // Format prompt & history for ChatPlayground API
          let prompt = '';
          const history = [];

          for (let i = 0; i < messages.length; i++) {
            const msg = messages[i];
            const content = typeof msg.content === 'string'
              ? msg.content
              : Array.isArray(msg.content)
                ? msg.content.map(c => c.text || '').join('\n')
                : JSON.stringify(msg.content);

            if (i === messages.length - 1 && msg.role === 'user') {
              prompt = content;
            } else {
              history.push({
                role: msg.role === 'system' ? 'user' : msg.role,
                content: msg.role === 'system' ? `[System Instruction: ${content}]` : content
              });
            }
          }

          if (!prompt && history.length > 0) {
            const last = history.pop();
            prompt = last.content;
          }

          const completionId = `chatcmpl-${Date.now()}`;
          const createdTimestamp = Math.floor(Date.now() / 1000);
          const api = new ChatPlaygroundApi({ model: requestedModel, messages: history });

          if (stream) {
            res.writeHead(200, {
              'Content-Type': 'text/event-stream',
              'Cache-Control': 'no-cache',
              'Connection': 'keep-alive',
              'Access-Control-Allow-Origin': '*'
            });

            try {
              await api.sendQuery(prompt, {
                onChunk: (chunk) => {
                  const sseChunk = {
                    id: completionId,
                    object: 'chat.completion.chunk',
                    created: createdTimestamp,
                    model: requestedModel,
                    choices: [
                      {
                        index: 0,
                        delta: { content: chunk },
                        finish_reason: null
                      }
                    ]
                  };
                  res.write(`data: ${JSON.stringify(sseChunk)}\n\n`);
                },
                onDone: () => {
                  const doneChunk = {
                    id: completionId,
                    object: 'chat.completion.chunk',
                    created: createdTimestamp,
                    model: requestedModel,
                    choices: [
                      {
                        index: 0,
                        delta: {},
                        finish_reason: 'stop'
                      }
                    ]
                  };
                  res.write(`data: ${JSON.stringify(doneChunk)}\n\n`);
                  res.write(`data: [DONE]\n\n`);
                  res.end();
                }
              });
            } catch (err) {
              const errorChunk = {
                error: { message: err.message, type: 'api_error' }
              };
              res.write(`data: ${JSON.stringify(errorChunk)}\n\n`);
              res.write(`data: [DONE]\n\n`);
              res.end();
            }
          } else {
            // Non-streaming response
            const fullText = await api.sendQuery(prompt);
            const responsePayload = {
              id: completionId,
              object: 'chat.completion',
              created: createdTimestamp,
              model: requestedModel,
              choices: [
                {
                  index: 0,
                  message: {
                    role: 'assistant',
                    content: fullText
                  },
                  finish_reason: 'stop'
                }
              ],
              usage: {
                prompt_tokens: Math.ceil(prompt.length / 4),
                completion_tokens: Math.ceil(fullText.length / 4),
                total_tokens: Math.ceil((prompt.length + fullText.length) / 4)
              }
            };
            return sendJson(res, 200, responsePayload);
          }
        } catch (err) {
          return sendJson(res, 500, { error: { message: err.message, type: 'invalid_request_error' } });
        }
      });
      return;
    }

    // 404 Not Found
    sendJson(res, 404, { error: { message: `Route not found: ${req.method} ${pathname}`, type: 'not_found' } });
  });

  return new Promise((resolve, reject) => {
    server.listen(port, host, () => {
      console.log(`\x1b[32m🚀 OpenAI-Compatible Proxy Server running on http://${host}:${port}/v1\x1b[0m`);
      console.log(`🤖 Coding agents can configure:`);
      console.log(`   - Base URL:  \x1b[36mhttp://${host}:${port}/v1\x1b[0m`);
      console.log(`   - API Key:   \x1b[33many-key (e.g. sk-chatplayground)\x1b[0m`);
      console.log(`   - Models:    \x1b[35mclaude-sonnet-5-l, deepseek-r1, gpt-5.6-sol, gemini-3.8-flash-l\x1b[0m\n`);
      resolve(server);
    }).on('error', reject);
  });
}

module.exports = {
  startServer
};
