// Warnings to the developer who uses the library, silent in production. The
// one place of the main part that reads `process.env.NODE_ENV`; `local/` has
// its own, as it may not import the main part (P14).

// Replaced by the consumer's bundler, just as in Vue's esm-bundler build.
declare const process: { env: { NODE_ENV?: string } }

/**
 * Whether this is a development build. Ask before work only a warning needs,
 * such as reading a style. A try/catch keeps the constant replacement in
 * production builds; without a `process` it is a development build.
 */
export const isDevelopment = (): boolean => {
  try {
    return process.env.NODE_ENV !== 'production'
  } catch {
    return true
  }
}

/** Writes `message` to the console in a development build. */
export const warn = (message: string) => {
  if (isDevelopment()) {
    // oxlint-disable-next-line no-console -- development-only warning to the library user
    console.warn(`[QueryTable] ${message}`)
  }
}
