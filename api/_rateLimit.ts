import { createHmac } from 'node:crypto'
import type { IncomingMessage } from 'node:http'
import { logMetric } from './_metrics.js'

type RedisConfig = {
  /** Upstash Redis REST endpoint; without it counters live in this function instance's memory */
  redisUrl?: string
  redisToken?: string
}

export type RateLimitConfig = RedisConfig & {
  /** max default-key requests per client in one window; 0 disables the default key entirely */
  limit: number
  windowSec: number
  /** secret used to hash client IPs so raw addresses are never stored */
  hashSecret: string
  /** a separate counter for one kind of request (e.g. 'share'); left out, the main one */
  bucket?: string
}

export type RateLimitResult = {
  allowed: boolean
  limit: number
  remaining: number
  /** epoch ms when the current window ends */
  resetAt: number
}

export const DEFAULT_RATE_LIMIT = 30
export const DEFAULT_RATE_WINDOW_SEC = 24 * 60 * 60
/** per-client lookups of a shared link's GIF in one window, counted apart from searches */
export const DEFAULT_SHARE_RATE_LIMIT = 50

const KEY_PREFIX = 'giphytokakao:rl:'
const BUDGET_PREFIX = 'giphytokakao:budget:'
const HOUR_MS = 60 * 60 * 1000
const MEMORY_SWEEP_THRESHOLD = 5000

const memoryCounters = new Map<string, { count: number; resetAt: number }>()

const headerValue = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value[0] : value)?.split(',')[0]?.trim() || ''

/** Vercel sets x-real-ip / x-forwarded-for itself, so they can't be spoofed by the client there */
export const getClientIp = (req: IncomingMessage) =>
  headerValue(req.headers['x-real-ip']) ||
  headerValue(req.headers['x-forwarded-for']) ||
  req.socket?.remoteAddress ||
  'unknown'

const counterKey = ({ hashSecret, bucket }: RateLimitConfig, ip: string) =>
  KEY_PREFIX + (bucket ? `${bucket}:` : '') + createHmac('sha256', hashSecret).update(ip).digest('base64url').slice(0, 22)

const redisPipeline = async (config: RedisConfig, commands: (string | number)[][]) => {
  const response = await fetch(`${config.redisUrl}/pipeline`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${config.redisToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(commands),
  })
  if (!response.ok) {
    throw new Error(`REDIS_${response.status}`)
  }
  const results = (await response.json()) as { result?: unknown; error?: string }[]
  return results.map((entry) => {
    if (entry.error) {
      throw new Error(entry.error)
    }
    return entry.result
  })
}

const toResult = (config: RateLimitConfig, count: number, ttlSec: number): RateLimitResult => ({
  allowed: count <= config.limit,
  limit: config.limit,
  remaining: Math.max(0, config.limit - count),
  resetAt: Date.now() + Math.max(0, ttlSec) * 1000,
})

const sweepMemory = () => {
  if (memoryCounters.size < MEMORY_SWEEP_THRESHOLD) {
    return
  }
  const now = Date.now()
  for (const [key, entry] of memoryCounters) {
    if (entry.resetAt <= now) {
      memoryCounters.delete(key)
    }
  }
}

const readMemory = (key: string) => {
  const entry = memoryCounters.get(key)
  return entry && entry.resetAt > Date.now() ? entry : null
}

const hasRedis = (config: RedisConfig) => Boolean(config.redisUrl && config.redisToken)

