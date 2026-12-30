# Tool page audit

[Score a page in one click](https://hmahey-ai.github.io/tools/tool-page-audit/), with nothing to install, or [see the full workflow](https://hmahey-ai.github.io/automation/tool-page-ranking/).

Find where your tool page ranks on Google, see whether its layout works like a tool, and get a list of fixes. It works on any checker, calculator, converter or generator.

## Start in three steps

1. Install [Node.js](https://nodejs.org) (version 20.12 or newer) and Google Chrome, if you don't have them.
2. Get the tool. [Download the .zip](https://github.com/hmahey-AI/tool-audit-page/archive/refs/heads/main.zip) and unzip it, or clone it:

   ```bash
   git clone https://github.com/hmahey-AI/tool-audit-page.git
   ```

3. Open the folder in your terminal and run these two commands. Then answer the questions.

   ```bash
   npm install
   npm start
   ```

You get a report in `audit.md` and a full-page screenshot in `audit.png`. The audit never submits your form.

## Check your Google position automatically (optional)

Rename `.env.example` to `.env` and add your [DataForSEO API login and password](https://app.dataforseo.com/api-access). Never share or upload that file. Without it, `npm start` asks you for your position instead.

## Skip the questions

```bash
node audit.mjs https://yoursite.com/tools/spf-checker "free spf checker" --after inline --country "United States"
```

Run `node audit.mjs --help` for every option.

## Use it with Claude Code

Open this folder in Claude Code and run:

```
/tool-audit https://yoursite.com/tools/spf-checker "free spf checker"
```

Claude runs the audit, plans the fixes and waits for your approval. To let it build them, give it access to your website project too.

## What it scores

| Check | Points |
|---|---|
| Page type matches the search | 30 |
| Prominent working tool | 20 |
| Result on the page | 15 |
| Few steps before value | 10 |
| Readable results data | 10 |
| Familiar parts | 10 |
| Headings and names | 5 |

80 and above works like a tool. Below 50 looks like a different kind of page. The score reviews layout. It isn't a ranking forecast, and indexing, speed, links and content still count.

It can't read tools inside an iframe, and some sites block automated browsers.

## Credit

Based on Koray Tuğberk Gübür's ideas about [visual semantics](https://searchengineland.com/visual-semantics-topical-authority-482254). The checks and points are our own, and Google hasn't confirmed this as a ranking rule.

Created by Harshit Mahey. Free to use under the [MIT licence](LICENSE).
