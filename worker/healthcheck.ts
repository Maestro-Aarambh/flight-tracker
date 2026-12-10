import Redis from "ioredis";

async function main(): Promise<void> {

    const redisUrl = process.env.REDIS_URL;

    if (!redisUrl) {
        process.exitCode = 1;
        return;
    }

    const redis = new Redis(redisUrl, {
        connectTimeout: 3000,
        maxRetriesPerRequest: 1,
        retryStrategy: () => null,
        lazyConnect: true,
    });

    try {

        const ttl = await redis.ttl("flights:latest");

        process.exitCode = ttl > 0 ? 0 : 1;

    } catch {

        process.exitCode = 1;

    } finally {

        redis.disconnect();
    }
}

void main();