import {model, Schema} from "mongoose"
import bcrypt from "bcryptjs"
import { ROLES } from "../lib/roles.js"

const SALT_ROUNDS = 12;

const userSchema = new Schema(
  {
    username: {
      type: String,
      unique: true,
      sparse: true, // older users may have no username
      trim: true,
    },
    email: {
      type: String,
      unique: true,
      lowercase: true,
      trim: true,
    },
    // Never returned by queries unless asked for with .select("+password")
    password: {
      type: String,
      select: false,
    },
    phoneNumber: String,

    role: {
      type: String,
      enum: ROLES,
      default: "user",
    },
    // false = blocked: the user can't sign in and their tokens stop working
    isActive: {
      type: Boolean,
      default: true,
    },
    blockedAt: {
      type: Date,
      default: null,
    },
    blockedReason: {
      type: String,
      default: null,
    },
    profilePicture: String,
  },
  {
    timestamps: true,
  },
);

// Hash the password whenever it is set or changed
userSchema.pre("save", async function () {
  if (!this.isModified("password")) return;
  this.password = await bcrypt.hash(this.password, SALT_ROUNDS);
});

userSchema.methods.comparePassword = function (candidate) {
  if (!this.password) return Promise.resolve(false);
  return bcrypt.compare(candidate, this.password);
};

// A user's notes, for .populate("notes"). Nothing is stored on the user:
// it is looked up from Note.owner. Soft-deleted notes are left out.
userSchema.virtual("notes", {
  ref: "Notes",
  localField: "_id",
  foreignField: "owner",
  match: { deletedAt: null },
  options: { sort: { updatedAt: -1 } },
});

userSchema.set("toJSON", {
  virtuals: true,
  transform: function(doc, user){
     user = {
      ... user,
      id: user._id
     }
     delete user._id
     delete user.__v
     delete user.password
     return user;
  }
})
export const User = model('Users', userSchema);
