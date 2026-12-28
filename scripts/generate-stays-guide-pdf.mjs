import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import PDFDocument from "pdfkit";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const outPath = path.join(root, "docs", "HIH_Hotels_Shortlets_BRD_and_User_Guide.pdf");
const logoPath = path.join(root, "public", "logo.png");

const NAVY = "#0B1F3A";
const TEAL = "#00A6A6";
const SAND = "#F4E9D8";
const SLATE = "#475569";
const GOLD = "#C9A35B";
const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN = 50;
const CONTENT_W = PAGE_W - MARGIN * 2;

const doc = new PDFDocument({
  size: "A4",
  margins: { top: 50, bottom: 72, left: MARGIN, right: MARGIN },
  bufferPages: true,
  info: {
    Title: "House In Hands — Hotels & Shortlets BRD and User Guide",
    Author: "House In Hands",
    Subject: "Business requirements and end-to-end how to use hotels and shortlets",
  },
});

const stream = fs.createWriteStream(outPath);
doc.pipe(stream);

function ensure(needed = 72) {
  if (doc.y + needed > PAGE_H - 72) doc.addPage();
}

function h1(text) {
  ensure(48);
  doc.moveDown(0.4);
  doc.fillColor(NAVY).font("Helvetica-Bold").fontSize(16).text(text, MARGIN, doc.y, { width: CONTENT_W });
  doc.moveTo(MARGIN, doc.y + 4).lineTo(MARGIN + 72, doc.y + 4).strokeColor(TEAL).lineWidth(2).stroke();
  doc.moveDown(0.7);
}

function h2(text) {
  ensure(96);
  doc.moveDown(0.25);
  doc.fillColor(TEAL).font("Helvetica-Bold").fontSize(12).text(text, MARGIN, doc.y, { width: CONTENT_W });
  doc.moveDown(0.35);
}

function h3(text) {
  ensure(72);
  doc.fillColor(NAVY).font("Helvetica-Bold").fontSize(11).text(text, MARGIN, doc.y, { width: CONTENT_W });
  doc.moveDown(0.25);
}

function p(text) {
  ensure(28);
  doc.fillColor(NAVY).font("Helvetica").fontSize(10).text(text, MARGIN, doc.y, {
    width: CONTENT_W,
    align: "left",
    lineGap: 2,
  });
  doc.moveDown(0.4);
}

function bullets(items) {
  for (const item of items) {
    ensure(24);
    const y = doc.y;
    doc.circle(MARGIN + 4, y + 5, 2).fill(TEAL);
    doc.fillColor(NAVY).font("Helvetica").fontSize(10).text(item, MARGIN + 14, y, {
      width: CONTENT_W - 14,
      lineGap: 2,
    });
    doc.moveDown(0.22);
  }
  doc.moveDown(0.25);
}

function numbered(items) {
  items.forEach((item, i) => {
    ensure(28);
    const y = doc.y;
    doc.fillColor(TEAL).font("Helvetica-Bold").fontSize(10).text(`${i + 1}.`, MARGIN, y, { width: 18 });
    doc.fillColor(NAVY).font("Helvetica").fontSize(10).text(item, MARGIN + 20, y, {
      width: CONTENT_W - 20,
      lineGap: 2,
    });
    doc.moveDown(0.22);
  });
  doc.moveDown(0.25);
}

