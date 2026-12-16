import { defineSchema, defineTable } from 'convex/server';
import { v } from 'convex/values';

export default defineSchema({
  // Notes visitors leave via the crumpled papers in the recycle bin
  notes: defineTable({
    message: v.string(),
    from: v.optional(v.string()),
    page: v.optional(v.string()),
  }),
});
