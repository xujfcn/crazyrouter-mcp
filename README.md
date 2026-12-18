# Crazyrouter MCP

Version 2.0 uses the same tools over remote HTTP and npm / stdio. The npm package is a transport adapter: the Crazyrouter server owns tool definitions, validation, routing and billing, so both connection methods stay in sync.

Available to every Crazyrouter account: any active API key works. Each account can send up to 300 MCP requests per 60 seconds (HTTP 429 with Retry-After beyond that); paid tools also follow the key's quota, group, model limits and model rate limits. npm 1.0.1 continues to use its original API routes.

## Connect

Requires an active Crazyrouter API key. npm / stdio requires Node.js 22+.

```json
{
  "mcpServers": {
    "crazyrouter": {
      "command": "npx",
      "args": ["-y", "crazyrouter-mcp@2.0.1"],
      "env": { "CRAZYROUTER_API_KEY": "sk-YOUR_API_KEY" }
    }
  }
}
```

Clients supporting remote HTTP (Streamable HTTP with custom headers) can connect directly. Use `https://api.crazyrouter.com/v1/mcp` (default, international); in East Asia use `https://cn.crazyrouter.com/v1/mcp`. Both serve the same tools, keys and billing. `X-API-Key: sk-...` is accepted instead of the `Authorization` header.

```json
{
  "mcpServers": {
    "crazyrouter": {
      "type": "http",
      "url": "https://api.crazyrouter.com/v1/mcp",
      "headers": { "Authorization": "Bearer sk-YOUR_API_KEY" }
    }
  }
}
```

CRAZYROUTER_MCP_URL defaults to https://api.crazyrouter.com/v1/mcp; in East Asia set it to https://cn.crazyrouter.com/v1/mcp. Set it only to a trusted HTTPS MCP endpoint. Your key is sent to that endpoint. HTTP is accepted only for localhost development. Redirects are rejected. There is no browser login or OAuth flow.

## Shared tools

| Tools | Capability |
|---|---|
| list_models, get_model_pricing | Discover accessible models and published billing information |
| get_balance | Account and API-key balances in USD |
| chat | Prompt or text message history; optional image URLs with prompt |
| generate_image, generate_video | Submit asynchronous generation tasks |
| embed_text | Short text embeddings |
| text_to_speech | Short speech with native MCP audio output |
| check_job, check_jobs, list_jobs, wait_job | Task results, billing status, batches, history and bounded waiting |
| web_search | Web search: title, URL, snippet, date and site name per result (query required; count 1-50, default 8; optional need_content) |
| web_fetch | Fetch a page's title and main text (url required; max_chars 1,000-100,000, default 20,000) |

web_search and web_fetch cost $0.0008625 per successful call (USD 0.8625 per 1,000) times your group ratio; failed calls, searches with no results and rate-limited calls are free. They are logged as the models deepseek-search and deepseek-fetch; if your key restricts models, allow those names. Other paid tools are billed at the price of the underlying model.

Use tools/list for authoritative parameters and model limitations. Requests use your normal key permissions, quota and billing. Tasks are visible to keys in the same account. The adapter forwards structuredContent, text, image/audio blocks and tool errors without converting them to a separate response shape. Tool discovery/authentication failures remain errors; there is no hardcoded fallback or automatic paid-request retry. Resources and prompts are not currently exposed.

## Migration from 1.0.1

This is a major version because output and asynchronous behavior change:

- chat accepts the previous messages, temperature and either max_tokens or max_completion_tokens. The default model is gpt-4o-mini. The server caps output at 4096 tokens (default 1024), and messages at 100 entries / 8000 UTF-8 bytes each. Alternatively use prompt and optional image_urls; do not mix the two input forms.
- Read chat text from result.structuredContent.choices[0].message.content and usage from result.structuredContent.usage. Text content now contains the JSON response instead of just the answer.
- generate_image keeps prompt, size, n=1 and the gpt-image-2 default, but returns an async task. Save its ID, then call check_job or wait_job for completion and billing. Do not resubmit a pending generation.
- list_models accepts category plus query/offset/limit and returns model ID strings, total and next_offset. The default page size is 50 and maximum is 100; iterate pages when needed. A catalog entry does not guarantee that every model modality is supported by this MCP.
- Existing 1.0.1 users can keep that pinned version during migration.

See [examples](examples/README.md) for an updated text-and-image workflow, including saving the task ID before waiting.

## Development

```sh
npm ci
npm run build
npm test
node examples/workflows.mjs campaign
node examples/workflows.mjs image
```

Tests exercise real MCP clients/transports, shared schemas, metadata/audio preservation, credential redaction, no-retry errors, pagination and async workflows. The Go backend can run the actual stdio executable against its HTTP handler with MCP_STDIO_REPO pointing to this built checkout:

```sh
go test ./router -run TestMCP -count=1
```

Maintainer live smoke: set CRAZYROUTER_API_KEY and run node tests/live-smoke.mjs (one short billable chat); --image additionally submits a billable image task. Test individual models before claiming their availability.

## 中文说明

2.0 将 npm 客户端统一为远程 MCP 的 stdio 转接层，两种连接方式共用工具、参数、权限和计费。MCP 对所有 Crazyrouter 账户开放，任意有效 API Key 均可使用；每个账户每 60 秒最多 300 个 MCP 请求，超出返回 HTTP 429。默认地址 https://api.crazyrouter.com/v1/mcp（国际），东亚地区可将 CRAZYROUTER_MCP_URL 设为 https://cn.crazyrouter.com/v1/mcp。新增 web_search、web_fetch：每次成功调用 $0.0008625 × 分组倍率，失败、无结果和被限速不扣费；令牌限制模型时需允许 deepseek-search、deepseek-fetch。

从 1.0.1 升级时，聊天结果变为包含 choices/usage 的结构化对象；生图变为异步任务；模型列表使用分页与模型 ID 字符串。旧的多轮文本输入仍可使用。使用单独的受限密钥，不要将真实密钥提交到代码仓库。

## License

[MIT](LICENSE)