function table(headers, rows, colWidths) {
  const widths = colWidths || headers.map(() => CONTENT_W / headers.length);
  const rowHeight = (cells, header = false) => {
    doc.font(header ? "Helvetica-Bold" : "Helvetica").fontSize(8.5);
    const heights = cells.map((cell, i) => doc.heightOfString(String(cell), { width: widths[i] - 8 }));
    return Math.max(18, ...heights) + 8;
  };
  const drawRow = (cells, header = false) => {
    const rowH = rowHeight(cells, header);
    let x = MARGIN;
    const y = doc.y;
    cells.forEach((cell, i) => {
      doc
        .rect(x, y, widths[i], rowH)
        .fillAndStroke(header ? NAVY : i % 2 === 0 ? "#F7F1E6" : "#E7F4F4", header ? NAVY : "#D7E3EA");
      x += widths[i];
    });
    x = MARGIN;
    cells.forEach((cell, i) => {
      doc
        .fillColor(header ? "#FFFFFF" : NAVY)
        .font(header ? "Helvetica-Bold" : "Helvetica")
        .fontSize(8.5)
        .text(String(cell), x + 4, y + 4, { width: widths[i] - 8, lineBreak: true });
      x += widths[i];
    });
    doc.y = y + rowH;
  };
  const startTablePage = () => {
    const firstH = rows[0] ? rowHeight(rows[0], false) : 0;
    if (doc.y + rowHeight(headers, true) + firstH > PAGE_H - 72) doc.addPage();
    drawRow(headers, true);
  };
  startTablePage();
  rows.forEach((row) => {
    const rowH = rowHeight(row, false);
    if (doc.y + rowH > PAGE_H - 72) {
      doc.addPage();
      drawRow(headers, true);
    }
    drawRow(row, false);
  });
  doc.moveDown(0.6);
}

function cover() {
  doc.rect(0, 0, PAGE_W, PAGE_H).fill(NAVY);
  doc.rect(0, 0, 10, PAGE_H).fill(TEAL);
  if (fs.existsSync(logoPath)) {
    doc.image(logoPath, MARGIN, 56, { width: 54, height: 54 });
  }
  doc.fillColor(SAND).font("Helvetica-Bold").fontSize(14).text("HOUSE IN HANDS", MARGIN + 66, 70);
  doc.fillColor(TEAL).font("Helvetica").fontSize(10).text("Property. In Your Hands.", MARGIN + 66, 90);
  doc.fillColor(SAND).font("Helvetica-Bold").fontSize(28).text("Hotels & Shortlets", MARGIN, 200, { width: CONTENT_W });
  doc.fillColor(TEAL).font("Helvetica-Bold").fontSize(16).text("Business Requirements Document", MARGIN, 242);
  doc.fillColor(SAND).font("Helvetica").fontSize(16).text("and End-to-End User Guide", MARGIN, 264);
  doc
    .fillColor("#D7E4EE")
    .font("Helvetica")
    .fontSize(11)
    .text(
      "How guests book, how operators run a hotel or shortlet, and how House In Hands administers the stay marketplace.",
      MARGIN,
      310,
      { width: 420, lineGap: 3 }
    );
  doc.fillColor(GOLD).font("Helvetica").fontSize(10).text("Document ID  HIH-BRD-STAYS-001", MARGIN, 620);
  doc.fillColor(SAND).fontSize(10).text("Version 1.3   |   28 December 2026", MARGIN, 638);
  doc.text("Product  https://www.houseinhands.com", MARGIN, 656);
  doc.text("Audience  Guests, operators, HIH admin, finance, and operations", MARGIN, 674);
  doc.fillColor(TEAL).font("Helvetica-Bold").fontSize(10).text("PART A  Requirements     PART B  How to use", MARGIN, 720);
}

function toc() {
  doc.addPage();
  h1("Contents");
  const items = [
    ["Part A — Business Requirements Document", ""],
    ["1. Purpose", ""],
    ["2. Business goals", ""],
    ["3. Out of scope", ""],
    ["4. Actors", ""],
    ["5. Product model", ""],
    ["6. Functional requirements", ""],
    ["7. End-to-end workflows in the BRD", ""],
    ["8. Commission, notifications, security", ""],
    ["9. Acceptance criteria", ""],
    ["10. Glossary", ""],
    ["Part B — How to use the feature end to end", ""],
    ["11. Before you start", ""],
    ["12. Guest journey", ""],
    ["13. Hotel / shortlet operator journey", ""],
    ["14. House In Hands admin journey", ""],
    ["15. Money, receipts, caution, and books", ""],
    ["16. Channel manager", ""],
    ["17. Page map", ""],
    ["18. End-to-end checklist", ""],
    ["19. Common questions", ""],
  ];
  items.forEach(([label]) => {
    const isPart = label.startsWith("Part");
    doc
      .fillColor(isPart ? TEAL : NAVY)
      .font(isPart ? "Helvetica-Bold" : "Helvetica")
      .fontSize(isPart ? 11 : 10)
      .text(label, MARGIN, doc.y, { width: CONTENT_W });
    doc.moveDown(0.28);
  });
}

