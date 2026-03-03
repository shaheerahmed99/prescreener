import nodemailer from "nodemailer";
import { variables } from "../constants/variables";

export const transporter = nodemailer.createTransport({
  host: variables.BREVO_HOST,
  port: parseInt(variables.BREVO_PORT || "465"),
  secure: true,
  auth: {
    user: variables.BREVO_USER,
    pass: variables.BREVO_API_KEY,
  },
});
