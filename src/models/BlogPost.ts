import mongoose, { Document, Model, Schema } from "mongoose";

export interface IBlogPost extends Document {
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  contentFormat?: "legacy" | "html";
  featuredImage: string;
  imageAlt: string;
  author: string;
  category?: string;
  tags: string[];
  metaTitle?: string;
  metaDescription?: string;
  ogImage?: string;
  focusKeyword?: string;
  keywords?: string[];
  canonicalUrl?: string;
  index?: boolean;
  follow?: boolean;
  ogTitle?: string;
  ogDescription?: string;
  twitterTitle?: string;
  twitterDescription?: string;
  twitterImage?: string;
  relatedCategorySlug?: string;
  relatedProductSlug?: string;
  isPublished: boolean;
  publishedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

function requiredForPublishedPost(this: IBlogPost) {
  return this.isPublished;
}

const BlogPostSchema = new Schema<IBlogPost>(
  {
    title: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    excerpt: { type: String, required: requiredForPublishedPost, default: "", trim: true, maxlength: 320 },
    content: { type: String, required: requiredForPublishedPost, default: "" },
    contentFormat: { type: String, enum: ["legacy", "html"], default: "legacy" },
    featuredImage: { type: String, required: function (this: IBlogPost) { return this.isPublished && !this.relatedProductSlug; }, default: "" },
    imageAlt: { type: String, required: function (this: IBlogPost) { return this.isPublished && Boolean(this.featuredImage); }, default: "", trim: true },
    author: { type: String, required: true, trim: true, default: "BOHOBLOCKPRINTED" },
    category: { type: String, trim: true },
    tags: [{ type: String, trim: true }],
    metaTitle: { type: String, trim: true, maxlength: 70 },
    metaDescription: { type: String, trim: true, maxlength: 180 },
    ogImage: { type: String },
    focusKeyword: { type: String },
    keywords: { type: [String], default: undefined },
    canonicalUrl: { type: String },
    index: { type: Boolean, default: true },
    follow: { type: Boolean, default: true },
    ogTitle: { type: String },
    ogDescription: { type: String },
    twitterTitle: { type: String },
    twitterDescription: { type: String },
    twitterImage: { type: String },
    relatedCategorySlug: { type: String, trim: true, lowercase: true },
    relatedProductSlug: { type: String, trim: true, lowercase: true },
    isPublished: { type: Boolean, default: false },
    publishedAt: { type: Date },
  },
  { timestamps: true }
);

BlogPostSchema.index({ isPublished: 1, publishedAt: -1 });
BlogPostSchema.index({ title: "text", excerpt: "text", content: "text", tags: "text" });

export const BlogPost: Model<IBlogPost> =
  mongoose.models.BlogPost || mongoose.model<IBlogPost>("BlogPost", BlogPostSchema);