cover();
toc();

doc.addPage();
h1("Part A — Business Requirements Document");
p(
  "This part is the source of truth for the House In Hands hotels and shortlets marketplace and operating system. It sits beside the long-term rent marketplace and reuses Paystack, wallets, KYC, and admin RBAC."
);

h2("1. Purpose");
p(
  "House In Hands already helps people find, apply for, and pay for long-term homes. Hotels and shortlets add a second marketplace for short-stay inventory."
);
bullets([
  "Guest experience: discover a stay, see photos, rules, location, availability, book a date range, pay, receive a receipt, chat, review, and book again.",
  "Hotel management: main account, team permissions, subsidiaries, rooms, calendars, occupancy, guest records, receipts, and books.",
  "Marketplace and payments: HIH admin onboards operators, sets commission, guests pay on-platform, net proceeds credit the operator wallet, and platform charges credit the HIH platform wallet.",
]);

h2("2. Business goals");
table(
  ["ID", "Goal", "Success measure"],
  [
    ["G1", "Guests can find and book stays", "Published stays appear on /stays; a signed-in guest can pay"],
    ["G2", "Operators can run inventory like a small HMS", "Rooms, calendars, channels, bookings, chat, team, subsidiaries"],
    ["G3", "HIH earns commission on every stay", "Each property has percent or capped/fixed fee set by admin"],
    ["G4", "Operators receive net funds and can cash out", "Net credits operator wallet; withdrawal uses reviewed bank"],
    ["G5", "Payout and business changes are controlled", "Bank and confidential updates need admin review and email"],
    ["G6", "Operators can keep books", "Double-entry ledger, VAT returns, sales books, statements"],
    ["G7", "Paid AI support for operators", "Guests get instant answers from property data"],
    ["G8", "Platform bookkeeping is complete", "Every HIH stay charge lands in the platform wallet"],
    ["G9", "Guests can judge stay quality", "Public reviews after checkout roll up to a stay rating"],
    ["G10", "Caution is settled fairly", "Full refund, agreed percentage, or HIH decision after proof"],
  ],
  [40, 200, CONTENT_W - 240]
);

h2("3. Out of scope");
bullets([
  "Live OTA APIs that push rates into Airbnb, Booking.com, or Expedia. Operators use the in-app channel manager, iCal, and manual channel bookings.",
  "Dynamic pricing, yield management, or competitor rate shopping.",
  "Multi-currency. All stay money is NGN.",
  "Self-serve hotel signup. HIH admin creates the main hotel or shortlet account.",
  "External tax-authority e-filing. Operators file the VAT return inside HIH.",
]);

h2("4. Actors");
table(
  ["Actor", "What they do"],
  [
    ["Guest", "Browse, review, enquire, book, pay, confirm inventory, view receipts, rebook, chat"],
    ["HIH Admin", "Create and oversee stay businesses, suspend, approve bank changes, decide caution, credit compensation"],
    ["Stay owner", "Full control of the brand: subsidiaries, team, rooms, calendar, books, AI, wallet"],
    ["Team member", "Access only granted subsidiaries and permissions"],
    ["Platform wallet", "Receives commission, AI fees, and other HIH charges"],
    ["AI Support", "Answers guest questions from published property facts when subscribed"],
  ],
  [110, CONTENT_W - 110]
);

h2("5. Product model");
h3("Stay kinds");
p("A hotel is booked by room. A shortlet is booked as the whole home. Both can have photos, rules, custom fields, location, and a calendar.");
h3("Account hierarchy");
bullets([
  "Only HIH admin creates a main account and assigns the owner.",
  "The owner may create subsidiaries under that main account.",
  "Commission is set per property. A subsidiary without an override uses the main account commission.",
  "Team membership is per property. The owner always has full access to the main account and every subsidiary.",
]);
h3("Team permissions");
table(
  ["Permission", "Allows"],
  [
    ["manage_property", "Edit listing details, photos, location, rules, custom fields"],
    ["manage_rooms", "Create and edit hotel rooms"],
    ["manage_calendar", "Block dates, channel manager, iCal import/export"],
    ["manage_bookings", "View bookings, check-in/out, cancel unpaid holds"],
    ["manage_chat", "Read and reply to guest chats"],
    ["manage_team", "Invite team and assign subsidiaries"],
    ["manage_accounting", "Sales, customers, receipts, ledger, balance snapshot"],
    ["manage_wallet", "View wallet, request withdrawal, submit bank-change request"],
    ["manage_ai", "Subscribe to or manage AI guest support"],
  ],
  [130, CONTENT_W - 130]
);

