import { type Item, type PageInfo } from "fumadocs-core/source";
import { buildPageTree } from "fumadocs-core/page-tree";
import { createTreeTransformer } from "fumadocs-core/source/tree";

interface CustomFileData {
  path: string;
  content: string;
  frontmatter: Record<string, any>;
}

async function gatherPages(directory: string): Promise<PageInfo[]> {
  // Implement your custom file reading logic here
  const pages: PageInfo[] = [];

  // Example structure for each page
  pages.push({
    url: "/docs/example",
    file: "example.mdx", // Virtual file path
    frontmatter: {
      title: "Example Page",
      description: "This is an example",
    },
    data: {
      /* your custom data */
    },
  });

  return pages;
}

export async function createCustomPageTree() {
  const pages = await gatherPages("your/custom/directory");

  const transformer = createTreeTransformer({
    baseUrl: "/docs",
    defaultIcon: undefined,
    iconTransformer: (icon) => icon,
  });

  const tree = buildPageTree(pages);
  const transformedTree = transformer(tree);

  return transformedTree;
}
