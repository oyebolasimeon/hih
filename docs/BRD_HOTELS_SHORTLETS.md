# Business Requirements Document
## Hotels & Shortlets — House In Hands

**Document ID:** HIH-BRD-STAYS-001  
**Version:** 1.3
**Status:** Approved for implementation  
**Product:** House In Hands (https://www.houseinhands.com)  
**Audience:** Product, engineering, operations, finance, hotel/shortlet operators  
**Related:** Long-term rent marketplace (`Listing`), wallets, Paystack, KYC, admin RBAC

---

## 1. Purpose

House In Hands currently helps people find, apply for, and pay for **long-term homes**. This BRD defines a second marketplace and operating system for **short-stay inventory**: hotels and shortlets.

The target operating model is a combination of:

1. **Airbnb / Booking.com guest experience** — discover a stay, see photos, rules, location, availability, book a date range, pay the total, receive a receipt, chat, and book again.
2. **Hotel management system (HMS)** — a main hotel/shortlet account, team members with permissions, subsidiary properties, room/unit inventory, calendars, occupancy, guest records, receipts, and accounting books.
3. **House In Hands marketplace + payments** — HIH admin onboards operators, sets commission (percentage or capped amount), guests pay on-platform, net proceeds credit the operator wallet, platform charges credit the HIH platform wallet, operators withdraw to a reviewed business bank account.

This document is the source of truth for scope, actors, workflows, data, money movement, and acceptance criteria.

---

## 2. Business goals

| ID | Goal | Success measure |
|---|---|---|
| G1 | Guests can find and book hotels and shortlets on HIH | Published stays appear on `/stays`; a signed-in guest can complete a paid booking |
| G2 | Operators can run inventory like a small HMS | Rooms/units, calendars, channel manager, bookings, guest chat, team, subsidiaries |
| G3 | HIH earns a defined commission on every stay | Each property has percent **or** capped/fixed fee set by HIH admin |
| G4 | Operators receive net funds and can cash out | After payment, net credits operator wallet; withdrawal uses saved business bank |
| G5 | Confidential payout/business changes are controlled | Bank and confidential business updates require HIH admin review, email, and approval |
| G6 | Operators can keep books | Double-entry ledger, chart of accounts, VAT returns, audited statements, plus operational sales books |
| G7 | Paid AI support for operators | Hotel/shortlet admin can subscribe; guests get instant answers from property data |
| G8 | Platform bookkeeping is complete | Every HIH charge/percentage (stays and existing rent/fees) lands in the platform wallet with a description |
| G9 | Guests can judge stay quality | Public reviews after checkout roll up to a cumulative stay rating |
| G10 | Caution is settled fairly | Full refund, agreed percentage, or HIH decision after proof of damage |

---

## 3. Out of scope (this release)

- Live OTA APIs that push rates and availability into Airbnb, Booking.com, or Expedia. Operators use the in-app channel manager, iCal import/export, and manual channel bookings.
- Dynamic pricing engines, yield management, or competitor rate shopping.
- Multi-currency. All stay money is **NGN**.
- Self-serve hotel signup. **HIH admin creates** the main hotel/shortlet account.
- External tax-authority e-filing. Operators file the VAT return inside HIH; submission to FIRS or a state IRS is outside this product.

---

## 4. Actors and personas

| Actor | Who | What they do |
|---|---|---|
| **Guest** | Any signed-up HIH user (tenant, student, landlord, etc.) | Browse stays, read public reviews, enquire, book a date range, pay, confirm inventory, view bookings/receipts, rebook, chat, review after checkout |
| **HIH Admin** | House In Hands staff with stay permissions | Create and oversee every hotel/shortlet business, inspect activity and sales, manage business profiles, suspend a business or make one or all properties unavailable with an emailed reason, approve bank and confidential changes, decide caution disputes, credit guest compensation, set commission and VAT |
| **Stay Owner (Hotel / Shortlet Admin)** | User assigned as owner of a **main** stay account | Full control of that brand: subsidiaries, team, rooms, listings, calendar, chat, books, AI subscription, wallet, withdrawal requests |
| **Team member** | User invited by the stay owner | Access only the subsidiaries and permissions granted. More than one person may belong to the same subsidiary |
| **Subsidiary manager** | Team member assigned to one or more child properties | Operate those properties within granted permissions |
| **Platform wallet** | HIH admin wallet | Receives commission, AI subscription fees, and other HIH charges |
| **AI Support** | Paid add-on | Answers guest questions from the property’s published facts when the operator’s subscription is active |

---

## 5. Product model

### 5.1 Stay kinds

| Kind | Inventory unit | Guest books |
|---|---|---|
| **Hotel** | A **room** (unit) inside the hotel | A specific room for a date range |
| **Shortlet** | The **whole shortlet** (one bookable home) | The shortlet for a date range |

A hotel may have many rooms. A shortlet is one bookable property. Both can have photos, rules, custom fields, location, and a calendar.

### 5.2 Account hierarchy

```
HIH Admin
  └── Main stay account (Hotel A or Shortlet brand)
        ├── Owner (Hotel/Shortlet Admin)
        ├── Team members (permissions)
        ├── Rooms / units (hotel) or the shortlet itself
        └── Subsidiaries (Hotel A Lekki, Hotel A Ikeja, …)
              ├── Assigned team members (many-to-many)
              └── Own rooms, calendar, bookings, chat, books
```

Rules:

- Only HIH admin creates a **main** account and assigns the owner.
- The owner may create **subsidiaries** under that main account.
- A subsidiary inherits the owner. Commission is set per property (main or subsidiary) by HIH admin; if a subsidiary has no override, it uses the main account commission.
- Team membership is per property. One person may belong to several subsidiaries. Several people may belong to one subsidiary.
- The owner always has full access to the main account and every subsidiary.

### 5.3 Permissions (team)

| Permission | Allows |
|---|---|
| `manage_property` | Edit listing details, photos, location, rules, custom fields |
| `manage_rooms` | Create/edit hotel rooms (units) |
| `manage_calendar` | Block/unblock dates, channel manager, iCal import/export |
| `manage_bookings` | View bookings, check-in/out, cancel unpaid holds |
| `manage_chat` | Read and reply to guest/occupant chats |
| `manage_team` | Invite team and assign subsidiaries (owner / main admin only in practice) |
| `manage_accounting` | Sales, customers, receipts, ledger, balance snapshot |
| `manage_wallet` | View wallet, request withdrawal, submit bank-change request |
| `manage_ai` | Subscribe to / manage AI guest support |

The owner has every permission on the main account and all subsidiaries.

---

## 6. Functional requirements

### 6.1 HIH admin — create and govern stays

| ID | Requirement | Priority |
|---|---|---|
| ADM-1 | Admin creates a main hotel or shortlet by owner email. Owner must already have a landlord or estate-manager profile | P0 |
| ADM-2 | Admin sets name, kind, address, and initial commission: **percentage** or **capped/fixed amount** | P0 |
| ADM-3 | Admin can publish, unpublish, or suspend a stay | P0 |
| ADM-4 | Admin can change commission later; new bookings use the new fee | P0 |
| ADM-5 | Admin reviews bank-account requests and confidential business-info requests | P0 |
| ADM-6 | On approve/reject, the system emails the owner and writes an audit log | P0 |
| ADM-7 | Admin can set the monthly AI support subscription price | P1 |
| ADM-8 | Admin can see stay bookings, sales, operator net, wallet balances, and platform fee totals for every property and business | P0 |
| ADM-9 | Admin can open any created hotel or shortlet and inspect rooms, team, bookings, reviews, chat, caution cases, inventory, calendar blocks, and audit activity | P0 |
| ADM-10 | Admin can manage a stay business profile: listing facts, fees, and confidential business fields | P0 |
| ADM-11 | Admin can suspend a property or a whole business, or make one property or all properties in a business unavailable. A reason is required and emailed to the business owner and active team emails | P0 |
| ADM-12 | Admin can restore a suspended business or make properties available again | P0 |
| ADM-13 | Admin can credit a user’s wallet as compensation, for example after a bad stay experience, with a reason emailed to the user | P0 |

### 6.2 Hotel / shortlet profile fields

**Shared location (hotel and shortlet)** — used to guide guests:

- Street address  
- Location / area  
- Landmark  
- Country (Nigeria by default; more countries can be added to the same list)  
- State / region, chosen from the selected country’s list  
- Local government  
- Current location: latitude + longitude  
- Location can be **updated to the device’s current location** and **edited** afterwards  
- Map / directions link for guests  
- Guests can share their current location, see how far the stay is, estimated drive time, an embedded map, and Google Maps directions from where they are  

**Hotel (property)**

- Name, description, photos  
- Total number of rooms (declared)  
- Address block above  
- Properties / amenities in the hotel  
- Rules and regulations  
- Default check-in, check-out, grace period  
- Custom fields (label + value)  
- Status  

**Hotel room (unit)**

- Room type (e.g. Standard, Deluxe, Suite)  
- Name of room  
- Amount per night  
- Images of the room  
- Properties in the room  
- Services rendered (list)  
- Check-in and check-out time  
- Grace period  
- Custom fields and descriptions  
- Images  
- Rules and regulations (room-level, optional override)  
- Status: available / maintenance / hidden  

**Shortlet**

- Number of rooms, beds, TVs, bathrooms  
- Light availability status  
- Security  
- Parking lot  
- Address block above  
- Properties in the shortlet  
- Custom fields  
- Rules and regulations  
- Caution fee  
- Amount per night  
- Check-in and check-out time  
- Grace period  
- Photos, description  

### 6.3 Inventory, calendar, availability

| ID | Requirement | Priority |
|---|---|---|
| CAL-1 | Each bookable unit (hotel room or shortlet) has a calendar | P0 |
| CAL-2 | A night is **open** if no confirmed/pending-payment booking overlaps it and it is not blocked | P0 |
| CAL-3 | Stay dates are check-in inclusive, check-out exclusive | P0 |
| CAL-4 | Operator can block dates (maintenance, owner use) | P0 |
| CAL-5 | Guest date-range search only offers units free for every night in the range | P0 |
| CAL-6 | Two overlapping paid bookings for the same unit are rejected | P0 |

### 6.4 Guest discovery and booking

| ID | Requirement | Priority |
|---|---|---|
| GST-1 | Public `/stays` lists published hotels and shortlets with filters: kind, country, state/region dropdown, and search | P0 |
| GST-2 | Stay detail shows photos, facts, rules, location/directions, rooms (hotel), nightly price, calendar, public reviews, and cumulative rating | P0 |
| GST-9 | After checkout the guest may publish one public review (1–5). The stay rating is the average of published reviews | P0 |
| GST-10 | At check-in and check-out the guest confirms the host inventory list matches the property and signs with their full name | P0 |
| GST-3 | Guest must be signed in to book or chat | P0 |
| GST-4 | Guest selects check-in and check-out; system computes nights × nightly rate + caution (shortlet) | P0 |
| GST-5 | Guest pays the **total payable** via Paystack (existing checkout) | P0 |
| GST-6 | On successful payment the booking becomes **confirmed**, dates lock, receipt is issued | P0 |
| GST-7 | Guest sees booking records, receipts, and can **book again** for another date range | P0 |
| GST-8 | Guest can enquire / chat on the property before or after booking | P0 |

**Price build-up**

```
nights            = checkOut − checkIn (days)
roomOrStayTotal   = nights × amountPerNight
caution           = caution fee set on the hotel or shortlet
gross             = roomOrStayTotal + caution
platformFee       = percent of gross  OR  min(fixed/capped amount, gross)
netToOperator     = gross − platformFee
guestPays         = gross
```

### 6.5 Chat and AI support

| ID | Requirement | Priority |
|---|---|---|
| CHT-1 | Guests and occupants can open a chat on a property | P0 |
| CHT-2 | Operators with `manage_chat` see threads for their properties | P0 |
| CHT-3 | If the operator has an **active AI subscription**, the guest may ask the stay AI | P0 |
| CHT-4 | Stay AI answers only from that property’s published facts, availability summary, and HIH stay policies. It must not invent prices, URLs, or policies | P0 |
| CHT-5 | Stay AI cites real app URLs from the configured site base (`https://www.houseinhands.com` in production) | P0 |
| CHT-6 | If AI is not subscribed, the guest is told to message the host; the host still receives the chat | P0 |
| CHT-7 | AI subscription is paid by the hotel/shortlet admin; fee credits the HIH platform wallet | P0 |

### 6.6 Money, wallets, withdrawals

| ID | Requirement | Priority |
|---|---|---|
| PAY-1 | Guest payment is collected by HIH via Paystack | P0 |
| PAY-2 | After success, **net** credits the stay owner’s wallet | P0 |
| PAY-3 | **Platform fee** credits the HIH platform wallet with a description (property, booking, guest, fee type) | P0 |
| PAY-4 | Operator withdraws available balance to the **saved business bank** using the existing withdrawal flow | P0 |
| PAY-5 | Saving or changing the business bank account **always** creates a review request. It does not take effect until HIH admin approves | P0 |
| PAY-6 | Updating confidential business information (legal name, CAC, business address, authorised representative) also requires admin review | P0 |
| PAY-7 | Admin approval/rejection sends email to the owner and notifies in-app | P0 |
| PAY-8 | The same platform-wallet bookkeeping applies to other HIH charges/percentages already in the product (rent platform fee, agreement fee, etc.) | P0 — existing; stays must follow the same pattern |

### 6.7 Accounting for operators

| ID | Requirement | Priority |
|---|---|---|
| ACC-1 | **Sales records** — each paid booking: dates, unit, guest, gross, fee, net, receipt number | P0 |
| ACC-2 | **Customer records** — unique guests, stay count, last stay, total spent | P0 |
| ACC-3 | **Receipts** — guest and operator can open the receipt for a paid booking. The receipt shows House In Hand logo, business logo, business name, legal name, CAC, address, phone, authorised representative, stay dates, guest, booking channel, VAT, caution, and amount paid | P0 |
| ACC-4 | **Accounting record / books** — wallet credits, platform fees, withdrawals, AI subscription payments | P0 |
| ACC-5 | **Balance sheet snapshot** — available balance, pending withdrawals, total credited, total withdrawn, caution collected | P0 |
| ACC-6 | **Chart of accounts** — operating cash, caution cash, bank, caution payable, VAT payable, equity, stay revenue, damage recovery, platform commission | P0 |
| ACC-7 | **Double-entry journals** post automatically on paid booking and caution settlement; every journal must balance | P0 |
| ACC-8 | Operators can open trial balance, profit and loss, balance sheet, and an audit statement that debits equal credits | P0 |
| ACC-9 | Stay prices are VAT-inclusive. VAT is extracted from the stay total (not caution) at the admin-configured rate (default 7.5%) | P0 |
| ACC-10 | Operators can prepare and file a monthly VAT return in HIH | P0 |

### 6.8 Team and subsidiaries

| ID | Requirement | Priority |
|---|---|---|
| TM-1 | Owner invites a team member by email with a permission set | P0 |
| TM-2 | If the invitee already has an HIH account, membership activates; otherwise they receive an invite link | P0 |
| TM-3 | Owner creates a subsidiary hotel/shortlet under the main account | P0 |
| TM-4 | Owner assigns one or more team members to a subsidiary | P0 |
| TM-5 | A team member only sees properties they own or are assigned to | P0 |

### 6.9 Check-in inventory

| ID | Requirement | Priority |
|---|---|---|
| INV-1 | At hotel and shortlet check-in, the stay admin physically lists items in the property, confirms, and signs | P0 |
| INV-2 | The occupant confirms the listed items match what is in the property and signs from their side | P0 |
| INV-3 | Check-in is complete only after both signatures. The same signed inventory is repeated at check-out | P0 |
| INV-4 | Signed check-in and check-out inventories are retained for caution dispute resolution | P0 |

### 6.10 Caution refunds and disputes

| ID | Requirement | Priority |
|---|---|---|
| CAU-1 | Caution is collected with the booking, held, and recorded on the ledger | P0 |
| CAU-2 | After checkout, if the operator marks the guest eligible, HIH refunds 100% instantly to the guest wallet | P0 |
| CAU-3 | If the operator does not mark eligibility, the case becomes a dispute | P0 |
| CAU-4 | Either party may propose a refund percentage. When both consent, HIH processes that split instantly | P0 |
| CAU-5 | Either party may escalate to House In Hands. The operator must upload proof of what the occupant damaged | P0 |
| CAU-6 | HIH support decides the refund percentage. On approval the guest wallet is credited and any retained amount is released to the operator | P0 |

### 6.11 Channel manager

| ID | Requirement | Priority |
|---|---|---|
| CHM-1 | Each stay has a channel manager for House In Hands, Airbnb, Booking.com, Expedia, Google Hotels, walk-in, and other | P0 |
| CHM-2 | Operators can export an iCal feed so other channels block dates booked or held on House In Hands | P0 |
| CHM-3 | Operators can import a channel iCal URL. Imported dates lock the stay calendar | P0 |
| CHM-4 | Operators can record a channel or walk-in booking. Those dates close for House In Hands guests | P0 |
| CHM-5 | Paid House In Hands receipts name the booking channel | P0 |

---

## 7. End-to-end workflows

### 7.1 Onboard a hotel

1. Hotel operator registers on HIH and completes a landlord or estate-manager profile.  
2. HIH admin opens **Admin → Stays**, enters owner email, kind=hotel, name, location, commission.  
3. System creates the main stay account, owner membership, and owner wallet.  
4. Owner signs in, completes hotel details, adds rooms, photos, rules, location pin.  
5. Owner may create subsidiaries and invite staff.  
6. Admin publishes. The hotel appears on `/stays`.

### 7.2 Guest books a room

1. Guest opens `/stays`, filters, opens a hotel, picks a room and dates.  
2. System checks the calendar and quotes nights, total, caution if any.  
3. Guest signs in if needed, confirms, pays on Paystack.  
4. Webhook/verify marks payment successful.  
5. Booking confirmed; room nights locked; receipt issued.  
6. Net → owner wallet; fee → HIH platform wallet.  
7. Guest and owner are notified. Guest can open the receipt or book again.
8. At arrival the stay admin lists inventory and signs; the guest confirms and signs; the booking becomes checked in.
9. At departure the same inventory is signed again; the booking becomes checked out.
10. The operator marks caution eligible for a full wallet refund, or opens a dispute. After checkout the guest may publish a public review.

### 7.3 Operator cashes out

1. Owner saves business bank details → request status **pending review**.  
2. HIH admin reviews, approves or rejects, email is sent.  
3. After approval, bank is stored on the wallet.  
4. Owner requests withdrawal of available balance to that bank (existing payout rails).

### 7.4 AI support

1. Owner pays the monthly AI fee.  
2. Subscription is active until the paid-until date.  
3. Guest on the stay page asks a question; AI answers from property facts.  
4. Guest can still message the host.  
5. If subscription lapses, AI replies stop; human chat continues.

---

## 8. Data model (logical)

| Entity | Purpose |
|---|---|
| `StayProperty` | Hotel or shortlet (main or subsidiary) |
| `StayUnit` | Hotel room; shortlets may use a single implicit unit |
| `StayMember` | User ↔ property + permissions |
| `StayInvite` | Pending team invite |
| `StayBooking` | Guest reservation + money snapshot |
| `StayCalendarBlock` | Operator-blocked dates |
| `StayThread` / `StayMessage` | Property chat |
| `StayChangeRequest` | Bank or confidential business update awaiting HIH review |
| `StayReview` | Public guest review after checkout |
| `StayInventoryCheck` | Signed check-in / check-out inventory |
| `StayCautionCase` | Caution hold, dispute, consent, escalation, settlement |
| `StayLedgerAccount` / `StayJournalEntry` | Chart of accounts and double-entry journals |
| `StayVatReturn` | Monthly VAT return |
| `Payment` (extended) | `stay_booking`, `stay_ai` purposes |
| `Wallet` / `WalletTransaction` (extended) | `stay_credit`, `stay_ai`, caution hold/refund/release |

Existing investor `Booking` records are **not** reused. They belong to a different product surface.

---

## 9. Commission rules

HIH admin chooses one mode per property:

| Mode | Meaning | Example |
|---|---|---|
| `percent` | Platform takes `feePercent` of gross | 10% of ₦80,000 = ₦8,000 |
| `capped` | Platform takes a fixed amount, never more than gross | ₦5,000 cap/fixed fee on the booking |

Fee is snapshotted on the booking at payment time so later commission edits do not rewrite history.

---

## 10. Notifications and email

| Event | Guest | Operator | HIH admin |
|---|---|---|---|
| Booking paid | Receipt + confirmation | New booking + wallet credit | Audit |
| Team invite | — | Invitee emailed | — |
| Bank / business change submitted | — | “Pending review” | Review queue |
| Bank / business change decided | — | Approved or rejected email | Audit |
| AI subscription paid | — | Active until date | Platform credit |
| New chat message | If host replied | If guest wrote | — |
| Caution refund processed | Wallet credit | Retained amount if any | Audit |
| Caution dispute / escalation | Review opened | Proof requested if escalated | Decision queue |

---

## 11. Security, compliance, audit

- Stay APIs require a signed-in user; admin APIs require stay permissions.  
- Guests cannot see another guest’s bookings or chats.  
- Team members cannot escalate their own permissions.  
- Bank account numbers are stored with the same masking rules as existing wallets; full numbers are not returned to the browser after save.  
- Confidential change requests keep the proposed values until approval.  
- Every create, publish, fee change, booking settlement, bank decision, and withdrawal is audit-logged.  
- Public pages show only **published** stays. Suspended stays disappear from search; existing confirmed stays remain visible to the guest and operator.

---

## 12. Non-functional requirements

| Area | Requirement |
|---|---|
| Currency | NGN only |
| Payments | Paystack, same verify + webhook path as rent |
| Maps | Lat/lng + Google Maps directions URL |
| Performance | Public stay list paginated / limited; calendar computed per unit |
| SEO | `/stays` and stay detail in sitemap |
| URLs | Production base `https://www.houseinhands.com` |
| Availability | Date overlap checks on book and on payment confirmation |

---

## 13. Acceptance criteria

1. HIH admin can create a hotel and a shortlet for an existing operator email and set percent or capped commission.  
2. Operator can add hotel rooms and shortlet facts, including location pin update/edit, custom fields, rules, photos.  
3. Operator can create a subsidiary and assign two team members to it; each member sees that subsidiary.  
4. Published stays appear on `/stays` with location and price.  
5. A signed-in guest can pick a free date range, pay the total, and receive a confirmed booking + receipt.  
6. Overlapping dates for the same unit cannot be paid twice.  
7. After payment, operator wallet increases by net; platform wallet increases by the fee, with descriptions.  
8. Operator can open sales, customers, receipts, operational books, chart of accounts, trial balance, P&L, balance sheet, audit statement, and VAT return.  
9. Guest can see past bookings, branded receipts with business and House In Hand logos, and start another booking.  
10. Guest and operator can chat on the property.  
11. With AI subscribed, guest receives an automated answer grounded in property facts; without it, AI is unavailable.  
12. Bank or confidential business updates stay pending until HIH admin approves; emails are sent.  
13. Operator can withdraw available wallet funds to the approved business bank via the existing withdrawal flow.  
14. Long-term rental listings, leases, and rent payments continue to work unchanged.  
15. Public stay pages show guest reviews and a cumulative rating.  
16. Check-in and check-out require signed inventory from host and guest.  
17. Eligible caution refunds credit the guest wallet instantly; disputes follow consent or HIH decision after proof.  
18. HIH admin can inspect every stay business, suspend or make properties unavailable with an emailed reason, manage business profiles, see sales, and credit guest compensation.  
19. Operator can connect channels, import/export calendars, and lock dates for Airbnb, Booking.com, walk-in, and other bookings.

---

## 14. Implementation notes for engineering

- Reuse Paystack initialize/verify/webhook, `markPaymentSuccessful`, wallets, withdrawals, Cloudinary uploads, branded email, and audit.  
- Do **not** reuse the investor `Booking` model.  
- Extend `Payment.purpose` with `stay_booking` and `stay_ai`. Settlement must branch explicitly so stay payments never enter rent settlement.  
- Public marketing nav includes **Stays**. Portal nav includes **My bookings** (all profiles) and **Stays** (operators and invited staff).  
- AI stay answers use `getAppBaseUrl()` / `https://www.houseinhands.com` and never invent hosts.

---

## 15. Glossary

| Term | Meaning |
|---|---|
| Stay | A hotel or shortlet listed for nightly booking |
| Main account | The root operator account created by HIH admin |
| Subsidiary | A child hotel/shortlet under a main account |
| Unit / room | Bookable inventory inside a hotel |
| Night | One overnight; check-out day is not charged |
| Gross | Amount the guest pays |
| Net | Gross minus HIH commission, credited to the operator |
| Caution | Deposit collected with a hotel or shortlet booking and settled after checkout |
| Channel manager | Operator tools that keep House In Hands, OTAs, and walk-in calendars from double-booking |
| Cumulative rating | Average of public guest reviews for a stay |
| Grace period | Minutes after checkout before the next guest may check in |
| Platform wallet | HIH wallet that receives commissions and fees |
