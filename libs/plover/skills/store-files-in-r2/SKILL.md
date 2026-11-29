---
name: store-files-in-r2
description: >
  Not implemented yet. Use when a plover app must store files in R2 or accept a file from the
  browser with limits enforced on the server: the Storage service, and an Upload declaration with a
  maximum size and accepted types.
metadata:
  purpose: >
    Let an AI accept a file from the browser and store it, with the limits enforced on the server.
  type: core
  library: "@masseater.dev/plover"
  library_version: "0.0.0"
requires:
  - write-server-code
---

# store-files-in-r2

> Not implemented yet. This page is the target interface that the owner agreed on. The code below is the shape an app will write once plover supports it. Do not use it in an app until this note is gone.

## Read and write files

```ts no-check
const files = yield * Storage;
yield * files.put(`avatars/${user.id}`, body, { contentType });
const object = yield * files.get(`avatars/${user.id}`);
```

## Accept an upload from the browser

Declare it in a shared module.

```ts no-check
export class AvatarUpload extends Upload.Service<AvatarUpload>()("user/AvatarUpload", {
  maxSize: "5 MB",
  accept: ["image/png", "image/jpeg"],
}) {}
```

Implement it in a `*.server.ts` file. The implementation runs after the file is stored.

```ts no-check
export const AvatarUploadLive = AvatarUpload.toLayer(
  Effect.succeed(({ key, size, contentType }) => SaveAvatar.enqueue({ key })),
);
```

Upload from a component.

```ts no-check
yield * AvatarUpload.upload(file);
```

The browser streams the file to the Worker. The Worker checks the size and the type, and writes it to R2. Every R2 call is a span.

## The promise

An AI that has this skill can accept a file from the browser and store it with limits enforced on the server.
