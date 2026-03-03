import mongoose, { Schema, Document } from "mongoose";

export type ProtocolStatus = "Original" | "Updated" | "Cancelled" | "Removed";

export interface IUploadedProtocolDetails extends Document {
  indication: string;
  enrollment_startDate?: Date;
  is_updated: boolean;
  status?: ProtocolStatus;
  protocol_id: string;
  protocol_no: string;
  site_id: string[];
  file: mongoose.Types.ObjectId;
  indication_protocol: string;
  createdAt?: Date;
  updatedAt?: Date;
}

const UploadedProtocolDetailsSchema: Schema = new Schema(
  {
    indication: { type: String, required: true },
    enrollment_startDate: { type: Date, required: false },
    is_updated: { type: Boolean, required: true },
    status: {
      type: String,
      enum: ["Original", "Updated", "Cancelled", "Removed"],
      required: false,
      default: function (this: { is_updated?: boolean }) {
        return this?.is_updated ? "Updated" : "Original";
      },
    },
    protocol_id: { type: String, required: true },
    protocol_no: { type: String, required: true },
    indication_protocol: { type: String, required: false },
    site_id: { type: [String], required: true },
    file: {
      type: Schema.Types.ObjectId,
      ref: "uploaded-files",
      required: true,
    },
  },
  { timestamps: true }
);

export default mongoose.model<IUploadedProtocolDetails>(
  "uploaded-protocol-details",
  UploadedProtocolDetailsSchema
);
