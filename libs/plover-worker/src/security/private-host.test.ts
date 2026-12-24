import { Array as Arr, Predicate, pipe } from "effect";
import { expect, test } from "vite-plus/test";

import { isPrivateHost } from "./private-host.ts";

/** @hime5 plover.private-host.test.private-hosts */
const PRIVATE_HOSTS = [
  "localhost",
  "app.localhost",
  "localhost.",
  "0.0.0.0",
  "127.0.0.1",
  "10.1.2.3",
  "100.127.255.255",
  "172.20.0.1",
  "192.168.1.1",
  "192.0.0.8",
  "198.18.0.1",
  "198.19.255.255",
  "169.254.169.254",
  "224.0.0.1",
  "255.255.255.255",
  "metadata.google.internal",
  "metadata.google.internal.",
  "[::1]",
  "[::]",
  "[fd00::1]",
  "[fe80::1]",
  "[ff02::1]",
  "[::ffff:7f00:1]",
  "[64:ff9b::a9fe:a9fe]",
  "[64:ff9b:1::a00:1]",
  "[2002:a00:1::]",
  "[2001::a00:1]",
  "[2001:0:a00:1::]",
  "[2001:db8::1]",
];

/** @hime5 plover.private-host.test.public-hosts */
const PUBLIC_HOSTS = [
  "example.com",
  "10.example.com",
  "1.1.1.1",
  "100.128.0.1",
  "172.32.0.1",
  "192.0.1.1",
  "198.20.0.1",
  "223.255.255.255",
  "[2606:4700:4700::1111]",
  "[2001:4860:4860::8888]",
];

test("loopback, private, link-local, translated, reserved and metadata hosts are private, public ones are not", () => {
  const leaked = pipe(PRIVATE_HOSTS, Arr.filter(Predicate.not(isPrivateHost)));
  const refused = pipe(PUBLIC_HOSTS, Arr.filter(isPrivateHost));

  expect({ leaked, refused }).toStrictEqual({ leaked: [], refused: [] });
});
