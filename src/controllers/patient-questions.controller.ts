import { Request, Response } from "express";
import {
  PatientFormData,
  PatientQuestionsService,
} from "../services/patient-questions.service";
export class PatientQuestionController {
  static async createPatient(req: Request, res: Response) {
    try {
      const formData: PatientFormData = req.body;
      if (
        !formData.firstName ||
        !formData.lastName ||
        !formData.phoneNo1 ||
        !formData.email
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Missing required fields: firstName, lastName, phoneNo1 are required",
        });
      }

      const result = await PatientQuestionsService.createPatient(formData);
      res.status(201).json({
        success: true,
        message: "Patient records created successfully",
        data: result,
      });
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : "Failed to process PDF";
      res.status(500).json({ error: errorMessage });
    }
  }

  static async createPatientFromBulkExcel(req: Request, res: Response) {
    try {
      const formData = req.body;
      const result =
        await PatientQuestionsService.createPatientFromBulkExcel(formData);
      res.status(201).json({
        success: true,
        message: "Patient records created successfully",
        data: result,
      });
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : "Failed to process request";
      res.status(500).json({ error: errorMessage });
    }
  }
}
