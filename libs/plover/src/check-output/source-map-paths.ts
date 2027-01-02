import { pathToFileURL } from "node:url";

import { NODE_MODULES_DIRECTORY } from "@r_masseater/glossary";
import { String as Str } from "effect";
import { searchForWorkspaceRoot } from "vite-plus";

const absoluteOf = (relativeSourcePath: string, sourcemapPath: string): string =>
  decodeURIComponent(
    new URL(Str.replaceAll("\\", "/")(relativeSourcePath), pathToFileURL(sourcemapPath)).pathname,
  );

const rootPrefix = (repositoryRoot: string): string =>
  decodeURIComponent(pathToFileURL(`${repositoryRoot}/`).pathname);

const repositoryPaths =
  (repositoryRoot: string) =>
  (relativeSourcePath: string, sourcemapPath: string): string => {
    if (Str.includes(NODE_MODULES_DIRECTORY)(relativeSourcePath)) {
      return relativeSourcePath;
    }
    const absolute = absoluteOf(relativeSourcePath, sourcemapPath);
    const prefix = rootPrefix(repositoryRoot);
    if (!Str.startsWith(prefix)(absolute)) {
      return relativeSourcePath;
    }
    return Str.slice(prefix.length)(absolute);
  };

/** @internal */
export const sourcemapPathTransformOf = (
  root: string | undefined,
): ((relativeSourcePath: string, sourcemapPath: string) => string) =>
  repositoryPaths(searchForWorkspaceRoot(root ?? process.cwd()));
