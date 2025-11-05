/* eslint-disable no-unused-vars */
/**
 * Centralized Express error handler to ensure consistent JSON responses.
 */
export const errorHandler = (err, req, res, _next) => {
  const isMulterError = err.name === 'MulterError';
  const statusCode = err.statusCode || (isMulterError ? 400 : 500);
  const message = err.message || 'Internal Server Error';

  // Optionally log stack traces in non-production environments.
  if (process.env.NODE_ENV !== 'production') {
    // eslint-disable-next-line no-console
    console.error(err);
  }

  res.status(statusCode).json({ message });
};
