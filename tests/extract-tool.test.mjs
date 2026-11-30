import assert from 'node:assert/strict';
import test from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const OFFICE_TYPES = ['DOC', 'DOCX', 'PPT', 'PPTX', 'XLS', 'XLSX'];

async function listTools() {
  const env = { ...process.env };
  delete env.TAVILY_API_KEY;
  const client = new Client({ name: 'extract-tool-test', version: '0.0.0' });
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [new URL('../build/index.js', import.meta.url).pathname],
    env,
    stderr: 'ignore',
  });
  await client.connect(transport);
  try {
    return (await client.listTools()).tools;
  } finally {
    await client.close();
  }
}

test('tavily_extract tells the caller that Office documents need the advanced depth', async () => {
  const extract = (await listTools()).find((tool) => tool.name === 'tavily_extract');
  assert.ok(extract, 'tavily_extract is listed');

  const depth = extract.inputSchema.properties.extract_depth;
  assert.deepEqual(depth.enum, ['basic', 'advanced']);
  for (const text of [extract.description, depth.description]) {
    for (const type of OFFICE_TYPES) {
      assert.ok(text.includes(type), `${type} is named in: ${text}`);
    }
    assert.match(text, /advanced/);
  }
});
