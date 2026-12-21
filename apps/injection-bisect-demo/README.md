# Injection Bisect demo

A browser demo of [@r_masseater/injection-bisect](https://www.npmjs.com/package/@r_masseater/injection-bisect), which finds where in a document a prompt injection is hidden. It runs at [masseater.dev/injection-bisect](https://masseater.dev/injection-bisect/).

You paste a text or open a file, pick a decision model and enter your own [OpenRouter](https://openrouter.ai) API key. The page then asks the model which part of the text holds an instruction aimed at an AI, narrows the question down, and marks the injected sentences in the text. It also lists every query with its probability, time, tokens and cost, so you can see how the search found the place. The key goes only to openrouter.ai, and no server keeps or receives it.

A second page shows how accurate, fast and cheap the library is against asking a model directly, and how to install it.

## Run it

You need Node.js 26.13.1 or newer and [Vite+](https://viteplus.dev). Run these in this directory.

```sh
vp install
vp dev
```

`vp dev` serves the app in workerd, the runtime of [Cloudflare Workers](https://developers.cloudflare.com/workers/). `vp build` writes the Worker and the static assets, and `vp test run` runs the tests.

## Deploy it

The app is a [Plover](https://www.npmjs.com/package/@r_masseater/plover) app, so Plover turns its pages into a Worker and the app is deployed as an [Alchemy](https://alchemy.run) stack. With Cloudflare credentials in the environment, `vp run deploy:production` deploys it to production and checks that the deployed page answers. The `deploy` job of the `verify` workflow runs it on each push to main.

The stack and the pages are written with [Effect](https://effect.website), and [@r_masseater/cloudflare-site](https://www.npmjs.com/package/@r_masseater/cloudflare-site) supplies the Alchemy parts that put the site under `masseater.dev/injection-bisect`.
