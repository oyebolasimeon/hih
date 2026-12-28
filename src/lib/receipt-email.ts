import {
  buildFullPaymentReceipt,
  fullReceiptToPdfInput,
} from "@/lib/receipt-document";
import { generateReceiptPdf } from "@/lib/receipt-pdf";
import { buildBrandedEmail } from "@/lib/email-layout";
import { getAppBaseUrl } from "@/lib/app-url";
import { sendMail } from "@/lib/smtp";
import { Payment } from "@/models/Payment";

function receiptEmailHtml(receipt: Awaited<ReturnType<typeof buildFullPaymentReceipt>>) {
  if (!receipt) return "";
  const rows = receipt.breakdown
    .map(
      (line) =>
        `<tr><td style="padding:8px 0;color:#5A6A7D;">${line.label}</td><td style="padding:8px 0;text-align:right;font-weight:600;color:#0B1F3A;">${receipt.currency} ${line.amount.toLocaleString()}</td></tr>`
    )
    .join("");

  const business = receipt.business;
  const stay = receipt.stay;
  const logos = `
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 16px;">
      <tr>
        <td style="vertical-align:middle;">
          <img src="${receipt.hihLogoUrl}" width="44" height="44" alt="House In Hand" style="display:block;border:0;border-radius:8px;width:44px;height:44px;object-fit:contain;" />
          <div style="margin-top:6px;font-weight:700;color:#0B1F3A;">House In Hand</div>
        </td>
        ${
          business
            ? `<td style="vertical-align:middle;text-align:right;">
                ${
                  business.logoUrl
                    ? `<img src="${business.logoUrl}" width="44" height="44" alt="${business.name}" style="display:inline-block;border:0;border-radius:8px;width:44px;height:44px;object-fit:contain;" />`
                    : ""
                }
                <div style="margin-top:6px;font-weight:700;color:#0B1F3A;">${business.name}</div>
              </td>`
            : ""
        }
      </tr>
    </table>
  `;

  const businessBlock = business
    ? `<div style="margin:0 0 16px;padding:12px;border:1px solid #E0D4C2;border-radius:8px;background:#FAF6EF;">
        <p style="margin:0 0 6px;font-size:12px;letter-spacing:0.08em;text-transform:uppercase;color:#008585;">Business</p>
        <p style="margin:0;font-weight:700;color:#0B1F3A;">${business.name}</p>
        ${business.legalName ? `<p style="margin:4px 0 0;color:#5A6A7D;">Legal name: ${business.legalName}</p>` : ""}
        ${business.cacNumber ? `<p style="margin:4px 0 0;color:#5A6A7D;">CAC: ${business.cacNumber}</p>` : ""}
        ${business.businessAddress ? `<p style="margin:4px 0 0;color:#5A6A7D;">${business.businessAddress}</p>` : ""}
        ${business.phone ? `<p style="margin:4px 0 0;color:#5A6A7D;">Phone: ${business.phone}</p>` : ""}
        ${business.authorizedRepName ? `<p style="margin:4px 0 0;color:#5A6A7D;">Authorised representative: ${business.authorizedRepName}</p>` : ""}
      </div>`
    : "";

  const stayBlock = stay
    ? `<div style="margin:0 0 16px;padding:12px;border:1px solid #E0D4C2;border-radius:8px;">
        <p style="margin:0 0 6px;font-size:12px;letter-spacing:0.08em;text-transform:uppercase;color:#008585;">Stay</p>
        <p style="margin:0;font-weight:700;color:#0B1F3A;">${stay.propertyName}${stay.unitName ? ` · ${stay.unitName}` : ""}</p>
        <p style="margin:4px 0 0;color:#5A6A7D;">${stay.checkIn} to ${stay.checkOut} · ${stay.nights} night(s)</p>
        ${stay.address ? `<p style="margin:4px 0 0;color:#5A6A7D;">${stay.address}</p>` : ""}
        <p style="margin:4px 0 0;color:#5A6A7D;">Guest: ${stay.guestName || receipt.payer?.name || "—"}</p>
        <p style="margin:4px 0 0;color:#5A6A7D;">Booking channel: ${stay.channelLabel}</p>
        ${stay.channelReservationId ? `<p style="margin:4px 0 0;color:#5A6A7D;">Channel reservation: ${stay.channelReservationId}</p>` : ""}
      </div>`
    : "";

  return `
    ${logos}
    <h1 style="margin:0 0 8px;font-size:20px;color:#0B1F3A;">${receipt.purposeLabel}</h1>
    <p style="margin:0 0 16px;color:#5A6A7D;">Receipt <strong>${receipt.receiptNumber || receipt.paymentId}</strong></p>
    ${businessBlock}
    ${stayBlock}
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:16px 0;border-top:1px solid #E0D4C2;border-bottom:1px solid #E0D4C2;">
      ${rows}
    </table>
    ${
      receipt.rentPeriodLabel
        ? `<p style="margin:0 0 8px;color:#5A6A7D;">Rent period: ${receipt.rentPeriodLabel}</p>`
        : ""
    }
    <p style="margin:16px 0 0;">
      <a href="${receipt.receiptPdfUrl}" style="display:inline-block;background:#008585;color:#fff;text-decoration:none;padding:12px 18px;border-radius:6px;font-weight:600;">Download PDF receipt</a>
    </p>
    <p style="margin:12px 0 0;color:#5A6A7D;font-size:13px;">Your PDF receipt is also attached to this email.</p>
  `;
}

export async function sendPaymentReceiptEmail(paymentId: string, userId: string) {
  const receipt = await buildFullPaymentReceipt(paymentId, userId);
  if (!receipt?.payer?.email) return;

  const pdf = await generateReceiptPdf(fullReceiptToPdfInput(receipt));
  const filename = `${receipt.receiptNumber || receipt.paymentId}.pdf`;
  const html = await buildBrandedEmail(receiptEmailHtml(receipt));

  await sendMail({
    to: receipt.payer.email,
    subject: `${receipt.purposeLabel} receipt · ${receipt.receiptNumber || receipt.paymentId}`,
    html,
    attachments: [
      {
        filename,
        content: pdf,
        contentType: "application/pdf",
      },
    ],
  });

  const appUrl = getAppBaseUrl();
  await Payment.findByIdAndUpdate(paymentId, {
    receiptPdfUrl: `${appUrl}/api/portal/payments/${paymentId}/receipt/pdf`,
  });
}

export async function sendAgreementDocumentEmail(input: {
  to: string;
  subject: string;
  bodyHtml: string;
  pdf: Buffer;
  filename: string;
}) {
  const html = await buildBrandedEmail(input.bodyHtml);
  await sendMail({
    to: input.to,
    subject: input.subject,
    html,
    attachments: [
      {
        filename: input.filename,
        content: input.pdf,
        contentType: "application/pdf",
      },
    ],
  });
}
