import rateLimit from 'express-rate-limit';
export const authRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  // Opt-in switch for local benchmarks only; never set it in production.
  skip: () => process.env.RATE_LIMIT_DISABLED === '1',
  handler: (_req, res) =>
    res.status(429).json({
      error: {
        code: 'AUTH_RATE_LIMITED',
        message: 'Too many sign-in attempts. Please wait 15 minutes and try again.',
      },
    }),
});
