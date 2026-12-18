import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { fileURLToPath } from 'node:url';
const endpoint=process.env.CRAZYROUTER_MCP_URL;
let seq=0;
async function direct(method,params={}) {
 const r=await fetch(endpoint,{method:'POST',headers:{Authorization:'Bearer '+process.env.CRAZYROUTER_API_KEY,'Content-Type':'application/json',Accept:'application/json, text/event-stream'},body:JSON.stringify({jsonrpc:'2.0',id:++seq,method,params})});
 assert.equal(r.status,200); const body=await r.json(); assert.equal(body.error,undefined); return body.result;
}
const transport=new StdioClientTransport({command:process.execPath,args:[fileURLToPath(new URL('../dist/index.js',import.meta.url))],env:{...process.env},stderr:'pipe'});
const client=new Client({name:'backend-parity',version:'1'});
try {
 await client.connect(transport);
 const remote=await direct('tools/list'),stdio=await client.listTools();
 assert.deepEqual(stdio,remote); assert.equal(stdio.tools.length,12);
 for(const params of [
  {name:'chat',arguments:{messages:[{role:'system',content:'Be brief'},{role:'user',content:'Reply OK'}],max_completion_tokens:16}},
  {name:'generate_image',arguments:{prompt:'cat',n:1}},
  {name:'chat',arguments:{prompt:'hi',messages:[]}},
 ]) { assert.deepEqual(await client.callTool(params),await direct('tools/call',params)); }
 console.log('12 tool schemas and chat, async image, invalid-input results match HTTP and real stdio');
} finally {await client.close();}
