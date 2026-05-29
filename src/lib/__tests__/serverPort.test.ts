// @vitest-environment node
import { describe, it, expect } from "vitest";
import net from "net";
import { findAvailablePort } from "../../../electron/server";

function occupy(port: number): Promise<net.Server> {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.listen(port, "127.0.0.1", () => resolve(s));
    s.on("error", reject);
  });
}

describe("findAvailablePort", () => {
  it("returns the first candidate when all are free", async () => {
    const port = await findAvailablePort([19333, 19334, 19335]);
    expect(port).toBe(19333);
  });

  it("skips occupied ports", async () => {
    const s = await occupy(19333);
    try {
      const port = await findAvailablePort([19333, 19334, 19335]);
      expect(port).toBe(19334);
    } finally {
      await new Promise<void>((r) => s.close(() => r()));
    }
  });

  it("throws when all candidates are occupied", async () => {
    const servers = await Promise.all([occupy(19333), occupy(19334), occupy(19335)]);
    try {
      await expect(findAvailablePort([19333, 19334, 19335])).rejects.toThrow("No available port");
    } finally {
      await Promise.all(servers.map((s) => new Promise<void>((r) => s.close(() => r()))));
    }
  });
});
