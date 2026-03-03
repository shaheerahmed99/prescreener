import mongoose from "mongoose";
import patientQuestionsSchema from "../models/patient-questions.schema";
import questionnaireSchema from "../models/questionnaire.schema";

interface SiteAssignment {
  siteId: number;
  protocolId: string;
  isActive: boolean;
}
export interface PatientFormData {
  firstName: string;
  middleName?: string;
  lastName: string;
  phoneNo1: string;
  phoneNo2?: string;
  email?: string;
  dateOfBirth?: string;
  bestTimeToCall?: string;
  userId?: string | number;
  patientId?: string;
  siteAssignments?: SiteAssignment[];
}

export interface ExcelPatientFormData {
  firstName: string;
  middleName?: string;
  lastName: string;
  phoneNo1: string;
  phoneNo2?: string;
  email?: string;
  dateOfBirth?: string;
  bestTimeToCall?: string;
  userId?: string | number;
  patientId?: string;
  siteId: number;
  protocol_id: string;
}

export class PatientQuestionsService {
  static async createPatient(formData: PatientFormData) {
    if (!formData.siteAssignments || formData.siteAssignments.length === 0) {
      throw new Error("At least one site assignment is required");
    }

    try {
      const existingPatients = await Promise.all(
        formData.siteAssignments.map((assignment) =>
          patientQuestionsSchema.findOne({
            email: formData.email,
            phoneNo1: formData.phoneNo1,
            siteId: assignment.siteId,
            protocol_id: assignment.protocolId,
          }),
        ),
      );

      const existingSites = formData.siteAssignments
        .filter((_, index) => existingPatients[index] !== null)
        .map((assignment) => assignment.siteId);

      if (existingSites.length > 0) {
        throw new Error(
          `Patient with given email and phone number already exists for site(s): ${existingSites.join(", ")}`,
        );
      }

      const protocolIds = formData.siteAssignments.map((a) => a.protocolId);
      console.log("Fetching questionnaires for protocols:", protocolIds);
      const questionnaires = await questionnaireSchema.find({
        protocol_id: { $in: protocolIds },
      });
      console.log("Found questionnaires:", questionnaires);

      const questionnaireMap = new Map(
        questionnaires.map((q) => [q.protocol_id, q]),
      );

      const missingProtocols = formData.siteAssignments
        .filter((assignment) => !questionnaireMap.has(assignment.protocolId))
        .map((assignment) => assignment.protocolId);

      if (missingProtocols.length > 0) {
        throw new Error(
          `No active questionnaire found for protocol(s): ${missingProtocols.join(", ")}`,
        );
      }

      const session = await mongoose.startSession();
      session.startTransaction();
      try {
        const records = await Promise.all(
          formData.siteAssignments.map((assignment) => {
            const questionnaire = questionnaireMap.get(assignment.protocolId);

            return patientQuestionsSchema.create({
              firstName: formData.firstName,
              middleName: formData.middleName,
              lastName: formData.lastName,
              phoneNo1: formData.phoneNo1,
              phoneNo2: formData.phoneNo2,
              email: formData.email,
              questions: questionnaire!.questionnaire,
              dateOfBirth: formData.dateOfBirth,
              bestTimeToCall: formData.bestTimeToCall,
              userId: formData.userId ? Number(formData.userId) : undefined,
              patientId: formData.patientId,
              siteId: assignment.siteId,
              protocol_id: assignment.protocolId,
              isActive: assignment.isActive,
            });
          }),
        );
        await session.commitTransaction();
        return records;
      } catch (error) {
        await session.abortTransaction();
        throw error;
      } finally {
        session.endSession();
      }
    } catch (error) {
      // Better error handling
      if (error instanceof Error) {
        throw error;
      }
      throw new Error(`Error creating patient records: ${String(error)}`);
    }
  }

  static async createPatientFromBulkExcel(formData: ExcelPatientFormData) {
    try {
      const questionnaires = await questionnaireSchema.findOne({
        protocol_id: formData.protocol_id,
      });
      if (!questionnaires) {
        throw new Error(
          `No active questionnaire found for protocol_id: ${formData.protocol_id}`,
        );
      }

      const createdRecords = await patientQuestionsSchema.create(
        { ...formData, questions: questionnaires.questionnaire }
      );
      return createdRecords;
    } catch (error) {
      throw new Error(
        `Error creating patient records in bulk: ${String(error)}`,
      );
    }
  }
}
