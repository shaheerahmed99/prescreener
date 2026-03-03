import { transporter } from "../config/email";
import { generateLeadEmailHtml } from "../constants/converstion.template";
import { variables } from "../constants/variables";

async function sendConversationEmail(messages: any) {
  try {
    const htmlContent = generateLeadEmailHtml(messages);
    const emailRecipients = (variables.EMAIL_SEND_TO ?? "")
      .split(",")
      .map((email) => email.trim())
      .filter(Boolean);
    const mailOptions = {
      from: variables.EMAIL_FROM,
      to: emailRecipients,
      subject: `Outcome Lead Received `,
      html: htmlContent,
    };

    await transporter.sendMail(mailOptions);
    return {
      success: true,
      messageId: "Email Sent Successfully!",
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Unknown error",
    };
  }
}

export { sendConversationEmail };
