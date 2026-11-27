class ApiError extends Error {
    constructor(message) {
        super(message)
        this.error = message
    }
}

