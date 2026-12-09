import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';

const redis = new Redis({
  url: process.env.UPSTASH_REDIS_REST_URL,
  token: process.env.UPSTASH_REDIS_REST_TOKEN,
});

// 5 tentativas de login por minuto, por IP. Como funções da Vercel são
// stateless e podem rodar em instâncias diferentes a cada chamada, o
// limite precisa ficar num armazenamento compartilhado (Redis) em vez de
// uma variável em memória.
export const loginRatelimit = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(5, '1 m'),
  prefix: 'ratelimit:login',
});

export const visitRatelimit = new Ratelimit({redis, limiter:Ratelimit.slidingWindow(2,'30 m'),prefix:'ratelimit:visit'});

export const loginAccountRatelimit = new Ratelimit({redis,limiter:Ratelimit.slidingWindow(10,'15 m'),prefix:'ratelimit:login:account'});

export const mfaChallengeRatelimit = new Ratelimit({redis,limiter:Ratelimit.slidingWindow(5,'5 m'),prefix:'ratelimit:mfa:challenge'});
export const mfaAccountRatelimit = new Ratelimit({redis,limiter:Ratelimit.slidingWindow(10,'15 m'),prefix:'ratelimit:mfa:account'});
