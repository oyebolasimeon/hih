import fs from "fs";
import path from "path";
import PDFDocument from "pdfkit";

export type ReceiptLine = {
  label: string;
  amount: number;
  kind?: "charge" | "deduction" | "subtotal" | "total";
};

export type ReceiptPropertyDetails = {
  listingType?: string;
  bedrooms?: number;
  bathrooms?: number;
  sizeSqm?: number;
  amenities?: string[];
  rentAmount?: number;
  rentPeriod?: string;
};

export type ReceiptBusinessDetails = {
  name: string;
  legalName?: string;
  cacNumber?: string;
  businessAddress?: string;
  authorizedRepName?: string;
  phone?: string;
  logoUrl?: string;
};

export type ReceiptStayDetails = {
  propertyName: string;
  unitName?: string;
  kind?: string;
  checkIn?: string;
  checkOut?: string;
  nights?: number;
  guestName?: string;
  guestEmail?: string;
  guestPhone?: string;
  channelLabel?: string;
  channelReservationId?: string;
  vatAmount?: number;
  vatRate?: number;
  checkInTime?: string;
  checkOutTime?: string;
};

export type ReceiptDocumentInput = {
  title: string;
  receiptNumber: string;
  issuedAt: Date;
  payerName: string;
  payeeName: string;
  propertyTitle?: string;
  propertyAddress?: string;
  propertyDetails?: ReceiptPropertyDetails;
  business?: ReceiptBusinessDetails;
  stay?: ReceiptStayDetails;
  legalHandler?: string;
  legalProvider?: "hih" | "own_legal";
  reference?: string;
  currency: string;
  lines: ReceiptLine[];
  totalAmount: number;
  purposeLabel: string;
  rentPeriodLabel?: string;
  signatures?: Array<{
    role: string;
    name: string;
    signedAt?: Date | null;
  }>;
  footerNote?: string;
};

const PAGE = { left: 48, right: 48, width: 499 };
const COLORS = {
  navy: "#0B1F3A",
  teal: "#008585",
  cream: "#FAF6EF",
  sand: "#E0D4C2",
  muted: "#5A6A7D",
  white: "#FFFFFF",
  tealLight: "#E6F4F4",
};

function brandLogoPath() {
  const emailLogo = path.join(process.cwd(), "public", "logo-email.png");
  if (fs.existsSync(emailLogo)) return emailLogo;
  const logo = path.join(process.cwd(), "public", "logo.png");
  return fs.existsSync(logo) ? logo : null;
}

