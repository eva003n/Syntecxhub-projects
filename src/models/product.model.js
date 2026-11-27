import { model, Schema } from "mongoose";

const productSchema = new Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    price: {
      type: Number,
      required: true,
      min: 0,
    },
    description: {
      type: String,
      default: "",
    },
    category: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      index: true,
    },
  },
  {
    timestamps: true,
  },
);

productSchema.index({ price: 1 });

productSchema.set("toJSON", {
  transform: function (doc, product) {
    product = {
      ...product,
      id: product._id,
    };
    delete product._id;
    delete product.__v;
    return product;
  },
});

export const Product = model("Products", productSchema);
