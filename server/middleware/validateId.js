import mongoose from "mongoose";

export function validateId(req, res, next) {
  if (!mongoose.isObjectIdOrHexString(req.params.id)) {
    return res.status(400).json({ error: "id must be a valid ObjectId" });
  }
  next();
}
