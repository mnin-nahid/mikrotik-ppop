const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  username: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  profileLimit: { type: Number, default: 0 }, // MB
  limitUpTime: { type: Number, default: 30 }, // days
  createdAt: { type: Date, default: Date.now },
  expiresAt: { type: Date, default: null },
  isActive: { type: Boolean, default: true },
  isMikrotikSynced: { type: Boolean, default: false }
});

module.exports = mongoose.model('User', userSchema);