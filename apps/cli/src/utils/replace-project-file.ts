import * as fs from "node:fs/promises";
import path from "node:path";

// Stage on the same filesystem so an interrupted write leaves the original readable.
export async function replaceProjectFile(target: string, content: string) {
  const stat = await fs.lstat(target);
  if (!stat.isFile()) throw new Error(`Expected a regular file at ${target}`);
  const temp = await fs.mkdtemp(path.join(path.dirname(target), ".bts-"));
  try {
    const staged = path.join(temp, path.basename(target));
    await fs.writeFile(staged, content, { flag: "wx" });
    // Creation applies the process umask. Restore the original permissions before rename.
    await fs.chmod(staged, stat.mode & 0o777);
    await fs.rename(staged, target);
  } finally {
    await fs.rm(temp, { recursive: true, force: true });
  }
}