h2("6. Functional requirements");
h3("HIH admin");
table(
  ["ID", "Requirement"],
  [
    ["ADM-1", "Create a main hotel or shortlet by owner email. Owner needs a landlord or estate-manager profile."],
    ["ADM-2", "Set name, kind, address, and commission: percentage or capped/fixed amount."],
    ["ADM-3 / 4", "Publish, unpublish, or suspend a stay. Later commission changes apply to new bookings."],
    ["ADM-5 / 6", "Review bank and confidential business requests; email the owner and write an audit log."],
    ["ADM-7", "Set the monthly AI support subscription price."],
    ["ADM-8 / 9", "See sales, wallets, and inspect rooms, team, bookings, reviews, chat, caution, inventory, and audit."],
    ["ADM-10", "Manage listing facts, fees, and confidential business fields."],
    ["ADM-11 / 12", "Suspend a business or make properties unavailable with an emailed reason; restore later."],
    ["ADM-13", "Credit a guest wallet as compensation with a reason emailed to the user."],
  ],
  [70, CONTENT_W - 70]
);

h3("Location and listing fields");
p(
  "Every stay stores street address, area, landmark, country (Nigeria by default; Ghana, Kenya, and South Africa are also selectable), state or region from that country’s list, local government, and latitude/longitude. Operators can update the pin to the device’s current location and edit it afterwards. Guests can share their current location, see distance and estimated drive time, view an embedded map, and open Google Maps directions from where they are."
);
p(
  "Hotels also store declared room count, amenities, rules, check-in/out times, grace period, and custom fields. Each hotel room has type, name, nightly amount, photos, in-room properties, services, and status. Shortlets store rooms, beds, TVs, bathrooms, light, security, parking, caution fee, nightly amount, photos, and rules."
);

h3("Calendar, guest booking, chat, money, books");
table(
  ["ID", "Requirement"],
  [
    ["CAL-1 to 6", "Each unit has a calendar. Check-in is inclusive, check-out exclusive. Blocked or booked nights are closed. Overlapping paid bookings are rejected."],
    ["GST-1 to 10", "Public /stays filters by kind, country, state, and search. Detail shows facts, map, reviews, and booking. Sign-in is required to book or chat. Payment confirms the booking and issues a receipt."],
    ["CHT-1 to 7", "Guests and hosts chat on the property. Paid AI answers only from that property’s facts and HIH stay policies."],
    ["PAY-1 to 8", "Paystack collects payment. Net credits the operator. Fee credits the platform wallet. Bank and confidential changes wait for admin approval."],
    ["ACC-1 to 10", "Sales, customers, branded receipts, operational books, chart of accounts, balanced journals, trial balance, P&L, balance sheet, audit statement, and monthly VAT return."],
    ["TM-1 to 5", "Owner invites team by email, creates subsidiaries, and assigns members. Members only see assigned properties."],
    ["INV-1 to 4", "Host and guest both sign inventory at check-in and again at check-out. Records are kept for caution disputes."],
    ["CAU-1 to 6", "Caution is held, then refunded in full, split by consent, or decided by HIH after proof of damage."],
    ["CHM-1 to 5", "Channel manager covers HIH, Airbnb, Booking.com, Expedia, Google Hotels, walk-in, and other. iCal export/import and manual channel bookings lock dates. Receipts name the channel."],
  ],
  [80, CONTENT_W - 80]
);

h3("Price build-up");
p("nights = check-out minus check-in. Stay total = nights x nightly rate. Gross = stay total + caution. Platform fee = percent of gross, or the capped/fixed amount but never more than gross. Net to operator = gross - platform fee. Guest pays gross. Stay prices are VAT-inclusive; VAT is extracted from the stay total, not from caution. Default VAT is 7.5% unless admin changes it.");

