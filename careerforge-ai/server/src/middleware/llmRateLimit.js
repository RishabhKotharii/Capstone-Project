import rateLimit from 'express-rate-limit';
export const llmRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 40,
  standardHeaders: true,
  legacyHeaders: false,
  // Opt-in switch for local benchmarks only; never set it in production.
  skip: () => process.env.RATE_LIMIT_DISABLED === '1',
  keyGenerator: (req) => req.user.sub,
  handler: (_req, res) =>
    res.status(429).json({
      error: {
        code: 'LLM_RATE_LIMITED',
        message:
          'You have reached the preparation request limit for this 15-minute window. Please try again later.',
      },
    }),
});
