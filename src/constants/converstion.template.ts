function escapeHtml(value: any): string {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function objectToHtml(data: any): string {
  if (data === null || data === undefined) {
    return `<em>null</em>`;
  }

  // Primitive types
  if (typeof data !== "object") {
    return escapeHtml(data);
  }

  // Arrays
  if (Array.isArray(data)) {
    return `
      <ul>
        ${data.map((item) => `<li>${objectToHtml(item)}</li>`).join("")}
      </ul>
    `;
  }

  // Objects
  return `
    <table border="1" cellpadding="8" cellspacing="0" style="border-collapse:collapse;width:100%;">
      ${Object.entries(data)
        .map(
          ([key, value]) => `
          <tr>
            <td style="font-weight:bold; width:30%;">${escapeHtml(key)}</td>
            <td>${objectToHtml(value)}</td>
          </tr>
        `
        )
        .join("")}
    </table>
  `;
}

export function generateLeadEmailHtml(data: any): string {
  return `
    <html>
      <body style="font-family:Arial, sans-serif;">
        <h3>New Outcome Lead Received</h3>
        ${objectToHtml(data)}
      </body>
    </html>
  `;
}
