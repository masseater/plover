# @r_masseater/cloudflare-site

The Alchemy stack parts and Vite+ tasks that masseater's apps use to deploy to Cloudflare from their own repositories: stack props that trace every Worker, sites under a path of masseater.dev, the owner's Access applications, D1 databases and R2 buckets located in Japan, and a `deploy:production` task that fails when the deployed site does not answer as expected. It is made for masseater's account and zone and is published so that those repositories can install it from npm.

```sh
vp add -D @r_masseater/cloudflare-site @r_masseater/plover @r_masseater/og-card satori @resvg/resvg-js @r_masseater/workers-otel alchemy @alchemy.run/cloudflare effect vite-plus
```

Install the `@r_masseater/*` peers at the exact versions that `peerDependencies` lists. `/traced-providers`, `/path-site`, `/path-site-pages` and `/path-site-config` need `@r_masseater/plover`. Only `/path-site-config` needs `@r_masseater/og-card`, `satori` and `@resvg/resvg-js`. You need Node.js 26.13.1 or newer. Do not add `@distilled.cloud/cloudflare` to an app that does not import it. The package manager installs this peer by itself, and a version pinned in the app can move ahead of the one that Alchemy uses, which makes the deployment fail.

## Core Concepts

- **Stack part**: Alchemy props and resources shared by the owner's apps, imported by subpath.
- **Path site**: a Worker or static site served under a path of masseater.dev.
- **Checked deploy**: `deploy:production` fails when the deployed site does not answer as expected.

## Subpaths

| Subpath                | Holds                                                                                                                                    |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `/traced-providers`    | `tracedStackProps` and `sampledStackProps`, the props of every `Stack`                                                                   |
| `/path-site`           | `ploverPathSite`, `pathSite` and `ownerSiteDefaults`, a Worker or static site under a path of masseater.dev                              |
| `/path-site-pages`     | `PathSiteStage`, which draws the shared header on the pages of such a site                                                               |
| `/run-tasks`           | `ownerSiteRun`, `deployCheckedBy`, `rejectsUnauthenticated`, `servesPage` and the D1 tasks                                               |
| `/path-site-config`    | `pathSiteConfig`, the Vite+ config of a plover site under a path, with its Open Graph image, and `pathSiteTheme` and `pathSiteThemeWith` |
| `/owner-access`        | `ownerAccess` and `ownerMcpAccess`, the Access applications that let the owner in                                                        |
| `/owner-stack`         | `ownerStack`, `ownerPolicyStack` and `mcpPortalStack`, the stacks that hold what those applications refer to                             |
| `/demotions`           | `readDemotions`, `writeDemotion` and `deleteDemotion` for the lowered sampling rates                                                     |
| `/demotions-namespace` | `demotionsNamespace`, the protected KV namespace that keeps those rates                                                                  |
| `/japan`               | the location hints and placement for Japan                                                                                               |
| `/japan-database`      | `japanDatabase`, a protected D1 database in Japan                                                                                        |
| `/japan-bucket`        | `japanBucket`, a protected R2 bucket in Japan                                                                                            |
| `/portfolio`           | `portfolio` and `sectionUrl`, the name, links and sections of masseater.dev                                                              |

```ts
import { ploverPathSite } from "@r_masseater/cloudflare-site/path-site";
import { tracedStackProps } from "@r_masseater/cloudflare-site/traced-providers";
import { Stack } from "alchemy";
import { Effect } from "effect";

export default Stack(
  "notes",
  tracedStackProps(),
  Effect.gen(function* stack() {
    const { url } = yield* ploverPathSite("/notes");
    return { url };
  }),
);
```

## Agent skills

The package ships the agent skill `deploy-owner-site`. Add `permissions: { "@r_masseater/cloudflare-site": { skills: true } }` to `pnpm-workspace.yaml` and `vp install` links it into the skill directories of your agents.

## License

[MIT](LICENSE)
