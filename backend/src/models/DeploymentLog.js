import mongoose from 'mongoose';

export const LOG_LEVELS = ['info', 'warn', 'error', 'success'];
export const LOG_STAGES = ['queue', 'build', 'test', 'deploy', 'verify', 'system'];

const deploymentLogSchema = new mongoose.Schema(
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
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    level: {
      type: String,
      enum: LOG_LEVELS,
      default: 'info',
      required: true
    },
    stage: {
      type: String,
      enum: LOG_STAGES,
      default: 'system',
      required: true
    },
    message: {
      type: String,
      required: true,
      trim: true
    },
    timestamp: {
      type: Date,
      default: Date.now,
      required: true
    }
  },
  {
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

deploymentLogSchema.index({ deployment: 1, timestamp: 1 });
deploymentLogSchema.index({ owner: 1, project: 1, level: 1, timestamp: -1 });

export const DeploymentLog = mongoose.model('DeploymentLog', deploymentLogSchema);