h2("7. End-to-end workflows in the BRD");
h3("Onboard a hotel");
numbered([
  "Operator registers and completes a landlord or estate-manager profile.",
  "HIH admin opens Admin Console, then Hotels & shortlets, and creates the main account.",
  "System creates the stay account, owner membership, and owner wallet.",
  "Owner completes details, rooms, photos, rules, and location pin.",
  "Owner may create subsidiaries and invite staff.",
  "Admin publishes. The stay appears on /stays.",
]);
h3("Guest books");
numbered([
  "Guest opens /stays, filters, opens a stay, picks a room if it is a hotel, and chooses dates.",
  "System checks the calendar and quotes nights, total, and caution.",
  "Guest signs in if needed, pays on Paystack, and receives a confirmed booking and receipt.",
  "Net credits the owner wallet; fee credits the HIH platform wallet.",
  "At arrival, host and guest sign inventory. At departure they sign again.",
  "Operator refunds caution or opens a dispute. After checkout the guest may publish a review.",
]);
h3("Operator cashes out");
numbered([
  "Owner submits business bank details. Status is pending review.",
  "HIH admin approves or rejects and email is sent.",
  "After approval, owner withdraws available balance to that bank.",
]);

h2("8. Commission, notifications, security");
p("Commission mode is percent or capped. The fee is snapshotted on the booking at payment time so later edits do not rewrite history.");
p("Guests receive booking and receipt notices. Operators receive new-booking, wallet, bank-decision, and chat notices. Caution refunds credit the guest wallet. Stay APIs require a signed-in user. Admin APIs require stay permissions. Public pages show only published stays. Bank numbers stay masked after save.");

h2("9. Acceptance criteria");
numbered([
  "Admin can create a hotel and a shortlet for an existing operator email and set percent or capped commission.",
  "Operator can add rooms or shortlet facts, including location pin, custom fields, rules, and photos.",
  "Operator can create a subsidiary and assign team members who then see that subsidiary.",
  "Published stays appear on /stays with location and price.",
  "A signed-in guest can pick a free date range, pay, and receive a confirmed booking and receipt.",
  "Overlapping dates for the same unit cannot be paid twice.",
  "After payment, operator wallet increases by net and platform wallet increases by the fee.",
  "Operator can open sales, customers, receipts, books, trial balance, P&L, balance sheet, audit statement, and VAT return.",
  "Guest can see past bookings, branded receipts, and start another booking.",
  "Guest and operator can chat. With AI subscribed, the guest receives a grounded automated answer.",
  "Bank or confidential updates stay pending until admin approves.",
  "Operator can withdraw available funds to the approved business bank.",
  "Long-term rental listings and rent payments continue to work unchanged.",
  "Public stay pages show reviews and a cumulative rating.",
  "Check-in and check-out require signed inventory from host and guest.",
  "Eligible caution refunds credit the guest wallet; disputes follow consent or HIH decision.",
  "Admin can inspect every stay business, suspend or make properties unavailable with an emailed reason, and credit compensation.",
  "Operator can connect channels, import/export calendars, and lock dates for OTA and walk-in bookings.",
]);

h2("10. Glossary");
table(
  ["Term", "Meaning"],
  [
    ["Stay", "A hotel or shortlet listed for nightly booking"],
    ["Main account", "The root operator account created by HIH admin"],
    ["Subsidiary", "A child hotel or shortlet under a main account"],
    ["Unit / room", "Bookable inventory inside a hotel"],
    ["Night", "One overnight; the check-out day is not charged"],
    ["Gross / net", "Amount the guest pays / amount credited to the operator after commission"],
    ["Caution", "Deposit collected with the booking and settled after checkout"],
    ["Channel manager", "Tools that keep HIH, OTAs, and walk-in calendars from double-booking"],
    ["Grace period", "Minutes after checkout before the next guest may check in"],
  ],
  [110, CONTENT_W - 110]
);

doc.addPage();
h1("Part B — How to use hotels and shortlets");
p(
  "This part is the operating guide for the live product. Use https://www.houseinhands.com in production. Local testing uses the same paths on the running app."
);

