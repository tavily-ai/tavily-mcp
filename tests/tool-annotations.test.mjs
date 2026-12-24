import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const serverEntry = fileURLToPath(new URL('../build/index.js', import.meta.url));

function listToolsViaStdio() {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [serverEntry], {
      env: { ...process.env, TAVILY_API_KEY: 'tvly-test-key' },
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    let stdout = '';
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error('Timed out waiting for tools/list response'));
    }, 10000);

    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString('utf8');
      for (const line of stdout.split('\n')) {
        if (!line.trim()) continue;
        try {
          const msg = JSON.parse(line);
          if (msg.id === 2 && msg.result?.tools) {
            clearTimeout(timer);
            child.kill();
            resolve(msg.result.tools);
            return;
          }
        } catch {
          // wait for full newline-delimited JSON frame
        }
      }
    });

    child.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });

    child.stdin.write(
      JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: {
          protocolVersion: '2025-06-18',
          capabilities: {},
          clientInfo: { name: 'test-client', version: '1.0.0' },
        },
      }) + '\n',
    );
    child.stdin.write(
      JSON.stringify({
        jsonrpc: '2.0',
        id: 2,
        method: 'tools/list',
        params: {},
      }) + '\n',
    );
  });
}

test('tools/list exposes MCP title and ToolAnnotations on every tool', async () => {
  const tools = await listToolsViaStdio();
  const byName = new Map(tools.map((t) => [t.name, t]));

  for (const name of ['tavily_search', 'tavily_extract', 'tavily_crawl', 'tavily_map', 'tavily_research']) {
    const tool = byName.get(name);
    assert.ok(tool, `expected tool ${name}`);
    assert.equal(typeof tool.title, 'string');
    assert.ok(tool.title.length > 0);
    assert.deepEqual(tool.annotations, {
      title: tool.title,
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    });
  }

  const feedback = byName.get('tavily_feedback');
  assert.ok(feedback, 'expected tool tavily_feedback');
  assert.equal(typeof feedback.title, 'string');
  assert.deepEqual(feedback.annotations, {
    title: feedback.title,
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: false,
    openWorldHint: true,
  });
});
