import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import PDFDocument from "pdfkit";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const logoPath = path.join(root, "public", "logo.png");
const onboardingPath = path.join(root, "docs", "HIH_Hotels_Shortlets_Owner_Onboarding.pdf");
const formsPath = path.join(root, "docs", "HIH_Hotels_Shortlets_Onboarding_Forms.pdf");

const NAVY = "#0B1F3A";
const TEAL = "#00A6A6";
const SAND = "#F4E9D8";
const SLATE = "#475569";
const GOLD = "#C9A35B";
const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN = 48;
const CONTENT_W = PAGE_W - MARGIN * 2;

function createDoc(title, subject) {
  return new PDFDocument({
    size: "A4",
    margins: { top: 50, bottom: 72, left: MARGIN, right: MARGIN },
    bufferPages: true,
    info: { Title: title, Author: "House In Hands", Subject: subject },
  });
}

function helpers(doc) {
  const ensure = (needed = 72) => {
    if (doc.y + needed > PAGE_H - 72) doc.addPage();
  };
  const h1 = (text) => {
    ensure(48);
    doc.moveDown(0.3);
    doc.fillColor(NAVY).font("Helvetica-Bold").fontSize(15).text(text, MARGIN, doc.y, { width: CONTENT_W });
    doc.moveTo(MARGIN, doc.y + 4).lineTo(MARGIN + 68, doc.y + 4).strokeColor(TEAL).lineWidth(2).stroke();
    doc.moveDown(0.65);
  };
  const h2 = (text) => {
    ensure(80);
    doc.moveDown(0.2);
    doc.fillColor(TEAL).font("Helvetica-Bold").fontSize(12).text(text, MARGIN, doc.y, { width: CONTENT_W });
    doc.moveDown(0.3);
  };
  const h3 = (text) => {
    ensure(56);
    doc.fillColor(NAVY).font("Helvetica-Bold").fontSize(10.5).text(text, MARGIN, doc.y, { width: CONTENT_W });
    doc.moveDown(0.22);
  };
  const p = (text) => {
    ensure(28);
    doc.fillColor(NAVY).font("Helvetica").fontSize(10).text(text, MARGIN, doc.y, { width: CONTENT_W, lineGap: 2 });
    doc.moveDown(0.35);
  };
  const bullets = (items) => {
    for (const item of items) {
      ensure(22);
      const y = doc.y;
      doc.circle(MARGIN + 4, y + 5, 2).fill(TEAL);
      doc.fillColor(NAVY).font("Helvetica").fontSize(10).text(item, MARGIN + 14, y, { width: CONTENT_W - 14, lineGap: 2 });
      doc.moveDown(0.18);
    }
    doc.moveDown(0.2);
  };
  const numbered = (items) => {
    items.forEach((item, i) => {
      ensure(26);
      const y = doc.y;
      doc.fillColor(TEAL).font("Helvetica-Bold").fontSize(10).text(`${i + 1}.`, MARGIN, y, { width: 18 });
      doc.fillColor(NAVY).font("Helvetica").fontSize(10).text(item, MARGIN + 20, y, { width: CONTENT_W - 20, lineGap: 2 });
      doc.moveDown(0.18);
    });
    doc.moveDown(0.2);
  };
  const table = (headers, rows, colWidths) => {
    const widths = colWidths || headers.map(() => CONTENT_W / headers.length);
    const rowHeight = (cells, header = false) => {
      doc.font(header ? "Helvetica-Bold" : "Helvetica").fontSize(8.5);
      return Math.max(18, ...cells.map((cell, i) => doc.heightOfString(String(cell), { width: widths[i] - 8 }))) + 8;
    };
    const drawRow = (cells, header = false) => {
      const rowH = rowHeight(cells, header);
      let x = MARGIN;
      const y = doc.y;
      cells.forEach((cell, i) => {
        doc.rect(x, y, widths[i], rowH).fillAndStroke(header ? NAVY : i % 2 === 0 ? "#F7F1E6" : "#E7F4F4", header ? NAVY : "#D7E3EA");
        x += widths[i];
      });
      x = MARGIN;
      cells.forEach((cell, i) => {
        doc.fillColor(header ? "#FFFFFF" : NAVY).font(header ? "Helvetica-Bold" : "Helvetica").fontSize(8.5)
          .text(String(cell), x + 4, y + 4, { width: widths[i] - 8 });
        x += widths[i];
      });
      doc.y = y + rowH;
    };
    const firstH = rows[0] ? rowHeight(rows[0]) : 0;
    if (doc.y + rowHeight(headers, true) + firstH > PAGE_H - 72) doc.addPage();
    drawRow(headers, true);
    rows.forEach((row) => {
      if (doc.y + rowHeight(row) > PAGE_H - 72) {
        doc.addPage();
        drawRow(headers, true);
      }
      drawRow(row);
    });
    doc.moveDown(0.5);
  };
  const field = (label, width = CONTENT_W) => {
    ensure(32);
    doc.fillColor(SLATE).font("Helvetica").fontSize(8.5).text(label, MARGIN, doc.y, { width });
    const y = doc.y + 12;
    doc.moveTo(MARGIN, y).lineTo(MARGIN + width, y).strokeColor("#C5D0D8").lineWidth(0.8).stroke();
    doc.y = y + 8;
  };
  const twoFields = (left, right) => {
    ensure(32);
    const col = (CONTENT_W - 16) / 2;
    const y0 = doc.y;
    doc.fillColor(SLATE).font("Helvetica").fontSize(8.5).text(left, MARGIN, y0, { width: col });
    doc.fillColor(SLATE).font("Helvetica").fontSize(8.5).text(right, MARGIN + col + 16, y0, { width: col });
    const y = y0 + 20;
    doc.moveTo(MARGIN, y).lineTo(MARGIN + col, y).strokeColor("#C5D0D8").lineWidth(0.8).stroke();
    doc.moveTo(MARGIN + col + 16, y).lineTo(MARGIN + CONTENT_W, y).strokeColor("#C5D0D8").lineWidth(0.8).stroke();
    doc.y = y + 8;
  };
  const box = (label, lines = 3) => {
    ensure(28 + lines * 14);
    doc.fillColor(SLATE).font("Helvetica").fontSize(8.5).text(label, MARGIN, doc.y, { width: CONTENT_W });
    const y = doc.y + 4;
    const h = lines * 14;
    doc.rect(MARGIN, y, CONTENT_W, h).strokeColor("#C5D0D8").lineWidth(0.8).stroke();
    doc.y = y + h + 8;
  };
  const checks = (items) => {
    items.forEach((item) => {
      ensure(18);
      const y = doc.y;
      doc.rect(MARGIN, y + 1, 9, 9).strokeColor(NAVY).lineWidth(0.8).stroke();
      doc.fillColor(NAVY).font("Helvetica").fontSize(9.5).text(item, MARGIN + 16, y, { width: CONTENT_W - 16 });
      doc.moveDown(0.15);
    });
    doc.moveDown(0.2);
  };
  const signatures = (left = "Owner signature and date", right = "House In Hands signature and date") => {
    ensure(70);
    const col = (CONTENT_W - 20) / 2;
    const y = doc.y + 28;
    doc.moveTo(MARGIN, y).lineTo(MARGIN + col, y).strokeColor(NAVY).lineWidth(0.8).stroke();
    doc.moveTo(MARGIN + col + 20, y).lineTo(MARGIN + CONTENT_W, y).strokeColor(NAVY).lineWidth(0.8).stroke();
    doc.fillColor(SLATE).font("Helvetica").fontSize(8).text(left, MARGIN, y + 6, { width: col });
    doc.fillColor(SLATE).font("Helvetica").fontSize(8).text(right, MARGIN + col + 20, y + 6, { width: col });
    doc.y = y + 28;
  };
  const cover = (kicker, title, subtitle, meta) => {
    doc.rect(0, 0, PAGE_W, PAGE_H).fill(NAVY);
    doc.rect(0, 0, 10, PAGE_H).fill(TEAL);
    if (fs.existsSync(logoPath)) doc.image(logoPath, MARGIN, 56, { width: 52, height: 52 });
    doc.fillColor(SAND).font("Helvetica-Bold").fontSize(13).text("HOUSE IN HANDS", MARGIN + 64, 68);
    doc.fillColor(TEAL).font("Helvetica").fontSize(10).text("Property. In Your Hands.", MARGIN + 64, 88);
    doc.fillColor(GOLD).font("Helvetica").fontSize(10).text(kicker, MARGIN, 190);
    doc.fillColor(SAND).font("Helvetica-Bold").fontSize(26).text(title, MARGIN, 214, { width: CONTENT_W });
    doc.fillColor(TEAL).font("Helvetica").fontSize(13).text(subtitle, MARGIN, 290, { width: 460 });
    meta.forEach((line, i) => {
      doc.fillColor(i === 0 ? GOLD : SAND).font("Helvetica").fontSize(10).text(line, MARGIN, 620 + i * 18);
    });
  };
  const stamp = (label, skipCover = true) => {
    const range = doc.bufferedPageRange();
    for (let i = 0; i < range.count; i++) {
      doc.switchToPage(range.start + i);
      if (skipCover && i === 0) continue;
      const savedBottom = doc.page.margins.bottom;
      const savedTop = doc.page.margins.top;
      doc.page.margins.bottom = 0;
      doc.page.margins.top = 0;
      doc.rect(0, 0, PAGE_W, 28).fill(NAVY);
      doc.fillColor(SAND).font("Helvetica").fontSize(8).text("House In Hands  |  Hotels & Shortlets", MARGIN, 10, { lineBreak: false });
      doc.fillColor(TEAL).fontSize(8).text(label, PAGE_W - MARGIN - 150, 10, { width: 150, align: "right", lineBreak: false });
      doc.rect(0, PAGE_H - 32, PAGE_W, 32).fill(NAVY);
      doc.fillColor(SAND).font("Helvetica").fontSize(8).text("https://www.houseinhands.com", MARGIN, PAGE_H - 20, { lineBreak: false });
      doc.fillColor(SAND).text(`Page ${i + 1} of ${range.count}`, PAGE_W - MARGIN - 80, PAGE_H - 20, {
        width: 80,
        align: "right",
        lineBreak: false,
      });
      doc.page.margins.bottom = savedBottom;
      doc.page.margins.top = savedTop;
    }
  };
  return { ensure, h1, h2, h3, p, bullets, numbered, table, field, twoFields, box, checks, signatures, cover, stamp };
}

