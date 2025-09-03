import { octokit } from "@/lib/octo";
import { createCompiler } from "@fumadocs/mdx-remote";
import { env } from "~env";
import { tryCatch } from "../try-catch";
import { z } from "zod";
import { frontmatterSchema } from "fumadocs-mdx/config";

const optionalFrontMatter = frontmatterSchema.partial();

const compiler = createCompiler();

export async function getPage(slugs: string[] | undefined) {
  if (!slugs) return undefined;
  const { firstPath: REPO, restPath: FILE_PATH } = getPath(slugs);

  const { error, data: response } = await tryCatch(
    octokit.rest.repos.getContent({
      owner: env.GITHUB_ORG_NAME,
      path: FILE_PATH,
      repo: REPO,
    })
  );
  if (error) {
    console.error("Error fetching file:", error);
    return undefined;
  }
  if (!Array.isArray(response.data) && response.data.type === "file") {
    const content = Buffer.from(response.data.content, "base64").toString(
      "utf8"
    );

    return compiler.compile<z.infer<typeof optionalFrontMatter>>({
      source: content,
    });
  }
  return undefined;
}

function getPath(str: string[]): { firstPath: string; restPath: string } {
  const parts = decodeURIComponent(str.join("/")).split("/");

  // docs/ or docs/(single word) -> .github/index.mdx or .github/(single word).mdx
  if (parts.length === 0) {
    return { firstPath: ".github", restPath: "index.mdx" };
  }
  if (parts.length === 1) {
    return { firstPath: ".github", restPath: parts[0] + ".mdx" };
  }

  // docs/(multi/word/path) -> (first word), (content)/(rest/of/path).mdx
  const firstPath = parts[0];
  const restPath = "content/" + parts.slice(1).join("/") + ".mdx";
  return { firstPath, restPath };
}

async function generateParams() {
  const params: { slug: string[] }[] = [];

  // list all repositories
  const repos = await octokit.rest.repos.listForOrg({
    org: env.GITHUB_ORG_NAME,
    type: "all",
  });

  // remove .repos from the list
  // generate params for .github > index, other files
  const metaRepos = repos.data.filter((repo) => repo.name.startsWith("."));

  const githubMetaRepo = metaRepos.find((repo) => repo.name === ".github");
  if (githubMetaRepo) {
    const githubMetaContents = await tryCatch(
      octokit.rest.repos.getContent({
        owner: env.GITHUB_ORG_NAME,
        repo: githubMetaRepo.name,
        path: "",
      })
    );

    if (
      !githubMetaContents.error &&
      Array.isArray(githubMetaContents.data.data)
    ) {
      const mdxFiles = githubMetaContents.data.data.filter(
        (item) => item.type === "file" && item.name.endsWith(".mdx")
      );

      for (const file of mdxFiles) {
        if (file.name === "index.mdx") {
          params.push({ slug: [] });
        } else {
          params.push({ slug: [file.name.replace(/\.mdx?$/, "")] });
        }
      }
    }
  }

  // generate params for other repos by looking at their content folder
  const pageRepos = repos.data.filter((repo) => !repo.name.startsWith("."));
  const errors: any[] = [];

  // Check each repo concurrently for better performance
  const promises = pageRepos.map(async (repo) => {
    const { error, data } = await tryCatch(
      octokit.rest.repos.getContent({
        owner: env.GITHUB_ORG_NAME,
        repo: repo.name,
        path: "content",
      })
    );

    if (error) {
      if ("status" in error && error.status !== 404) {
        errors.push({ repo: repo.name, error: error.message });
      }
      return undefined;
    }

    if (Array.isArray(data)) {
      return {
        name: repo.name,
        fullName: repo.full_name,
      };
    }
  });

  const results = await Promise.all(promises);

  // Filter out null results
  const validResults = results.filter((result) => result !== undefined);
}
// Usage
// const compiled = await compileMDX({ source: fileContent! });

console.log("generateParams()", await generateParams());
