import mongoose from "mongoose";
import { StayMember, STAY_PERMISSIONS, type StayPermission } from "@/models/StayMember";
import { StayProperty, type IStayProperty } from "@/models/StayProperty";
import type { HydratedDocument } from "mongoose";

export const ALL_STAY_PERMISSIONS = [...STAY_PERMISSIONS];

export type StayAccess = {
  property: HydratedDocument<IStayProperty>;
  isOwner: boolean;
  permissions: StayPermission[];
};

export async function getStayAccess(
  userId: string,
  propertyId: string
): Promise<StayAccess | null> {
  if (!mongoose.Types.ObjectId.isValid(propertyId)) return null;
  const property = await StayProperty.findById(propertyId);
  if (!property) return null;

  if (String(property.ownerUserId) === userId) {
    return { property, isOwner: true, permissions: ALL_STAY_PERMISSIONS };
  }

  const member = await StayMember.findOne({
    propertyId: property._id,
    userId,
    status: "active",
  });
  if (member) {
    return {
      property,
      isOwner: member.role === "owner",
      permissions: member.role === "owner" ? ALL_STAY_PERMISSIONS : member.permissions,
    };
  }

  if (property.parentId) {
    const parentMember = await StayMember.findOne({
      propertyId: property.parentId,
      userId,
      status: "active",
      role: "owner",
    });
    if (parentMember || String(property.ownerUserId) === userId) {
      return { property, isOwner: true, permissions: ALL_STAY_PERMISSIONS };
    }
  }

  return null;
}

export function hasStayPermission(
  access: StayAccess | null,
  permission: StayPermission
) {
  if (!access) return false;
  if (access.isOwner) return true;
  return access.permissions.includes(permission);
}

export async function listAccessibleStayIds(userId: string) {
  const owned = await StayProperty.find({ ownerUserId: userId }).select("_id").lean();
  const memberships = await StayMember.find({
    userId,
    status: "active",
  })
    .select("propertyId")
    .lean();
  const ids = new Set<string>([
    ...owned.map((p) => String(p._id)),
    ...memberships.map((m) => String(m.propertyId)),
  ]);

  const ownedIds = owned.map((p) => p._id);
  if (ownedIds.length) {
    const children = await StayProperty.find({ parentId: { $in: ownedIds } })
      .select("_id")
      .lean();
    for (const child of children) ids.add(String(child._id));
  }

  return [...ids];
}

export function rootPropertyId(property: Pick<IStayProperty, "_id" | "parentId">) {
  return property.parentId || property._id;
}
