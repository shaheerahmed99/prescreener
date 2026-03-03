import mongoose, { Document, Schema } from "mongoose";

export interface IPatientQuestions extends Document {
  firstName: string;
  middleName?: string;
  lastName: string;
  phoneNo1: string;
  phoneNo2?: string;
  email?: string;
  dateOfBirth?: string;
  bestTimeToCall?: string[];
  patientId?: string;
  userId?: number;
  siteId: number;
  questions: string;
  siteVisitQuestion: string;
  protocol_id?: string;
  status?: boolean;
  isExcelImport?: boolean;
  sitevisit_call_status?: boolean;
  conversation_id?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

const PatientQuestionsSchema = new Schema<IPatientQuestions>(
  {
    firstName: { type: String, required: true },
    middleName: { type: String },
    lastName: { type: String, required: true },
    phoneNo1: { type: String, required: true },
    phoneNo2: { type: String },
    email: { type: String },
    dateOfBirth: { type: String },
    bestTimeToCall: { type: [String] },
    patientId: { type: String },
    userId: { type: Number },
    siteId: { type: Number, default: null },
    questions: { type: String, required: true },
    siteVisitQuestion: { type: String, default: null },
    conversation_id: { type: String, default: null },
    sitevisit_call_status: { type: Boolean, default: false },
    protocol_id: { type: String },
    status: { type: Boolean, default: false },
    isExcelImport: { type: Boolean, default: false },
  },
  { timestamps: true },
);

export default mongoose.model<IPatientQuestions>(
  "patient-questions",
  PatientQuestionsSchema,
);
