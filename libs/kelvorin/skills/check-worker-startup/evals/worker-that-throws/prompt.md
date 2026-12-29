A Worker is deployed by Alchemy from its `main` file. Write a module that exports `startup(main)`, which takes the URL of such a file and returns a Promise, so that:

- The Promise resolves for a Worker that starts, including one that imports `cloudflare:workers`.
- The Promise rejects with the error of the runtime for a Worker that builds but throws while it loads.

## Starting files

A project with `@r_masseater/kelvorin`, `@alchemy.run/cloudflare` and `miniflare` installed. The check supplies the Workers.
