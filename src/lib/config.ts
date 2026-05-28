const port = localStorage.getItem("vs-queue-port") ?? "3333";
export const QUEUE_SERVER = `http://localhost:${port}`;
