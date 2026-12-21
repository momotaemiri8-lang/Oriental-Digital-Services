# AI Features — Reference

## What uses AI
| Feature | Where | Endpoint | What it does |
|---|---|---|---|
| Assistant chat | Floating assistant, homepage | `POST /api/ai/chat` | Answers questions about services, prices, process and orders, using published information only. |
| Design brief studio | `/ai-design` | `POST /api/ai/brief` | Turns a project description into a structured creative brief. |
| Photo editing plan | `/photo-centre` | `POST /api/ai/photo-plan` | Suggests an editing plan from the photo and the request. Consent guardrails apply to head swaps. |
| Document drafts | `/document-centre` | `POST /api/ai/document` | Drafts a business document from a template. Drafts are for review; they are not legal advice. |

## Switching AI off
- **Assistant only:** Admin Console, then the AI section, pause the assistant. Customers see a neutral "paused" message.
- **Individual features:** the same section switches each feature on or off.
- **Everything:** remove `GEMINI_API_KEY` from the server and restart. Features show an unavailable message and no request leaves the server.

## What customers see when something fails
Customers only ever see safe messages written for them. Internal errors, configuration details and provider messages are logged on the server and never shown.

## Data and logging
- Each AI request is recorded in the AI log (feature, time, whether it succeeded, and the signed-in user where there is one). Review it under the Admin Console AI queue.
- Customer uploads sent to the photo and document features are used only to produce that result.
- Do not paste card numbers, passwords or government ID numbers into AI requests.

## Model configuration
The model defaults to `gemini-helium`. If your account uses a different model, set `GEMINI_MODEL` on the server and restart. Confirm the model name against your Google AI account before launch, because model names change.

## Limits
- Chat messages are limited to 2,000 characters; chat history sent with each request is limited to the last eight turns.
- AI requests share a rate limit of 20 per minute per visitor. Visitors who hit it see a message to pause briefly.

## Before launch
1. Set `GEMINI_API_KEY` and `GEMINI_MODEL`, then test each feature once with a realistic request.
2. Check that the assistant refuses to quote prices that are not in the published service list.
3. Confirm the disclaimers on the document and photo features are visible on the page.
