const mongoose = require('mongoose');
const options = require('../config/options');

const registrationSchema = new mongoose.Schema(
  {
    regId: { type: String, required: true, unique: true },
    fullName: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, lowercase: true, trim: true, unique: true, maxlength: 120 },
    phone: { type: String, required: true, trim: true },
    college: { type: String, required: true, trim: true, maxlength: 140 },
    department: { type: String, required: true, trim: true, maxlength: 100 },
    year: { type: String, required: true, enum: options.years },
    domain: { type: String, required: true, enum: options.domains.map((d) => d.id) },
    duration: { type: String, required: true, enum: options.durations },
    skills: { type: String, trim: true, maxlength: 300, default: '' },
    motivation: { type: String, trim: true, maxlength: 800, default: '' },
    resumeLink: { type: String, trim: true, maxlength: 300, default: '' },
    status: { type: String, enum: options.statuses, default: 'New' }
  },
  { timestamps: true }
);

registrationSchema.index({ createdAt: -1 });

module.exports = mongoose.model('Registration', registrationSchema);