async function writePdf(doc, outPath) {
  const stream = fs.createWriteStream(outPath);
  doc.pipe(stream);
  doc.end();
  await new Promise((resolve, reject) => {
    stream.on("finish", resolve);
    stream.on("error", reject);
  });
}

async function buildOnboarding() {
  const doc = createDoc(
    "House In Hands — Hotels & Shortlets Owner Onboarding",
    "Owner onboarding guide for hotel and shortlet meetings"
  );
  const h = helpers(doc);
  h.cover(
    "OWNER ONBOARDING",
    "Hotels & Shortlets",
    "What the solution is, what you gain, and what House In Hands gives your business.",
    [
      "Document ID  HIH-ONB-STAYS-001",
      "Version 1.0   |   29 December 2026",
      "https://www.houseinhands.com",
      "+234 701 507 9484",
    ]
  );

  doc.addPage();
  h.h1("1. Why this meeting");
  h.p("This guide is for hotel owners and shortlet owners who want to list and operate short stays on House In Hands. It explains the solution, the gains for your business, and what House In Hands provides after onboarding.");
  h.p("House In Hands creates the main stay account. A hotel or shortlet does not go live until House In Hands publishes it.");

  h.h1("2. The solution");
  h.p("House In Hands already helps people find, agree, and pay for long-term homes. Hotels and shortlets add a short-stay marketplace and a simple operating system for owners.");
  h.bullets([
    "Guests browse published stays, see photos, rules, location, distance, and directions, then book open dates and pay online.",
    "A hotel is booked by room. A shortlet is booked as the whole home.",
    "You receive a main account with calendar, bookings, guest chat, team access, receipts, books, wallet, and withdrawals.",
    "You can keep other channels in use. The channel manager helps prevent double-booking.",
  ]);

  h.h1("3. What you gain");
  h.table(
    ["Gain", "What it means for your business"],
    [
      ["New paid demand", "Guests find you on houseinhands.com and pay online"],
      ["Clear location", "Guests see the map, distance, and directions from where they are"],
      ["Controlled calendar", "Booked, blocked, walk-in, and imported dates close automatically"],
      ["Room or home inventory", "Hotels sell rooms. Shortlets sell the whole home"],
      ["Staff access", "Invite team members and limit what each person can do"],
      ["More than one property", "Add subsidiaries under one main account"],
      ["Guest communication", "Chat with guests. Optional AI can answer from your published facts"],
      ["Safer handover", "Host and guest sign inventory at check-in and check-out"],
      ["Caution handling", "Full refund, agreed split, or House In Hands decision after proof"],
      ["Business records", "Receipts, sales, customers, books, and a monthly VAT return"],
      ["Reputation", "Guests can publish a review after checkout"],
    ],
    [130, CONTENT_W - 130]
  );

  h.h1("4. What House In Hands gives you");
  h.table(
    ["We give you", "How you use it"],
    [
      ["Main stay account", "Created after you have a landlord or estate-manager profile"],
      ["Marketplace listing", "Published on /stays when the listing is ready"],
      ["Online collection", "Guests pay stay total and caution through Paystack"],
      ["Owner wallet", "Net proceeds credit your wallet after each successful booking"],
      ["Branded receipts", "House In Hands logo, your logo, CAC, dates, VAT, caution, and channel"],
      ["Channel manager", "iCal export and import, plus walk-in and OTA date locks"],
      ["Books and VAT tools", "Sales, ledger, trial balance, profit and loss, balance sheet, VAT return"],
      ["Caution support", "House In Hands can decide a dispute after proof of damage"],
      ["Payout control", "Bank and confidential business changes wait for review"],
      ["Optional AI support", "Monthly add-on, currently NGN 15,000 unless another fee is set"],
    ],
    [140, CONTENT_W - 140]
  );

  h.h1("5. How money works");
  h.p("All stay money is in NGN. The check-out day is not charged. Stay total = nights x nightly rate. Gross = stay total + caution. Commission is agreed per property as a percentage of gross, or a capped/fixed amount that never exceeds gross. Net to you = gross - commission.");
  h.p("Stay prices are VAT-inclusive. VAT is extracted from the stay total, not from caution. The default rate is 7.5% unless House In Hands sets another rate.");
  h.p("Example for illustration only, using 10% commission: 3 nights at NGN 45,000 = NGN 135,000. Caution NGN 20,000. Gross = NGN 155,000. Commission = NGN 15,500. Net to owner = NGN 139,500. The commission for your property is written on the commercial terms form.");
  h.bullets([
    "After payment, net credits your wallet and commission credits House In Hands.",
    "Withdrawal uses the approved business bank account.",
    "Bank and confidential business updates stay pending until House In Hands approves them.",
  ]);

  h.h1("6. Onboarding path");
  h.numbered([
    "We meet and complete the onboarding forms.",
    "You register on House In Hands and complete a landlord or estate-manager profile.",
    "House In Hands creates the main hotel or shortlet account and records the agreed commission.",
    "You complete listing details, location pin, photos, logo, rules, and rooms or shortlet facts.",
    "You submit business bank and confidential business information for review.",
    "You may invite team members and add subsidiaries.",
    "You connect channel calendars if the property is also listed elsewhere.",
    "House In Hands publishes the stay. It then appears on /stays.",
    "You run bookings, inventory, caution, chat, books, and withdrawals from Portal, then Stays.",
  ]);

  h.h1("7. What we need from you");
  h.bullets([
    "Owner identity, phone, email, and House In Hands login email.",
    "Business name, legal name, CAC if registered, address, and authorised representative.",
    "Property kind, address, landmark, state, LGA, photos, rules, and nightly rate.",
    "Hotel rooms, or shortlet rooms, beds, baths, and caution.",
    "Business bank name, account name, and account number.",
    "Current channels such as Airbnb, Booking.com, walk-in, or none.",
    "Team members who should receive access.",
    "Signed commercial terms and go-live checklist.",
  ]);

  h.h1("8. After you go live");
  h.bullets([
    "Guests book and pay on House In Hands.",
    "You confirm inventory at check-in and check-out.",
    "You settle caution or open a review.",
    "You download receipts and keep books.",
    "You withdraw available balance to the approved bank.",
    "Guests may publish a review after checkout.",
  ]);

  h.h1("9. Next step");
  h.p("Complete the onboarding forms with the House In Hands representative. After your profile is ready, House In Hands creates the main stay account. Your listing goes live after the details, photos, location, and rooms are complete and House In Hands publishes it.");
  h.p("House In Hands  |  https://www.houseinhands.com  |  +234 701 507 9484  |  Owner onboarding  |  Version 1.0");
  h.stamp("Owner Onboarding");
  await writePdf(doc, onboardingPath);
}

