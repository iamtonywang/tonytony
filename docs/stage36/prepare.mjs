// Build an offline, secret-free release. Never reads an environment file or installs packages.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve, join } from "node:path";

const hash = data => createHash("sha256").update(data).digest("hex");
const files = ["../stage34/relay.mjs", "runtime.mjs", "tony-sms.service"].map(name => ({
  name: name.split("/").at(-1),
  data: readFileSync(new URL(name, import.meta.url), "utf8").replaceAll("\r\n", "\n"),
}));
if (hash(files[0].data) !== "b1aca22a09985ccfdc18e762f05ba94a50724facf403eed2b31a42c180305965") {
  throw new Error("The reviewed relay changed. Review the source before packaging.");
}
if (process.argv.length !== 3) throw new Error("Usage: node prepare.mjs NEW_OUTPUT_DIRECTORY");
const out = resolve(process.argv[2]);
mkdirSync(out, {mode: 0o700});
const manifest = files.map(({name,data}) => {
  writeFileSync(join(out,name),data,{flag:"wx",mode:0o600});
  return hash(data)+"  "+name+"\n";
}).join("");
writeFileSync(join(out,"SHA256SUMS"),manifest,{flag:"wx",mode:0o600});
console.log("SHA256SUMS SHA-256",hash(manifest));
