// Runs a paginated find and returns { data, pagination }.
// `query` can adjust the find before it runs, e.g. to add .populate().
export const paginate = async (Model, filter, { page, limit }, { sort = { createdAt: -1 }, query } = {}) => {
  let find = Model.find(filter)
    .sort(sort)
    .skip((page - 1) * limit)
    .limit(limit);
  if (query) find = query(find);

  const [data, total] = await Promise.all([find, Model.countDocuments(filter)]);

  const totalPages = Math.ceil(total / limit);
  return {
    data,
    pagination: {
      page,
      limit,
      total,
      totalPages,
      hasNextPage: page < totalPages,
      hasPrevPage: page > 1,
    },
  };
};
