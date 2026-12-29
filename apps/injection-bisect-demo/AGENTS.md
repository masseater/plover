# injection-bisect-demo

This workspace is the browser demo of `@r_masseater/injection-bisect`. It shows where in a document a prompt injection is hidden, and the `deploy` job of the `verify` workflow publishes it at `masseater.dev/injection-bisect` on each push to main.

The Worker only serves the page. The document that a viewer enters and their own OpenRouter key go from the browser to OpenRouter alone, and the Worker never receives them.
