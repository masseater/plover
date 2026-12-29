An MCP server behind the owner's Access application is deployed by Alchemy to `https://notes.example.com/mcp`. Write a module that exports `run`, the `run` setting of its `vite.config.ts`, so that `vp run deploy:production`:

- Runs `alchemy deploy --stage prod --yes`.
- Succeeds when the deploy succeeds and the endpoint answers a request without a token with 401.
- Fails when the endpoint answers 200, because Access no longer guards it.
- Fails when `alchemy deploy` fails, even if the old version still answers 401.

## Starting files

A project with `@r_masseater/cloudflare-site` and its peers installed and no module yet.
