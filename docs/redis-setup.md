# Redis Infrastructure Setup

## Requirements

- Docker Desktop
- Running Docker Engine

## Download Redis

```powershell
docker pull redis:7-alpine
```

## Create persistent volume

```powershell
docker volume create flight-redis-data
```

## Create Redis container

```powershell
docker run -d `
  --name flight-redis `
  -p 127.0.0.1:6379:6379 `
  -v flight-redis-data:/data `
  redis:7-alpine `
  redis-server --appendonly yes
```

## Verify connectivity

```powershell
docker exec flight-redis redis-cli PING
```

Expected response: `PONG`

## Manage the container

```powershell
docker stop flight-redis
docker start flight-redis
docker logs flight-redis
```

## Connection URL

`redis://127.0.0.1:6379`

## Security

Redis is bound to localhost and does not have password authentication configured. This configuration is intended for local development only.