async function loadRemoteImage(url?: string | null): Promise<Buffer | null> {
  const value = (url || "").trim();
  if (!/^https?:\/\//i.test(value)) return null;
  try {
    const res = await fetch(value, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const type = res.headers.get("content-type") || "";
    if (type && !type.startsWith("image/")) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (!buf.length || buf.length > 2_500_000) return null;
    return buf;
  } catch {
    return null;
  }
}

function drawBrandHeader(
  doc: PDFKit.PDFDocument,
  subtitle: string,
  headerHeight = 96,
  business?: { name?: string; logo?: Buffer | null }
) {
  doc.rect(0, 0, doc.page.width, headerHeight).fill(COLORS.navy);
  doc.rect(0, headerHeight, doc.page.width, 4).fill(COLORS.teal);

  const logoPath = brandLogoPath();
  const textX = logoPath ? PAGE.left + 52 : PAGE.left;
  if (logoPath) {
    try {
      doc.image(logoPath, PAGE.left, 26, { width: 40, height: 40 });
    } catch {
      /* text-only fallback */
    }
  }
  doc
    .fillColor("#F4E9D8")
    .fontSize(22)
    .text("House In Hand", textX, 28, { lineBreak: false });
  doc
    .fontSize(10)
    .fillColor("#CFE7E7")
    .text(subtitle, textX, 56, { lineBreak: false });

  if (business?.name || business?.logo) {
    const right = doc.page.width - PAGE.right;
    if (business.logo) {
      try {
        doc.image(business.logo, right - 40, 26, { width: 40, height: 40 });
      } catch {
        /* skip unreadable business logo */
      }
    }
    if (business.name) {
      doc
        .fillColor("#F4E9D8")
        .fontSize(11)
        .text(business.name, PAGE.left + 240, business.logo ? 72 : 32, {
          width: PAGE.width - 240 - (business.logo ? 52 : 0),
          align: "right",
          lineBreak: false,
        });
    }
  }
}

function formatMoney(amount: number, currency = "NGN") {
  try {
    return new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toLocaleString()}`;
  }
}

function formatDate(value: Date) {
  return value.toLocaleString("en-NG", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function formatListingType(type?: string) {
  if (!type) return null;
  return type.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function ensureSpace(doc: PDFKit.PDFDocument, y: number, needed: number) {
  if (y + needed <= doc.page.height - 64) return y;
  doc.addPage();
  return 48;
}

function drawSectionTitle(doc: PDFKit.PDFDocument, title: string, y: number) {
  doc
    .fillColor(COLORS.teal)
    .fontSize(8)
    .text(title.toUpperCase(), PAGE.left, y, { characterSpacing: 0.8 });
  return y + 16;
}

function drawRoundedBox(
  doc: PDFKit.PDFDocument,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  stroke: string
) {
  doc.roundedRect(x, y, w, h, 8).fillAndStroke(fill, stroke);
}

export async function generateReceiptPdf(
  input: ReceiptDocumentInput
): Promise<Buffer> {
  const businessLogo = await loadRemoteImage(input.business?.logoUrl);
  const hasBusiness = Boolean(input.business?.name || businessLogo);
  const headerHeight = hasBusiness ? 108 : 96;

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: 48 });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk) => chunks.push(chunk as Buffer));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    drawBrandHeader(doc, "Official payment receipt", headerHeight, {
      name: input.business?.name,
      logo: businessLogo,
    });

    doc
      .fillColor(COLORS.white)
      .fontSize(9)
      .text(input.receiptNumber, PAGE.left, hasBusiness ? 78 : 32, {
        width: PAGE.width,
        align: hasBusiness ? "left" : "right",
      });
    doc
      .fontSize(8)
      .fillColor("#CFE7E7")
      .text(`Issued ${formatDate(input.issuedAt)}`, PAGE.left, hasBusiness ? 92 : 46, {
        width: PAGE.width,
        align: hasBusiness ? "left" : "right",
      });

    let y = headerHeight + 22;
    doc.fillColor(COLORS.navy).fontSize(20).text(input.title, PAGE.left, y);
    y += 30;
    doc
      .fillColor(COLORS.muted)
      .fontSize(10)
      .text(input.purposeLabel, PAGE.left, y);
    y += 22;

    if (input.business) {
      const lines = [
        input.business.legalName && input.business.legalName !== input.business.name
          ? `Legal name: ${input.business.legalName}`
          : "",
        input.business.cacNumber ? `CAC: ${input.business.cacNumber}` : "",
        input.business.businessAddress ? input.business.businessAddress : "",
        input.business.phone ? `Phone: ${input.business.phone}` : "",
        input.business.authorizedRepName
          ? `Authorised representative: ${input.business.authorizedRepName}`
          : "",
      ].filter(Boolean);
      const boxHeight = 52 + lines.length * 14;
      y = ensureSpace(doc, y, boxHeight + 8);
      drawRoundedBox(doc, PAGE.left, y, PAGE.width, boxHeight, COLORS.cream, COLORS.sand);
      let innerY = y + 12;
      innerY = drawSectionTitle(doc, "Business", innerY);
      if (businessLogo) {
        try {
          doc.image(businessLogo, PAGE.left + 16, innerY, { width: 28, height: 28 });
        } catch {
          /* skip */
        }
      }
      doc
        .fillColor(COLORS.navy)
        .fontSize(13)
        .text(input.business.name, PAGE.left + (businessLogo ? 52 : 16), innerY, {
          width: PAGE.width - (businessLogo ? 68 : 32),
        });
      innerY += businessLogo ? 32 : 20;
      for (const line of lines) {
        doc
          .fillColor(COLORS.muted)
          .fontSize(9)
          .text(line, PAGE.left + 16, innerY, { width: PAGE.width - 32 });
        innerY += 14;
      }
      y += boxHeight + 16;
    }

    if (input.stay) {
      const stayLines = [
        input.stay.unitName ? `Room / unit: ${input.stay.unitName}` : "",
        input.stay.checkIn && input.stay.checkOut
          ? `Stay: ${input.stay.checkIn} to ${input.stay.checkOut}${
              input.stay.nights ? ` · ${input.stay.nights} night(s)` : ""
            }`
          : "",
        input.stay.checkInTime || input.stay.checkOutTime
          ? `Check-in ${input.stay.checkInTime || "—"} · Check-out ${input.stay.checkOutTime || "—"}`
          : "",
        input.stay.guestName ? `Guest: ${input.stay.guestName}` : "",
        input.stay.guestEmail ? `Guest email: ${input.stay.guestEmail}` : "",
        input.stay.guestPhone ? `Guest phone: ${input.stay.guestPhone}` : "",
        input.stay.channelLabel ? `Booking channel: ${input.stay.channelLabel}` : "",
        input.stay.channelReservationId
          ? `Channel reservation: ${input.stay.channelReservationId}`
          : "",
        input.stay.vatRate
          ? `VAT ${input.stay.vatRate}% included in stay charges`
          : "",
      ].filter(Boolean);
      const boxHeight = 48 + stayLines.length * 14;
      y = ensureSpace(doc, y, boxHeight + 8);
      drawRoundedBox(doc, PAGE.left, y, PAGE.width, boxHeight, COLORS.white, COLORS.sand);
      let innerY = y + 12;
      innerY = drawSectionTitle(doc, "Stay", innerY);
      doc
        .fillColor(COLORS.navy)
        .fontSize(13)
        .text(input.stay.propertyName, PAGE.left + 16, innerY, { width: PAGE.width - 32 });
      innerY += 20;
      for (const line of stayLines) {
        doc
          .fillColor(COLORS.muted)
          .fontSize(9)
          .text(line, PAGE.left + 16, innerY, { width: PAGE.width - 32 });
        innerY += 14;
      }
      y += boxHeight + 16;
    }

    // Property block
    if (input.propertyTitle) {
      y = ensureSpace(doc, y, 120);
      const details = input.propertyDetails;
      const specParts: string[] = [];
      const typeLabel = formatListingType(details?.listingType);
      if (typeLabel) specParts.push(typeLabel);
      if (details?.bedrooms != null) specParts.push(`${details.bedrooms} bed`);
      if (details?.bathrooms != null) specParts.push(`${details.bathrooms} bath`);
      if (details?.sizeSqm != null) specParts.push(`${details.sizeSqm} sqm`);

      let boxHeight = 78;
      const amenities = details?.amenities?.filter(Boolean) || [];
      if (specParts.length) boxHeight += 16;
      if (amenities.length) boxHeight += 18 + Math.ceil(amenities.length / 3) * 14;
      if (details?.rentAmount) boxHeight += 16;

      y = ensureSpace(doc, y, boxHeight + 8);
      drawRoundedBox(doc, PAGE.left, y, PAGE.width, boxHeight, COLORS.cream, COLORS.sand);

      let innerY = y + 14;
      innerY = drawSectionTitle(doc, "Property", innerY);
      doc.fillColor(COLORS.navy).fontSize(14).text(input.propertyTitle, PAGE.left + 16, innerY, {
        width: PAGE.width - 32,
      });
      innerY += 20;

      if (input.propertyAddress) {
        doc
          .fillColor(COLORS.muted)
          .fontSize(10)
          .text(input.propertyAddress, PAGE.left + 16, innerY, {
            width: PAGE.width - 32,
          });
        innerY += 16;
      }

      if (specParts.length) {
        doc
          .fillColor(COLORS.teal)
          .fontSize(9)
          .text(specParts.join("  ·  "), PAGE.left + 16, innerY, {
            width: PAGE.width - 32,
          });
        innerY += 16;
      }

      if (details?.rentAmount) {
        doc
          .fillColor(COLORS.muted)
          .fontSize(9)
          .text(
            `Listed rent: ${formatMoney(details.rentAmount, input.currency)}${
              details.rentPeriod ? ` / ${details.rentPeriod}` : ""
            }`,
            PAGE.left + 16,
            innerY
          );
        innerY += 16;
      }

      if (amenities.length) {
        innerY = drawSectionTitle(doc, "What's in the house", innerY - 4);
        const cols = 3;
        const colWidth = (PAGE.width - 32) / cols;
        amenities.forEach((item, index) => {
          const col = index % cols;
          const row = Math.floor(index / cols);
          doc
            .fillColor(COLORS.navy)
            .fontSize(9)
            .text(`• ${item}`, PAGE.left + 16 + col * colWidth, innerY + row * 14, {
              width: colWidth - 8,
            });
        });
        innerY += Math.ceil(amenities.length / cols) * 14;
      }

      y += boxHeight + 16;
    }

    // Parties row
    y = ensureSpace(doc, y, 72);
    const halfW = (PAGE.width - 12) / 2;
    drawRoundedBox(doc, PAGE.left, y, halfW, 58, COLORS.white, COLORS.sand);
    drawRoundedBox(doc, PAGE.left + halfW + 12, y, halfW, 58, COLORS.white, COLORS.sand);

    doc.fillColor(COLORS.muted).fontSize(8).text("PAYER", PAGE.left + 14, y + 12);
    doc
      .fillColor(COLORS.navy)
      .fontSize(11)
      .text(input.payerName, PAGE.left + 14, y + 26, { width: halfW - 28 });

    doc
      .fillColor(COLORS.muted)
      .fontSize(8)
      .text("PAYEE", PAGE.left + halfW + 26, y + 12);
    doc
      .fillColor(COLORS.navy)
      .fontSize(11)
      .text(input.payeeName, PAGE.left + halfW + 26, y + 26, {
        width: halfW - 28,
      });

    y += 72;

    // Legal handler
    if (input.legalHandler) {
      y = ensureSpace(doc, y, 52);
      drawRoundedBox(doc, PAGE.left, y, PAGE.width, 44, COLORS.tealLight, COLORS.teal);
      doc
        .fillColor(COLORS.teal)
        .fontSize(8)
        .text("LEGAL HANDLER", PAGE.left + 14, y + 10);
      doc
        .fillColor(COLORS.navy)
        .fontSize(11)
        .text(input.legalHandler, PAGE.left + 14, y + 24, { width: PAGE.width - 28 });
      y += 56;
    }

    // Breakdown table
    y = ensureSpace(doc, y, 80);
    y = drawSectionTitle(doc, "Cost breakdown", y);
    drawRoundedBox(doc, PAGE.left, y, PAGE.width, 28, COLORS.navy, COLORS.navy);
    doc.fillColor(COLORS.white).fontSize(9).text("Item", PAGE.left + 14, y + 9);
    doc.text("Amount", PAGE.left, y + 9, {
      width: PAGE.width - 14,
      align: "right",
    });
    y += 28;

    for (const line of input.lines) {
      y = ensureSpace(doc, y, 22);
      const isTotal = line.kind === "total";
      const rowH = isTotal ? 26 : 22;
      if (isTotal) {
        drawRoundedBox(doc, PAGE.left, y, PAGE.width, rowH, COLORS.cream, COLORS.sand);
      } else {
        doc
          .rect(PAGE.left, y, PAGE.width, rowH)
          .fill(COLORS.white)
          .strokeColor(COLORS.sand)
          .stroke();
      }
      doc
        .fillColor(isTotal ? COLORS.navy : COLORS.muted)
        .fontSize(isTotal ? 10 : 9)
        .text(line.label, PAGE.left + 14, y + (isTotal ? 8 : 6), { width: 320 });
      doc
        .fillColor(isTotal ? COLORS.teal : COLORS.navy)
        .fontSize(isTotal ? 11 : 9)
        .text(formatMoney(line.amount, input.currency), PAGE.left, y + (isTotal ? 7 : 6), {
          width: PAGE.width - 14,
          align: "right",
        });
      y += rowH;
    }

    y += 14;
    if (input.rentPeriodLabel) {
      y = ensureSpace(doc, y, 16);
      doc.fillColor(COLORS.muted).fontSize(9).text(`Rent period: ${input.rentPeriodLabel}`, PAGE.left, y);
      y += 14;
    }
    if (input.reference) {
      y = ensureSpace(doc, y, 16);
      doc.fillColor(COLORS.muted).fontSize(8).text(`Reference: ${input.reference}`, PAGE.left, y, {
        width: PAGE.width,
      });
      y += 14;
    }

    // Signatures
    if (input.signatures?.length) {
      y = ensureSpace(doc, y, 100);
      y += 8;
      y = drawSectionTitle(doc, "Agreement signatures", y);
      const sigW = (PAGE.width - 12) / 2;
      input.signatures.slice(0, 2).forEach((sig, index) => {
        const x = PAGE.left + index * (sigW + 12);
        drawRoundedBox(doc, x, y, sigW, 64, COLORS.white, COLORS.sand);
        doc.fillColor(COLORS.muted).fontSize(8).text(sig.role.toUpperCase(), x + 12, y + 10);
        doc.fillColor(COLORS.navy).fontSize(11).text(sig.name || "—", x + 12, y + 26);
        if (sig.signedAt) {
          doc
            .fillColor(COLORS.muted)
            .fontSize(8)
            .text(formatDate(new Date(sig.signedAt)), x + 12, y + 44);
        }
      });
      y += 80;
    }

    doc
      .fillColor(COLORS.muted)
      .fontSize(8)
      .text(
        input.footerNote ||
          "This receipt was generated by House In Hand. Keep it for your records.",
        PAGE.left,
        doc.page.height - 56,
        { width: PAGE.width, align: "center" }
      );

    doc.end();
  });
}

export async function generateAgreementPdf(input: {
  title: string;
  documentNumber: string;
  termsText: string;
  rentAmount: number;
  currency: string;
  paymentPeriod: string;
  startDate: Date;
  endDate?: Date | null;
  legalProvider: "hih" | "own_legal";
  legalCompanyName?: string | null;
  tenantSignatureName?: string;
  landlordSignatureName?: string;
  tenantSignedAt?: Date | null;
  landlordSignedAt?: Date | null;
}): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: 48 });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk) => chunks.push(chunk as Buffer));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    drawBrandHeader(doc, "Tenancy agreement", 80);

    doc.fillColor("#0B1F3A").fontSize(16).text(input.title, 48, 100);
    doc
      .fontSize(10)
      .fillColor("#5A6A7D")
      .text(`Document ${input.documentNumber}`, 48, 114);

    doc
      .fontSize(10)
      .fillColor("#0B1F3A")
      .text(
        `Rent: ${formatMoney(input.rentAmount, input.currency)} / ${input.paymentPeriod}`,
        48,
        136
      )
      .text(
        `Term: ${input.startDate.toLocaleDateString()} – ${
          input.endDate ? new Date(input.endDate).toLocaleDateString() : "—"
        }`,
        48,
        152
      )
      .text(
        input.legalProvider === "hih"
          ? "Legal handling: House In Hand"
          : `Legal handling: ${input.legalCompanyName || "Landlord-appointed firm"}`,
        48,
        168
      );

    doc.fontSize(11).fillColor("#0B1F3A").text(input.termsText, 48, 198, {
      width: doc.page.width - 96,
      lineGap: 4,
    });

    const sigY = doc.page.height - 180;
    doc.fillColor("#0B1F3A").fontSize(12).text("Signatures", 48, sigY);

    const boxes = [
      {
        role: "Tenant",
        name: input.tenantSignatureName,
        signedAt: input.tenantSignedAt,
        x: 48,
      },
      {
        role: "Landlord",
        name: input.landlordSignatureName,
        signedAt: input.landlordSignedAt,
        x: 320,
      },
    ];

    for (const box of boxes) {
      doc.roundedRect(box.x, sigY + 22, 220, 70, 6).strokeColor("#D4C4AE").stroke();
      doc.fillColor("#5A6A7D").fontSize(8).text(box.role.toUpperCase(), box.x + 10, sigY + 32);
      doc.fillColor("#0B1F3A").fontSize(11).text(box.name || "—", box.x + 10, sigY + 46);
      if (box.signedAt) {
        doc
          .fillColor("#5A6A7D")
          .fontSize(8)
          .text(new Date(box.signedAt).toLocaleString(), box.x + 10, sigY + 64);
      }
    }

    doc.end();
  });
}

export async function generateExitNoticePdf(input: {
  title: string;
  documentNumber: string;
  termsText: string;
  proposedVacateDate: Date;
  noticeType: string;
  legalProvider: "hih" | "own_legal";
  legalCompanyName?: string | null;
  reviewedAt?: Date | null;
  servedAt?: Date | null;
}): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: 48 });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk) => chunks.push(chunk as Buffer));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    drawBrandHeader(doc, "Exit / vacate notice", 80);

    doc.fillColor("#0B1F3A").fontSize(16).text(input.title, 48, 100);
    doc
      .fontSize(10)
      .fillColor("#5A6A7D")
      .text(`Document ${input.documentNumber}`, 48, 114);

    doc
      .fontSize(10)
      .fillColor("#0B1F3A")
      .text(`Notice type: ${input.noticeType.replace(/_/g, " ")}`, 48, 136)
      .text(
        `Proposed vacate: ${input.proposedVacateDate.toLocaleDateString()}`,
        48,
        152
      )
      .text(
        input.legalProvider === "hih"
          ? "Legal handling: House In Hands"
          : `Legal handling: ${input.legalCompanyName || "Appointed legal firm"}`,
        48,
        168
      );

    if (input.reviewedAt) {
      doc
        .fillColor("#5A6A7D")
        .text(`Reviewed: ${new Date(input.reviewedAt).toLocaleString()}`, 48, 184);
    }
    if (input.servedAt) {
      doc
        .fillColor("#5A6A7D")
        .text(`Served: ${new Date(input.servedAt).toLocaleString()}`, 48, 200);
    }

    doc.fontSize(11).fillColor("#0B1F3A").text(input.termsText, 48, 220, {
      width: doc.page.width - 96,
      lineGap: 4,
    });

    doc.end();
  });
}
