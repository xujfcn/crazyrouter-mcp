# Text and async image workflow

Run node examples/workflows.mjs campaign or image for an offline demo. The fixture produces simulated copy and a one-pixel PNG; it is not a live model result.

Set CRAZYROUTER_API_KEY and add --live for billable generation using the unified 2.0 backend. The workflow reads all catalog pages, requests copy, submits one image, saves task.json before polling, then uses wait_job until completion (at most 30 calls). It downloads the result without API credentials and records settled billing when available.

If the task remains pending or the connection fails, keep task.json and inspect that task with check_job before starting another generation. The workflow never retries a paid submission. A failure.json records completed steps without raw server errors. Existing output-preview.webp and output-copy.md are historical examples, not evidence of a new live run.
