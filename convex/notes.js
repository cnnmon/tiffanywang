import { v } from 'convex/values';
import { mutation } from './_generated/server';

const MAX_MESSAGE = 2000;
const MAX_FROM = 120;
const MAX_PAGE = 200;

export const leave = mutation({
  args: {
    message: v.string(),
    from: v.optional(v.string()),
    page: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const message = args.message.trim();
    if (!message) throw new Error('empty note');
    if (message.length > MAX_MESSAGE) throw new Error('note too long');

    const from = args.from?.trim().slice(0, MAX_FROM) || undefined;
    const page = args.page?.slice(0, MAX_PAGE) || undefined;
    await ctx.db.insert('notes', { message, from, page });
  },
});
