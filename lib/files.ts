import { Octokit } from "octokit";
import { octokit } from "./octo";

// Type definitions
interface FileInfo {
  path: string;
  content: string;
  size: number;
  sha: string;
  url: string;
}

interface RepositoryInfo {
  name: string;
  fullName: string;
  private: boolean;
  defaultBranch: string;
  language: string | null;
  updatedAt: string;
}

interface DirectoryItem {
  name: string;
  path: string;
  type: "file" | "dir";
  size: number;
  sha: string;
}

interface SearchResult {
  path: string;
  repository: string;
  filePath: string;
  url: string;
  sha: string;
}

interface MultipleFilesResult {
  files: FileInfo[];
  errors: Array<{ path: string; error: string }>;
}

interface ProcessResult<T> {
  path: string;
  result?: T;
  error?: string;
}

interface ParsedPath {
  repo: string;
  filePath: string;
}

type ProcessFunction<T> = (file: FileInfo) => Promise<T> | T;

class OrganizationFileFetcher {
  private org: string;
  private octokit: Octokit;

  constructor(organizationName: string, authToken: string) {
    this.org = organizationName;
    this.octokit = octokit;
  }

  /**
   * Parse a path like "repositoryName/path/to/file.txt"
   * Returns { repo, filePath }
   */
  private parsePath(fullPath: string): ParsedPath {
    const parts = fullPath.split("/");
    if (parts.length < 2) {
      throw new Error("Path must be in format: repositoryName/path/to/file");
    }

    const repo = parts[0];
    const filePath = parts.slice(1).join("/");

    return { repo, filePath };
  }

  /**
   * Get a single file from any repository in the organization
   */
  async getFile(fullPath: string, ref: string = "main"): Promise<FileInfo> {
    const { repo, filePath } = this.parsePath(fullPath);

    try {
      console.log(`Fetching: ${filePath} from ${this.org}/${repo}`);

      const response = await this.octokit.rest.repos.getContent({
        owner: this.org,
        repo: repo,
        path: filePath,
        ref: ref,
      });

      // Type guard to ensure we have file data
      if (Array.isArray(response.data)) {
        throw new Error(`Path ${fullPath} is a directory, not a file`);
      }

      if (response.data.type === "file" && "content" in response.data) {
        const content = Buffer.from(response.data.content, "base64").toString(
          "utf8"
        );
        return {
          path: fullPath,
          content: content,
          size: response.data.size,
          sha: response.data.sha,
          url: response.data.html_url,
        };
      } else {
        throw new Error(
          `Path ${fullPath} is not a file or content is not available`
        );
      }
    } catch (error: any) {
      if (error.status === 404) {
        throw new Error(`File not found: ${fullPath}`);
      }
      throw new Error(`Error fetching ${fullPath}: ${error.message}`);
    }
  }

  /**
   * Get multiple files from different repositories
   */
  async getMultipleFiles(
    paths: string[],
    ref: string = "main"
  ): Promise<MultipleFilesResult> {
    const results: FileInfo[] = [];
    const errors: Array<{ path: string; error: string }> = [];

    for (const path of paths) {
      try {
        const file = await this.getFile(path, ref);
        results.push(file);
      } catch (error: any) {
        errors.push({ path, error: error.message });
      }
    }

    return { files: results, errors };
  }

  /**
   * List all repositories in the organization
   */
  async listRepositories(
    type: "all" | "public" | "private" | "forks" | "sources" | "member" = "all"
  ): Promise<RepositoryInfo[]> {
    try {
      const repos = await this.octokit.paginate(
        this.octokit.rest.repos.listForOrg,
        {
          org: this.org,
          type: type,
          per_page: 100,
        }
      );

      return repos.map((repo) => ({
        name: repo.name,
        fullName: repo.full_name,
        private: repo.private,
        defaultBranch: repo.default_branch,
        language: repo.language,
        updatedAt: repo.updated_at,
      }));
    } catch (error: any) {
      throw new Error(`Error listing repositories: ${error.message}`);
    }
  }

  /**
   * Get directory contents from any repository
   */
  async getDirectory(
    fullPath: string,
    ref: string = "main"
  ): Promise<DirectoryItem[]> {
    const { repo, filePath } = this.parsePath(fullPath);

    try {
      const response = await this.octokit.rest.repos.getContent({
        owner: this.org,
        repo: repo,
        path: filePath,
        ref: ref,
      });

      if (Array.isArray(response.data)) {
        return response.data.map((item) => ({
          name: item.name,
          path: `${repo}/${item.path}`,
          type: item.type as "file" | "dir",
          size: item.size || 0,
          sha: item.sha,
        }));
      } else {
        throw new Error(`Path ${fullPath} is not a directory`);
      }
    } catch (error: any) {
      if (error.status === 404) {
        throw new Error(`Directory not found: ${fullPath}`);
      }
      throw new Error(`Error fetching directory ${fullPath}: ${error.message}`);
    }
  }

  /**
   * Search for files across all repositories in the organization
   */
  async searchFiles(
    filename: string,
    extension: string = ""
  ): Promise<SearchResult[]> {
    try {
      const query = `org:${this.org} filename:${filename}${extension}`;

      const response = await this.octokit.rest.search.code({
        q: query,
        per_page: 100,
      });

      return response.data.items.map((item) => ({
        path: `${item.repository.name}/${item.path}`,
        repository: item.repository.name,
        filePath: item.path,
        url: item.html_url,
        sha: item.sha,
      }));
    } catch (error: any) {
      throw new Error(`Error searching files: ${error.message}`);
    }
  }

