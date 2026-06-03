const NPM_FRAMEWORK_MAP: Record<string, string> = {
  react: "React",
  next: "Next.js",
  vue: "Vue",
  "@vue/core": "Vue",
  svelte: "Svelte",
  "@sveltejs/kit": "SvelteKit",
  electron: "Electron",
  idb: "IndexedDB",
  express: "Express",
  fastify: "Fastify",
  prisma: "Prisma",
  "drizzle-orm": "Drizzle ORM",
  "@supabase/supabase-js": "Supabase",
  "@tanstack/react-query": "TanStack Query",
};

export const STACK_INDICATOR_FILES = [
  "package.json",
  "pyproject.toml",
  "requirements.txt",
  "Cargo.toml",
  "go.mod",
  "Gemfile",
  "composer.json",
] as const;

export function parsePackageJsonStack(content: string): string[] {
  try {
    const pkg = JSON.parse(content) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    const deps = { ...pkg.dependencies, ...pkg.devDependencies };
    const stack: string[] = ["Node.js"];
    if (deps["typescript"]) stack.push("TypeScript");
    for (const [dep, label] of Object.entries(NPM_FRAMEWORK_MAP)) {
      if (deps[dep] && !stack.includes(label)) stack.push(label);
    }
    return stack;
  } catch {
    return ["Node.js"];
  }
}

export function detectStackFromDiff(diff: string): string[] {
  return STACK_INDICATOR_FILES.filter(
    (filename) =>
      diff.includes(`+++ b/${filename}`) ||
      diff.includes(`diff --git a/${filename} `)
  );
}
