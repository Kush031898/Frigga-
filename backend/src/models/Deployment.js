import mongoose from 'mongoose';

export const DEPLOYMENT_ENVIRONMENTS = ['Development', 'Staging', 'Production'];
export const DEPLOYMENT_STATUSES = ['Queued', 'Running', 'Successful', 'Failed'];

const deploymentSchema = new mongoose.Schema(
  {
    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: true
    },
    triggeredBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    environment: {
      type: String,
      enum: DEPLOYMENT_ENVIRONMENTS,
      required: true
    },
    status: {
      type: String,
      enum: DEPLOYMENT_STATUSES,
      default: 'Queued',
      required: true
    },
    branch: {
      type: String,
      required: [true, 'Branch name is required'],
      trim: true,
      maxlength: [100, 'Branch name must be at most 100 characters']
    },
    commitHash: {
      type: String,
      required: [true, 'Commit hash is required'],
      trim: true,
      lowercase: true,
      match: [/^[a-f0-9]{7,40}$/, 'Commit hash must be 7-40 hexadecimal characters']
    },
    commitMessage: {
      type: String,
      trim: true,
      maxlength: [200, 'Commit message must be at most 200 characters'],
      default: ''
    },
    details: {
      type: String,
      trim: true,
      maxlength: [1000, 'Details must be at most 1000 characters'],
      default: ''
    },
    errorMessage: {
      type: String,
      default: null
    },
    startedAt: {
      type: Date,
      default: null
    },
    completedAt: {
      type: Date,
      default: null
    },
    durationMs: {
      type: Number,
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

deploymentSchema.index({ project: 1, createdAt: -1 });
deploymentSchema.index({ triggeredBy: 1, status: 1, createdAt: -1 });
deploymentSchema.index({ triggeredBy: 1, createdAt: -1 });

export const Deployment = mongoose.model('Deployment', deploymentSchema);
