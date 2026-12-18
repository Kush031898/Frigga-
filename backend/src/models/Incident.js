import mongoose from 'mongoose';

export const INCIDENT_SEVERITIES = ['Low', 'Medium', 'High', 'Critical'];
export const INCIDENT_STATUSES = ['Open', 'Investigating', 'Resolved'];

const incidentSchema = new mongoose.Schema(
  {
    deployment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Deployment',
      required: true
    },
    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: true
    },
    reportedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    title: {
      type: String,
      required: [true, 'Incident title is required'],
      trim: true,
      minlength: [3, 'Incident title must be at least 3 characters'],
      maxlength: [150, 'Incident title must be at most 150 characters']
    },
    description: {
      type: String,
      trim: true,
      maxlength: [1000, 'Description must be at most 1000 characters'],
      default: ''
    },
    severity: {
      type: String,
      enum: INCIDENT_SEVERITIES,
      required: true
    },
    status: {
      type: String,
      enum: INCIDENT_STATUSES,
      default: 'Open',
      required: true
    },
    resolutionNotes: {
      type: String,
      trim: true,
      maxlength: [1000, 'Resolution notes must be at most 1000 characters'],
      default: ''
    },
    resolvedAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        ret.id = ret._id.toString();
        delete ret._id;
        delete ret.__v;
        return ret;
      }
    }
  }
);

incidentSchema.index({ reportedBy: 1, status: 1, severity: 1, createdAt: -1 });
incidentSchema.index({ deployment: 1 });
incidentSchema.index({ project: 1, status: 1 });

export const Incident = mongoose.model('Incident', incidentSchema);