h2("11. Before you start");
table(
  ["Role", "You need", "Where to go"],
  [
    ["Guest", "A House In Hands account to book or chat", "Stays in the public menu, then My bookings after sign-in"],
    ["Operator", "Landlord or estate-manager profile, then a main stay account created by HIH admin", "Portal, then Stays"],
    ["Team member", "Invite from the stay owner", "Invite link, then Portal, then Stays"],
    ["HIH admin", "Admin account with stays read/write permission", "Admin Console, then Hotels & shortlets"],
  ],
  [90, 200, CONTENT_W - 290]
);
bullets([
  "Guests can browse /stays without signing in. Booking, chat, receipts, inventory sign-off, caution, and reviews require sign-in.",
  "A stay appears to the public only after HIH admin publishes it.",
  "Allow location access in the browser if you want distance, drive time, and directions from where you are.",
]);

h2("12. Guest journey");
h3("Find a stay");
numbered([
  "Open Stays from the public menu, or go to /stays. The page title is Hotels and shortlets, ready when you are.",
  "Choose Hotels and shortlets, Hotels, or Shortlets.",
  "Choose the country. Nigeria is the default. Ghana, Kenya, and South Africa are also available.",
  "Choose a state or region from the dropdown. For Nigeria this is the 36 states plus FCT.",
  "Search name, area, landmark.",
  "The page asks for location. If needed, choose Use my current location so each card can show how far the stay is from you.",
  "Open View stay, or tap Directions to open Google Maps from your current location.",
]);

h3("Read the stay page");
numbered([
  "Check photos, nightly price, rating, rooms, beds, baths, amenities, rules, and check-in/out times.",
  "On Map and directions, allow location access. The page shows distance, estimated drive time, and a map.",
  "Use Get directions to open Google Maps from your current location to the stay. Use Open in Google Maps to open the stay pin.",
  "If the hotel has rooms, select the room you want in Book this stay.",
  "Read public guest reviews and the cumulative rating.",
  "In Ask the host, write a question and choose Message host. If the operator has paid AI support, Ask AI support also appears.",
]);

h3("Book and pay");
numbered([
  "In Book this stay, choose check-in and check-out. The check-out day is not charged.",
  "Review the quote: nights, stay total, caution if any, VAT included in the stay total, and total payable.",
  "If you are not signed in, choose Sign in to book, then return to the stay.",
  "Choose Pay and book and complete Paystack checkout.",
  "After successful payment the booking is confirmed, those nights lock, and a receipt is issued.",
  "Open Portal, then My bookings, to see the stay. Choose View receipt or Download PDF, and Book again later.",
]);

h3("During and after the stay");
numbered([
  "At check-in, wait for the host to list inventory and sign. Then type your full name and choose Confirm inventory and sign.",
  "At check-out, confirm the same inventory again and sign.",
  "If a caution fee was collected, watch My bookings for the refund status.",
  "If the host marks you eligible, the full caution credits your wallet.",
  "If a dispute opens, choose Propose refund %, Consent to proposed %, or Escalate to House In Hands.",
  "After checkout, open Review this stay, choose a 1-5 rating, add an optional public review, and choose Publish review.",
]);

h2("13. Hotel / shortlet operator journey");
h3("Get the account");
numbered([
  "Register on House In Hands and complete a landlord or estate-manager profile.",
  "Ask HIH admin to create the main hotel or shortlet account with your owner email.",
  "Sign in and open Portal, then Stays.",
  "Select the property. Use the tabs: details, rooms, calendar, channels, bookings, chat, team, books, ledger, wallet, and ai.",
]);

h3("Prepare the listing");
numbered([
  "On details, enter name, Address, Location / area, Landmark, Country, State, Local government, Latitude, and Longitude.",
  "Choose Update to current location if you are at the property, then edit the pin if needed.",
  "Add Description, Rules and regulations, Properties / amenities, Check-in, Check-out, and Grace minutes.",
  "For a shortlet, enter Amount per night, Caution fee, Number of rooms, Beds, TVs, Bathrooms, Light availability, Security, and Parking.",
  "For a hotel, enter total rooms and caution fee, then open the rooms tab and choose Add room with type, name, and nightly amount.",
  "Upload a business logo for receipts and property photos. Choose Save details.",
  "To run more than one property, choose Add subsidiary on the details tab.",
  "Ask HIH admin to publish the stay. Until then it stays off /stays.",
]);

