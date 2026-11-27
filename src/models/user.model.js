import {model, Schema} from "mongoose"

const userSchema = new Schema(
  {
    username: String,
    email: {
      type: String,
      unique: true,
    },
    phoneNumber: String,

    role: {
      type: String,
      default: "user",
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    profilePicture: String,
  },
  {
    timestamps: true,
  },
);

userSchema.set("toJSON", {
  transform: function(doc, user){
     user = {
      ... user,
      id: user._id
     }
     delete user._id
     delete user.__v
     return user;
  }
})
export const User = model('Users', userSchema);
