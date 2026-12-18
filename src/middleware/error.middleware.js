import { logger } from "../lib/logger.js"

// Exported so tests can check what gets logged
export const log = logger()

export const errorHandler = (err, req, res, next) => {
    // Malformed JSON body
    if (err?.type === "entity.parse.failed") {
        return res.status(400).json({ error: "Invalid JSON body" })
    }

    // Duplicate unique key (e.g. updating email to one that's already taken)
    if (err?.code === 11000) {
        const field = Object.keys(err.keyValue ?? {})[0] ?? "field"
        return res.status(409).json({ error: `A record with that ${field} already exists` })
    }

    if (err?.name === "ValidationError" || err?.name === "CastError") {
        return res.status(400).json({ error: err.message })
    }

    const status = err?.status ?? 500

    // 4xx errors are expected client mistakes (bad token, not found...);
    // only server errors are worth logging
    if (status >= 500) {
        log.error(err)
    }

    return res.status(status).json({
        error: err?.message ?? "Internal server error",
    })
}
