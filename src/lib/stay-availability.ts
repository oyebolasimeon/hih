import mongoose from "mongoose";
import { StayBooking } from "@/models/StayBooking";
import { StayCalendarBlock } from "@/models/StayCalendarBlock";
import { eachNight, rangesOverlap } from "@/lib/stay-dates";

const BLOCKING_STATUSES = ["pending_payment", "confirmed", "checked_in"];

export async function findStayConflicts(input: {
  propertyId: mongoose.Types.ObjectId;
  unitId?: mongoose.Types.ObjectId | null;
  checkIn: Date;
  checkOut: Date;
  ignoreBookingId?: mongoose.Types.ObjectId;
}) {
  const bookingFilter: Record<string, unknown> = {
    propertyId: input.propertyId,
    status: { $in: BLOCKING_STATUSES },
    checkIn: { $lt: input.checkOut },
    checkOut: { $gt: input.checkIn },
  };
  if (input.unitId) bookingFilter.unitId = input.unitId;
  else bookingFilter.$or = [{ unitId: { $exists: false } }, { unitId: null }];
  if (input.ignoreBookingId) bookingFilter._id = { $ne: input.ignoreBookingId };

  const blockFilter: Record<string, unknown> = {
    propertyId: input.propertyId,
    startDate: { $lt: input.checkOut },
    endDate: { $gt: input.checkIn },
  };
  if (input.unitId) {
    blockFilter.$or = [{ unitId: input.unitId }, { unitId: { $exists: false } }, { unitId: null }];
  }

  const [bookings, blocks] = await Promise.all([
    StayBooking.find(bookingFilter).select("checkIn checkOut status").lean(),
    StayCalendarBlock.find(blockFilter).select("startDate endDate reason").lean(),
  ]);

  return { bookings, blocks };
}

export async function isStayRangeOpen(input: {
  propertyId: mongoose.Types.ObjectId;
  unitId?: mongoose.Types.ObjectId | null;
  checkIn: Date;
  checkOut: Date;
  ignoreBookingId?: mongoose.Types.ObjectId;
}) {
  const { bookings, blocks } = await findStayConflicts(input);
  return bookings.length === 0 && blocks.length === 0;
}

export async function stayOccupiedNights(input: {
  propertyId: mongoose.Types.ObjectId;
  unitId?: mongoose.Types.ObjectId | null;
  from: Date;
  to: Date;
}) {
  const { bookings, blocks } = await findStayConflicts({
    propertyId: input.propertyId,
    unitId: input.unitId,
    checkIn: input.from,
    checkOut: input.to,
  });
  const occupied = new Set<string>();
  for (const booking of bookings) {
    for (const night of eachNight(booking.checkIn, booking.checkOut)) {
      occupied.add(night);
    }
  }
  for (const block of blocks) {
    for (const night of eachNight(block.startDate, block.endDate)) {
      occupied.add(night);
    }
  }
  return [...occupied].sort();
}

export function bookingOverlaps(
  checkIn: Date,
  checkOut: Date,
  otherIn: Date,
  otherOut: Date
) {
  return rangesOverlap(checkIn, checkOut, otherIn, otherOut);
}
