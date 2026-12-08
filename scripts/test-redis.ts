import { redis } from "../server/config/redis";

async function main() {
  try {
    console.log("Connecting to Redis...");

    const response = await redis.ping();

    console.log("Redis response:", response);
    console.log("Connection status:", redis.status);
  } finally {
    redis.disconnect();
  }
}

main().catch((error: unknown) => {
  console.error("Redis test failed:", error);
  process.exitCode = 1;
});