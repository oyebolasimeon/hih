export const STAY_PERMISSIONS = [
  "manage_property",
  "manage_rooms",
  "manage_calendar",
  "manage_bookings",
  "manage_chat",
  "manage_team",
  "manage_accounting",
  "manage_wallet",
  "manage_ai",
] as const;

export type StayPermission = (typeof STAY_PERMISSIONS)[number];
