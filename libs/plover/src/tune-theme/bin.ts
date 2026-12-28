#!/usr/bin/env node
import { start } from "@r_masseater/node-repo/command";

import manifest from "#package.json" with { type: "json" };

const { tuneTheme: command } = await import("#/tune-theme/build.ts");

start(manifest, { command });
