// Sends any error from the handler to next(), whether it throws
// synchronously or returns a rejected promise
export const asyncHandler = (requestHandler) => {
    return (req, res, next) =>
        Promise.resolve()
            .then(() => requestHandler(req, res, next))
            .catch(next)
}