async function buildForms() {
  const doc = createDoc(
    "House In Hands — Hotels & Shortlets Onboarding Forms",
    "Printable forms for hotel and shortlet owner onboarding meetings"
  );
  const h = helpers(doc);
  h.cover(
    "MEETING FORMS",
    "Onboarding Forms",
    "Collect owner, property, bank, team, channel, and commercial details before the stay account is created.",
    [
      "Document ID  HIH-ONB-STAYS-002",
      "Version 1.0   |   29 December 2026",
      "Use with the owner onboarding guide",
      "https://www.houseinhands.com",
    ]
  );

  doc.addPage();
  h.h1("How to use these forms");
  h.p("Complete one pack per main hotel or shortlet business. Use extra copies of the property and room forms for subsidiaries. House In Hands keeps the signed pack with the onboarding record.");
  h.numbered([
    "Meeting record",
    "Owner and business details",
    "Property details",
    "Hotel rooms or shortlet inventory",
    "Bank and payout details",
    "Team and subsidiaries",
    "Current channels and operations",
    "Document checklist",
    "Commercial terms acknowledgement",
    "Go-live sign-off",
  ]);

  doc.addPage();
  h.h1("Form 1 — Meeting record");
  h.twoFields("Meeting date", "House In Hands representative");
  h.twoFields("Owner / business name", "Meeting location");
  h.checks(["Hotel", "Shortlet", "Hotel and shortlet group", "Follow-up meeting"]);
  h.box("Owner goals and current booking channels", 3);
  h.box("Questions raised in the meeting", 3);
  h.box("Agreed next steps", 3);
  h.signatures();

  doc.addPage();
  h.h1("Form 2 — Owner and business details");
  h.twoFields("Owner full name", "Owner phone");
  h.twoFields("Owner email", "House In Hands login email");
  h.checks(["Landlord profile", "Estate-manager profile", "Profile still to be completed"]);
  h.twoFields("Trading / stay brand name", "Legal business name");
  h.twoFields("CAC number", "Tax identification number");
  h.field("Business address");
  h.twoFields("Authorised representative", "Representative phone");
  h.twoFields("Business phone", "Business email");
  h.box("Other properties already operated by this owner", 3);
  h.signatures();

  doc.addPage();
  h.h1("Form 3 — Property details");
  h.checks(["Main property", "Subsidiary property", "Hotel", "Shortlet"]);
  h.twoFields("Stay name", "Nightly amount (NGN)");
  h.twoFields("Caution fee (NGN)", "Total hotel rooms, if hotel");
  h.field("Street address");
  h.twoFields("Area / location", "Landmark");
  h.twoFields("Country", "State");
  h.twoFields("LGA", "Latitude / longitude, if known");
  h.twoFields("Check-in time", "Check-out time");
  h.field("Grace minutes after checkout");
  h.box("Description", 3);
  h.box("Rules and regulations", 3);
  h.box("Amenities / properties", 2);
  h.checks(["Photos received", "Business logo received", "Location pin confirmed"]);
  h.signatures();

  doc.addPage();
  h.h1("Form 4 — Hotel rooms or shortlet inventory");
  h.h2("If this is a shortlet");
  h.twoFields("Number of rooms", "Beds");
  h.twoFields("Bathrooms", "TVs");
  h.twoFields("Light availability", "Security");
  h.field("Parking");
  h.h2("If this is a hotel");
  h.p("List each room type. Use extra copies if needed.");
  h.table(
    ["Room name", "Type", "Nightly amount", "Status"],
    [
      ["", "", "", ""],
      ["", "", "", ""],
      ["", "", "", ""],
      ["", "", "", ""],
      ["", "", "", ""],
      ["", "", "", ""],
    ],
    [150, 120, 120, CONTENT_W - 390]
  );
  h.box("In-room properties and services", 3);
  h.signatures();

  doc.addPage();
  h.h1("Form 5 — Bank and payout details");
  h.p("Withdrawal uses the approved business bank. House In Hands reviews these details before they take effect.");
  h.twoFields("Bank name", "Account name");
  h.field("Account number");
  h.checks(["Account is in the business name", "Account is in the owner name", "Owner requests review"]);
  h.box("Notes for House In Hands review", 3);
  h.signatures();

  doc.addPage();
  h.h1("Form 6 — Team and subsidiaries");
  h.p("The owner always has full access. Team members receive only the permissions granted.");
  h.table(
    ["Name", "Email", "Role / permissions", "Properties"],
    [
      ["", "", "", ""],
      ["", "", "", ""],
      ["", "", "", ""],
      ["", "", "", ""],
    ],
    [120, 140, 140, CONTENT_W - 400]
  );
  h.box("Subsidiaries to create under this main account", 4);
  h.checks([
    "manage property",
    "manage rooms",
    "manage calendar",
    "manage bookings",
    "manage chat",
    "manage team",
    "manage accounting",
    "manage wallet",
    "manage AI",
  ]);
  h.signatures();

  doc.addPage();
  h.h1("Form 7 — Current channels and operations");
  h.checks(["House In Hands only", "Airbnb", "Booking.com", "Expedia", "Google Hotels", "Walk-in", "Other"]);
  h.field("Other channel name");
  h.checks(["Owner will export House In Hands iCal", "Owner will import channel iCal", "Owner will record walk-in bookings"]);
  h.twoFields("Current occupancy pattern", "Average nightly rate (NGN)");
  h.box("How bookings are taken today", 3);
  h.box("Known blackout dates or owner-use dates", 3);
  h.signatures();

  doc.addPage();
  h.h1("Form 8 — Document checklist");
  h.checks([
    "Owner identification",
    "House In Hands account created",
    "Landlord or estate-manager profile completed",
    "CAC certificate, if registered",
    "Business logo",
    "Property photos",
    "Proof of authority to operate the property",
    "Bank details submitted",
    "Commercial terms signed",
    "Channel calendar links, if any",
  ]);
  h.box("Missing items and due date", 4);
  h.signatures();

  doc.addPage();
  h.h1("Form 9 — Commercial terms acknowledgement");
  h.twoFields("Property name", "Kind: hotel or shortlet");
  h.checks(["Percentage commission", "Capped / fixed commission"]);
  h.twoFields("Fee percent", "Fee cap / fixed amount (NGN)");
  h.twoFields("VAT rate acknowledged", "AI add-on: yes / no");
  h.p("The owner confirms that House In Hands commission is charged on the booking gross, net proceeds credit the owner wallet, stay prices are VAT-inclusive, and bank or confidential business changes wait for House In Hands review.");
  h.p("The owner confirms that the stay is published only after House In Hands approval, and that overlapping dates for the same room or shortlet cannot be sold twice.");
  h.box("Special commercial notes", 3);
  h.signatures("Owner acknowledgement and date", "House In Hands acknowledgement and date");

  doc.addPage();
  h.h1("Form 10 — Go-live sign-off");
  h.checks([
    "Main stay account created",
    "Listing details saved",
    "Location pin saved",
    "Photos and logo uploaded",
    "Hotel rooms or shortlet facts completed",
    "Nightly rate and caution confirmed",
    "Bank and business information submitted",
    "Channel calendars connected, if needed",
    "Owner trained on Portal, then Stays",
    "House In Hands ready to publish",
  ]);
  h.box("Go-live notes", 3);
  h.twoFields("Proposed publish date", "Published stay URL, after go-live");
  h.signatures("Owner go-live confirmation", "House In Hands publish confirmation");
  h.p("House In Hands  |  https://www.houseinhands.com  |  +234 701 507 9484  |  Onboarding forms  |  Version 1.0");

  h.stamp("Onboarding Forms");
  await writePdf(doc, formsPath);
}

await buildOnboarding();
await buildForms();
console.log(onboardingPath);
console.log(formsPath);
