import { describe, it, expect } from "vitest";
import { parsePackageJsonStack, detectStackFromDiff } from "../stackDetector";

describe("parsePackageJsonStack", () => {
  it("returns Node.js for any package.json", () => {
    expect(parsePackageJsonStack("{}")).toContain("Node.js");
  });

  it("detects React from dependencies", () => {
    const pkg = JSON.stringify({ dependencies: { react: "^19.0.0" } });
    expect(parsePackageJsonStack(pkg)).toContain("React");
  });

  it("detects TypeScript from devDependencies", () => {
    const pkg = JSON.stringify({ devDependencies: { typescript: "^5.0.0" } });
    expect(parsePackageJsonStack(pkg)).toContain("TypeScript");
  });

  it("detects Electron", () => {
    const pkg = JSON.stringify({ devDependencies: { electron: "^33.0.0" } });
    expect(parsePackageJsonStack(pkg)).toContain("Electron");
  });

  it("detects IndexedDB via idb", () => {
    const pkg = JSON.stringify({ dependencies: { idb: "^8.0.0" } });
    expect(parsePackageJsonStack(pkg)).toContain("IndexedDB");
  });

  it("returns ['Node.js'] on invalid JSON", () => {
    expect(parsePackageJsonStack("not json")).toEqual(["Node.js"]);
  });

  it("deduplicates labels", () => {
    const pkg = JSON.stringify({ dependencies: { react: "^19.0.0" }, devDependencies: { react: "^19.0.0" } });
    const stack = parsePackageJsonStack(pkg);
    expect(stack.filter(s => s === "React").length).toBe(1);
  });
});

describe("detectStackFromDiff", () => {
  it("returns empty array when no indicator files in diff", () => {
    expect(detectStackFromDiff("diff --git a/src/App.tsx b/src/App.tsx")).toEqual([]);
  });

  it("detects package.json in diff", () => {
    const diff = "diff --git a/package.json b/package.json\n+++ b/package.json";
    expect(detectStackFromDiff(diff)).toContain("package.json");
  });

  it("detects pyproject.toml in diff", () => {
    const diff = "+++ b/pyproject.toml";
    expect(detectStackFromDiff(diff)).toContain("pyproject.toml");
  });

  it("detects requirements.txt in diff", () => {
    const diff = "+++ b/requirements.txt";
    expect(detectStackFromDiff(diff)).toContain("requirements.txt");
  });

  it("detects Cargo.toml in diff", () => {
    const diff = "+++ b/Cargo.toml";
    expect(detectStackFromDiff(diff)).toContain("Cargo.toml");
  });
});
