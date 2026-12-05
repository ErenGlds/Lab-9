export function toJSONTransform(doc, ret) {
  ret.id = String(ret._id ?? ret.id);
  delete ret._id;
  delete ret.__v;
  delete ret.passwordHash;

  const author = ret.author;
  if (author && typeof author === "object" && typeof author.name === "string") {
    ret.author = { id: String(author.id ?? author._id), name: author.name };
  }

  return ret;
}

export function isValidYear(value) {
  return (
    Number.isInteger(value) &&
    value >= 1000 &&
    value <= new Date().getFullYear()
  );
}
