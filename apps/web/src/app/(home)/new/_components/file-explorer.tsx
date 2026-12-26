"use client";

import type { VirtualFile, VirtualDirectory } from "@better-t-stack/template-generator";

import { Tree, Folder, File } from "@/components/ui/file-tree";
export type { VirtualFile, VirtualDirectory } from "@better-t-stack/template-generator";

interface FileExplorerProps {
  root: VirtualDirectory;
  selectedPath: string | null;
  onSelectFile: (file: VirtualFile) => void;
}

function initialFolders(node: VirtualDirectory, selectedPath: string | null, depth = 0): string[] {
  if (depth >= 2 && !selectedPath?.startsWith(`${node.path}/`)) return [];
  const folders = [node.path];
  for (const child of node.children) {
    if (child.type === "directory") {
      folders.push(...initialFolders(child, selectedPath, depth + 1));
    }
  }
  return folders;
}

export function FileExplorer({ root, selectedPath, onSelectFile }: FileExplorerProps) {
  return (
    <Tree
      initialExpandedItems={initialFolders(root, selectedPath)}
      indicator={false}
      className="py-2 font-mono"
    >
      <DirectoryContents node={root} selectedPath={selectedPath} onSelectFile={onSelectFile} />
    </Tree>
  );
}

interface DirectoryContentsProps {
  node: VirtualDirectory;
  selectedPath: string | null;
  onSelectFile: (file: VirtualFile) => void;
}

function DirectoryContents({ node, selectedPath, onSelectFile }: DirectoryContentsProps) {
  return (
    <Folder
      element={node.name}
      value={node.path}
      className="min-h-5 text-xs pointer-coarse:min-h-8"
    >
      {node.children.map((child) =>
        child.type === "directory" ? (
          <DirectoryContents
            key={child.path}
            node={child}
            selectedPath={selectedPath}
            onSelectFile={onSelectFile}
          />
        ) : (
          <File
            key={child.path}
            value={child.path}
            isSelect={selectedPath === child.path}
            aria-current={selectedPath === child.path || undefined}
            onClick={() => onSelectFile(child)}
            className="min-h-5 whitespace-nowrap text-left text-xs pointer-coarse:min-h-8"
          >
            {child.name}
          </File>
        ),
      )}
    </Folder>
  );
}
