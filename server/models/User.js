import mongoose from "mongoose";
import bcrypt from "bcryptjs";

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
    },
    password: {
      type: String,
      required: true,
    },
    sessions: {
      type: [new mongoose.Schema({ sid: String, until: Date, mfa: Boolean }, { _id: false })],
      select: false, default: undefined,
    },
    factor: { type: String, select: false },
    maintenanceAt: { type: Date, select: false },
    factorStep: { type: Number, select: false },
    isAdmin: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

userSchema.methods.matchPasswords = async function (enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.password);
};

userSchema.pre("save", async function () {
  // Password resets and role changes invalidate every device in the same document write.
  if (!this.isNew && (this.isModified("password") || this.isModified("isAdmin"))) this.set("sessions", []);
  if (!this.isModified("password")) return;
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
});

const User = mongoose.model("User", userSchema);
export default User;
