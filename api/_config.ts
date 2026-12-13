import {
  DEFAULT_KEY_HOURLY_LIMIT,
  DEFAULT_SHARE_RESERVE,
  GIPHY_MAX_LIMIT,
  type GiphyHandlerConfig,
} from './_giphyHandler.js'
import { DEFAULT_RATE_LIMIT, DEFAULT_RATE_WINDOW_SEC, DEFAULT_SHARE_RATE_LIMIT } from './_rateLimit.js'

type Env = Record<string, string | undefined>

export const parsePositive = (value: string | undefined) => {
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined
}

/** result count per GIPHY request, capped at what GIPHY returns anyway */
const parseResultLimit = (value: string | undefined) => {
  const parsed = parsePositive(value)
  return parsed === undefined ? undefined : Math.min(GIPHY_MAX_LIMIT, Math.max(1, Math.floor(parsed)))
}

/** 0 is meaningful here (disables the default key), so only blank/invalid values fall back */
const parseNonNegative = (value: string | undefined, fallback: number) => {
  if (value === undefined || value.trim() === '') {
    return fallback
  }
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed >= 0 ? Math.floor(parsed) : fallback
}

/** a fraction from 0 up to (not including) 1; blank or out of range falls back */
const parseFraction = (value: string | undefined, fallback: number) => {
  if (value === undefined || value.trim() === '') {
    return fallback
  }
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed >= 0 && parsed < 1 ? parsed : fallback
}

/** shared by the Vercel function and the Vite dev middleware so both read the same env vars */
export const giphyConfigFromEnv = (env: Env): GiphyHandlerConfig => ({
  apiKey: env.GIPHY_API_KEY,
  trendLimit: parseResultLimit(env.GIPHY_TREND_LIMIT),
  searchLimit: parseResultLimit(env.GIPHY_SEARCH_LIMIT),
  rateLimit: {
    limit: parseNonNegative(env.DEFAULT_KEY_RATE_LIMIT, DEFAULT_RATE_LIMIT),
    windowSec: parsePositive(env.DEFAULT_KEY_RATE_WINDOW_SEC) ?? DEFAULT_RATE_WINDOW_SEC,
    // Vercel's Upstash integration injects KV_REST_API_*; a manual Upstash setup uses UPSTASH_REDIS_REST_*
    redisUrl: env.UPSTASH_REDIS_REST_URL || env.KV_REST_API_URL,
    redisToken: env.UPSTASH_REDIS_REST_TOKEN || env.KV_REST_API_TOKEN,
  },
  shareRateLimit: parseNonNegative(env.DEFAULT_KEY_SHARE_RATE_LIMIT, DEFAULT_SHARE_RATE_LIMIT),
  keyHourlyLimit: parseNonNegative(env.GIPHY_KEY_HOURLY_LIMIT, DEFAULT_KEY_HOURLY_LIMIT),
  shareReserve: parseFraction(env.DEFAULT_KEY_SHARE_RESERVE, DEFAULT_SHARE_RESERVE),
})