/** counts one default-key request for this client and reports whether it's still within the limit */
export const consumeRateLimit = async (
  req: IncomingMessage,
  config: RateLimitConfig,
): Promise<RateLimitResult> => {
  const key = counterKey(config, getClientIp(req))

  if (hasRedis(config)) {
    try {
      // SET NX EX starts the window on the first request; INCR keeps the existing TTL
      const [, count, ttl] = await redisPipeline(config, [
        ['SET', key, 0, 'EX', config.windowSec, 'NX'],
        ['INCR', key],
        ['TTL', key],
      ])
      return toResult(config, Number(count), Number(ttl))
    } catch (err) {
      // fail open: a Redis outage shouldn't take search down with it
      logMetric('rate_limit_store_error', { message: err instanceof Error ? err.message : 'unknown' })
      return toResult(config, 0, config.windowSec)
    }
  }

  sweepMemory()
  const entry = readMemory(key) ?? { count: 0, resetAt: Date.now() + config.windowSec * 1000 }
  entry.count += 1
  memoryCounters.set(key, entry)
  return toResult(config, entry.count, (entry.resetAt - Date.now()) / 1000)
}

/** reports the client's current quota without counting a request */
export const peekRateLimit = async (
  req: IncomingMessage,
  config: RateLimitConfig,
): Promise<RateLimitResult> => {
  const key = counterKey(config, getClientIp(req))

  if (hasRedis(config)) {
    try {
      const [count, ttl] = await redisPipeline(config, [
        ['GET', key],
        ['TTL', key],
      ])
      const ttlSec = Number(ttl) > 0 ? Number(ttl) : config.windowSec
      return toResult(config, Number(count) || 0, ttlSec)
    } catch {
      return toResult(config, 0, config.windowSec)
    }
  }

  const entry = readMemory(key)
  return entry
    ? toResult(config, entry.count, (entry.resetAt - Date.now()) / 1000)
    : toResult(config, 0, config.windowSec)
}

export type GlobalBudgetConfig = RedisConfig & {
  /** default-key calls all visitors together may make in one clock hour; 0 means no cap */
  hourlyLimit: number
}

export type GlobalBudgetResult = {
  allowed: boolean
  /** epoch ms when the next hour starts */
  resetAt: number
}

let memoryBudget = { hour: -1, count: 0 }

const currentHour = () => Math.floor(Date.now() / HOUR_MS)

/**
 * Whether this hour's budget, shared by every visitor, has room for one more call. Checked before the
 * client's own quota and counted (countGlobalBudget) only after it passes, so a client over its own limit
 * can't use up everyone's hour, and a call turned away here doesn't cost the client a request. Two calls at
 * the same moment can both pass the check, so the cap can be overshot by a few.
 */
export const peekGlobalBudget = async (config: GlobalBudgetConfig): Promise<GlobalBudgetResult> => {
  const hour = currentHour()
  const resetAt = (hour + 1) * HOUR_MS
  if (config.hourlyLimit <= 0) {
    return { allowed: true, resetAt }
  }

  if (hasRedis(config)) {
    try {
      const [count] = await redisPipeline(config, [['GET', BUDGET_PREFIX + hour]])
      return { allowed: (Number(count) || 0) < config.hourlyLimit, resetAt }
    } catch (err) {
      // fail open, like the per-client counter
      logMetric('rate_limit_store_error', { message: err instanceof Error ? err.message : 'unknown' })
      return { allowed: true, resetAt }
    }
  }

  const count = memoryBudget.hour === hour ? memoryBudget.count : 0
  return { allowed: count < config.hourlyLimit, resetAt }
}

/** counts one call against this hour's shared budget */
export const countGlobalBudget = async (config: GlobalBudgetConfig) => {
  if (config.hourlyLimit <= 0) {
    return
  }
  const hour = currentHour()

  if (hasRedis(config)) {
    const key = BUDGET_PREFIX + hour
    try {
      // the key names its hour, so the TTL only has to outlive it
      await redisPipeline(config, [
        ['INCR', key],
        ['EXPIRE', key, HOUR_MS / 1000 + 300],
      ])
    } catch (err) {
      logMetric('rate_limit_store_error', { message: err instanceof Error ? err.message : 'unknown' })
    }
    return
  }

  if (memoryBudget.hour !== hour) {
    memoryBudget = { hour, count: 0 }
  }
  memoryBudget.count += 1
}
