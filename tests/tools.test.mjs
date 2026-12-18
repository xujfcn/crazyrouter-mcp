import test from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createServer } from '../dist/index.js';

const tool = { name: 'chat', description: 'Remote-owned schema', inputSchema: { type: 'object', properties: { messages: { type: 'array' } } } };
async function withClient(handler, run, options = {}) {
  const requests = [];
  const fetchImpl = async (url, init) => {
    assert.equal(String(url), 'https://api.crazyrouter.com/v1/mcp');
    assert.equal(new Headers(init.headers).get('Authorization'), 'Bearer sk-test');
    assert.equal(init.redirect, 'error');
    if (init.method === 'GET') return new Response(null, { status: 405 });
    const req = JSON.parse(init.body); requests.push(req);
    if (!('id' in req)) return new Response(null, { status: 202 });
    let result;
    if (req.method === 'initialize') result = { protocolVersion: '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'Crazyrouter', version: '2.0.0' } };
    else { const value = await handler(req); if (value instanceof Response) return value; result = value; }
    return Response.json({ jsonrpc: '2.0', id: req.id, result });
  };
  const server = createServer({ apiKey: 'sk-test', fetch: fetchImpl, ...options });
  const client = new Client({ name: 'test', version: '1' });
  const [a,b] = InMemoryTransport.createLinkedPair();
  try { await server.connect(b); await client.connect(a); await run(client, requests); }
  finally { await client.close(); await server.close(); }
}

test('tool discovery forwards exact remote schema and pagination without a fallback', async () => {
  await withClient(req => {
    assert.equal(req.method, 'tools/list');
    assert.equal(req.params.cursor, 'page2');
    return { tools: [tool], nextCursor: 'page3' };
  }, async client => { assert.deepEqual(await client.listTools({ cursor: 'page2' }), { tools: [tool], nextCursor: 'page3' }); });
});

test('call preserves arguments and structured billing, metadata and audio blocks', async () => {
  const result = { content: [{ type:'audio', data:'AA==', mimeType:'audio/mpeg' }], structuredContent: { charged_usd:0.001, task_id:'a' }, _meta: { request_id:'r' } };
  await withClient(req => {
    assert.equal(req.method, 'tools/call');
    assert.deepEqual(req.params, { name:'text_to_speech', arguments:{model:'voice-model',text:'hi',voice:'v'} });
    return result;
  }, async client => { assert.deepEqual(await client.callTool({name:'text_to_speech',arguments:{model:'voice-model',text:'hi',voice:'v'}}), result); });
});

test('tool errors pass through and paid HTTP failures are never retried', async () => {
  const error = { isError:true, content:[{type:'text',text:'task not found'}], structuredContent:{retryable:false} };
  let calls = 0;
  await withClient(() => { calls++; return calls === 1 ? error : new Response('backend failure', {status:503}); }, async client => {
    assert.deepEqual(await client.callTool({name:'check_job',arguments:{task_id:'missing'}}),error);
    const result = await client.callTool({name:'generate_image',arguments:{prompt:'cat'}});
    assert.equal(result.isError,true); assert.equal(calls,2);
  });
});

test('network failures redact the configured key', async () => {
  await withClient(() => { throw Error('failed with sk-test'); }, async client => {
    const result=await client.callTool({name:'chat',arguments:{prompt:'hi'}});
    assert.equal(result.isError,true); assert.doesNotMatch(JSON.stringify(result),/sk-test/);
  });
});

test('missing key and server denial do not return fabricated tools', async () => {
  await withClient(() => { throw Error('must not fetch'); }, async client => {
    await assert.rejects(client.listTools(),/CRAZYROUTER_API_KEY/);
  },{apiKey:''});
  await withClient(() => new Response('MCP preview is not available for this account',{status:403}), async client => {
    await assert.rejects(client.listTools(),/403/);
  });
});

test('reject insecure endpoints and credentials in URLs', () => {
  for(const url of ['http://example.com/mcp','https://key@example.com/mcp','https://example.com/mcp?key=secret','https://example.com/mcp#secret']) {
    assert.throws(()=>createServer({url}),/must be HTTPS/);
  }
});
