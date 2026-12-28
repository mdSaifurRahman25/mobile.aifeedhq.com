export type PlatformRole = 'USER' | 'PLATFORM_OPERATOR' | 'SUPER_ADMIN';
export type TenantRole = 'TENANT_ADMIN' | 'TENANT_MEMBER';
export type TenantStatus = 'active' | 'suspended';
export type SocialPlatform =
  | 'facebook'
  | 'instagram'
  | 'linkedin'
  | 'pinterest'
  | 'x'
  | 'tiktok';
export type PostType =
  | 'Text'
  | 'Image'
  | 'Carousel'
  | 'Reel'
  | 'Story'
  | 'Long_Video';

export type IdeaFormat = 'Text' | 'Image' | 'Carousel' | 'Reel' | 'Long_Video';
export type IdeaResearchTier = 'none' | 'rss' | 'gemini_deep';
export type IdeaBriefStatus = 'saved' | 'in_studio' | 'queued' | 'published';

export interface IdeaResearchSource {
  title: string;
  url: string;
  source: string;
  publishedAt?: string;
  snippet?: string;
  tier: 'rss' | 'gemini_deep';
}

export interface IdeaSuggestedAngle {
  title: string;
  format: IdeaFormat;
  hook: string;
}

export interface IdeaChatMessage {
  role: 'user' | 'assistant';
  inputType: 'voice' | 'text';
  content: string;
  critiquePoints: string[];
  suggestedAngles: IdeaSuggestedAngle[];
  researchTier: IdeaResearchTier;
  researchSources: IdeaResearchSource[];
  deepSearchSuggested: boolean;
  deepSearchReason: string;
  deepSearchQuery: string;
  createdAt: string;
}

export interface IdeaSummaryDraft {
  title: string;
  topic: string;
  hook: string;
  keyPoints: string[];
  targetAngle: string;
  recommendedFormat: IdeaFormat;
  notes: string;
  researchSources: IdeaResearchSource[];
}

export interface IdeaChatSession {
  _id: string;
  workspaceId: string;
  title: string;
  language: 'bn' | 'en' | 'mixed';
  messages: IdeaChatMessage[];
  latestSummaryDraft: IdeaSummaryDraft | null;
  briefId: string;
  expiresAt: string;
  updatedAt: string;
}

export interface IdeaBrief {
  _id: string;
  workspaceId: string;
  sessionId: string;
  title: string;
  topic: string;
  hook: string;
  keyPoints: string[];
  targetAngle: string;
  recommendedFormat: IdeaFormat;
  userNotes: string;
  researchSources: IdeaResearchSource[];
  status: IdeaBriefStatus;
  linkedPostLogIds: string[];
  lastLaunchedPostType?: string;
  createdAt: string;
  updatedAt: string;
}

export interface TenantSummary {
  id: string;
  name: string;
  slug: string;
  status: TenantStatus;
  preferredCurrency: 'BDT' | 'USD';
  role: TenantRole;
  membershipStatus: 'active' | 'invited';
  createdAt: string;
}

export interface MePayload {
  authType: 'jwt' | 'session';
  user: {
    id: string;
    email?: string;
    name?: string;
    emailVerified?: boolean;
    platformRole: PlatformRole;
    timezone?: string;
  };
  tenants: TenantSummary[];
}

export interface WorkspaceConfigItem {
  id: string;
  name: string;
  timezone?: string;
  googleSheetId: string;
  googleDocBrainId: string;
  aiBrainSource?: 'google_doc' | 'in_app';
  aiBrainText?: string;
  fbPageId: string;
  hasFbPageAccessToken: boolean;
  fbPageAccessTokenPreview: string;
  webhookVerifyToken: string;
  autoPostEnabled: boolean;
  autoCommentReplyEnabled: boolean;
  autoInboxReplyEnabled: boolean;
  hasCustomVoice?: boolean;
  voiceName?: string;
  voiceStatus?: 'none' | 'ready' | 'failed';
  voiceError?: string;
  voiceSampleUrl?: string;
}

export interface SocialChannelItem {
  id: string;
  workspaceId: string;
  platform: SocialPlatform;
  externalAccountId: string;
  displayName: string;
  hasAccessToken: boolean;
  accessTokenPreview: string;
  tokenExpiresAt?: string | null;
  webhookVerifyToken: string;
  autoPostEnabled: boolean;
  autoCommentReplyEnabled: boolean;
  autoInboxReplyEnabled: boolean;
  status: 'connected' | 'token_expired' | 'disconnected';
  supportedPostTypes: string[];
}

export interface PostLogItem {
  _id: string;
  postId: string;
  workspaceId?: string;
  channelId?: string;
  channelName?: string;
  fbPageId?: string;
  platform?: SocialPlatform | string;
  postType: PostType | string;
  topic: string;
  generatedContent?: string;
  mediaUrl?: string;
  status: string;
  fbPostId?: string;
  scheduledTime: string;
  errorLogs?: string;
  usedTextModel?: string;
  usedImageModel?: string;
  generationCostUsd?: number;
  costIsEstimated?: boolean;
}

export interface InteractionLogItem {
  _id: string;
  platform?: string;
  type: 'comment' | 'message';
  senderId: string;
  senderName?: string;
  postId?: string;
  userText: string;
  aiReplyText: string;
  fbReplyId?: string;
  timestamp: string;
}

export interface DashboardMetricsPayload {
  counts: {
    total: number;
    queued: number;
    processing: number;
    scheduled: number;
    published: number;
    failed: number;
  };
  successRatePercent: number;
  interactions: {
    total: number;
    comments: number;
    messages: number;
  };
  channels: {
    total: number;
    connected: number;
    tokenExpired: number;
    byPlatform: Record<string, number>;
  };
  workspacesCount: number;
  recentPosts: PostLogItem[];
  upcomingPosts: PostLogItem[];
}

