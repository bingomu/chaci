import { build } from "esbuild";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { chmod, copyFile, mkdir, mkdtemp, readFile, rename, rm, utimes, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const extension = join(root, "extension");
const manifest = JSON.parse(await readFile(join(extension, "manifest.json"), "utf8"));
const pkg = JSON.parse(await readFile(join(root, "package.json"), "utf8"));
if (pkg.version !== manifest.version) throw new Error("项目与扩展版本不一致");
const filename = `chaci-v${manifest.version}-manual.zip`;
const output = join(root, "build");
await mkdir(output, { recursive: true });
const stage = await mkdtemp(join(output, ".stage-"));

try {
  const runtime = join(stage, "chaci");
  const entries = {
    [manifest.background.service_worker.replace(/\.js$/, "")]: "extension/src/background.ts",
    content: "extension/src/content.ts",
    popup: "extension/src/popup.ts",
    options: "extension/src/options.ts",
  };
  const result = await build({
    absWorkingDir: root,
    entryPoints: entries,
    outdir: runtime,
    bundle: true,
    format: "iife",
    platform: "browser",
    target: ["chrome110"],
    minify: true,
    charset: "utf8",
    metafile: true,
  });
  if (Object.keys(result.metafile.inputs).some((path) => path.includes("node_modules/"))) {
    throw new Error("发现新增的运行时依赖，请先核对分发许可");
  }
  const sources = ["manifest.json", "popup.html", "options.html", "ui.css", ...new Set(Object.values(manifest.icons))];
  await mkdir(join(runtime, "icons"), { recursive: true });
  for (const name of sources) await copyFile(join(extension, name), join(runtime, name));
  await copyFile(join(root, "public/privacy.html"), join(runtime, "privacy.html"));
  const licenseFiles = ["LICENSE", "third-party/esbuild-LICENSE.md"];
  await mkdir(join(runtime, "third-party"), { recursive: true });
  for (const name of licenseFiles) await copyFile(join(root, name), join(runtime, name));
  const files = [...sources, "privacy.html", ...licenseFiles, ...Object.keys(entries).map((key) => key + ".js")]
    .map((name) => "chaci/" + name).sort();

  // Fix order, modes and timestamps. Stored entries avoid compressor version differences.
  for (const name of files) {
    await chmod(join(stage, name), 0o644);
    await utimes(join(stage, name), 946684800, 946684800);
  }
  const zip = spawnSync("zip", ["-0Xq", filename, ...files], {
    cwd: stage, env: { ...process.env, TZ: "UTC", ZIPOPT: "" }, stdio: "inherit",
  });
  if (zip.status !== 0) throw new Error("打包失败，请安装 Info-ZIP 的 zip 命令");
  const hash = createHash("sha256").update(await readFile(join(stage, filename))).digest("hex");
  await writeFile(join(stage, "SHA256SUMS"), `${hash}  ${filename}\n`);
  await rename(join(stage, filename), join(output, filename));
  await rename(join(stage, "SHA256SUMS"), join(output, "SHA256SUMS"));
  console.log(`已生成 build/${filename}\nSHA-256  ${hash}`);
} finally {
  await rm(stage, { recursive: true, force: true });
}
