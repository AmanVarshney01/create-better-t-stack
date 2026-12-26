"use client";

import { memo, useMemo } from "react";
import { toast } from "sonner";

import type { BundledLanguage } from "@/components/ui/kibo-ui/code-block";
import {
  CodeBlock,
  CodeBlockBody,
  CodeBlockContent,
  CodeBlockCopyButton,
  CodeBlockFilename,
  CodeBlockFiles,
  CodeBlockHeader,
  CodeBlockItem,
} from "@/components/ui/kibo-ui/code-block";
import { track } from "@/lib/analytics";

interface CodeViewerProps {
  filePath: string;
  content: string;
  extension: string;
}

function hasOwnKey<T extends object>(object: T, key: PropertyKey): key is keyof T {
  return Object.hasOwn(object, key);
}

// Map file extensions to Shiki language IDs
function getLanguage(extension: string): BundledLanguage | null {
  const languageMap = {
    ts: "typescript",
    tsx: "tsx",
    js: "javascript",
    mjs: "javascript",
    cjs: "javascript",
    jsx: "jsx",
    json: "json",
    jsonc: "jsonc",
    svg: "xml",
    md: "markdown",
    mdx: "mdx",
    css: "css",
    scss: "scss",
    html: "html",
    vue: "vue",
    svelte: "svelte",
    astro: "astro",
    yaml: "yaml",
    yml: "yaml",
    toml: "toml",
    sql: "sql",
    prisma: "prisma",
    graphql: "graphql",
    sh: "bash",
    bash: "bash",
    zsh: "bash",
    fish: "bash",
    dockerfile: "dockerfile",
    env: "shellscript",
    hbs: "handlebars",
  } satisfies Record<string, BundledLanguage>;
  const normalizedExtension = extension.toLowerCase();
  return hasOwnKey(languageMap, normalizedExtension) ? languageMap[normalizedExtension] : null;
}

export const CodeViewer = memo(function CodeViewer({
  filePath,
  content,
  extension,
}: CodeViewerProps) {
  const filename = useMemo(() => filePath.split("/").pop() || filePath, [filePath]);
  const language = getLanguage(filename.startsWith(".env") ? "env" : extension || filename);
  const languageId = language ?? "text";

  const codeData = useMemo(
    () => [
      {
        language: languageId,
        filename,
        code: content,
      },
    ],
    [languageId, filename, content],
  );

  return (
    <div className="flex h-full flex-col overflow-hidden bg-fd-background">
      <CodeBlock
        key={filePath}
        data={codeData}
        defaultValue={languageId}
        className="flex h-full flex-col rounded-[4px] bg-fd-background"
      >
        <CodeBlockHeader>
          <CodeBlockFiles>
            {(item) => (
              <CodeBlockFilename key={item.language} value={item.language} title={filePath}>
                {filePath}
              </CodeBlockFilename>
            )}
          </CodeBlockFiles>
          {content !== "[Binary file]" && (
            <CodeBlockCopyButton
              onCopy={() => track("preview_file_copy", { path: filePath })}
              onError={() =>
                toast.error("Unable to copy this file. Select the code and copy it manually.")
              }
            />
          )}
        </CodeBlockHeader>
        <CodeBlockBody className="flex-1 overflow-auto [&_.shiki]:bg-fd-background! dark:[&_.shiki]:bg-fd-background! bg-fd-background">
          {(item) => (
            <CodeBlockItem key={item.language} value={item.language}>
              <CodeBlockContent
                language={language ?? undefined}
                syntaxHighlighting={language !== null}
                themes={{
                  light: "catppuccin-latte",
                  dark: "catppuccin-mocha",
                }}
                className="bg-fd-background"
              >
                {item.code}
              </CodeBlockContent>
            </CodeBlockItem>
          )}
        </CodeBlockBody>
      </CodeBlock>
    </div>
  );
});

interface EmptyStateProps {
  message?: string;
}

export function CodeViewerEmpty({
  message = "Select a file to view its content",
}: EmptyStateProps) {
  return (
    <div className="flex h-full items-center justify-center text-fd-muted-foreground">
      <p className="font-mono text-[13px] leading-[1.55]">{message}</p>
    </div>
  );
}
