import net from "net";
import { startServer } from "../server/queue-server";

async function isPortAvailable(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once("error", () => resolve(false));
    server.once("listening", () => { server.close(); resolve(true); });
    server.listen(port, "127.0.0.1");
  });
}

export async function findAvailablePort(candidates: number[]): Promise<number> {
  for (const port of candidates) {
    if (await isPortAvailable(port)) return port;
  }
  throw new Error(`No available port found among ${candidates.join(", ")}`);
}

export async function startManagedServer(): Promise<number> {
  const port = await findAvailablePort([3333, 3334, 3335]);
  startServer(port);
  return port;
}
