import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import fs from "node:fs/promises";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import mongoose from "mongoose";

const MONGO_CANDIDATES = [
  process.env.MONGOD_PATH,
  "/opt/homebrew/bin/mongod",
  "/usr/local/bin/mongod",
  "/usr/bin/mongod",
].filter(Boolean);

const freePort = () =>
  new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });

const waitForPort = async (port, child, attempts = 60) => {
  for (let index = 0; index < attempts; index += 1) {
    if (child?.exitCode !== null && child?.exitCode !== undefined) {
      throw new Error("mongod exited before it was ready.");
    }
    const reachable = await new Promise((resolve) => {
      const socket = net.connect(port, "127.0.0.1");
      socket.once("connect", () => {
        socket.destroy();
        resolve(true);
      });
      socket.once("error", () => resolve(false));
    });
    if (reachable) return;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error("Timed out waiting for mongod.");
};

// Uses a throwaway local mongod by default. Set TEST_MONGODB_URI to run the
// same suite against an external MongoDB instance.
export async function startTestDatabase() {
  if (process.env.TEST_MONGODB_URI) {
    await mongoose.connect(process.env.TEST_MONGODB_URI, {
      dbName: `growgar_test_${Date.now()}`,
      serverSelectionTimeoutMS: 15000,
    });
    return {
      uri: process.env.TEST_MONGODB_URI,
      stop: async () => {
        await mongoose.connection.dropDatabase();
        await mongoose.disconnect();
      },
    };
  }

  const binary = MONGO_CANDIDATES.find((candidate) => existsSync(candidate));
  if (!binary) {
    throw new Error(
      "No local mongod found. Install MongoDB or set TEST_MONGODB_URI / MONGOD_PATH."
    );
  }

  const port = await freePort();
  const dbPath = await fs.mkdtemp(path.join(os.tmpdir(), "growgar-test-mongo-"));
  const child = spawn(
    binary,
    [
      "--dbpath",
      dbPath,
      "--port",
      String(port),
      "--bind_ip",
      "127.0.0.1",
      "--quiet",
    ],
    { stdio: "ignore" }
  );

  await waitForPort(port, child);
  const uri = `mongodb://127.0.0.1:${port}/growgar_test`;
  await mongoose.connect(uri, {
    dbName: "growgar_test",
    serverSelectionTimeoutMS: 15000,
  });

  return {
    uri,
    stop: async () => {
      await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
      child.kill("SIGTERM");
      await fs.rm(dbPath, { recursive: true, force: true }).catch(() => {});
    },
  };
}

export const pngBuffer = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==",
  "base64"
);