h3("Run daily operations");
numbered([
  "Calendar: pick a room if needed, review closed nights, and block dates for maintenance or owner use.",
  "Channels: enable each channel, paste listing URLs, import iCal URLs, copy the House In Hands iCal export URL into other channels, choose Sync calendar, then Save channels.",
  "Record a walk-in or OTA booking with guest name, dates, and Channel reservation ID, then choose Lock dates for this booking.",
  "Bookings: open a paid stay, list inventory as one item per line, type the host full name, then choose Sign check-in inventory. Later choose Sign check-out inventory.",
  "After checkout, choose Mark eligible for full refund, or Not eligible - open dispute. You can Propose refund %, Consent, upload damage proof, or Escalate to HIH.",
  "Chat: open guest threads and reply. Guests can still message you if AI is off.",
  "Team: choose Invite and set permissions. Assign staff to a subsidiary if you operate more than one property.",
]);

h3("Money, books, and AI");
numbered([
  "Books: review sales, customers, and receipts. From bookings, choose Download receipt.",
  "Ledger: review chart of accounts, trial balance, profit and loss, balance sheet, and audit statement. Choose File VAT return.",
  "Wallet: choose Submit bank for review, Submit business info for review, then Withdraw to saved bank after approval.",
  "AI: choose Subscribe / renew AI support. Guests then see Ask AI support on the stay page.",
]);

h2("14. House In Hands admin journey");
numbered([
  "Sign in as admin and open Admin Console, then Hotels & shortlets.",
  "Create the main stay account: Owner email, Hotel or Shortlet, Stay name, Address, Country, State, LGA, and commission mode. Choose Create main stay account.",
  "For Percentage commission, enter Fee percent. For Capped / fixed amount, enter Fee cap / fixed amount.",
  "Set AI support monthly fee and choose Save fee. Set Stay VAT percent and choose Save VAT.",
  "Review totals for Bookings, Sales, Operator net, and HIH fees.",
  "Open a stay name to inspect rooms, team, bookings and sales, reviews, recent chat, caution cases, inventory, and audit activity. Choose Save business profile after edits.",
  "Enter Reason for suspend or unavailable actions first. Then choose Publish, Suspend, Make unavailable, or Make available. For the whole business choose Suspend business, Restore business, Make all unavailable, or Make all available.",
  "Approve or reject pending bank and business reviews.",
  "On Escalated caution disputes, enter the refund percentage and a Decision note, then choose Decide and disburse.",
  "Under Credit a guest wallet, enter Guest email, Amount (NGN), and a reason, then choose Credit compensation.",
]);

h2("15. Money, receipts, caution, and books");
h3("What the guest pays");
p("Example: 3 nights at NGN 45,000 = NGN 135,000 stay total. Caution NGN 20,000. Gross payable = NGN 155,000. If commission is 10%, HIH fee = NGN 15,500 and operator net = NGN 139,500. VAT is extracted from the NGN 135,000 stay total, not from caution.");
h3("Receipt");
p("A paid House In Hands booking produces a receipt with the House In Hands logo, business logo, business name, legal name, CAC, address, phone, authorised representative, stay dates, guest, booking channel, VAT, caution, and amount paid. Guests choose View receipt or Download PDF on My bookings. Operators choose Download receipt on the bookings tab.");
h3("Caution");
bullets([
  "Caution is collected with the booking and held.",
  "After checkout, full refund is instant to the guest wallet when the operator marks the guest eligible.",
  "If the parties negotiate, both must consent to the same percentage before HIH processes the split.",
  "If escalated, the operator uploads proof of damage and HIH decides the refund percentage.",
]);
h3("Books");
p("Paid bookings post balanced double-entry journals. Operators can open trial balance, profit and loss, balance sheet, and an audit statement. VAT returns are prepared and filed inside HIH.");

h2("16. Channel manager");
numbered([
  "Open Portal, then Stays, then the channels tab.",
  "Copy the iCal export URL and paste it into Airbnb, Booking.com, or another channel so those calendars close when House In Hands is booked.",
  "Paste each channel iCal import URL, choose Sync calendar, then Save channels. Imported dates lock the House In Hands calendar.",
  "For a walk-in or a booking that did not come through iCal, fill Add a channel or walk-in booking and choose Lock dates for this booking.",
  "Choose Cancel on a channel booking if the guest does not arrive or the OTA reservation is released.",
]);

