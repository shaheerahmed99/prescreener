import mongoose, { Schema, Document } from "mongoose";

export interface IPatientTranscriptAnalyzer extends Document {
  patient_id: string;
  protocol_id: string;
  conversation_id: string;
  total_questions_extracted?: number;

  extracted_QA?: [any];
  createdAt?: Date;
  updatedAt?: Date;
}

const PatientTranscriptAnalyzerSchema: Schema = new Schema(
  {
    patient_id: { type: String, required: true },
    protocol_id: { type: String, required: true },
    conversation_id: { type: String, required: true },
    total_questions_extracted: { type: Number, default: 0 },
    extracted_QA: { type: Array, default: [] },
  },
  {
    timestamps: true,
    collection: "patient_transcript_analyzer",
  }
);

export default mongoose.model<IPatientTranscriptAnalyzer>(
  "patient_transcript_analyzer",
  PatientTranscriptAnalyzerSchema
);
