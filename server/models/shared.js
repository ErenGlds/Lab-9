export function toJSONTransform(doc, ret) {
  ret.id = String(ret._id);
  delete ret._id;
  delete ret.__v;
  return ret;
}

export function isValidYear(value) {
  return (
    Number.isInteger(value) &&
    value >= 1000 &&
    value <= new Date().getFullYear()
  );
}