export interface SheetPreviewData {
  spreadsheetTitle: string;
  sheetTitle: string;
  timeZone?: string;
  totalRows: number;
  rows: {
    rowIndex: number;
    postId: string;
    publishingDate: string;
    publishingTime: string;
    postType: string;
    postTopic: string;
    status: string;
    fbPostId: string;
  }[];
}

export interface CapabilitiesPayload {
  textProvider: string | null;
  imageProvider: string | null;
  ttsProvider: string;
  ffmpeg: { available: boolean; version?: string };
  objectStorage?: string;
}

export interface PlanItem {
  code: 'free' | 'starter' | 'growth' | 'agency';
  name: string;
  description: string;
  priceBdt: number;
  priceUsd: number;
  monthlyPostLimit: number;
  monthlyReplyLimit: number;
  maxWorkspaces: number;
  maxChannels: number;
  allowedPlatforms: string[];
}

export interface BillingSummaryPayload {
  plan: PlanItem;
  subscription: {
    tenantId: string;
    planCode: string;
    status: string;
    provider: 'none' | 'eps' | 'kelviq' | 'stripe';
    hasStripeCustomer: boolean;
    currentPeriodStart: string;
    currentPeriodEnd: string;
    cancelAtPeriodEnd: boolean;
  };
  usage: {
    periodKey: string;
    postLimit: number;
    postsUsed: number;
    postsRemaining: number;
    replyLimit: number;
    repliesUsed: number;
    repliesRemaining: number;
  };
  transactions: {
    id: string;
    provider: 'eps' | 'kelviq' | 'stripe';
    merchantTransactionId: string;
    providerTransactionId?: string;
    planCode: string;
    amount: number;
    currency: 'BDT' | 'USD';
    status: string;
    creditedAt?: string;
    createdAt: string;
  }[];
}

export interface UserProfilePayload {
  user: {
    id: string;
    name: string;
    email: string;
    emailVerified: boolean;
    platformRole: PlatformRole;
  };
  profile: {
    phone: string;
    bio: string;
    avatarUrl: string;
    timezone: string;
    socialLinks: {
      facebook: string;
      instagram: string;
      linkedin: string;
      pinterest: string;
      x: string;
      tiktok: string;
      youtube: string;
      website: string;
    };
  };
  smtpConfigured: boolean;
}

export interface TenantMemberItem {
  id: string;
  userId: string;
  email: string;
  name?: string;
  role: TenantRole;
  status: 'active' | 'invited';
  createdAt: string;
}

export interface AdminTenantItem {
  id: string;
  name: string;
  slug: string;
  status: TenantStatus;
  billingEmail: string;
  preferredCurrency: 'BDT' | 'USD';
  workspaceCount: number;
  memberCount: number;
  failedJobsCount: number;
  createdAt: string;
}

export interface AdminDiagnosticsPayload {
  tenant: AdminTenantItem;
  workspaces: {
    id: string;
    name: string;
    fbPageId: string;
    hasFbPageAccessToken: boolean;
    fbPageAccessTokenPreview: string;
    autoPostEnabled: boolean;
    autoCommentReplyEnabled: boolean;
    autoInboxReplyEnabled: boolean;
  }[];
  failedJobs: {
    id: string;
    postId: string;
    postType: string;
    topic: string;
    status: string;
    errorLogs: string;
    scheduledTime: string;
  }[];
}

export type AdminTtsProvider = 'edge-tts' | 'zeotool' | 'fish-audio' | 'elevenlabs';

export interface AdminImageModelItem {
  id: string;
  label: string;
  steps?: number;
  cfgScale?: number;
  estimatedCostPerImageUsd?: number;
  enabled: boolean;
}

export interface AdminTextModelItem {
  id: string;
  label: string;
  enabled: boolean;
}

export interface ImagePresetItem {
  id: string;
  label: string;
  tier: string;
  notes: string;
  steps?: number;
  cfgScale?: number;
  estimatedCostPerImageUsd: number;
  estimatedCostPerReelUsd: number;
}

export interface TtsVoicePresetItem {
  id: string;
  provider: AdminTtsProvider;
  label: string;
  gender: 'Male' | 'Female' | 'Custom';
  locale: string;
  notes: string;
}

export interface AiPlatformSettingsPayload {
  settings: {
    source: 'database' | 'defaults';
    imageModels: AdminImageModelItem[];
    textModels: AdminTextModelItem[];
    imagePresets: ImagePresetItem[];
    bengaliOverlayFont: string;
    englishOverlayFont: string;
    ttsProvider: AdminTtsProvider;
    ttsEdgeVoice: string;
    ttsFishAudioVoiceId: string;
    ttsFishAudioModel: string;
    ttsElevenLabsVoiceId: string;
    ttsElevenLabsModelId: string;
    fishAudioApiKeyConfigured: boolean;
    elevenLabsApiKeyConfigured: boolean;
    ttsPresets: TtsVoicePresetItem[];
    updatedAt: string | null;
    updatedByUserId: string;
  };
}

export interface AdminCostSummaryPayload {
  costs: {
    windowDays: number;
    overall: {
      totalPosts: number;
      pricedPosts: number;
      totalSpendUsd: number;
      imagePostsCount: number;
      imageAvgCostUsd: number;
      videoReelsCount: number;
      videoReelsAvgCostUsd: number;
    };
    byPostType: {
      postType: string;
      count: number;
      pricedCount: number;
      totalCostUsd: number;
      avgCostUsd: number;
    }[];
    byImageModel: {
      model: string;
      label: string;
      count: number;
      totalCostUsd: number;
      avgCostUsd: number;
      exactCount: number;
      estimatedCount: number;
    }[];
  };
}
