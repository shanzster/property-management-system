# Why the PMS needs $10 of Anthropic credit, and how long it lasts

The PMS calls Claude (Anthropic's model) for four jobs. Each call is billed per token, there is no monthly fee, and nothing is charged while nobody uses those features. The key is free to create; the credit is what the calls draw down.

## What runs on Claude

| Feature | Where | What one call does |
|---|---|---|
| Newsletter digest | Newsletter page, "Add an article" | Reads an article (link or pasted text) and writes the 30-second version with topics and "what this means for Nirvana". |
| Caption rewrite | Content calendar drawer, "Rewrite in A22 tone" | Rewrites a caption in the home's brand voice, keeping the facts. |
| Ask the SOPs | /pms/ask | Answers a question from the 73 SOPs and cites the section it came from. |
| Daily chat digest | Team chat, 5 PM New York (or "Summarise today") | Summarises each channel's day into one pinned message. |

All four use the same model, Claude Opus 5.5, at medium or low effort. Without credit every one of them silently falls back to a sample answer, which is what the Newsletter page shows today.

## What a call costs

Claude Opus 5.5 is priced at $4 per million input tokens and $20 per million output tokens (a token is about three quarters of a word). The model's own reasoning counts as output. Estimates per call, rounded up:

| Call | Input (tokens) | Output (tokens) | Cost |
|---|---|---|---|
| Newsletter digest, typical article | ~6,000 | ~2,000 | ~$0.06 |
| Caption rewrite | ~1,000 | ~800 | ~$0.02 |
| Ask the SOPs (8 passages + the question) | ~9,000 | ~1,500 | ~$0.07 |
| Chat digest, one channel, one day | ~3,000 | ~500 | ~$0.02 |

A long article or a wordy chat day can double a single call. Nothing here approaches a dollar per call.

## How long $10 lasts

At a realistic month for one marketing person:

| Use per month | Calls | Cost |
|---|---|---|
| 20 newsletter digests | 20 | $1.20 |
| 60 caption rewrites | 60 | $1.20 |
| 40 SOP questions | 40 | $2.80 |
| Chat digests, ~2 channels a day, 22 days | 44 | $0.90 |
| **Total** | | **about $6 a month** |

So $10 covers about six weeks of that pace, and $20 covers a quarter. A quiet month (a few rewrites, a handful of questions) costs under $1. The spend never runs away on its own: there is no background job that calls Claude except the once-a-day chat digest, and that only runs for channels that had messages.

## Why $10 and not less

- Anthropic bills prepaid. The smallest top-up the console accepts is $5; $10 avoids topping up twice in the first month while the team tries everything.
- Two of the calls (digest, SOP answer) send several thousand tokens of context each time. With less than $5 of credit a busy week of SOP questions could run it dry mid-week and every feature would go back to samples at once.
- Unused credit does not expire for a year, so an over-estimate is not lost.

## If it ever needs to be cheaper

The model is one line per feature on the server (`MODEL` in `server/app.mjs`, `server/sop.mjs`, `server/chatdigest.mjs`). Moving the chat digest and caption rewrite to Claude Sonnet 5.5 halves their cost, and Claude Haiku 5.5 costs about a fortieth of Opus per token. The digest and SOP answers read better on Opus, so start there and only step down if the bill says to.

## Setting it up

1. console.anthropic.com → Billing → add $10. Then API keys → Create key.
2. Paste it into `.env` as `ANTHROPIC_API_KEY=sk-ant-…` and restart `npm run dev`.
3. Add the same variable in Vercel (Project → Settings → Environment Variables) and redeploy so the live site has it too.
4. Watch the spend at console.anthropic.com → Usage. Set a monthly limit there if you want a hard ceiling.