h2("17. Page map");
table(
  ["Who", "Page", "Use it for"],
  [
    ["Public", "/stays", "Browse, filter, see distance, open directions"],
    ["Public", "/stays/[id]", "Stay details, map, chat, quote, pay"],
    ["Guest", "/portal/bookings", "Bookings, receipts, inventory, caution, reviews"],
    ["Operator", "/portal/stays", "Listing, rooms, calendar, channels, guests, books, wallet, AI"],
    ["Invitee", "/portal/stays/invite/[token]", "Accept a team invitation"],
    ["Admin", "/admin/stays", "Create, publish, oversee, suspend, decide caution, compensate"],
  ],
  [70, 150, CONTENT_W - 220]
);

h2("18. End-to-end checklist");
h3("Admin");
bullets([
  "Operator has a landlord or estate-manager profile.",
  "Main stay account created with commission.",
  "Stay published after listing, photos, location, and rooms are ready.",
]);
h3("Operator");
bullets([
  "Details, pin, photos, logo, rules, and nightly price saved.",
  "Hotel rooms added, or shortlet facts completed.",
  "Calendar blocks and channel calendars connected.",
  "Bank and business information submitted for review.",
]);
h3("Guest");
bullets([
  "Stay found on /stays, distance and directions checked, dates quoted, payment completed.",
  "Receipt downloaded from My bookings.",
  "Inventory signed at check-in and check-out.",
  "Caution settled and review published after checkout.",
]);

h2("19. Common questions");
function qa(question, answer) {
  ensure(64);
  h3(question);
  p(answer);
}
qa("Why is my stay not on /stays?", "The stay must be published by HIH admin and must not be marked unavailable or suspended.");
qa("Why can I not pay?", "Sign in first. Check-in and check-out must be selected, the dates must be open, and for a hotel a room must be selected.");
qa("Why is distance missing?", "Allow location access in the browser, then choose Use my current location. The map and Google Maps links still work if location is blocked.");
qa("Why is my bank not used for withdrawal?", "Bank and confidential business updates stay pending until HIH admin approves them.");
qa("Can I list on Airbnb and House In Hands together?", "Yes. Export the House In Hands iCal feed, import the other channel’s iCal feed, and record any booking that does not sync automatically.");

doc.moveDown(1);
p("House In Hands  |  https://www.houseinhands.com  |  Hotels and shortlets BRD and user guide  |  Version 1.3");

const range = doc.bufferedPageRange();
for (let i = 0; i < range.count; i++) {
  doc.switchToPage(range.start + i);
  if (i === 0) continue;
  const savedBottom = doc.page.margins.bottom;
  const savedTop = doc.page.margins.top;
  doc.page.margins.bottom = 0;
  doc.page.margins.top = 0;
  doc.rect(0, 0, PAGE_W, 28).fill(NAVY);
  doc.fillColor(SAND).font("Helvetica").fontSize(8).text("House In Hands  |  Hotels & Shortlets", MARGIN, 10, {
    lineBreak: false,
  });
  doc.fillColor(TEAL).fontSize(8).text("BRD and User Guide", PAGE_W - MARGIN - 110, 10, {
    width: 110,
    align: "right",
    lineBreak: false,
  });
  doc.rect(0, PAGE_H - 32, PAGE_W, 32).fill(NAVY);
  doc.fillColor(SAND).font("Helvetica").fontSize(8).text("https://www.houseinhands.com", MARGIN, PAGE_H - 20, {
    lineBreak: false,
  });
  doc.fillColor(SAND).text(`Page ${i + 1} of ${range.count}`, PAGE_W - MARGIN - 80, PAGE_H - 20, {
    width: 80,
    align: "right",
    lineBreak: false,
  });
  doc.page.margins.bottom = savedBottom;
  doc.page.margins.top = savedTop;
}

doc.end();

await new Promise((resolve, reject) => {
  stream.on("finish", resolve);
  stream.on("error", reject);
});

console.log(outPath);