  /**
   * Batch process files with a custom function
   */
  async processFiles<T>(
    paths: string[],
    processFn: ProcessFunction<T>,
    ref: string = "main"
  ): Promise<ProcessResult<T>[]> {
    const results: ProcessResult<T>[] = [];

    for (const path of paths) {
      try {
        const file = await this.getFile(path, ref);
        const processed = await processFn(file);
        results.push({ path, result: processed });
      } catch (error: any) {
        results.push({ path, error: error.message });
      }
    }

    return results;
  }

  /**
   * Get file with large file support (for files > 1MB)
   */
  async getLargeFile(
    fullPath: string,
    ref: string = "main"
  ): Promise<FileInfo> {
    const { repo, filePath } = this.parsePath(fullPath);

    try {
      // First, get the commit to find the tree SHA
      const { data: commit } = await this.octokit.rest.repos.getCommit({
        owner: this.org,
        repo: repo,
        ref: ref,
      });

      // Get the tree recursively
      const { data: tree } = await this.octokit.rest.git.getTree({
        owner: this.org,
        repo: repo,
        tree_sha: commit.commit.tree.sha,
        recursive: "1",
      });

      // Find the file in the tree
      const file = tree.tree.find((item) => item.path === filePath);
      if (!file || !file.sha) {
        throw new Error(`File not found: ${fullPath}`);
      }

      // Get the blob content
      const { data: blob } = await this.octokit.rest.git.getBlob({
        owner: this.org,
        repo: repo,
        file_sha: file.sha,
      });

      const content = Buffer.from(blob.content, "base64").toString("utf8");

      return {
        path: fullPath,
        content: content,
        size: blob.size,
        sha: file.sha,
        url: `https://github.com/${this.org}/${repo}/blob/${ref}/${filePath}`,
      };
    } catch (error: any) {
      throw new Error(
        `Error fetching large file ${fullPath}: ${error.message}`
      );
    }
  }

  /**
   * Check if a file exists without downloading it
   */
  async fileExists(fullPath: string, ref: string = "main"): Promise<boolean> {
    try {
      const { repo, filePath } = this.parsePath(fullPath);

      await this.octokit.rest.repos.getContent({
        owner: this.org,
        repo: repo,
        path: filePath,
        ref: ref,
      });

      return true;
    } catch (error: any) {
      if (error.status === 404) {
        return false;
      }
      throw error;
    }
  }

  /**
   * Get file metadata without content
   */
  async getFileInfo(
    fullPath: string,
    ref: string = "main"
  ): Promise<Omit<FileInfo, "content">> {
    const { repo, filePath } = this.parsePath(fullPath);

    try {
      const response = await this.octokit.rest.repos.getContent({
        owner: this.org,
        repo: repo,
        path: filePath,
        ref: ref,
      });

      if (Array.isArray(response.data)) {
        throw new Error(`Path ${fullPath} is a directory, not a file`);
      }

      if (response.data.type === "file") {
        return {
          path: fullPath,
          size: response.data.size,
          sha: response.data.sha,
          url: response.data.html_url,
        };
      } else {
        throw new Error(`Path ${fullPath} is not a file`);
      }
    } catch (error: any) {
      if (error.status === 404) {
        throw new Error(`File not found: ${fullPath}`);
      }
      throw new Error(`Error fetching file info ${fullPath}: ${error.message}`);
    }
  }
}

// Usage Examples with TypeScript
async function examples(): Promise<void> {
  // Initialize with your organization name and personal access token
  const fetcher = new OrganizationFileFetcher(
    "your-org-name",
    "your-personal-access-token"
  );

  try {
    // 1. Get a single file
    const file: FileInfo = await fetcher.getFile("my-repo/src/config.json");
    console.log("File content:", file.content);

    // 2. Get multiple files from different repos
    const paths: string[] = [
      "repo1/README.md",
      "repo2/package.json",
      "repo3/src/index.js",
    ];
    const { files, errors }: MultipleFilesResult =
      await fetcher.getMultipleFiles(paths);
    console.log("Successfully fetched:", files.length);
    console.log("Errors:", errors.length);

    // 3. List all repositories
    const repos: RepositoryInfo[] = await fetcher.listRepositories();
    console.log(
      "Organization repositories:",
      repos.map((r) => r.name)
    );

    // 4. Get directory contents
    const dirContents: DirectoryItem[] = await fetcher.getDirectory(
      "my-repo/src"
    );
    console.log("Directory contents:", dirContents);

    // 5. Search for specific files across all repos
    const configFiles: SearchResult[] = await fetcher.searchFiles(
      "config",
      ".json"
    );
    console.log("Config files found:", configFiles);

    // 6. Process multiple files with custom logic
    interface ProcessedFile {
      lineCount: number;
      size: number;
      hasTests: boolean;
    }

    const results: ProcessResult<ProcessedFile>[] = await fetcher.processFiles(
      paths,
      (file: FileInfo): ProcessedFile => {
        return {
          lineCount: file.content.split("\n").length,
          size: file.size,
          hasTests: file.content.includes("test"),
        };
      }
    );
    console.log("Processing results:", results);

    // 7. Check if file exists
    const exists: boolean = await fetcher.fileExists("repo1/package.json");
    console.log("File exists:", exists);

    // 8. Get file info without content
    const fileInfo = await fetcher.getFileInfo("repo1/README.md");
    console.log("File info:", fileInfo);
  } catch (error) {
    console.error("Error:", (error as Error).message);
  }
}

// Export the class
export default OrganizationFileFetcher;
export type {
  FileInfo,
  RepositoryInfo,
  DirectoryItem,
  SearchResult,
  MultipleFilesResult,
  ProcessResult,
};

// Uncomment to run examples
// examples();
