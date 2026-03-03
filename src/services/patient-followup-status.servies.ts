import openai from "../config/openai";
import PatientFollowupStatus from "../models/patient-followup-status.schema";
import patientQuestionsSchema from "../models/patient-questions.schema";
import { pgPool } from "../config/pg";
import uploadedProtocolDetailsSchema from "../models/uploaded-protocol-details.schema";
import ProtocolDocument from "../models/protocol-document.schema";
import { analysisPrompt } from "../constants/prompts";
import patientTranscriptAnalyze from "../models/patient-transcript-analyzer.schema";
import patientTranscriptAnalyzerSchema from "../models/patient-transcript-analyzer.schema";

async function getEmbedding(text: string): Promise<number[]> {
  const resp = await openai.embeddings.create({
    model: "text-embedding-3-small",
    input: text,
  });
  return resp.data[0].embedding;
}
export class PatientFollowupStatusService {
  static async approveFollowup(patientId: string) {
    try {
      const patientIdNum = parseInt(patientId, 10);
      if (isNaN(patientIdNum)) {
        throw new Error("Invalid patient ID");
      }

      const [followupStatus, patientQuestions] = await Promise.all([
        PatientFollowupStatus.findOne({ patient_id: patientIdNum }),
        patientQuestionsSchema.findOne({ patientId: String(patientIdNum) }),
      ]);

      if (!followupStatus) {
        throw new Error("Patient followup status record not found");
      }

      if (followupStatus.is_crc_approved) {
        throw new Error("CRC already approved");
      }

      if (!patientQuestions) {
        throw new Error("Patient questions record not found");
      }

      const getUploadProtocol = await uploadedProtocolDetailsSchema.findOne({
        protocol_id: patientQuestions.protocol_id,
      });
      if (!getUploadProtocol) {
        throw new Error("Protocol not uploaded");
      }

      // const getSite = await pgPool.query(
      //   `SELECT id,name FROM sites WHERE id = $1`,
      //   [parseInt(getUploadProtocol.site_id, 10)]
      // );
      // if (getSite.rows.length === 0) {
      //   throw new Error("No site found");
      // }

      // const siteName = getSite.rows[0].name;
      // const siteId = getSite.rows[0].id;

      const siteName = "Sample Site Name";
      const siteVisitMessage = `I hope you’re doing well. You’ve been selected for a ${siteName} site visit. Could you please let me know which day and time would be most convenient for you to visit? We’ll schedule it accordingly.`;

      const setPatientQuestion = await patientQuestionsSchema.updateOne(
        { patientId: patientIdNum },
        {
          $set: {
            siteVisitQuestion: siteVisitMessage,
            // siteId: siteId,
          },
        },
      );
      if (setPatientQuestion.matchedCount === 0) {
        throw new Error("Site Visit Question not added");
      }
      const updatedFollowupStatus =
        await PatientFollowupStatus.findOneAndUpdate(
          { patient_id: patientIdNum },
          {
            $set: { is_crc_approved: true, crc_approved_datetime: new Date() },
          },
          { new: true },
        );
      if (!updatedFollowupStatus) {
        throw new Error("Failed to update followup status");
      }

      return updatedFollowupStatus;
    } catch (error) {
      throw new Error(error instanceof Error ? error.message : "Unknown error");
    }
  }

  static async transcriptAnalyzer(patientId: string) {
    const patientIdNum = parseInt(patientId, 10);

    // Check existing records
    const existingRecords = await patientTranscriptAnalyzerSchema.find({
      patient_id: patientIdNum,
    });

    const followupRecords = await PatientFollowupStatus.find({
      patient_id: patientIdNum,
    });
    if (!followupRecords?.length) {
      throw new Error("No followup records found");
    }

    const existingConversationIds = new Set(
      existingRecords.map((r) => r.conversation_id),
    );
    const newRecords = followupRecords.filter(
      (r) => !existingConversationIds.has(r.conversation_id),
    );

    if (!newRecords.length) {
      return existingRecords;
    }
    // Process all records in parallel
    await Promise.allSettled(
      newRecords.map(async (record) => {
        if (!record.transcript?.length) {
         
          return;
        }

        // Get context via vector search
        const questionEmbedding = await getEmbedding(
          "inclusion criteria exclusion criteria",
        );
       
        const contextChunks = await ProtocolDocument.aggregate([
          {
            $vectorSearch: {
              index: "vector_index",
              path: "embedding",
              queryVector: questionEmbedding,
              numCandidates: 100,
              limit: 10,
              filter: { protocol_id: record.protocol_id },
            },
          },
          {
            $project: {
              _id: 0,
              text: 1,
              score: { $meta: "vectorSearchScore" },
            },
          },
        ]);

        if (!contextChunks.length) {
          console.log("Skipping - No vector results:", record.protocol_id);
          return;
        }

        // Extract Q&A using AI
        const context = contextChunks.map((c) => c.text).join("\n\n");
        const completion = await openai.chat.completions.create({
          model: "gpt-4.1",
          messages: [
            {
              role: "system",
              content:
                "You are an expert clinical trial data analyst extracting Q&A from transcripts related to inclusion/exclusion criteria.",
            },
            {
              role: "user",
              content: analysisPrompt(context, record.transcript),
            },
          ],
          temperature: 0.1,
          max_tokens: 6000,
          response_format: { type: "json_object" },
        });

        const parsed = JSON.parse(
          completion.choices[0]?.message?.content ?? "{}",
        );
        const extractedQA = parsed.extractedQA || parsed.data || [];

        // Save result
        await patientTranscriptAnalyzerSchema.create({
          patient_id: patientIdNum,
          protocol_id: record.protocol_id,
          conversation_id: record.conversation_id,
          total_questions_extracted: extractedQA.length,
          extracted_QA: extractedQA,
        });
      }),
    );

    return patientTranscriptAnalyzerSchema.find({ patient_id: patientIdNum });
  }
}