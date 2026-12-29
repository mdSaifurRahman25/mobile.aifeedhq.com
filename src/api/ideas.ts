import { apiV1Request, ApiResult } from './client';
import {
  IdeaBrief,
  IdeaChatMessage,
  IdeaChatSession,
  IdeaFormat,
  IdeaResearchSource,
} from './types';

export interface MobileIdeaTurnResponse {
  session: IdeaChatSession;
  assistantMessage: IdeaChatMessage;
  transcript?: string;
  wallet: {
    subscriptionCredits: number;
    topupCredits: number;
    totalBalance: number;
  };
  creditsCharged: number;
  deepSearchCostCredits: number;
}

export function sendMobileIdeaTurn(
  tenantId: string,
  payload: {
    workspaceId: string;
    sessionId?: string;
    message?: string;
    audioBase64?: string;
    mimeType?: string;
    language?: 'bn' | 'en' | 'mixed';
    approvePaidDeepSearch?: boolean;
    deepSearchQuery?: string;
  },
): Promise<ApiResult<MobileIdeaTurnResponse>> {
  return apiV1Request<MobileIdeaTurnResponse>('/api/v1/ideas/chat/turn', {
    method: 'POST',
    tenantId,
    body: payload,
  });
}

export function listMobileIdeaSessions(
  tenantId: string,
  workspaceId?: string,
): Promise<ApiResult<{ sessions: IdeaChatSession[] }>> {
  const qs = workspaceId ? `?workspaceId=${encodeURIComponent(workspaceId)}` : '';
  return apiV1Request<{ sessions: IdeaChatSession[] }>(
    `/api/v1/ideas/sessions${qs}`,
    { tenantId },
  );
}

export function saveMobileIdeaBrief(
  tenantId: string,
  payload: {
    workspaceId: string;
    sessionId?: string;
    title?: string;
    topic?: string;
    hook?: string;
    keyPoints?: string[];
    targetAngle?: string;
    recommendedFormat?: IdeaFormat;
    userNotes?: string;
    researchSources?: IdeaResearchSource[];
  },
): Promise<ApiResult<{ brief: IdeaBrief }>> {
  return apiV1Request<{ brief: IdeaBrief }>('/api/v1/ideas/briefs', {
    method: 'POST',
    tenantId,
    body: payload,
  });
}

export function listMobileIdeaBriefs(
  tenantId: string,
  workspaceId?: string,
): Promise<ApiResult<{ briefs: IdeaBrief[] }>> {
  const qs = workspaceId ? `?workspaceId=${encodeURIComponent(workspaceId)}` : '';
  return apiV1Request<{ briefs: IdeaBrief[] }>(`/api/v1/ideas/briefs${qs}`, {
    tenantId,
  });
}

export function updateMobileIdeaBrief(
  tenantId: string,
  briefId: string,
  payload: Partial<
    Pick<
      IdeaBrief,
      'title' | 'topic' | 'hook' | 'keyPoints' | 'targetAngle' | 'recommendedFormat' | 'userNotes'
    >
  >,
): Promise<ApiResult<{ brief: IdeaBrief }>> {
  return apiV1Request<{ brief: IdeaBrief }>(
    `/api/v1/ideas/briefs/${encodeURIComponent(briefId)}`,
    {
      method: 'PATCH',
      tenantId,
      body: payload,
    },
  );
}

export function deleteMobileIdeaBrief(
  tenantId: string,
  briefId: string,
): Promise<ApiResult<{ deleted: boolean }>> {
  return apiV1Request<{ deleted: boolean }>(
    `/api/v1/ideas/briefs/${encodeURIComponent(briefId)}`,
    { method: 'DELETE', tenantId },
  );
}

export function launchMobileIdeaBrief(
  tenantId: string,
  briefId: string,
  payload: {
    format?: IdeaFormat;
    channelIds: string[];
    publishNow?: boolean;
    visualMode?: 'hyperframes_motion' | '2d_animation' | 'ai_images' | 'hybrid' | '3d_presenter';
    idempotencyKey?: string;
  },
): Promise<
  ApiResult<{
    brief: IdeaBrief;
    postType: string;
    queuedCount: number;
    jobIds: string[];
    creditsCharged: number;
  }>
> {
  return apiV1Request(`/api/v1/ideas/briefs/${encodeURIComponent(briefId)}/launch`, {
    method: 'POST',
    tenantId,
    body: payload,
  });
}
