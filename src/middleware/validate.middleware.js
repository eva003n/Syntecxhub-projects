export const validate = (schema) => (req, res, next) => {
  const result = schema.safeParse({ ...req.body, ...req.params, ...req.query });

  if (!result.success) {
    return res.status(400).json({
      error: "Validation failed",
      details: result.error.issues.map(({ path, message }) => ({
        field: path.join("."),
        message,
      })),
    });
  }

  req.validated = result.data;
  next();
};
